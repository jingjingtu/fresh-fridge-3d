export const catalog={
  tomato:{name:'番茄',aliases:['西红柿','番茄'],unit:'个',image:'tomatoes.webp'},
  milk:{name:'鲜牛奶',aliases:['纯牛奶','鲜牛奶','牛奶'],unit:'瓶',image:'milk.webp'},
  spinach:{name:'菠菜',aliases:['菠菜'],unit:'把',image:'spinach.webp'},
  egg:{name:'鸡蛋',aliases:['鸡蛋','鲜鸡蛋','土鸡蛋'],unit:'个',image:'eggs.webp'},
  berry:{name:'草莓',aliases:['草莓'],unit:'盒',image:'berry.webp'},
  broccoli:{name:'西兰花',aliases:['西兰花','西蓝花'],unit:'颗',image:'broccoli.webp'},
  cheese:{name:'芝士',aliases:['芝士','奶酪'],unit:'盒',image:'cheese.webp'},
  yogurt:{name:'原味酸奶',aliases:['酸奶'],unit:'瓶',image:'yogurt.webp'},
  lemon:{name:'柠檬',aliases:['柠檬'],unit:'个',image:'lemon.webp'},
};
export function todayISO(now=new Date()){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(now).map(p=>[p.type,p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
export function validDate(value){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;
  const d=new Date(value+'T00:00:00Z');return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===value;
}
export function addDays(day,offset){const d=new Date(day+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10)}
export function daysUntil(record,day=todayISO()){
  if(!record.dateVerified||!validDate(record.expiry)||!validDate(day))return null;
  return Math.round((Date.parse(record.expiry+'T00:00:00Z')-Date.parse(day+'T00:00:00Z'))/86400000);
}
export function expiryState(record,threshold=3,day=todayISO()){
  const n=daysUntil(record,day);return n===null?'unknown':n<0?'expired':n<=threshold?'soon':'fresh';
}
export function expiryLabel(record,day=todayISO()){
  const n=daysUntil(record,day);return n===null?'到期日待核对':n<0?`已过期 ${-n} 天`:n===0?'今天到期':`还有 ${n} 天到期`;
}
export function identifyFood(name){
  return Object.entries(catalog).find(([,f])=>f.aliases.some(alias=>name.includes(alias)))?.[0]||'other';
}
const excluded=/购物袋|垃圾袋|纸巾|洗洁精|洗衣|牙膏|牙刷|收银|付款|实收|应收|找零|合计|总计|优惠|折扣|支付|欢迎|超市|门店|地址|电话|会员|商品名称|单价|金额|发票|税额|数量|交易|订单|收款|营业|感谢|谢谢|惠顾|小票|支付宝|微信|银联|银行卡|序号|货号|商品编码|购入日期|购物日期/;
export function parseReceipt(text){
  const normalized=String(text).normalize('NFKC').replace(/\r/g,'');
  const dateMatch=normalized.match(/(20\d{2})[-/.年](\d{1,2})[-/.月](\d{1,2})/);
  const candidateDate=dateMatch?`${dateMatch[1]}-${dateMatch[2].padStart(2,'0')}-${dateMatch[3].padStart(2,'0')}`:'';
  const receiptDate=validDate(candidateDate)?candidateDate:'';
  const lines=normalized.split('\n').map(l=>l.trim()).filter(Boolean),items=[],skipped=[];
  for(let index=0;index<lines.length;index++){
    const line=lines[index];
    if(excluded.test(line)){if(/购物袋|垃圾袋|纸巾|洗洁精/.test(line))skipped.push({line,reason:'非食材项目'});continue}
    const kind=identifyFood(line);
    let name=kind==='other'?(line.match(/^[\d\s*-]*([\u4e00-\u9fff]{2,12})(?=\s|\d|$)/)?.[1]||''):catalog[kind].name;
    if(!name||/^\d|年|日期|门店/.test(name))continue;
    const explicit=line.match(/(?:^|[^0-9.])([0-9]+(?:\.[0-9]+)?)\s*(千克|公斤|kg|克|g|斤|个|瓶|盒|颗|袋|把|包|份|罐|根|条)(?:\s|$|[0-9])/i);
    const afterName=line.slice(Math.max(0,line.indexOf(name))+name.length);
    // A plain quantity column is accepted only when followed by two money columns.
    const columns=afterName.trim().match(/^([1-9]\d?)\s+\d+\.\d{2}\s+\d+\.\d{2}(?:\s|$)/);
    const following=lines[index+1]||'';
    const continuation=kind!=='other'&&!explicit&&!columns?following.match(/^([0-9]+(?:\.[0-9]+)?)\s*(千克|公斤|kg|克|g|斤|个|瓶|盒|颗|袋|把|包|份|罐|根|条)(?:\s|$)/i):null;
    const match=explicit||columns||continuation;
    const qty=match?Number(match[1]):1;
    if(!Number.isFinite(qty)||qty<=0||qty>9999)continue;
    const unit=explicit?.[2]||continuation?.[2]||catalog[kind]?.unit||'份';
    items.push({kind,name,qty,unit,zone:'cold',expiry:'',dateVerified:false,purchasedAt:receiptDate,selected:kind!=='other',quantityEstimated:!match,sourceLine:line,needsReview:kind==='other'||!match});
  }
  return {receiptDate,items,skipped,rawText:normalized};
}
export function sampleReceiptText(day=todayISO()){
  return `鲜有数生活超市\n示例小票 / 仅用于产品演示\n购物日期 ${day}\n商品名称  数量  单价  金额\n番茄 3 个 2.50 7.50\n鲜牛奶 1 瓶 12.00 12.00\n菠菜 1 把 4.50 4.50\n鸡蛋 6 个 1.00 6.00\n购物袋 1 个 0.50 0.50\n合计 30.50\n谢谢惠顾`;
}
