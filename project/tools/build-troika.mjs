import fs from 'node:fs';
import path from 'node:path';
import {RELEASE} from '../web/release.mjs';

const brand = 'ТРОiКА РОК';
const origin = 'https://troika.band';
const nav = [['/', 'Главная'], ['/music', 'Музыка'], ['/video', 'Видео'], ['/about', 'О проекте'], ['/contacts', 'Контакты']];
const catalogue = (kind, label) => `<div data-catalogue="${kind}" class="catalogue-grid" aria-busy="true">
  <p class="catalogue-message">${label}</p>
</div>`;
const tracks = catalogue('tracks', 'Загружаем песни…');
const videos = catalogue('videos', 'Загружаем видео…');
const history = '<p>Музыкальный проект Эдуарда Шилова. В репертуаре группы — рок, казачьи песни и работы за пределами этих направлений.</p>';
const motto = 'Господи, устне мои отверзеши, и уста моя возвестят хвалу Твою';
const performers = [
  ['Вячеслав Стародубцев', 'Гитара'],
  ['Эдуард Шилов', 'Автор музыки, вокал и клавишные'],
  ['Максим Олещук', 'Бас-гитара'],
  ['Игорь Савельев', 'Ударные']
];

const directionTile = (direction, title, subtitle, height) => `<a class="direction ${direction}" href="/music?direction=${direction}" aria-label="${title}" data-reveal>
  <span class="direction-image"><img class="direction-art" src="/assets/troika/${direction}.webp" width="800" height="${height}" loading="lazy" decoding="async" alt=""></span>
  <span class="direction-caption">
    <span class="tile-copy"><small>${subtitle}</small><strong>${title}</strong></span>
    <span class="tile-arrow" aria-hidden="true"><span class="arrow-mark"></span></span>
  </span>
</a>`;
const directions = version => `<section class="shell directions-section" aria-labelledby="directions-heading">
  <header class="section-top" data-reveal><h2 id="directions-heading">Направления</h2><a class="inline-link" href="/music">Вся музыка <span class="arrow-mark" aria-hidden="true"></span></a></header>
  <div class="directions">
    ${directionTile('cossack', 'Казачьи песни', 'Душа атамана', 408)}
    ${directionTile('facets', 'Другие грани', 'Ветром раскованные', 472)}
  </div>
  <a class="artist-banner" href="https://eduardshilov.com/" aria-labelledby="artist-heading artist-action" data-reveal>
    <span class="artist-light" aria-hidden="true"></span>
    <div class="artist-copy">
      <p class="artist-site">eduardshilov.com</p>
      <h2 id="artist-heading">Эдуард Шилов</h2>
      <span class="button primary artist-cta" id="artist-action">Перейти на сайт <span class="arrow-mark" aria-hidden="true"></span></span>
    </div>
    <picture class="artist-art">
      <source media="(max-width:620px)" srcset="/assets/troika/artist-portrait-small.webp?v=${version}" width="680" height="544">
      <img src="/assets/troika/artist-portrait.webp?v=${version}" width="1440" height="720" loading="lazy" decoding="async" alt="">
    </picture>
  </a>
</section>`;

const hero = version => `<section class="hero" aria-labelledby="hero-title">
  <div class="hero-art" aria-hidden="true">
    <picture>
      <source media="(max-width:700px)" srcset="/assets/troika/evening-mobile.webp?v=${version}" width="900" height="426">
      <img src="/assets/troika/evening.webp?v=${version}" width="1774" height="887" alt="" fetchpriority="high">
    </picture>
  </div>
  <div class="hero-content shell">
    <div class="hero-intro">
      <p class="hero-motto">Музыка остаётся в душе</p>
      <p class="slogan">Сила музыки, память и дух</p>
    </div>
    <div class="hero-title-block">
      <h1 id="hero-title">${brand}</h1>
      <div class="buttons hero-actions">
        <a class="button primary" href="/music"><span class="play-mark" aria-hidden="true"></span> Слушать</a>
        <a class="button outlined" href="/video">Смотреть <span class="arrow-mark" aria-hidden="true"></span></a>
      </div>
    </div>
  </div>
</section>`;

