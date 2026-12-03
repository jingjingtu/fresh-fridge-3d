import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {MeshoptDecoder} from 'meshoptimizer/decoder';
import {gsap} from 'gsap';
import {ScrollTrigger} from 'gsap/ScrollTrigger';
import {readState,subscribe,snapshot,finishRecord,undoLast,consumeMeal,updateState,resetState} from './shared/stock-store.js';
import {expiryState,expiryLabel,daysUntil} from './shared/food-core.js';
import {mountReceipt} from './shared/receipt-flow.js';

gsap.registerPlugin(ScrollTrigger);
const $=id=>document.getElementById(id);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const embedded=typeof __EMBEDDED_GLB__!=='undefined'?__EMBEDDED_GLB__:null;
const modelURL=typeof __MODEL_URL__!=='undefined'?__MODEL_URL__:'/landing-assets/fresh-fridge.meshopt.glb';
const clamp=THREE.MathUtils.clamp;
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const ease=t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2;
const startTime=performance.now();
const perf={modelReadyMs:null,initializationMs:null,modelSource:embedded?'embedded':'meshopt',errors:[]};
const chapters=[...document.querySelectorAll('.chapter')];
const links=[...document.querySelectorAll('.chapter-dots a')];
const motion={p:0}, displayed={p:0};
const intro={amount:reduced?1:0};
const desktops=[
  {x:.665,y:.535,h:.72,yaw:.42,roll:-.105,pitch:.035},
  {x:.61,y:.55,h:.73,yaw:.12,roll:0,pitch:.02},
  {x:.26,y:.57,h:.68,yaw:.15,roll:-.045,pitch:0},
  {x:.68,y:.54,h:.72,yaw:.45,roll:.09,pitch:.01},
  {x:.27,y:.55,h:.40,yaw:.035,roll:0,pitch:.025},
];
const mobiles=[
  {x:.60,y:.65,h:.40,yaw:.42,roll:-.075,pitch:.025},
  {x:.315,y:.755,h:.44,yaw:.08,roll:0,pitch:.01},
  {x:.43,y:.78,h:.39,yaw:.12,roll:-.025,pitch:0},
  {x:.63,y:.77,h:.395,yaw:.42,roll:.07,pitch:.01},
  {x:.5,y:.78,h:.31,yaw:.035,roll:0,pitch:.015},
];
const colors=['#d8ef71','#f7f6e9','#e4edf3','#deebba','#f7f6e9'].map(c=>new THREE.Color(c));
let renderer,scene,camera,place,fridge,mainDoor,freezerDoor,spinach,spinRest,halo,innerLight,shadow;
let ready=false,frameId=0,lastTime=0,visible=true,width=innerWidth,height=innerHeight,dragging=false,dragX=0,dragAngle=0,dragVelocity=0;
let lastDiagnostic=-1;
let modelHeight=2.30,lastBg='',lastChapter=-1,doorAngle=0,focusAmount=0,frameCount=0,fps=0,fpsStart=0;
const hover={active:false,angle:0};
const maxAngle=THREE.MathUtils.degToRad(108);
const cameraDistance=18;
const backgroundColor=new THREE.Color();
const actual=new THREE.Vector3(),original=new THREE.Vector3();

