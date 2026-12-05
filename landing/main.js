import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {MeshoptDecoder} from 'meshoptimizer/decoder';
import {gsap} from 'gsap';
import {ScrollTrigger} from 'gsap/ScrollTrigger';
import {subscribe,snapshot} from './shared/stock-store.js';
import {expiryLabel} from './shared/food-core.js';
import {foodOrder,foodPosition,drawerOffset,intakePhase,sceneProgress,packedPause} from './shared/fridge-choreography.js';
import {chapterPoseEase,mealMotion,dockProgress} from './shared/meal-choreography.js';
import {projectWorldBox,solveMealPlacement} from './shared/meal-layout.js';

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
const entryTickets=document.querySelector('.chapter-open .entry-tickets'),sceneFeedback=document.querySelector('.scene-feedback'),phaseLabel=$('intake-phase');
const chapterCopies=chapters.slice(1).map(section=>section.querySelector('.chapter-copy'));
const links=[...document.querySelectorAll('.chapter-dots a')];
const motion={p:0}, displayed={p:0};
const intro={amount:reduced?1:0};
const desktops=[
  {x:.665,y:.535,h:.72,yaw:.42,roll:-.105,pitch:.035},
  {x:.61,y:.55,h:.73,yaw:.12,roll:0,pitch:.02},
  {x:.215,y:.57,h:.59,yaw:.10,roll:-.025,pitch:0},
  {x:.78,y:.50,h:.64,yaw:.40,roll:.04,pitch:.01},
  {x:.28,y:.55,h:.43,yaw:.035,roll:0,pitch:.025},
];
const mobiles=[
  {x:.60,y:.65,h:.40,yaw:.42,roll:-.075,pitch:.025},
  {x:.315,y:.80,h:.35,yaw:.08,roll:0,pitch:.01},
  {x:.43,y:.80,h:.33,yaw:.12,roll:-.025,pitch:0},
  {x:.73,y:.80,h:.30,yaw:.42,roll:.04,pitch:.01},
  {x:.5,y:.74,h:.30,yaw:.035,roll:0,pitch:.015},
];
const colors=['#d8ef71','#f7f6e9','#e4edf3','#deebba','#f7f6e9'].map(c=>new THREE.Color(c));
let renderer,scene,camera,place,fridge,mainDoor,freezerDoor,spinach,spinRest,halo,innerLight,shadow;
let foodEntries=[],drawer,drawerRest,introScroll=null;
let dishPlace,dishLocalBounds,closedLocalBounds,dishLoading=false,dishReady=false;
let cabinet;
let packedLocalBounds,packedFitCache;
let ready=false,frameId=0,lastTime=0,visible=true,width=innerWidth,height=innerHeight,dragging=false,dragX=0,dragAngle=0,dragVelocity=0;
let lastDiagnostic=-1;
let modelHeight=2.30,lastBg='',lastChapter=-1,doorAngle=0,focusAmount=0,frameCount=0,fps=0,fpsStart=0;
const hover={active:false,angle:0};
const maxAngle=THREE.MathUtils.degToRad(108);
const cameraDistance=18;
const backgroundColor=new THREE.Color();
const actual=new THREE.Vector3(),original=new THREE.Vector3();

