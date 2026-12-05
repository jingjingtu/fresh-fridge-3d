import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {gzipSync,brotliCompressSync,constants} from 'node:zlib';
import {build,transform} from 'esbuild';
import {sampleReceiptText} from '../landing/shared/food-core.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const publicDemo=process.env.PUBLIC_DEMO==='1';
const base='/'+(process.env.SITE_BASE_PATH||'').split('/').filter(Boolean).join('/')+((process.env.SITE_BASE_PATH||'').split('/').filter(Boolean).length?'/':'');
const siteURL=publicDemo?'https://jingjingtu.github.io'+base:'http://127.0.0.1:4188/';
const url=relative=>base+relative.replace(/^\//,'');
const isolatedOutput=process.env.HOME_OUTPUT_DIR;
const dir=path.resolve(root,isolatedOutput||(publicDemo?'landing/site':'landing/dist')),assets=path.join(dir,'assets'),appDir=path.join(dir,'app');
await fs.mkdir(path.join(root,'landing/qa'),{recursive:true});
await fs.mkdir(assets,{recursive:true});await fs.mkdir(path.join(appDir,'assets'),{recursive:true});
const hash=b=>createHash('sha256').update(b).digest('hex').slice(0,10);
const model=await fs.readFile(path.resolve(root,process.env.HOME_MODEL_SOURCE||'public/landing-assets/fresh-fridge-supported.meshopt.glb'));
const modelName=`fresh-fridge.${hash(model)}.glb`;
const dish=await fs.readFile(path.join(root,'public/landing-assets/cooked-dish.meshopt.glb'));
const dishName=`cooked-dish.${hash(dish)}.glb`;
const font=await fs.readFile(path.join(root,'landing/assets/misans-heavy-subset.woff2'));
const fontName=`misans-heavy.${hash(font)}.woff2`;
const fontData='data:font/woff2;base64,'+font.toString('base64');
await fs.rm(path.join(assets,'kitchen-room.jpg'),{force:true});
const receiptCSS=await fs.readFile(path.join(root,'landing/shared/receipt.css'),'utf8');
const cssSource=(await fs.readFile(path.join(root,'landing/style.css'),'utf8'))+'\n'+receiptCSS;
const appCSS=(await fs.readFile(path.join(root,'landing/app/style.css'),'utf8'))+'\n'+receiptCSS;
const minCSS=async(source,fontURL)=>(await transform(source.split('/landing/assets/misans-heavy-subset.woff2').join(fontURL),{loader:'css',minify:true})).code;
const cssOnline=await minCSS(cssSource,url('assets/'+fontName)),cssOffline=await minCSS(cssSource,fontData);
const originalHTML=await fs.readFile(path.join(root,'landing/index.html'),'utf8');
const appHTMLSource=await fs.readFile(path.join(root,'landing/app/index.html'),'utf8');
const icon=await fs.readFile(path.join(root,'public/favicon.svg'),'utf8');
const iconData='data:image/svg+xml,'+encodeURIComponent(icon);
const assetMap={};let appAssetBytes=0;
for(const name of await fs.readdir(path.join(root,'landing/app/assets'))){
  if(!/\.(webp|svg)$/.test(name)&&name!=='sample-receipt.png')continue;
  const data=await fs.readFile(path.join(root,'landing/app/assets',name));appAssetBytes+=data.length;
  await fs.writeFile(path.join(appDir,'assets',name),data);
  assetMap[name]=`data:${name.endsWith('.svg')?'image/svg+xml':name.endsWith('.png')?'image/png':'image/webp'};base64,${data.toString('base64')}`;
}
const receiptText=await fs.readFile(path.join(root,'landing/app/assets/sample-receipt.txt'),'utf8').catch(()=>sampleReceiptText('2026-12-04'));
async function bundleApp(offline){
 const result=await build({entryPoints:[path.join(root,'landing/app/app.js')],bundle:true,write:false,minify:true,format:'iife',platform:'browser',target:['es2020'],legalComments:'none',define:{__APP_ASSET_MAP__:JSON.stringify(offline?assetMap:{}),__FRIDGE_MODEL_URL__:JSON.stringify(offline?'':url('assets/'+modelName)),__PUBLIC_DEMO__:String(publicDemo&&!offline),__SITE_BASE__:JSON.stringify(base),__OCR_ENTRY__:JSON.stringify(url('ocr/recognizer.js')),__OFFLINE_DEMO__:String(offline),__SAMPLE_RECEIPT_TEXT__:JSON.stringify(receiptText),__SAMPLE_RECEIPT_IMAGE__:JSON.stringify(offline?assetMap['sample-receipt.png']:url('app/assets/sample-receipt.png'))}});
 return result.outputFiles[0].text;
}
const appOnlineJS=await bundleApp(false),appOfflineJS=await bundleApp(true);
const appJSName=`app.${hash(appOnlineJS)}.js`;
const appOnlineCSS=await minCSS(appCSS,url('assets/'+fontName)),appOfflineCSS=await minCSS(appCSS,fontData);
const appHTML=(offline)=>appHTMLSource.replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+(offline?appOfflineCSS:appOnlineCSS)+'</style>').replace('href="assets/favicon.svg"',()=>`href="${iconData}"`).replace('<script type="module" src="app.js"></script>',()=>offline?'<script>'+appOfflineJS.replace(/<\/script/gi,'<\\/script')+'</script>':`<script defer src="${appJSName}"></script>`);
const embeddedApp=appHTML(true);
await fs.writeFile(path.join(appDir,'index.html'),appHTML(false));await fs.writeFile(path.join(appDir,appJSName),appOnlineJS);
const makeHTML=(script,online)=>originalHTML.replaceAll('__SITE_URL__',siteURL)
 .replace(/<link rel="stylesheet"[^>]+>/,()=>'<style>'+(online?cssOnline:cssOffline)+'</style>')
 .replace('/favicon.svg',()=>iconData)
 .replace('<script type="module" src="/landing/main.js"></script>',()=>script)
 .replace(/src="\/app\/assets\/([^"]+)"/g,(_,name)=>`src="${online?url('app/assets/'+name):assetMap[name]}"`)
 .replace('</head>',()=>(online?`<link rel="preload" href="${url('assets/'+modelName)}" as="fetch" crossorigin><link rel="preload" href="${url('assets/'+fontName)}" as="font" type="font/woff2" crossorigin>`:'')+'</head>')
 .replace(/(href|src|data-src)="\/(?!\/)([^"]*)"/g,(match,key,value)=>`${key}="${online?(('/'+value).startsWith(base)&&base!=='/'?'/'+value:url(value)):'/'+value}"`);
