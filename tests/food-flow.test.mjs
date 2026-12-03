import test from 'node:test';import assert from 'node:assert/strict';
import {todayISO,validDate,daysUntil,expiryState,expiryLabel,parseReceipt,sampleReceiptText} from '../landing/shared/food-core.js';
import {readState,resetState,addBatch,finishRecord,undoLast,consumeMeal,updateState} from '../landing/shared/stock-store.js';
test('Shanghai calendar, verified dates and expired/unknown states',()=>{
 assert.equal(todayISO(new Date('2026-12-03T17:00:00Z')),'2026-12-04');assert.equal(validDate('2026-02-30'),false);
 const r={expiry:'2026-12-05',dateVerified:true};assert.equal(daysUntil(r,'2026-12-04'),1);assert.equal(expiryLabel(r,'2026-12-04'),'还有 1 天到期');assert.equal(expiryLabel(r,'2026-12-05'),'今天到期');assert.equal(expiryState(r,3,'2026-12-06'),'expired');assert.equal(daysUntil({...r,dateVerified:false},'2026-12-04'),null);assert.equal(expiryLabel({...r,expiry:''}),'到期日待核对');
});
test('receipt excludes non-food, reads quantities, never guesses expiry',()=>{
 const parsed=parseReceipt(sampleReceiptText('2026-12-04'));assert.deepEqual(parsed.items.map(r=>[r.kind,r.qty,r.unit]),[['tomato',3,'个'],['milk',1,'瓶'],['spinach',1,'把'],['egg',6,'个']]);assert.equal(parsed.receiptDate,'2026-12-04');assert.equal(parsed.skipped.length,1);assert.ok(parsed.items.every(r=>!r.expiry&&!r.dateVerified));
 const money=parseReceipt('番茄 7.50');assert.equal(money.items[0].qty,1);assert.equal(money.items[0].quantityEstimated,true);
 const unknown=parseReceipt('杏鲍菇 2 袋 2.00 4.00');assert.equal(unknown.items[0].selected,false);
});
test('native OCR column observations become the same four foods',()=>{
 const r=parseReceipt('购物日期 2026-12-04\n商品名称\n数量\n单价\n金额\n番茄\n3个\n2.50\n7.50\n鲜牛奶\n1瓶\n12.00\n12.00\n菠菜\n1把\n4.50\n4.50\n鸡蛋\n6个\n1.00\n6.00\n购物袋\n1个\n0.50\n0.50\n合计\n30.50\n感谢惠顾');assert.equal(r.items.length,4);assert.deepEqual(r.items.map(x=>x.qty),[3,1,1,6]);
});
test('batch inventory retains separate purchases and exact undo; stale undo rejected',()=>{
 resetState();const initial=readState();const rows=parseReceipt(sampleReceiptText()).items;const a=addBatch(rows,{receiptId:'fixture',receiptDate:'2026-12-04'});assert.equal(a.records.length,12);assert.equal(a.records[8].purchasedAt,'2026-12-04');assert.ok(a.records.slice(8).every(r=>expiryState(r)==='unknown'));assert.equal(a.records[0].qty,initial.records[0].qty);
 const b=finishRecord(a.records[0].id);assert.equal(b.records.length,11);assert.throws(()=>undoLast(a.lastUndo.key),/已有新记录/);assert.equal(readState().records.length,11);undoLast(b.lastUndo.key);assert.equal(readState().records.length,12);assert.ok(readState().records.some(r=>r.id===initial.records[0].id));
});
test('meal consumes only verified usable batches, never produces negative stock',()=>{
 resetState();const next=consumeMeal();assert.equal(next.records.some(r=>r.kind==='spinach'),false);assert.equal(next.records.find(r=>r.kind==='egg').qty,4);assert.throws(consumeMeal,/可用食材不足/);assert.ok(readState().records.every(r=>r.qty>0));undoLast(next.lastUndo.key);assert.equal(readState().records.find(r=>r.kind==='egg').qty,6);
 updateState(s=>{s.records.find(r=>r.kind==='spinach').dateVerified=false});assert.throws(consumeMeal,/可用食材不足/);resetState();
});
