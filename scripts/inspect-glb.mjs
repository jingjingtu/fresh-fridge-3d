import fs from 'node:fs';
import assert from 'node:assert/strict';
const file=new URL('../public/models/fresh-fridge.glb',import.meta.url);
const b=fs.readFileSync(file);
assert.equal(b.toString('utf8',0,4),'glTF');
assert.equal(b.readUInt32LE(4),2); assert.equal(b.readUInt32LE(8),b.length);
const json=JSON.parse(b.toString('utf8',20,20+b.readUInt32LE(12)));
const byName=new Map(json.nodes.map(n=>[n.name,n]));
for(const n of ['FreshFridge_Root','Cabinet_Fixed','Door_Main_Pivot','Door_Freezer_Pivot','Drawer_Crisper_Pivot']) assert(byName.has(n),`Missing node: ${n}`);
const foods=[...byName.keys()].filter(n=>n.startsWith('Food_'));
assert.equal(foods.length,7);
for(const n of ['Door_Main_Pivot','Door_Freezer_Pivot']) {
  const p=byName.get(n);assert(p.children.length>10);assert(p.extras.fixed_pivot);assert.equal(p.extras.max_angle_degrees,108);
  assert.equal(p.translation[0],byName.get('Door_Main_Pivot').translation[0]);
  assert.equal(p.translation[2],byName.get('Door_Main_Pivot').translation[2]);
  assert(!p.scale || p.scale.every(x=>x===1));
}
assert.equal(json.skins?.length??0,0,'No deformation skeletons');
assert(json.meshes.every(m=>m.primitives.every(p=>p.attributes.POSITION!==undefined)));
assert(!json.images?.some(i=>i.uri?.startsWith('http')),'No external image dependency');
const report={format:'glTF 2.0 binary',bytes:b.length,nodes:json.nodes.length,meshes:json.meshes.length,materials:json.materials.length,foods,hinges:['Door_Main_Pivot','Door_Freezer_Pivot'],deformationSkeletons:0,passed:true};
fs.writeFileSync(new URL('../qa/glb-verification.json',import.meta.url),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