function contentSection(title, route, label, content) {
  return `<section class="section shell">
    <header class="section-top" data-reveal><h2>${title}</h2><a class="inline-link" href="${route}">${label} <span class="arrow-mark" aria-hidden="true"></span></a></header>
    ${content}
  </section>`;
}

const homeCallouts = `<section class="shell home-callouts" aria-label="Выступления и музыкальная игра">
  <a class="feature-card concert-callout" href="/contacts" data-reveal>
    <picture class="feature-art">
      <source media="(max-width:620px)" srcset="/assets/troika/concert-small.webp" width="640" height="320">
      <img src="/assets/troika/concert.webp" width="1240" height="620" loading="lazy" decoding="async" alt="">
    </picture>
    <div class="feature-copy">
      <h2>Концерты</h2>
      <p>Обсудите дату, площадку и формат выступления.</p>
      <span class="button primary">Пригласить группу <span class="arrow-mark" aria-hidden="true"></span></span>
    </div>
  </a>
  <a class="feature-card game-callout" href="/game" data-reveal>
    <picture class="feature-art game-callout-art">
      <source media="(max-width:620px)" srcset="/assets/troika/piano-studio-small.webp" width="720" height="240">
      <img src="/assets/troika/piano-studio.webp" width="1320" height="440" loading="lazy" decoding="async" alt="">
    </picture>
    <div class="feature-copy">
      <h2>Угадай ноту</h2>
      <p>Пять нот каждый день. Соберите серию и откройте тренировки.</p>
      <span class="button outlined">Играть <span class="arrow-mark" aria-hidden="true"></span></span>
    </div>
  </a>
</section>`;

const homeDetails = `<section class="shell home-about" aria-labelledby="home-about-title" data-reveal>
  <img src="/assets/troika/emblem.webp" width="72" height="72" alt="" loading="lazy">
  <div><h2 id="home-about-title">О проекте</h2>${history}</div>
  <a class="button outlined" href="/about">Состав группы <span class="arrow-mark" aria-hidden="true"></span></a>
</section>`;

function pageIntro(title, lead, version) {
  return `<header class="page-intro" aria-labelledby="page-title">
  <picture class="page-intro-art" aria-hidden="true">
    <source media="(max-width:620px)" srcset="/assets/troika/valley-small.webp?v=${version}" width="724" height="460">
    <img src="/assets/troika/valley.webp?v=${version}" width="1560" height="780" alt="" decoding="async" fetchpriority="high">
  </picture>
  <div class="shell page-intro-copy">
    <h1 id="page-title">${title}</h1>${lead ? `<p>${lead}</p>` : ''}
  </div>
</header>`;
}

const musicLinks = [
  ['', 'Все направления'],
  ['rock', brand],
  ['cossack', 'Казачьи песни'],
  ['facets', 'Другие грани']
];
const musicToolbar = `<nav class="direction-links" aria-label="Музыкальные направления" data-reveal>
  ${musicLinks.map(([value, label]) => `<a data-direction="${value}" href="/music${value ? '?direction=' + value : ''}"${value ? '' : ' aria-current="true"'}>${label}</a>`).join('')}
</nav>
<div class="catalogue-tools" data-reveal>
  <label class="search">Поиск<input id="search" type="search" placeholder="Название песни" autocomplete="off"></label>
  <label>Сортировка<select id="sort"><option value="recent">Сначала новые</option><option value="title">По названию</option></select></label>
  <label class="favourites favourite-filter"><input type="checkbox" id="favourites"> Избранное</label>
</div>`;

const photoDialog = `<dialog class="photo-dialog" id="photo-dialog" aria-labelledby="photo-title">
  <div class="photo-dialog-bar">
    <h2 id="photo-title"></h2>
    <form method="dialog"><button class="button outlined" type="submit" autofocus>Закрыть</button></form>
  </div>
  <img alt="">
  <p id="photo-status" role="status" hidden>Фотография не загрузилась. Попробуйте открыть её ещё раз.</p>
  <div class="photo-controls" role="group" aria-label="Перелистывание фотографий" hidden>
    <button class="button outlined" id="photo-previous" type="button">Назад</button>
    <span id="photo-count" aria-live="polite"></span>
    <button class="button outlined" id="photo-next" type="button">Далее</button>
  </div>
</dialog>`;

