import test from 'node:test';import assert from 'node:assert/strict';
import {foodPosition,drawerOffset,sceneProgress,packedPause} from '../landing/shared/fridge-choreography.js';
const rests=[[-.25,1.411,-.065],[.28,1.41,-.08],[-.28,1.058,-.035],[.27,1.057,-.04],[-.28,.616,-.065],[.28,.616,-.07],[-.24,.415,-.04]];
test('incoming food aligns outside the cabinet before crossing the door opening',()=>{
 for(const narrow of [false,true])for(const fromEdge of [false,true])for(let p=0;p<=4;p+=.0025)rests.forEach((rest,index)=>{
   const {position:v}=foodPosition(index,rest,p,narrow,fromEdge);assert.ok(v.every(Number.isFinite));
   if(v[2]<1.05){assert.ok(p>.74,'door must already be fully open');assert.ok(Math.abs(v[0]-rest[0])<1e-8,'no horizontal travel through side wall');assert.ok(Math.abs(v[1]-rest[1])<1e-8,'no vertical travel through shelf')}
 });
});
test('carrots remain in the extended crisper until the drawer closes, on either scroll direction',()=>{
 for(const p of [1.46,1.50,1.55,1.60,1.66,4]){
   const rest=rests[6],v=foodPosition(6,rest,p).position;assert.ok(Math.abs(v[2]-rest[2]-drawerOffset(p))<1e-8);
 }
 for(let p=0;p<1.7;p+=.0025){const a=foodPosition(2,rests[2],p),b=foodPosition(2,rests[2],p+.0025);assert.ok(Math.hypot(...a.position.map((v,i)=>v-b.position[i]))<.08,'no jump along entry path')}
 rests.forEach((rest,i)=>assert.deepEqual(foodPosition(i,rest,1.7).position,rest));
});

test('the clean hero keeps incoming food off-stage and returns to the same final positions',()=>{
 for(const narrow of [false,true])rests.forEach((rest,index)=>{
   const first=foodPosition(index,rest,0,narrow,true);assert.equal(first.progress,0);assert.ok(first.position[0]>=3.4);
   assert.deepEqual(foodPosition(index,rest,1.7,narrow,true).position,rest);
 });
});

test('completed fridge holds still for over half a chapter before anything flies out',()=>{
 for(let storyP=2.18;storyP<=2.70;storyP+=.005){
   const p=sceneProgress(storyP);assert.equal(p,1.70);assert.ok(p<1.73,'focus flight must not start during the hold');
   assert.ok(Math.abs(packedPause(storyP)-1)<1e-10);assert.equal(drawerOffset(p),0);
   rests.forEach((rest,index)=>assert.deepEqual(foodPosition(index,rest,p,false,true).position,rest));
 }
 assert.equal(sceneProgress(5),4);
});

test('the additional pause remains continuous and reversible across every boundary',()=>{
 let previous=0;
 for(let storyP=0;storyP<=5;storyP+=.001){const p=sceneProgress(storyP);assert.ok(p>=previous-1e-12);assert.ok(p-previous<.002);previous=p}
 for(const boundary of [1,2,2.18,2.70,3])assert.ok(Math.abs(sceneProgress(boundary-.000001)-sceneProgress(boundary+.000001))<.000004);
});
