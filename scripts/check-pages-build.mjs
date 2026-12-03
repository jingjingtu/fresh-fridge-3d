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
assert.ok(!html.includes('127.0.0.1'));console.log('Pages build: based assets, model, font, App, download, OCR and share metadata verified.');
