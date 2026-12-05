// Reposition the existing published food meshes; author no substitute geometry.
// Input is explicit so an unapproved modelling draft cannot be published by accident.
import fs from 'node:fs/promises';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup,prune,meshopt} from '@gltf-transform/functions';
import {MeshoptEncoder} from 'meshoptimizer';
import * as T from 'three';
const input=process.argv[2];if(!input)throw Error('Pass the published baseline GLB');
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder});
const doc=await io.read(input),nodes=doc.getRoot().listNodes();
const foods=nodes.filter(n=>/^Food_/.test(n.getName()));
const mat=n=>new T.Matrix4().fromArray(n.getWorldMatrix());
function bounds(n){const b=new T.Box3();n.traverse(c=>{for(const p of c.getMesh()?.listPrimitives()||[]){const a=p.getAttribute('POSITION');b.union(new T.Box3(new T.Vector3(...a.getMin([])),new T.Vector3(...a.getMax([]))).applyMatrix4(mat(c)))}});return b}
const fixed=nodes.filter(n=>n.getMesh()&&!foods.some(f=>{let found=false;f.traverse(c=>{if(c===n)found=true});return found}));
const fingerprint=()=>fixed.map(n=>JSON.stringify([n.getName(),n.getWorldMatrix(),n.getMesh().listPrimitives().map(p=>[...p.getAttribute('POSITION').getArray()])])).join('\n');
const before=fingerprint();
const carrots=nodes.find(n=>n.getName()==='Food_Carrots'),children=carrots.listChildren();
const suffix=n=>Number(n.getName().split('.')[1]||0);
const oldMatrices=new Map(children.map(n=>[n,mat(n)]));
const carrotGroups=[];
for(let i=0;i<3;i++){
 const pieces=children.filter(n=>/Tapered_Root/.test(n.getName())?suffix(n)===i:Math.floor(suffix(n)/4)===i);
 const body=pieces.find(n=>/Tapered_Root/.test(n.getName()));
 const pivot=bounds(body).getCenter(new T.Vector3());
 const transform=new T.Matrix4().makeTranslation(...pivot.toArray()).multiply(new T.Matrix4().makeRotationZ(-Math.PI/10)).multiply(new T.Matrix4().makeTranslation(...pivot.clone().negate().toArray()));
 const group=doc.createNode('Carrot_Supported_'+i);carrots.addChild(group);
 for(const n of pieces){carrots.removeChild(n);group.addChild(n);n.setMatrix(transform.clone().multiply(oldMatrices.get(n)).toArray())}
 carrotGroups.push({group,body});
}
carrots.setMatrix(new T.Matrix4().toArray());
for(const {group,body} of carrotGroups){const i=carrotGroups.findIndex(x=>x.group===group),b=bounds(body),c=b.getCenter(new T.Vector3());group.setTranslation([-.08-c.x,.335-b.min.y,-.23+i*.125-c.z])}
for(const {group,body} of carrotGroups)for(const n of group.listChildren()){if(n===body)continue;const b=bounds(n);if(b.min.y<.336){const t=n.getTranslation();n.setTranslation([t[0],t[1]+.336-b.min.y,t[2]])}}
const support={Food_Lemons:1.402,Food_Milk:1.402,Food_Tomatoes:1.047,Food_Spinach:1.047,Food_Eggs:.607,Food_Yogurt:.607,Food_Carrots:.335};
const report={fixedGeometryCount:fixed.length,fixedGeometryUnchanged:false,units:'metres',foods:{},carrotContacts:[]};
for(const root of foods){
 const name=root.getName(),b=bounds(root),old=root.getTranslation(),rest=[name==='Food_Carrots'?-.08:old[0],support[name],name==='Food_Carrots'?-.10:old[2]];
 const worlds=new Map(root.listChildren().map(n=>[n,mat(n)]));
 const dy=support[name]-b.min.y;
 const inverse=new T.Matrix4().makeTranslation(-rest[0],-rest[1],-rest[2]);
 root.setMatrix(new T.Matrix4().makeTranslation(...rest).toArray());
 for(const [child,world]of worlds)child.setMatrix(inverse.clone().multiply(new T.Matrix4().makeTranslation(0,dy,0)).multiply(world).toArray());
 const after=bounds(root);report.foods[name]={rest,min:after.min.toArray().map((v,i)=>v-rest[i]),max:after.max.toArray().map((v,i)=>v-rest[i]),supportHeight:support[name]};
}
for(const {body}of carrotGroups)report.carrotContacts.push({name:body.getName(),bottom:bounds(body).min.y});
report.fixedGeometryUnchanged=before===fingerprint();if(!report.fixedGeometryUnchanged)throw Error('Cabinet changed');
await fs.mkdir('public/models/supported',{recursive:true});
await io.write('public/models/supported/fresh-fridge.glb',doc);
await fs.writeFile('public/models/supported/food-geometry.json',JSON.stringify(report,null,2));
await MeshoptEncoder.ready;await doc.transform(dedup(),prune(),meshopt({encoder:MeshoptEncoder,level:'medium'}));
await io.write('public/landing-assets/fresh-fridge-supported.meshopt.glb',doc);
console.log(JSON.stringify(report,null,2));
