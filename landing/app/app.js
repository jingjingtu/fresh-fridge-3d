import {catalog,todayISO,addDays,daysUntil,expiryState,expiryLabel,validDate} from '../shared/food-core.js';
import {readState,subscribe,updateState,addBatch,finishRecord,undoLast,resetState,startPersonalInventory} from '../shared/stock-store.js';
import {mountReceipt,newReceiptFlow} from '../shared/receipt-flow.js';
import {fridgeBrands,fridgeLayouts,fridgeModels,resolveFridge,readFridgeProfile,saveFridgeProfile,saveFridgePhoto,loadFridgePhoto,cacheFridgeModel} from '../shared/fridge-library.js';
import {inventoryShelves,expiryBadge} from '../shared/fridge-inventory.js';
const appAssets=typeof __APP_ASSET_MAP__!=='undefined'?__APP_ASSET_MAP__:{};
const asset=name=>appAssets[name]||'assets/'+name;
(() => {
  'use strict';
  // Shared inventory; three clear entry points, with optional browser speech recognition.
  const $ = (s, root=document) => root.querySelector(s);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const paths = {
    fridge:'<rect x="5" y="2.5" width="14" height="19" rx="3"/><path d="M5 10h14M8.5 6v1m0 7v3"/>',
    list:'<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 3h6v3H9zM9 11h6m-6 5h6"/>',
    plus:'<path d="M12 5v14M5 12h14"/>',minus:'<path d="M5 12h14"/>',
    circlePlus:'<circle cx="12" cy="12" r="9.5"/><path d="M12 7v10M7 12h10"/>',
    back:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 6 6 6-6 6"/>',
    receipt:'<path d="M5 3h14v19l-3-2-4 2-4-2-3 2zM9 8h6M9 12h6M9 16h3"/>',
    camera:'<path d="M8 5 9.5 3h5L16 5h3a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z"/><circle cx="12" cy="12" r="4"/>',
    voice:'<circle cx="12" cy="12" r="9.5"/><path d="M10 9q3 3 0 6m4-9q6 6 0 12"/><circle cx="7" cy="12" r=".8" fill="currentColor" stroke="none"/>',
    mic:'<rect x="8" y="2" width="8" height="13" rx="4"/><path d="M5 11v1a7 7 0 0 0 14 0v-1M12 19v3m-3 0h6"/>',
    bell:'<path d="M5 16h14l-2-3V9a5 5 0 0 0-10 0v4zM10 20q2 2 4 0M12 2v2"/>',
    check:'<path d="m5 12 4 4L19 6"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',
    more:'<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',
    menu:'<path d="M5 6h14M5 12h14M5 18h14"/>',
    leaf:'<path d="M20 4C7 1 1 10 7 17s16-1 13-13ZM6 20 16 9"/>',
    snow:'<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M4 10l1-4 4 1m6 10 4 1 1-4M4 14l1 4 4-1m6-10 4-1 1 4"/>',
    box:'<path d="m3 7 9-4 9 4v12l-9 3-9-3zM3 7l9 4 9-4M12 11v11M8 5l9 4"/>',
    lock:'<rect x="6" y="10" width="12" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4m-4 4v3"/>',
    send:'<path d="M12 19V5m-6 6 6-6 6 6"/>',
    image:'<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8" cy="8" r="1.5"/><path d="m3 17 6-6 4 4 3-3 5 5"/>',
    reset:'<path d="M4 11a8 8 0 1 1 1 6M4 4v7h7"/>',
    settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="currentColor" stroke="none"/><circle cx="16" cy="17" r="3" fill="currentColor" stroke="none"/>'
  };
  const icon = (name,cls='') => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.fridge}</svg>`;
  const foods=catalog;
  const commonKeys=['milk','egg','tomato','spinach','broccoli','berry'];
  const date=(offset=0)=>addDays(todayISO(),offset);
  const left=daysUntil;
  const status=r=>expiryState(r,readState().settings.thresholdDays);
  const timeLabel=expiryLabel;
  const zoneName=zone=>zone==='frozen'?'冷冻':'冷藏';
  const foodName=r=>r.name||foods[r.kind]?.name||'新食材';
  const art=(kind,cls='')=>foods[kind]?.image?`<img class="food-art ${cls}" src="${asset(foods[kind].image)}" alt="" draggable="false">`:`<span class="food-art unknown-art">${icon('box')}</span>`;
  let serial=0;
  const draft=(kind,qty=1)=>({id:`draft-${++serial}`,kind,name:foods[kind]?.name||'新食材',qty,unit:foods[kind]?.unit||'份',zone:'cold',expiry:'',dateVerified:false});
  let records=readState().records,toastTimer={};
  let fridgeProfile=readFridgeProfile(),fridgePhotoURL='';
  document.body.classList.toggle('large-type',fridgeProfile.largeText);
  let speech=null;const SpeechRecognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  function stopSpeech(){if(speech){const current=speech;speech=null;current.abort()}}
  function releasePhoto(p){if(p.photoURL){URL.revokeObjectURL(p.photoURL);p.photoURL=''}}
  const panels = {};
  function panel(id,page){return panels[id]={id,page,filter:'all',zone:'all',open:false,sheet:null,selected:[],messages:[],input:'',reminderQuiet:false,toast:null};}
  panel('primary','home');panel('chat-preview','chat');panel('list-preview','list');panel('reminder-preview','reminder');
  panels['chat-preview'].messages=[{type:'user',text:'3 个番茄，1 瓶牛奶'},{type:'draft',items:[draft('tomato',3),draft('milk',1)]}];
  let overview=true;
  const statusbar=`<div class="statusbar" aria-hidden="true"><span>9:41</span><span class="signals"><svg viewBox="0 0 17 12" fill="currentColor"><rect y="8" width="3" height="4" rx=".7"/><rect x="4.5" y="6" width="3" height="6" rx=".7"/><rect x="9" y="3" width="3" height="9" rx=".7"/><rect x="13.5" width="3" height="12" rx=".7"/></svg><svg viewBox="0 0 18 13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 4q7-5 14 0M5 7q4-3 8 0m-5 3q1-1 2 0"/></svg><svg viewBox="0 0 25 12" fill="currentColor"><rect x=".5" y=".5" width="21" height="11" rx="3" fill="none" stroke="currentColor"/><rect x="2.5" y="2.5" width="17" height="7" rx="1.4"/><path d="M23 4q3 2 0 4"/></svg></span></div>`;
  const mark = () => `<span class="brand-mark">${icon('fridge')}</span>`;
  function button(action,label,cls='',content='',attrs=''){return `<button type="button" data-action="${action}" class="${cls}" aria-label="${esc(label)}" ${attrs}>${content||esc(label)}</button>`;}
  function header(p,title){
    if(p.page==='home')return `<header class="app-head"><span class="brand">${mark()}鲜有数</span>${button('more','打开菜单','menu-btn',icon('menu'),'aria-haspopup="dialog"')}</header>`;
    const back=p.page==='list'?'':button('home','返回首页','round-btn',icon('back'));
    return `<header class="app-head"><div class="head-left">${back}<h1 class="head-title">${title}</h1></div>${button(p.page==='list'?'add':'more',p.page==='list'?'添加食材':'更多','round-btn',icon(p.page==='list'?'plus':'more'))}</header>`;
  }
  function dock(p){return `<nav class="dock" aria-label="主导航">${button('home','首页',`dock-link ${p.page==='home'?'active':''}`,icon('fridge')+'<span>首页</span>',p.page==='home'?'aria-current="page"':'')}${button('add','添加食材','add-orb',icon('plus'))}${button('list','清单',`dock-link ${p.page==='list'?'active':''}`,icon('list')+'<span>清单</span>',p.page==='list'?'aria-current="page"':'')}</nav>`;}
  const due = () => records.filter(r=>status(r)==='soon').sort((a,b)=>a.expiry.localeCompare(b.expiry));
  function inventoryCabinet(){
    return `<section class="inventory-cabinet layout-${esc(fridgeProfile.layout)}" aria-label="冰箱中的实际库存">${inventoryShelves(records).map(({zone,records:rows})=>`<div class="cabinet-zone"><h3>${zoneName(zone)}<span>${rows.length} 批</span></h3><div class="cabinet-shelf">${rows.map(r=>{const badge=expiryBadge(r);return button('detail',`查看${foodName(r)}，${badge.label}`,'cabinet-food',art(r.kind)+`<strong>${esc(foodName(r))}</strong><span>${r.qty} ${esc(r.unit)}</span><b class="${badge.state}">${badge.label}</b>`,`data-id="${r.id}"`)}).join('')||'<p class="cabinet-empty">还没放食材，记一笔就会出现在这里。</p>'}</div></div>`).join('')}</section>`;
  }
  function home(p){
    const demo=records.some(r=>r.source==='demo'),name=fridgeProfile.personal?[fridgeProfile.brand,fridgeProfile.model].filter(Boolean).join(' · ')||'我家的冰箱':'我家的冰箱';
    return `${header(p)}<div class="home-scroll"><div class="home-date"><span>${demo?'演示库存 · 可切换为我的食材':'已录入的食材，和家里对得上。'}</span><span><i class="dot"></i>每批单独计时</span></div><div class="fridge-profile-bar"><span>${esc(name)}</span>${button('my-fridge',fridgeProfile.personal?'管理我的冰箱':'上传我的冰箱','profile-entry',icon('camera')+(fridgeProfile.personal?'我的冰箱':'换成我家的'))}</div>
      <div class="fridge-stage ${p.open?'is-open':''}">${p.open?inventoryCabinet():button('toggle-fridge','打开冰箱','fridge-toggle',`<img class="fridge-art ${fridgePhotoURL?'own-fridge-photo':''}" src="${fridgePhotoURL||asset('fridge-closed.webp')}" alt="${fridgePhotoURL?'我上传的冰箱照片':'复古双门外观示例，打开后查看当前库存'}" draggable="false">`)}${p.open?'':'<span class="fridge-hint">轻点，查看里面的食材</span>'}</div>
      <section class="fridge-summary"><div><h2>${demo?'示例冰箱':'我家的冰箱'}</h2><p>共 ${records.length} 批食材 · 各有到期日</p></div>${button('toggle-fridge',p.open?'关上冰箱':'打开看看','fridge-control')}</section>
      <div class="insight-row">${button('reminder','查看到期提醒','insight',icon('bell')+`<span><strong>${due().length} 批即将到期</strong><small>${due()[0]?timeLabel(due()[0]):'暂无临期食材'}</small></span>`)}${button('receipt','拍小票整批入库','insight receipt-insight',icon('camera')+`<span><strong>小票拍一张</strong><small>整批生成食材清单</small></span>`)}</div></div>${dock(p)}`;
  }

  function list(p){
    const rows=records.filter(r=>(p.filter==='all'||status(r)===p.filter)&&(p.zone==='all'||r.zone===p.zone));
    return `${header(p,'食材清单')}<div class="content-scroll"><p class="page-sub">每一份新鲜，都在这里。</p><div class="filter-tabs" role="group" aria-label="按保质期筛选">${[['all','全部'],['soon','临期'],['unknown','待核对'],['expired','已过期']].map(([k,t])=>button('filter',t,p.filter===k?'active':'',`${t}<small>${records.filter(r=>k==='all'||status(r)===k).length}</small>`,`data-filter="${k}" aria-pressed="${p.filter===k}"`)).join('')}</div>
      <div class="list-toolbar"><span>${rows.length} 样食材</span>${button('cycle-zone','切换储存位置','',`${p.zone==='all'?'全部分区':zoneName(p.zone)} ${icon('settings')}`)}</div>
      <div class="food-list">${rows.map(r=>button('detail',`查看${foodName(r)}详情`,'food-row',art(r.kind)+`<span class="food-copy"><strong>${esc(foodName(r))}</strong><small>${r.qty} ${esc(r.unit)} · ${zoneName(r.zone)}</small></span><span class="expiry ${status(r)}">${timeLabel(r)}</span>${icon('right','row-chevron')}`,`data-id="${r.id}"`)).join('')||`<div class="empty">${icon('leaf')}<strong>这里清清爽爽</strong>暂时没有${p.filter==='soon'?'临期':p.filter==='expired'?'过期':''}食材${button('add','添加食材','text-btn')}</div>`}</div></div>${dock(p)}`;
  }
  function chatMessage(m,index){
    if(m.type==='user')return `<div class="message user-message"><div class="user-bubble">${esc(m.text)}</div></div>`;
    if(m.type==='uploaded-photo')return `<div class="message user-message"><div class="photo-demo"><img class="uploaded-food-photo" src="${esc(m.url)}" alt="刚选择的食材照片"><span>照片已选好，手动核对食材</span></div></div>`;
    if(m.type==='photo')return `<div class="message user-message"><div class="photo-demo"><div class="photo-foods">${art('tomato')}${art('milk')}${art('broccoli')}</div><span>拍照示例</span></div></div>`;
    let content='';
    if(m.type==='draft')content=`<div class="assistant-bubble"><h3>看看是不是这些？</h3>${m.items.map((r,i)=>button('edit-draft',`修改${foodName(r)}`,'draft-row',art(r.kind)+`<span><strong>${esc(foodName(r))}</strong><small>${r.qty} ${esc(r.unit)} · ${zoneName(r.zone)}</small></span><span class="row-detail">修改</span>${icon('right')}`,`data-message="${index}" data-item="${i}"`)).join('')}<div class="draft-footer"><p class="meta">数量、位置和到期日都可以修改</p>${button('confirm-draft','确认入库','primary-btn',`确认入库 · ${m.items.length} 样`,`data-message="${index}"`)}</div></div>`;
    if(m.type==='success')content=`<div class="assistant-bubble success-card"><div class="success-head"><span class="success-check">${icon('check')}</span>${m.items.length} 样食材已入库</div><p class="meta">${m.items.map(foodName).map(esc).join('、')}</p><div class="success-actions">${button('list','查看清单','','查看清单')}${button('undo-add','撤销入库','','撤销',`data-message="${index}"`)}</div></div>`;
    if(m.type==='undone')content='<div class="assistant-bubble"><span class="muted">这次入库已撤销</span></div>';
    if(m.type==='text')content=`<div class="assistant-bubble">${esc(m.text)}</div>`;
    return `<div class="message"><div class="assistant-label">${mark()}鲜有数</div>${content}</div>`;
  }
  function entryChoices(cls='entry-choices'){return `<div class="${cls}" aria-label="选择录入方式">${button('photo','拍食材','',icon('camera')+'<span>拍食材</span>')}${button('receipt','拍小票','',icon('receipt')+'<span>拍小票</span>')}${button('voice','语音输入','',icon('mic')+'<span>说一句</span>')}</div>`;}
  function chat(p){return `${header(p,'顺手记新鲜')}<div class="chat-flow" aria-live="polite">${entryChoices()}${p.messages.length?`<div class="chat-time">今天</div>${p.messages.map(chatMessage).join('')}`:`<div class="chat-welcome"><div class="welcome-art">${art('berry')}${art('milk')}${art('broccoli')}</div><h2>怎么记，都轻松。</h2><p>拍食材、拍小票、说一句，<br>也可以直接打字。</p>${button('sample-text','体验文字入库','example-chip',icon('plus')+' 3 个番茄，1 瓶牛奶')}</div>`}</div>
      <div class="composer-wrap"><form class="composer" aria-label="食材输入">${button('photo','拍照添加食材','',icon('camera'))}<input name="message" aria-label="输入食材和数量" placeholder="买了什么？顺手说说…" autocomplete="off" enterkeyhint="send" value="${esc(p.input)}"><button type="button" data-action="${p.input.trim()?'send':'voice'}" class="${p.input.trim()?'send-btn':'voice-btn'}" aria-label="${p.input.trim()?'发送':'语音输入'}">${icon(p.input.trim()?'send':'mic')}</button>${button('common','常用食材','',icon('circlePlus'))}</form></div>`;}
  function reminder(p){
    const list=due();
    return `<div class="lock-top">${icon('lock')}<div class="lock-date">${new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'long',day:'numeric',weekday:'long'}).format(new Date())}</div><div class="lock-time">${esc(readState().settings.reminderTime)}</div></div><div class="reminder-center"><section class="notification" aria-label="临期提醒"><div class="notify-title">${mark()}<h2>到期提醒</h2><span class="count">${list.length} 项</span><span class="timed">每天汇总</span></div>${p.reminderQuiet?`<div class="quiet-card">${icon('check')}<strong>本次提醒已收起</strong><p>食材仍在清单中，数量没有变化。</p>${button('show-reminder','再次查看','secondary-btn')}</div>`:`<div class="due-list">${list.map(r=>`<div class="due-row">${art(r.kind)}<span class="food-copy"><strong>${esc(foodName(r))}</strong><small><span class="due-quantity">${r.qty} ${esc(r.unit)}</span><span class="due-countdown">${timeLabel(r)}</span></small></span>${button('finish','标记'+foodName(r)+'吃完了','finish-btn',icon('check')+' 吃完了',`data-id="${r.id}"`)}</div>`).join('')||`<div class="empty">${icon('leaf')}<strong>都好好吃掉了</strong>目前没有临期食材</div>`}</div>${button('ack','我知道了','primary-btn')}`}</section></div><div class="lock-footer">${button('home','返回冰箱','unlock',icon('fridge')+' 返回冰箱')}<p>提醒样式预览 · 未发送系统通知</p></div>`;
  }
  function sheet(p){
    if(!p.sheet)return '';
    let title='',content='';const type=p.sheet.type;
    if(type==='more'){
      title='我的冰箱';content=entryChoices()+`<div class="sheet-menu">${button('my-fridge','管理我的冰箱','menu-item',icon('fridge')+'管理我的冰箱'+icon('right','row-chevron'))}${button('large-text','切换大字模式','menu-item',icon('settings')+`大字模式 · ${fridgeProfile.largeText?'已开启':'未开启'}`,`aria-pressed="${fridgeProfile.largeText}"`)}${button('reminder','临期提醒','menu-item',icon('bell')+'临期提醒'+icon('right','row-chevron'))}${button('receipt','拍小票入库','menu-item',icon('camera')+'拍小票入库'+icon('right','row-chevron'))}${button('settings','提醒设置','menu-item',icon('settings')+'提醒设置'+icon('right','row-chevron'))}${button('common','常用食材','menu-item',icon('plus')+'常用食材'+icon('right','row-chevron'))}${button('reset','重置演示','menu-item',icon('reset')+'重置演示'+icon('right','row-chevron'))}</div><p class="meta">交互演示 · 与首页共享库存 · 可随时重置</p>`;
    }
    if(type==='my-fridge'){
      const current=p.sheet.profileDraft||fridgeProfile,match=p.sheet.lookup;
      title='换成我家的冰箱';content=`<form class="fridge-profile-form"><p class="profile-intro">拍下冰箱，确认品牌和型号。<br>里面只放你自己记下的食材。</p><div class="fridge-photo-preview">${p.sheet.previewPhotoURL||fridgePhotoURL?`<img src="${p.sheet.previewPhotoURL||fridgePhotoURL}" alt="我的冰箱照片">`:icon('fridge')}</div><input class="fridge-photo-input" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" hidden>${button('choose-fridge-photo','拍摄或上传冰箱照片','secondary-btn',icon('camera')+' 拍摄 / 上传冰箱照片')}<div class="profile-fields"><label>冰箱品牌<input name="brand" list="fridge-brands-${p.id}" value="${esc(current.brand)}" placeholder="如：海尔，也可自己填写" maxlength="40"><datalist id="fridge-brands-${p.id}">${fridgeBrands.map(b=>`<option value="${b}">`).join('')}</datalist></label><label>型号<input name="model" value="${esc(current.model)}" placeholder="可查看箱体内侧的铭牌" maxlength="80"></label><label>冰箱布局<select name="layout">${fridgeLayouts.map(l=>`<option value="${l.id}" ${l.id===current.layout?'selected':''}>${l.name}</option>`).join('')}</select></label></div>${button('find-fridge-model','查找对应型号','secondary-btn','查找对应型号')}<p class="fridge-match" role="status">${match?(match.match?'已找到复古双门三维示例，可缓存。':'暂时没有这个型号，先用你选的通用布局。'):fridgeProfile.personal?'照片与品牌型号保存在当前浏览器。':'按品牌和型号查找，没有同款也能先开始记录。'}</p>${button('sample-fridge-model','查看可用三维示例','text-btn','先看复古双门三维示例')}<p class="profile-error" role="alert"></p><button class="primary-btn" type="submit">${fridgeProfile.personal?'保存我的冰箱':'保存冰箱，开始记录'}</button><p class="profile-disclosure">保存后仅移出演示食材，保留你已录入的批次。照片只在本机保存；不会自动从照片生成三维模型。</p></form>`;
    }
    if(type==='common'){
      title='常用食材';content=`<p class="sheet-description">常买的，点一下就记好。</p><div class="common-grid">${commonKeys.map(k=>button('select-food',foods[k].name,`common-card ${p.selected.includes(k)?'selected':''}`,`<span class="selection-mark">${p.selected.includes(k)?'✓':'+'}</span>${art(k)}<span>${foods[k].name}</span>`,`data-kind="${k}" aria-pressed="${p.selected.includes(k)}"`)).join('')}</div>${button('add-selected','添加所选食材','primary-btn',`添加${p.selected.length?' · '+p.selected.length+' 样':''}`,p.selected.length?'':'disabled')}`;
    }
    if(type==='photo'){
      title='拍食材';content=`<p class="sheet-description">把刚买的新鲜，一起放进镜头里。</p><div class="sample-photo-stage">${p.photoURL?`<img class="selected-photo" src="${esc(p.photoURL)}" alt="选中的食材照片">`:art('tomato')+art('milk')+art('broccoli')}<div class="scan-corner tl"></div><div class="scan-corner tr"></div><div class="scan-corner bl"></div><div class="scan-corner br"></div></div><input type="file" class="food-photo-input" accept="image/jpeg,image/png,image/webp" capture="environment" hidden><div class="photo-sheet-actions">${button('choose-photo','拍摄或选择食材照片','primary-btn',icon('camera')+' 拍摄 / 选照片')}${p.photoURL?button('photo-manual','手动核对照片里的食材','secondary-btn','核对照片里的食材'):button('sample-photo','看看拍食材的示例','secondary-btn','先看示例效果')}</div><p class="meta photo-disclosure">拍食材为流程演示。自己的照片可预览、手动补记；自动识别暂未接入。</p>`;
    }
    if(type==='voice'){
      title='说一句，记下来';const listening=p.sheet.listening;
      content=`<div class="voice-art">${icon('mic')}</div><div class="voice-demo-wave ${listening?'is-listening':''}" aria-hidden="true">${'<i></i>'.repeat(16)}</div><p class="sheet-description voice-prompt">“三个番茄，一瓶牛奶”</p><p class="voice-status" role="status">${esc(p.sheet.voiceStatus||(SpeechRecognition?'点一下开始，说完会整理成可核对清单。':'当前浏览器暂不支持语音，可先体验示例或打字录入。'))}</p>${SpeechRecognition?button(listening?'stop-voice':'start-voice',listening?'结束语音':'开始说话','primary-btn',listening?'说好了':'开始说话'):''}${button('sample-voice','体验语音示例','secondary-btn','先看语音示例')}<p class="meta photo-disclosure">实际语音由浏览器提供，可能使用浏览器的在线识别服务。</p>`;
    }
    if(type==='receipt'){title='小票入库';content='<div class="receipt-host"></div>';}
    if(type==='settings'){
      title='到期提醒设置';const settings=readState().settings;
      content=`<form class="reminder-settings"><label>每天汇总时间<input type="time" name="reminderTime" value="${esc(settings.reminderTime)}" required></label><label>提前几天提醒<input type="number" name="thresholdDays" min="1" max="7" value="${settings.thresholdDays}" required></label><p class="meta">预览会按设置展示剩余天数；系统通知调度需要正式 App 接入。</p><button class="primary-btn" type="submit">保存设置</button></form>`;
    }
    if(type==='edit'){
      const r=p.sheet.item;title=p.sheet.draft?'确认食材':'食材详情';
      content=`<form class="detail-form"><div class="sheet-food">${art(r.kind)}<div><strong>${esc(foodName(r))}</strong><p>${zoneName(r.zone)} · ${timeLabel(r)}</p></div></div><div class="fields"><div class="field-row"><label for="qty-${p.id}">数量</label><div class="stepper">${button('minus','减少数量','',icon('minus'))}<input id="qty-${p.id}" name="qty" type="number" min="1" max="9999" step="any" value="${r.qty}" required><span class="unit">${esc(r.unit)}</span>${button('plus','增加数量','',icon('plus'))}</div></div><div class="field-row"><span>存放位置</span><div class="mini-segment"><label><input type="radio" name="zone" value="cold" ${r.zone==='cold'?'checked':''}><span>冷藏</span></label><label><input type="radio" name="zone" value="frozen" ${r.zone==='frozen'?'checked':''}><span>冷冻</span></label></div></div><div class="field-row"><label for="expiry-${p.id}">到期日</label><input id="expiry-${p.id}" name="expiry" type="date" value="${r.expiry}"></div></div><p class="date-help">请核对包装到期日；未确认可留空，不参与临期倒计时。</p><p class="form-error" role="alert"></p><button type="submit" class="primary-btn">${p.sheet.draft?'保存':'保存修改'}</button>${p.sheet.draft?'':`<div class="detail-actions">${button('finish','标记吃完了','secondary-btn',icon('check')+' 吃完了',`data-id="${r.id}"`)}</div>`}</form>`;
    }
    if(type==='reset'){
      title='重新体验';content=`<div class="reset-confirm"><p>将四个页面恢复到最初的展示状态。</p>${button('confirm-reset','重置演示','primary-btn')}${button('close-sheet','继续体验','secondary-btn')}</div>`;
    }
    return `<div class="sheet-layer" data-backdrop="true"><section class="sheet" role="dialog" aria-modal="true" aria-label="${title}"><div class="sheet-handle" aria-hidden="true"></div><div class="sheet-head"><h2>${title}</h2>${button('close-sheet','关闭','round-btn',icon('close'))}</div>${content}</section></div>`;
  }
  const views={home,list,chat,reminder};
  function paint(p){
    const root=$('#'+p.id+' .screen'),scrollTop=$('.content-scroll',root)?.scrollTop||0;
    root.closest('.device').setAttribute('aria-label',({home:'首页',list:'食材清单',chat:'拍照、语音与小票入库',reminder:'到期提醒'})[p.page]);
    root.className='screen '+(p.page==='reminder'?'reminder':p.page==='home'?'home':'');root.dataset.page=p.page;
    root.innerHTML=statusbar+`<div class="app-content">${views[p.page](p)}</div><div class="home-indicator" aria-hidden="true"></div>${sheet(p)}${p.toast?`<div class="toast" role="status"><span class="toast-text">${esc(p.toast.text)}</span>${p.toast.undo?button('undo-finish','撤销','','撤销'):''}</div>`:''}`;
    if(p.page==='list'&&$('.content-scroll',root))$('.content-scroll',root).scrollTop=scrollTop;
    if(p.page==='chat'){$('.chat-flow',root).scrollTop=$('.chat-flow',root).scrollHeight;}
    if(p.sheet?.type==='receipt'){p.sheet.receiptContext||=newReceiptFlow();mountReceipt($('.receipt-host',root),{state:p.sheet.receiptContext,onConfirm:()=>go(p,'list')});}
  }
  function paintAll(){Object.values(panels).forEach(paint);}
  function releaseFridgeDraft(p){if(p.sheet?.previewPhotoURL)URL.revokeObjectURL(p.sheet.previewPhotoURL)}
  function go(p,page){stopSpeech();clearTimeout(toastTimer[p.id]);releaseFridgeDraft(p);p.page=page;p.sheet=null;p.toast=null;paint(p);}
  function openSheet(p,type,extra={}){stopSpeech();clearTimeout(toastTimer[p.id]);p.toast=null;releaseFridgeDraft(p);if(type==='photo')releasePhoto(p);p.sheet={type,...extra};paint(p);requestAnimationFrame(()=>$('#'+p.id+' .sheet [data-action="close-sheet"]')?.focus({preventScroll:true}));}
  function toast(p,text,undo=null){clearTimeout(toastTimer[p.id]);p.toast={text,undo};paint(p);toastTimer[p.id]=setTimeout(()=>{p.toast=null;paint(p)},4000);}
  function send(p,text){
    const input=text.trim();if(!input)return;
    let result=[];const counts={'一':1,'两':2,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9,'十':10};
    for(const [kind,f] of Object.entries(foods)){
      const names=[f.name,...(kind==='milk'?['牛奶']:kind==='tomato'?['西红柿']:[])];
      const name=names.find(n=>input.includes(n));if(!name)continue;
      const at=input.indexOf(name),before=input.slice(0,at),after=input.slice(at+name.length);
      const match=before.match(/([0-9一两二三四五六七八九十]+)\s*(?:个|瓶|盒|颗|袋|把|包|份)?\s*$/)||after.match(/^\s*([0-9一两二三四五六七八九十]+)/);
      const qty=Math.min(99,Math.max(1,match?(counts[match[1]]||Number(match[1])||1):1));result.push(draft(kind,qty));
    }
    p.messages.push({type:'user',text:input});p.input='';
    p.messages.push(result.length?{type:'draft',items:result}:{type:'text',text:'可以试试「3 个番茄，1 瓶牛奶」，或点 + 选择常用食材。'});
    go(p,'chat');
  }
  function reset(){
    stopSpeech();Object.values(panels).forEach(p=>{releasePhoto(p);p.messages.filter(m=>m.type==='uploaded-photo').forEach(m=>URL.revokeObjectURL(m.url))});
    resetState();records=readState().records;
    Object.entries(panels).forEach(([id,p])=>{clearTimeout(toastTimer[id]);Object.assign(p,{page:id==='primary'?'home':id==='chat-preview'?'chat':id==='list-preview'?'list':'reminder',filter:'all',zone:'all',open:false,sheet:null,messages:[],input:'',selected:[],toast:null,reminderQuiet:false});});
    panels['chat-preview'].messages=[{type:'user',text:'3 个番茄，1 瓶牛奶'},{type:'draft',items:[draft('tomato',3),draft('milk',1)]}];paintAll();
  }
  function invoke(p,b){
    const a=b.dataset.action;
    if(a==='home'){go(p,'home');return;}
    if(a==='list'){p.filter='all';p.zone='all';go(p,'list');return;}
    if(a==='add'){go(p,'chat');return;}
    if(a==='reminder'){p.reminderQuiet=false;go(p,'reminder');return;}
    if(a==='ack'){p.reminderQuiet=true;paint(p);return;}
    if(a==='show-reminder'){p.reminderQuiet=false;paint(p);return;}
    if(a==='toggle-fridge'){p.open=!p.open;p.zone='all';paint(p);return;}
    if(a==='filter'){p.filter=b.dataset.filter;paint(p);return;}
    if(a==='cycle-zone'){p.zone=p.zone==='all'?'cold':p.zone==='cold'?'frozen':'all';paint(p);return;}
    if(a==='soon'){p.filter='soon';p.zone='all';go(p,'list');return;}
    if(['more','photo','voice','common','receipt','settings','reset','my-fridge'].includes(a)){if(a==='common')p.selected=[];openSheet(p,a);return;}
    if(a==='close-sheet'){stopSpeech();releaseFridgeDraft(p);p.sheet=null;paint(p);return;}
    if(a==='large-text'){fridgeProfile=saveFridgeProfile({...fridgeProfile,largeText:!fridgeProfile.largeText});document.body.classList.toggle('large-type',fridgeProfile.largeText);paintAll();return;}
    if(a==='choose-fridge-photo'){$('#'+p.id+' .fridge-photo-input').click();return;}
    if(a==='find-fridge-model'){p.sheet.profileDraft=Object.fromEntries(new FormData(b.closest('form')));p.sheet.lookup=resolveFridge(p.sheet.profileDraft);paint(p);return;}
    if(a==='sample-fridge-model'){p.sheet.profileDraft={...fridgeModels[0]};p.sheet.lookup=resolveFridge(p.sheet.profileDraft);paint(p);return;}
    if(a==='sample-text'||a==='sample-voice'){send(p,a==='sample-voice'?'三个番茄，一瓶牛奶':'3 个番茄，1 瓶牛奶');return;}
    if(a==='choose-photo'){$('#'+p.id+' .food-photo-input').click();return;}
    if(a==='photo-manual'){p.messages.push({type:'uploaded-photo',url:p.photoURL},{type:'text',text:'照片已选好。可直接输入名称与数量，或点 + 选择常用食材。照片不会自动生成识别结果。'});p.photoURL='';go(p,'chat');return;}
    if(a==='start-voice'){
      if(!SpeechRecognition)return;stopSpeech();
      const recognition=new SpeechRecognition();speech=recognition;recognition.lang='zh-CN';recognition.interimResults=false;recognition.maxAlternatives=1;
      p.sheet.listening=true;p.sheet.voiceStatus='正在听…说完会整理成清单。';paint(p);
      recognition.onresult=e=>{if(speech!==recognition)return;const text=Array.from(e.results).map(r=>r[0].transcript).join('');speech=null;recognition.stop();if(text.trim())send(p,text)};
      recognition.onerror=e=>{if(speech!==recognition||p.sheet?.type!=='voice')return;speech=null;p.sheet.listening=false;p.sheet.voiceStatus=e.error==='not-allowed'?'麦克风未获允许，可以体验示例或打字录入。':'没有听清，可以重试，或先体验示例。';paint(p)};
      recognition.onend=()=>{if(speech!==recognition)return;speech=null;if(p.sheet?.type==='voice'){p.sheet.listening=false;p.sheet.voiceStatus='语音已结束，没有收到文字时可以再试一次。';paint(p)}};
      try{recognition.start()}catch{speech=null;p.sheet.listening=false;p.sheet.voiceStatus='暂时无法启动语音，可以先体验示例。';paint(p)}return;
    }
    if(a==='stop-voice'){speech?.stop();return;}
    if(a==='sample-photo'){p.messages.push({type:'photo'},{type:'draft',items:[draft('tomato',3),draft('milk'),draft('broccoli')]});go(p,'chat');return;}
    if(a==='send'){send(p,p.input);return;}
    if(a==='select-food'){const k=b.dataset.kind;p.selected=p.selected.includes(k)?p.selected.filter(v=>v!==k):[...p.selected,k];paint(p);return;}
    if(a==='add-selected'){if(!p.selected.length)return;p.messages.push({type:'user',text:p.selected.map(k=>foods[k].name).join('、')},{type:'draft',items:p.selected.map(k=>draft(k))});p.selected=[];go(p,'chat');return;}
    if(a==='confirm-draft'){const m=p.messages[Number(b.dataset.message)];if(m?.type!=='draft')return;const next=addBatch(m.items,{source:'manual'});m.type='success';m.undoKey=next.lastUndo.key;paintAll();return;}
    if(a==='undo-add'){const m=p.messages[Number(b.dataset.message)];if(m?.type!=='success')return;try{undoLast(m.undoKey);m.type='undone';paintAll()}catch(error){toast(p,error.message)}return;}
    if(a==='edit-draft'){const mi=Number(b.dataset.message),ri=Number(b.dataset.item);const r=p.messages[mi]?.items[ri];if(r)openSheet(p,'edit',{item:{...r},draft:true,message:mi,index:ri});return;}
    if(a==='detail'){const r=records.find(r=>r.id===b.dataset.id);if(r)openSheet(p,'edit',{item:{...r}});return;}
    if(a==='plus'||a==='minus'){const input=$('#'+p.id+' [name=qty]');input.value=Math.min(99,Math.max(1,(Number(input.value)||1)+(a==='plus'?1:-1)));return;}
    if(a==='finish'){
      const r=records.find(r=>r.id===b.dataset.id);if(!r)return;const next=finishRecord(r.id);p.sheet=null;paintAll();toast(p,`${foodName(r)}已记为吃完，清单和提醒同步更新。`,{key:next.lastUndo.key});return;
    }
    if(a==='undo-finish'){try{undoLast(p.toast?.undo?.key);p.toast=null;paintAll()}catch(error){toast(p,error.message)}return;}
    if(a==='confirm-reset'){reset();return;}
  }
  document.addEventListener('click',e=>{
    const device=e.target.closest('.device');if(!device)return;const p=panels[device.id];
    if(e.target.matches('.sheet-layer')){stopSpeech();p.sheet=null;paint(p);return;}
    const b=e.target.closest('[data-action]');if(b&&!b.disabled)invoke(p,b);
  });
  document.addEventListener('change',e=>{
    if(e.target.matches('.fridge-photo-input')){
      const p=panels[e.target.closest('.device').id],file=e.target.files[0];if(!file)return;
      if(file.size>8*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type)){$('.profile-error',e.target.form).textContent='请选择 8MB 以内的 JPG、PNG 或 WebP 照片。';return}
      p.sheet.profileDraft=Object.fromEntries(new FormData(e.target.form));releaseFridgeDraft(p);p.sheet.pendingPhoto=file;p.sheet.previewPhotoURL=URL.createObjectURL(file);paint(p);return;
    }
    if(!e.target.matches('.food-photo-input'))return;const p=panels[e.target.closest('.device').id],file=e.target.files[0];if(!file)return;
    if(file.size>8*1024*1024||!['image/jpeg','image/png','image/webp'].includes(file.type)){toast(p,'请选择 8MB 以内的 JPG、PNG 或 WebP 照片。');return;}
    releasePhoto(p);p.photoURL=URL.createObjectURL(file);paint(p);
  });
  document.addEventListener('focusin',e=>{
    if(!e.target.matches('.receipt-edit-row input:not([type=checkbox]),.receipt-edit-row select'))return;
    const field=e.target;
    requestAnimationFrame(()=>{
      const sheet=field.closest('.sheet');if(!sheet||!field.isConnected)return;
      const head=$('.sheet-head',sheet),actions=$('.receipt-buttons',sheet);if(!actions)return;
      const rect=field.getBoundingClientRect(),bounds=sheet.getBoundingClientRect();
      const top=head.getBoundingClientRect().bottom+12,bottom=actions.getBoundingClientRect().top-12;
      if(rect.top<top||rect.bottom>bottom){
        const scale=bounds.height/sheet.offsetHeight;
        sheet.scrollTop+=((rect.top+rect.bottom-top-bottom)/2)/scale;
      }
    });
  });
  document.addEventListener('input',e=>{
    if(e.target.name!=='message')return;const p=panels[e.target.closest('.device').id];p.input=e.target.value;
    const b=$('[data-action=voice],[data-action=send]',e.target.form),has=p.input.trim().length>0;
    b.dataset.action=has?'send':'voice';b.className=has?'send-btn':'voice-btn';b.setAttribute('aria-label',has?'发送':'语音输入');b.innerHTML=icon(has?'send':'voice');
  });
  document.addEventListener('submit',e=>{
    if(!e.target.closest('.device'))return;e.preventDefault();const p=panels[e.target.closest('.device').id];
    if(e.target.matches('.composer')){send(p,p.input);return;}
    if(e.target.matches('.receipt-form'))return;
    if(e.target.matches('.fridge-profile-form')){
      const form=e.target,data=new FormData(form),pending=p.sheet.pendingPhoto,submit=form.querySelector('[type=submit]');submit.disabled=true;
      (async()=>{
        try{
          const match=resolveFridge(Object.fromEntries(data)),photoKey=pending?await saveFridgePhoto(pending):fridgeProfile.photoKey;
          fridgeProfile=saveFridgeProfile({...fridgeProfile,brand:String(data.get('brand')||'').trim(),model:String(data.get('model')||'').trim(),layout:match.layout,assetId:match.match?.id||'',personal:true,photoKey});
          if(pending){if(fridgePhotoURL)URL.revokeObjectURL(fridgePhotoURL);fridgePhotoURL=URL.createObjectURL(pending)}
          releaseFridgeDraft(p);p.sheet=null;p.open=true;p.page='home';startPersonalInventory();paintAll();
          if(match.match)cacheFridgeModel(match.match).catch(()=>{});
        }catch(error){$('.profile-error',form).textContent=error.message;submit.disabled=false}
      })();return;
    }
    if(e.target.matches('.reminder-settings')){const f=new FormData(e.target);updateState(s=>{s.settings={reminderTime:String(f.get('reminderTime')),thresholdDays:Number(f.get('thresholdDays'))}});p.sheet=null;paintAll();toast(p,'提醒预览已更新');return;}
    if(e.target.matches('.detail-form')){
      const f=new FormData(e.target),qty=Number(f.get('qty')),expiry=f.get('expiry');
      if(!Number.isFinite(qty)||qty<=0||qty>9999||(expiry&&!validDate(expiry))){$('.form-error',e.target).textContent='请核对数量和日期';return;}
      const item={...p.sheet.item,qty,expiry,dateVerified:!!expiry,zone:f.get('zone')};
      if(p.sheet.draft)p.messages[p.sheet.message].items[p.sheet.index]=item;else updateState(s=>{s.records=s.records.map(r=>r.id===item.id?item:r)});
      p.sheet=null;paintAll();toast(p,'修改已保存');
    }
  });
  document.addEventListener('keydown',e=>{
    const d=e.target.closest('.device');if(!d)return;const p=panels[d.id];
    if(e.key==='Escape'&&p.sheet){stopSpeech();p.sheet=null;paint(p);return;}
    if(e.key==='Tab'&&p.sheet){const candidates=[...d.querySelectorAll('.sheet button:not(:disabled),.sheet input:not([type=radio]),.sheet input[type=radio]:checked,.sheet select,.sheet textarea')];const first=candidates[0],last=candidates.at(-1);if(e.shiftKey&&e.target===first){last?.focus();e.preventDefault();}else if(!e.shiftKey&&e.target===last){first?.focus();e.preventDefault();}}
  });
  function resize(){const count=overview&&innerWidth>980?4:1;const s=Math.min((innerHeight-145)/899,(innerWidth-116-(count-1)*38)/(426*count));document.documentElement.style.setProperty('--device-scale',Math.max(.35,s));}
  $('#overview-toggle').onclick=()=>{overview=!overview;document.body.classList.toggle('single-view',!overview);$('#overview-toggle').textContent=overview?'单屏体验':'四屏总览';$('#overview-toggle').setAttribute('aria-pressed',String(overview));resize();};
  $('#reset-demo').onclick=()=>openSheet(panels.primary,'reset');
  $('.studio-brand').onclick=e=>{e.preventDefault();go(panels.primary,'home');};
  addEventListener('resize',resize);
  if(parent!==window)document.body.classList.add('embedded-view');
  if(new URLSearchParams(location.search).get('view')==='single')$('#overview-toggle').click();
  const start=new URLSearchParams(location.search).get('screen');if(views[start])panels.primary.page=start;
  subscribe(s=>{records=s.records;queueMicrotask(paintAll)});
  addEventListener('message',event=>{if(event.source===parent&&event.data?.type==='fresh-app-navigate'&&views[event.data.page]&&(event.origin===location.origin||typeof __OFFLINE_DEMO__!=='undefined'&&__OFFLINE_DEMO__)){go(panels.primary,event.data.page);if(['photo','receipt','voice','my-fridge'].includes(event.data.entry))openSheet(panels.primary,event.data.entry)}});
  paintAll();resize();document.body.dataset.ready='true';
  async function refreshFridgePhoto(){
    const key=fridgeProfile.photoKey;
    try{const file=key?await loadFridgePhoto(key):null;if(key!==fridgeProfile.photoKey)return;
      if(fridgePhotoURL)URL.revokeObjectURL(fridgePhotoURL);fridgePhotoURL=file?URL.createObjectURL(file):'';paintAll();
    }catch{}
  }
  if(fridgeProfile.photoKey)refreshFridgePhoto();
  addEventListener('storage',event=>{if(event.key==='fresh-knows-fridge-v1'){fridgeProfile=readFridgeProfile();document.body.classList.toggle('large-type',fridgeProfile.largeText);refreshFridgePhoto()}});
  if(parent!==window)parent.postMessage({type:'fresh-app-ready'},location.origin==='null'?'*':location.origin);
})();