const audioPlayer = `<section class="sticky-player" aria-label="Аудиоплеер" hidden>
  <div class="player-inner">
    <div class="player-track">
      <div class="player-art"><img id="player-cover" alt="" width="48" height="48" hidden></div>
      <p id="now-playing"></p>
      <span class="player-signal" aria-hidden="true"><span></span><span></span><span></span><span></span></span>
    </div>
    <audio id="audio" preload="none"></audio>
    <button class="button player-toggle" id="player-toggle" type="button" aria-label="Воспроизвести">
      <span class="play-mark" aria-hidden="true"></span>
    </button>
    <div class="player-timeline">
      <input id="player-seek" type="range" min="0" max="1" value="0" step="0.1" aria-label="Позиция воспроизведения" disabled>
      <span id="player-time">0:00 / —</span>
    </div>
    <button class="button outlined player-close" id="player-close" type="button" aria-label="Закрыть плеер"><span class="close-mark" aria-hidden="true"></span></button>
  </div>
  <p role="status" id="player-status"></p>
</section>`;

const noteGame = `<div class="game-layout">
  <section class="game-board" aria-label="Раунд" data-reveal>
    <div class="game-info"><span id="round">Задание дня · 1 из 5</span><span id="streak"></span></div>
    <div id="round-progress" class="round-progress" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span></div>
    <div class="tone">
      <button class="button primary" type="button" id="hear"><span class="play-mark" aria-hidden="true"></span><span id="hear-label">Сыграть ноту</span></button>
      <button class="button outlined" type="button" id="hint">Опорная нота ля</button>
    </div>
    <div id="notes" class="notes" aria-label="Выберите ноту"></div>
    <p id="game-result" class="status" role="status"></p>
    <div class="game-actions">
      <button class="button outlined" type="button" id="next-note" hidden>Следующая нота <span class="arrow-mark" aria-hidden="true"></span></button>
      <button class="button outlined" type="button" id="practice" hidden>Ещё тренировка</button>
    </div>
  </section>
  <section class="game-extra rewards-panel" aria-labelledby="rewards-heading" data-reveal>
    <h2 id="rewards-heading">Награды</h2>
    <p>Наберите хотя бы 4 из 5, чтобы добавить день к серии.</p>
    <div id="rewards" class="rewards"></div>
  </section>
</div>
<section class="game-extra shop-panel" id="shop" data-reveal hidden>
  <h2>Тренажёр слуха</h2>
  <p>Три дополнительных урока на ноты, интервалы и аккорды. Доступ открывается после оплаты и сохраняется в этом браузере.</p>
  <form id="checkout"><label>Электронная почта для чека<input name="email" type="email" required maxlength="254" autocomplete="email"></label><button class="button primary" id="buy" type="submit"></button></form>
  <p id="payment-result" role="status"></p>
  <div class="buttons payment-actions">
    <a class="button primary" id="resume-payment" hidden>Перейти к оплате <span class="arrow-mark" aria-hidden="true"></span></a>
    <button class="button outlined" type="button" id="check-payment" hidden>Проверить оплату</button>
  </div>
  <div class="buttons" id="lessons"></div>
  <p><a href="/privacy">Оплата и конфиденциальность</a></p>
</section>`;

const bookingForm = `<form class="booking-form" id="booking-form" data-reveal hidden>
  <h2 id="booking-title">Заявка на выступление</h2>
  <fieldset class="booking-inputs" aria-labelledby="booking-title">
    <div class="booking-fields">
      <label>Имя<input name="name" required maxlength="120" autocomplete="name"></label>
      <label>Почта<input type="email" name="email" required maxlength="254" autocomplete="email"></label>
      <label>Город<input name="city" maxlength="120" autocomplete="address-level2"></label>
      <label>Дата выступления<input type="date" name="date"></label>
      <label class="booking-message">Расскажите о мероприятии<textarea name="message" required maxlength="4000" rows="4" placeholder="Площадка и формат выступления"></textarea></label>
    </div>
    <label class="favourites"><input type="checkbox" required> Согласен на обработку данных для ответа на заявку</label>
  </fieldset>
  <p><a href="/privacy">О данных заявки</a></p><div id="booking-challenge"></div>
  <button class="button primary" type="submit">Отправить заявку</button><p id="booking-result" role="status"></p>
</form>`;

