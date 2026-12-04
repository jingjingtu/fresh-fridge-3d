import {parseReceipt,sampleReceiptText,identifyFood} from './food-core.js';
import {readState,addBatch} from './stock-store.js';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sampleText=typeof __SAMPLE_RECEIPT_TEXT__!=='undefined'?__SAMPLE_RECEIPT_TEXT__:sampleReceiptText();
const publicDemo=typeof __PUBLIC_DEMO__!=='undefined'&&__PUBLIC_DEMO__;
const browserOCREntry=typeof __OCR_ENTRY__!=='undefined'?__OCR_ENTRY__:'/ocr/recognizer.js';
const sampleImage=typeof __SAMPLE_RECEIPT_IMAGE__!=='undefined'?__SAMPLE_RECEIPT_IMAGE__:'/app/assets/sample-receipt.png';
export const newReceiptFlow=()=>({stage:'start',items:[],skipped:[],rawText:'',receiptDate:'',receiptId:'',preview:sampleImage,source:'sample',error:'',busy:false,allowDuplicate:false});
export function mountReceipt(container,{state=newReceiptFlow(),onConfirm=()=>{},onCancel=()=>{}}={}){
  const prefix='receipt-'+Math.random().toString(36).slice(2,8);
  function updateCount(){
    const selected=state.items.filter(r=>r.selected),button=container.querySelector('[data-receipt="confirm"]');
    if(button){button.textContent=`确认入库 · ${selected.length} 样`;button.disabled=!selected.length||isDuplicate()&&!state.allowDuplicate}
    const note=container.querySelector('[data-receipt-count]');
    if(note){const unknown=selected.filter(r=>!r.dateVerified).length;note.textContent=unknown?`${unknown} 样到期日待核对，可先入库，补好日期后再倒计时提醒。`:'已填写的到期日将用于倒计时提醒。'}
  }
  function isDuplicate(){return !!state.receiptId&&readState().receipts.includes(state.receiptId)}
  function render(){
    container.classList.add('receipt-flow');container.setAttribute('aria-busy',String(state.busy));
    const heading=`<p class="receipt-eyebrow">ONE RECEIPT. ONE EDITABLE LIST.</p><h2>一张小票，整批记好。</h2>`;
    if(state.stage==='start'||state.stage==='loading'){
      container.innerHTML=heading+`<p class="receipt-intro">拍一次，先得到一份可修改的食材清单。核对后，一起入库。</p><div class="receipt-start"><img src="${esc(state.preview)}" alt="用于演示的小票，列有番茄、牛奶、菠菜和鸡蛋" class="receipt-paper"><div class="receipt-entry"><span class="receipt-count">4 <small>样食材，一次核对</small></span><button type="button" class="receipt-primary" data-receipt="sample" ${state.busy?'disabled':''}>${state.busy?'正在识别小票…':'用示例小票体验'}</button><button type="button" class="receipt-secondary" data-receipt="upload" ${state.busy?'disabled':''}>上传我的小票</button><button type="button" class="receipt-text-link" data-receipt="text">或粘贴小票文字</button><input class="receipt-file" type="file" accept="${publicDemo?'image/jpeg,image/png,image/webp':'image/jpeg,image/png,image/webp,image/heic'}" aria-label="上传小票图片" hidden><p class="receipt-help">${state.busy?'识别文字 → 整理食材 → 等你核对':'图片在你的设备上识别；可先用示例体验。'}</p></div></div><p class="receipt-boundary">小票可带回名称、数量与购买日期。食品到期日仍需核对包装或手填，不从购物日期猜一个期限。</p>`;
    }else if(state.stage==='text'){
      container.innerHTML=heading+`<p class="receipt-intro">把小票文字粘在这里，数量、非食材项目仍可在下一步核对。</p><label class="receipt-text-label" for="${prefix}-raw">小票文字</label><textarea id="${prefix}-raw" class="receipt-raw" aria-label="小票文字" rows="10">${esc(state.rawText||sampleText)}</textarea><div class="receipt-buttons"><button type="button" class="receipt-primary" data-receipt="parse-text">生成食材清单</button><button type="button" class="receipt-secondary" data-receipt="restart">返回上传</button></div>`;
    }else if(state.stage==='review'){
      container.innerHTML=heading+`<p class="receipt-intro">${state.source==='vision'||state.source==='browser'?'已识别小票文字':state.source==='text'?'已整理小票文字':'示例识别结果'}。把拿不准的改一下，再一次确认。</p><div class="receipt-summary"><span>${state.items.length} 个候选项目</span><label class="receipt-purchase">购买日期<input type="date" value="${esc(state.receiptDate)}" data-receipt="purchase-date" aria-label="小票购买日期"></label></div>${isDuplicate()?`<label class="receipt-duplicate"><input type="checkbox" data-receipt="duplicate" ${state.allowDuplicate?'checked':''}> 这张小票可能录过了，仍作为新批次入库</label>`:''}<form class="receipt-form"><div class="receipt-review-list">${state.items.map((r,i)=>`<section class="receipt-edit-row"><div class="receipt-row-heading"><label><input type="checkbox" data-index="${i}" data-field="selected" aria-label="选择${esc(r.name)}" ${r.selected?'checked':''}> 加入清单</label><button type="button" class="receipt-remove" data-receipt="remove" data-index="${i}" aria-label="移除${esc(r.name)}">移除</button></div><div class="receipt-fields"><label>食材名称<input value="${esc(r.name)}" data-index="${i}" data-field="name" aria-label="第${i+1}项食材名称" maxlength="40" ${r.selected?'required':''}></label><label>数量<input type="number" inputmode="decimal" min="0.001" max="9999" step="any" value="${r.qty}" data-index="${i}" data-field="qty" aria-label="${esc(r.name)}数量" ${r.selected?'required':''}></label><label>单位<input value="${esc(r.unit)}" data-index="${i}" data-field="unit" aria-label="${esc(r.name)}单位" maxlength="8" ${r.selected?'required':''}></label></div><div class="receipt-date-fields"><label><span class="receipt-field-label">到期日 <small>${r.dateVerified?'已核对':'待核对'}</small></span><input type="date" value="${esc(r.expiry)}" data-index="${i}" data-field="expiry" aria-label="${esc(r.name)}到期日"></label><label><span class="receipt-field-label">分区</span><select data-index="${i}" data-field="zone" aria-label="${esc(r.name)}分区"><option value="cold" ${r.zone==='cold'?'selected':''}>冷藏</option><option value="frozen" ${r.zone==='frozen'?'selected':''}>冷冻</option></select></label></div>${r.needsReview?'<p class="receipt-row-note">名称或数量需要你再看一眼；估计数量可直接修改。</p>':''}</section>`).join('')}</div>${state.skipped.length?`<p class="receipt-skipped">未加入：${state.skipped.map(r=>esc(r.line)).join('、')}（非食材项目）</p>`:''}<button type="button" class="receipt-text-link" data-receipt="add">＋ 添加漏掉的食材</button><p class="receipt-count-note" data-receipt-count></p><div class="receipt-buttons"><button type="submit" class="receipt-primary" data-receipt="confirm">确认入库</button><button type="button" class="receipt-secondary" data-receipt="restart">重新选小票</button></div></form>`;
    }else if(state.stage==='done'){
      container.innerHTML=`<p class="receipt-eyebrow">ALL TOGETHER, IN THE FRIDGE.</p><h2>${state.savedCount} 样食材，一起记好了。</h2><p class="receipt-intro">清单已更新。核对过的到期日会显示剩余天数；未知日期会继续标为“待核对”。</p><div class="receipt-done-names">${state.savedNames.map(n=>`<span>${esc(n)}</span>`).join('')}</div><div class="receipt-buttons"><button type="button" class="receipt-primary" data-receipt="done">去看看食材清单</button><button type="button" class="receipt-secondary" data-receipt="restart">再录一张</button></div>`;
    }
    if(state.error){const error=document.createElement('p');error.className='receipt-error';error.setAttribute('role','alert');error.textContent=state.error;container.append(error)}
    bind();updateCount();
  }
  function applyText(text,source,receiptId=''){
    const parsed=parseReceipt(text);Object.assign(state,parsed,{source,receiptId,stage:parsed.items.length?'review':'text',error:parsed.items.length?'':'没有找到可确认的食材。可以修正小票文字后再生成。',busy:false});render();
  }
  async function recognize(file,isSample=false){
    if(file.size>8*1024*1024){state.error='图片超过 8MB，请选择更小、清晰的小票照片。';state.stage='start';render();return}
    state.busy=true;state.error='';state.stage='loading';render();
    try{
      if(!/^https?:$/.test(location.protocol)){
        if(isSample){applyText(sampleText,'sample','sample-receipt-v3');return}
        throw new Error('离线文件可体验示例或粘贴文字；识别自己的照片请打开本机预览服务。');
      }
      if(typeof __PUBLIC_DEMO__!=='undefined'&&__PUBLIC_DEMO__){
        state.preview=URL.createObjectURL(file);
        try{
          const {recognizeInBrowser}=await import(/* @vite-ignore */ browserOCREntry);
          const result=await recognizeInBrowser(file,message=>{const help=container.querySelector('.receipt-help');if(help)help.textContent=message});
          applyText(result.text,'browser',result.receiptId);
        }finally{URL.revokeObjectURL(state.preview);state.preview=sampleImage}
        return;
      }
      const dataURL=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(new Error('图片读取失败'));reader.readAsDataURL(file)});
      state.preview=dataURL;
      const response=await fetch('/api/receipt-ocr',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({image:dataURL}),signal:AbortSignal.timeout(25000)});
      const result=await response.json();if(!response.ok)throw new Error(result.error||'暂时无法识别这张小票');
      applyText(result.text,'vision',result.receiptId);
    }catch(e){state.busy=false;state.stage='start';state.error=e.name==='TimeoutError'?'识别时间较长，请重新拍一张清晰的小票，或先粘贴文字。':(e.message||'识别没有完成，请重试或粘贴小票文字。');render()}
  }
  function bind(){
    container.onclick=async e=>{
      const button=e.target.closest('[data-receipt]');if(!button||button.disabled)return;
      const action=button.dataset.receipt;
      if(action==='upload'){container.querySelector('.receipt-file').click();return}
      if(action==='sample'){
        if(publicDemo||!/^https?:$/.test(location.protocol)){applyText(sampleText,'sample','sample-receipt-v3');return}
        try{const res=await fetch(sampleImage);if(!res.ok)throw new Error('示例小票暂时没读到，请重新加载。');const blob=await res.blob();await recognize(new File([blob],'sample-receipt.png',{type:'image/png'}),true)}catch(e){state.error=e.message;render()}return;
      }
      if(action==='text'){state.stage='text';render();return}
      if(action==='parse-text'){const value=container.querySelector('.receipt-raw').value;applyText(value,'text','text-'+value.replace(/\s/g,'').slice(0,240));return}
      if(action==='restart'){Object.assign(state,newReceiptFlow());render();return}
      if(action==='remove'){state.items.splice(Number(button.dataset.index),1);render();return}
      if(action==='add'){state.items.push({kind:'other',name:'',qty:1,unit:'份',zone:'cold',expiry:'',dateVerified:false,selected:true,needsReview:true});render();return}
      if(action==='done'){onConfirm(readState());return}
      if(action==='cancel'){onCancel();return}
    };
    const file=container.querySelector('.receipt-file');if(file)file.onchange=()=>{if(file.files[0])recognize(file.files[0])};
    function change(e){
      const input=e.target;if(input.dataset.receipt==='purchase-date'){state.receiptDate=input.value;return}if(input.dataset.receipt==='duplicate'){state.allowDuplicate=input.checked;updateCount();return}
      if(!input.dataset.field)return;const row=state.items[Number(input.dataset.index)],field=input.dataset.field;
      row[field]=field==='selected'?input.checked:field==='qty'?Number(input.value):input.value;
      if(field==='selected'){input.closest('.receipt-edit-row').querySelectorAll('.receipt-fields input').forEach(field=>field.required=row.selected)}
      if(field==='name')row.kind=identifyFood(input.value);
      if(field==='expiry'){row.dateVerified=!!input.value;input.parentElement.querySelector('small').textContent=input.value?'已核对':'待核对'}
      updateCount();
    }
    container.oninput=change;container.onchange=change;
    const form=container.querySelector('.receipt-form');if(form)form.onsubmit=e=>{
      e.preventDefault();if(isDuplicate()&&!state.allowDuplicate){state.error='请先确认是否要重复入库。';render();return}
      const selected=state.items.filter(r=>r.selected);try{addBatch(selected,{source:['vision','browser'].includes(state.source)?'receipt-ocr':state.source,receiptId:state.receiptId,receiptDate:state.receiptDate});state.stage='done';state.savedCount=selected.length;state.savedNames=selected.map(r=>r.name);state.error='';render()}catch(error){state.error=error.message;render()}
    };
  }
  render();return state;
}
