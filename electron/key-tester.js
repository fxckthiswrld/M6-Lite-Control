'use strict';
// Keyboard tester: renders the M6 Lite+ physical layout and lights up the caps
// that the browser reports. Built with the same geometry and tokens as the
// board on the Key Range page, so it reads as part of this app.
(function(){
  const layoutPromise=fetch('keyboard-layout.json').then(r=>r.json());
  // Base geometry the percentages are measured against: the board's intrinsic
  // 1120 x 370 shape, matching the Key Range board.
  const TESTER_BASE_W=1120, TESTER_BASE_H=370;

  // DOM `code` for each cap. Digits and letters are derived; the rest are the
  // labels that differ from their code, plus left/right duplicates.
  const LABEL_CODES={
    'ESC':'Escape','BACK':'Backspace','TAB':'Tab','CAPS':'CapsLock','ENTER':'Enter',
    'DEL':'Delete','SPACE':'Space','WIN':'MetaLeft','CTRL':'ControlLeft',
    '↑':'ArrowUp','↓':'ArrowDown','←':'ArrowLeft','→':'ArrowRight',
    '-':'Minus','=':'Equal','[':'BracketLeft',']':'BracketRight','\\':'Backslash',
    ';':'Semicolon',"'":'Quote',',':'Comma','.':'Period','/':'Slash'
  };
  const SLOT_CODES={'3:0':'ShiftLeft','3:11':'ShiftRight','4:2':'AltLeft','4:9':'AltRight'};
  function codeFor(key){
    if(SLOT_CODES[key.id])return SLOT_CODES[key.id];
    if(/^[0-9]$/.test(key.label))return 'Digit'+key.label;
    if(/^[A-Z]$/.test(key.label))return 'Key'+key.label;
    return LABEL_CODES[key.label]||'';
  }
  function labelForKey(key){
    if(key.label==='FN')return 'FN';
    return key.label||'';
  }

  const dialog=document.createElement('dialog');
  dialog.id='key-tester';
  dialog.className='tester-dialog';
  dialog.setAttribute('aria-label','Keyboard tester');
  dialog.innerHTML=
    '<div class="tester-shell">'+
      '<header class="tester-header">'+
        '<div class="tester-heading">'+
          '<h2>Keyboard tester</h2>'+
          '<p>Press any key to check that it registers.</p>'+
        '</div>'+
        '<div class="tester-actions">'+
          '<button type="button" id="tester-reset" class="secondary">Reset</button>'+
          '<button type="button" id="tester-close" class="tester-close secondary" aria-label="Close keyboard tester">×</button>'+
        '</div>'+
      '</header>'+
      '<div class="tester-stats">'+
        '<div class="tester-stat"><span>Pressed</span><b id="tester-held">0</b></div>'+
        '<div class="tester-stat"><span>Tested</span><b id="tester-tested">0</b></div>'+
        '<div class="tester-stat"><span>Missing</span><b id="tester-missing">0</b></div>'+
        '<div class="tester-stat tester-stat-wide"><span>Last key</span><b id="tester-last">—</b></div>'+
      '</div>'+
      '<div class="tester-board" id="tester-board" role="group" aria-label="Keyboard layout"></div>'+
      '<div class="tester-foot">'+
        '<div class="tester-log" id="tester-log" role="log" aria-live="polite" aria-label="Recent key presses"></div>'+
      '</div>'+
    '</div>';
  document.body.appendChild(dialog);

  // The Settings screen owns the visible trigger; this hidden node is the hook
  // the bundled UI clicks by id.
  const hook=document.createElement('button');
  hook.id='open-key-tester';
  hook.type='button';
  hook.hidden=true;
  document.body.appendChild(hook);

  const $=id=>dialog.querySelector('#'+id);
  const board=$('tester-board'),logEl=$('tester-log');

  let keys=[];            // [{el, code, label}]
  const byCode=new Map();
  const held=new Set();
  const tested=new Set();
  let lastLabel='—';
  let listening=false;

  function render(layout){
    board.replaceChildren();
    if(typeof keyPlacement!=='function'){
      board.textContent='Keyboard layout unavailable.';
      return;
    }
    // Percentages on both axes let the board keep its shape at any width; the
    // board element owns the aspect ratio (BASE_W / BASE_H).
    const box=keyPlacement(layout);
    const insetX=0.8, topPx=18, pitchPx=1.65, capPx=62;
    keys=layout.map(key=>{
      const el=document.createElement('div');
      el.className='tester-key';
      const left=insetX+(key.x-box.minX)/box.spanX*(100-insetX*2);
      const width=key.width/box.spanX*(100-insetX*2);
      const top=(topPx+(key.y-box.minY)*pitchPx)/TESTER_BASE_H*100;
      el.style.cssText=`left:${left.toFixed(4)}%;width:${width.toFixed(4)}%;`+
        `top:${top.toFixed(4)}%;height:${(capPx/TESTER_BASE_H*100).toFixed(4)}%;`;
      el.textContent=labelForKey(key);
      const code=codeFor(key);
      el.dataset.code=code;
      board.appendChild(el);
      return {el,code,label:labelForKey(key)};
    });
    for(const k of keys)if(k.code&&!byCode.has(k.code))byCode.set(k.code,k);
    paint();
  }

  function paint(){
    for(const k of keys){
      k.el.classList.toggle('is-held',!!k.code&&held.has(k.code));
      k.el.classList.toggle('is-tested',!!k.code&&tested.has(k.code));
      k.el.classList.toggle('is-untested',!!k.code&&!tested.has(k.code));
    }
    $('tester-held').textContent=String(held.size);
    $('tester-tested').textContent=tested.size+' / '+keys.filter(k=>k.code).length;
    $('tester-missing').textContent=String(keys.filter(k=>k.code&&!tested.has(k.code)).length);
    $('tester-last').textContent=lastLabel;
  }

  function pushLog(text){
    const row=document.createElement('div');
    row.className='tester-log-row';
    row.textContent=text;
    logEl.prepend(row);
    while(logEl.children.length>40)logEl.lastElementChild.remove();
  }

  function onKeyDown(event){
    if(!listening)return;
    event.preventDefault();
    const code=event.code||'';
    const key=byCode.get(code);
    const label=key?key.label:(event.key&&event.key!=='Unidentified'?event.key:code||'?');
    held.add(code);
    if(key){tested.add(code);}
    lastLabel=label;
    pushLog((event.repeat?'repeat · ':'')+label+(code?'  '+code:''));
    paint();
  }
  function onKeyUp(event){
    if(!listening)return;
    event.preventDefault();
    held.delete(event.code||'');
    paint();
  }
  // A keyup is lost when focus leaves the page mid-press, so drop held state.
  function onBlur(){
    if(!listening||!held.size)return;
    held.clear();
    paint();
  }

  function reset(){
    held.clear();tested.clear();lastLabel='—';
    logEl.replaceChildren();
    paint();
  }

  function startListening(){
    if(listening)return;
    listening=true;
    window.addEventListener('keydown',onKeyDown,true);
    window.addEventListener('keyup',onKeyUp,true);
    window.addEventListener('blur',onBlur);
  }
  function stopListening(){
    if(!listening)return;
    listening=false;
    window.removeEventListener('keydown',onKeyDown,true);
    window.removeEventListener('keyup',onKeyUp,true);
    window.removeEventListener('blur',onBlur);
    held.clear();
  }

  async function open(){
    if(typeof busy!=='undefined'&&busy)return;
    if(!dialog.open)dialog.showModal();
    if(!keys.length){
      try{render(await layoutPromise);}
      catch(error){board.textContent='Keyboard layout unavailable.';}
    }
    reset();
    startListening();
  }
  function close(){
    stopListening();
    if(dialog.open)dialog.close();
  }

  hook.addEventListener('click',open);
  $('tester-close').addEventListener('click',close);
  $('tester-reset').addEventListener('click',reset);
  dialog.addEventListener('close',stopListening);
  dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
  // Clicking the backdrop closes, matching the other dialogs in the app.
  dialog.addEventListener('click',event=>{if(event.target===dialog)close();});

  window.m6KeyboardTester={open,close};
})();
