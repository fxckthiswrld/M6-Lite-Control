'use strict';
// shadcn sliders paint the filled range, which CSS cannot derive from a native
// input's value. Keep a --pct custom property in sync so the track gradient in
// ui.settings.css can render the fill.
(function(){
  function update(input){
    if(input.tagName!=='INPUT'||input.type!=='range')return;
    const min=Number(input.min||0),max=Number(input.max||100),value=Number(input.value||0);
    const span=max-min;
    const pct=span>0?Math.min(100,Math.max(0,((value-min)/span)*100)):0;
    input.style.setProperty('--pct',pct+'%');
  }
  function applyAll(){
    for(const input of document.querySelectorAll('#settings-panel input[type="range"]'))update(input);
  }
  // Values arrive asynchronously from the device read, so re-sync on the app's
  // own lifecycle events plus a couple of frames after each one.
  function applySoon(){
    applyAll();
    requestAnimationFrame(()=>{applyAll();requestAnimationFrame(applyAll);});
    setTimeout(applyAll,120);
    setTimeout(applyAll,400);
  }

  document.addEventListener('input',event=>{
    const target=event.target;
    if(target instanceof HTMLInputElement&&target.type==='range'&&target.closest('#settings-panel'))update(target);
  },true);
  document.addEventListener('change',event=>{
    const target=event.target;
    if(target instanceof HTMLInputElement&&target.type==='range'&&target.closest('#settings-panel'))update(target);
  },true);

  for(const name of ['m6-page','m6-busy','m6-preview','m6-device-status'])window.addEventListener(name,applySoon);

  const target=document.getElementById('app-shell')||document.body;
  let queued=false;
  new MutationObserver(()=>{
    if(queued)return;
    queued=true;
    requestAnimationFrame(()=>{queued=false;applyAll();});
  }).observe(target,{childList:true,subtree:true,attributes:true,attributeFilter:['value','style']});

  applySoon();
})();
