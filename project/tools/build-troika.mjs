import fs from 'node:fs';
import path from 'node:path';
import {RELEASE} from '../web/release.mjs';

const brand = 'ТРОiКА РОК';
const origin = 'https://troika.band';
const nav = [['/', 'Главная'], ['/music', 'Музыка'], ['/video', 'Видео'], ['/about', 'О проекте'], ['/contacts', 'Контакты']];
const tracks = '<div data-catalogue="tracks" class="catalogue-grid" aria-live="polite"><p>Загружаем песни…</p></div>';
const videos = '<div data-catalogue="videos" class="catalogue-grid" aria-live="polite"><p>Загружаем видео…</p></div>';
const performers = '<ul class="performers"><li>Вячеслав Стародубцев <small>Гитара</small></li><li>Эдуард Шилов <small>Автор музыки, вокал и клавишные</small></li><li>Максим Олещук <small>Бас-гитара</small></li><li>Игорь Савельев <small>Ударные</small></li></ul>';
const directions = '<div class="directions"><a href="/music?direction=cossack" class="direction cossack"><span><small>Душа атамана</small><strong>Казачьи песни</strong></span><b class="direction-arrow" aria-hidden="true"></b></a><a href="/music?direction=facets" class="direction facets"><span><small>Ветром раскованные</small><strong>Другие грани</strong></span><b class="direction-arrow" aria-hidden="true"></b></a></div>';
const history = '<p>Музыкальный проект Эдуарда Шилова. В репертуаре группы — рок, казачьи песни и работы за пределами этих направлений.</p>';
const contacts = '<p>Чтобы пригласить группу на выступление или связаться по другому вопросу, напишите нам.</p><a class="button primary" href="mailto:troikaband@mail.ru">troikaband@mail.ru</a>';
const game = `<section class="game-board" aria-label="Раунд">
  <div class="game-info"><span id="round">Нота 1 из 5</span><span id="streak"></span></div>
  <div class="tone"><button class="button primary" id="hear">▶ Сыграть ноту</button><button class="button" id="hint">Опорная нота ля</button></div>
  <div id="notes" class="notes" aria-label="Выберите ноту"></div>
  <p id="game-result" class="status" role="status"></p>
  <button class="button" id="next-note" hidden>Следующая нота</button>
  <button class="button" id="practice" hidden>Ещё тренировка</button>
</section>
<section class="game-extra"><h2>Награды</h2><p>Наберите хотя бы 4 из 5. Серия из трёх дней открывает тренировку с новым тембром, из семи — режим «Две ноты».</p><div id="rewards" class="buttons"></div></section>
<section class="game-extra" id="shop" hidden><h2>Тренажёр слуха</h2><p>Три дополнительных урока на ноты, интервалы и аккорды. Доступ открывается после оплаты и сохраняется в этом браузере.</p>
<form id="checkout"><label>Электронная почта для чека<input name="email" type="email" required maxlength="254" autocomplete="email"></label><button class="button primary" id="buy" type="submit"></button></form>
<p id="payment-result" role="status"></p><button class="button" id="check-payment" hidden>Проверить оплату</button><div id="lessons"></div>
<p><a href="/privacy">Оплата и конфиденциальность</a></p></section>`;