function wake(){if(!frameId&&visible&&!document.hidden)frameId=requestAnimationFrame(frame)}
function resize(){
  width=innerWidth;height=innerHeight;
  if(renderer){renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix()}
  wake();
}
function setupScroll(){
  const updateProgress=()=>{
    const y=scrollY;let i=0;while(i<chapters.length-2&&y>=chapters[i+1].offsetTop)i++;
    const from=chapters[i].offsetTop,to=chapters[i+1].offsetTop;
    motion.p=clamp(i+(y-from)/Math.max(1,to-from),0,chapters.length-1);
    $('nav').classList.toggle('scrolled',y>60);wake();
  };
  ScrollTrigger.create({trigger:'#story',start:'top top',end:'bottom bottom',onUpdate:updateProgress,onRefresh:updateProgress});
  updateProgress();
  // Restore a direct chapter link after ScrollTrigger's load-time refresh.
  const initialHash=location.hash;
  if(initialHash){
    const restoreAnchor=()=>{
      if(location.hash!==initialHash)return;
      const target=document.getElementById(decodeURIComponent(initialHash.slice(1)));
      if(!target)return;
      ScrollTrigger.refresh();target.scrollIntoView({behavior:'instant',block:'start'});ScrollTrigger.update();wake();
    };
    const afterLoad=()=>document.fonts.load('900 24px "MiSans Heavy"').catch(()=>{}).then(()=>requestAnimationFrame(restoreAnchor));
    if(document.readyState==='complete')afterLoad();else window.addEventListener('load',afterLoad,{once:true});
  }
  if(!reduced){
    for(const section of chapters.slice(1)){
      gsap.from(section.querySelectorAll('.reveal'),{y:28,opacity:0,duration:.85,stagger:.09,ease:'power2.out',scrollTrigger:{trigger:section,start:'top 76%',toggleActions:'play none none reverse'}});
    }
    gsap.from('.footer-wordmark',{y:40,duration:1,ease:'power2.out',scrollTrigger:{trigger:'#footer',start:'top 80%'}});
  }
  window.addEventListener('scroll',wake,{passive:true});
  window.addEventListener('resize',()=>{resize();ScrollTrigger.refresh()},{passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){cancelAnimationFrame(frameId);frameId=0}else{lastTime=0;wake()}});
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible)wake();else{cancelAnimationFrame(frameId);frameId=0}},{threshold:0}).observe($('story'));
}

