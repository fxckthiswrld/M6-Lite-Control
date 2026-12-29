'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');

// The dictionary is loaded the way the page loads it, without a document.
function load(navigator={language:'en-US'}){
  const context=vm.createContext({console,setTimeout,clearTimeout,navigator});
  context.window=context;
  for(const name of ['ui-i18n.js','ui-i18n-ru.js'])vm.runInContext(fs.readFileSync(path.join(__dirname,name),'utf8'),context,{filename:name});
  return context.M6I18N;
}
const start=async(navigator,saved=null)=>{
  const api=load(navigator);
  let stored=saved;
  await api.start({read:()=>stored,write:value=>{stored=value;}});
  return {api,stored:()=>stored};
};
const ru=async()=> (await start({language:'ru-RU'})).api;

// The pack on its own, the way the engine receives it.
function pack(){
  let definition=null;
  const fake={add:(code,value)=>{definition=value;},plural:null};
  vm.runInContext(fs.readFileSync(path.join(__dirname,'ui-i18n-ru.js'),'utf8'),vm.createContext({console,window:{M6I18N:fake}}));
  return definition;
}

test('the interface starts in the language of the system when nothing is saved',async()=>{
  const russian=await ru();
  assert.equal(russian.getLanguage(),'ru');
  assert.equal(russian.t('Settings'),'Настройки');
  const english=await start();
  assert.equal(english.api.getLanguage(),'en');
  assert.equal(english.api.t('Settings'),'Settings');
});

test('a saved language wins over the system language and is kept on change',async()=>{
  const {api,stored}=await start({language:'ru-RU'},'en');
  assert.equal(api.getLanguage(),'en');
  const changes=[];
  api.onChange(next=>changes.push(next));
  await api.set('ru');
  assert.equal(stored(),'ru');
  assert.equal(api.t('Settings'),'Настройки');
  assert.deepEqual(changes,['ru']);
  await assert.rejects(api.set('de'),/Unsupported language: de/);
  await api.set('en');
  assert.equal(api.t('Settings'),'Settings');
  assert.equal(stored(),'en');
});

test('the Russian pack is well formed',()=>{
  const source=fs.readFileSync(path.join(__dirname,'ui-i18n-ru.js'),'utf8');
  const block=source.slice(source.indexOf('const messages = {'),source.indexOf('\n  };\n',source.indexOf('const messages = {')));
  const keys=[...block.matchAll(/^    (?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)"|([A-Za-z_$][\w$]*)):/gm)].map(match=>(match[1]??match[2]??match[3]).replace(/\\(['"])/g,'$1'));
  const seen=new Set();
  for(const key of keys){
    assert.ok(!seen.has(key),'duplicate message: '+key);
    seen.add(key);
    assert.ok(key.trim()===key&&key,'message key is trimmed: '+JSON.stringify(key));
  }
  const definition=pack();
  assert.ok(definition.messages&&definition.patterns&&definition.contexts,'pack registers messages, patterns and contexts');
  assert.deepEqual(Object.keys(definition.messages).sort(),keys.sort(),'every message of the file is read');
  for(const [key,value] of Object.entries(definition.messages)){
    assert.equal(typeof value,'string','message is a string: '+key);
    assert.ok(value.trim()&&value===value.trim(),'message is not blank: '+key);
    assert.notEqual(value,key,'message differs from its key: '+key);
    assert.ok(/[А-Яа-я]/.test(value),'message is Russian: '+key);
  }
  for(const [expression,render] of definition.patterns){
    assert.equal(Object.prototype.toString.call(expression),'[object RegExp]','pattern is a regular expression');
    assert.equal(typeof render,'function','pattern has a function');
    assert.ok(!expression.global&&!expression.sticky,'pattern keeps no state');
  }
  for(const [context,table] of Object.entries(definition.contexts)){
    for(const [key,value] of Object.entries(table))assert.ok(value===null||typeof value==='string',context+' entry: '+key);
  }
});

