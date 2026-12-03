const menu = document.querySelector('.menu');
const nav = document.querySelector('#nav');
function setMenu(open) {
  nav.classList.toggle('open', open);
  menu.setAttribute('aria-expanded', String(open));
}
menu.addEventListener('click', () => setMenu(menu.getAttribute('aria-expanded') !== 'true'));
nav.addEventListener('click', event => { if (event.target.closest('a')) setMenu(false); });
matchMedia('(max-width:850px)').addEventListener('change', () => setMenu(false));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    setMenu(false);
    menu.focus();
  }
});

const revealObserver = typeof IntersectionObserver === 'function'
  ? new IntersectionObserver((entries, observer) => {
    for (const {isIntersecting, target} of entries) {
      if (!isIntersecting && target.isConnected) continue;
      if (isIntersecting) target.classList.add('reveal-in');
      observer.unobserve(target);
    }
  }, {threshold: .09})
  : null;
for (const section of document.querySelectorAll('[data-reveal]')) revealObserver?.observe(section);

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
const directionLinks = document.querySelectorAll('[data-direction]');
let direction = '';
const containers = Array.from(document.querySelectorAll('[data-catalogue]'));
const lists = new Map();
const revisions = new Map();
const animatedCatalogues = new WeakSet();
const player = document.querySelector('#audio');
const playerPanel = player?.closest('.sticky-player');
const playerToggle = document.querySelector('#player-toggle');
const playerSeek = document.querySelector('#player-seek');
const playerTime = document.querySelector('#player-time');
const playerStatus = document.querySelector('#player-status');
let favourites = new Set();
try {
  const values = JSON.parse(localStorage.getItem('troika-favourites') || '[]');
  if (Array.isArray(values)) favourites = new Set(values);
} catch {}
let playingId = '';
const photoDialog = document.querySelector('#photo-dialog');
const fullPhoto = photoDialog?.querySelector('img');
const photoStatus = document.querySelector('#photo-status');
fullPhoto?.addEventListener('error', () => {
  if (!photoDialog.open) return;
  fullPhoto.hidden = true;
  photoStatus.hidden = false;
});
photoDialog?.addEventListener('close', () => fullPhoto.removeAttribute('src'));

