import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {NodeIO} from '@gltf-transform/core';
import {ALL_EXTENSIONS} from '@gltf-transform/extensions';
import {dedup, prune, weld, join, meshopt, simplifyPrimitive} from '@gltf-transform/functions';
import {MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier} from 'meshoptimizer';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const out=path.join(root,'public/landing-assets');
await fs.mkdir(out,{recursive:true});
await fs.mkdir(path.join(root,'landing/qa'),{recursive:true});
await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready,MeshoptSimplifier.ready]);
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
const source=path.join(root,'public/models/fresh-fridge.glb');
const doc=await io.read(source);
const pivots=['Door_Main_Pivot','Door_Freezer_Pivot'];
const originalPivots=Object.fromEntries(pivots.map(name=>[name,doc.getRoot().listNodes().find(n=>n.getName()===name).getTranslation()]));
let beforeTriangles=0;
for(const m of doc.getRoot().listMeshes())for(const p of m.listPrimitives()){
  beforeTriangles+=(p.getIndices()?.getCount()??p.getAttribute('POSITION').getCount())/3;
  for(const s of p.listSemantics())if((s.startsWith('TEXCOORD_')||s==='TANGENT')&&!p.getMaterial()?.getNormalTexture())p.setAttribute(s,null);
}
await doc.transform(dedup(),weld());
// Simplification bounded at .15% of each primitive's radius (subpixel at the intended view size).
const processed=new Set();
for(const node of doc.getRoot().listNodes()){
  const m=node.getMesh();if(!m||processed.has(m))continue;processed.add(m);
  // Keep the cabinet surfaces, glass and physical hinge parts at full authored resolution.
  if(/Cabinet|Cavity|Crowned|Hinge|Moulded|Divider|Glass_Shelf|FoodDetail.*(Label|Letter|Type|Sub)/i.test(node.getName()))continue;
  for(const p of m.listPrimitives()){
    const fineCurve=/Vein|Midrib|Ridge|Greens|Petiole|Growth/.test(node.getName());
    if(p.getIndices()?.getCount()>600)simplifyPrimitive(p,{simplifier:MeshoptSimplifier,ratio:fineCurve?.18:/FoodDetail/.test(node.getName())?.45:.25,error:/Compression_Seal/.test(node.getName())?.0005:/FoodDetail/.test(node.getName())?.0008:.0015,lockBorder:false});
  }
}
// Only sibling meshes are joined. Hinge and food parent nodes remain intact.
await doc.transform(join({keepNamed:false}),prune({keepExtras:true,keepAttributes:false}),
  meshopt({encoder:MeshoptEncoder,level:'high',quantizePosition:14,quantizeNormal:10,quantizeColor:8}));
let triangles=0;
for(const m of doc.getRoot().listMeshes())for(const p of m.listPrimitives())triangles+=(p.getIndices()?.getCount()??p.getAttribute('POSITION').getCount())/3;
for(const name of pivots){
  const node=doc.getRoot().listNodes().find(n=>n.getName()===name);
  if(!node||node.getTranslation().some((v,i)=>Math.abs(v-originalPivots[name][i])>1e-7))throw new Error(`Hinge transform changed: ${name}`);
}
const bytes=await io.writeBinary(doc);
await fs.writeFile(path.join(out,'fresh-fridge.meshopt.glb'),bytes);
const originalBytes=(await fs.stat(source)).size;
const report={originalBytes,compressedBytes:bytes.length,savedPercent:Math.round((1-bytes.length/originalBytes)*1000)/10,beforeTriangles,triangles,nodes:doc.getRoot().listNodes().length,meshes:doc.getRoot().listMeshes().length,pivots:originalPivots,compression:'EXT_meshopt_compression',quantization:{position:14,normal:10,color:8},simplificationError:.0015};
await fs.writeFile(path.join(root,'landing/qa/compression.json'),JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
// The cooked dish uses the same renderer and is loaded only near its chapter.
const meal=await io.read(path.join(out,'cooked-dish.glb'));
await meal.transform(weld());
for(const m of meal.getRoot().listMeshes())for(const p of m.listPrimitives())if(p.getIndices()?.getCount()>600)simplifyPrimitive(p,{simplifier:MeshoptSimplifier,ratio:.3,error:.001,lockBorder:true});
await meal.transform(dedup(),weld(),join({keepNamed:false}),prune({keepExtras:true}),meshopt({encoder:MeshoptEncoder,level:'high'}));
await fs.writeFile(path.join(out,'cooked-dish.meshopt.glb'),await io.writeBinary(meal));
