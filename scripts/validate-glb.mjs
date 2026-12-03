import fs from 'node:fs';
import validator from 'gltf-validator';
const data = fs.readFileSync(new URL('../public/models/fresh-fridge.glb',import.meta.url));
const report=await validator.validateBytes(new Uint8Array(data),{uri:'fresh-fridge.glb',maxIssues:0});
fs.writeFileSync(new URL('../qa/khronos-validator.json',import.meta.url),JSON.stringify(report,null,2));
console.log(JSON.stringify({errors:report.issues.numErrors,warnings:report.issues.numWarnings,infos:report.issues.numInfos,messages:report.issues.messages.slice(0,10)},null,2));
if(report.issues.numErrors) process.exitCode=1;