function openPhoto(event, url, title) {
  if (!photoDialog?.showModal || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  document.querySelector('#photo-title').textContent = title;
  fullPhoto.alt = title;
  fullPhoto.hidden = false;
  photoStatus.hidden = true;
  fullPhoto.src = url;
  photoDialog.showModal();
}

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
function link(text, href, classes = 'button outlined') {
  const control = node('a', text, classes);
  control.href = href;
  return control;
}
function button(text, action, classes = 'button outlined') {
  const control = node('button', text, classes);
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
function decorativeMark(classes) {
  const mark = node('span', '', classes);
  mark.setAttribute('aria-hidden', 'true');
  return mark;
}
function timeLabel(seconds) {
  if (!Number.isFinite(seconds)) return '—';
  const time = Math.max(0, Math.floor(seconds));
  return Math.floor(time / 60) + ':' + String(time % 60).padStart(2,'0');
}
function updateTimeline() {
  const duration = player.duration;
  const canSeek = Number.isFinite(duration) && duration > 0;
  playerSeek.disabled = !canSeek;
  playerSeek.max = canSeek ? duration : 1;
  playerSeek.value = canSeek ? player.currentTime : 0;
  playerSeek.setAttribute('aria-valuetext', timeLabel(player.currentTime) + ' из ' + timeLabel(duration));
  playerTime.textContent = timeLabel(player.currentTime) + ' / ' + timeLabel(duration);
}
function updatePlayingState() {
  if (!player) return;
  const running = !player.paused && !player.ended;
  const text = running ? 'Пауза' : 'Воспроизвести';
  playerPanel.classList.toggle('is-playing', running);
  playerToggle.classList.toggle('is-playing', running);
  playerToggle.setAttribute('aria-label', text);
  for (const control of document.querySelectorAll('[data-track-play]')) {
    const current = control.dataset.trackPlay === playingId;
    control.textContent = current && running ? 'Пауза' : 'Слушать';
    control.setAttribute('aria-label', control.textContent + ' · ' + control.dataset.title);
    control.closest('.track').classList.toggle('is-current', current);
  }
}
async function startPlayback() {
  const source = player.src;
  playerStatus.textContent = 'Загрузка…';
  try {
    await player.play();
    if (player.src === source) playerStatus.textContent = '';
  } catch (error) {
    if (error.name !== 'AbortError' && player.src === source) {
      playerStatus.textContent = 'Не удалось начать воспроизведение. Попробуйте ещё раз.';
    }
  }
}
function play(item, url, cover) {
  playerPanel.hidden = false;
  if (playingId === item.id && player.src === url) {
    if (player.paused || player.ended) void startPlayback();
    else player.pause();
    return;
  }
  playingId = item.id;
  player.src = url;
  document.querySelector('#now-playing').textContent = item.title;
  const artwork = document.querySelector('#player-cover');
  artwork.hidden = !cover;
  if (cover) artwork.src = cover; else artwork.removeAttribute('src');
  updatePlayingState();
  updateTimeline();
  void startPlayback();
}
if (player) {
  const cover = document.querySelector('#player-cover');
  cover.addEventListener('error', () => { cover.hidden = true; });
  playerToggle.addEventListener('click', () => {
    if (player.paused || player.ended) void startPlayback();
    else player.pause();
  });
  playerSeek.addEventListener('input', () => {
    if (!playerSeek.disabled) player.currentTime = Number(playerSeek.value);
  });
  for (const type of ['loadedmetadata','durationchange','timeupdate','emptied']) {
    player.addEventListener(type, updateTimeline);
  }
  for (const type of ['play','pause','ended','emptied','error']) {
    player.addEventListener(type, updatePlayingState);
  }
  player.addEventListener('waiting', () => { playerStatus.textContent = 'Буферизация…'; });
  player.addEventListener('playing', () => { playerStatus.textContent = ''; });
  player.addEventListener('pause', () => { playerStatus.textContent = ''; });
  player.addEventListener('error', () => {
    if (player.getAttribute('src')) playerStatus.textContent = 'Аудио недоступно. Попробуйте ещё раз.';
  });
}

function trackCard(item) {
  const card = node('article', '', 'card track');
  card.id = 'track-' + item.id;
  const cover = mediaURL(item.cover);
  const art = node('div', '', 'track-art');
  if (cover) {
    const photo = image(cover);
    photo.addEventListener('error', () => photo.remove(), {once:true});
    art.append(photo);
  }
  const copy = node('div', '', 'track-copy');
  copy.append(node('h3', item.title));
  if (Object.hasOwn(directions, item.direction)) copy.append(node('small', directions[item.direction]));

  const controls = node('div', '', 'track-actions');
  if (!player) {
    const open = link('К песне', '/music?track=' + encodeURIComponent(item.id));
    open.setAttribute('aria-label', 'К песне · ' + item.title);
    open.append(decorativeMark('arrow-mark'));
    controls.append(open);
  } else {
    const quality = navigator.connection?.saveData ? ['128','192'] : ['192','128'];
    const original = mediaURL(item.audio_mp3,'download') || mediaURL(item.audio_wav,'download');
    const url = quality.map(key=>mediaURL(item.qualities?.[key],'stream')).find(Boolean)
      || mediaURL(item.audio_mp3,'stream') || mediaURL(item.audio_wav,'stream');
    if (url) {
      const listen = button('Слушать', () => play(item,url,cover), 'button');
      listen.dataset.trackPlay = item.id;
      listen.dataset.title = item.title;
      controls.append(listen);
    } else controls.append(node('small', 'Аудио пока недоступно.', 'availability'));

    const toggle = () => {
      if (favourites.has(item.id)) favourites.delete(item.id);
      else favourites.add(item.id);
      try { localStorage.setItem('troika-favourites',JSON.stringify([...favourites])); } catch {}
      if (document.querySelector('#favourites').checked) {
        render(document.querySelector('[data-catalogue="tracks"]'));
        document.querySelector('#favourites').focus();
      } else refreshFavourite();
    };
    const favourite = button('',toggle,'button outlined favourite-button');
    favourite.setAttribute('aria-label','Избранное · '+item.title);
    function refreshFavourite() {
      const saved = favourites.has(item.id);
      favourite.textContent = saved ? '♥' : '♡';
      favourite.setAttribute('aria-pressed',String(saved));
    }
    refreshFavourite();
    controls.append(favourite);
    if (original) {
      const download = link('Скачать',original);
      download.setAttribute('aria-label','Скачать · '+item.title);
      download.addEventListener('click',()=>analytics('track_download',item.id));
      controls.append(download);
    }
    const share = button('Ссылка',async ()=>{
      const url = new URL('/music?track='+encodeURIComponent(item.id),location.origin);
      try {
        await navigator.clipboard.writeText(url);
        share.textContent = 'Скопировано';
        setTimeout(()=>{ share.textContent = 'Ссылка'; },1800);
      } catch { location.href=url.href; }
    },'button outlined share-button');
    share.setAttribute('aria-label','Скопировать ссылку · '+item.title);
    controls.append(share);
  }
  card.append(art,copy,controls);
  return card;
}
function otherCard(kind,item) {
  const card = node('article', '', 'card media-card');
  const cover = mediaURL(item.cover || item.coverUrl);
  const url = [item.video720pUrl,item.video1080pUrl,item.videoUrl,item.url]
    .map(value=>mediaURL(value,'stream')).find(Boolean);
  const copy = node('div','','media-copy');
  copy.append(node('h3',item.title));
  if (kind==='news' && item.excerpt) copy.append(node('p',item.excerpt));
  if (cover || (kind==='videos' && url)) {
    const frame = node('div','','media-frame');
    const photo = cover ? image(cover,kind==='photos' ? item.title : '') : null;
    if (photo) {
      photo.addEventListener('error',()=>photo.remove(),{once:true});
      if (kind === 'photos') {
        const preview = link('', cover, 'photo-open');
        preview.setAttribute('aria-label', 'Открыть фото · ' + item.title);
        preview.append(photo, node('span', 'Увеличить', 'photo-expand'));
        preview.addEventListener('click', event => openPhoto(event, cover, item.title));
        frame.append(preview);
      } else {
        frame.append(photo);
      }
    }
    if (kind==='videos' && url) {
      const status=node('p');
      status.setAttribute('role','status');
      const open=button('',()=>{
        const video=node('video');
        video.controls=true;
        video.playsInline=true;
        if (cover) video.poster=cover;
        player?.pause();
        for (const other of document.querySelectorAll('video')) other.pause();
        status.textContent='';
        const failed=()=>{
          if (!frame.contains(video)) return;
          status.textContent='Видео не загрузилось. Попробуйте ещё раз.';
          frame.replaceChildren(...(photo?[photo,open]:[open]));
          open.focus();
        };
        video.addEventListener('error',failed,{once:true});
        video.src=url;
        frame.replaceChildren(video);
        video.focus();
        video.play().catch(error=>{if (error.name!=='AbortError') {
          if (video.error) failed(); else status.textContent='Нажмите «Воспроизвести» в плеере.';
        }});
      },'video-open');
      open.setAttribute('aria-label','Смотреть · '+item.title);
      const circle = decorativeMark('video-play');
      circle.append(decorativeMark('play-mark'));
      open.append(circle);
      frame.append(open);
      copy.append(status);
    }
    card.append(frame);
  }
  card.append(copy);
  return card;
}
const count = document.querySelector('#catalogue-count');
const plurals = new Intl.PluralRules('ru');
function writeCount(kind,size) {
  if (!count) return;
  const labels=kind==='tracks' ? {one:'песня',few:'песни',many:'песен'} : {one:'видео',few:'видео',many:'видео'};
  count.textContent=size+' '+(labels[plurals.select(size)]||labels.many);
}
function showMessage(container,text,action) {
  container.setAttribute('aria-busy','false');
  const message=node('div','','catalogue-message');
  message.append(node('p',text));
  if (action) message.append(button('Повторить',action));
  container.replaceChildren(message);
}
function normalise(text) {
  return text.trim().toLocaleLowerCase('ru').replaceAll('ё','е');
}
let jumped = false;
function render(container) {
  const kind = container.dataset.catalogue;
  if (!lists.has(kind)) return;
  const query = normalise(document.querySelector('#search')?.value || '');
  let items = lists.get(kind).filter(item => normalise(item.title).includes(query));
  const onlyFavourites = document.querySelector('#favourites')?.checked;
  if (kind === 'tracks') {
    if (direction) items = items.filter(item => item.direction === direction);
    if (onlyFavourites) items = items.filter(item => favourites.has(item.id));
    if (document.querySelector('#sort')?.value === 'title') items.sort((a,b)=>a.title.localeCompare(b.title,'ru'));
    if (!player) {
      const featured = items.filter(item => item.featured);
      items = (featured.length ? featured : items).slice(0,4);
    }
  }
  if (kind === 'videos' && document.body.dataset.page === 'index') items = items.slice(0,2);
  writeCount(kind,items.length);
  if (!items.length) {
    const message = query || direction ? 'Материалы не найдены.'
      : onlyFavourites ? 'В избранном пока нет песен.' : 'Пока нет опубликованных материалов.';
    showMessage(container,message);
    return;
  }
  container.setAttribute('aria-busy','false');
  const cards = items.map(item => kind === 'tracks' ? trackCard(item) : otherCard(kind, item));
  container.replaceChildren(...cards);
  if (revealObserver && !animatedCatalogues.has(container)) {
    animatedCatalogues.add(container);
    for (const card of cards.slice(0, 10)) revealObserver.observe(card);
  }
  if (player) updatePlayingState();
  if (player && !jumped && params.get('track')) {
    const selected = document.getElementById('track-' + params.get('track'));
    if (selected) {
      selected.classList.add('highlighted');
      selected.scrollIntoView({block:'center'});
      jumped=true;
    }
  }
}
let pending = false;
async function refresh() {
  if (pending || document.hidden || !containers.length) return;
  if (!worker) {
    for (const container of containers) showMessage(container,'Материалы сейчас недоступны.');
    return;
  }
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
          player.pause();
          player.removeAttribute('src');
          player.load();
          playingId = '';
          playerPanel.hidden = true;
        }
        render(container);
      } catch {
        if (!lists.has(kind)) showMessage(container,'Не удалось загрузить каталог.',refresh);
      }
    }));
  } finally { pending = false; }
}
function syncDirection() {
  const value = new URLSearchParams(location.search).get('direction');
  direction = Object.hasOwn(directions, value) ? value : '';
  for (const control of directionLinks) {
    if (control.dataset.direction === direction) control.setAttribute('aria-current', 'true');
    else control.removeAttribute('aria-current');
  }
  containers.forEach(render);
}
if (directionLinks.length) {
  for (const control of directionLinks) {
    control.addEventListener('click', event => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (control.dataset.direction === direction) return;
      const url = new URL(location.href);
      if (control.dataset.direction) url.searchParams.set('direction', control.dataset.direction);
      else url.searchParams.delete('direction');
      history.pushState(null, '', url);
      syncDirection();
    });
  }
  window.addEventListener('popstate', syncDirection);
  setInterval(refresh, 15000);
  syncDirection();
}
for (const input of document.querySelectorAll('#search,#sort,#favourites')) {
  input.addEventListener('input', () => containers.forEach(render));
}
refresh();
document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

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
  const challengeBox = document.querySelector('#booking-challenge');
  const submit = booking.querySelector('button');
  const address = worker+'/api/applications';
  booking.addEventListener('focusin', () => {
    if (loaded) return;
    loaded = true;
    const script = document.createElement('script');
    script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async=true;
    script.onload=()=>{
      widget=window.turnstile.render(challengeBox,{sitekey:document.body.dataset.turnstile,action:'booking',
        size:challengeBox.clientWidth < 300 ? 'compact' : 'normal',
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