async function init3D(){
  try{
    scene=new THREE.Scene();
    camera=new THREE.PerspectiveCamera(17,width/height,.1,60);camera.position.set(0,0,cameraDistance);
    renderer=new THREE.WebGLRenderer({canvas:$('fridge-canvas'),alpha:true,antialias:true,powerPreference:'high-performance'});
    renderer.setPixelRatio(Math.min(devicePixelRatio,width<900?1.25:1.5));
    renderer.setClearColor(0x000000,0);renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.02;
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;
    const pmrem=new THREE.PMREMGenerator(renderer),room=new RoomEnvironment();
    const environment=pmrem.fromScene(room,.03);scene.environment=environment.texture;scene.environmentIntensity=.82;room.dispose();pmrem.dispose();
    const hemi=new THREE.HemisphereLight('#fff9e6','#a5b596',.9);scene.add(hemi);
    const key=new THREE.DirectionalLight('#fff1d5',2.4);key.position.set(-3,6,9);key.castShadow=true;
    key.shadow.mapSize.set(width<900?512:1024,width<900?512:1024);
    Object.assign(key.shadow.camera,{left:-5,right:5,top:5,bottom:-5,near:.1,far:24});key.shadow.bias=-.00025;key.shadow.normalBias=.009;key.shadow.radius=3;scene.add(key);
    const fill=new THREE.DirectionalLight('#d2e7fb',.8);fill.position.set(4,1,5);scene.add(fill);
    const rim=new THREE.DirectionalLight('#fff5d9',1.8);rim.position.set(1,4,-4);scene.add(rim);
    place=new THREE.Group();scene.add(place);
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    let gltf;
    if(embedded){
      const binary=atob(embedded),bytes=new Uint8Array(binary.length);
      for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
      gltf=await loader.parseAsync(bytes.buffer,'');
    }else gltf=await loader.loadAsync(modelURL);
    const model=gltf.scene;
    fridge=model.getObjectByName('FreshFridge_Root');
    mainDoor=model.getObjectByName('Door_Main_Pivot');freezerDoor=model.getObjectByName('Door_Freezer_Pivot');spinach=model.getObjectByName('Food_Spinach');
    if(!fridge||!mainDoor||!freezerDoor||!spinach)throw new Error('模型缺少独立门轴或菠菜节点');
    spinRest=spinach.position.clone();
    model.traverse(o=>{
      if(!o.isMesh)return;
      for(const m of (Array.isArray(o.material)?o.material:[o.material])){
        if(m.transmission)m.transmission=0;
        if(m.transparent)m.depthWrite=false;
      }
      o.castShadow=!o.material.transparent;o.receiveShadow=true;
      if(o.material.transparent)o.renderOrder=2;
    });
    // Centre on the cabinet, never on changing open-door bounds.
    const bounds=new THREE.Box3().setFromObject(model),center=bounds.getCenter(new THREE.Vector3());
    modelHeight=bounds.max.y-bounds.min.y;
    model.position.set(0,-center.y,0);place.add(model);
    innerLight=new THREE.PointLight('#ffe6b3',.4,1.5,2);innerLight.position.set(0,1.56,.03);fridge.add(innerLight);
    halo=new THREE.Mesh(new THREE.RingGeometry(.165,.171,72),new THREE.MeshBasicMaterial({color:'#d9ef71',side:THREE.DoubleSide,transparent:true,opacity:.8,depthWrite:false}));
    halo.position.set(0,.095,-.08);halo.visible=false;spinach.add(halo);
    const shadowCanvas=document.createElement('canvas');shadowCanvas.width=128;shadowCanvas.height=128;
    const ctx=shadowCanvas.getContext('2d'),g=ctx.createRadialGradient(64,64,2,64,64,63);
    g.addColorStop(0,'rgba(29,57,30,.23)');g.addColorStop(.45,'rgba(29,57,30,.10)');g.addColorStop(1,'rgba(29,57,30,0)');ctx.fillStyle=g;ctx.fillRect(0,0,128,128);
    shadow=new THREE.Mesh(new THREE.PlaneGeometry(2.6,.35),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(shadowCanvas),transparent:true,depthWrite:false,opacity:.6}));
    shadow.position.z=-1.3;scene.add(shadow);
    resize();ready=true;
    perf.modelReadyMs=Math.round(performance.now());perf.initializationMs=Math.round(performance.now()-startTime);
    $('render-stage').classList.add('ready');$('load-status').innerHTML='往下滚动，打开一点新鲜 <i aria-hidden="true"></i>';
    if(!reduced)gsap.to(intro,{amount:1,duration:1.1,ease:'power3.out',onUpdate:wake});
    wake();
  }catch(e){
    perf.errors.push(e.message);document.body.classList.add('no-webgl');$('load-status').textContent='三维暂未就位，故事仍可继续阅读';console.error(e);
  }
}