function buildPages(version) {
  const about = `<div class="about-spread">
    <figure class="about-figure" data-reveal><img src="/assets/troika/hero-small.webp" srcset="/assets/troika/hero-small.webp 720w, /assets/troika/hero.webp 1600w" sizes="(max-width:850px) 94vw, 55vw" alt="Художественная иллюстрация четырёх музыкантов" width="720" height="405" decoding="async"><figcaption>Художественная иллюстрация</figcaption></figure>
    <div class="about-copy" data-reveal>
      ${history}
      <blockquote>«${motto}»</blockquote>
      <div class="buttons"><a class="button outlined" href="/gallery">Фотогалерея <span class="arrow-mark" aria-hidden="true"></span></a><a class="inline-link" href="https://eduardshilov.com/">Сайт Эдуарда Шилова <span class="arrow-mark" aria-hidden="true"></span></a></div>
    </div>
  </div>
  <section class="lineup"><header class="section-top" data-reveal><h2>Состав</h2><a class="inline-link" href="/contacts">Пригласить группу <span class="arrow-mark" aria-hidden="true"></span></a></header>
    <ul class="performers">${performers.map(([name,role])=>`<li data-reveal><strong>${name}</strong><span>${role}</span></li>`).join('')}</ul>
  </section>`;
  return {
    index:['Музыка остаётся в душе', hero(version) + directions(version) + contentSection('Музыка', '/music', 'Все песни', tracks)
      + contentSection('Видео', '/video', 'Все видео', videos) + homeCallouts + homeDetails + audioPlayer],
    music:['Музыка',
      `<section class="section shell catalogue-section" aria-label="Каталог песен">${musicToolbar}<p class="catalogue-count" id="catalogue-count" role="status"></p>${tracks}</section>${audioPlayer}`,
      'Рок, казачьи песни и другие грани ТРОiКА.'],
    video:['Видео',
      `<section class="section shell catalogue-section" aria-label="Каталог видео"><div class="video-toolbar" data-reveal><label class="search">Поиск<input id="search" type="search" placeholder="Название видео" autocomplete="off"></label><p class="catalogue-count" id="catalogue-count" role="status"></p></div>${videos}</section>`,
      'Клипы и записи выступлений.'],
    about:['О проекте', `<div class="section shell">${about}</div>`],
    contacts:['Контакты',
      `<div class="section shell contacts-layout"><section class="contact-card" data-reveal><h2>Пригласить группу</h2><p>Укажите город, дату и формат мероприятия. Ответим по электронной почте.</p><a class="button primary contact-email" href="mailto:troikaband@mail.ru?subject=${encodeURIComponent('ТРОiКА — заявка на выступление')}">troikaband@mail.ru <span class="arrow-mark" aria-hidden="true"></span></a></section>${bookingForm}</div>`,
      'Концерты и выступления ТРОiКА РОК.'],
    gallery:['Фотогалерея', `<section class="section shell catalogue-section" aria-label="Опубликованные фотографии">${catalogue('photos','Загружаем фотографии…')}</section>${photoDialog}`],
    news:['Новости', `<section class="section shell catalogue-section" aria-label="Опубликованные новости">${catalogue('news','Загружаем новости…')}</section>`],
    game:['Угадай ноту', `<div class="section shell game-section">${noteGame}</div>`,
      'Послушайте звук и выберите ноту. В ежедневном раунде пять заданий.'],
    privacy:['Конфиденциальность и оплата',
      `<section class="section shell policy" data-reveal>
      <h2>Данные в браузере</h2>
      <p>Избранное, результаты игры и ключ доступа к купленным тренировкам хранятся в этом браузере.</p>
      <h2>Оплата и возвраты</h2>
      <p>При оплате адрес электронной почты передаётся ЮKassa для чека. Сайт получает статус платежа и хранит номер покупки и защищённый идентификатор доступа.</p>
      <p>Для вопросов об оплате и возврате напишите на <a href="mailto:troikaband@mail.ru">troikaband@mail.ru</a>. Укажите номер покупки.</p>
      <h2>Заявки на выступления</h2>
      <p>Поля заявки передаются через Cloudflare и Google Apps Script группе ТРОiКА для ответа на ваше обращение. Защита формы использует Cloudflare Turnstile.</p>
      <h2>Статистика</h2>
      <p>Статистика собирается по согласию через переключатель в подвале. Она включает посещения и действия в плеере. Согласие можно отозвать тем же переключателем.</p>
      </section>`]
  };
}