async function bundle(offline){
 const result=await build({entryPoints:[path.join(root,'landing/main.js')],bundle:true,write:false,minify:true,format:'iife',platform:'browser',target:['es2020'],legalComments:'none',define:{__EMBEDDED_DISH__:offline?JSON.stringify(dish.toString('base64')):'null',__DISH_URL__:JSON.stringify(url('assets/'+dishName)),__HOME_ASSET_MAP__:JSON.stringify(offline?assetMap:{}),__EMBEDDED_GLB__:offline?JSON.stringify(model.toString('base64')):'null',__MODEL_URL__:JSON.stringify(url('assets/'+modelName)),__PUBLIC_DEMO__:String(publicDemo&&!offline),__SITE_BASE__:JSON.stringify(base),__OCR_ENTRY__:JSON.stringify(url('ocr/recognizer.js')),__EMBEDDED_APP_HTML__:offline?JSON.stringify(embeddedApp):'null',__OFFLINE_DEMO__:String(offline),__SAMPLE_RECEIPT_TEXT__:JSON.stringify(receiptText),__SAMPLE_RECEIPT_IMAGE__:JSON.stringify(offline?assetMap['sample-receipt.png']:url('app/assets/sample-receipt.png'))}});
 return result.outputFiles[0].text;
}
const onlineJS=await bundle(false),jsName=`home.${hash(onlineJS)}.js`;
const onlineHTML=makeHTML(`<script defer src="${url('assets/'+jsName)}"></script>`,true);
const offlineJS=(await bundle(true)).replace(/<\/script/gi,'<\\/script');
const offlineHTML=makeHTML('<script>'+offlineJS+'</script>',false);
await fs.writeFile(path.join(dir,'index.html'),onlineHTML);await fs.writeFile(path.join(assets,jsName),onlineJS);
await fs.writeFile(path.join(assets,modelName),model);await fs.writeFile(path.join(assets,fontName),font);
await fs.writeFile(path.join(assets,dishName),dish);
if(!publicDemo&&!isolatedOutput)await fs.writeFile(path.join(root,'landing/鲜有数-3D首页.html'),offlineHTML);
try{await fs.cp(path.join(root,'landing/deliverables'),path.join(dir,'deliverables'),{recursive:true})}catch(e){if(e.code!=='ENOENT')throw e}

