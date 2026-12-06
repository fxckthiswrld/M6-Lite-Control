'use strict';
// The React bundle ships the sidebar routes with Unicode symbol glyphs (⌂ ⌁ ⌘ ☼ ⚙).
// They render with different weights, baselines and families per OS, so the nav
// icons never match. Swap them for one lucide (shadcn) stroke set instead.
(function(){
  const ICONS={
    home:'<path d="m3 9.5 9-7 9 7V20a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1Z"/>',
    range:'<path d="M4 12h16"/><path d="m7 9-3 3 3 3"/><path d="m17 9 3 3-3 3"/>',
    programming:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    lighting:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="M4.9 4.9 6.3 6.3"/><path d="M17.7 17.7l1.4 1.4"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="M4.9 19.1 6.3 17.7"/><path d="M17.7 6.3l1.4-1.4"/>',
    settings:'<path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.3.2a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.4a2 2 0 0 1-1 1.8l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.3.2a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.3-.2a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.8v-.4a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.3-.2a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2Z"/><circle cx="12" cy="12" r="3"/>',
  };
  // Glyph -> icon name, as shipped by the bundle.
  const GLYPHS={'\u2302':'home','\u2301':'range','\u2318':'programming','\u263C':'lighting','\u2699':'settings'};

  function svg(name){
    const body=ICONS[name];if(!body)return null;
    const el=document.createElementNS('http://www.w3.org/2000/svg','svg');
    el.setAttribute('viewBox','0 0 24 24');
    el.setAttribute('fill','none');
    el.setAttribute('stroke','currentColor');
    el.setAttribute('stroke-width','1.75');
    el.setAttribute('stroke-linecap','round');
    el.setAttribute('stroke-linejoin','round');
    el.setAttribute('aria-hidden','true');
    el.setAttribute('focusable','false');
    el.classList.add('route-icon-svg');
    el.innerHTML=body;
    return el;
  }

  function apply(){
    for(const slot of document.querySelectorAll('.route-button .route-icon')){
      if(slot.querySelector('.route-icon-svg'))continue;
      const glyph=(slot.textContent||'').trim();
      const name=GLYPHS[glyph];
      if(!name)continue;
      const icon=svg(name);
      if(!icon)continue;
      slot.textContent='';
      slot.append(icon);
    }
  }

  apply();
  const target=document.getElementById('app-shell')||document.body;
  new MutationObserver(apply).observe(target,{childList:true,subtree:true,characterData:true});
})();