function wake(){if(!frameId&&visible&&!document.hidden)frameId=requestAnimationFrame(frame)}
async function loadDish(){
  if(dishLoading)return;dishLoading=true;
  try{
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const data=typeof __EMBEDDED_DISH__!=='undefined'?__EMBEDDED_DISH__:null;
    const asset=data?await loader.parseAsync(Uint8Array.from(atob(data),c=>c.charCodeAt(0)).buffer,''):await loader.loadAsync(typeof __DISH_URL__!=='undefined'?__DISH_URL__:'/landing-assets/cooked-dish.meshopt.glb');
    const steam=[];asset.scene.traverse(o=>{if(o.isMesh&&(Array.isArray(o.material)?o.material:[o.material]).every(m=>/steam/i.test(m.name)))steam.push(o)});
    steam.forEach(o=>o.removeFromParent());
    dishPlace=new THREE.Group();dishPlace.add(asset.scene);scene.add(dishPlace);dishPlace.visible=false;
    asset.scene.traverse(o=>{if(o.isMesh){o.castShadow=!o.material.transparent;o.receiveShadow=true;if(o.material.transparent)o.material.depthWrite=false}});
    scene.updateMatrixWorld(true);dishLocalBounds=new THREE.Box3().setFromObject(dishPlace);
    dishReady=true;wake();
  }catch(e){perf.errors.push('餐盘加载失败：'+e.message)}
}
function resize(){
  width=innerWidth;height=innerHeight;
  packedFitCache=null;
  if(renderer){renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix()}
  wake();
}
function setupScroll(){
  const updateProgress=()=>{
    const y=scrollY;let i=0;while(i<chapters.length-2&&y>=chapters[i+1].offsetTop)i++;
    const from=chapters[i].offsetTop,to=chapters[i+1].offsetTop;
    motion.p=clamp(i+(y-from)/Math.max(1,to-from),0,chapters.length-1);
    if(ready&&!visible){displayed.p=motion.p;applyPose(displayed.p,performance.now()/1000)}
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
      ScrollTrigger.refresh();
      if(target.classList.contains('chapter'))window.scrollTo({top:target.offsetTop+(target.id==='packed'?target.offsetHeight*.42:0),behavior:'instant'});
      else target.scrollIntoView({behavior:'instant',block:'start'});
      ScrollTrigger.update();wake();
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
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(ready){displayed.p=motion.p;applyPose(displayed.p,performance.now()/1000);if(visible)renderer.render(scene,camera)}
    $('render-stage').style.visibility=visible?'visible':'hidden';
    if(visible)wake();else{cancelAnimationFrame(frameId);frameId=0}
  },{threshold:0}).observe($('story'));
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
    cabinet=model.getObjectByName('Cabinet_Fixed');
    mainDoor=model.getObjectByName('Door_Main_Pivot');freezerDoor=model.getObjectByName('Door_Freezer_Pivot');spinach=model.getObjectByName('Food_Spinach');
    if(!fridge||!mainDoor||!freezerDoor||!spinach)throw new Error('模型缺少独立门轴或菠菜节点');
    spinRest=spinach.position.clone();
    drawer=model.getObjectByName('Drawer_Crisper_Pivot');if(!drawer)throw new Error('模型缺少独立抽屉');drawerRest=drawer.position.clone();
    foodEntries=foodOrder.map(name=>{const node=model.getObjectByName(name);if(!node)throw new Error('模型缺少食材 '+name);return{node,rest:node.position.toArray()}});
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
    scene.updateMatrixWorld(true);closedLocalBounds=new THREE.Box3().setFromObject(model);
    mainDoor.rotation.y=maxAngle;freezerDoor.rotation.y=maxAngle;scene.updateMatrixWorld(true);
    packedLocalBounds=new THREE.Box3().setFromObject(model);
    mainDoor.rotation.y=0;freezerDoor.rotation.y=0;scene.updateMatrixWorld(true);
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
    $('play-intro').disabled=false;
    $('render-stage').classList.add('ready');$('load-status').innerHTML='往下滚动，打开一点新鲜 <i aria-hidden="true"></i>';
    if(!reduced)gsap.to(intro,{amount:1,duration:1.1,ease:'power3.out',onUpdate:wake});
    wake();
  }catch(e){
    perf.errors.push(e.message);document.body.classList.add('no-webgl');$('load-status').textContent='三维暂未就位，故事仍可继续阅读';console.error(e);
  }
}

