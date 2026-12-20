'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {preparePresetOff,prepareQuickPreset}=require('./preset-off'),{HeAdapter}=require('./he-adapter');
const {parseProgrammingProfile}=require('./key-programming');
const native=name=>fs.readFileSync(path.join(__dirname,'fixtures',`native-m2-${name}.bin`));
for(const [before,preset,after,command] of [['standard','dks','dks',9],['dks','snap','dks-to-snap',11],['dks-to-snap','dks','snap-to-dks',9]]){
  test(`native preset ${before} -> ${preset} matches recorded hardware transfer`,()=>{
    const plan=prepareQuickPreset(native(before),1,preset);
    assert.deepEqual(plan.expected,native(after));assert.equal(plan.command[2],command);
    if(preset==='snap'){
      assert.equal(plan.commands.length,2);
      assert.deepEqual([...plan.commands[0].subarray(6,12)],[2,1,5,0,3,3]);
      assert.deepEqual([...plan.commands[1].subarray(6,12)],[2,3,5,0,3,1]);
    }
  });
}
test('SNAP preserves W/S DKS while DKS resets A/D Snap partner fields',()=>{
  const snap=prepareQuickPreset(native('dks'),1,'snap').expected;
  for(const i of [16,30])assert.equal(snap[8+i*68],4);
  for(const i of [29,31])assert.equal(snap[8+i*68],5);
  const dks=prepareQuickPreset(snap,1,'dks').expected;
  for(const i of [16,29,30,31]){assert.equal(dks[8+i*68],4);assert.equal(dks[8+i*68+65],i%14);}
});
test('quick SNAP sends the two source-specific native packets',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'m6-quick-snap-'));
  try{
    const raw=native('dks'),plan=prepareQuickPreset(raw,1,'snap'),adapter=new HeAdapter(dir),sent=[];
    adapter.transaction=fn=>fn({withLayer:(_kind,layer,f)=>{assert.equal(layer,1);return f();},
      readInit:()=>Buffer.from(sent.length?plan.expected:raw),send:packet=>sent.push(Buffer.from(packet))});
    assert.equal(adapter.setQuickPreset({layer:1,preset:'snap'}).verified,true);
    assert.deepEqual(sent,plan.commands);
  }finally{fs.rmSync(dir,{recursive:true});}
});
test('quick preset rejects unknown operation before opening USB',()=>{
  const adapter=new HeAdapter('unused');adapter.transaction=()=>assert.fail('Unexpected USB access');
  assert.throws(()=>adapter.setQuickPreset({layer:0,preset:'unknown'}),/Select DKS/);
});
const fixture=()=>fs.readFileSync(path.join(__dirname,'fixtures','preset-off-snap-before.bin'));
for(const type of ['snap','dks'])test(`M2 native Off matches captured ${type} transfer`,()=>{
  const raw=fs.readFileSync(path.join(__dirname,'fixtures',`preset-off-m2-${type}-before.bin`));
  assert.deepEqual(preparePresetOff(raw,1).expected,fs.readFileSync(path.join(__dirname,'fixtures',`preset-off-m2-${type}-after.bin`)));
});
test('native Off matches captured DKS result and preserves custom F',()=>{
  const raw=fs.readFileSync(path.join(__dirname,'fixtures','preset-off-dks-before.bin'));
  assert.deepEqual(preparePresetOff(raw,0).expected,fs.readFileSync(path.join(__dirname,'fixtures','preset-off-dks-after.bin')));
});
test('native Off matches captured SNAP result and preserves custom F/G',()=>{
  const raw=fixture(),plan=preparePresetOff(raw,0);
  assert.deepEqual(plan.expected,fs.readFileSync(path.join(__dirname,'fixtures','preset-off-snap-after.bin')));
  assert.deepEqual([...plan.command.subarray(0,4)],[8,3,10,0]);assert.equal(plan.changed,true);
  assert.deepEqual(plan.expected.subarray(2184,2320),raw.subarray(2184,2320));
});
test('Off rejects unsupported profile and custom or cross-boundary assignments',()=>{
  assert.throws(()=>preparePresetOff(fixture(),2),/M1 or M2/);
  for(const [offset,value] of [[8+16*68,2],[8+29*68+65,4],[8+32*68+65,1],[8+16*68+1,1]]){
    const raw=fixture();raw[offset]=value;assert.throws(()=>preparePresetOff(raw,0),/custom|Custom/);
  }
});
test('M2 Off selects M2 for reads and restoration while native command keeps byte3 zero',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'m6-off-m2-'));
  try{
    const raw=fixture(),plan=preparePresetOff(raw,1),adapter=new HeAdapter(dir);let sent=0,reads=0;
    assert.equal(plan.command[3],0);assert.ok(plan.restore.every(b=>b[3]===1));
    adapter.transaction=fn=>fn({withLayer:(kind,layer,f)=>{assert.equal(kind,'programming');assert.equal(layer,1);return f();},
      readInit:kind=>{assert.equal(kind,4);reads++;return Buffer.from(sent?plan.expected:raw);},
      send:b=>{assert.deepEqual(b,plan.command);sent++;}});
    assert.equal(adapter.presetOff({layer:1}).verified,true);assert.equal(sent,1);assert.equal(reads,2);
  }finally{fs.rmSync(dir,{recursive:true});}
});
test('Off verifies all bytes and backs up before sending',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'m6-off-'));
  try{
    const adapter=new HeAdapter(dir);let raw=fixture(),sends=0;
    const expected=preparePresetOff(raw,0).expected;
    adapter.transaction=fn=>fn({withLayer:(_k,_l,f)=>f(),readInit:()=>Buffer.from(raw),send:()=>{
      assert.equal(fs.readdirSync(dir).length,1);sends++;raw=expected;
    }});
    assert.equal(adapter.presetOff({layer:0}).verified,true);assert.equal(sends,1);
    assert.equal(adapter.presetOff({layer:0}).changed,false);assert.equal(sends,1);
  }finally{fs.rmSync(dir,{recursive:true});}
});
test('Off preflight rejects a cross-boundary pair without writes',()=>{
  const adapter=new HeAdapter('unused'),raw=fixture();raw[8+32*68+65]=1;let sends=0;
  adapter.transaction=fn=>fn({withLayer:(_k,_l,f)=>f(),readInit:()=>raw,send:()=>sends++});
  assert.throws(()=>adapter.presetOff({layer:0}),/custom pair/);assert.equal(sends,0);
});
test('Off exhausts read retries then attempts every restoration command',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'m6-off-failure-'));
  try{
    const adapter=new HeAdapter(dir),raw=fixture(),plan=preparePresetOff(raw,0);let reads=0,sends=0;
    adapter.transaction=fn=>fn({withLayer:(_k,_l,f)=>f(),readInit:()=>{
      if(++reads>1)throw new Error('Device read timed out');return Buffer.from(raw);
    },send:()=>{if(++sends===2)throw new Error('Restore write failed');}});
    assert.throws(()=>adapter.presetOff({layer:0}),/Restoration could not be verified/);
    assert.equal(sends,1+plan.restore.length);assert.equal(reads,7);
  }finally{fs.rmSync(dir,{recursive:true});}
});