test('static text of every page is translated',async()=>{
  const api=await ru();
  const expected={
    Home:'Главная','Key Range':'Ход клавиш',Programming:'Программирование','Lighting Effect':'Эффекты подсветки',Settings:'Настройки',Calibration:'Калибровка',
    'Back Light':'Подсветка клавиш','Under Light':'Подсветка снизу','Single Light':'Индивидуальная подсветка',
    Apply:'Применить',Cancel:'Отмена',Confirm:'Подтвердить',Standard:'Стандарт',Remap:'Переназначение',Media:'Медиа',
    'Keyboard not connected.':'Клавиатура не подключена.',
    'Press Fn + O on your keyboard to reset it. This also clears Hall Effect and lighting settings.':'Нажмите Fn + O на клавиатуре, чтобы выполнить сброс. Он также удалит настройки Hall Effect и подсветки.',
    'M6 Lite+ configuration interface MI02 not detected':'Интерфейс конфигурации M6 Lite+ MI02 не обнаружен',
    'Volume up':'Громкость выше','Left click':'Левый клик','Win Lock':'Блокировка Win',
    'Switching modes reboots the keyboard.':'Смена режима перезагружает клавиатуру.',
    'Connect your keyboard':'Подключите клавиатуру'
  };
  for(const [text,translation] of Object.entries(expected))assert.equal(api.t(text),translation);
});

test('sentences with a key, a count or a value keep the variable part',async()=>{
  const api=await ru();
  const expected=[
    ['Selected key: A','Выбранная клавиша: A'],
    ['Fn + Q: Back effect','Fn + Q: Эффект подсветки клавиш'],
    ['Apply color to 1 key','Применить цвет к 1 клавише'],
    ['Apply color to 2 keys','Применить цвет к 2 клавишам'],
    ['1 key selected','Выбрана 1 клавиша'],
    ['2 keys selected','Выбраны 2 клавиши'],
    ['5 keys selected','Выбрано 5 клавиш'],
    ['12 keys selected','Выбрано 12 клавиш'],
    ['21 keys selected','Выбраны 21 клавиша'],
    ['Apply to 3 keys','Применить к 3 клавишам'],
    ['Increase Speed','Больше: Скорость'],
    ['Layer 2','Слой 2'],
    ['The key fires once it has travelled 1.200 mm and resets below 0.800 mm.','Клавиша срабатывает после 1.200 мм хода и сбрасывается ниже 0.800 мм.'],
    ['A uses Media. Remap needs a Standard key.','A сейчас в режиме «Медиа». Для переназначения нужна стандартная клавиша.'],
    ['W uses DKS, which cannot be switched off.','W сейчас в режиме «DKS»; этот режим нельзя отключить.'],
    ['S is paired with W now. Disable that pair first.','S сейчас в паре с W. Сначала отключите эту пару.'],
    ['Standard · sends Q · HotKey on','Стандарт · отправляет Q · HotKey вкл.'],
    ['Media · Volume up','Медиа · Громкость выше'],
    ['DKS · left click · 20 ms','DKS · левый клик · 20 мс'],
    ['FN / Layer · FN2','FN / Слой · FN2'],
    ['Snap Tap · with D · key disabled','Snap Tap · вместе с D · клавиша отключена'],
    ['Rapid Trigger · Trig 0.200 mm · Release 0.180 mm','Rapid Trigger · нажатие 0.200 мм · отпускание 0.180 мм'],
    ['Returns A to Standard and enables it.','Возвращает A в стандарт и включает её.'],
    ['Reset A to Standard','Вернуть A в стандарт'],
    ['Reset key to Standard','Вернуть клавишу в стандарт'],
    ['Reset SPACE','Сбросить SPACE'],
    ['→ left click','→ левый клик'],
    ['Highlight applied. Device readback and preservation of other sections verified.','Highlight: применено. Чтение подтверждено, остальные разделы сохранены.'],
    ['5 min','5 мин'],
    ['23 ms','23 мс'],
    ['Key enabled. Configuration readback verified. Saved to device memory automatically.','Клавиша включена. Конфигурация подтверждена чтением. Автоматически сохранено в память устройства.'],
    ['Under Light speed applied; configuration readback verified. Saved to device memory automatically.','Скорость подсветки снизу: применено; конфигурация подтверждена чтением. Автоматически сохранено в память устройства.'],
    ['Volume up applied and verified by readback.','Громкость выше: применено и подтверждено чтением.'],
    ['Device read timed out (12/40 packets)','Время чтения с устройства истекло (12/40 пакетов)'],
    ['M6 Lite+ not detected. Original HE profile restored. Backup: C:\\backups\\b.bin','Клавиатура M6 Lite+ не обнаружена. Исходные данные восстановлены (профиль HE). Резервная копия: C:\\backups\\b.bin'],
    ['Reset 64 keys to Standard.','64 клавиши возвращены в стандарт.'],
    ['Enter a whole number from 10 to 100.','Введите целое число от 10 до 100.'],
    ['Calibrate 3 selected switches','Калибровать 3 выбранных переключателя'],
    ['Import HE into M2','Импорт HE в M2'],
    ['Imported and verified M1: 64 switches changed.','Импортировано и подтверждено в M1: изменено 64 переключателя.'],
    ['Single Light turned off for 1 key.','Индивидуальная подсветка выключена для 1 клавиши.'],
    ['Saturation 50%, brightness 80%','Насыщенность 50%, яркость 80%']
  ];
  for(const [text,translation] of expected)assert.equal(api.t(text),translation,text);
});

