const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {HeAdapter}=require('./he-adapter');
// A remaps to D by switch and by cell of the key table, and to F1 in the
// function row. The device is modelled as it answered on the keyboard: the
// command writes the keyboard target into record bytes 8 to 10.
for(const layer of [0,1])for(const [target,want] of [['2:3',[3,3]],['key:3:3',[3,3]],['key:0:2',[0,2]],['key:5:10',[5,10]]])for(const fault of ['none','read','neighbor','partial-send'])test(`Remap M${layer+1} ${target}: ${fault}`,t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'m6-remap-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const adapter=new HeAdapter(dir),raw=Buffer.alloc(4776),off=8+29*68;
  raw[off+9]=3;raw[off+10]=1;const original=Buffer.from(raw);let sends=0;
  adapter.transaction=fn=>fn({withLayer:(type,l,action)=>{assert.equal(l,layer);return action();},readInit:kind=>{assert.equal(kind,layer===0?2:4);if(sends===1&&fault==='read')throw Error('Read failed');return Buffer.from(raw);},send:packet=>{
    sends++;assert.equal(packet[3],layer);
    raw[off+8]=packet[9];
    if(packet[9]===0){raw[off+9]=packet[10];raw[off+10]=packet[11];}
    else{raw[off+11]=packet[10];packet.copy(raw,off+12,11,16);}
    raw[off+17]=packet[16];raw.writeUInt16LE(packet.readUInt16LE(17),off+18);
    if(sends===1&&fault==='neighbor')raw[off+68+9]=7;
    if(sends===1&&fault==='partial-send')throw Error('Write failed after delivery');
  }});
  const run=()=>adapter.setRemap({layer,source:'2:1',target});
  if(fault==='none'){
    const result=run();assert.equal(result.verified,true);assert.equal(sends,1);
    assert.equal(result.keys[29].modify.type,0);assert.equal(result.keys[29].modify.row,want[0]);assert.equal(result.keys[29].modify.col,want[1]);
  }
  else if(fault==='neighbor'){assert.throws(run,/Restoration failed/);assert.equal(sends,3);}
  else{assert.throws(run,/Original remap restored/);assert.deepEqual(raw,original);assert.equal(sends,3);}
  const backup=fs.readdirSync(dir).find(name=>name.endsWith('.bin'));assert.deepEqual(fs.readFileSync(path.join(dir,backup)),original);
});
test('Remap refuses a cell outside the key table and the source itself',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'m6-remap-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const adapter=new HeAdapter(dir);let opened=0;
  adapter.transaction=fn=>{opened++;return fn({withLayer:()=>{},readInit:()=>Buffer.alloc(4776),send:()=>{}});};
  assert.throws(()=>adapter.setRemap({layer:0,source:'2:1',target:'key:6:0'}),/Invalid remap target/);
  assert.throws(()=>adapter.setRemap({layer:0,source:'2:1',target:'key:3:21'}),/Invalid remap target/);
  assert.throws(()=>adapter.setRemap({layer:0,source:'2:1',target:'2:1'}),/different source and target/);
  assert.throws(()=>adapter.setRemap({layer:0,source:'2:1',target:'9:9'}),/different source and target/);
  assert.equal(opened,0);
});