function layout({name, title, body, workerOrigin, turnstile, version, robots}) {
  const current = name === 'index' ? '/' : '/' + name;
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · ${brand}</title><meta name="description" content="${title} на официальном сайте группы ТРОiКА РОК.">
<link rel="canonical" href="${origin}${current}">${robots}
<link rel="icon" href="/assets/troika/emblem.webp"><link rel="stylesheet" href="/assets/troika/site.css?v=${version}">
${workerOrigin ? '<link rel="preconnect" href="'+workerOrigin+'" crossorigin>' : ''}
<script type="module" src="/assets/troika/site.mjs?v=${version}"></script>${name==='game'?'<script type="module" src="/assets/troika/game.mjs?v='+version+'"></script>':''}
</head><body data-worker="${workerOrigin}" data-turnstile="${turnstile}">
<header class="header"><div class="shell bar"><a href="/" class="brand"><img src="/assets/troika/emblem.webp" alt="" width="48" height="48">${brand}</a>
<button aria-controls="nav" aria-expanded="false" class="menu button" type="button">Меню</button>
<nav id="nav" aria-label="Главное меню">${nav.map(([url,label])=>`<a href="${url}"${current===url?' aria-current="page"':''}>${label}</a>`).join('')}</nav></div></header>
<main id="main">${body}</main>
<footer class="footer"><div class="shell footer-row"><a class="brand" href="/">${brand}</a><a href="mailto:troikaband@mail.ru">troikaband@mail.ru</a><a href="https://eduardshilov.com/">Эдуард Шилов</a><a href="/privacy">Конфиденциальность</a><button id="analytics-consent" class="privacy-toggle" type="button" aria-pressed="false">Разрешить статистику</button></div></footer>
</body></html>`;
}

export function buildTroika(root, {settings, draft, assetVersion, tracks: eduardTracks, videos: eduardVideos, media}) {
  const output=path.join(root,'public-troika'),source=path.resolve(root,'../troika/assets');
  fs.rmSync(output,{recursive:true,force:true});
  fs.cpSync(source,path.join(output,'assets'),{recursive:true});
  for(const file of ['site.mjs','game.mjs']) {
    const filename=path.join(output,'assets/troika',file);
    fs.writeFileSync(filename,fs.readFileSync(filename,'utf8').replaceAll('v=troika-1','v='+assetVersion));
  }
  const robots = draft || settings.troikaIndexable!==true ? '<meta name="robots" content="noindex,nofollow">' : '';
  const section=(title,html)=>`<section class="section shell"><h1>${title}</h1>${html}</section>`;
  const pages = {
    index:['Музыка остаётся в душе', `<section class="hero" aria-labelledby="hero-title">
    <div class="hero-art" aria-hidden="true"><picture><source media="(max-width:700px)" srcset="/assets/troika/concept-eagle-small.webp"><img src="/assets/troika/concept-eagle.webp" width="1440" height="1006" alt="" fetchpriority="high"></picture></div>
    <div class="hero-content shell">
      <div class="hero-copy">
        <p class="hero-project">${brand}</p>
        <h1 id="hero-title">Музыка <span>остаётся</span><br>в душе.</h1>
        <p class="slogan">Сила музыки, память и дух</p>
        <figure class="hero-quote"><blockquote>«Господи, устне мои отверзеши, и уста моя возвестят хвалу Твою»</blockquote><figcaption>Псалом 50:17</figcaption></figure>
        <div class="buttons"><a class="button primary" href="/music">Слушать</a><a class="button" href="/video">Смотреть</a></div>
      </div>
      <div class="hero-emblem"><img class="emblem" src="/assets/troika/emblem.webp" width="400" height="400" alt="Герб ТРОiКА со свечой"></div>
    </div></section>
    <section class="shell direction-row" aria-labelledby="direction-heading"><h2 id="direction-heading">Музыкальные направления</h2>${directions}</section>
    <div class="shell"><a class="artist-banner" href="https://eduardshilov.com/">
      <div class="artist-copy"><h2>Эдуард Шилов</h2><p>Песни, видео и выступления</p><span class="artist-cta">Открыть официальный сайт <span aria-hidden="true">→</span></span></div>
      <img src="/assets/troika/shilov-promo.webp" width="560" height="415" loading="lazy" alt="">
    </a></div>
    <section class="section shell"><div class="section-top"><h2>Музыка</h2><a href="/music">Все песни</a></div>${tracks}</section>
    <section class="section shell"><div class="section-top"><h2>Видео</h2><a href="/video">Все видео</a></div>${videos}</section>
    <section class="strip"><div class="shell section-top"><div><h2>Угадай ноту</h2><p>Пять нот каждый день. Соберите серию и откройте тренировки.</p></div><a class="button primary" href="/game">Играть</a></div></section>
    <section class="section shell"><h2>Афиша</h2><p>О новых выступлениях сообщим дополнительно.</p></section>
    <section class="section shell"><h2>О проекте</h2>${history}<div class="buttons"><a class="button" href="/about">Состав группы</a><a class="button" href="/gallery">Фотогалерея</a></div></section>
    <section class="section shell"><h2>Контакты</h2>${contacts}</section>`],
    music:['Музыка', section('Музыка',`<div class="catalogue-tools"><label>Поиск<input id="search" type="search" placeholder="Название песни"></label><label>Направление<select id="filter"><option value="">Все</option><option value="rock">ТРОiКА РОК</option><option value="cossack">Казачьи песни</option><option value="facets">Другие грани</option></select></label><label>Сортировка<select id="sort"><option value="recent">Сначала новые</option><option value="title">По названию</option></select></label><label class="favourites"><input type="checkbox" id="favourites"> Избранное</label></div>${tracks}<div class="sticky-player" hidden><p id="now-playing"></p><audio id="audio" controls preload="none"></audio><p role="status" id="player-status"></p></div>`)],
    video:['Видео',section('Видео','<label class="search">Поиск<input id="search" type="search" placeholder="Название видео"></label>'+videos)],
    about:['О проекте',section('О проекте',history+`<img class="band-illustration" src="/assets/troika/hero-small.webp" alt="Художественная иллюстрация четырёх музыкантов" width="720" height="405" loading="lazy"><blockquote>Господи, устне мои отверзеши, и уста моя возвестят хвалу Твою.</blockquote><h2>Состав</h2>${performers}<div class="buttons"><a class="button primary" href="/gallery">Фотогалерея</a><a class="button" href="https://eduardshilov.com/">Сайт Эдуарда Шилова</a></div>`)],
    contacts:['Контакты',section('Контакты',contacts+`<form class="game-extra" id="booking-form" hidden>
      <h2>Заявка на выступление</h2>
      <label>Имя<input name="name" required maxlength="120" autocomplete="name"></label>
      <label>Почта<input type="email" name="email" required maxlength="254" autocomplete="email"></label>
      <label>Город<input name="city" maxlength="120"></label>
      <label>Расскажите о мероприятии<textarea name="message" required maxlength="4000" rows="4"></textarea></label>
      <label class="favourites"><input type="checkbox" required> Согласен на обработку данных для ответа на заявку</label>
      <p><a href="/privacy">О данных заявки</a></p><div id="booking-challenge"></div>
      <button class="button primary" type="submit">Отправить</button><p id="booking-result" role="status"></p>
    </form>`)],
    gallery:['Фотогалерея',section('Фотогалерея','<div data-catalogue="photos" class="catalogue-grid" aria-live="polite"><p>Загружаем фотографии…</p></div>')],
    news:['Новости',section('Новости','<div data-catalogue="news" class="catalogue-grid" aria-live="polite"><p>Загружаем новости…</p></div>')],
    game:['Угадай ноту',section('Угадай ноту','<p>Послушайте звук и выберите ноту. В ежедневном раунде пять заданий.</p>'+game)],
    privacy:['Конфиденциальность и оплата',section('Конфиденциальность и оплата','<p>Избранное, результаты игры и ключ доступа к купленным тренировкам хранятся в этом браузере. При оплате адрес электронной почты передаётся ЮKassa для чека. Сайт получает статус платежа и хранит номер покупки и защищённый идентификатор доступа.</p><p>Для вопросов об оплате и возврате напишите на <a href="mailto:troikaband@mail.ru">troikaband@mail.ru</a>. Укажите номер покупки.</p><p>Поля заявки передаются через Cloudflare и Google Apps Script группе ТРОiКА для ответа на ваше обращение. Защита формы использует Cloudflare Turnstile.</p><p>Статистика собирается по согласию через переключатель в подвале. Она включает посещения и действия в плеере. Согласие можно отозвать тем же переключателем.</p>')]
  };
  for(const [name,[title,body]] of Object.entries(pages)) {
    fs.writeFileSync(path.join(output,name+'.html'),layout({name,title,body,workerOrigin:settings.workerOrigin||'',turnstile:/^[A-Za-z0-9_-]+$/.test(settings.turnstileSiteKey||'')?settings.turnstileSiteKey:'',version:assetVersion,robots}));
  }
  fs.writeFileSync(path.join(output,'build-manifest.json'),JSON.stringify({
    release:RELEASE,assetVersion,draft,site:'troika',indexable:!robots
  },null,2));
  const redirects=[{source:'/about/gallery',destination:'/gallery',type:301},{source:'/bio',destination:'/about',type:301},{source:'/admin',destination:'https://eduardshilov.com/admin.html?site=troika',type:302}];
  const hosting={
    site:settings.troikaHostingSite||'',
    public:'public-troika',cleanUrls:true,trailingSlash:false,
    ignore:['**/.*','**/node_modules/**'],
    redirects,
    headers:[{source:'**',headers:[{key:'X-Content-Type-Options',value:'nosniff'},{key:'Referrer-Policy',value:'strict-origin-when-cross-origin'}]},
      {source:'/assets/troika/**',headers:[{key:'Cache-Control',value:'public,max-age=86400'}]}]
  };
  fs.writeFileSync(path.join(root,'firebase.troika.json'),JSON.stringify({hosting},null,2));
  // Exact title matches between the supplied draft and the existing audited Drive library.
  const titles = new Set(['снежочки','черный ворон','лавандовый блюз','ангел плачет']);
  const candidates = eduardTracks.filter(item=>titles.has(item.title.toLowerCase().replaceAll('ё','е')));
  const candidateVideos=eduardVideos.filter(item=>item.title.startsWith('Рок на фестивале Сергия Радонежского:'));
  const imported={tracks:[],videos:[],news:[],photos:[],media:[]};
  const catalog=Object.fromEntries(media.map(record=>[record.driveId,record]));
  const added=new Set();
  for(const [kind,items] of [['tracks',candidates],['videos',candidateVideos]]) {
    for(const item of items) {
      const copy={...item,published:false,featured:false};
      for(const field of ['audio_mp3','audio_wav','cover','coverUrl','video1080pUrl','video720pUrl','videoUrl','url']){
        const match=/^\/media\/([^/]+)\//.exec(copy[field]||'');
        if(!match)continue;
        const record=catalog[match[1]];
        if(!record){copy[field]='';continue;}
        copy[field]='/troika'+copy[field];
        if(!added.has(record.driveId)){
          added.add(record.driveId);
          imported.media.push({...record,ownerKind:kind,ownerId:copy.id});
        }else {
          // A file bound to the first draft cannot be used by another independently hidden draft.
          const owner=imported.media.find(entry=>entry.driveId===record.driveId);
          if(owner.ownerId!==copy.id||owner.ownerKind!==kind)copy[field]='';
        }
      }
      imported[kind].push(copy);
    }
  }
  // This import contains drafts. Keep the draft metadata out of the public Hosting directory.
  fs.writeFileSync(path.join(root,'troika-import.json'),JSON.stringify(imported,null,2));
}
