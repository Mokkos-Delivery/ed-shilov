import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
import {RELEASE} from '../web/release.mjs';

const settings=JSON.parse(fs.readFileSync(fileURLToPath(new URL('../settings.json',import.meta.url)),'utf8'));
const request=async (url,options={})=>{
  const response=await fetch(url,{signal:AbortSignal.timeout(15000),...options});
  if(!response.ok)throw new Error('HTTP '+response.status+' at '+url);
  return response;
};

try{
  const domain=process.argv.includes('--domain');
  if(!domain&&!/^[a-z][a-z0-9-]{4,62}$/.test(settings.troikaHostingSite||''))throw new Error('В settings.json отсутствует troikaHostingSite.');
  const origin=domain?'https://troika.band':'https://'+settings.troikaHostingSite+'.web.app';
  const manifest=await (await request(origin+'/build-manifest.json',{cache:'no-store'})).json();
  if(manifest.site!=='troika'||manifest.release!==RELEASE||manifest.draft)throw new Error('На Hosting пока другая сборка.');
  const worker=new URL(settings.workerOrigin).origin;
  const health=await (await request(worker+'/health')).json();
  if(health.release!==RELEASE)throw new Error('На Worker пока другая версия.');
  const catalogueResponse=await request(worker+'/troika/api/catalogue?kind=tracks',{headers:{Origin:origin}});
  if(catalogueResponse.headers.get('Access-Control-Allow-Origin')!==origin)throw new Error('Worker не разрешил адрес Hosting.');
  const catalogue=await catalogueResponse.json();
  if(!catalogue.ok||!Array.isArray(catalogue.items))throw new Error('Каталог не прочитался.');
  for(const path of ['/','/music','/video','/about','/contacts','/gallery','/game']){
    const page=await (await request(origin+path)).text();
    if(!page.includes('ТРОiКА РОК'))throw new Error('Маршрут не отдаёт страницу ТРОiКА: '+path);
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
  console.log(JSON.stringify({origin,release:RELEASE,routes:true,tracks:catalogue.items.length,media},null,2));
}catch(error){console.error(error.message);process.exitCode=1;}