await fs.copyFile(path.join(root,'landing/assets/share-cover.jpg'),path.join(assets,'share-cover.jpg'));
if(publicDemo){
 const ocr=path.join(dir,'ocr');await fs.mkdir(path.join(ocr,'core'),{recursive:true});await fs.mkdir(path.join(ocr,'lang'),{recursive:true});
 await fs.copyFile(path.join(root,'node_modules/tesseract.js/dist/worker.min.js'),path.join(ocr,'worker.min.js'));
 for(const name of await fs.readdir(path.join(root,'node_modules/tesseract.js-core'))){if(/\.wasm(\.js)?$/.test(name))await fs.copyFile(path.join(root,'node_modules/tesseract.js-core',name),path.join(ocr,'core',name))}
 for(const lang of ['chi_sim'])await fs.copyFile(path.join(root,`node_modules/@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`),path.join(ocr,'lang',lang+'.traineddata.gz'));
 for(const [pkg,name] of [['tesseract.js','TESSERACT-LICENSE.txt'],['tesseract.js-core','CORE-LICENSE.txt']])await fs.copyFile(path.join(root,'node_modules',pkg,pkg==='tesseract.js'?'LICENSE.md':'LICENSE'),path.join(ocr,name));
 await build({entryPoints:[path.join(root,'landing/shared/browser-receipt-ocr.js')],outfile:path.join(ocr,'recognizer.js'),bundle:true,format:'esm',platform:'browser',target:['es2020'],minify:true,define:{__SITE_BASE__:JSON.stringify(base)}});
 // The historical local audit remains readable when shared from the project path.
 const audit=path.join(dir,'deliverables/鲜有数_自查与验收.html');
 try{const source=await fs.readFile(audit,'utf8');await fs.writeFile(audit,source.replaceAll('http://127.0.0.1:4188/',base).replace('</header>','<p>线上发布补充：公开版本采用浏览器内图片识别，示例小票可直接体验；下文保留此前本机验收记录。</p></header>'))}catch(e){if(e.code!=='ENOENT')throw e}
 await fs.writeFile(path.join(dir,'.nojekyll'),'');
}

const report={publicDemo,base,model:{originalBytes:(await fs.stat(path.join(root,'public/models/fresh-fridge.glb'))).size,compressedBytes:model.length,file:modelName},font:{family:'MiSans Heavy',weight:900,bytes:font.length,file:fontName},online:{htmlBytes:Buffer.byteLength(onlineHTML),jsBytes:Buffer.byteLength(onlineJS)},deferredApp:{assetBytes:appAssetBytes,jsBytes:Buffer.byteLength(appOnlineJS)},offline:{bytes:Buffer.byteLength(offlineHTML),file:'鲜有数-3D首页.html'},compression:{}};
for(const [name,data] of [['index.html',Buffer.from(onlineHTML)],['assets/'+jsName,Buffer.from(onlineJS)],['assets/'+modelName,model],['assets/'+fontName,font],['app/index.html',Buffer.from(appHTML(false))],['app/'+appJSName,Buffer.from(appOnlineJS)]]){
 const br=brotliCompressSync(data,{params:{[constants.BROTLI_PARAM_QUALITY]:9}}),gz=gzipSync(data,{level:9});
 await fs.writeFile(path.join(dir,name+'.br'),br);await fs.writeFile(path.join(dir,name+'.gz'),gz);
 report.compression[name]={raw:data.length,brotli:br.length,gzip:gz.length};
}
report.online.totalBrotliBytes=Object.entries(report.compression).filter(([name])=>!name.startsWith('app/')).reduce((n,[,item])=>n+item.brotli,0);
const keep=new Set([dishName,jsName,jsName+'.br',jsName+'.gz',modelName,modelName+'.br',modelName+'.gz',fontName,fontName+'.br',fontName+'.gz']);
for(const name of await fs.readdir(assets))if(!keep.has(name)&&/^(home\.[a-f0-9]+\.js|fresh-fridge\.[a-f0-9]+\.glb|cooked-dish\.[a-f0-9]+\.glb|misans-heavy\.[a-f0-9]+\.woff2)(\.(br|gz))?$/.test(name))await fs.unlink(path.join(assets,name));
for(const name of await fs.readdir(appDir))if(/^app\.[a-f0-9]+\.js(\.(br|gz))?$/.test(name)&&!name.startsWith(appJSName))await fs.unlink(path.join(appDir,name));
await fs.writeFile(path.join(root,publicDemo?'landing/qa/public-build-sizes.json':'landing/qa/build-sizes.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
