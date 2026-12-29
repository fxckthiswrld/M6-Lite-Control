import React,{useCallback,useEffect,useMemo,useState,useSyncExternalStore} from 'react';
import {createRoot} from 'react-dom/client';
import {createPortal} from 'react-dom';
import {HeroUIProvider,Button,Chip,Modal,ModalContent,ModalHeader,ModalBody,ModalFooter} from '@heroui/react';
import shortcuts from './factory-shortcuts.json';
import LightingStudio from './lighting-studio.jsx';
import RangeStudio from './range-studio.jsx';
import ProgrammingStudio from './programming-studio.jsx';
import {ToggleGroup,ToggleGroupItem} from './components/ui/toggle-group';
const api=window.m6UI;
// ui-i18n.js translates the text on screen. The card only needs to know the
// current language and to hear about a change.
const i18n=window.M6I18N||{getLanguage:()=>'en',subscribe:()=>()=>{},set:()=>{}};
const pages=[['home','Home','⌂'],['range','Key Range','⌁'],['programming','Programming','⌘'],['lighting','Lighting Effect','☼']];
// The language of the interface. Each option is written in its own language,
// so the right one can be found even when the current one is not understood.
function LanguageCard(){
  const language=useSyncExternalStore(i18n.subscribe,i18n.getLanguage);
  return <div className="device-maintenance interface-language" data-testid="language-card"><h3>Language</h3><p>Choose the language of the interface. Applies at once and is remembered for the next start.</p><ToggleGroup type="single" aria-label="Language" value={language} onValueChange={value=>{if(value)i18n.set(value);}} className="interface-language-switch"><ToggleGroupItem value="en" translate="no">English</ToggleGroupItem><ToggleGroupItem value="ru" translate="no">Русский</ToggleGroupItem></ToggleGroup></div>;
}
function App(){
  const [page,setPage]=useState('home'),[state,setState]=useState(api.snapshot),[reset,setReset]=useState(false),[light,setLight]=useState(api.snapshot().lighting.tab);
  // Every poll builds a fresh model; the memo hands each studio a new one only when a value changed.
  const lighting=useMemo(()=>state.lighting,[JSON.stringify(state.lighting)]);
  const range=useMemo(()=>state.range,[JSON.stringify(state.range)]);
  const programming=useMemo(()=>state.programming,[JSON.stringify(state.programming)]);
  useEffect(()=>{const sync=()=>setState(api.snapshot());const changed=e=>setPage(e.detail);window.addEventListener('m6-page',changed);window.addEventListener('m6-busy',sync);window.addEventListener('m6-preview',sync);const timer=setInterval(sync,300);return()=>{clearInterval(timer);window.removeEventListener('m6-page',changed);window.removeEventListener('m6-busy',sync);window.removeEventListener('m6-preview',sync);};},[]);
  useEffect(()=>{const board=document.getElementById('keyboard');board.style.boxShadow=page==='lighting'&&state.under?.enabled?'0 16px 42px '+(state.under.color||'#a789e8')+'55':'';for(const key of board.querySelectorAll('.key')){
  // A key shows its Single Light color, also while a color is being picked for the selection.
  const single=(state.single?.enabled||state.single?.preview)&&state.single.keys.find(k=>k.id===key.dataset.id&&k.enabled);const color=single?.color||(state.back?.enabled?state.back.color||'#b6a2e0':null);
  key.style.setProperty('--key-light',color||'#3d3a44');key.classList.toggle('lit-key',page==='lighting'&&!!color);key.dataset.effect=single?'single':state.back?.enabled?String(state.back.mode):'off';key.style.setProperty('--light-level',String((state.brightness??255)/255));key.style.setProperty('--light-delay',`${Number(key.dataset.id.split(':')[1])*-0.2}s`);const label=key.querySelector('.key-label')?.textContent;key.dataset.shortcut=shortcuts[(label||'').toUpperCase()]||'';if(page==='home')key.title=key.dataset.shortcut?`Fn + ${label}: ${key.dataset.shortcut}`:label;}},[state,page]);
  const navigate=p=>{if(api.navigate(p))setPage(p);};
  const changeLight=useCallback(key=>{setLight(key);api.lightingTab(key);},[]);
  return <HeroUIProvider><nav className="app-sidebar" aria-label="Main navigation"><div className="logo-mark"><img src="logo256.ico" alt=""/>M6<span>STUDIO / CONTROL</span></div>{pages.map(([id,label,icon])=><Button key={id} className={'route-button '+(page===id?'selected':'')} variant="light" isDisabled={state.busy} aria-current={page===id?'page':undefined} onPress={()=>navigate(id)} startContent={<span className="route-icon">{icon}</span>}>{label}</Button>)}<Button className={'route-button settings-route '+(page==='settings'?'selected':'')} variant="light" isDisabled={state.busy} onPress={()=>navigate('settings')} startContent={<span className="route-icon">⚙</span>}>Settings</Button></nav>
  {createPortal(<div className="page-heading"><div><h2>{page==='calibration'?'Calibration':pages.find(p=>p[0]===page)?.[1]||'Settings'}</h2>{page==='calibration'&&<p>Calibrate travel and review each switch.</p>}{page==='programming'&&<Chip color="primary" variant="flat">Selected key: {state.selectedLabel}</Chip>}</div>{['range','calibration'].includes(page)&&<Button variant="flat" onPress={()=>navigate(page==='calibration'?'range':'calibration')} isDisabled={state.busy}>{page==='calibration'?'Back to Key Range':'Calibration'}</Button>}</div>,document.getElementById('section-toolbar'))}
  {createPortal(<section className="shortcut-panel" data-i18n-context="shortcut"><div className="shortcut-heading"><div><span className="eyebrow">FACTORY SHORTCUTS</span><h3>Hold Fn, then press a key</h3></div><Chip variant="flat">Default layout</Chip></div><div className="shortcut-grid">{Object.entries(shortcuts).filter(([key])=>key!=='FN').map(([key,action])=><div className={'shortcut-item '+(key==='O'?'reset-shortcut':'')} key={key}><kbd>{key}</kbd><span>{action}</span></div>)}</div><p>Fn + O restores factory settings, including Hall Effect and lighting. Shortcuts above describe the factory layout.</p></section>,document.getElementById('home-content'))}
  {createPortal(<LightingStudio model={lighting} tab={light} onTabChange={changeLight} actions={api.lighting.actions}/>,document.getElementById('lighting-studio'))}
  <RangeStudio model={range} actions={api.range.actions}/>
  <ProgrammingStudio model={programming} actions={api.programming.actions} active={page==='programming'}/>

  {createPortal(<><LanguageCard/><div className="device-maintenance"><h3>Device maintenance</h3><p>Refresh reads the current configuration. Factory reset is performed on the keyboard.</p><Button variant="flat" isDisabled={state.busy} onPress={()=>document.getElementById('device-settings-read').click()}>Refresh Keyboard</Button><Button variant="flat" onPress={()=>document.getElementById("open-key-tester").click()}>Keyboard Tester</Button><Button color="danger" variant="flat" onPress={()=>setReset(true)}>Reset Keyboard</Button></div></>,document.getElementById('settings-footer'))}
  <Modal isOpen={reset} onOpenChange={setReset} className="dark"><ModalContent><ModalHeader>Factory reset keyboard</ModalHeader><ModalBody><p>Press Fn + O on your keyboard to reset it. This also clears Hall Effect and lighting settings.</p><p>Export any profiles you want to keep before using this shortcut. After the keyboard reconnects, use Read keyboard.</p></ModalBody><ModalFooter><Button onPress={()=>setReset(false)}>Close</Button></ModalFooter></ModalContent></Modal>
  </HeroUIProvider>;
 }
const mount=document.createElement('div');mount.id='app-shell';document.body.prepend(mount);document.documentElement.classList.add('dark');createRoot(mount).render(<App/>);