// Captures of 2026-12-20. Disable pair (a mode restore) leaves the partner
// field of the pair in the record of a Standard key; the original panel's
// Snap off leaves the same state. The native commands reset those fields.
const stale=name=>fs.readFileSync(path.join(__dirname,'fixtures',`preset-stale-${name}.bin`));
const wasd=(raw)=>{const keys=parseProgrammingProfile(raw).keys;return Object.fromEntries([['W',16],['A',29],['S',30],['D',31]].map(([name,index])=>[name,keys[index]]));};
const cell=key=>[key.mode,key.snap.row,key.snap.col,key.cancel.row,key.cancel.col];
test('Off resets the Snap partner that a disabled pair left on Standard A and D',()=>{
  // The keyboard of the report: W and S factory, A and D Standard with the
  // snap field still naming each other.
  const raw=stale('ad-snap-before'),keys=wasd(raw);
  assert.deepEqual([keys.W,keys.A,keys.S,keys.D].map(cell),[[0,2,2,2,2],[0,3,3,3,1],[0,3,2,3,2],[0,3,1,3,3]]);
  for(const preset of ['off','dks','snap'])assert.doesNotThrow(()=>prepareQuickPreset(raw,0,preset));
  const plan=preparePresetOff(raw,0);
  assert.equal(plan.changed,true);
  assert.deepEqual(plan.expected,stale('off-after'));
  assert.deepEqual([16,29,30,31].map(index=>plan.expected[8+index*68]),[0,0,0,0]);
});
test('Off and DKS reset a stale snap field on all four keys and SNAP leaves W and S alone',()=>{
  const raw=stale('wasd-snap-before');
  assert.deepEqual(Object.values(wasd(raw)).map(cell),[[0,3,2,2,2],[0,3,3,3,1],[0,2,2,3,2],[0,3,1,3,3]]);
  assert.deepEqual(preparePresetOff(raw,0).expected,stale('off-after'));
  assert.deepEqual(prepareQuickPreset(raw,0,'dks').expected,stale('wasd-dks-after'));
  const snap=prepareQuickPreset(raw,0,'snap').expected;
  assert.deepEqual(snap,stale('wasd-snap-snap-after'));
  assert.deepEqual(Object.values(wasd(snap)).map(cell),[[0,3,2,2,2],[5,3,3,3,1],[0,2,2,3,2],[5,3,1,3,3]]);
});
test('Off and DKS reset the cancel field of a disabled AD-cancel pair',()=>{
  const raw=stale('wasd-cancel-before');
  assert.deepEqual(Object.values(wasd(raw)).map(cell),[[0,2,2,3,2],[0,3,1,3,3],[0,3,2,2,2],[0,3,3,3,1]]);
  assert.deepEqual(preparePresetOff(raw,0).expected,stale('off-after'));
  assert.deepEqual(prepareQuickPreset(raw,0,'dks').expected,stale('wasd-dks-after'));
  // A real custom assignment is still refused.
  const custom=stale('wasd-cancel-before');custom[8+29*68+10]=4;
  assert.throws(()=>preparePresetOff(custom,0),/Restore custom WASD assignments/);
});
test('SNAP resets the stale cancel field of A and D',()=>{
  const raw=stale('ad-cancel-before'),keys=wasd(raw);
  assert.deepEqual([keys.A,keys.D].map(cell),[[0,3,1,3,3],[0,3,3,3,1]]);
  assert.deepEqual(prepareQuickPreset(raw,0,'snap').expected,stale('ad-cancel-snap-after'));
});
test('restoration puts a stale cancel field back and adds nothing for a clean key',()=>{
  const plan=preparePresetOff(stale('wasd-cancel-before'),0);
  // Packet: command 1 at byte 2, the key at 6 and 7, the mode in the low
  // nibble of byte 8, the partner cell at 10 and 11.
  const cancelWrites=plan.restore.filter(b=>b[2]===1&&(b[8]&15)===6).map(b=>[b[6],b[7],b[10],b[11]]);
  assert.deepEqual(cancelWrites,[[1,2,3,2],[2,1,3,3],[2,2,2,2],[2,3,3,1]]);
  assert.equal(preparePresetOff(fixture(),0).restore.some(b=>(b[8]&15)===6),false);
  // A pair write that names the key itself precedes every mode restore: the
  // shape the keyboard accepts for putting the snap field back.
  const clean=preparePresetOff(stale('ad-snap-before'),0).restore;
  assert.deepEqual(clean.filter(b=>b[2]===1&&(b[8]&15)===5).map(b=>[b[6],b[7],b[10],b[11]]),[[1,2,2,2],[2,1,3,3],[2,2,3,2],[2,3,3,1]]);
});
test('Off verifies on the keyboard readback after a disabled pair',()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'m6-off-stale-'));
  try{
    const raw=stale('ad-snap-before'),plan=preparePresetOff(raw,0),adapter=new HeAdapter(dir);let sends=0;
    adapter.transaction=fn=>fn({withLayer:(_k,_l,f)=>f(),readInit:()=>Buffer.from(sends?plan.expected:raw),send:b=>{assert.deepEqual(b,plan.command);sends++;}});
    const result=adapter.presetOff({layer:0});
    assert.equal(result.verified,true);assert.equal(result.changed,true);assert.equal(sends,1);
    assert.deepEqual([result.keys[29],result.keys[31]].map(cell),[[0,3,1,3,1],[0,3,3,3,3]]);
  }finally{fs.rmSync(dir,{recursive:true});}
});
// The same rule without a capture: every key Standard, the snap field of
// the four WASD keys naming the partner of a disabled pair.
test('Off normalizes the partner fields of Standard WASD keys in any profile',()=>{
  const raw=Buffer.alloc(4776);
  for(let index=0;index<70;index++){
    const offset=8+index*68,row=Math.floor(index/14)+1,col=index%14;
    raw[offset+9]=row;raw[offset+10]=col;
    raw[offset+52]=0;raw[offset+53]=row;raw[offset+54]=col;raw[offset+62]=20;
    for(const field of [64,66]){raw[offset+field]=row;raw[offset+field+1]=col;}
  }
  for(const [index,row,col] of [[16,3,2],[29,3,3],[30,2,2],[31,3,1]]){raw[8+index*68+64]=row;raw[8+index*68+65]=col;}
  for(const preset of ['off','dks','snap'])assert.doesNotThrow(()=>prepareQuickPreset(raw,0,preset));
  const plan=preparePresetOff(raw,0);
  assert.equal(plan.changed,true);
  assert.deepEqual(plan.expected,(()=>{const e=Buffer.from(raw);for(const index of [16,29,30,31]){e[8+index*68+64]=Math.floor(index/14)+1;e[8+index*68+65]=index%14;}return e;})());
  assert.equal(plan.restore.length>0,true);
});
