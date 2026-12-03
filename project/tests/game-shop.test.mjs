import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
import {createWorker} from '../worker/src/index.mjs';

test('Troika training is released only to its buyer after confirmed YooKassa payment',async t=>{
  const sqlite=new DatabaseSync(':memory:');
  t.after(()=>sqlite.close());
  sqlite.exec(fs.readFileSync('worker/game-migrations/0001_orders.sql','utf8'));
  const gameDB={prepare(sql){return {bind(...values){return {
    first:async()=>sqlite.prepare(sql).get(...values),
    run:async()=>sqlite.prepare(sql).run(...values)
  };}};}};
  const base='https://troika.band';
  const settings={
    ALLOWED_ORIGINS:base,TROIKA_GAME_ORIGIN:base,TROIKA_GAME_DB:gameDB,
    TROIKA_YOOKASSA_SHOP_ID:'123456',TROIKA_YOOKASSA_SECRET:'fixture',
    TROIKA_YOOKASSA_MODE:'test',TROIKA_GAME_PRICE_RUB:'300.00',TROIKA_YOOKASSA_VAT_CODE:'1'
  };
  const id=crypto.randomUUID(),key=crypto.randomUUID();
  let created=0,status='pending',amount='300.00',refunded='0.00';
  const paymentId='12345678-payment-id-zero';
  const worker=createWorker(async (url,options)=>{
    assert.match(url,/^https:\/\/api\.yookassa\.ru\/v3\/payments/);
    if(options.method==='POST'){
      created++;
      const body=JSON.parse(options.body);
      assert.equal(body.amount.value,'300.00');
      assert.equal(body.receipt.customer.email,'buyer@example.test');
      assert.equal(body.confirmation.return_url,base+'/game?order='+id);
      assert.equal(options.headers['Idempotence-Key'],id);
    }else assert.ok(url.endsWith('/'+paymentId));
    return Response.json({id:paymentId,status,paid:status==='succeeded',test:true,
      amount:{value:amount,currency:'RUB'},refunded_amount:{value:refunded},
      metadata:{order_id:id,product:'troika-ear-training-v1'},
      confirmation:{confirmation_url:'https://yookassa.ru/checkout/fixture'}});
  });
  const request=(path,auth=key,body)=>worker.fetch(new Request('https://worker.example/troika/api/game/'+path,{
    method:body?'POST':'GET',headers:{Origin:base,Authorization:'Bearer '+auth,'Content-Type':'application/json'},
    body:body?JSON.stringify(body):undefined
  }),settings);
  const payload={id,email:'buyer@example.test',amount:'0.01'};
  const pending=await (await request('checkout',key,payload)).json();
  assert.equal(pending.status,'pending');
  assert.equal(pending.lessons,undefined);
  assert.match(pending.confirmationURL,/yookassa\.ru/);
  await request('checkout',key,payload);
  assert.equal(created,1);
  assert.equal((await request('order?id='+id,crypto.randomUUID())).status,404);
  status='succeeded';amount='0.01';
  assert.equal((await request('order?id='+id)).status,502);
  amount='300.00';
  const paid=await (await request('order?id='+id)).json();
  assert.equal(paid.status,'paid');
  assert.equal(paid.lessons.length,3);
  assert.equal(paid.lessons[0].notes[0],72);
  refunded='300.00';
  const refund=await (await request('order?id='+id)).json();
  assert.equal(refund.status,'refunded');
  assert.equal(refund.lessons,undefined);
});

test('The same catalogue ID is read from independent Eduard and Troika collections',async()=>{
  const hits=[];
  const worker=createWorker(async(url)=>{
    hits.push(url);
    const troika=url.includes('/sites/troika');
    if(url.endsWith('/settings/public'))return Response.json({fields:{catalogueSeeded:{booleanValue:true}}});
    return Response.json([{document:{name:'test/tracks/shared-id',fields:{published:{booleanValue:true},title:{stringValue:troika?'ТРОiКА':'Эдуард'}}}}]);
  });
  const env={PROJECT_ID:'catalogue-test'};
  const read=async prefix=>(await (await worker.fetch(new Request('https://worker.example'+prefix+'/api/catalogue?kind=tracks'),env)).json()).items[0].title;
  assert.equal(await read(''),'Эдуард');
  assert.equal(await read('/troika'),'ТРОiКА');
  assert.ok(hits.some(url=>url.endsWith('/sites/troika:runQuery')));
});
