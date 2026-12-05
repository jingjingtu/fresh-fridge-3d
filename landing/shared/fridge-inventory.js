import {daysUntil,expiryState} from './food-core.js';
// Every tile corresponds to one purchase batch. Never merge dates by food name.
export function inventoryShelves(records,day){
  const order=(a,b)=>{const x=daysUntil(a,day),y=daysUntil(b,day);return (x??Infinity)-(y??Infinity)||String(a.id).localeCompare(String(b.id))};
  return ['cold','frozen'].map(zone=>({zone,records:records.filter(r=>(r.zone||'cold')===zone&&Number(r.qty)>0).sort(order)}));
}
export function expiryBadge(record,day){
  const n=daysUntil(record,day),state=expiryState(record,3,day);
  return n===null?{number:null,label:'日期待核对',state}:n<0?{number:Math.abs(n),label:`已过期 ${Math.abs(n)} 天`,state}:n===0?{number:0,label:'今天到期',state}:{number:n,label:`还有 ${n} 天`,state};
}