function getPose(p){
  const table=width<900?mobiles:desktops;
  const i=Math.min(table.length-2,Math.floor(p)),u=clamp(p-i,0,1),k=chapterPoseEase(i,u);
  const result={};for(const key of Object.keys(table[0]))result[key]=THREE.MathUtils.lerp(table[i][key],table[i+1][key],k);
  if(p>=table.length-1)Object.assign(result,table.at(-1));
  if(width>=900&&p<.35)result.h+=.025*Math.sin(Math.PI*smooth(p/.35));
  if(width<900&&height<760){result.h*=.78;result.y+=.04}
  return result;
}
function projectBox(box){return projectWorldBox(box,camera,width,height)}
function projectedBounds(objects){const box=new THREE.Box3();for(const object of objects)if(object)box.expandByObject(object);return projectBox(box)}
function placeMeal(storyP,vh,vw){
  const caption=$('meal-dish-caption'),motion=mealMotion(storyP),narrow=width<900;
  caption.style.opacity='0';
  if(!dishReady)return;
  dishPlace.visible=motion.visible;if(!motion.visible)return;
  dishPlace.scale.setScalar((narrow?.36:.23)*vw/.74);
  dishPlace.rotation.set(.30,-.16,0);
  dishPlace.position.set(((narrow?.235:.455)-.5)*vw,-((narrow?.83:.78)-.5)*vh,.72);
  scene.updateMatrixWorld(true);
  const fridgeBox=closedLocalBounds.clone().applyMatrix4(place.matrixWorld);
  const copy=document.querySelector('.chapter-meal .chapter-copy'),meal=$('meal');
  const note=document.querySelector('.chapter-meal .meal-note');
  let leftLimit=0;
  if(!narrow){
    leftLimit=note.getBoundingClientRect().right+24;
    for(const el of copy.querySelectorAll('.body-copy,.text-link')){
      const range=document.createRange();range.selectNodeContents(el);leftLimit=Math.max(leftLimit,range.getBoundingClientRect().right+24);
    }
  }
  caption.style.width=(narrow?Math.min(width*.45,170):width<1200?180:320)+'px';
  const captionHeight=caption.getBoundingClientRect().height;
  const topLimit=narrow?copy.getBoundingClientRect().bottom+scrollY-meal.offsetTop+16:$('nav').getBoundingClientRect().height+24;
  const layout=solveMealPlacement({fridgeBox,dishBounds:dishLocalBounds,position:dishPlace.position,rotation:dishPlace.rotation,scale:dishPlace.scale.x,camera,width,height,leftLimit,topLimit,bottomLimit:height-captionHeight-42});
  dishPlace.position.copy(layout.position);dishPlace.position.y-=motion.travel*vh*.70;dishPlace.scale.setScalar(layout.scale);
  dishPlace.visible=layout.safe;
  dishPlace.updateMatrixWorld(true);
  const dishRect=projectBox(dishLocalBounds.clone().applyMatrix4(dishPlace.matrixWorld));
  caption.style.left=((dishRect.left+dishRect.right)*.5)+'px';
  caption.style.top=(dishRect.bottom+14)+'px';
  caption.style.width=Math.min(narrow?width*.45:320,Math.max(120,(dishRect.right-dishRect.left)*.95))+'px';
  caption.style.opacity=String(motion.caption*(layout.safe?1:0));
}
function fitPackedPose(template,vh,vw){
  const top=$('nav').getBoundingClientRect().height+24;
  const bottom=height-(width<900?46:52)-document.querySelector('.packed-copy').getBoundingClientRect().height-32;
  const key=[width,height,top,bottom].join(':');
  if(packedFitCache?.key===key)return packedFitCache.pose;
  const pose={...template},rotation=new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.pitch,pose.yaw,pose.roll));
  camera.updateMatrixWorld(true);let projected;
  const project=()=>{
    const scale=pose.h*vh/modelHeight;
    const matrix=new THREE.Matrix4().compose(new THREE.Vector3((pose.x-.5)*vw,-(pose.y-.5)*vh,0),rotation,new THREE.Vector3(scale,scale,scale));
    const box=packedLocalBounds.clone().applyMatrix4(matrix);let left=Infinity,right=-Infinity,upper=Infinity,lower=-Infinity;
    for(const x of [box.min.x,box.max.x])for(const y of [box.min.y,box.max.y])for(const z of [box.min.z,box.max.z]){
      const point=new THREE.Vector3(x,y,z).project(camera),sx=(point.x*.5+.5)*width,sy=(-point.y*.5+.5)*height;
      left=Math.min(left,sx);right=Math.max(right,sx);upper=Math.min(upper,sy);lower=Math.max(lower,sy);
    }
    return {left,right,top:upper,bottom:lower,width:right-left,height:lower-upper};
  };
  for(let i=0;i<4;i++){
    projected=project();const ratio=Math.min(1,(width-48)/projected.width,Math.max(80,bottom-top)/projected.height);
    if(ratio<1)pose.h*=ratio*.98;
    projected=project();pose.x+=(width*.5-(projected.left+projected.right)*.5)/width;pose.y+=((top+bottom)*.5-(projected.top+projected.bottom)*.5)/height;
  }
  packedFitCache={key,pose,bounds:project(),available:{top,bottom,left:24,right:width-24}};
  return pose;
}
function applyPose(storyP,t){
  const p=sceneProgress(storyP),pose=getPose(p),vh=2*Math.tan(THREE.MathUtils.degToRad(camera.fov*.5))*cameraDistance,vw=vh*camera.aspect;
  const pause=packedPause(storyP);let packed=width<900?{x:.30,y:.46,h:.58,yaw:.10,roll:0,pitch:.01}:{x:.42,y:.43,h:.62,yaw:.10,roll:0,pitch:.02};
  if(width<900&&height<760){packed.h*=.78;packed.y+=.04}
  if(pause>0)packed=fitPackedPose(packed,vh,vw);
  for(const key of Object.keys(packed))pose[key]=THREE.MathUtils.lerp(pose[key],packed[key],pause);
  if(width<900&&height<700&&storyP<.40){
    const amount=1-smooth((storyP-.10)/.30),top=document.querySelector('.hero-description').getBoundingClientRect().bottom+18,bottom=$('play-intro').getBoundingClientRect().top-16;
    pose.h=THREE.MathUtils.lerp(pose.h,Math.max(.10,(bottom-top)/height*.78),amount);
    pose.y=THREE.MathUtils.lerp(pose.y,(top+bottom)*.5/height,amount);
  }
  if(width<900){
    let reserve=0;
    chapterCopies.forEach((copy,index)=>{
      if(copy.closest('.chapter-packed,.chapter-handoff'))return;
      const enter=smooth((storyP-(index+1-.20))/.15);if(!enter)return;
      const bottom=copy.getBoundingClientRect().bottom+24;
      reserve=Math.max(reserve,Math.max(0,bottom/height-(pose.y-pose.h*.5))*enter);
    });
    pose.y+=reserve;
  }
  // The last pose belongs to a real, scrolling frame in the document.
  // It leaves with that frame, never behind a new section's opaque layer.
  const dock=dockProgress(p);
  if(dock>0){
    const box=$('dock-frame').getBoundingClientRect();
    pose.x=THREE.MathUtils.lerp(pose.x,(box.left+box.width*.5)/width,dock);
    pose.y=THREE.MathUtils.lerp(pose.y,(box.top+box.height*.53)/height,dock);
    pose.h=THREE.MathUtils.lerp(pose.h,box.height*.64/height,dock);
  }
  const scale=pose.h*vh/modelHeight;
  if(storyP>3.25&&!dishLoading)loadDish();
  const manual=(1-smooth(p/.70))*(dragAngle+hover.angle);
  const drift=!reduced&&p<.85?Math.sin(t*.46)*.095*(1-smooth(p/.85)):0;
  place.position.set((pose.x-.5)*vw,-(pose.y-.5)*vh-(1-intro.amount)*.65,0);
  place.scale.setScalar(scale);place.rotation.set(pose.pitch,pose.yaw+manual+drift,pose.roll);
  doorAngle=smooth((p-.20)/.54)*(1-smooth((p-2.70)/.26))*maxAngle;
  mainDoor.rotation.y=doorAngle;freezerDoor.rotation.y=doorAngle;
  if(width<900&&storyP>3.60&&storyP<4.60){
    const weight=smooth((storyP-3.60)/.20)*(1-smooth((storyP-4.50)/.10));
    for(let iteration=0;iteration<2;iteration++){
      scene.updateMatrixWorld(true);
      const rect=projectedBounds([cabinet,mainDoor,freezerDoor,drawer]);
      const dx=Math.max(0,12-rect.left)-Math.max(0,rect.right-width+12);
      const dy=Math.max(0,rect.bottom-height+18);
      place.position.x+=dx/width*vw*weight;place.position.y+=dy/height*vh*weight;
    }
  }
  drawer.position.copy(drawerRest);drawer.position.z+=drawerOffset(p);
  foodEntries.forEach((entry,index)=>{const state=foodPosition(index,entry.rest,p,width<900,true);entry.node.position.fromArray(state.position)});
  placeMeal(storyP,vh,vw);
  focusAmount=smooth((p-1.73)/.27)*(1-smooth((p-2.13)/.50));
  const f=focusAmount;
  spinach.visible=true;
  if(f>0){spinach.position.copy(spinRest);spinach.position.z=THREE.MathUtils.lerp(spinRest.z,1.08,smooth(f/.62))}
  if(f>.62)spinach.position.lerp(new THREE.Vector3(-.80,1.14,1.55),smooth((f-.62)/.38));
  if(!reduced&&f>.97)spinach.position.y+=Math.sin(t*1.3)*.010*smooth((f-.97)/.03);
  halo.visible=f>.05&&spinach.visible;halo.material.opacity=.8*smooth(f/.25);
  innerLight.intensity=.35*scale*scale*smooth(doorAngle/maxAngle);
  shadow.position.x=place.position.x+.1*scale;shadow.position.y=place.position.y-modelHeight*scale*.51;
  shadow.scale.set(scale,scale,1);shadow.material.opacity=.5;
  const i=Math.min(colors.length-2,Math.floor(p)),u=clamp(p-i,0,1),k=ease(u);
  backgroundColor.copy(colors[i]).lerp(colors[i+1],k);
  const bg='#'+backgroundColor.getHexString();
  const phaseText=intakePhase(p);if(phaseLabel.textContent!==phaseText)phaseLabel.textContent=phaseText;
  const controlsOpacity=smooth((p-.65)/.25)*(1-smooth((p-1.66)/.20));
  for(const element of [entryTickets,sceneFeedback]){element.style.opacity=String(controlsOpacity);element.inert=controlsOpacity<.01;element.setAttribute('aria-hidden',String(controlsOpacity<.01))}
  entryTickets.style.pointerEvents=controlsOpacity>.9?'auto':'none';
  document.querySelectorAll('[data-intake-step]').forEach((step,i)=>step.classList.toggle('active',i===(p<.78?0:p<1.46?1:2)));
  $('dock-frame').style.opacity=String(smooth((storyP-4.48)/.12));
  const priorityOpacity=smooth((p-1.94)/.075);
  chapterCopies.forEach((copy,index)=>{
    const amount=copy.closest('.chapter-handoff')?smooth((storyP-4.80)/.18):copy.closest('.chapter-meal')?smooth((storyP-3.72)/.16):copy.closest('.chapter-packed')?smooth((storyP-2.18)/.12)*(1-smooth((storyP-2.70)/.06)):
      width<900?smooth((storyP-(index+1-.02))/.02):(copy.closest('.chapter-priority')?priorityOpacity:1);
    copy.style.opacity=String(amount);copy.style.pointerEvents=amount>.9?'auto':'none';copy.inert=amount<.01;
  });
  if(bg!==lastBg){$('stage').style.backgroundColor=bg;document.body.style.backgroundColor=bg;lastBg=bg}
  document.querySelectorAll('.packed-decoration,.packed-label').forEach(el=>{el.style.opacity=String(smooth((storyP-2.22)/.16)*(1-smooth((storyP-2.68)/.10)))});
  const chapter=Math.min(chapters.length-1,Math.round(storyP));
  if(chapter!==lastChapter){links.forEach((l,i)=>l.classList.toggle('current',i===chapter));lastChapter=chapter}
  $('drag-handle').style.opacity=String(1-smooth(p/.4));$('drag-handle').style.pointerEvents=p<.4?'auto':'none';
  $('fridge-hover').style.pointerEvents=p<.22?'auto':'none';
  $('chapter-dots')?.classList.toggle('past-story',scrollY>chapters.at(-1).offsetTop+height*.6);
  if(t-lastDiagnostic>.12){lastDiagnostic=t;scene.updateMatrixWorld(true);$('fridge-canvas').dataset.pose=JSON.stringify({modelRect:projectedBounds([cabinet,mainDoor,freezerDoor,drawer]),dishRect:dishReady&&dishPlace.visible?projectedBounds([dishPlace]):null,progress:+p.toFixed(4),doorAngle:+THREE.MathUtils.radToDeg(doorAngle).toFixed(3),mainPivot:mainDoor.position.toArray(),freezerPivot:freezerDoor.position.toArray(),mainScale:mainDoor.scale.toArray(),freezerScale:freezerDoor.scale.toArray(),spinachZ:+spinach.position.z.toFixed(4),rootScale:+scale.toFixed(5),rootYaw:+place.rotation.y.toFixed(4),drawerZ:+drawer.position.z.toFixed(4),foodIntake:foodEntries.map((e,i)=>({name:e.node.name,progress:+foodPosition(i,e.rest,p).progress.toFixed(3),position:e.node.position.toArray(),scale:e.node.scale.toArray()}))});}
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
  if(hover.active&&!reduced&&!dragging&&displayed.p<.22)hover.angle=THREE.MathUtils.damp(hover.angle,Math.sin(ms*.00075)*.32,5,dt);
  else hover.angle=THREE.MathUtils.damp(hover.angle,0,5,dt);
  applyPose(displayed.p,ms/1000);renderer.render(scene,camera);
  if(!perf.first3DFrameMs)perf.first3DFrameMs=Math.round(performance.now());
  frameCount++;if(ms-fpsStart>1000){fps=Math.round(frameCount*1000/(ms-fpsStart));fpsStart=ms;frameCount=0}
  const active=intro.amount<1||Math.abs(displayed.p-motion.p)>.0003||dragging||Math.abs(dragVelocity)>.001||Math.abs(hover.angle)>.001||(!reduced&&(displayed.p<.85||focusAmount>.97));
  if(active)wake();
}

