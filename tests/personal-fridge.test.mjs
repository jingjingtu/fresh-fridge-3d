import test from 'node:test';import assert from 'node:assert/strict';
import {createModelIndex,resolveFridge} from '../landing/shared/fridge-library.js';
import {inventoryShelves,expiryBadge} from '../landing/shared/fridge-inventory.js';
import {resetState,addBatch,startPersonalInventory,readState,finishRecord,undoLast} from '../landing/shared/stock-store.js';
test('brand/model indexing scales to 3000 metadata entries without false exact matches',()=>{
 const rows=Array.from({length:3000},(_,i)=>({id:String(i),brand:'测试品牌'+i%15,model:'BCD-'+i,aliases:['型'+i]})),index=createModelIndex(rows);
 assert.equal(index.size,3000);assert.equal(index.match('测试品牌14','ＢＣＤ－２９９９').id,'2999');assert.equal(index.match('测试品牌14','型2999').id,'2999');assert.equal(index.match('其他品牌','BCD-2999'),null);
 assert.ok(index.search('测试品牌1','BCD',8).length<=8);assert.equal(resolveFridge({brand:'海尔',model:'未收录型号',layout:'side-by-side'}).status,'layout');
});
test('own inventory removes only demo batches and renders each real batch with its own positive days',()=>{
 resetState();const item={kind:'milk',name:'我的鲜牛奶',qty:1,unit:'瓶',zone:'cold',dateVerified:true};
 addBatch([{...item,expiry:'2026-12-06'},{...item,expiry:'2026-12-10'}]);
 startPersonalInventory();const rows=readState().records;assert.equal(rows.length,2);assert.ok(rows.every(r=>r.source!=='demo'));
 const shelf=inventoryShelves(rows,'2026-12-05')[0];assert.deepEqual(shelf.records.map(r=>expiryBadge(r,'2026-12-05').number),[1,5]);
 const done=finishRecord(rows[0].id);assert.equal(inventoryShelves(readState().records,'2026-12-05')[0].records.length,1);startPersonalInventory();undoLast(done.lastUndo.key);assert.equal(readState().records.length,2);
 assert.equal(expiryBadge({...item,expiry:'2026-12-04'},'2026-12-05').label,'已过期 1 天');assert.equal(expiryBadge({...item,expiry:'2026-12-05'},'2026-12-05').label,'今天到期');assert.equal(expiryBadge({...item,expiry:'',dateVerified:false},'2026-12-05').number,null);resetState();
});
