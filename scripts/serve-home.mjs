import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {parseReceipt} from '../landing/shared/food-core.js';
const project=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const root=path.join(project,'landing/dist');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.glb':'model/gltf-binary','.svg':'image/svg+xml','.json':'application/json','.woff2':'font/woff2','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg','.md':'text/markdown; charset=utf-8','.docx':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','.txt':'text/plain; charset=utf-8'};
const run=promisify(execFile);let activeOCR=0;
function json(res,status,value){const bytes=Buffer.from(JSON.stringify(value));res.writeHead(status,{'Content-Type':types['.json'],'Content-Length':bytes.length,'Cache-Control':'no-store'});res.end(bytes)}
async function recognizeReceipt(req,res){
  if(req.headers.origin&&!['http://127.0.0.1:4188','http://localhost:4188'].includes(req.headers.origin)){json(res,403,{error:'请从本机预览页上传图片'});return}
  if(activeOCR>=2){json(res,429,{error:'正在处理其他小票，请稍后再试'});return}
  let temporary;activeOCR++;
  try{
    const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>12*1024*1024)throw new Error('图片过大，请选择 8MB 以内的清晰图片');chunks.push(chunk)}
    const payload=JSON.parse(Buffer.concat(chunks).toString()),match=String(payload.image||'').match(/^data:image\/(png|jpeg|webp|heic);base64,([a-zA-Z0-9+/=\r\n]+)$/);
    if(!match)throw new Error('请上传 JPG、PNG、WebP 或 HEIC 图片');
    const image=Buffer.from(match[2],'base64');if(image.length>8*1024*1024)throw new Error('图片超过 8MB');
    temporary=await fs.mkdtemp(path.join(os.tmpdir(),'fresh-receipt-'));const input=path.join(temporary,'receipt.'+match[1]);await fs.writeFile(input,image);
    const {stdout}=await run(path.join(project,'tools/receipt-ocr'),[input],{timeout:22000,maxBuffer:2*1024*1024});
    const result=JSON.parse(stdout),parsed=parseReceipt(result.text);
    json(res,200,{...result,...parsed,receiptId:createHash('sha256').update(image).digest('hex'),localOnly:true});
  }catch(error){json(res,400,{error:error.killed?'识别时间较长，请重拍清晰的小票':error.code==='ENOENT'?'本机识别工具尚未就绪，可先体验示例文字解析':error.message.startsWith('Unexpected')?'图片数据没有读完整，请重新选择':String(error.stderr||error.message).slice(0,220)})}
  finally{activeOCR--;if(temporary)await fs.rm(temporary,{recursive:true,force:true})}
}
const server=http.createServer(async(req,res)=>{
  try{
    if(req.method==='POST'&&new URL(req.url,'http://127.0.0.1').pathname==='/api/receipt-ocr'){await recognizeReceipt(req,res);return}
    if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);res.end();return}
    const url=new URL(req.url,'http://127.0.0.1');
    let route=decodeURIComponent(url.pathname);
    if(route==='/offline.html'){
      const data=await fs.readFile(path.join(project,'landing/鲜有数-3D首页.html'));
      res.writeHead(200,{'Content-Type':types['.html'],'Content-Length':data.length,'Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:data);return;
    }
    if(route.endsWith('/'))route+='index.html';
    const file=path.resolve(root,'.'+route);
    if(!file.startsWith(root+path.sep)){res.writeHead(403);res.end();return}
    let data;const accept=req.headers['accept-encoding']||'';
    const headers={'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':route.startsWith('/assets/')?'public,max-age=31536000,immutable':'no-cache','Vary':'Accept-Encoding'};
    if(accept.includes('br')){try{data=await fs.readFile(file+'.br');headers['Content-Encoding']='br'}catch{}}
    if(!data&&accept.includes('gzip')){try{data=await fs.readFile(file+'.gz');headers['Content-Encoding']='gzip'}catch{}}
    if(!data)data=await fs.readFile(file);
    headers['Content-Length']=data.length;res.writeHead(200,headers);res.end(req.method==='HEAD'?undefined:data);
  }catch(e){res.writeHead(e.code==='ENOENT'?404:500);res.end('Page unavailable')}
});
server.listen(4188,'127.0.0.1',()=>console.log('Fresh Fridge homepage: http://127.0.0.1:4188/'));