test('the names of keys stay as they are printed on the board',async()=>{
  const api=await ru();
  // A key tooltip on the Home page is a factory shortcut: its action is
  // translated, the key it names is not.
  assert.equal(api.t('Fn + K: Home','shortcut'),'Fn + K: Home');
  assert.equal(api.t('Fn + K: Home'),'Fn + K: Главная');
  assert.equal(api.t('Home','shortcut'),'Home');
  assert.equal(api.translate('Home','shortcut'),null);
  assert.equal(api.t('Fn + P: Print Screen','shortcut'),'Fn + P: Print Screen');
  assert.equal(api.t('Fn + Q: Back effect','shortcut'),'Fn + Q: Эффект подсветки клавиш');
  assert.equal(api.t('Reset','shortcut'),'Сброс');
});

test('text the pack does not know, data and key legends stay as they are',async()=>{
  const api=await ru();
  for(const text of ['Some untranslated sentence','M1','FN2','SPACE','0.200','#FF00FF','BeastMode','50%','12:34:56','LIVE · 12/110 switches · frames 5']){
    assert.equal(api.t(text),text);
    assert.equal(api.translate(text),null,text);
  }
});

test('Russian plural forms follow the number',()=>{
  const api=load();
  const word=count=>count+' '+api.plural(count,'клавиша','клавиши','клавиш');
  assert.equal(word(1),'1 клавиша');
  assert.equal(word(2),'2 клавиши');
  assert.equal(word(5),'5 клавиш');
  assert.equal(word(11),'11 клавиш');
  assert.equal(word(21),'21 клавиша');
});

test('every message is a string the application writes',()=>{
  const skip=new Set(['ui-i18n.js','ui-i18n-ru.js','ui-i18n.test.js','hid.js']);
  const roots=[__dirname,path.join(__dirname,'..','fef4','MMPanel','M6-Lite-Control-Web','web')];
  const sources=roots.filter(fs.existsSync).flatMap(root=>fs.readdirSync(root).filter(name=>/\.(?:js|cjs|jsx|html|mjs|json)$/.test(name)&&!skip.has(name)&&!/\.test\./.test(name)).map(name=>fs.readFileSync(path.join(root,name),'utf8')));
  assert.ok(sources.length>10,'the sources are found');
  // Assembled on screen out of parts, written by a stylesheet, or only
  // reachable through a pattern.
  const composed=new Set([
    '10 to 100 ms between repeats', 'Reset key to Standard', 'Reset key', 'Turn off for selected keys', 'Single Light on', 'Single Light off',
    'The key sends itself again every 23 ms until it is released.',
    'States: OK saved range · Not calibrated factory baseline · Pending awaiting measurement · Error unexpected range · Empty both values zero.'
  ]);
  const definition=pack();
  const missing=Object.keys(definition.messages).filter(key=>!composed.has(key)&&!sources.some(source=>source.includes(key)));
  assert.deepEqual(missing,[],'messages that no source writes');
});
