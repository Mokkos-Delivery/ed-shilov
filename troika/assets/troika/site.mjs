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
const home = document.body.dataset.page === 'index';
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
const playerClose = document.querySelector('#player-close');
let favourites = new Set();
try {
  const values = JSON.parse(localStorage.getItem('troika-favourites') || '[]');
  if (Array.isArray(values)) favourites = new Set(values);
} catch {}
let playingId = '';
let playingSources = [];
let sourceIndex = 0;
const photoDialog = document.querySelector('#photo-dialog');
const fullPhoto = photoDialog?.querySelector('img');
const photoStatus = document.querySelector('#photo-status');
const photoControls = photoDialog?.querySelector('.photo-controls');
let galleryPhotos = [];
let photoIndex = 0;
fullPhoto?.addEventListener('error', () => {
  if (!photoDialog.open) return;
  fullPhoto.hidden = true;
  photoStatus.hidden = false;
});
photoDialog?.addEventListener('close', () => fullPhoto.removeAttribute('src'));

function showPhoto() {
  const {url, title} = galleryPhotos[photoIndex];
  document.querySelector('#photo-title').textContent = title;
  document.querySelector('#photo-count').textContent = `${photoIndex + 1} из ${galleryPhotos.length}`;
  photoControls.hidden = galleryPhotos.length < 2;
  fullPhoto.alt = title;
  fullPhoto.hidden = false;
  photoStatus.hidden = true;
  fullPhoto.src = url;
}
function movePhoto(step) {
  photoIndex = (photoIndex + step + galleryPhotos.length) % galleryPhotos.length;
  showPhoto();
}
photoControls?.querySelector('#photo-previous').addEventListener('click', () => movePhoto(-1));
photoControls?.querySelector('#photo-next').addEventListener('click', () => movePhoto(1));
photoDialog?.addEventListener('keydown', event => {
  if (galleryPhotos.length < 2 || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  movePhoto(event.key === 'ArrowRight' ? 1 : -1);
});

function openPhoto(event, item) {
  if (!photoDialog?.showModal || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  galleryPhotos = lists.get('photos')
    .map(photo => ({...photo, url: mediaURL(photo.cover || photo.coverUrl)}))
    .filter(photo => photo.url);
  photoIndex = galleryPhotos.findIndex(photo => photo.id === item.id);
  if (photoIndex === -1) return;
  event.preventDefault();
  showPhoto();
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
function streamSources(paths) {
  return [...new Set(paths.map(path => mediaURL(path, 'stream')).filter(Boolean))];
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
    const label = current && running ? 'Пауза' : 'Слушать';
    control.querySelector('.play-label').textContent = label;
    control.setAttribute('aria-label', label + ' · ' + control.dataset.title);
    control.classList.toggle('is-playing', current && running);
    control.closest('.track').classList.toggle('is-current', current);
  }
}
async function startPlayback(message = 'Загрузка…') {
  const source = player.src;
  playerStatus.textContent = message;
  try {
    await player.play();
    if (player.src === source) playerStatus.textContent = '';
  } catch (error) {
    if (error.name !== 'AbortError' && player.src === source && !player.error) {
      playerStatus.textContent = 'Не удалось начать воспроизведение. Попробуйте ещё раз.';
    }
  }
}
function togglePlayback() {
  if (!player.paused && !player.ended) {
    player.pause();
    return;
  }
  if (player.error) {
    sourceIndex = 0;
    player.src = playingSources[sourceIndex];
  }
  for (const video of document.querySelectorAll('video')) video.pause();
  void startPlayback();
}
function play(item, sources, cover) {
  playerPanel.hidden = false;
  if (playingId === item.id) {
    if (player.error) playingSources = sources;
    togglePlayback();
    return;
  }
  playingId = item.id;
  playingSources = sources;
  sourceIndex = 0;
  resetPlaybackMeasurement();
  player.src = sources[sourceIndex];
  document.querySelector('#now-playing').textContent = item.title;
  const artwork = document.querySelector('#player-cover');
  artwork.hidden = !cover;
  if (cover) artwork.src = cover; else artwork.removeAttribute('src');
  updatePlayingState();
  updateTimeline();
  for (const video of document.querySelectorAll('video')) video.pause();
  void startPlayback();
}
function stopPlayback(returnFocus = false) {
  const track = document.getElementById('track-' + playingId);
  playingId = '';
  playingSources = [];
  resetPlaybackMeasurement();
  player.pause();
  player.removeAttribute('src');
  player.load();
  playerStatus.textContent = '';
  playerPanel.hidden = true;
  updatePlayingState();
  if (returnFocus) (track?.querySelector('[data-track-play]') || document.querySelector('#main')).focus();
}
if (player) {
  const cover = document.querySelector('#player-cover');
  cover.addEventListener('error', () => { cover.hidden = true; });
  playerToggle.addEventListener('click', togglePlayback);
  playerClose.addEventListener('click', () => stopPlayback(true));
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
    if (!player.getAttribute('src') || !player.error) return;
    if (sourceIndex + 1 < playingSources.length) {
      player.src = playingSources[++sourceIndex];
      void startPlayback('Пробуем другую версию записи…');
    } else {
      playerStatus.textContent = 'Аудио недоступно. Нажмите «Воспроизвести», чтобы повторить.';
    }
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
  const quality = navigator.connection?.saveData ? ['128','192'] : ['192','128'];
  const sources = streamSources([...quality.map(key => item.qualities?.[key]), item.audio_mp3, item.audio_wav]);
  if (sources.length) {
    const listen = button('', () => play(item, sources, cover), 'button primary track-play');
    listen.dataset.trackPlay = item.id;
    listen.dataset.title = item.title;
    listen.append(decorativeMark('play-mark'), node('span', 'Слушать', 'play-label'));
    controls.append(listen);
  } else controls.append(node('small', 'Аудио пока недоступно.', 'availability'));

  if (home) {
    const open = link('К песне', '/music?track=' + encodeURIComponent(item.id));
    open.setAttribute('aria-label', 'К песне · ' + item.title);
    open.append(decorativeMark('arrow-mark'));
    controls.append(open);
  } else {
    const original = mediaURL(item.audio_mp3,'download') || mediaURL(item.audio_wav,'download');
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
  const sources = streamSources([item.video720pUrl, item.video1080pUrl, item.videoUrl, item.url]);
  const copy = node('div','','media-copy');
  copy.append(node('h3',item.title));
  if (kind === 'news') {
    const excerpt = typeof item.excerpt === 'string' ? item.excerpt.trim() : '';
    if (excerpt) copy.append(node('p', excerpt));
    const date = /^\d{4}-\d{2}-\d{2}$/.test(item.date || '') ? Date.parse(item.date) : NaN;
    if (Number.isFinite(date)) {
      const label = new Intl.DateTimeFormat('ru', {dateStyle: 'long', timeZone: 'UTC'}).format(date);
      const time = node('time', label, 'news-date');
      time.dateTime = item.date;
      copy.prepend(time);
    }
    if (typeof item.content === 'string' && item.content.trim()) {
      const content = node('template');
      content.innerHTML = item.content;
      const paragraphs = [...content.content.querySelectorAll('p')]
        .map(el => el.textContent.trim()).filter(Boolean);
      if (paragraphs.length && (paragraphs.length > 1 || paragraphs[0] !== excerpt)) {
        const details = node('details', '', 'news-body');
        details.append(node('summary', 'Читать полностью'), ...paragraphs.map(text => node('p', text)));
        copy.append(details);
      }
    }
  }
  if (cover || (kind === 'videos' && sources.length)) {
    const frame = node('div','','media-frame');
    const photo = cover ? image(cover,kind==='photos' ? item.title : '') : null;
    if (photo) {
      photo.addEventListener('error',()=>photo.remove(),{once:true});
      if (kind === 'photos') {
        const preview = link('', cover, 'photo-open');
        preview.setAttribute('aria-label', 'Открыть фото · ' + item.title);
        preview.append(photo, node('span', 'Увеличить', 'photo-expand'));
        preview.addEventListener('click', event => openPhoto(event, item));
        frame.append(preview);
      } else {
        frame.append(photo);
      }
    }
    if (kind === 'videos' && sources.length) {
      const status=node('p');
      status.setAttribute('role','status');
      const open=button('',()=>{
        const video=node('video');
        video.controls=true;
        video.playsInline=true;
        video.setAttribute('aria-label', item.title);
        if (cover) video.poster=cover;
        player?.pause();
        for (const other of document.querySelectorAll('video')) other.pause();
        let attempt = 0;
        const start = () => {
          const source = sources[attempt];
          video.src = source;
          status.textContent = attempt ? 'Пробуем другую версию видео…' : 'Загрузка видео…';
          video.play().catch(error => {
            if (error.name !== 'AbortError' && !video.error && video.src === source && video.isConnected) {
              status.textContent = 'Нажмите «Воспроизвести» в плеере.';
            }
          });
        };
        video.addEventListener('playing', () => { status.textContent = ''; });
        video.addEventListener('error', () => {
          if (!video.isConnected || !video.error) return;
          attempt++;
          if (attempt < sources.length) {
            start();
            return;
          }
          status.textContent = 'Видео недоступно. Нажмите кнопку воспроизведения, чтобы повторить.';
          frame.replaceChildren(...(photo ? [photo, open] : [open]));
          open.focus();
        });
        frame.replaceChildren(video);
        video.focus();
        start();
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
function showMessage(container,text,action,actionLabel = 'Повторить') {
  container.setAttribute('aria-busy','false');
  const message=node('div','','catalogue-message');
  message.append(node('p',text));
  if (action) message.append(button(actionLabel,action));
  container.replaceChildren(message);
}
function normalise(text) {
  return text.trim().toLocaleLowerCase('ru').replaceAll('ё','е');
}
function clearFilters() {
  const search = document.querySelector('#search');
  const saved = document.querySelector('#favourites');
  if (search) search.value = '';
  if (saved) saved.checked = false;
  if (direction) {
    const url = new URL(location.href);
    url.searchParams.delete('direction');
    history.pushState(null, '', url);
  }
  syncDirection();
  search?.focus();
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
    if (home) {
      const featured = items.filter(item => item.featured);
      items = (featured.length ? featured : items).slice(0,4);
    }
  }
  if (kind === 'videos' && home) items = items.slice(0,2);
  writeCount(kind,items.length);
  if (!items.length) {
    const message = query || direction ? 'Материалы не найдены.'
      : onlyFavourites ? 'В избранном пока нет песен.' : 'Пока нет опубликованных материалов.';
    const filtered = query || direction || onlyFavourites;
    showMessage(container, message, filtered ? clearFilters : null, 'Сбросить фильтры');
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
  if (kind === 'tracks' && !home && !jumped && params.get('track')) {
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
        const items = data.items.filter(item => item.published === true && typeof item.id === 'string' && typeof item.title === 'string');
        const version = JSON.stringify(items);
        if (version === revisions.get(kind)) return;
        revisions.set(kind, version);
        lists.set(kind, items);
        if (kind === 'tracks' && playingId && !items.some(item => item.id === playingId)) stopPlayback();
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
function resetPlaybackMeasurement() {
  lastTrack = playingId;
  seconds = 0;
  previous = 0;
  sentPlay = false;
}
player?.addEventListener('timeupdate', () => {
  if (lastTrack !== playingId) resetPlaybackMeasurement();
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
  let challenge = '', widget, loading = false, lastRequest = null;
  const result = document.querySelector('#booking-result');
  const challengeBox = document.querySelector('#booking-challenge');
  const submit = booking.querySelector('button');
  const fields = booking.querySelector('fieldset');
  const address = worker + '/api/applications';
  function bookingStatus(state, text) {
    booking.dataset.result = state;
    result.textContent = text;
  }
  function challengeError() {
    challenge = '';
    bookingStatus('error', 'Проверка недоступна. Вы можете написать нам на почту.');
  }
  booking.addEventListener('focusin', () => {
    if (loading || widget !== undefined) return;
    loading = true;
    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.onload = () => {
      loading = false;
      try {
        widget = window.turnstile.render(challengeBox, {
          sitekey: document.body.dataset.turnstile,
          action: 'booking',
          size: challengeBox.clientWidth < 300 ? 'compact' : 'normal',
          callback: value => {
            challenge = value;
            if (booking.dataset.result === 'verification') bookingStatus('', '');
          },
          'expired-callback': () => { challenge = ''; },
          'error-callback': challengeError
        });
      } catch {
        challengeError();
      }
    };
    script.onerror = () => { loading = false; challengeError(); script.remove(); };
    document.head.append(script);
  });
  booking.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    if (!challenge) {
      bookingStatus('verification', 'Пройдите проверку перед отправкой.');
      return;
    }
    const values = {phone: '', ...Object.fromEntries(new FormData(booking))};
    const signature = JSON.stringify(values);
    if (lastRequest?.signature !== signature) lastRequest = {signature, id: crypto.randomUUID()};
    const turnstileToken = challenge;
    fields.disabled = submit.disabled = true;
    bookingStatus('pending', 'Отправляем заявку…');
    try {
      const sessionResponse = await fetch(address, {signal: AbortSignal.timeout(10000)});
      const {token, policyVersion, error} = await sessionResponse.json();
      if (!sessionResponse.ok || !token) throw new Error(error || 'Не удалось начать отправку.');
      const payload = {...values, token, policyVersion, consent: true, turnstileToken, requestId: lastRequest.id};
      const response = await fetch(address, {
        method: 'POST',
        signal: AbortSignal.timeout(24000),
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(payload)
      });
      const reply = await response.json();
      if (!response.ok || !reply.ok) throw new Error(reply.error || 'Не удалось отправить заявку.');
      booking.reset();
      lastRequest = null;
      const reference = reply.reference ? ' Номер заявки ' + reply.reference + '.' : '';
      bookingStatus('success', 'Заявка принята почтовым сервисом.' + reference);
    } catch (error) {
      const message = error instanceof TypeError || error.name === 'TimeoutError'
        ? 'Сервис не ответил. Повторите отправку той же заявки или напишите на почту.'
        : error.message;
      bookingStatus('error', message);
    } finally {
      fields.disabled = submit.disabled = false;
      challenge = '';
      if (widget !== undefined) window.turnstile.reset(widget);
    }
  });
}
