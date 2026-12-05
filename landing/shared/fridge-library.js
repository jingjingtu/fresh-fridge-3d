// Only verified assets belong in this catalog. Thousands of brand/model entries
// are a product target, not a count of assets shipped by this prototype.
export const libraryTarget=3000;
export const fridgeBrands=['海尔','美的','容声','西门子','松下','海信','其他'];
export const fridgeLayouts=[{id:'top-freezer',name:'双门 · 上冷冻'},{id:'bottom-freezer',name:'多门 · 下冷冻'},{id:'side-by-side',name:'左右对开门'}];
const assetURL=typeof __FRIDGE_MODEL_URL__!=='undefined'?__FRIDGE_MODEL_URL__:'';
export const fridgeModels=[{id:'fresh-retro',brand:'鲜有数',model:'复古双门示例',aliases:['fresh knows retro'],layout:'top-freezer',version:'1',assetURL,assetBytes:926812}];
export const normalizeModel=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[\s\-_·（）()]/g,'');
export function createModelIndex(entries){
  const exact=new Map(),byBrand=new Map();
  for(const entry of entries){
    const brand=normalizeModel(entry.brand),model=normalizeModel(entry.model);
    exact.set(brand+':'+model,entry);
    for(const alias of entry.aliases||[])exact.set(brand+':'+normalizeModel(alias),entry);
    if(!byBrand.has(brand))byBrand.set(brand,[]);byBrand.get(brand).push(entry);
  }
  return {size:entries.length,match(brand,model){return exact.get(normalizeModel(brand)+':'+normalizeModel(model))||null},search(brand,query='',limit=8){
    const q=normalizeModel(query),rows=brand?byBrand.get(normalizeModel(brand))||[]:entries;
    return rows.filter(r=>!q||[r.model,...(r.aliases||[])].some(v=>normalizeModel(v).includes(q))).slice(0,limit);
  }};
}
export const modelIndex=createModelIndex(fridgeModels);
export function resolveFridge({brand='',model='',layout='top-freezer'}={}){
  const exact=modelIndex.match(brand,model);
  return {match:exact,layout:exact?.layout||(fridgeLayouts.some(l=>l.id===layout)?layout:'top-freezer'),status:exact?'exact':'layout'};
}

const profileKey='fresh-knows-fridge-v1',cacheName='fresh-knows-models-v1';
const defaultProfile=()=>({version:1,brand:'',model:'',layout:'top-freezer',assetId:'',photoKey:'',personal:false,largeText:false});
export function readFridgeProfile(){try{return {...defaultProfile(),...JSON.parse(localStorage.getItem(profileKey)||'{}')}}catch{return defaultProfile()}}
export function saveFridgeProfile(profile){const next={...defaultProfile(),...profile,version:1};localStorage.setItem(profileKey,JSON.stringify(next));return next}
function photoDB(){return new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){reject(new Error('当前浏览器不能保存照片，请使用 HTTPS 在线版'));return}
  const request=indexedDB.open('fresh-knows-fridge-photos',1);
  request.onupgradeneeded=()=>request.result.createObjectStore('photos');
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
})}
export async function saveFridgePhoto(file){
  if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>8*1024*1024)throw new Error('请选择 8MB 以内的 JPG、PNG 或 WebP 冰箱照片');
  const db=await photoDB();try{await new Promise((resolve,reject)=>{const tx=db.transaction('photos','readwrite');tx.objectStore('photos').put(file,'my-fridge');tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}finally{db.close()}
  return 'my-fridge';
}
export async function loadFridgePhoto(key){if(!key)return null;const db=await photoDB();try{return await new Promise((resolve,reject)=>{const tx=db.transaction('photos');const req=tx.objectStore('photos').get(key);req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error)})}finally{db.close()}}
export async function cacheFridgeModel(entry,{maxModels=6}={}){
  if(!entry?.assetURL)return {status:'layout'};
  if(typeof caches==='undefined')return {status:'unavailable'};
  const url=new URL(entry.assetURL,location.href);if(url.origin!==location.origin)throw new Error('模型资源必须来自当前网站');
  const cache=await caches.open(cacheName),key=url.href;
  if(await cache.match(key))return {status:'cached'};
  const response=await fetch(key);if(!response.ok)throw new Error('模型暂时未能下载，可以先使用布局');
  const bytes=await response.arrayBuffer();if(bytes.byteLength>25*1024*1024)throw new Error('模型过大，暂不缓存');
  if(bytes.byteLength<12||new DataView(bytes).getUint32(0,true)!==0x46546c67)throw new Error('模型文件未就绪，可以先使用布局');
  await cache.put(key,new Response(bytes,{headers:{'Content-Type':'model/gltf-binary','X-Model-Version':entry.version}}));
  const keys=await cache.keys();for(const old of keys.slice(0,Math.max(0,keys.length-maxModels)))await cache.delete(old);
  return {status:'cached',bytes:bytes.byteLength};
}
