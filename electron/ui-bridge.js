'use strict';
// Adapt the existing verified controllers without duplicating USB state in React.
const originalNavigation=[...document.querySelectorAll('aside .nav')];
// The legacy form is the model behind the studios: ui-bridge.js groups it by
// its headings, builds pickers from its option labels and mirrors its status
// lines into the React views. The localisation (ui-i18n.js) therefore leaves
// these panels in English and translates the views and the visible pages.
for(const panel of [hePanel,advancedPanel,remapPanel,pendingPanel,lightingPanel,presetPanel])if(panel)panel.setAttribute('translate','no');
document.querySelector('aside').id='legacy-navigation';
const homePanel=document.createElement('section');homePanel.id='home-content';document.querySelector('main').append(homePanel);
const selectedKeyCard=document.querySelector('.panel-head .selected-switch')?.parentElement;if(selectedKeyCard)selectedKeyCard.style.display='none';
const sectionToolbar=document.createElement('div');sectionToolbar.id='section-toolbar';$('keyboard').before(sectionToolbar);
const lightingTabs=document.createElement('div');lightingTabs.id='lighting-tabs';lightingTabs.hidden=true;lightingPanel.before(lightingTabs);
// The shadcn lighting studio (lighting-studio.jsx) renders here. The legacy
// form below it stays in the DOM as its model and is never shown.
const lightingStudio=document.createElement('div');lightingStudio.id='lighting-studio';lightingStudio.hidden=true;lightingPanel.before(lightingStudio);
const programmingTabs=document.createElement('div');programmingTabs.id='programming-tabs';remapPanel.before(programmingTabs);
programmingTabs.before(presetPanel);
const programmingGroups={};
for(const panel of [remapPanel,advancedPanel]){let group='';for(const node of [...panel.children]){
 if(node.tagName==='H2'){group=node.textContent;(programmingGroups[group]??=[]).push(node);continue;}
 if(!group||node.tagName==='HR'||node.dataset.action==='programming-back'){node.hidden=true;continue;}
 (programmingGroups[group]??=[]).push(node);
}}
if(programmingGroups.Modify){
 programmingGroups.Remap=[...(programmingGroups.Remap||[]),...programmingGroups.Modify];
 delete programmingGroups.Modify;
}
let programmingView='Remap';
const programmingCards={};
function programmingTab(tab){if(busy)return;fillRemap();fillLayer();fillMedia();fillModify();fillHotKey();showPairState();showDksState();syncProgrammingSelection();programmingView=tab;for(const [name,nodes] of Object.entries(programmingGroups))for(const node of nodes)node.hidden=false;showProgrammingGroup(programmingGroup);
 if(uiPage==='programming'){remapPanel.hidden=false;advancedPanel.hidden=false;for(const panel of [remapPanel,advancedPanel]){panel.classList.remove('tab-enter');void panel.offsetWidth;panel.classList.add('tab-enter');}}
}
const programmingLayout=document.createElement('div');programmingLayout.id='programming-layout';
const programmingWorkspace=document.createElement('div');programmingWorkspace.className='programming-workspace';
const programmingOverview=document.createElement('div');programmingOverview.className='programming-overview';
// Two columns, as in the reference: the "Add advanced key" picker with its
// editor on the left, the configured-key list on the right.
const programmingMain=document.createElement('div');programmingMain.className='programming-col programming-col-main';
const programmingSideCol=document.createElement('div');programmingSideCol.className='programming-col programming-col-side';
// Picker card: one option per action type. Each option is a shadcn Item
// (media tile + title + description) that opens the matching editor.
const programmingPicker=document.createElement('section');programmingPicker.className='programming-picker';
const programmingPickerHead=document.createElement('div');programmingPickerHead.className='programming-card-head';
const programmingPickerTitle=document.createElement('h3');programmingPickerTitle.textContent='Add advanced key';
programmingPickerHead.append(programmingPickerTitle);
const programmingGroupBar=document.createElement('div');programmingGroupBar.className='programming-group-bar';programmingGroupBar.setAttribute('role','list');programmingGroupBar.setAttribute('aria-label','Advanced key type');
programmingPicker.append(programmingPickerHead,programmingGroupBar);
// Editor card: the header names the selected action, the body holds its controls.
const programmingEditor=document.createElement('section');programmingEditor.className='programming-editor';
const programmingEditorHead=document.createElement('div');programmingEditorHead.className='programming-card-head';
const programmingEditorTitle=document.createElement('h3');programmingEditorTitle.textContent='Remap';
programmingEditorHead.append(programmingEditorTitle);
const programmingPanels=document.createElement('div');programmingPanels.className='programming-group-panels';
programmingEditor.append(programmingEditorHead,programmingPanels);
programmingMain.append(programmingPicker,programmingEditor);
programmingSideCol.append(programmingOverview);
programmingWorkspace.append(programmingMain,programmingSideCol);
programmingLayout.append(programmingWorkspace);remapPanel.before(programmingLayout);programmingWorkspace.append(remapPanel,advancedPanel);
const programmingGroupPanels={},programmingGroupButtons={};
let programmingOffCard=null;
let programmingGroup='Remap',programmingSlot=null;
function setProgrammingSlot(id){
 programmingSlot=programmingSlot===id?null:id;
 for(const slot of document.querySelectorAll('.programming-slot')){
  const target=slot.dataset.dksSlot?`dks-${slot.dataset.dksSlot}`:slot.dataset.pairSlot?`pair-${slot.dataset.pairSlot}`:null;
  slot.classList.toggle('picking',target===programmingSlot);
 }
 const dksHint=$('dks-slot-hint'),pairHint=$('pair-slot-hint');
 if(dksHint)dksHint.textContent=programmingSlot?.startsWith('dks-')?'Tap a key on the keyboard above to assign it. Click the slot again to cancel.':'';
 if(pairHint)pairHint.textContent=programmingSlot?.startsWith('pair-')?'Tap a key on the keyboard above to assign it. Click the slot again to cancel.':'';
}
// Picker options: one per action type. Modify does not have its own option —
// it is the right half of the Remap card (source remap + advanced action),
// and HotKey is a toggle inside that card.
const PROGRAMMING_OPTIONS=[
 ['Remap','Remap','One key fires a different key'],
 ['Layer assignment','FN / Layer','Hold Fn for a second layer'],
 ['Media','Media','Volume, playback and system keys'],
 ['DKS','Dynamic Keystroke','1 to 4 functions by press depth'],
 ['Snap Tap / SOCD','Instant Release','Two keys together pick one direction']
];
// Simple stroke glyphs (lucide-style) so the tiles match the sidebar icon set.
const PROGRAMMING_ICONS={
 Remap:'<rect x="3" y="6" width="7" height="12" rx="1.5"/><path d="M13 12h8"/><path d="m18 9 3 3-3 3"/>',
 'Layer assignment':'<rect x="3" y="4" width="18" height="6" rx="1.5"/><rect x="3" y="14" width="18" height="6" rx="1.5"/>',
 Media:'<path d="M9 18V6l11-2v12"/><circle cx="6" cy="18" r="3"/><circle cx="17" cy="16" r="3"/>',
 DKS:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 9h4"/><path d="M7 13h6"/><path d="M7 17h3"/>',
 'Snap Tap / SOCD':'<rect x="3" y="6" width="6" height="12" rx="1.5"/><rect x="15" y="6" width="6" height="12" rx="1.5"/><path d="M10 12h4"/>'
};
function programmingIcon(name){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');
 svg.setAttribute('stroke-width','1.75');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
 svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');svg.classList.add('programming-option-icon');
 svg.innerHTML=PROGRAMMING_ICONS[name]||PROGRAMMING_ICONS.Remap;return svg;
}
for(const [key,title,desc] of PROGRAMMING_OPTIONS){
 const panel=document.createElement('div');panel.className='programming-group-panel';panel.dataset.group=key;programmingPanels.append(panel);programmingGroupPanels[key]=panel;
 const button=document.createElement('button');button.type='button';button.className='programming-option';button.dataset.group=key;
 button.setAttribute('aria-pressed','false');button.dataset.state='off';
 const media=document.createElement('span');media.className='programming-option-media';media.append(programmingIcon(key));
 const content=document.createElement('span');content.className='programming-option-content';
 const titleNode=document.createElement('span');titleNode.className='programming-option-title';titleNode.textContent=title;
 const descNode=document.createElement('span');descNode.className='programming-option-desc';descNode.textContent=desc;
 content.append(titleNode,descNode);button.append(media,content);
 button.onclick=()=>showProgrammingGroup(key);programmingGroupBar.append(button);programmingGroupButtons[key]=button;
}
function showProgrammingGroup(name){
 if(!programmingGroupPanels[name])name='Remap';programmingGroup=name;
 for(const [key,panel] of Object.entries(programmingGroupPanels))panel.hidden=key!==name;
 for(const [key,button] of Object.entries(programmingGroupButtons)){
  const on=key===name;button.dataset.state=on?'on':'off';button.setAttribute('aria-pressed',String(on));
 }
 const option=PROGRAMMING_OPTIONS.find(([key])=>key===name);
 if(programmingEditorTitle)programmingEditorTitle.textContent=option?option[1]:name;
}
const presetCard=document.createElement('details');presetCard.className='programming-card';presetCard.open=true;const presetSummary=document.createElement('summary');presetSummary.textContent='Quick Settings';presetCard.append(presetSummary,presetPanel);programmingOverview.append(presetCard);
// Reset actions belong to Quick Settings. Reset-all duplicates the device
// reset without leaving the page; reset-selected targets the board selection.
const presetReset=document.createElement('div');presetReset.className='programming-reset-actions';
presetReset.innerHTML='<button id="programming-reset-all" class="secondary">Reset all keys to Standard</button><button id="programming-reset-selected" class="secondary">Reset selected key</button><p id="programming-reset-all-status" role="status"></p>';
presetCard.append(presetReset);
presetCard.querySelector('#programming-reset-all').onclick=programmingResetAll;
presetCard.querySelector('#programming-reset-selected').onclick=()=>{
 if(busy||!programming){return;}
 const id=$('remap-source')?.value||selectedId;if(!id)return;
 $('remap-source').value=id;$('programming-reset').click();
};
for(const [name,nodes] of Object.entries(programmingGroups)){
 if(name==='Off / Enable key'){
  // Keep Off / Enable as a labelled section of the Remap card instead of
  // dropping it: the enable toggle and its Apply button still belong there.
  const offCard=document.createElement('section');offCard.className='programming-off-card';offCard.dataset.programmingGroup=name;
  for(const node of nodes){if(node.tagName==='H2'){node.remove();continue;}node.hidden=false;offCard.append(node);}
  programmingOffCard=offCard;
  continue;
 }
 const card=document.createElement('details');card.className='programming-card';card.dataset.programmingGroup=name;const summary=document.createElement('summary');summary.textContent=name==='Layer assignment'?'FN / Layer assignment':name==='Snap Tap / SOCD'?'Snap Tap / SOCD':name;card.append(summary);for(const node of nodes){if(node.tagName==='H2')node.hidden=true;node.hidden=false;card.append(node);}programmingCards[name]=card;
}
// The renderer merges the Modify group into Remap, so the Modify nodes (H2,
// its field grid and note) live inside the Remap card. Requirement: drop that
// raw Modify form and keep only the HotKey toggle in its place.
const remapCard=programmingCards.Remap;
if(remapCard){
 const dropped=[];
 let afterModify=false;
 for(const child of [...remapCard.children]){
  if(child.tagName==='H2'&&child.textContent.trim()==='Modify'){afterModify=true;child.hidden=true;dropped.push(child);continue;}
  if(afterModify){child.hidden=true;dropped.push(child);}
 }
 // programmingTab() re-shows every node in the group lists on each switch, so
 // prune the dropped Modify nodes from those lists — otherwise they come back.
 for(const name of Object.keys(programmingGroups)){
  programmingGroups[name]=programmingGroups[name].filter(node=>!dropped.includes(node));
 }
 const hotkeyCard=programmingCards.HotKey;
 if(hotkeyCard){
  const hotkeyRow=hotkeyCard.querySelector('.modify-hotkey-row');
  if(hotkeyRow){hotkeyRow.hidden=false;remapCard.append(hotkeyRow);}
  // #hotkey-source and the status nodes must stay reachable, so the card stays
  // in the DOM but hidden (it is not a visible section any more).
  hotkeyCard.hidden=true;remapCard.append(hotkeyCard);
 }
}
if(programmingOffCard&&remapCard){
 // Quick Settings now owns "Reset selected key", so hide the duplicate button
 // here but keep #programming-reset clickable (its status line still reports).
 const dupReset=programmingOffCard.querySelector('#programming-reset');
 if(dupReset)dupReset.hidden=true;
 remapCard.append(programmingOffCard);
}
// Each action's card is the body of its own picker panel, so choosing an
// option swaps the editor contents in place.
for(const [key] of PROGRAMMING_OPTIONS){const card=programmingCards[key];if(!card)continue;card.open=true;card.querySelector('summary').hidden=true;programmingGroupPanels[key].append(card);}
showProgrammingGroup('Remap');
// Reset-all lives in Quick Settings, not in a Configured-keys card (the key
// map on the board already shows every assignment).
function programmingResetAll(){
 const status=$('programming-reset-all-status');
 if(busy||!programming)return;
 if(!window.confirm('Reset all programming assignments for this profile to Standard?\n\nA backup will be kept, but automatic undo is unavailable.'))return;
 setBusy(true);if(status)status.textContent='Resetting all keys...';
 window.keyboard.resetAllProgramming({layer}).then(reply=>{
  if(!reply.ok)throw new Error(reply.error);
  programming=reply.result;
  fillRemap();fillLayer();fillMedia();fillModify();fillHotKey();showPairState();showDksState();syncProgrammingSlots();updateProgrammingIndicators();
  if(status)status.textContent=`Reset ${reply.result.resetCount} keys to Standard.`;
 }).catch(error=>{if(status)status.textContent=error.message;})
  .finally(()=>setBusy(false));
}
function programmingKeyLabel(id){if(typeof id==='string'&&id.startsWith('key:'))return keyTargets.find(target=>target.id===id)?.label||id;return profile?.layout.find(key=>key.id===id)?.label||id;}
function syncProgrammingSlots(){
 const source=$('dks-source')?.value,target=$('dks-target')?.value;
 if($('dks-source-box')){$('dks-source-box').textContent=source?programmingKeyLabel(source):'Assign';$('dks-source-box').parentElement.classList.toggle('assigned',!!source);}
 if($('dks-target-box')){const text=target?(target.startsWith('mouse:')?target.slice(6):programmingKeyLabel(target)):'Assign';$('dks-target-box').textContent=text;$('dks-target-box').parentElement.classList.toggle('assigned',!!target);}
 const first=$('pair-first')?.value,second=$('pair-second')?.value;
 if($('pair-first-box')){$('pair-first-box').textContent=first?programmingKeyLabel(first):'Assign';$('pair-first-box').parentElement.classList.toggle('assigned',!!first);}
 if($('pair-second-box')){$('pair-second-box').textContent=second?programmingKeyLabel(second):'Assign';$('pair-second-box').parentElement.classList.toggle('assigned',!!second);}
 const mode=$('pair-mode')?.value;for(const button of document.querySelectorAll('[data-pair-mode]'))button.setAttribute('aria-pressed',String(button.dataset.pairMode===mode));
 // Remap / Media / Layer slots mirror their hidden selects.
 for(const id of ['remap-source','remap-target','media-source','layer-source']){
  const box=$(id+'-box');if(!box)continue;
  const value=$(id)?.value||'';
  box.textContent=value?programmingKeyLabel(value):'Assign';
  box.parentElement.classList.toggle('assigned',!!value);
 }
}
function renderProgrammingSlots(){
 const dksCard=programmingCards['DKS'],snapCard=programmingCards['Snap Tap / SOCD'];
 if(dksCard&&!dksCard.querySelector('.programming-slot-grid')){
  const controls=dksCard.querySelector('.controls');
  controls.insertAdjacentHTML('beforebegin','<div class="programming-slot-grid"><button type="button" class="programming-slot" data-dks-slot="source"><span>Key 1 · Source</span><b id="dks-source-box">Assign</b></button><button type="button" class="programming-slot" data-dks-slot="target"><span>Key 2 · Target</span><b id="dks-target-box">Assign</b></button></div><p class="programming-slot-hint" id="dks-slot-hint" role="status"></p><div class="programming-preset-row"><span>Preset bindings</span>'+['W','A','S','D'].map(label=>'<button type="button" data-dks-preset="'+label+'">'+label+'</button>').join('')+'</div>');
  for(const slot of dksCard.querySelectorAll('[data-dks-slot]'))slot.onclick=()=>setProgrammingSlot('dks-'+slot.dataset.dksSlot);
  for(const button of dksCard.querySelectorAll('[data-dks-preset]'))button.onclick=()=>{const key=profile?.layout.find(item=>(item.label||'').toUpperCase()===button.dataset.dksPreset);if(!key)return;$('dks-target').value=key.id;$('dks-target').dispatchEvent(new Event('change'));syncProgrammingSlots();};
 }
 if(snapCard&&!snapCard.querySelector('.programming-slot-grid')){
  const controls=snapCard.querySelector('.controls'),intro=snapCard.querySelector('p');
  controls.insertAdjacentHTML('beforebegin','<div class="programming-slot-grid"><button type="button" class="programming-slot" data-pair-slot="first"><span>Key 1</span><b id="pair-first-box">Assign</b></button><button type="button" class="programming-slot" data-pair-slot="second"><span>Key 2</span><b id="pair-second-box">Assign</b></button></div><p class="programming-slot-hint" id="pair-slot-hint" role="status"></p><div class="programming-mode-row"><button type="button" data-pair-mode="5">Snap Tap</button><button type="button" data-pair-mode="6">SOCD / AD Cancel</button></div>');
  $('pair-mode').closest('label').style.setProperty('display','none');
  $('pair-second').closest('label').style.setProperty('display','none');
  for(const slot of snapCard.querySelectorAll('[data-pair-slot]'))slot.onclick=()=>setProgrammingSlot('pair-'+slot.dataset.pairSlot);
  for(const button of snapCard.querySelectorAll('[data-pair-mode]'))button.onclick=()=>{$('pair-mode').value=button.dataset.pairMode;syncProgrammingSlots();};
 }
 for(const id of ['dks-source','dks-target','pair-first','pair-second','pair-mode'])$(id)?.addEventListener('change',syncProgrammingSlots);
 for(const id of ['dks-apply','dks-disable','pair-apply','pair-disable'])$(id)?.addEventListener('click',()=>setTimeout(syncProgrammingSlots,50));
 syncProgrammingSlots();
}
renderProgrammingSlots();
// Remap, Media and Layer are driven by a source/target select that the header
// hides. Give each card clickable slots backed by those same selects, so a key
// is picked on the board instead of from a dropdown.
function renderSourceTargetSlots(name,{source,sourceLabel,target,targetLabel}){
 const card=programmingCards[name];if(!card||card.querySelector('.programming-slot-grid'))return;
 const grid=document.createElement('div');grid.className='programming-slot-grid';
 const holder=document.createElement('div');holder.innerHTML=
  `<button type="button" class="programming-slot" data-source-slot="${source}"><span>${sourceLabel}</span><b id="${source}-box">Assign</b></button>`+
  (target?`<button type="button" class="programming-slot" data-source-slot="${target}"><span>${targetLabel}</span><b id="${target}-box">Assign</b></button>`:'');
 grid.append(...holder.children);
 const first=card.querySelector('.controls');
 if(first)first.before(grid);else card.append(grid);
 for(const slot of grid.querySelectorAll('[data-source-slot]'))slot.onclick=()=>setProgrammingSlot(slot.dataset.sourceSlot);
}
renderSourceTargetSlots('Remap',{source:'remap-source',sourceLabel:'Key',target:'remap-target',targetLabel:'Replace with'});
renderSourceTargetSlots('Media',{source:'media-source',sourceLabel:'Key'});
renderSourceTargetSlots('Layer assignment',{source:'layer-source',sourceLabel:'Key'});
function programmingIconLabel(text){const value=String(text||'').trim();if(value.length<=3)return value;const abbreviations={'Backspace':'BACK','Print Screen':'PRT SC','Scroll Lock':'SLK','Pause':'PAUSE','Insert':'INS','Delete':'DEL','Home':'HOME','End':'END','Page Up':'PG UP','Page Down':'PG DN','Num Lock':'NUM','Num /':'NUM /','Num *':'NUM *','Num -':'NUM -','Num +':'NUM +','Num 7':'NUM 7','Num 8':'NUM 8','Num 9':'NUM 9','Num 4':'NUM 4','Num 5':'NUM 5','Num 6':'NUM 6','Num 1':'NUM 1','Num 2':'NUM 2','Num 3':'NUM 3','Num 0':'NUM 0','Num .':'NUM .','Num Enter':'NUM ENT','Caps Lock':'CAPS','Left Shift':'L-SH','Right Shift':'R-SH','Left Ctrl':'L-CTRL','Right Ctrl':'R-CTRL','Left Alt':'L-ALT','Right Alt':'R-ALT','Left Win':'L-WIN','Right Win':'R-WIN','Left Arrow':'←','Down Arrow':'↓','Up Arrow':'↑','Right Arrow':'→'};if(abbreviations[value])return abbreviations[value];const icons=[['media','♫'],['mouse','🖱'],['wheel','↕'],['snap','⇄'],['socd','⇄'],['dks','⌘'],['fn','Fn'],['layer','▱'],['reset','↺'],['disable','⏻'],['standard','⌨'],['keyboard','⌨'],['hotkey','⟳']];const match=icons.find(([word])=>value.toLowerCase().includes(word));return match?.[1]||value.slice(0,6).toUpperCase();}
const fullSizeKeyboardKeys=['Esc','F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12','Print Screen','Scroll Lock','Pause','1','2','3','4','5','6','7','8','9','0','-','=', 'Backspace','Insert','Home','Page Up','Num Lock','Num /','Num *','Num -','Tab','Q','W','E','R','T','Y','U','I','O','P','[',']','\\','Delete','End','Page Down','Num 7','Num 8','Num 9','Num +','Caps Lock','A','S','D','F','G','H','J','K','L',';','\'','Enter','Num 4','Num 5','Num 6','Left Shift','Z','X','C','V','B','N','M',',','.','/','Right Shift','Num 1','Num 2','Num 3','Num Enter','Left Ctrl','Left Win','Left Alt','Space','Right Alt','Right Win','Menu','Right Ctrl','Left Arrow','Down Arrow','Up Arrow','Right Arrow','Num 0','Num .'];
function renderProgrammingIconPicker(select){
 if(!select||select.dataset.iconPicker==='true')return;
 const picker=document.createElement('div');picker.className='programming-icon-picker';picker.setAttribute('role','listbox');picker.setAttribute('aria-label',select.previousElementSibling?.textContent||'Choose an option');
 const isBasic=value=>/^(ESC|[0-9]|[A-Z]|[=+\-_.;,:'"/\\`\[\]])$/i.test(String(value||'').trim());
 const addButton=(option,parent)=>{const button=document.createElement('button');button.type='button';button.className='programming-icon-option';button.dataset.value=option.value;button.title=option.textContent;button.setAttribute('aria-label',option.textContent);button.textContent=programmingIconLabel(option.textContent);if(option.value===select.value)button.classList.add('selected');button.onclick=()=>{select.value=option.value;select.dispatchEvent(new Event('change',{bubbles:true}));};parent.append(button);};
 const refresh=()=>{picker.replaceChildren();if(select.id==='remap-target'){const physical=[...select.options];for(const [title,options] of [['Basic Characters',physical.filter(option=>isBasic(option.textContent))],['Extended Characters',physical.filter(option=>!isBasic(option.textContent))]]){const section=document.createElement('section');section.className='programming-icon-section';const heading=document.createElement('h4');heading.textContent=title;section.append(heading);const grid=document.createElement('div');grid.className='programming-icon-grid';options.forEach(option=>addButton(option,grid));section.append(grid);picker.append(section);}}else{const grid=document.createElement('div');grid.className='programming-icon-grid';[...select.options].forEach(option=>addButton(option,grid));picker.append(grid);}};
 select.dataset.iconPicker='true';select.classList.add('programming-icon-select');select.after(picker);select.addEventListener('change',refresh);new MutationObserver(refresh).observe(select,{childList:true});refresh();
}
const programmingSourceIds=new Set(['remap-source','remap-target','modify-source','modify-target','modify-type','media-source','media-action','layer-source','layer-target','dks-source','dks-target','hotkey-source','pair-first','pair-second','pair-mode']);
for(const select of programmingLayout.querySelectorAll('select'))if(!programmingSourceIds.has(select.id))renderProgrammingIconPicker(select);
// The Media action picker becomes a grid of icon tiles (mute, volume, playback,
// system), mirroring the key library's icon grid. The native select stays in the
// DOM as the model: clicking a tile sets its value and dispatches change.
const MEDIA_ICONS={
 VOL_MUTE:'<path d="M11 5 6 9H3v6h3l5 4z"/><path d="m16 9 5 6"/><path d="m21 9-5 6"/>',
 VOL_UP:'<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
 VOL_DOWN:'<path d="M11 5 6 9H3v6h3l5 4z"/><path d="M16 9a5 5 0 0 1 0 6"/>',
 PLAY:'<path d="m7 4 13 8-13 8z"/>',
 PLAY_PREVIOUS:'<path d="M19 5v14"/><path d="m15 5-9 7 9 7z"/>',
 PLAY_NEXT:'<path d="M5 5v14"/><path d="m9 5 9 7-9 7z"/>',
 COMPUTER:'<rect x="3" y="4" width="18" height="12" rx="1.5"/><path d="M8 20h8"/><path d="M12 16v4"/>',
 CALC:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8"/><path d="M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>',
 MAIN_PAGE:'<path d="m3 10 9-7 9 7"/><path d="M5 9v11h14V9"/>',
 WWW_BACK:'<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
 WWW_FORWARD:'<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
 SAVE:'<path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h7"/><path d="M8 14h8v7H8z"/>',
 COPY:'<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/>',
 PASTE:'<rect x="8" y="3" width="8" height="4" rx="1"/><path d="M16 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2"/>',
 CUT:'<circle cx="6" cy="18" r="3"/><circle cx="18" cy="6" r="3"/><path d="M8 16 18 6"/><path d="M6 6 8 8"/>',
 REDO:'<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 15-6l3 3"/>',
 CANCEL:'<circle cx="12" cy="12" r="9"/><path d="m9 9 6 6"/><path d="m15 9-6 6"/>',
 NULL:'<circle cx="12" cy="12" r="9"/><path d="m5 19 14-14"/>'
};
function renderMediaGrid(){
 const select=$('media-action');if(!select)return;
 const host=select.closest('label');if(!host)return;
 let grid=$('media-icon-grid');
 if(!grid){
  grid=document.createElement('div');grid.id='media-icon-grid';grid.className='programming-icon-grid media-icon-grid';grid.setAttribute('role','listbox');grid.setAttribute('aria-label','Media action');
  select.classList.add('programming-icon-select');host.append(grid);
 }
 const actions=window.keyboard?.mediaActions||[];
 const draw=()=>{
  grid.replaceChildren();
  for(const action of actions){
   const btn=document.createElement('button');btn.type='button';btn.className='programming-icon-option media-icon-option';
   btn.dataset.value=action.id;btn.title=action.label;btn.setAttribute('aria-label',action.label);
   btn.classList.toggle('selected',select.value===action.id);
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
   svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');
   svg.setAttribute('stroke-width','1.75');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');
   svg.setAttribute('aria-hidden','true');svg.innerHTML=MEDIA_ICONS[action.id]||MEDIA_ICONS.NULL;
   const label=document.createElement('span');label.className='media-icon-label';label.textContent=action.label;
   btn.append(svg,label);
   btn.onclick=()=>{if(select.value===action.id)return;select.value=action.id;select.dispatchEvent(new Event('change',{bubbles:true}));draw();};
   grid.append(btn);
  }
 };
 select.addEventListener('change',draw);
 new MutationObserver(()=>{draw();}).observe(select,{childList:true});
 draw();
}
renderMediaGrid();
const settingsFooter=document.createElement('div');settingsFooter.id='settings-footer';settingsPanel.append(settingsFooter);
{
 const settingsHeading=settingsPanel.querySelector('small'),settingsFooterNode=settingsPanel.querySelector('#settings-footer'),settingsOptions=settingsPanel.querySelector('.device-options-grid');
 if(settingsOptions){
  const settingsGrid=document.createElement('div');settingsGrid.className='settings-grid';
  const settingsLeft=document.createElement('div');settingsLeft.className='settings-column';
  const settingsRight=document.createElement('div');settingsRight.className='settings-column settings-column-right';
  for(const node of [...settingsPanel.children])if(node!==settingsOptions&&node!==settingsHeading&&node!==settingsFooterNode)settingsLeft.append(node);
  settingsRight.append(settingsOptions);
  settingsGrid.append(settingsLeft,settingsRight);
  settingsPanel.replaceChildren(...[settingsHeading,settingsGrid,settingsFooterNode].filter(Boolean));
 }
}
const lightingGroups={back:[],under:[],single:[]};const lightingWrappers={};let lightGroup='back';
for(const node of [...lightingPanel.children]){if(node.tagName==='H2'&&node.textContent==='Under Light')lightGroup='under';if(node.tagName==='H2'&&node.textContent==='Single Light')lightGroup='single';lightingGroups[lightGroup].push(node);}
for(const [name,nodes] of Object.entries(lightingGroups)){const wrapper=document.createElement('section');wrapper.className=`lighting-layer-card lighting-${name}-card`;wrapper.dataset.lightingLayer=name;nodes.forEach(node=>wrapper.append(node));lightingPanel.append(wrapper);lightingWrappers[name]=wrapper;}
{
 const back=lightingWrappers.back;const under=lightingWrappers.under;const color=back.querySelector('#lighting-color-controls');
 if(color){
  const service=back.querySelector('.lighting-service-controls');
  const title=[...back.children].filter(node=>node.tagName==='SMALL'||(node.tagName==='H2'&&node.textContent==='Lighting control'));
  const global=back.querySelector('.lighting-global');
  // Back Light brightness belongs to the Back Light controls. Keep the existing
  // nodes and IDs so renderer handlers and device readback remain intact.
  const content=document.createElement('div');content.className='lighting-back-content';
  const colours=document.createElement('section');colours.className='lighting-colours-card';colours.innerHTML='<h3>Colors</h3>';colours.append(color);
  const effects=document.createElement('section');effects.className='lighting-effects-card';effects.innerHTML='<h3>Effects</h3>';
  const effectNodes=[...back.children].filter(node=>node!==service&&!title.includes(node)&&node!==global&&node!==color);
  effects.append(global,...effectNodes.filter(node=>node!==global));
  // The Back Light panel starts directly with its controls; the legacy
  // LIGHTING / Lighting control heading is intentionally removed.
  back.replaceChildren(...[service,content].filter(Boolean));
  content.append(colours,effects);
 }
 // Give Under Light the same compact, Wootility-style composition as Back Light.
 // Only containers move here; the original controls and their IDs stay intact.
 {
  const under=lightingWrappers.under;
  const underHeading=under.querySelector('h2');
  const underNodes=[...under.children];
  const underColourInput=under.querySelector('#underlight-color');
  const underColourControls=underColourInput?.closest('.controls');
  const underColourTitle=underColourControls?.previousElementSibling;
  const underColourApply=underColourControls?.nextElementSibling;
  const underColourNote=underColourApply?.nextElementSibling;
  const underMode=under.querySelector('#underlight-mode')?.closest('.controls');
  const underModeApply=under.querySelector('#underlight-apply');
  const underCurrent=under.querySelector('#underlight-current');
  const underStatus=under.querySelector('#underlight-status');
  const underSpeed=under.querySelector('#underlight-speed')?.closest('.lighting-section');
  const underBrightness=under.querySelector('#underlight-brightness')?.closest('.lighting-section');
  const underPowerTitle=[...under.children].find(node=>node.tagName==='H3'&&node.textContent==='Under Light power');
  const underPowerLabel=underPowerTitle?.nextElementSibling;
  const underPowerApply=underPowerLabel?.nextElementSibling;
  const underSyncTitle=[...under.children].find(node=>node.tagName==='H3'&&node.textContent==='Under Light synchronization');
  const underSyncLabel=underSyncTitle?.nextElementSibling;
  const underSyncApply=underSyncLabel?.nextElementSibling;
  const underSyncNote=underSyncApply?.nextElementSibling;
  if(underHeading&&underColourControls&&underMode){
   const content=document.createElement('div');content.className='lighting-under-content';
   const colours=document.createElement('section');colours.className='lighting-under-colours-card';colours.innerHTML='<h3>Colors</h3>';
   const effects=document.createElement('section');effects.className='lighting-under-effects-card';effects.innerHTML='<h3>Effects</h3>';
   const modeBlock=document.createElement('div');modeBlock.className='lighting-under-mode';
   [underCurrent,underMode,underModeApply,underStatus].filter(Boolean).forEach(node=>modeBlock.append(node));
   const colourBlock=document.createElement('div');colourBlock.className='lighting-under-colour';
   [underColourTitle,underColourControls,underColourApply,underColourNote].filter(Boolean).forEach(node=>colourBlock.append(node));
   colours.append(colourBlock);
   // Power is kept in the DOM for the verified renderer handlers, but is not
   // exposed in the Wootility-style Under Light controls.
   const powerService=document.createElement('div');powerService.className='underlight-service-controls';powerService.hidden=true;powerService.setAttribute('aria-hidden','true');
   [underPowerTitle,underPowerLabel,underPowerApply].filter(Boolean).forEach(node=>powerService.append(node));
   under.append(powerService);
   if(underSyncLabel)underSyncLabel.classList.add('toggle-row');
   [underBrightness,modeBlock,underSpeed,underSyncTitle,underSyncLabel,underSyncApply,underSyncNote].filter(Boolean).forEach(node=>effects.append(node));
   content.append(colours,effects);
   under.replaceChildren(underHeading);
   under.append(content);
   under.append(powerService);
   if(underSyncApply)underSyncApply.hidden=true;
   const syncInput=under.querySelector('#underlight-sync');
   if(syncInput)syncInput.addEventListener('change',()=>{if(!busy&&!syncInput.disabled)underSyncApply?.click();});
  }
 }
 // Single Light mirrors the Back/Under composition with Colors and Brightness cards.
 {
  const single=lightingWrappers.single;
  const activeLabel=single.querySelector('#single-active')?.closest('label');
  const activeApply=single.querySelector('#single-active-apply');
  const controls=single.querySelector('#single-keys')?.closest('.controls');
  const read=single.querySelector('#single-read');
  const apply=single.querySelector('#single-apply');
  const disable=single.querySelector('#single-disable');
  const status=single.querySelector('#single-status');
  const note=status?.nextElementSibling;
  const enabledLabel=single.querySelector('#single-enabled')?.closest('label');
  const keysLabel=single.querySelector('#single-keys')?.closest('label');
  const brightnessSection=single.querySelector('#single-brightness')?.closest('.lighting-section');
  if(enabledLabel)enabledLabel.classList.add('toggle-row');
  if(keysLabel)keysLabel.style.display='none';
  if(controls&&brightnessSection){
   const content=document.createElement('div');content.className='lighting-single-content';
   const colours=document.createElement('section');colours.className='lighting-single-colours-card';colours.innerHTML='<h3>Colors</h3>';
   const brightness=document.createElement('section');brightness.className='lighting-single-brightness-card';brightness.innerHTML='<h3>Brightness</h3>';
   [controls,read,apply,disable,status,note].filter(Boolean).forEach(node=>colours.append(node));
   const brightnessTitle=brightnessSection.querySelector('h3');if(brightnessTitle)brightnessTitle.hidden=true;
   brightness.append(brightnessSection);
   const service=document.createElement('div');service.className='single-service-controls';service.hidden=true;service.setAttribute('aria-hidden','true');
   [activeLabel,activeApply].filter(Boolean).forEach(node=>service.append(node));
   content.append(colours,brightness);
   single.replaceChildren(content,service);
  }
 }
}
let currentLightingTab=null,draftResetKey="";
function clearKeyboardSelection(){
 if(busy)return;
 if(selectedId)draftResetKey=selectedId;
 selectedId='';selectedIds=new Set();
 if(typeof refreshSelection==='function')refreshSelection();
 for(const key of $('keyboard').querySelectorAll('.key'))key.classList.remove('key-selected');
 const select=$('single-keys');
 if(select){let changed=false;for(const option of select.options)if(option.selected){option.selected=false;changed=true;}if(changed)select.dispatchEvent(new Event('change'));}
 for(const id of ['selected','selected-release','selected-trigger']){const element=$(id);if(element)element.textContent='-';}
 if(typeof collapseHeFields==='function')collapseHeFields();
}
let uiPage='home';
function navigateUI(page){
 if(busy)return false;
 if(!selectedId&&draftResetKey)selectedId=draftResetKey;
 discardLightingDraft();showDeviceSettings();showSelected();clearKeyboardSelection();setProgrammingSlot(null);
 fillRemap();fillLayer();fillMedia();fillModify();fillHotKey();showPairState();showDksState();
 for(const panel of [hePanel,advancedPanel,remapPanel,pendingPanel,calibrationPanel,lightingPanel,settingsPanel])panel.hidden=true;
 uiPage=page;document.body.dataset.page=page;
 homePanel.hidden=page!=='home';presetPanel.hidden=page!=='programming';
 programmingLayout.hidden=page!=='programming';
 profileBar.hidden=!['range','programming'].includes(page);selectionBar.hidden=page!=='range';
 $('keyboard').hidden=['settings','calibration'].includes(page);keyStateSummary.hidden=page!=='programming';
 // Key tooltips are page-specific: drop any left over from the previous page so
 // Key Range hints never follow the pointer onto Lighting or Programming.
 if(page!=='range')for(const key of $('keyboard').querySelectorAll('.key'))key.removeAttribute('title');
 const calibrationMap=$('calibration-map');if(calibrationMap)calibrationMap.hidden=page!=='calibration';
 document.querySelector('.key-legend').hidden=true;lightingStudio.hidden=page!=='lighting';
  // Key Range is drawn by its studio. The legacy toolbar (profile switch,
  // selection tools, legend) and the Hall Effect form stay in the DOM as the
  // model behind it and are never shown there.
  rangeTop.hidden=rangeRail.hidden=rangeStudio.hidden=page!=='range';
  const legacyRangeToolbar=document.querySelector('.range-toolbar');
  if(legacyRangeToolbar){if(page==='range')legacyRangeToolbar.style.setProperty('display','none','important');else legacyRangeToolbar.style.removeProperty('display');}
 programmingTabs.hidden=true;
  // Programming is drawn by its studio. The old layout, with the forms in it,
  // stays in the DOM as the model behind it and is never shown.
  programmingStudio.hidden=page!=='programming';
  if(page==='programming')programmingLayout.style.setProperty('display','none','important');else programmingLayout.style.removeProperty('display');
 if(page==='home'&&profile&&!busy)loadProfile(layer);
 if(page==='range'){if(profile&&!busy)loadProfile(layer);}
 if(page==='programming'){selectedIds=selectedId?new Set([selectedId]):new Set();refreshSelection();programmingTab(programmingView);if(profile&&!busy)loadProfile(layer);}
 if(page==='lighting'){lightingBrightness();syncSingleKeyHighlights();}
 if(page==='settings'){settingsPanel.hidden=false;deviceSettingsAction();}
 if(page==='calibration'){calibrationPanel.hidden=false;restoreCalibrationState().then(()=>{refreshCalibration(calibrationActive).catch(error=>{if(!calibrationActive)$('calibration-status').textContent=error.message;});});}
 window.dispatchEvent(new CustomEvent('m6-page',{detail:page}));window.scrollTo(0,0);return true;
}
function syncSingleKeyHighlights(){const select=$('single-keys');if(!select)return;const ids=new Set([...select.selectedOptions].map(option=>option.value));for(const key of $('keyboard').querySelectorAll('.key'))key.classList.toggle('key-selected',uiPage==='lighting'&&ids.has(key.dataset.id));}
function lightingTab(tab){if(tab!==currentLightingTab)clearKeyboardSelection();currentLightingTab=tab;document.body.dataset.light=tab;lightingPreview=null;if(uiPage==='lighting'&&!busy)discardLightingDraft();for(const [name,nodes] of Object.entries(lightingGroups)){lightingWrappers[name].hidden=name!==tab;for(const node of nodes)node.hidden=name!==tab;}const active=lightingGroups[tab]?.[0];if(active){active.classList.remove('tab-enter');void active.offsetWidth;active.classList.add('tab-enter');}syncSingleKeyHighlights();}
$('single-keys').addEventListener('change',syncSingleKeyHighlights);
for(const panel of [remapPanel,advancedPanel])panel.querySelector('[data-action="programming-back"]').onclick=()=>navigateUI('home');
// Keyboard selection also targets Programming and Single Light controls.
$('keyboard').addEventListener('click',event=>{
 const key=event.target.closest('.key');if(!key||busy)return;
 if(uiPage==='programming'){
  if(programmingSlot){
   const slot=programmingSlot,select=$(slot);select.value=key.dataset.id;select.dispatchEvent(new Event('change'));
   setProgrammingSlot(null);syncProgrammingSlots();
   if(slot.startsWith('pair-'))setTimeout(()=>$('pair-apply').click(),50);
   return;
  }
  syncProgrammingSelection();
  // The Programming studio keeps its own choice of keys.
  window.dispatchEvent(new CustomEvent('m6-pick',{detail:key.dataset.id}));
 }
 if(uiPage==='lighting'){
 // The bridge owns selection on this page: the renderer's own key handler does
 // not run here, so toggle the key and keep the renderer's selection in sync
 // for the apply path.
 const select=$('single-keys');
 const option=[...select.options].find(o=>o.value===key.dataset.id);
 if(option)option.selected=!option.selected;
 selectedIds=new Set([...select.selectedOptions].map(o=>o.value));
 selectedId=[...selectedIds].pop()||'';
 select.dispatchEvent(new Event('change'));
 syncSingleKeyHighlights();
 }
});
document.addEventListener('pointerdown',event=>{
 if(busy||event.button!==0)return;
 if(event.target.closest('button,.key,input,select,textarea,label,a,[role=button],[role=tab]'))return;
  // A press on a Key Range slider is an edit, not a click elsewhere on the page.
  if(event.target.closest('#range-studio,#range-rail,#range-top,#programming-studio'))return;
 // On the Lighting page the selection must survive clicks elsewhere: it is the
 // apply target until the user changes it (it clears after a successful apply).
 if(typeof uiPage!=='undefined'&&uiPage==='lighting')return;
 clearKeyboardSelection();
});
// ---- Lighting studio --------------------------------------------------------
// The React studio (lighting-studio.jsx) is a view of the legacy form above:
// renderer.js keeps every verified device write and keeps reading its own
// inputs. The studio mirrors that state and drives the same inputs through the
// same auto-apply listeners, so there is exactly one path to the keyboard.
let lightingPreview=null;
const lightingStatus={back:{text:'',at:0},under:{text:'',at:0},single:{text:'',at:0}};
for(const [layer,id] of [['back','lighting-status'],['back','lighting-mode-status'],['under','underlight-status'],['single','single-status']]){
 const node=$(id),read=()=>{const text=node.textContent.trim();if(text!==lightingStatus[layer].text)lightingStatus[layer]={text,at:performance.now()};};
 new MutationObserver(read).observe(node,{childList:true,subtree:true,characterData:true});read();
}
// Placeholder lines that are not the result of an action stay out of the footer.
const lightingStatusNoise=/^(Read Back Light brightness from the keyboard\.|Refresh to read Normal Sync status\.|Effect read from keyboard\. Refresh to read Normal Sync status\.)$/;
const latestStatus=layer=>lightingStatusNoise.test(lightingStatus[layer].text)?'':lightingStatus[layer].text;
const percentInRange=(value,min,max)=>Number.isFinite(value)&&max>min?Math.round((value-min)*100/(max-min)):null;
const singleSelection=()=>Array.from($('single-keys').selectedOptions,o=>o.value);
function lightingSnapshot(){
 const back=lightingState,under=underLightState,single=singleState,eq=eqLighting.isActive(),tab=currentLightingTab,selected=singleSelection();
 const keys=single?single.keys.filter(k=>selected.includes(k.id)):[],first=keys[0];
 return {busy,connected:!!profile,tab,eq,
  back:{ready:lightingModeReady,brightnessReady:lightingBrightnessReady,mode:eq?1:back?.mode??null,enabled:!!back?.enabled,eqSupported:true,canSwitch:!!back?.canSwitch,canEditColor:!!back?.canEditColor,canEditSpeed:!!back?.canEditSpeed,canEditDirection:!!back?.canEditDirection,canEditEnabled:!!back?.canEditEnabled,supportsCustomRgb:!!back?.supportsCustomRgb,customRgb:!!back?.customRgb,color:tab==='back'&&lightingPreview?lightingPreview:back?.color||'#FFFFFF',speed:back?percentInRange(back.speed,back.speedMinimum,back.speedMaximum):null,reverse:!!back?.reverse,brightness:lightingSavedBrightness===null?null:Math.round(lightingSavedBrightness*100/255),status:latestStatus('back')},
  under:{ready:underLightReady,independent:underLightReady&&under?.sync===0,mode:under?.mode??null,enabled:!!under?.enabled,canSwitch:!!under?.canSwitch,canEditColor:!!under?.canEditColor,canEditSpeed:!!under?.canEditSpeed,canEditEnabled:!!under?.canEditEnabled,canEditSync:!!under?.canEditSync,supportsCustomRgb:!!under?.supportsCustomRgb,customRgb:!!under?.customRgb,sync:under?.sync===1,color:tab==='under'&&lightingPreview?lightingPreview:under?.color||'#FFFFFF',speed:under?percentInRange(under.speed,under.speedMinimum,under.speedMaximum):null,brightness:under?Math.round(under.brightness*100/255):null,status:latestStatus('under')},
  single:{ready:singleReady,enabled:!!single?.enabled,canEditEnabled:!!single?.canEnable,selected,keys:keys.map(k=>({id:k.id,label:k.label})),first:first?{id:first.id,enabled:first.enabled,color:tab==='single'&&lightingPreview?lightingPreview:first.color,brightness:Math.round(first.brightness*100/255)}:null,mixed:keys.some(k=>k.enabled!==first.enabled||k.color!==first.color||k.brightness!==first.brightness),status:latestStatus('single')}};
}
// The keyboard preview lights the selected keys in the color being picked.
function keyboardSingle(){
 if(!singleState)return null;
 if(currentLightingTab!=='single'||!lightingPreview)return singleState;
 const selected=new Set(singleSelection());
 return {enabled:singleState.enabled,preview:true,keys:singleState.keys.map(k=>selected.has(k.id)?{...k,enabled:true,color:lightingPreview}:k)};
}
const soon=(action,delay=80)=>autoApply(action,delay)();
const setRange=(id,value)=>{const input=$(id);input.value=String(value);input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));};
const setChecked=(id,checked)=>{const input=$(id);input.checked=!!checked;input.dispatchEvent(new Event('change',{bubbles:true}));};
// Color, speed and direction are only accepted for the effect the keyboard is
// on, so a draft left by a refused effect change is dropped before the edit.
const syncBackMode=()=>{if(lightingState?.canSwitch)$('lighting-mode').value=String(lightingState.mode);};
const syncUnderMode=()=>{if(underLightReady)$('underlight-mode').value=String(underLightState.mode);};
const lightingActions={
 discard:()=>discardLightingDraft(),
 preview:hex=>{lightingPreview=/^#[0-9a-f]{6}$/i.test(hex||'')?hex.toUpperCase():null;window.dispatchEvent(new CustomEvent('m6-preview'));},
 back:{
  setPower:on=>{if(!busy){$('backlight-enabled').checked=!!on;$('backlight-enabled-apply').click();}},
  setMode:mode=>{if(!busy){$('lighting-mode').value=String(mode);$('lighting-mode').dispatchEvent(new Event('change'));}},
  setCustomRgb:on=>setChecked('lighting-custom-rgb',on),
  setColor:(hex,custom)=>{if(busy)return;syncBackMode();if(custom&&lightingState?.supportsCustomRgb&&!$('lighting-custom-rgb').checked)$('lighting-custom-rgb').checked=true;$('lighting-color').value=hex;soon(()=>$('lighting-color-apply').click());updateLightingControls();},
  setBrightness:percent=>setRange('lighting-brightness',percent),
  setSpeed:percent=>setRange('lighting-speed',percentToSpeed(percent,lightingState?.speedMinimum,lightingState?.speedMaximum)),
  setReverse:on=>setChecked('lighting-reverse',on)
 },
 under:{
  setPower:on=>{if(!busy){$('underlight-enabled').checked=!!on;$('underlight-enabled-apply').click();}},
  setSync:on=>{if(!busy){$('underlight-sync').checked=!!on;$('underlight-sync-apply').click();}},
  setMode:mode=>{if(!busy){$('underlight-mode').value=String(mode);$('underlight-mode').dispatchEvent(new Event('change'));}},
  setCustomRgb:on=>setChecked('underlight-custom-rgb',on),
  setColor:(hex,custom)=>{if(busy)return;syncUnderMode();if(custom&&underLightState?.supportsCustomRgb&&!$('underlight-custom-rgb').checked)$('underlight-custom-rgb').checked=true;$('underlight-color').value=hex;soon(()=>$('underlight-color-apply').click());updateLightingControls();},
  setBrightness:percent=>setRange('underlight-brightness',percent),
  setSpeed:percent=>setRange('underlight-speed',percent)
 },
 single:{
  setPower:on=>{if(!busy){$('single-active').checked=!!on;$('single-active-apply').click();}},
  setColor:hex=>{if(busy)return;$('single-color').value=hex;soon(()=>singleAction('color',hex));},
  setBrightness:percent=>{if(busy)return;setSingleBrightnessValue(Math.round(percent));$('single-brightness').dispatchEvent(new Event('input',{bubbles:true}));soon(()=>$('single-brightness-apply').click(),250);},
  turnOff:()=>{if(!busy)$('single-disable').click();},
  selectAll:()=>{if(busy||!profile)return;$('select-all-keys').click();syncSingleKeyHighlights();},
  clear:()=>clearKeyboardSelection()
 }
};
// ---- Key Range studio --------------------------------------------------------
// The React studio (range-studio.jsx) is a view of the legacy Hall Effect form.
// renderer.js keeps the selection and every verified write: the studio reads
// the same six travel inputs, edits them and submits them through the same
// Apply handler, so there is exactly one path to the keyboard.
// Its three mounts sit around the board: the profile row above it, the
// selection tools beside it and the settings card under it. The board itself
// stays the renderer's element and only moves into a row that can hold both.
const rangeTop=document.createElement('div');rangeTop.id='range-top';rangeTop.className='studio-portal';rangeTop.hidden=true;
const rangeBoard=document.createElement('div');rangeBoard.id='range-board';
const rangeRail=document.createElement('div');rangeRail.id='range-rail';rangeRail.className='studio-portal';rangeRail.hidden=true;
const rangeStudio=document.createElement('div');rangeStudio.id='range-studio';rangeStudio.className='studio-portal';rangeStudio.hidden=true;
$('keyboard').before(rangeTop,rangeBoard);rangeBoard.append(rangeRail,$('keyboard'));rangeBoard.after(rangeStudio);
// What a switch stores, in the order the legacy inputs are read.
const rangeRecord=key=>({rtOn:!!key.rtOn,head:key.head,bottom:key.bottom,trigger:key.trigger,release:key.release,fixedDown:key.fixedDown,fixedUp:key.fixedUp});
const rangeInputValue=id=>{const text=$(id).value.trim();if(!text)return null;const value=Number(text);return Number.isFinite(value)?value:null;};
function rangeSnapshot(){
 const ids=[...selectedIds];let stored=null,count=0,mixed=false,label='';
 if(profile){
  const pairs=ids.map(id=>{const physical=profile.layout.find(k=>k.id===id);return [physical,physical&&profile.keys.find(k=>k.row===physical.row&&k.col===physical.col)];}).filter(([,key])=>key);
  const anchor=pairs.find(([physical])=>physical.id===selectedId)||pairs[0];
  count=pairs.length;
  if(anchor){
   stored=rangeRecord(anchor[1]);label=anchor[0].label||'Space';
   mixed=pairs.some(([,key])=>{const record=rangeRecord(key);return record.rtOn!==stored.rtOn||travelFields.some(field=>record[field]!==stored[field]);});
  }
 }
 const record=profile&&selectedId?{rtOn:$('rt').checked,...Object.fromEntries(travelFields.map(field=>[field,rangeInputValue(field)]))}:null;
 return {busy,connected:!!profile,layer,anchor:selectedId,selected:ids,count,stored,mixed,label,record,status:$('status').textContent.trim()};
}
// Selection tools only change the selection; the renderer's own handlers keep owning it.
function rangeSelect(ids){if(busy||!profile)return;selectedIds=new Set(ids);selectedId=[...selectedIds][0]||'';refreshSelection();collapseHeFields();}
const rangeActions={
 setProfile:index=>{if(!busy&&index!==layer)loadProfile(index);},
 selectAll:()=>{if(profile)rangeSelect(profile.layout.map(k=>k.id));},
 invert:()=>{if(profile)rangeSelect(profile.layout.map(k=>k.id).filter(id=>!selectedIds.has(id)));},
 wasd:()=>{if(profile)rangeSelect(profile.layout.filter(k=>['W','A','S','D'].includes(String(k.label||'').toUpperCase())).map(k=>k.id));},
 keepOne:()=>{if(profile&&ensureSelectedKey())rangeSelect([selectedId]);},
 clear:()=>clearKeyboardSelection(),
 reload:()=>{try{if(profile&&selectedId)showSelected();}catch{}},
 edit:patch=>{if(busy)return;for(const [field,value] of Object.entries(patch)){if(field==='rtOn')$('rt').checked=!!value;else setRange(field,value);}},
 // Apply, export and import are the renderer's own handlers (the ones its
 // hidden buttons call), so the studio cannot drift from the legacy form.
 apply:()=>saveChanges(),
 export:()=>profileFile(false),
 import:()=>profileFile(true)
};
// ---- Programming studio ------------------------------------------------------
// The React studio (programming-studio.jsx) is a view of the programming forms
// renderer.js builds. renderer.js keeps the selection and every verified
// write: Confirm fills the selects the old buttons read and presses one of
// them, so there is exactly one path to the keyboard. The forms, arranged by
// the layout above, stay in the DOM as the model and are never shown.
const programmingStudio=document.createElement('div');programmingStudio.id='programming-studio';programmingStudio.className='studio-portal';programmingStudio.hidden=true;
programmingLayout.before(programmingStudio);
// The keys a switch can be remapped to, as the original software lists them
// (QC64.KeyList.KEY_CHAR_LIST: six rows of 21 cells, the function row first).
// A cell is its short label, "" where the table has no key, or "N" plus the
// key for the numpad. A switch of this board at (r, c) is the cell (r + 1, c).
// Checked on the keyboard: a target goes out as the row and the column of this
// table.
const KEY_TABLE=[
 ['`~','','F1','F2','F3','F4','F5','F6','F7','F8','F9','F10','F11','F12','Prt','Slk','Pause','','','',''],
 ['Esc','1','2','3','4','5','6','7','8','9','0','-','=','Back','Ins','Home','PgUp','Num','N/','N*','N-'],
 ['Tab','Q','W','E','R','T','Y','U','I','O','P','[',']','\\','Del','End','PgDn','N7','N8','N9','N+'],
 ['Caps','A','S','D','F','G','H','J','K','L',';',"'",'','Enter','←','↓','→','N4','N5','N6',''],
 ['Shift','Z','X','C','V','B','N','M',',','.','/','Shift','↑','Del','','','','N1','N2','N3','NEnt'],
 ['Ctrl','Win','Alt','','','','Space','','','Alt','FN','←','↓','→','','','','N0','','N.','']
];
const KEY_NAMES={Esc:'Escape','`~':'Grave / tilde',Back:'Backspace',Ins:'Insert',PgUp:'Page up',PgDn:'Page down',Num:'Num lock',Del:'Delete',Caps:'Caps lock',Prt:'Print screen',Slk:'Scroll lock','←':'Left arrow','→':'Right arrow','↑':'Up arrow','↓':'Down arrow'};
// The part of the full-size keyboard a cell sits in. Two cells share a label
// (the arrow cluster and the arrows of the bottom row), so the place is part
// of what names a target.
function keyZone(row,col){
 if(row===0)return 'function';
 if(col>=17)return 'numpad';
 if(row===5)return 'bottom';
 if(col>=14)return 'navigation';
 return 'main';
}
function keyName(cell,col,zone){
 if(zone==='numpad'&&cell==='NEnt')return 'Numpad enter';
 if(zone==='numpad'&&cell==='Num')return 'Num lock';
 if(zone==='numpad')return `Numpad ${cell.slice(1)}`;
 if(cell==='Shift'||cell==='Alt')return `${col<5?'Left':'Right'} ${cell.toLowerCase()}`;
 if(cell==='Ctrl'||cell==='Win')return `Left ${cell.toLowerCase()}`;
 return KEY_NAMES[cell]??cell;
}
// Every cell of the table in reading order, as the Remap editor lists them.
// Basic characters are the printable keys of the main block; everything else
// is an extended key, with the numpad in its own group.
const keyTargets=[];
KEY_TABLE.forEach((cells,row)=>{
 if(cells.length!==21)throw new Error(`Key table row ${row} has ${cells.length} cells`);
 cells.forEach((cell,col)=>{
  if(!cell)return;
  const zone=keyZone(row,col),numpad=zone==='numpad';
  const label=cell==='`~'?'`':numpad?(cell==='Num'?'Num':cell.slice(1)):cell;
  const group=cell==='`~'||(zone==='main'&&label.length===1&&/[A-Z0-9`~!@#$%^&*()_+\-=\[\]{}\\|;:'",.<>\/?]/i.test(label))?'basic':'extended';
  const side=cell==='Shift'||cell==='Alt'?(col<5?'L':'R'):'';
  keyTargets.push({id:`key:${row}:${col}`,row,col,label,name:keyName(cell,col,zone),zone,group,side});
 });
});
// The options of the legacy target select: it is hidden, but the Modify
// handler still reads the target from it.
function keyTargetOptions(){return keyTargets.map(target=>`<option value="${target.id}">${target.name}</option>`).join('');}
// Every device message of the page, with the time it arrived. The studio shows
// a message for the key that was selected then and for no other.
const PROG_STATUS={
 remap:['remap-status','modify-status','programming-reset-status'],
 layer:['layer-status','programming-reset-status'],
 media:['media-status','programming-reset-status'],
 dks:['dks-status'],pair:['pair-status'],hotkey:['hotkey-status'],
 enabled:['key-enabled-status','programming-reset-status'],
 reset:['programming-reset-status'],preset:['preset-status']
};
const progStatus={};
for(const [name,ids] of Object.entries(PROG_STATUS)){
 progStatus[name]=ids.map(id=>{
  const node=$(id),state={text:'',at:0};
  if(!node)return state;
  const read=()=>{state.text=node.textContent.trim();state.at=performance.now();};
  new MutationObserver(read).observe(node,{childList:true,subtree:true,characterData:true});
  return state;
 });
}
const latestProgStatus=name=>{let best=null;for(const state of progStatus[name])if(state.text&&(!best||state.at>best.at))best=state;return best||{text:'',at:0};};
function programmingSnapshot(){
 const keys=(profile?.layout||[]).map(physical=>{
  const key=programming?programming.keys.find(k=>k.row===physical.row&&k.col===physical.col):null;
  const he=profile.keys.find(k=>k.row===physical.row&&k.col===physical.col);
  const m=key?.modify,d=key?.dks;
  return {id:physical.id,label:physical.label||'Space',cell:KEY_TABLE[physical.row+1]?.[physical.col]?`key:${physical.row+1}:${physical.col}`:null,mode:key?key.mode:null,locked:key?key.locked===1:null,
   modify:key?{type:m?.type??0,row:m?.row??0,col:m?.col??0,button:m?.button??0,mode:m?.mode??0,interval:m?.interval??0}:null,
   media:key?.media??null,layer:key?.layer?.layer??null,
   dks:key?.dks?{type:d.type,row:d.row,col:d.col,mouse:d.mouseAction??null,interval:d.interval??20}:null,
   partner:key&&key.mode===5?key.snap:key&&key.mode===6?key.cancel:null,
   hotKey:key?key.hotKey?.type===2:null,
   // Whether the keyboard can return this key to Standard as it is now.
   standard:key?(typeof standardReturnReason==='function'?standardReturnReason(key)==='':null):null,
   travel:he?{rtOn:!!he.rtOn,trigger:he.trigger,release:he.release,fixedDown:he.fixedDown,fixedUp:he.fixedUp}:null};
 });
 const status={};for(const name of Object.keys(PROG_STATUS))status[name]=latestProgStatus(name);
 return {busy,ready:!!(profile&&programming),layer,anchor:selectedId,selected:[...selectedIds],keys,targets:keyTargets,mediaActions:window.keyboard?.mediaActions||[],status};
}
// A legacy handler reads its controls when its button is pressed, so an action
// only fills those controls and presses the button. No change event is sent:
// the old form applies on change.
const put=(id,value)=>{const el=$(id);if(el)el.value=String(value);};
const press=id=>{const el=$(id);if(el&&!el.disabled)el.click();};
// Buttons whose disabled state only setBusy() owns (pair, DKS, presets, reset)
// start out disabled until the first successful read enables them. Their
// handlers check busy and programming themselves, so enable and press.
const pressForce=id=>{const el=$(id);if(el&&!busy&&programming){el.disabled=false;el.click();}};
const progActions={
 // The Modify handler with a keyboard target is the remap: it sends the cell of the key table and keeps the repeat fields the key stores.
 remapKey:(source,target)=>{if(busy)return;put('remap-source',source);put('modify-source',source);put('remap-target',target);updateRemapState();updateModifyState();put('modify-type',0);for(const id of ['modify-button','modify-x','modify-y','modify-wheel'])put(id,0);press('modify-apply');},
 remapMouse:(source,button)=>{if(busy)return;put('remap-source',source);put('modify-source',source);updateRemapState();updateModifyState();put('modify-type',1);for(const id of ['modify-button','modify-x','modify-y','modify-wheel','modify-mode','modify-interval'])put(id,0);put('modify-button',button);press('modify-apply');},
 layer:(source,target)=>{if(busy)return;put('layer-source',source);updateLayerState();put('layer-target',target);press('layer-apply');},
 layerStandard:source=>{if(busy)return;put('layer-source',source);updateLayerState();press('layer-standard');},
 media:(source,action)=>{if(busy)return;put('media-source',source);updateMediaState();put('media-action',action);press('media-apply');},
 mediaStandard:source=>{if(busy)return;put('media-source',source);updateMediaState();press('media-standard');},
 hotkey:(source,on)=>{if(busy)return;put('hotkey-source',source);updateHotKey();$('hotkey-toggle').checked=!!on;press('hotkey-apply');},
 dks:(source,target,interval)=>{if(busy)return;put('dks-source',source);showDksState();put('dks-target',target);put('dks-interval',interval);pressForce('dks-apply');},
 dksDisable:source=>{if(busy)return;put('dks-source',source);showDksState();pressForce('dks-disable');},
 dksAll:(target,interval)=>{if(busy)return;put('dks-target',target);put('dks-interval',interval);pressForce('dks-preview-all');},
 pair:(first,second,mode)=>{if(busy)return;put('pair-first',first);put('pair-second',second);put('pair-mode',mode);pressForce('pair-apply');},
 pairDisable:(first,second)=>{if(busy)return;put('pair-first',first);put('pair-second',second);pressForce('pair-disable');},
 keyEnabled:(source,enabled)=>{if(busy)return;put('remap-source',source);updateRemapState();$('key-enabled').checked=!!enabled;press('key-enabled-apply');},
 resetKey:source=>{if(busy)return;put('remap-source',source);pressForce('programming-reset');},
 preset:{
  wasd:on=>pressForce(on?'dks-wasd':'dks-wasd-disable'),
  snap:on=>pressForce(on?'snap-ad':'snap-ad-disable'),
  off:()=>pressForce('preset-off')
 },
 // Instant Release depends on the travel of its keys, which is set on Key Range.
 editTravel:ids=>{
  if(busy||!navigateUI('range'))return;
  // The page reads the keyboard first; the keys are selected once that is over.
  const select=()=>{if(busy)return;window.removeEventListener('m6-busy',select);rangeSelect(ids);};
  window.addEventListener('m6-busy',select);select();
 }
};
window.m6UI={navigate:navigateUI,lightingTab,programmingTab,lighting:{snapshot:lightingSnapshot,actions:lightingActions},range:{snapshot:rangeSnapshot,actions:rangeActions},programming:{snapshot:programmingSnapshot,actions:progActions},refresh:async()=>{if(busy)return;await loadProfile(layer);const page=document.body.dataset.page;if(page==='lighting')lightingBrightness().catch(()=>{});else if(page==='settings')deviceSettingsAction();else if(page==='calibration')refreshCalibration(true).catch(()=>{});},snapshot:()=>{const lighting=lightingSnapshot();return {busy,connected:!!profile,layer,selectedLabel:profile?.layout.find(k=>k.id===selectedId)?.label||'Select a key',page:uiPage,back:lighting.back,under:lighting.under,single:keyboardSingle(),brightness:lightingSavedBrightness,eq:lighting.eq,lighting,range:rangeSnapshot(),programming:programmingSnapshot()};}};
navigateUI('home');
// Initial reads can be in flight when the shell mounts.
document.body.dataset.page='home';homePanel.hidden=false;hePanel.hidden=true;presetPanel.hidden=true;programmingLayout.hidden=true;selectionBar.hidden=true;profileBar.hidden=true;lightingTabs.hidden=true;lightingStudio.hidden=true;rangeTop.hidden=rangeRail.hidden=rangeStudio.hidden=true;programmingStudio.hidden=true;keyStateSummary.hidden=true;document.querySelector('.key-legend').hidden=true;
lightingTab('back');
programmingTabs.hidden=true;programmingTab('Remap');

function syncProgrammingSelection(){
 if(!profile||!programming)return;
 syncProgrammingSlots();
 if(!selectedId)return;
 for(const id of ['remap-source','modify-source','media-source','layer-source','hotkey-source']){
  const select=$(id);select.value=selectedId;select.dispatchEvent(new Event('change'));
 }
 syncProgrammingSlots();
}
$('select-multiple').hidden=true;
selectionBar.querySelector('p').textContent='Click keys to add or remove them from the selection. Drag across keys to select a group. Changes write automatically to the selected switches.';
// One toolbar above the board: profile switch, selection tools and the key
// legend. Pure placement — every control keeps its own handlers.
const rangeToolbar=document.createElement('div');rangeToolbar.className='range-toolbar';
$('keyboard').before(rangeToolbar);
rangeToolbar.append(profileBar,selectionBar,document.querySelector('.key-legend'));
for(const id of ['remap-source','remap-target','modify-source','media-source','layer-source','dks-source','dks-target','hotkey-source','pair-first','modify-target']){const wrapper=$(id)?.closest('label');if(wrapper){wrapper.hidden=true;const controls=wrapper.parentElement;if(controls&&![...controls.children].some(node=>!node.hidden))controls.hidden=true;}}
$('key-enabled').closest('label')?.classList.add('toggle-row');
// Drag paints the physical keys; single clicks retain the normal toggle behavior.
let drag=null,suppressClick=false;
$('keyboard').addEventListener('pointerdown',e=>{const key=e.target.closest('.key');if(!['range','lighting'].includes(uiPage)||busy||e.button!==0||!key)return;drag={id:key.dataset.id,x:e.clientX,y:e.clientY,ids:new Set([key.dataset.id]),active:false};});
window.addEventListener('pointermove',e=>{
 if(!drag||busy)return;
 if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>5)drag.active=true;
 if(!drag.active)return;
 const key=document.elementFromPoint(e.clientX,e.clientY)?.closest('#keyboard .key');if(!key)return;
 if(uiPage==='lighting'){
  const select=$('single-keys'),option=[...select.options].find(o=>o.value===key.dataset.id);
  if(option&&!option.selected){option.selected=true;select.dispatchEvent(new Event('change'));}
  return;
 }
 drag.ids.add(key.dataset.id);
 selectedId=drag.id;selectedIds=new Set(drag.ids);refreshSelection();
 collapseHeFields();
});
window.addEventListener('pointerup',()=>{if(drag?.active){suppressClick=true;if(uiPage==='range')showSelected();setTimeout(()=>{suppressClick=false;},0);}drag=null;});
window.addEventListener('pointercancel',()=>{drag=null;});
$('keyboard').addEventListener('click',e=>{if(suppressClick){e.preventDefault();e.stopImmediatePropagation();}},true);

function hideLegacyRefresh(){
 const footer=document.getElementById('settings-footer');if(!footer)return;
 // The word is matched in both languages, so the button stays hidden whichever is shown.
 for(const button of footer.querySelectorAll('button'))if(/refresh|обнов/i.test(button.textContent||'')){button.hidden=true;button.style.display='none';}
 const note=[...footer.querySelectorAll('p')].find(node=>/refresh reads/i.test(node.textContent||''));
 const message='Reads and saves happen automatically when you open a page or change a setting.';
 if(note&&note.textContent!==message)note.textContent=message;
}
setTimeout(hideLegacyRefresh,0);
const settingsFooterNode=document.getElementById('settings-footer');
if(settingsFooterNode)new MutationObserver(hideLegacyRefresh).observe(settingsFooterNode,{childList:true,subtree:true});