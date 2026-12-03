import {createWorker,PSM} from 'tesseract.js';
const base=typeof __SITE_BASE__!=='undefined'?__SITE_BASE__:'/';
let pending=null;
export async function recognizeInBrowser(file,onProgress=()=>{}){
  // Serialize on each page; a worker is short-lived so its WASM memory is released afterwards.
  if(pending)throw new Error('正在识别另一张小票，请稍后再试。');
  const task=(async()=>{
    if(/heic|heif/i.test(file.type+' '+file.name))throw new Error('网页版请使用 JPG、PNG 或 WebP；HEIC 可先导出为 JPG。');
    let worker;
    try{
      onProgress('正在准备识别，首次使用需下载识别资源…');
      worker=await createWorker('chi_sim',1,{
        workerPath:new URL(base+'ocr/worker.min.js',location.origin).href,
        corePath:new URL(base+'ocr/core',location.origin).href,
        langPath:new URL(base+'ocr/lang',location.origin).href,
        workerBlobURL:false,
        logger:m=>{if(m.status==='recognizing text')onProgress(`正在识别小票文字 · ${Math.round(m.progress*100)}%`);},
      });
      await worker.setParameters({tessedit_pageseg_mode:PSM.SINGLE_BLOCK,preserve_interword_spaces:'1'});
      const {data}=await worker.recognize(file);
      if(!data.text.trim())throw new Error('没有读到清晰文字，请正对小票重新拍摄，或粘贴小票文字。');
      const bytes=await file.arrayBuffer();const digest=await crypto.subtle.digest('SHA-256',bytes);
      return {text:data.text,receiptId:Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join(''),engine:'Tesseract.js browser',localOnly:true};
    }finally{if(worker)await worker.terminate()}
  })();
  pending=task;try{return await task}finally{pending=null}
}
