import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as THREE from 'three';
import {foodOrder,foodPosition,drawerOffset} from '../landing/shared/fridge-choreography.js';
const geometry=JSON.parse(fs.readFileSync(process.env.FOOD_GEOMETRY_FILE||new URL('../public/models/supported/food-geometry.json',import.meta.url)));
const epsilon=2e-6;
const box=(min,max)=>({min,max});
const overlap=(a,b)=>a.min.every((v,i)=>v<b.max[i]-epsilon&&a.max[i]>b.min[i]+epsilon);
const foodBox=(info,p)=>box(info.min.map((v,i)=>v+p[i]),info.max.map((v,i)=>v+p[i]));
const obstacles=[];
for(const y of [.60,1.04,1.395]){
 obstacles.push(box([-.5275,y-.007,-.345],[.5275,y+.007,.195]));
 obstacles.push(box([-.5325,y-.011,.1895],[.5325,y+.011,.2065]));
}
obstacles.push(box([-.555,1.6275,-.355],[.555,1.6825,.405]));
obstacles.push(box([-.55,.32,-.407],[.55,2.16,-.347]));
// Open door bounds are measured from exported meshes, including the rack bottle.
const b=fs.readFileSync(process.env.FOOD_MODEL_FILE||new URL('../public/models/supported/fresh-fridge.glb',import.meta.url));
const gltf=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
const nodes=gltf.nodes;
function visit(index,parent,isDoor){
 const n=nodes[index];let m=new THREE.Matrix4();
 if(n.matrix)m.fromArray(n.matrix);else m.compose(new THREE.Vector3(...(n.translation||[0,0,0])),new THREE.Quaternion(...(n.rotation||[0,0,0,1])),new THREE.Vector3(...(n.scale||[1,1,1])));
 if(/Door_(Main|Freezer)_Pivot/.test(n.name))m.multiply(new THREE.Matrix4().makeRotationY(108*Math.PI/180));
 const world=parent.clone().multiply(m),door=isDoor||/Door_(Main|Freezer)_Pivot/.test(n.name);
 if(door&&n.mesh!==undefined){for(const primitive of gltf.meshes[n.mesh].primitives){const a=gltf.accessors[primitive.attributes.POSITION];const bounds=new THREE.Box3(new THREE.Vector3(...a.min),new THREE.Vector3(...a.max)).applyMatrix4(world);obstacles.push(box(bounds.min.toArray(),bounds.max.toArray()))}}
 for(const child of n.children||[])visit(child,world,door);
}
for(const i of gltf.scenes[0].nodes)visit(i,new THREE.Matrix4(),false);

test('authored food groups rest on their support planes and fit inside the cavity',()=>{
 assert.equal(geometry.fixedGeometryUnchanged,true);
 assert.ok(geometry.fixedGeometryCount>=143);
 for(const [name,info] of Object.entries(geometry.foods)){
  assert.ok(Math.abs(info.min[1])<epsilon,`${name}: bottom must touch support`);
  const a=foodBox(info,info.rest);
  assert.ok(a.min[0]>=-.5275&&a.max[0]<=.5275,`${name}: clear of side walls`);
  assert.ok(a.min[2]>=-.34&&a.max[2]<=.18,`${name}: supported within shelf/bin depth`);
  assert.ok(!obstacles.some(o=>overlap(a,o)),`${name}: no shelf/back/door penetration at rest`);
 }
});
test('the entire entry path clears the real open doors, glass and moving bin lip',()=>{
 for(const narrow of [false,true])for(let p=.78;p<1.71;p+=.001){
  const offset=drawerOffset(p),binFront=box([-.515,.317,.168+offset],[.515,.545,.188+offset]);
  for(const [index,name] of foodOrder.entries()){
   const info=geometry.foods[name],{position,progress}=foodPosition(index,info.rest,p,narrow,true);
   if(progress===0)continue;
   const a=foodBox(info,position);
   assert.ok(!obstacles.some(o=>overlap(a,o)),`${name}: collision at ${p.toFixed(3)}`);
   if(index===6){
    assert.ok(!overlap(a,binFront),`carrots cross bin lip at ${p}`);
    assert.ok(a.min[1]>=.335-epsilon,'carrots cannot fall through the drawer floor');
    if(progress===1){assert.ok(a.min[2]>=-.34+offset-epsilon&&a.max[2]<=.18+offset+epsilon,'carrots remain in the moving bin')}
   }
  }
 }
});

test('all three carrot bodies individually touch the drawer floor',()=>{
 for(const item of geometry.carrotContacts||[])assert.ok(Math.abs(item.bottom-.335)<epsilon,item.name);
 if(!process.env.FOOD_GEOMETRY_FILE)assert.equal(geometry.carrotContacts.length,3);
});
