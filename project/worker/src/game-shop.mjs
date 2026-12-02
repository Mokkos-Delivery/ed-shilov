import {fetchHeaders,readJSON} from './http.mjs';

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const product='troika-ear-training-v1';
const lessons=[
  {title:'Ноты в другой октаве',mode:'notes',notes:[60,62,64,65,67,69,71],wave:'triangle'},
  {title:'Интервалы',mode:'interval',notes:[2,4,5,7,9,12],wave:'sine'},
  {title:'Мажор и минор',mode:'chord',notes:[3,4],wave:'triangle'}
];

function configuration(env){
  const amount=env.TROIKA_GAME_PRICE_RUB;
  const vat=Number(env.TROIKA_YOOKASSA_VAT_CODE);
  let returnOrigin;
  try{
    const url=new URL(env.TROIKA_GAME_ORIGIN);
    if(url.protocol==='https:'&&url.origin===env.TROIKA_GAME_ORIGIN&&
      (url.hostname==='troika.band'||url.hostname.endsWith('.web.app')))returnOrigin=url.origin;
  }catch{}
  if(!env.TROIKA_GAME_DB||!/^\d{3,20}$/.test(env.TROIKA_YOOKASSA_SHOP_ID||'')||
    !env.TROIKA_YOOKASSA_SECRET||! /^(?:[1-9]\d{0,4})\.\d{2}$/.test(amount||'')||
    !Number.isInteger(vat)||vat<1||vat>12||!returnOrigin||
    !['test','live'].includes(env.TROIKA_YOOKASSA_MODE)||(env.TROIKA_YOOKASSA_MODE==='live'&&!env.TROIKA_SHOP_RATE))return null;
  return {amount,vat,returnOrigin,test:env.TROIKA_YOOKASSA_MODE==='test'};
}

async function playerHash(value){
  const bytes=new TextEncoder().encode(value);
  const hash=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('');
}

function validPayment(payment,row,config){
  return /^[A-Za-z0-9-]{10,80}$/.test(payment.id||'')&&payment.test===config.test&&
    payment.metadata?.order_id===row.id&&payment.metadata?.product===product&&
    payment.amount?.value===row.amount&&payment.amount?.currency==='RUB';
}

function confirmationURL(payment){
  if(payment.status!=='pending')return '';
  try{
    const url=new URL(payment.confirmation?.confirmation_url);
    return url.protocol==='https:'&&!url.username&&!url.password&&
      ['yookassa.ru','yoomoney.ru'].some(host=>url.hostname===host||url.hostname.endsWith('.'+host))?url.href:'';
  }catch{return '';}
}

export async function handleGameShop({route,request,env,net,body,reply}){
  const config=configuration(env);
  const origin=request.headers.get('Origin');
  if(route==='/api/game/shop'&&request.method==='GET'){
    return reply(config&&origin===config.returnOrigin?{ok:true,enabled:true,amount:config.amount,test:config.test}:{ok:true,enabled:false});
  }
  if(!config)return reply({error:'Оплата ещё не подключена.'},503);
  const checkout=route==='/api/game/checkout'&&request.method==='POST';
  if(!checkout&&!(route==='/api/game/order'&&request.method==='GET'))return reply({error:'Method not allowed'},405);
  if(checkout&&origin!==config.returnOrigin)return reply({error:'Источник заказа не разрешён.'},403);
  if(checkout&&env.TROIKA_SHOP_RATE){
    const result=await env.TROIKA_SHOP_RATE.limit({key:request.headers.get('CF-Connecting-IP')||'unknown'});
    if(!result.success)return reply({error:'Слишком много запросов. Повторите позже.'},429);
  }
  const key=(request.headers.get('Authorization')||'').replace(/^Bearer /,'');
  const id=checkout?body?.id:new URL(request.url).searchParams.get('id');
  if(!uuid.test(key)||!uuid.test(id||''))return reply({error:'Не удалось прочитать данные заказа.'},400);
  const hash=await playerHash(key);
  const db=env.TROIKA_GAME_DB;
  const get=()=>db.prepare('SELECT id,amount,payment_id,created FROM game_orders WHERE id=? AND player_hash=?').bind(id,hash).first();
  let row=await get();
  const auth='Basic '+btoa(env.TROIKA_YOOKASSA_SHOP_ID+':'+env.TROIKA_YOOKASSA_SECRET);
  const endpoint='https://api.yookassa.ru/v3/payments';
  if(!row&&checkout){
    const email=String(body?.email||'').trim();
    if(email.length>254||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return reply({error:'Введите электронную почту для чека.'},400);
    const created=Date.now();
    // Atomic quota and uniqueness. A retry keeps the same merchant idempotency key.
    await db.prepare(`INSERT OR IGNORE INTO game_orders(id,player_hash,amount,created)
      SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM game_orders WHERE player_hash=? AND created>?)<5`)
      .bind(id,hash,config.amount,created,hash,created-3600000).run();
    row=await get();
    if(!row)return reply({error:'Попробуйте создать заказ позже.'},429);
  }
  if(!row)return reply({error:'Заказ недоступен в этом браузере.'},404);

  let response;
  if(row.payment_id){
    response=await fetchHeaders(net,endpoint+'/'+encodeURIComponent(row.payment_id),{headers:{Authorization:auth}},8000);
  }else if(checkout){
    // ЮKassa guarantees idempotency for 24 hours. Never re-create an uncertain older payment.
    if(Date.now()-row.created>=23*3600000)return reply({error:'Срок создания заказа истёк. Свяжитесь с магазином.'},409);
    const email=String(body.email||'').trim();
    if(email.length>254||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return reply({error:'Введите электронную почту для чека.'},400);
    const amount={value:row.amount,currency:'RUB'};
    response=await fetchHeaders(net,endpoint,{method:'POST',
      headers:{Authorization:auth,'Content-Type':'application/json','Idempotence-Key':id},
      body:JSON.stringify({amount,capture:true,description:'ТРОiКА РОК — тренажёр слуха',
        confirmation:{type:'redirect',return_url:config.returnOrigin+'/game?order='+id},
        metadata:{order_id:id,product},
        receipt:{customer:{email},items:[{description:'Тренажёр слуха — 3 цифровых урока',quantity:'1.00',amount,
          vat_code:config.vat,payment_subject:'service',payment_mode:'full_payment'}]}})},8000);
  }else return reply({ok:true,status:'creating'});
  if(!response.ok){await response.body?.cancel();return reply({error:'ЮKassa пока не подтвердила запрос. Проверьте оплату позже.'},503);}
  const payment=await readJSON(response,65536,8000);
  if(!validPayment(payment,row,config)||(row.payment_id&&payment.id!==row.payment_id))return reply({error:'Платёж не подтверждён.'},502);
  if(!row.payment_id){
    await db.prepare('UPDATE game_orders SET payment_id=? WHERE id=? AND player_hash=? AND payment_id IS NULL').bind(payment.id,id,hash).run();
    if((await get())?.payment_id!==payment.id)return reply({error:'Платёж не подтверждён.'},502);
  }
  const succeeded=payment.status==='succeeded'&&payment.paid===true;
  if(succeeded&&Number(payment.refunded_amount?.value||0)===0)return reply({ok:true,status:'paid',lessons});
  if(succeeded)return reply({ok:true,status:'refunded'});
  return reply({ok:true,status:payment.status==='canceled'?'canceled':'pending',confirmationURL:confirmationURL(payment)});
}
