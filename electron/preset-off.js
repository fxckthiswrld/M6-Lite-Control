'use strict';
const {parseProgrammingProfile,encodePair,encodeFullModRestore,encodeDksRestore,buildDksRecord}=require('./key-programming');
const indices=[16,29,30,31],partners=new Map([[16,30],[30,16],[29,31],[31,29]]);
function preparePresetOff(raw,layer){
  if(![0,1].includes(layer))throw new Error('Select M1 or M2');
  const profile=parseProgrammingProfile(raw),expected=Buffer.from(raw),restore=[];
  if(profile.allSteps>65535)throw new Error('Invalid macro step count');
  for(const key of profile.keys){
    const index=key.row*14+key.col;
    if(!indices.includes(index)&&[5,6].includes(key.mode)){
      const target=key.mode===5?key.snap:key.cancel;
      if(indices.includes((target.row-1)*14+target.col))throw new Error('Disable the custom pair linked to WASD first');
    }
  }
  for(const index of indices){
    const key=profile.keys[index],partner=profile.keys[partners.get(index)],m=key.modify;
    if(![0,4,5].includes(key.mode)||key.locked||m.type!==0||m.row!==key.row+1||m.col!==key.col||m.mode!==0||m.interval!==0)
      throw new Error('Restore custom WASD assignments before using preset Off');
    if(key.mode===4&&(key.dks.type!==0||key.dks.row!==partner.row+1||key.dks.col!==partner.col||key.dks.interval!==20))
      throw new Error('Custom DKS on WASD must be disabled in Programming');
    if(key.mode===5&&(![29,31].includes(index)||key.snap.row!==partner.row+1||key.snap.col!==partner.col||profile.keys[partners.get(index)].mode!==5))
      throw new Error('Custom Snap on WASD must be disabled in Programming');
    const offset=8+index*68;
    // The native commands write the whole state of the key. A Standard key
    // keeps the partner field of a disabled pair until then, which is also
    // what the original panel leaves behind: not a custom assignment. Checked
    // on the keyboard: Off and DKS point snap and cancel of all four keys at
    // the key itself, whatever they held before.
    expected[offset]=0;
    for(const field of [64,66]){expected[offset+field]=key.row+1;expected[offset+field+1]=key.col;}
    const commands=[...encodeDksRestore(key,layer,profile.allSteps)];
    // Restore both partner fields this operation resets, even when a field
    // was inactive: a pair write followed by the mode restore puts a stale
    // field back (both shapes are verified on the keyboard). A field that is
    // not a cell of the board cannot be written back by a pair command.
    const putBack=(mode,cell)=>cell.row>=1&&cell.row<=5&&cell.col<=13?[encodePair(key,layer,profile.allSteps,mode,cell)]:[];
    commands.push(...putBack(5,key.snap));
    if(key.cancel.row!==key.row+1||key.cancel.col!==key.col)commands.push(...putBack(6,key.cancel));
    commands.push(...encodeFullModRestore({...key,mode:0},layer,profile.allSteps));
    if(key.mode===4)commands.push(...encodeDksRestore(key,layer,profile.allSteps));
    if(key.mode===5)commands.push(encodePair(key,layer,profile.allSteps,5,key.snap));
    restore.push(...commands);
  }
  // Native preset command uses selected configuration profile; byte3 stays zero.
  const command=Buffer.alloc(20);command.set([8,3,10,0]);command.writeUInt16LE(profile.allSteps,4);
  return {command,expected,restore,changed:!expected.equals(raw)};
}
function prepareQuickPreset(raw,layer,preset){
  if(!['off','dks','snap'].includes(preset))throw new Error('Select DKS, SNAP or Off');
  const plan=preparePresetOff(raw,layer);
  if(preset==='off')return plan;
  const profile=parseProgrammingProfile(raw),expected=preset==='snap'?Buffer.from(raw):plan.expected;
  for(const index of preset==='snap'?[29,31]:indices){
    const key=profile.keys[index],partner=profile.keys[partners.get(index)],offset=8+index*68;
    expected[offset]=preset==='snap'?5:4;
    if(preset==='snap'){
      // The source-specific SNAP command names the partner and points the
      // cancel field of its key at the key itself (checked on the keyboard);
      // W and S are not part of these packets and stay as they are.
      expected[offset+64]=partner.row+1;expected[offset+65]=partner.col;
      expected[offset+66]=key.row+1;expected[offset+67]=key.col;
    }
    else buildDksRecord(key.record.subarray(52,64),{row:partner.row+1,col:partner.col},20).copy(expected,offset+52);
  }
  plan.command[2]=preset==='snap'?11:9;
  // SNAP_TAB_Set in the original panel writes each side of the pair with a
  // source coordinate in the packet. A single command-11 packet has no
  // selected source and does not update A/D on the device.
  if(preset==='snap'){
    plan.commands=[29,31].map(index=>{
      const key=profile.keys[index],partner=profile.keys[partners.get(index)];
      return encodePair(key,layer,profile.allSteps,5,{row:partner.row+1,col:partner.col},11);
    });
    plan.command=plan.commands[0];
  }
  return {...plan,expected,changed:!expected.equals(raw)};
}
module.exports={preparePresetOff,prepareQuickPreset};
