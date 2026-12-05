import {todayISO,addDays,validDate,catalog,expiryState} from './food-core.js';
const key='fresh-knows-stock-v3';
const offline=typeof __OFFLINE_DEMO__!=='undefined'&&__OFFLINE_DEMO__;
let receiving=false;
const clone=v=>JSON.parse(JSON.stringify(v));
const id=()=>globalThis.crypto?.randomUUID?.()||`batch-${Date.now()}-${Math.random().toString(36).slice(2)}`;
export function seedState(){
  const day=todayISO();
  return {version:3,revision:Date.now(),planned:false,receipts:[],history:[],lastUndo:null,settings:{reminderTime:'12:00',thresholdDays:3},records:[['spinach',1,1],['berry',1,1],['milk',1,2],['tomato',3,5],['broccoli',1,4],['yogurt',2,-1],['egg',6,10],['cheese',1,12]].map(([kind,qty,n],i)=>({id:`seed-${kind}`,kind,name:catalog[kind].name,qty,unit:catalog[kind].unit,zone:'cold',expiry:addDays(day,n),dateVerified:true,dateBasis:'演示中已核对的包装日期',purchasedAt:day,addedAt:day,source:'demo',batch:`seed-${i}`}))};
}
function readStorage(){try{const s=JSON.parse(localStorage.getItem(key));if(s?.version===3&&Array.isArray(s.records))return s}catch{}return seedState()}
let cached=typeof localStorage!=='undefined'?readStorage():seedState();
const listeners=new Set();
function notify(){for(const fn of listeners)fn(clone(cached))}
function commit(next){
  cached=next;cached.revision=Math.max(Date.now(),(cached.revision||0)+1);
  try{localStorage.setItem(key,JSON.stringify(cached))}catch{}
  notify();if(offline&&!receiving&&typeof window!=='undefined'){const payload={type:'fresh-stock-sync',state:clone(cached)};if(parent!==window)parent.postMessage(payload,'*');else document.getElementById('app-embed')?.contentWindow?.postMessage(payload,'*')}return clone(cached);
}
export const readState=()=>clone(cached);
export function subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn)}
export function updateState(mutator){const next=clone(cached);mutator(next);return commit(next)}
export function addBatch(items,{source='manual',receiptId='',receiptDate=''}={}){
  if(!items.length)throw new Error('至少选择一种食材');
  const rows=items.map(r=>{
    if(!r.name?.trim()||!Number.isFinite(Number(r.qty))||Number(r.qty)<=0||Number(r.qty)>9999)throw new Error('请检查食材名称和数量');
    if(r.expiry&&!validDate(r.expiry))throw new Error('请核对到期日');
    return {...r,id:id(),batch:id(),name:r.name.trim().slice(0,40),qty:Number(r.qty),expiry:r.expiry||'',dateVerified:!!r.expiry&&!!r.dateVerified,dateBasis:r.expiry&&r.dateVerified?'用户核对的日期':'日期待核对',source,receiptId,purchasedAt:receiptDate||r.purchasedAt||'',addedAt:todayISO()};
  });
  return updateState(s=>{s.lastUndo={key:id(),records:clone(s.records),receipts:[...s.receipts],planned:s.planned};s.records.push(...rows);if(receiptId)s.receipts.push(receiptId);s.history.push({type:'add',count:rows.length,at:Date.now()})});
}
export function finishRecord(recordId){return updateState(s=>{if(!s.records.some(r=>r.id===recordId))return;s.lastUndo={key:id(),records:clone(s.records),receipts:[...s.receipts],planned:s.planned};s.records=s.records.filter(r=>r.id!==recordId);s.history.push({type:'finish',at:Date.now()})})}
export function undoLast(expectedKey){return updateState(s=>{if(!s.lastUndo)return;if(expectedKey&&s.lastUndo.key!==expectedKey)throw new Error('这次操作之后已有新记录，请从清单核对最新变化');const previous=s.lastUndo;Object.assign(s,{records:previous.records,receipts:previous.receipts,planned:previous.planned});s.lastUndo=null;s.history.push({type:'undo',at:Date.now()})})}
export function consumeMeal(){
  return updateState(s=>{
    const usable=kind=>s.records.filter(r=>r.kind===kind&&['soon','fresh'].includes(expiryState(r,s.settings.thresholdDays))).sort((a,b)=>a.expiry.localeCompare(b.expiry));
    const spinach=usable('spinach'),eggs=usable('egg');
    if(spinach.reduce((v,r)=>v+r.qty,0)<1||eggs.reduce((v,r)=>v+r.qty,0)<2)throw new Error('可用食材不足，请先核对库存');
    s.lastUndo={key:id(),records:clone(s.records),receipts:[...s.receipts],planned:s.planned};
    for(const [rows,amount] of [[spinach,1],[eggs,2]]){let remaining=amount;for(const r of rows){const take=Math.min(r.qty,remaining);r.qty-=take;remaining-=take;if(!remaining)break}}
    s.records=s.records.filter(r=>r.qty>0);s.planned=false;s.history.push({type:'meal',at:Date.now()});
  });
}
export function resetState(){return commit(seedState())}
export function startPersonalInventory(){return updateState(s=>{const hadDemo=s.records.some(r=>r.source==='demo');s.records=s.records.filter(r=>r.source!=='demo');s.inventoryMode='personal';if(hadDemo)s.lastUndo=null})}
export function snapshot(){const s=readState(),sum=k=>s.records.filter(r=>r.kind===k).reduce((v,r)=>v+r.qty,0);return{spinach:sum('spinach'),eggs:sum('egg'),tomatoes:sum('tomato'),milk:sum('milk'),planned:s.planned,batches:s.history.filter(h=>h.type==='add').length,records:s.records,settings:s.settings}}
if(typeof window!=='undefined')window.addEventListener('storage',e=>{if(e.key!==key||!e.newValue)return;try{const next=JSON.parse(e.newValue);if(next.version===3&&next.revision!==cached.revision){cached=next;notify()}}catch{}});

if(offline&&typeof window!=='undefined')window.addEventListener('message',event=>{
 const frame=document.getElementById('app-embed');const trusted=parent!==window?event.source===parent:event.source===frame?.contentWindow;
 if(!trusted)return;
 if(event.data?.type==='fresh-app-ready'&&parent===window){frame.contentWindow.postMessage({type:'fresh-stock-sync',state:readState()},'*');return}
 if(event.data?.type!=='fresh-stock-sync'||event.data.state?.version!==3||!Array.isArray(event.data.state.records))return;
 receiving=true;try{commit(clone(event.data.state))}finally{receiving=false}
});