function stopIntro(){introScroll?.kill();introScroll=null}
document.querySelectorAll('a[href^="#"]').forEach(link=>{
  const href=link.getAttribute('href'),section=$(href.slice(1));if(!section?.classList.contains('chapter'))return;
  link.addEventListener('click',e=>{
    e.preventDefault();stopIntro();if(location.hash!==href)history.pushState(null,'',href);
    window.scrollTo({top:section.offsetTop+(section.id==='packed'?section.offsetHeight*.42:0),behavior:reduced?'instant':'smooth'});
  });
});
$('play-intro').addEventListener('click',()=>{
  stopIntro();const packedChapter=$('packed'),target=packedChapter.offsetTop+packedChapter.offsetHeight*.42;
  if(reduced){window.scrollTo({top:target,behavior:'instant'});return}
  const proxy={y:scrollY},scroll=()=>window.scrollTo({top:proxy.y,behavior:'instant'});
  introScroll=gsap.timeline({onComplete:()=>{introScroll=null}})
    .to(proxy,{y:packedChapter.offsetTop,duration:8.8,ease:'power1.inOut',onUpdate:scroll})
    .to(proxy,{y:target,duration:1.8,ease:'power1.inOut',onUpdate:scroll})
    .to({},{duration:2.8});
});
for(const event of ['wheel','touchstart'])window.addEventListener(event,stopIntro,{passive:true});
window.addEventListener('keydown',e=>{if(['ArrowDown','ArrowUp','PageDown','PageUp','Home','End','Escape',' '].includes(e.key))stopIntro()});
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