function getPose(p){
  const table=width<900?mobiles:desktops;
  const i=Math.min(table.length-2,Math.floor(p)),u=clamp(p-i,0,1),k=ease(clamp((u-.04)/.76,0,1));
  const result={};for(const key of Object.keys(table[0]))result[key]=THREE.MathUtils.lerp(table[i][key],table[i+1][key],k);
  if(p>=table.length-1)Object.assign(result,table.at(-1));
  if(width>=900&&p<.35)result.h+=.075*Math.sin(Math.PI*smooth(p/.35));
  if(width<900&&height<760){result.h*=.78;result.y+=.04}
  return result;
}
function applyPose(p,t){
  const pose=getPose(p),vh=2*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))*cameraDistance,vw=vh*camera.aspect;
  const past=Math.max(0,scrollY-chapters.at(-1).offsetTop)/height;
  const scale=pose.h*vh/modelHeight;
  const manual=(1-smooth(p/.70))*(dragAngle+hover.angle);
  const drift=!reduced&&p<.85?Math.sin(t*.46)*.095*(1-smooth(p/.85)):0;
  place.position.set((pose.x-.5)*vw,-(pose.y-.5-past)*vh-(1-intro.amount)*.65,0);
  place.scale.setScalar(scale);place.rotation.set(pose.pitch,pose.yaw+manual+drift,pose.roll);
  doorAngle=smooth((p-.24)/.50)*(1-smooth((p-2.70)/.26))*maxAngle;
  mainDoor.rotation.y=doorAngle;freezerDoor.rotation.y=doorAngle;
  focusAmount=smooth((p-1.43)/.52)*(1-smooth((p-2.13)/.50));
  const f=focusAmount;
  spinach.visible=demo.spinach>0;
  spinach.position.copy(spinRest);
  spinach.position.z=THREE.MathUtils.lerp(spinRest.z,1.08,smooth(f/.62));
  if(f>.62)spinach.position.lerp(new THREE.Vector3(-.80,1.14,1.55),smooth((f-.62)/.38));
  if(!reduced&&f>.97)spinach.position.y+=Math.sin(t*1.3)*.010*smooth((f-.97)/.03);
  halo.visible=f>.05&&spinach.visible;halo.material.opacity=.8*smooth(f/.25);
  innerLight.intensity=.35*scale*scale*smooth(doorAngle/maxAngle);
  shadow.position.x=place.position.x+.1*scale;shadow.position.y=place.position.y-modelHeight*scale*.51;
  shadow.scale.set(scale,scale,1);shadow.material.opacity=.5;
  const i=Math.min(colors.length-2,Math.floor(p)),u=clamp(p-i,0,1),k=ease(u);
  backgroundColor.copy(colors[i]).lerp(colors[i+1],k);
  const bg='#'+backgroundColor.getHexString();
  if(bg!==lastBg){$('stage').style.backgroundColor=bg;document.body.style.backgroundColor=bg;lastBg=bg}
  const chapter=Math.min(chapters.length-1,Math.round(p));
  if(chapter!==lastChapter){links.forEach((l,i)=>l.classList.toggle('current',i===chapter));lastChapter=chapter}
  $('drag-handle').style.opacity=String(1-smooth(p/.4));$('drag-handle').style.pointerEvents=p<.4?'auto':'none';
  $('fridge-hover').style.pointerEvents=p<.22?'auto':'none';
  $('chapter-dots')?.classList.toggle('past-story',scrollY>chapters.at(-1).offsetTop+height*.6);
  if(t-lastDiagnostic>.12){lastDiagnostic=t;$('fridge-canvas').dataset.pose=JSON.stringify({progress:+p.toFixed(4),doorAngle:+THREE.MathUtils.radToDeg(doorAngle).toFixed(3),mainPivot:mainDoor.position.toArray(),freezerPivot:freezerDoor.position.toArray(),mainScale:mainDoor.scale.toArray(),freezerScale:freezerDoor.scale.toArray(),spinachZ:+spinach.position.z.toFixed(4),rootScale:+scale.toFixed(5),rootYaw:+place.rotation.y.toFixed(4)});}
  scene.updateMatrixWorld(true);
  updateLocator(f);
  if(!reduced){$('ribbon-text').setAttribute('startOffset',String(-((t*32)%940)));}
}
function updateLocator(f){
  const note=$('food-note'),line=$('locator-line');
  if(f<.15||!spinach.visible){note.hidden=true;line.setAttribute('d','');return}
  actual.set(0,.10,-.08).applyMatrix4(spinach.matrixWorld).project(camera);
  original.copy(spinRest).add(new THREE.Vector3(0,.10,-.08)).applyMatrix4(fridge.matrixWorld).project(camera);
  const x=(actual.x*.5+.5)*width,y=(-actual.y*.5+.5)*height;
  const rx=(original.x*.5+.5)*width,ry=(-original.y*.5+.5)*height;
  note.hidden=false;note.style.opacity=String(smooth((f-.15)/.40));
  const nw=width<900?186:230;
  note.style.left=clamp(x-nw*.55,16,width-nw-16)+'px';note.style.top=clamp(y+42,105,height-82)+'px';
  line.setAttribute('d',`M${rx.toFixed(1)} ${ry.toFixed(1)}Q${((rx+x)/2).toFixed(1)} ${(Math.min(y,ry)-30).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`);
  line.style.opacity=String(smooth((f-.15)/.4));
}
function frame(ms){
  frameId=0;if(!visible||document.hidden||!ready)return;
  const dt=Math.min((ms-(lastTime||ms-16.67))/1000,.05);lastTime=ms;
  displayed.p=reduced?motion.p:THREE.MathUtils.lerp(displayed.p,motion.p,1-Math.exp(-dt*8));
  if(!dragging){dragAngle+=dragVelocity*dt;dragVelocity*=Math.exp(-dt*3.8)}
  if(hover.active&&!reduced&&!dragging&&displayed.p<.22)hover.angle+=dt*.65;
  else hover.angle=THREE.MathUtils.damp(hover.angle,0,5,dt);
  applyPose(displayed.p,ms/1000);renderer.render(scene,camera);
  if(!perf.first3DFrameMs)perf.first3DFrameMs=Math.round(performance.now());
  frameCount++;if(ms-fpsStart>1000){fps=Math.round(frameCount*1000/(ms-fpsStart));fpsStart=ms;frameCount=0}
  const active=intro.amount<1||Math.abs(displayed.p-motion.p)>.0003||dragging||Math.abs(dragVelocity)>.001||Math.abs(hover.angle)>.001||(!reduced&&(displayed.p<.85||focusAmount>.97));
  if(active)wake();
}

