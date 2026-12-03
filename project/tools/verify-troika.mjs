import fs from 'node:fs';
import {RELEASE} from '../web/release.mjs';

const localFile=name=>new URL('../'+name,import.meta.url);
const request=async (url,options={})=>{
  const response=await fetch(url,{signal:AbortSignal.timeout(15000),...options});
  if(!response.ok)throw new Error('HTTP '+response.status+' at '+url);
  return response;
};

try{
  const settings=JSON.parse(fs.readFileSync(localFile('settings.json'),'utf8'));
  const domain=process.argv.includes('--domain');
  if(!domain&&!/^[a-z][a-z0-9-]{4,62}$/.test(settings.troikaHostingSite||''))throw new Error('В settings.json отсутствует troikaHostingSite.');
  const origin=domain?'https://troika.band':'https://'+settings.troikaHostingSite+'.web.app';
  const manifest=await (await request(origin+'/build-manifest.json',{cache:'no-store'})).json();
  if(manifest.site!=='troika'||manifest.release!==RELEASE||manifest.draft||! /^[a-f0-9]{16}$/.test(manifest.assetVersion||'')){
    throw new Error('На Hosting пока другая сборка.');
  }
  const localManifest=localFile('public-troika/build-manifest.json');
  const local=fs.existsSync(localManifest)?JSON.parse(fs.readFileSync(localManifest,'utf8')):null;
  if(local&&!local.draft&&manifest.assetVersion!==local.assetVersion){
    throw new Error('На Hosting опубликована другая версия оформления. Опубликуйте текущую локальную сборку.');
  }
  const worker=new URL(settings.workerOrigin).origin;
  const health=await (await request(worker+'/health')).json();
  if(health.release!==RELEASE)throw new Error('На Worker пока другая версия.');
  const catalogueResponse=await request(worker+'/troika/api/catalogue?kind=tracks',{headers:{Origin:origin}});
  if(catalogueResponse.headers.get('Access-Control-Allow-Origin')!==origin)throw new Error('Worker не разрешил адрес Hosting.');
  const catalogue=await catalogueResponse.json();
  if(!catalogue.ok||!Array.isArray(catalogue.items))throw new Error('Каталог не прочитался.');
  for(const path of ['/','/music','/video','/about','/contacts','/gallery','/game','/news','/privacy']){
    const page=await (await request(origin+path,{cache:'no-store'})).text();
    if(!page.includes('ТРОiКА РОК')||!page.includes('/assets/troika/site.css?v='+manifest.assetVersion)){
      throw new Error('Маршрут не отдаёт текущую страницу ТРОiКА: '+path);
    }
  }
  const item=catalogue.items.find(record=>/^\/troika\/media\//.test(record.audio_mp3||record.audio_wav||''));
  let media=null;
  if(item){
    const url=worker+(item.audio_mp3||item.audio_wav)+'?stream=1';
    const res=await request(url,{headers:{Origin:origin,Range:'bytes=0-1'}});
    if(res.status!==206||!/^bytes 0-1\//.test(res.headers.get('Content-Range')||'')){
      await res.body?.cancel();throw new Error('Поток аудио не поддерживает проверочный диапазон.');
    }
    media={status:res.status,bytes:(await res.arrayBuffer()).byteLength};
    if(media.bytes!==2)throw new Error('Сервис вернул неверный размер диапазона.');
  }
  console.log(JSON.stringify({origin,release:RELEASE,assetVersion:manifest.assetVersion,
    matchesLocalBuild:local&&!local.draft?true:null,routes:true,seeded:catalogue.seeded,tracks:catalogue.items.length,media},null,2));
}catch(error){console.error(error.message);process.exitCode=1;}