// The 3D still life is explicitly illustrative; personal stock stays in the App.
let demo=snapshot();
subscribe(()=>{demo=snapshot();wake()});
// Lightweight overview: changing a method only changes the illustration, never inventory.
const intakeModes={
  photo:{title:'这一袋，一起记下来。',label:'从照片，到食材清单',rows:[['番茄','3 个'],['鲜牛奶','1 瓶'],['西兰花','1 颗']],note:'照片流程示意 · 核对后再入库',cta:'去 App 试试拍食材',source:'<div class="photo-card"><div class="viewfinder"><img src="/app/assets/tomatoes.webp" alt="番茄" width="170" height="170"><img src="/app/assets/milk.webp" alt="鲜牛奶" width="150" height="190"><img src="/app/assets/broccoli.webp" alt="西兰花" width="160" height="160"><i></i></div><span>刚买回来的新鲜</span><b>✳</b></div>'},
  receipt:{title:'4 样食材，整理好了。',label:'从小票，到你的冰箱',rows:[['番茄','3 个'],['鲜牛奶','1 瓶'],['菠菜','1 把'],['鸡蛋','6 个']],note:'购物袋已排除 · 到期日待核对',cta:'去 App 试试拍小票',source:'<div class="receipt-paper"><span>ONE RECEIPT. ONE LIST.</span><img src="/app/assets/sample-receipt.png" alt="示例购物小票" width="760" height="1090" loading="lazy"><small>示例小票</small></div>'},
  voice:{title:'听见了，也记好了。',label:'从一句话，到一份清单',rows:[['番茄','3 个'],['鲜牛奶','1 瓶']],note:'语音流程示意 · 识别后可修改',cta:'去 App 试试说一句',source:'<div class="voice-card"><span>JUST SAY IT.</span><div class="voice-wave" aria-hidden="true">'+Array.from({length:23},(_,i)=>'<i style="--bar:'+([18,32,48,23,66,44,78][i%7])+'px"></i>').join('')+'</div><p>“三个番茄，<br>一瓶牛奶。”</p><span class="voice-caption">说一句，新鲜就有数。</span></div>'}
};
const siteBase=typeof __SITE_BASE__!=='undefined'?__SITE_BASE__:'/';
const homeAssets=typeof __HOME_ASSET_MAP__!=='undefined'?__HOME_ASSET_MAP__:{};
function selectIntake(mode,focus=false){
  const data=intakeModes[mode];if(!data)return;
  document.querySelectorAll('[data-intake]').forEach(tab=>{const active=tab.dataset.intake===mode;tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;if(active&&focus)tab.focus()});
  const preview=$('intake-preview');preview.dataset.mode=mode;preview.setAttribute('aria-labelledby','tab-'+mode);
  $('intake-source').innerHTML=data.source.replace(/\/app\/assets\/([a-zA-Z0-9_.-]+)/g,(_,name)=>homeAssets[name]||siteBase+'app/assets/'+name);
  $('intake-result-label').textContent=data.label;$('intake-result-title').innerHTML='<span>'+data.title.replace('，','，</span><span>')+'</span>';
  $('intake-result-items').innerHTML=data.rows.map(([name,qty])=>`<li><span>${name}</span><strong>${qty}</strong></li>`).join('');
  $('intake-result-note').textContent=data.note;$('intake-try').innerHTML=data.cta+' <span aria-hidden="true">↗</span>';$('intake-try').dataset.appEntry=mode;
}
document.querySelectorAll('[data-intake]').forEach(tab=>{
  tab.addEventListener('click',()=>selectIntake(tab.dataset.intake));
  tab.addEventListener('keydown',e=>{const modes=Object.keys(intakeModes),i=modes.indexOf(tab.dataset.intake);let next;
    if(e.key==='ArrowDown'||e.key==='ArrowRight')next=(i+1)%modes.length;
    if(e.key==='ArrowUp'||e.key==='ArrowLeft')next=(i+2)%modes.length;
    if(e.key==='Home')next=0;if(e.key==='End')next=2;
    if(next!==undefined){e.preventDefault();selectIntake(modes[next],true)}
  });
});
document.querySelectorAll('[data-intake-link]').forEach(link=>link.addEventListener('click',()=>selectIntake(link.dataset.intakeLink)));
selectIntake('receipt');

