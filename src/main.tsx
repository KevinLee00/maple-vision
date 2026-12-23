import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createWorker, type Worker } from 'tesseract.js';
import { keyOf, parseScrollName } from './recognition';
import './style.css';

type Item={id:string;name:string;qty:number;updatedAt:string;source:'ocr'|'manual'};
type Rect={x:number;y:number;w:number;h:number};
const STORAGE='maple-scroll-scanner-v1';
const SETTINGS='maple-scroll-scanner-settings-v1';
function loadItems():Item[]{try{return JSON.parse(localStorage.getItem(STORAGE)||'[]')}catch{return []}}
function csvCell(v:string|number){return '"' + String(v).replace(/"/g,'""') + '"'}
function App(){
 const [items,setItems]=useState<Item[]>(loadItems);
 const [status,setStatus]=useState('Ready. Start screen sharing or upload a screenshot.');
 const [running,setRunning]=useState(false);
 const [scanning,setScanning]=useState(false);
 const [raw,setRaw]=useState('');
 const [resolution,setResolution]=useState('Not captured yet');
 const [ocrConfidence,setOcrConfidence]=useState<number|null>(null);
 const [candidate,setCandidate]=useState('');
 const [qty,setQty]=useState(1);
 const [search,setSearch]=useState('');
 const [auto,setAuto]=useState(false);
 const [intervalSec,setIntervalSec]=useState(3);
 const [roi,setRoi]=useState<Rect|null>(null);
 const [selecting,setSelecting]=useState(false);
 const [sheetUrl,setSheetUrl]=useState(()=>{try{return JSON.parse(localStorage.getItem(SETTINGS)||'{}').sheetUrl||''}catch{return ''}});
 const [sheetToken,setSheetToken]=useState('');
 const video=useRef<HTMLVideoElement>(null), canvas=useRef<HTMLCanvasElement>(null), stream=useRef<MediaStream|null>(null), worker=useRef<Worker|null>(null), busy=useRef(false), drag=useRef<{x:number;y:number}|null>(null), uploader=useRef<HTMLInputElement>(null);
 useEffect(()=>{localStorage.setItem(STORAGE,JSON.stringify(items))},[items]);
 useEffect(()=>{localStorage.setItem(SETTINGS,JSON.stringify({sheetUrl}))},[sheetUrl]);
 useEffect(()=>()=>{stream.current?.getTracks().forEach(t=>t.stop());void worker.current?.terminate()},[]);
 const draw=()=>{const v=video.current,c=canvas.current;if(!v||!c||!v.videoWidth)return false;c.width=v.videoWidth;c.height=v.videoHeight;c.getContext('2d')?.drawImage(v,0,0);setResolution(v.videoWidth+' × '+v.videoHeight+' px (source frame)');return true};
 const stop=()=>{stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(video.current)video.current.srcObject=null;setRunning(false);setAuto(false);setStatus('Screen sharing stopped.')};
 const start=async()=>{try{const s=await navigator.mediaDevices.getDisplayMedia({video:{frameRate:5,width:{ideal:1920},height:{ideal:1080}},audio:false});stream.current=s;if(video.current){video.current.srcObject=s;await video.current.play()}s.getVideoTracks()[0].addEventListener('ended',stop,{once:true});setRunning(true);setStatus('Sharing started. Hover a scroll in-game and enable auto scan, or scan the current frame.')}catch(e){setStatus('Capture not started: '+String(e))}};
 async function recognize(source:HTMLCanvasElement){if(busy.current)return;busy.current=true;setScanning(true);try{
   if(!worker.current){setStatus('Loading local OCR engine (first run downloads language data)...');worker.current=await createWorker('eng')}
   const cut=document.createElement('canvas');const ctx=cut.getContext('2d')!;const r=roi||{x:0,y:0,w:source.width,h:source.height};
   // Upscale a cropped tooltip for Tesseract. Never pretend a scaled preview adds real detail.
   // Cap the pixel budget so full-screen OCR stays manageable.
   const scale=roi?Math.min(3,Math.sqrt(6500000/(r.w*r.h))):1;
   cut.width=Math.max(1,Math.round(r.w*scale));cut.height=Math.max(1,Math.round(r.h*scale));
   ctx.imageSmoothingEnabled=false;
   ctx.drawImage(source,r.x,r.y,r.w,r.h,0,0,cut.width,cut.height);
   const out=await worker.current.recognize(cut);
   setRaw(out.data.text);setOcrConfidence(Math.round(out.data.confidence));
   const name=parseScrollName(out.data.text);
   if(name){setCandidate(name);setStatus('Possible scroll detected — verify and add it. OCR confidence '+Math.round(out.data.confidence)+'%.')}
   else{setStatus('OCR read '+out.data.text.trim().length+' characters ('+Math.round(out.data.confidence)+'% confidence), but could not parse a scroll name. Select a tight crop around the tooltip and inspect raw OCR text.')}}catch(e){setStatus('OCR error: '+String(e))}finally{busy.current=false;setScanning(false)}}
 async function scanFrame(){if(!draw()){setStatus('Start sharing first, or upload a screenshot.');return}await recognize(canvas.current!)}
 useEffect(()=>{if(!auto||!running)return;let cancelled=false;const timer=setInterval(async()=>{if(cancelled||busy.current||!draw())return;await recognize(canvas.current!)},intervalSec*1000);return()=>{cancelled=true;clearInterval(timer)}},[auto,running,intervalSec,roi]);
 function addItem(){const name=candidate.trim();if(!name||!Number.isInteger(qty)||qty<1){setStatus('Enter a valid name and quantity.');return}const key=keyOf(name),now=new Date().toISOString();setItems(old=>{const existing=old.find(x=>keyOf(x.name)===key);return existing?old.map(x=>keyOf(x.name)===key?{...x,qty,name,updatedAt:now}:x):[...old,{id:crypto.randomUUID(),name,qty,updatedAt:now,source:raw?'ocr':'manual'}]});setStatus('Saved '+name+' ×'+qty+'. Re-scanning the same item will replace its quantity.')}
 function saveCSV(){const out=[['Item','Quantity','UpdatedAt','Source'],...items.map(x=>[x.name,x.qty,x.updatedAt,x.source])].map(row=>row.map(csvCell).join(',')).join('\r\n');const link=document.createElement('a');link.href=URL.createObjectURL(new Blob(['\ufeff',out],{type:'text/csv'}));link.download='maple-scroll-inventory.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)}
 function importCSV(file:File){file.text().then(text=>{const rows=text.replace(/^\ufeff/,'').split(/\r?\n/).slice(1);const restored:Item[]=[];for(const line of rows){const m=line.match(/^"((?:[^"]|"")*)","(\d+)"/);if(!m)continue;const name=m[1].replace(/""/g,'"');restored.push({id:crypto.randomUUID(),name,qty:Number(m[2]),updatedAt:new Date().toISOString(),source:'manual'})}if(restored.length){setItems(restored);setStatus('Imported '+restored.length+' entries.')}else setStatus('No recognizable inventory rows in CSV.')})}
 async function uploadScreenshot(file:File){try{const bitmap=await createImageBitmap(file),c=canvas.current!;c.width=bitmap.width;c.height=bitmap.height;c.getContext('2d')?.drawImage(bitmap,0,0);setResolution(bitmap.width+' × '+bitmap.height+' px (uploaded image)');setRoi(null);await recognize(c)}catch(e){setStatus('Could not read screenshot: '+String(e))}}
 function pointerCoords(e:React.PointerEvent<HTMLCanvasElement>){const r=e.currentTarget.getBoundingClientRect(),c=e.currentTarget;return{x:(e.clientX-r.left)*c.width/r.width,y:(e.clientY-r.top)*c.height/r.height}}
 function finishSelection(e:React.PointerEvent<HTMLCanvasElement>){if(!drag.current)return;const a=drag.current,b=pointerCoords(e);drag.current=null;const r={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)};if(r.w>20&&r.h>20){setRoi(r);setStatus('Tooltip crop selected. OCR will scan this region of each new frame.')}setSelecting(false)}
 async function sync(){if(!sheetUrl.startsWith('https://script.google.com/macros/s/')){setStatus('Enter a valid Google Apps Script web-app URL.');return}if(!sheetToken){setStatus('Enter the shared sync token configured in Apps Script.');return}try{const payload=JSON.stringify({token:sheetToken,items:items.map(({name,qty,updatedAt})=>({name,qty,updatedAt}))});await fetch(sheetUrl,{method:'POST',mode:'no-cors',headers:{'Content-Type':'text/plain'},body:payload});setStatus('Sync request sent. Browser cannot verify success (Apps Script CORS); check your sheet to confirm.')}catch(e){setStatus('Sync could not be sent: '+String(e))}}
 return <main><header><div><h1>Maple Scroll Scanner</h1><p>Read-only OCR inventory helper · local-first prototype</p></div><span className="tag">No game integration</span></header>
 <section className="warning"><strong>Use at your own discretion.</strong> Browser capture is read-only but has not been confirmed as permitted by Nexon. No gameplay automation, process reads, or network interception is used.</section>
 <div className="columns"><section className="panel"><h2>1. Capture & recognize</h2><div className="toolbar"><button onClick={running?stop:start}>{running?'Stop sharing':'Start screen sharing'}</button><button className="secondary" disabled={!running||scanning} onClick={()=>void scanFrame()}>Scan current frame</button><label className="file">Upload screenshot<input accept="image/*" type="file" onChange={e=>{const f=e.target.files?.[0];if(f)void uploadScreenshot(f)}}/></label></div>
 <p className="hint">For live scans, hover over a scroll in the game. Auto scan reads frames without clicking or moving the cursor. Keep your tooltip in a consistent area and select its crop below if needed.</p>
 <div className="toolbar"><label><input type="checkbox" checked={auto} disabled={!running} onChange={e=>setAuto(e.target.checked)}/> Auto scan</label><label>Every <select value={intervalSec} onChange={e=>setIntervalSec(Number(e.target.value))}><option value="2">2 sec</option><option value="3">3 sec</option><option value="5">5 sec</option></select></label><button className="secondary" onClick={()=>{setSelecting(!selecting);if(roi)setRoi(null)}}>{selecting?'Cancel crop':roi?'Reset crop':'Select tooltip area'}</button></div>
 <div className="preview"><video ref={video} muted playsInline className={running?'':'hidden'}/><canvas ref={canvas} className={selecting?'selecting':''} onPointerDown={e=>{if(selecting)drag.current=pointerCoords(e)}} onPointerUp={e=>{if(selecting)finishSelection(e)}}/><div className="preview-caption">{roi?'Tooltip region selected':'Frame preview · click “Select tooltip area”, then drag on the frame'}</div></div>
 <p className="hint"><strong>Capture resolution:</strong> {resolution}{ocrConfidence===null?'':' · Last OCR confidence: '+ocrConfidence+'%'}. Select a tight tooltip crop to enable 3× upscaling for OCR.</p><div className="status" role="status">{scanning?'Scanning… ':''}{status}</div><details><summary>Show OCR text (for troubleshooting)</summary><pre>{raw||'No OCR result yet.'}</pre></details></section>
 <section className="panel"><h2>2. Verify & save a scroll</h2><label className="field">Scroll name<input value={candidate} onChange={e=>setCandidate(e.target.value)} placeholder="Scroll for Gloves for ATT 60%"/></label><label className="field">Quantity (manual for this prototype)<input type="number" min="1" step="1" value={qty} onChange={e=>setQty(Number(e.target.value))}/></label><button onClick={addItem} disabled={!candidate.trim()}>Save / replace quantity</button><p className="hint">Recognized names require review. Automatic slot counts and slot association still need real MapleStory samples to validate. Repeated hovers do not increment your inventory.</p>
 <h2>3. Inventory ({items.length})</h2><input aria-label="Search inventory" placeholder="Filter scrolls" value={search} onChange={e=>setSearch(e.target.value)}/><div className="inventory">{items.filter(x=>x.name.toLowerCase().includes(search.toLowerCase())).map(x=><div className="entry" key={x.id}><div><strong>{x.name}</strong><small>Updated {new Date(x.updatedAt).toLocaleString()}</small></div><div className="actions"><input aria-label={'Quantity for '+x.name} type="number" min="1" value={x.qty} onChange={e=>setItems(old=>old.map(y=>y.id===x.id?{...y,qty:Math.max(1,Number(e.target.value)||1),updatedAt:new Date().toISOString()}:y))}/><button className="danger" aria-label={'Delete '+x.name} onClick={()=>setItems(old=>old.filter(y=>y.id!==x.id))}>×</button></div></div>)}{items.length===0&&<p className="hint">No items saved yet.</p>}</div>
 <div className="toolbar"><button className="secondary" onClick={saveCSV} disabled={!items.length}>Export CSV</button><label className="file">Import CSV<input type="file" accept=".csv,text/csv" ref={uploader} onChange={e=>{const f=e.target.files?.[0];if(f)importCSV(f)}}/></label><button className="danger" onClick={()=>{if(confirm('Clear the entire local inventory?'))setItems([])}}>Clear</button></div>
 <details><summary>Optional Google Sheets sync</summary><p className="hint">Deploy the included Apps Script. Its URL and a private token are needed. Sync sends a full replacement snapshot only when you click the button. Check the sheet after syncing.</p><label className="field">Apps Script web app URL<input value={sheetUrl} onChange={e=>setSheetUrl(e.target.value)} placeholder="https://script.google.com/macros/s/.../exec"/></label><label className="field">Sync token (kept in this browser session)<input type="password" value={sheetToken} onChange={e=>setSheetToken(e.target.value)}/></label><button disabled={!items.length} onClick={()=>void sync()}>Send snapshot to Sheets</button></details>
 </section></div><footer>No files, memory, or network traffic from MapleStory are accessed. Frames stay inside the browser; OCR downloads language assets on first use. Only manually requested sync sends item data to Google.</footer></main>
}
createRoot(document.getElementById('root')!).render(<App/>);