function layout({name, title, body, lead, workerOrigin, turnstile, version, robots}) {
  const current = name === 'index' ? '/' : '/' + name;
  const navLink = ([url, label]) => `<a href="${url}"${current === url ? ' aria-current="page"' : ''}>${label}</a>`;
  return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · ${brand}</title><meta name="description" content="${title} на официальном сайте группы ТРОiКА РОК.">
<meta name="theme-color" content="#101720">
<link rel="canonical" href="${origin}${current}">${robots}
<link rel="icon" href="/assets/troika/emblem.webp"><link rel="stylesheet" href="/assets/troika/site.css?v=${version}">
${workerOrigin ? '<link rel="preconnect" href="'+workerOrigin+'" crossorigin>' : ''}
<script type="module" src="/assets/troika/site.mjs?v=${version}"></script>${name === 'game' ? '<script type="module" src="/assets/troika/game.mjs?v='+version+'"></script>' : ''}
</head><body data-page="${name}" data-worker="${workerOrigin}" data-turnstile="${turnstile}">
<a class="skip-link" href="#main">Перейти к содержанию</a>
<header class="header"><div class="shell bar">
  <a href="/" class="brand" aria-label="${brand} — главная"><img src="/assets/troika/emblem.webp" alt="" width="120" height="120"></a>
  <button aria-controls="nav" aria-expanded="false" class="menu button outlined" type="button"><span class="menu-mark" aria-hidden="true"></span>Меню</button>
  <nav id="nav" aria-label="Главное меню">
    <div class="nav-group">${nav.slice(0,3).map(navLink).join('')}</div>
    <div class="nav-group">${nav.slice(3).map(navLink).join('')}<a class="nav-game" href="/game"${current === '/game' ? ' aria-current="page"' : ''}>Угадай ноту</a></div>
  </nav>
</div></header>
<main id="main" tabindex="-1">${name === 'index' ? '' : pageIntro(title, lead, version)}${body}</main>
<footer class="footer"><div class="shell">
  <div class="footer-main" data-reveal>
    <a class="brand" href="/"><img src="/assets/troika/emblem.webp" alt="" width="44" height="44">${brand}</a>
    <nav class="footer-links" aria-label="Разделы сайта">${[
      ...nav.slice(1,4), ['/gallery', 'Фотогалерея'], ['/news', 'Новости'], ['/game', 'Угадай ноту'], nav[4]
    ].map(navLink).join('')}</nav>
    <a class="footer-contact" href="mailto:troikaband@mail.ru">troikaband@mail.ru</a>
  </div>
  <div class="footer-bottom">${navLink(['/privacy', 'Конфиденциальность'])}<button id="analytics-consent" class="privacy-toggle" type="button" aria-pressed="false">Разрешить статистику</button><a href="https://eduardshilov.com/">Эдуард Шилов</a></div>
</div></footer>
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
  const pages = buildPages(assetVersion);
  for(const [name,[title,body,lead]] of Object.entries(pages)) {
    fs.writeFileSync(path.join(output,name+'.html'),layout({name,title,body,lead,workerOrigin:settings.workerOrigin||'',turnstile:/^[A-Za-z0-9_-]+$/.test(settings.turnstileSiteKey||'')?settings.turnstileSiteKey:'',version:assetVersion,robots}));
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
