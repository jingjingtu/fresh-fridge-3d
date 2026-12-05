import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {fileURLToPath} from 'node:url';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {solveMealPlacement,projectWorldBox} from '../landing/shared/meal-layout.js';
import {mealMotion,dockProgress,chapterPoseEase} from '../landing/shared/meal-choreography.js';
import {sceneProgress} from '../landing/shared/fridge-choreography.js';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const fridge=await io.read(fileURLToPath(new URL('../public/models/fresh-fridge.glb',import.meta.url)));
const dish=await io.read(fileURLToPath(new URL('../public/landing-assets/cooked-dish.glb',import.meta.url)));
const cache=new Map();
function localBoxes(doc,withoutSteam=false){
 const entries=[];
 function visit(node,parent,doorAngle=0){
  let matrix=new THREE.Matrix4().fromArray(node.getMatrix());
  if(/Door_(Main|Freezer)_Pivot/.test(node.getName()))matrix.multiply(new THREE.Matrix4().makeRotationY(doorAngle));
  matrix=parent.clone().multiply(matrix);
  const mesh=node.getMesh();
  if(mesh)for(const p of mesh.listPrimitives()){
   if(withoutSteam&&/steam/i.test(p.getMaterial()?.getName()))continue;
   let b=cache.get(p);if(!b){const a=p.getAttribute('POSITION');b=new THREE.Box3(new THREE.Vector3(...a.getMin([])),new THREE.Vector3(...a.getMax([])));cache.set(p,b)}
   entries.push(b.clone().applyMatrix4(matrix));
  }
  for(const c of node.listChildren())visit(c,matrix,doorAngle);
 }
 return angle=>{entries.length=0;for(const n of doc.getRoot().listScenes()[0].listChildren())visit(n,new THREE.Matrix4(),angle||0);const result=new THREE.Box3();for(const b of entries)result.union(b);return result};
}
const fridgeBounds=localBoxes(fridge),dishBounds=localBoxes(dish,true)(0),closed=fridgeBounds(0);
const center=closed.getCenter(new THREE.Vector3()),modelHeight=closed.max.y-closed.min.y;
closed.translate(new THREE.Vector3(0,-center.y,0));
const clamp=t=>Math.min(1,Math.max(0,t)),smooth=v=>{v=clamp(v);return v*v*(3-2*v)};

test('dish has left the scene before the fridge starts travelling to the App',()=>{
 for(let story=3.5;story<=5;story+=.001){
  const m=mealMotion(story);if(m.visible){assert.equal(dockProgress(sceneProgress(story)),0);assert.equal(chapterPoseEase(3,story-4),0)}
 }
 assert.equal(mealMotion(4.1).enter,1);assert.equal(mealMotion(4.1).leave,0);
 assert.equal(mealMotion(4.47).visible,false);
});

test('real bowl and fridge envelopes never intersect across screen sizes and the entire meal transition',()=>{
 const screens=[[320,667],[390,667],[390,844],[768,1024],[900,720],[1024,640],[1280,720],[1440,900],[1920,1080],[2560,1440]];
 for(const [width,height] of screens){
  const narrow=width<900,camera=new THREE.PerspectiveCamera(17,width/height,.1,60);camera.position.z=18;camera.updateMatrixWorld(true);
  const vh=2*Math.tan(17*Math.PI/360)*18,vw=vh*width/height;
  const pose=narrow?{x:.73,y:.80,h:.30,yaw:.42,roll:.04,pitch:.01}:{x:.78,y:.50,h:.64,yaw:.40,roll:.04,pitch:.01};
  if(narrow&&height<760){pose.h*=.78;pose.y+=.04}
  const pos=new THREE.Vector3((pose.x-.5)*vw,-(pose.y-.5)*vh,0),s=pose.h*vh/modelHeight;
  const matrix=()=>new THREE.Matrix4().compose(pos,new THREE.Quaternion().setFromEuler(new THREE.Euler(pose.pitch,pose.yaw,pose.roll)),new THREE.Vector3(s,s,s));
  if(narrow)for(let i=0;i<2;i++){
   const r=projectWorldBox(closed.clone().applyMatrix4(matrix()),camera,width,height);
   pos.x+=(Math.max(0,12-r.left)-Math.max(0,r.right-width+12))/width*vw;
  }
  const cabinet=closed.clone().applyMatrix4(matrix());let restScale;
  for(let story=3.802;story<4.46;story+=.002){
   const motion=mealMotion(story),layout=solveMealPlacement({fridgeBox:cabinet,dishBounds,position:new THREE.Vector3(((narrow?.235:.455)-.5)*vw,-((narrow?.83:.78)-.5)*vh-motion.travel*vh*.70,.72),rotation:new THREE.Euler(.30,-.16,0),scale:(narrow?.36:.23)*vw/.74,camera,width,height});
   assert.ok(layout.safe,`no feasible layout at ${width} × ${height}, ${story}`);
   const p=sceneProgress(story),angle=smooth((p-.20)/.54)*(1-smooth((p-2.70)/.26))*108*Math.PI/180;
   const actual=fridgeBounds(angle).translate(new THREE.Vector3(0,-center.y,0)).applyMatrix4(matrix());
   assert.ok(!actual.intersectsBox(layout.box),`3D collision at ${width} × ${height}, ${story}`);
   assert.ok(actual.min.x-layout.box.max.x>=.065,'physical clearance includes the partially closing door');
   assert.ok(layout.rect.right+(narrow?13:31)<=layout.fridgeRect.left,'projected silhouettes have a visible gap');
   assert.ok(layout.rect.left>=11.5,'plate stays inside the viewport');
   if(restScale===undefined)restScale=layout.scale;else assert.ok(Math.abs(layout.scale-restScale)<1e-10,'plate size stays constant throughout entry and exit');
  }
 }
});

test('resting plate reserves a separate caption band and clears the copy column',()=>{
 for(const [width,height,topLimit,leftLimit] of [[320,667,460,0],[390,667,450,0],[390,844,480,0],[900,720,104,340],[1024,640,104,400],[1440,900,104,440],[1920,1080,104,540]]){
  const narrow=width<900,camera=new THREE.PerspectiveCamera(17,width/height,.1,60);camera.position.z=18;camera.updateMatrixWorld(true);
  const vh=2*Math.tan(17*Math.PI/360)*18,vw=vh*width/height;
  const s=(narrow?.30:.64)*vh/modelHeight;
  const m=new THREE.Matrix4().compose(new THREE.Vector3(((narrow?.73:.78)-.5)*vw,0,0),new THREE.Quaternion().setFromEuler(new THREE.Euler(.01,.4,.04)),new THREE.Vector3(s,s,s));
  const captionHeight=narrow?44:82,bottomLimit=height-captionHeight-42;
  const layout=solveMealPlacement({fridgeBox:closed.clone().applyMatrix4(m),dishBounds,position:new THREE.Vector3(((narrow?.235:.455)-.5)*vw,-((narrow?.83:.78)-.5)*vh,.72),rotation:new THREE.Euler(.30,-.16,0),scale:(narrow?.36:.23)*vw/.74,camera,width,height,leftLimit,topLimit,bottomLimit});
  assert.ok(layout.safe,`${width} × ${height}: rest layout is feasible`);
  assert.ok(layout.rect.left>=leftLimit-.5,'plate clears copy column');
  assert.ok(layout.rect.top>=topLimit-.5,'plate starts below mobile copy');
  assert.ok(layout.rect.bottom+14+captionHeight<=height-27.5,'caption fits below the plate');
 }
});