const appFrame=$('app-embed'),appLoading=$('embed-loading');
const embeddedApp=typeof __EMBEDDED_APP_HTML__!=='undefined'?__EMBEDDED_APP_HTML__:null;
let appStarted=false,appTimer,pendingAppPage='',pendingAppEntry='';
function navigateApp(){if(pendingAppPage||pendingAppEntry){appFrame.contentWindow.postMessage({type:'fresh-app-navigate',page:pendingAppEntry?'chat':pendingAppPage,entry:pendingAppEntry},embeddedApp?'*':location.origin);pendingAppPage='';pendingAppEntry=''}}
document.addEventListener('click',e=>{const link=e.target.closest('[data-app-entry],[data-app-page]');if(!link)return;pendingAppEntry=link.dataset.appEntry||'';pendingAppPage=link.dataset.appPage||'chat';e.preventDefault();$('app-frame').scrollIntoView({behavior:reduced?'instant':'smooth',block:'start'});loadApp();if($('app-frame').classList.contains('loaded'))navigateApp()});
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

window.freshHome={inspect(){return{ready,scroll:scrollY,progress:displayed.p,sceneProgress:sceneProgress(displayed.p),packedPause:packedPause(displayed.p),packedBounds:packedFitCache?.bounds,packedAvailable:packedFitCache?.available,targetProgress:motion.p,doorAngle:THREE.MathUtils.radToDeg(doorAngle),focus:focusAmount,mainPivot:mainDoor?.position.toArray(),freezerPivot:freezerDoor?.position.toArray(),spinach:spinach?.position.toArray(),spinachRest:spinRest?.toArray(),dishReady,dishVisible:dishPlace?.visible,modelHeight,placeScale:place?.scale.toArray(),rootPosition:place?.position.toArray(),drawer:drawer?.position.toArray(),foodIntake:foodEntries.map(e=>({name:e.node.name,position:e.node.position.toArray(),scale:e.node.scale.toArray()})),rootRotation:place?.rotation.toArray(),hover:{...hover},appStarted,drawCalls:renderer?.info.render.calls,triangles:renderer?.info.render.triangles,fps,viewport:[width,height],demo:{...demo},performance:{...perf},errors:[...perf.errors]}}};
setupScroll();
// The complete HTML and CSS paint immediately. Three.js decoding never blocks the page shell.
requestAnimationFrame(()=>setTimeout(init3D,0));
