import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {build} from 'vite';
import {compressPreviewModel} from './compress-preview-model.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const siteBase='/'+(process.env.SITE_BASE_PATH||'fresh-fridge-3d').split('/').filter(Boolean).join('/')+'/';
const base=siteBase+'model/';
const outDir=path.join(root,'landing/site/model');

// Publish the original studio alongside the homepage, with its own asset scope.
await build({root,base,publicDir:false,define:{__VIEWER_MODEL_FILE__:JSON.stringify('fresh-fridge.preview.glb')},build:{outDir,emptyOutDir:true}});
await fs.mkdir(path.join(outDir,'models'),{recursive:true});
await fs.copyFile(path.join(root,'public/models/supported/fresh-fridge.glb'),path.join(outDir,'models/fresh-fridge.glb'));
await fs.writeFile(path.join(outDir,'models/fresh-fridge.preview.glb'),await compressPreviewModel(path.join(root,'public/models/supported/fresh-fridge.glb')));
await fs.copyFile(path.join(root,'public/favicon.svg'),path.join(outDir,'favicon.svg'));
console.log(`Original model preview: ${base}`);
