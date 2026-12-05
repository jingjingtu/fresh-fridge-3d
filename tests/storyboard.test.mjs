import test from 'node:test';import assert from 'node:assert/strict';
import {storyFrame,restingProgress} from '../landing/shared/storyboard.js';
import {sceneProgress,drawerOffset,foodPosition} from '../landing/shared/fridge-choreography.js';
test('every focus chapter holds a full, motionless reading frame for over one screen of scroll',()=>{
 for(let i=1;i<=4;i++)for(let q=i===1?.35:.06;q<=.68;q+=.005){const f=storyFrame(i,q);assert.equal(f.opacity,1);assert.equal(f.progress,restingProgress[i]);assert.equal(f.travel,0)}
 assert.ok((.68-.06)*1.9>1);
});
test('copy is fully gone before the camera changes sides; boundaries are reversible',()=>{
 for(let i=1;i<=4;i++)for(let q=.78;q<=1;q+=.001)assert.equal(storyFrame(i,q).opacity,0);
 for(let i=0;i<5;i++)assert.equal(storyFrame(i,1).progress,storyFrame(i+1,0).progress);
 for(let i=0;i<5;i++){let prev=storyFrame(i,0).progress;for(let q=0;q<=1;q+=.001){const p=storyFrame(i,q).progress;assert.ok(p>=prev);assert.ok(p-prev<.015);prev=p}}
});
test('packed-fridge hold completes loading and closes the drawer before the reminder chapter',()=>{
 const p=sceneProgress(storyFrame(2,.4).progress);assert.equal(p,1.7);assert.equal(drawerOffset(p),0);
 for(let i=0;i<7;i++){const rest=[0,1,0];assert.deepEqual(foodPosition(i,rest,p).position,rest)}
});
