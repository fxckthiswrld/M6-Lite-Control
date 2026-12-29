'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {UiPreference}=require('./ui-preference');
const {STRINGS,strings}=require('./ui-strings');

test('the interface language follows the system until it is chosen',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ui-pref-'));
 try{
  assert.equal(new UiPreference(root,'ru-RU').language(),'ru');
  assert.equal(new UiPreference(root,'en-US').language(),'en');
  assert.equal(new UiPreference(root,'be-BY').language(),'en');
  assert.equal(new UiPreference(root).language(),'en');
  new UiPreference(root).setLanguage('ru');
  assert.equal(new UiPreference(root,'en-US').language(),'ru');
  new UiPreference(root).setLanguage('en');
  assert.equal(new UiPreference(root,'ru-RU').language(),'en');
  fs.writeFileSync(path.join(root,'ui-preference.json'),'{broken');
  assert.equal(new UiPreference(root,'ru-RU').language(),'ru');
  fs.writeFileSync(path.join(root,'ui-preference.json'),'{"language":"de"}');
  assert.equal(new UiPreference(root,'ru-RU').language(),'ru');
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('only a supported language is stored',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ui-pref-'));
 try{
  const preference=new UiPreference(root);
  assert.throws(()=>preference.setLanguage('de'),RangeError);
  assert.equal(preference.read(),null);
  assert.equal(preference.setLanguage('ru'),'ru');
  assert.deepEqual(JSON.parse(fs.readFileSync(preference.file,'utf8')),{language:'ru'});
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});

test('the main process names the same things in every language',()=>{
 assert.deepEqual(Object.keys(STRINGS.ru).sort(),Object.keys(STRINGS.en).sort());
 for(const [name,value] of Object.entries(STRINGS.en)){
  const other=STRINGS.ru[name];
  assert.equal(typeof other,typeof value,name);
  if(typeof value==='function'){
   assert.equal(value(0),'Import HE into M1');
   assert.equal(other(1),'Импорт HE в M2');
  }else{
   assert.ok(value.trim()&&other.trim()&&value!==other,name);
   assert.ok(/[А-Яа-я]/.test(other),name+' is Russian');
  }
 }
 assert.equal(strings('ru').exit,'Выход');
 assert.equal(strings('de').exit,'Exit');
 assert.equal(strings().exit,'Exit');
});
