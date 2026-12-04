import assert from 'node:assert/strict';
import {NodeIO,PropertyType} from '@gltf-transform/core';
import {ALL_EXTENSIONS,EXTMeshoptCompression} from '@gltf-transform/extensions';
import {dedup,reorder} from '@gltf-transform/functions';
import {MeshoptEncoder,MeshoptDecoder} from 'meshoptimizer';

const orientedTriangle=(a,b,c)=>a<=b&&a<=c?`${a},${b},${c}`:b<=c?`${b},${c},${a}`:`${c},${a},${b}`;
function vertices(primitive,semantics){
 const attributes=semantics.map(name=>primitive.getAttribute(name));
 return Array.from({length:attributes[0].getCount()},(_,i)=>attributes.map(a=>a.getElement(i,[]).join(',')).join('|'));
}
function verifyPrimitive(source,target){
 const semantics=source.listSemantics().sort();
 assert.deepEqual(target.listSemantics().sort(),semantics);
 assert.equal(source.getMode(),4,'Studio meshes must remain triangles');
 assert.equal(target.getMode(),4);
 assert.equal(target.getMaterial()?.getName(),source.getMaterial()?.getName());
 const ids=new Map(vertices(source,semantics).map((key,i)=>[key,i]));
 const sourceIds=vertices(source,semantics).map(key=>ids.get(key));
 const targetIds=vertices(target,semantics).map(key=>{assert.ok(ids.has(key),'A vertex attribute changed during compression');return ids.get(key)});
 const a=source.getIndices().getArray(),b=target.getIndices().getArray();
 assert.equal(a.length,b.length,'Triangle count changed');
 const faces=new Map();
 for(let i=0;i<a.length;i+=3){const key=orientedTriangle(sourceIds[a[i]],sourceIds[a[i+1]],sourceIds[a[i+2]]);faces.set(key,(faces.get(key)||0)+1)}
 for(let i=0;i<b.length;i+=3){const key=orientedTriangle(targetIds[b[i]],targetIds[b[i+1]],targetIds[b[i+2]]);assert.ok(faces.get(key)>0,'A triangle or its winding changed');faces.set(key,faces.get(key)-1)}
 assert.ok([...faces.values()].every(count=>count===0));
 return a.length/3;
}

export async function compressPreviewModel(sourcePath){
 await Promise.all([MeshoptEncoder.ready,MeshoptDecoder.ready]);
 const io=new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({'meshopt.encoder':MeshoptEncoder,'meshopt.decoder':MeshoptDecoder});
 const source=await io.read(sourcePath),doc=await io.read(sourcePath);
 await doc.transform(dedup({propertyTypes:[PropertyType.ACCESSOR]}),reorder({encoder:MeshoptEncoder,target:'size'}));
 // No quantization, filters or simplification: preserve every authored vertex value.
 doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({method:EXTMeshoptCompression.EncoderMethod.QUANTIZE});
 const bytes=await io.writeBinary(doc),decoded=await io.readBinary(bytes);
 const nodes=decoded.getRoot().listNodes(),byName=new Map(nodes.map(n=>[n.getName(),n]));
 assert.equal(nodes.length,source.getRoot().listNodes().length);
 const checked=new Set();let triangles=0;
 for(const node of source.getRoot().listNodes()){
  const other=byName.get(node.getName());assert.ok(other,`Missing node: ${node.getName()}`);
  assert.deepEqual(other.getMatrix(),node.getMatrix(),`Changed transform: ${node.getName()}`);
  assert.deepEqual(other.listChildren().map(n=>n.getName()),node.listChildren().map(n=>n.getName()));
  const mesh=node.getMesh();if(!mesh||checked.has(mesh))continue;checked.add(mesh);
  const primitives=mesh.listPrimitives(),roundtrip=other.getMesh().listPrimitives();assert.equal(roundtrip.length,primitives.length);
  for(let i=0;i<primitives.length;i++)triangles+=verifyPrimitive(primitives[i],roundtrip[i]);
 }
 console.log(`Lossless preview: ${bytes.length} bytes; ${triangles} triangles, all vertex attributes, winding and node transforms verified.`);
 return bytes;
}
