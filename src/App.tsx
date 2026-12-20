/// <reference types="vite/client" />
import { useEffect } from 'react'
import { ChevronRight, Flag, Keyboard, Settings, Maximize, LockKeyhole, Check, X, ChevronsRight, Star } from 'lucide-react'
import hud from './hud.html?raw'
// @ts-ignore Original JavaScript simulation
import battle from './battle.js'
import './combat.css'
import '@fontsource/anton/latin-400.css'
import '@fontsource/barlow-condensed/latin-600.css'
import '@fontsource/barlow-condensed/latin-700.css'
import './menu.css'

const cities=['Carentan','Saint-Lô','Vire','Argentan','Falaise']
const controls=[['W A S D','Move / Drive'],['Mouse','Aim'],['Left click','Fire'],['Right click','Zoom'],['Shift','Sprint / Boost'],['Ctrl','Crouch'],['Space','Jump'],['R','Reload / Repair'],['E','Enter / Exit tank'],['X','Squad board / Exit'],['Q','Switch soldier'],['Z / C / V','Follow / Hold / Advance'],['G / H','Graphics / Shadows'],['F3 / F4','Performance / AI'],['F','Fullscreen'],['Esc','Pause']]
const byId=(id:string)=>document.getElementById(id)!
const show=(id:string)=>(byId(id) as HTMLDialogElement).showModal()
function fullscreen(){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen?.().catch(()=>show('screen'))}
function Unit({tank=false}){return <svg width="38" height="32" viewBox="0 0 48 36" fill="currentColor" aria-hidden="true">{tank?<><path d="M5 19h35l5 4H1zm5-2 3-8h6V6h8v3h3l2 3h14v3H32l1 2z"/><path fillRule="evenodd" d="M4 25h38l-5 8H10zm8 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0m9 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0m9 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0"/></>:<><path d="M3 25l3-4C7-1 40-2 41 20l5 5-1 2-17-1-7 4H8z"/><path d="M27 27q5 12 11 0M10 27l1 7" stroke="currentColor" strokeWidth="2" fill="none"/></>}</svg>}
function Dialog({id,title,children}:{id:string,title:string,children:React.ReactNode}){return <dialog id={id} onClick={e=>{if(e.target===e.currentTarget)e.currentTarget.close()}}><article><h2>{title}<button aria-label="Close" onClick={()=> (byId(id) as HTMLDialogElement).close()}><X/></button></h2>{children}</article></dialog>}
let ready=false
export default function App(){
 useEffect(()=>{
 if(ready)return;ready=true
 window.setTimeout(()=>{try{battle(cities);byId('deploy').removeAttribute('disabled')}catch(e){console.error(e);byId('mission').textContent='Could not start the 3D engine. Enable WebGL and hardware acceleration, then reload.'}},80)
 const route=byId('route');new MutationObserver(()=>{const n=Number(route.dataset.front);route.querySelectorAll('li').forEach((li,i)=>li.className=i<n?'taken':i===n?'current':'');byId('total').textContent=`${n} / 5`}).observe(route,{attributes:true})
 },[])
 return <>
 <div dangerouslySetInnerHTML={{__html:hud}}/>
 <main id="menu">
 <header><div className="brand"><svg width="39" height="43" viewBox="0 0 40 44" fill="currentColor"><path d="M1 2h38v25L20 42 1 27z" fill="none" stroke="currentColor" strokeWidth="2"/><path d="m4 18 16 9 16-9v5L20 33 4 23z"/><Star x="11" y="5" width="18" height="18" fill="currentColor" strokeWidth="1"/></svg> Western Front <span>1944</span></div>
 <nav><button onClick={()=>show('keys')} aria-label="Controls"><Keyboard/><span>Controls</span></button><button onClick={()=>show('settings')} aria-label="Settings"><Settings/><span>Settings</span></button><button onClick={fullscreen} aria-label="Toggle fullscreen"><Maximize/></button></nav></header>
 <section className="brief">
 <div id="eyebrow"><Flag size={19} fill="currentColor"/> Invasion <i/></div>
 <h1>Iron Front</h1>
 <p id="mission">Capture all five cities in order. Once secured, a city cannot be recaptured.</p>
 <div id="roles"><h3>Select unit</h3><div className="units"><button id="infantry" className="active"><Unit/> Infantry Squad</button><button id="armored"><Unit tank/>Tank Crew</button></div></div>
 <button id="deploy" disabled>Deploy <ChevronsRight size={31} strokeWidth={3}/></button>
 </section>
 <footer id="route" data-front="0"><h3>Campaign route <span id="total">0 / 5</span></h3><ol>{cities.map((city,i)=><li key={city} className={i===0?'current':''}><b><Flag fill="currentColor"/><LockKeyhole/><Check/></b>{city}{i<4&&<em><ChevronRight/></em>}</li>)}</ol></footer>
 </main>
 <Dialog id="keys" title="Controls"><div className="keys">{controls.map(([k,v])=><div key={k}><kbd>{k}</kbd>{v}</div>)}</div><p>Stand inside the flag ring for 8 seconds with no defenders inside. Each allied loss costs a ticket. Secure a city for 25 more tickets and a forward spawn.</p></Dialog>
 <Dialog id="settings" title="Settings"><button id="quality">Graphics: Balanced</button><button id="shadows">Shadows: Off</button><p>Balanced adjusts resolution automatically. For slower devices, choose Low and leave shadows off. Press F3 in battle for live performance stats.</p></Dialog>
 <Dialog id="screen" title="Fullscreen"><p>Fullscreen is unavailable in this window. Open the game in a separate tab and press F.</p></Dialog>
 </>
}