const drag=$('drag-handle');
const hoverZone=$('fridge-hover');
function beginHover(e){if(e.pointerType==='mouse'){hover.active=true;wake()}}
function endHover(){hover.active=false;hover.angle=Math.atan2(Math.sin(hover.angle),Math.cos(hover.angle));wake()}
hoverZone.addEventListener('pointerenter',beginHover);
hoverZone.addEventListener('pointerleave',endHover);
drag.addEventListener('pointerenter',beginHover);
drag.addEventListener('pointerleave',endHover);
drag.addEventListener('pointerdown',e=>{dragging=true;dragX=e.clientX;dragVelocity=0;drag.setPointerCapture(e.pointerId);wake()});
drag.addEventListener('pointermove',e=>{if(!dragging)return;const delta=e.clientX-dragX;dragX=e.clientX;dragAngle+=delta*.012;dragVelocity=delta*.28;wake()});
drag.addEventListener('pointerup',()=>{dragging=false;wake()});
drag.addEventListener('pointercancel',()=>{dragging=false;wake()});
drag.addEventListener('keydown',e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();dragAngle+=(e.key==='ArrowLeft'?-.3:.3);wake()}});

// One inventory, shared by the story and the local App. Unknown dates never get a countdown.
let demo=snapshot(),undoSnapshot=null,toastTimer=null;
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function updateDemoUI(){
  demo=snapshot();$('inventory-status').lastElementChild.textContent=`菠菜 ${demo.spinach} 把 · 鸡蛋 ${demo.eggs} 个`;
  const r=demo.records.find(r=>r.kind==='spinach');$('food-note').querySelector('strong').textContent=r?`菠菜 · ${expiryLabel(r)}`:'菠菜已记为吃完';wake();
}
function toast(text,undo=null){updateDemoUI();$('toast-text').textContent=text;$('toast').hidden=false;$('undo-action').hidden=!undo;undoSnapshot=undo;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{$('toast').hidden=true},9000)}
function openDemo(type,notice='',undoKey=''){
  const box=$('dialog-content'),dialog=$('demo-dialog');dialog.classList.toggle('receipt-dialog',['batch','receipt'].includes(type));
  if(type==='receipt'||type==='batch'){
    box.innerHTML='<h2 id="dialog-title" class="sr-only">拍小票，整批入库</h2><div class="receipt-host"></div>';
    mountReceipt(box.querySelector('.receipt-host'),{onConfirm:()=>{dialog.close();location.hash='app-showcase';pendingAppPage='list';loadApp();if($('app-frame').classList.contains('loaded'))navigateApp()}});
  }else if(type==='reminder'){
    const state=readState(),rows=state.records.filter(r=>expiryState(r,state.settings.thresholdDays)==='soon').sort((a,b)=>daysUntil(a)-daysUntil(b));
    const unknown=state.records.filter(r=>expiryState(r)==='unknown').length;
    box.innerHTML=`<p class="eyebrow">EVERY DAY / ${esc(state.settings.reminderTime)}</p><h2 id="dialog-title">还有几天到期，<br>现在就有数。</h2><p>未来 ${state.settings.thresholdDays} 天内有 ${rows.length} 样食材到期，先把它们安排上。</p>${notice?`<div class="inline-feedback" role="status">${esc(notice)} ${undoKey?'<button class="text-link" id="inline-undo">撤销这次操作</button>':''}</div>`:''}<div class="reminder-rows">${rows.map(r=>`<div class="reminder-row"><div><strong>${esc(r.name)} <span>${esc(r.qty)} ${esc(r.unit)}</span></strong><b class="days-left">${expiryLabel(r)}</b><small>${r.expiry} 到期 · ${r.zone==='cold'?'冷藏':'冷冻'} · 已核对日期</small></div><button class="button outline" data-finish="${r.id}" aria-label="标记${esc(r.name)}吃完了">吃完了</button></div>`).join('')||'<p class="reminder-empty">目前没有临期食材。</p>'}</div>${unknown?`<p class="unknown-note">另有 ${unknown} 样到期日待核对，先保留在清单中，不猜测剩余天数。</p>`:''}<button class="button" id="acknowledge">我知道了</button><p class="subnote">“我知道了”只收起提醒；“吃完了”会更新清单，可撤销。当前为提醒预览，未发送系统通知。</p>`;
    box.querySelectorAll('[data-finish]').forEach(button=>button.onclick=()=>{const r=readState().records.find(r=>r.id===button.dataset.finish);if(!r)return;const next=finishRecord(r.id);openDemo('reminder',`${r.name}已记为吃完，清单与提醒已同步。`,next.lastUndo.key)});
    if($('inline-undo'))$('inline-undo').onclick=()=>{try{undoLast(undoKey);openDemo('reminder','已撤销，食材回到清单和提醒。')}catch(error){openDemo('reminder',error.message)}};
    $('acknowledge').onclick=()=>dialog.close();
  }else if(type==='recipe'){
    box.innerHTML=`<p class="eyebrow">TONIGHT, SOMETHING SIMPLE.</p><h2 id="dialog-title">菠菜鸡蛋小炒</h2><p>把冰箱里已有的，变成一顿简单的好饭。</p><div class="dialog-tags"><span>示例搭配</span><span>约15分钟</span><span>2人份</span></div><div class="recipe-ingredients"><div><strong>菠菜 1 把</strong><small>库存：${demo.spinach} 把</small></div><div><strong>鸡蛋 2 个</strong><small>库存：${demo.eggs} 个</small></div></div><button class="button" id="plan-meal">${demo.planned?'做完了，确认用量':'计划做这道'}</button><p class="subnote">选择搭配不会扣库存；做完确认后才更新。烹饪前请核对食材状态。</p>`;
    $('plan-meal').onclick=()=>{if(!demo.planned){updateState(s=>{s.planned=true});$('plan-meal').textContent='做完了，确认用量'}else openDemo('usage')};
  }else if(type==='usage'){
    box.innerHTML=`<p class="eyebrow">KEEP THE LIST IN SYNC.</p><h2 id="dialog-title">这一餐，用了多少？</h2><div class="usage-row"><span>菠菜</span><strong>1 把</strong></div><div class="usage-row"><span>鸡蛋</span><strong>2 个</strong></div><button class="button" id="confirm-usage">确认使用，更新库存</button><p class="subnote" id="usage-error">只扣已核对日期且未过期的批次；更新后可撤销。</p>`;
    $('confirm-usage').onclick=()=>{try{const next=consumeMeal();dialog.close();toast('这一餐已记录：菠菜 1 把、鸡蛋 2 个。',()=>undoLast(next.lastUndo.key))}catch(error){$('usage-error').textContent=error.message}};
  }
  if(!dialog.open)dialog.showModal();
}
document.querySelectorAll('[data-demo]').forEach(button=>button.addEventListener('click',()=>openDemo(button.dataset.demo)));
$('close-dialog').onclick=()=>$('demo-dialog').close();
$('demo-dialog').addEventListener('click',e=>{if(e.target===$('demo-dialog')){const b=$('demo-dialog').getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)$('demo-dialog').close()}});
$('undo-action').onclick=()=>{if(undoSnapshot){try{undoSnapshot();undoSnapshot=null;toast('已撤销，清单恢复。')}catch(error){toast(error.message)}}};
$('toast-close').onclick=()=>{$('toast').hidden=true};
subscribe(updateDemoUI);updateDemoUI();

