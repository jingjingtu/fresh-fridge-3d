import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';
const root=path.resolve('landing/site'),base='/fresh-fridge-3d/';
const html=await fs.readFile(path.join(root,'index.html'),'utf8');
assert.ok(html.includes('https://jingjingtu.github.io/fresh-fridge-3d/'));
for(const [,url] of html.matchAll(/(?:href|src|data-src)="(\/[^"\s]+)"/g)){
 assert.ok(url.startsWith(base),`Unbased URL: ${url}`);let rel=decodeURIComponent(url.slice(base.length).split('?')[0]);if(rel.endsWith('/'))rel+='index.html';await fs.access(path.join(root,rel));
}
for(const name of ['ocr/recognizer.js','ocr/worker.min.js','ocr/core/tesseract-core-lstm.wasm.js','ocr/core/tesseract-core-simd-lstm.wasm.js','ocr/core/tesseract-core-relaxedsimd-lstm.wasm.js','ocr/lang/chi_sim.traineddata.gz','app/index.html'])await fs.access(path.join(root,name));
const app=await fs.readFile(path.join(root,'app/index.html'),'utf8');assert.ok(app.includes(base+'assets/misans-heavy'));
const script=await fs.readFile(path.join(root,(html.match(/<script defer src="([^"]+)"/)[1]).slice(base.length)),'utf8');assert.ok(!script.includes('fetch("/api/receipt-ocr"'));
assert.ok(!html.includes('127.0.0.1'));
const viewer=await fs.readFile(path.join(root,'model/index.html'),'utf8');
for(const [,url] of viewer.matchAll(/(?:href|src)="(\/[^"\s]+)"/g)){
 assert.ok(url.startsWith(base+'model/'),`Unbased model preview URL: ${url}`);
 let rel=url.slice(base.length);if(rel.endsWith('/'))rel+='index.html';await fs.access(path.join(root,rel));
}
assert.ok(viewer.includes(base+'model/models/fresh-fridge.glb'));
const viewerScript=viewer.match(/<script[^>]+src="([^"]+)"/)[1];
const viewerJS=await fs.readFile(path.join(root,viewerScript.slice(base.length)),'utf8');
assert.ok(viewerJS.includes(base+'model/models/'));
assert.ok(viewerJS.includes('fresh-fridge.preview.glb'));
await fs.access(path.join(root,'model/models/fresh-fridge.preview.glb'));
assert.ok((await fs.readFile(path.join(root,'model/models/fresh-fridge.glb'))).equals(await fs.readFile('public/models/supported/fresh-fridge.glb')),'Published studio model differs from supported GLB');
console.log('Pages build: homepage, original model preview, based assets, App, downloads, OCR and share metadata verified.');
