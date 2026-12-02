import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../public-troika/',import.meta.url));
const mime={'.html':'text/html; charset=utf-8','.mjs':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.json':'application/json','.webp':'image/webp','.woff2':'font/woff2'};
if(!fs.existsSync(path.join(root,'index.html')))throw new Error('Сначала выполните npm run prepare.');
http.createServer((req,res)=>{
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return;}
  let relative=new URL(req.url,'http://localhost').pathname.slice(1)||'index';
  if(relative==='about/gallery'){res.writeHead(301,{Location:'/gallery'}).end();return;}
  if(!/^[a-z0-9_./-]+$/i.test(relative)||relative.split('/').some(part=>part.startsWith('.'))){
    res.writeHead(404).end();return;
  }
  if(!path.extname(relative))relative+='.html';
  const file=path.join(root,relative);
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
  const type=mime[path.extname(file)]||'text/plain; charset=utf-8';
  res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
  if(req.method==='HEAD')res.end();else fs.createReadStream(file).pipe(res);
}).listen(3000,'127.0.0.1',()=>console.log('ТРОiКА РОК: http://localhost:3000/'));