const appFrame=$('app-embed'),appLoading=$('embed-loading');
const embeddedApp=typeof __EMBEDDED_APP_HTML__!=='undefined'?__EMBEDDED_APP_HTML__:null;
let appStarted=false,appTimer,pendingAppPage='';
function navigateApp(){if(pendingAppPage){appFrame.contentWindow.postMessage({type:'fresh-app-navigate',page:pendingAppPage},embeddedApp?'*':location.origin);pendingAppPage=''}}
function appReady(){clearTimeout(appTimer);appLoading.hidden=true;$('app-frame').classList.add('loaded');navigateApp()}
function loadApp(){
  if(appStarted)return;appStarted=true;
  if(embeddedApp)appFrame.srcdoc=embeddedApp;else appFrame.src=appFrame.dataset.src;
  $('load-app').hidden=true;$('embed-message').textContent='正在打开鲜有数 App…';
  appTimer=setTimeout(()=>{$('embed-message').textContent='App 暂未打开，请点击重试。';$('load-app').hidden=false;$('load-app').textContent='重新加载';appStarted=false},12000);
}
window.addEventListener('message',e=>{if(e.source===appFrame.contentWindow&&e.data?.type==='fresh-app-ready'&&(e.origin===location.origin||location.protocol==='file:'))appReady()});
appFrame.addEventListener('load',()=>{if(appFrame.getAttribute('src')||appFrame.srcdoc)appReady()});
$('load-app').onclick=loadApp;
if(embeddedApp){$('standalone-app').href='#app-showcase';$('standalone-app').removeAttribute('target');$('standalone-app').textContent='在下方体验 App ↓'}
new IntersectionObserver((entries,observer)=>{if(entries.some(e=>e.isIntersecting)){loadApp();observer.disconnect()}},{rootMargin:'250px'}).observe($('app-showcase'));

window.freshHome={inspect(){return{ready,scroll:scrollY,progress:displayed.p,targetProgress:motion.p,doorAngle:THREE.MathUtils.radToDeg(doorAngle),focus:focusAmount,mainPivot:mainDoor?.position.toArray(),freezerPivot:freezerDoor?.position.toArray(),spinach:spinach?.position.toArray(),spinachRest:spinRest?.toArray(),modelHeight,placeScale:place?.scale.toArray(),rootRotation:place?.rotation.toArray(),hover:{...hover},appStarted,drawCalls:renderer?.info.render.calls,triangles:renderer?.info.render.triangles,fps,viewport:[width,height],demo:{...demo},performance:{...perf},errors:[...perf.errors]}}};
setupScroll();
// The complete HTML and CSS paint immediately. Three.js decoding never blocks the page shell.
requestAnimationFrame(()=>setTimeout(init3D,0));
