const menu = document.querySelector('.menu');
const nav = document.querySelector('#nav');
function setMenu(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
}
menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});

export const worker = document.body.dataset.worker;
export async function service(path, options = {}) {
  if (!worker) throw new Error('Сервис ещё не подключён.');
  const response = await fetch(worker + '/troika/api/' + path, {signal: AbortSignal.timeout(10000), ...options});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Сервис недоступен.');
  return data;
}

const directions = {rock:'ТРОiКА РОК', cossack:'Казачьи песни', facets:'Другие грани'};
const params = new URLSearchParams(location.search);
const filter = document.querySelector('#filter');
if (filter && Object.hasOwn(directions, params.get('direction'))) filter.value = params.get('direction');
filter?.addEventListener('change', () => {
  const url = new URL(location.href);
  if (filter.value) url.searchParams.set('direction', filter.value); else url.searchParams.delete('direction');
  history.replaceState(null, '', url);
});

const containers = Array.from(document.querySelectorAll('[data-catalogue]'));
const lists = new Map();
const revisions = new Map();
const player = document.querySelector('#audio');
let favourites = new Set();
try {
  const values = JSON.parse(localStorage.getItem('troika-favourites') || '[]');
  if (Array.isArray(values)) favourites = new Set(values);
} catch {}
let playingId = '';
const node = (tag, text, classes) => {
  const element = document.createElement(tag);
  if (text) element.textContent = text;
  if (classes) element.className = classes;
  return element;
};
function mediaURL(value, mode = '') {
  if (!worker || typeof value !== 'string' || !/^\/troika\/media\/[\w-]{10,160}\/[^/?#]+$/.test(value)) return '';
  return worker + value + (mode ? '?' + mode + '=1' : '');
}
function link(text, href) {
  const control = node('a', text, 'button');
  control.href = href;
  return control;
}
function button(text, action) {
  const control = node('button', text, 'button');
  control.type = 'button';
  control.onclick = action;
  return control;
}
function image(src, alt = '') {
  const img = node('img');
  img.alt = alt;
  img.loading = 'lazy';
  img.decoding = 'async';
  img.src = src;
  return img;
}
function play(item, url) {
  const status = document.querySelector('#player-status');
  player.closest('.sticky-player').hidden = false;
  if (playingId !== item.id || player.src !== url) {
    playingId = item.id;
    player.src = url;
  }
  document.querySelector('#now-playing').textContent = item.title;
  status.textContent = 'Загрузка…';
  player.play().catch(() => { status.textContent = 'Не удалось начать воспроизведение. Попробуйте ещё раз.'; });
  player.onplaying = () => { status.textContent = ''; };
}
function trackCard(item) {
  const card = node('article', '', 'card track');
  card.id = 'track-' + item.id;
  const cover = mediaURL(item.cover);
  const body = node('div');
  body.append(node('h3', item.title));
  if (Object.hasOwn(directions, item.direction)) body.append(node('small', directions[item.direction]));
  const controls = node('div', '', 'buttons');
  const quality = navigator.connection?.saveData ? ['128', '192'] : ['192', '128'];
  const original = mediaURL(item.audio_mp3, 'download') || mediaURL(item.audio_wav, 'download');
  const url = quality.map(key => mediaURL(item.qualities?.[key], 'stream')).find(Boolean)
    || mediaURL(item.audio_mp3, 'stream') || mediaURL(item.audio_wav, 'stream');
  if (url && player) controls.append(button('▶ Слушать', () => play(item, url)));
  if (!player) controls.append(link('К песне', '/music?track=' + encodeURIComponent(item.id)));
  if (player && original) {const download=link('Скачать',original);download.addEventListener('click',()=>analytics('track_download',item.id));controls.append(download);}
  if (player && !url) controls.append(node('small', 'Аудио пока недоступно.'));
  if (player) {
    const fav = button(favourites.has(item.id) ? '♥' : '♡', () => {
      if (favourites.has(item.id)) favourites.delete(item.id); else favourites.add(item.id);
      try { localStorage.setItem('troika-favourites', JSON.stringify([...favourites])); } catch {}
      if (document.querySelector('#favourites').checked) render(document.querySelector('[data-catalogue="tracks"]'));
      else setFavourite();
    });
    function setFavourite() {
      fav.textContent = favourites.has(item.id) ? '♥' : '♡';
      fav.setAttribute('aria-pressed', String(favourites.has(item.id)));
      fav.setAttribute('aria-label', 'Избранное · ' + item.title);
    }
    setFavourite();
    controls.append(fav);
    controls.append(button('Ссылка', async () => {
      const url = new URL('/music?track=' + encodeURIComponent(item.id),location.origin);
      try { await navigator.clipboard.writeText(url); } catch { location.href = url.href; }
    }));
  }
  body.append(controls);
  card.append(cover ? image(cover) : node('div','', 'track-art'), body);
  return card;
}
function otherCard(kind, item) {
  const card = node('article', '', 'card');
  const cover = mediaURL(item.cover || item.coverUrl);
  const url = mediaURL(item.video720pUrl || item.video1080pUrl || item.videoUrl || item.url, 'stream');
  if (cover) card.append(image(cover, kind === 'photos' ? item.title : ''));
  card.append(node('h3', item.title));
  if (kind === 'news' && item.excerpt) card.append(node('p', item.excerpt));
  if (kind === 'videos' && url) {
    const start = button('▶ Смотреть', () => {
      const video = node('video');
      video.controls = true;
      video.playsInline = true;
      if (cover) video.poster = cover;
      player?.pause();
      for (const other of document.querySelectorAll('video')) other.pause();
      video.src = url;
      card.querySelector('img')?.remove();
      card.prepend(video);
      start.remove();
      video.focus();
      video.play().catch(() => {});
    });
    card.append(start);
  }
  return card;
}
let jumped = false;
function render(container) {
  const kind = container.dataset.catalogue;
  if (!lists.has(kind)) return;
  const query = (document.querySelector('#search')?.value || '').toLocaleLowerCase('ru');
  let items = lists.get(kind).filter(item => item.title.toLocaleLowerCase('ru').includes(query));
  if (kind === 'tracks') {
    if (filter?.value) items = items.filter(item => item.direction === filter.value);
    if (document.querySelector('#favourites')?.checked) items = items.filter(item => favourites.has(item.id));
    if (document.querySelector('#sort')?.value === 'title') items.sort((a,b)=>a.title.localeCompare(b.title,'ru'));
    if (!player) {
      const featured = items.filter(item => item.featured);
      items = (featured.length ? featured : items).slice(0,4);
    }
  }
  if (kind === 'videos' && location.pathname === '/') items = items.slice(0,2);
  container.replaceChildren(...(items.length ? items.map(item => kind === 'tracks' ? trackCard(item) : otherCard(kind,item))
    : [node('p', query || filter?.value ? 'Материалы не найдены.' : 'Пока нет опубликованных материалов.')]));
  if (player && !jumped && params.get('track')) {
    const selected = document.getElementById('track-' + params.get('track'));
    if (selected) { selected.scrollIntoView({block:'center'}); jumped = true; }
  }
}
let pending = false;
async function refresh() {
  if (pending || document.hidden || !containers.length) return;
  pending = true;
  try {
    await Promise.all(containers.map(async container => {
      const kind = container.dataset.catalogue;
      try {
        const data = await service('catalogue?kind=' + kind);
        if (!data.ok || !Array.isArray(data.items)) throw new Error('Каталог недоступен.');
        const items = data.items.filter(item => item.published === true && typeof item.title === 'string');
        const version = JSON.stringify(items);
        if (version === revisions.get(kind)) return;
        revisions.set(kind, version);
        lists.set(kind, items);
        if (kind === 'tracks' && playingId && !items.some(item=>item.id===playingId)) {
          player.pause(); player.removeAttribute('src'); playingId = '';
          player.closest('.sticky-player').hidden = true;
        }
        render(container);
      } catch {
        if (!lists.has(kind)) {
          container.replaceChildren(node('p', 'Не удалось загрузить каталог.'), button('Повторить', refresh));
        }
      }
    }));
  } finally { pending = false; }
}
for (const input of document.querySelectorAll('#search,#filter,#sort,#favourites')) {
  input.addEventListener('input', () => containers.forEach(render));
}
refresh();
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
if (filter) setInterval(refresh, 15000);

const consent = document.querySelector('#analytics-consent');
const trackingBlocked = navigator.globalPrivacyControl || navigator.doNotTrack === '1';
let hasConsent = false;
let sessionId = '';
try { hasConsent = localStorage.getItem('troika-analytics-consent') === 'yes'; } catch {}
function analytics(type, trackId) {
  if (!worker || !hasConsent || trackingBlocked) return;
  try {
    sessionId ||= sessionStorage.getItem('troika-analytics-session') || crypto.randomUUID();
    sessionStorage.setItem('troika-analytics-session', sessionId);
  } catch { return; }
  const path = location.pathname === '/index.html' ? '/' : location.pathname.replace(/\.html$/, '');
  void service('analytics',{method:'POST',headers:{'Content-Type':'application/json'},keepalive:true,
    body:JSON.stringify({type,trackId,consent:true,path,sessionId,eventId:crypto.randomUUID()})}).catch(()=>{});
}
function consentUI() {
  consent.textContent = hasConsent ? 'Отключить статистику' : 'Разрешить статистику';
  consent.setAttribute('aria-pressed', String(hasConsent));
}
consent.hidden = Boolean(trackingBlocked);
consent.addEventListener('click', () => {
  hasConsent = !hasConsent;
  try {
    localStorage.setItem('troika-analytics-consent',hasConsent?'yes':'no');
    if (!hasConsent) {sessionStorage.removeItem('troika-analytics-session');sessionId='';}
  } catch {}
  consentUI();
  if (hasConsent) analytics('page_view');
});
consentUI();
analytics('page_view');
let lastTrack = '';
let seconds = 0;
let previous = 0;
let sentPlay = false;
player?.addEventListener('timeupdate', () => {
  if (lastTrack !== playingId) {lastTrack = playingId; seconds = 0; previous = 0; sentPlay = false;}
  const elapsed = player.currentTime - previous;
  previous = player.currentTime;
  const playing = !player.paused && !player.seeking && elapsed > 0 && elapsed <= 2;
  if (playing && hasConsent) seconds += elapsed;
  const threshold = Number.isFinite(player.duration) && player.duration < 30 ? player.duration * .9 : 30;
  if (!sentPlay && seconds >= threshold) {analytics('track_play',playingId);sentPlay=true;}
});
player?.addEventListener('ended', () => { if (sentPlay) analytics('track_complete',playingId); });

const booking = document.querySelector('#booking-form');
if (booking && worker && document.body.dataset.turnstile) {
  booking.hidden = false;
  let token = '', challenge = '', widget, loaded = false, requestId = '';
  const result = document.querySelector('#booking-result');
  const submit = booking.querySelector('button');
  const address = worker+'/api/applications';
  booking.addEventListener('focusin', () => {
    if (loaded) return;
    loaded = true;
    const script = document.createElement('script');
    script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async=true;
    script.onload=()=>{
      widget=window.turnstile.render('#booking-challenge',{sitekey:document.body.dataset.turnstile,action:'booking',
        callback:value=>{challenge=value;},'expired-callback':()=>{challenge='';}});
    };
    script.onerror=()=>{loaded=false;result.textContent='Проверка недоступна. Вы можете написать нам на почту.';};
    document.head.append(script);
  });
  booking.addEventListener('input',()=>{requestId='';});
  booking.addEventListener('submit',async event=>{
    event.preventDefault();
    if (submit.disabled) return;
    if (!challenge) {result.textContent='Пройдите проверку перед отправкой.';return;}
    submit.disabled=true;
    try {
      const params = {signal: AbortSignal.timeout(12000)};
      const session = await (await fetch(address,params)).json();
      token=session.token;
      if (!token) throw new Error('Не удалось начать отправку.');
      requestId ||= crypto.randomUUID();
      const fields=Object.fromEntries(new FormData(booking));
      const payload={...fields,token,policyVersion:session.policyVersion,consent:true,turnstileToken:challenge,requestId};
      const response=await fetch(address,{...params,method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const reply=await response.json();
      if (!response.ok || !reply.ok) throw new Error(reply.error || 'Не удалось отправить заявку.');
      booking.reset();
      requestId='';
      result.textContent='Заявка принята почтовым сервисом.';
    }catch(error){result.textContent=error.message+' Можно написать на почту.';}
    finally{submit.disabled=false;challenge='';if(widget!==undefined)window.turnstile.reset(widget);}
  });
}
