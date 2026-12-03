"""Responsive pages, release visibility, playback controls and the free note game."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from pathlib import Path
import json
import math
import re
import struct
import subprocess
from threading import Thread
from urllib.parse import urlsplit
from uuid import uuid4
import wave

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public-troika'
OUT = ROOT / 'build' / 'troika-review'
OUT.mkdir(parents=True, exist_ok=True)


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(PUBLIC), **kwargs)

    def translate_path(self, request_path):
        file = Path(super().translate_path(request_path))
        if not file.suffix and file.with_suffix('.html').exists():
            return str(file.with_suffix('.html'))
        return str(file)

    def log_message(self, *args):
        pass


def audio_fixture():
    stream = BytesIO()
    with wave.open(stream, 'wb') as clip:
        clip.setparams((1, 2, 8000, 0, 'NONE', 'not compressed'))
        clip.writeframes(b''.join(
            struct.pack('<h', int(1200 * math.sin(2 * math.pi * 220 * sample / 8000)))
            for sample in range(8 * 8000)
        ))
    return stream.getvalue()


def video_fixture():
    return subprocess.check_output([
        'ffmpeg', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi',
        '-i', 'color=c=0x3A261D:s=320x180:r=24:d=2', '-c:v', 'libvpx-vp9', '-an',
        '-f', 'webm', 'pipe:1'
    ])


def serve_media(route, content, mime, base_headers):
    byte_range = route.request.headers.get('range', '')
    match = re.fullmatch(r'bytes=(\d+)-(\d*)', byte_range)
    headers = {**base_headers, 'Accept-Ranges': 'bytes'}
    if match:
        start = int(match.group(1))
        end = min(int(match.group(2) or len(content) - 1), len(content) - 1)
        headers['Content-Range'] = f'bytes {start}-{end}/{len(content)}'
        route.fulfill(status=206, body=content[start:end + 1], headers=headers, content_type=mime)
    else:
        route.fulfill(body=content, headers=headers, content_type=mime)


def assert_no_overflow(page, path, widths):
    for width in widths:
        page.set_viewport_size({'width': width, 'height': 844 if width < 700 else 1080})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (path, width)


server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
Thread(target=server.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}'
worker = 'https://troika.fixture.test'
tracks = [
    {'id': 'one', 'title': 'Казачья песня', 'direction': 'cossack', 'published': True,
     'cover': '/troika/media/fixture-cover-one/cossack.webp',
     'audio_mp3': '/troika/media/fixture-audio-one/example.wav',
     'qualities': {'192': '/troika/media/fixture-missing-audio/unavailable.wav'}},
    {'id': 'two', 'title': 'Другая песня', 'direction': 'facets', 'published': True,
     'cover': '/troika/media/fixture-cover-two/facets.webp',
     'audio_mp3': '/troika/media/fixture-audio-two/example.wav'},
]
videos = [
    {'id': 'film', 'title': 'Запись выступления', 'published': True,
     'cover': '/troika/media/fixture-cover-video/hero-small.webp',
     'video720pUrl': '/troika/media/fixture-missing-video/unavailable.webm',
     'video1080pUrl': '/troika/media/fixture-video-one/performance.webm'},
]
photos = [
    {'id': 'still', 'title': 'Иллюстрация для галереи', 'published': True,
     'cover': '/troika/media/fixture-cover-photo/hero-small.webp'},
    {'id': 'still-two', 'title': 'Вторая иллюстрация', 'published': True,
     'cover': '/troika/media/fixture-cover-photo/facets.webp'},
]
news = [
    {'id': 'announcement', 'title': 'Новость группы', 'date': '2026-12-03', 'published': True,
     'excerpt': 'Краткое сообщение.', 'content': '<p>Подробности концертной программы.</p>'},
]
views = []
booking_requests = []
game_shop = {'enabled': False, 'status': 'pending'}
wav = audio_fixture()
webm = video_fixture()
widths = [320, 390, 430, 768, 1366, 1600, 1920, 2560]
review_desktop = {'width': 1440, 'height': 1000}
review_mobile = {'width': 390, 'height': 844}
headers = {
    'Access-Control-Allow-Origin': base,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Range',
}

try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        context = browser.new_context(viewport=review_desktop, reduced_motion='reduce', locale='ru-RU')

        def route(request_route):
            request = request_route.request
            url = request.url
            if url.startswith(base) and request.resource_type == 'document':
                response = request_route.fetch()
                page_html = response.text().replace('data-worker=""', f'data-worker="{worker}"')
                if urlsplit(url).path == '/contacts':
                    page_html = page_html.replace('data-turnstile=""', 'data-turnstile="fixture"')
                request_route.fulfill(response=response, body=page_html)
            elif url.startswith(worker):
                parts = urlsplit(url)
                if request.method == 'OPTIONS':
                    request_route.fulfill(status=204, headers=headers)
                    return
                if parts.path == '/api/applications':
                    if request.method == 'GET':
                        data = {'token': 'fixture-form-token', 'policyVersion': 'test'}
                    else:
                        booking_requests.append(request.post_data_json)
                        if len(booking_requests) == 1:
                            request_route.fulfill(status=503, headers=headers, json={'error': 'Почта временно недоступна.'})
                            return
                        data = {'ok': True, 'reference': 'ES-FIXTURE'}
                elif parts.path.endswith('/analytics'):
                    views.append(request.post_data)
                    data = {'ok': True}
                elif parts.path.endswith('/game/shop'):
                    data = {'ok': True, 'enabled': game_shop['enabled'], 'amount': '300.00', 'test': True}
                elif parts.path.endswith('/game/order'):
                    assert request.headers.get('authorization', '').startswith('Bearer ')
                    data = {'ok': True, 'status': game_shop['status']}
                    if game_shop['status'] == 'pending':
                        data['confirmationURL'] = 'https://yookassa.ru/checkout/test-order'
                    elif game_shop['status'] == 'paid':
                        data['lessons'] = [{'title': 'Интервалы', 'mode': 'interval', 'notes': [4, 7], 'wave': 'sine'}]
                elif parts.path.startswith('/troika/media/'):
                    name = parts.path.rsplit('/', 1)[-1]
                    if name.startswith('unavailable.'):
                        request_route.fulfill(status=404, headers=headers)
                    elif name == 'example.wav':
                        serve_media(request_route, wav, 'audio/wav', headers)
                    elif name == 'performance.webm':
                        serve_media(request_route, webm, 'video/webm', headers)
                    else:
                        request_route.fulfill(path=PUBLIC / 'assets' / 'troika' / name, headers=headers, content_type='image/webp')
                    return
                else:
                    catalogue = {'kind=tracks': tracks, 'kind=videos': videos, 'kind=photos': photos, 'kind=news': news}
                    items = catalogue.get(parts.query, [])
                    data = {'ok': True, 'seeded': True, 'items': items}
                request_route.fulfill(json=data, headers=headers)
            elif url.startswith('https://challenges.cloudflare.com/turnstile/v0/api.js?'):
                request_route.fulfill(content_type='application/javascript', body="""
                    window.turnstile = {
                        render(target, options) {
                            target.dataset.fixtureSize = options.size;
                            this.ready = options.callback;
                            this.ready('fixture-challenge');
                            return 0;
                        },
                        reset() { this.ready('fixture-challenge'); }
                    };
                """)
            elif url.startswith(base):
                request_route.continue_()
            else:
                request_route.abort()

        context.route('**/*', route)
        page = context.new_page()
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))

        page.goto(base + '/')
        expect(page.get_by_role('heading', name='ТРОiКА РОК', exact=True)).to_be_visible()
        expect(page.get_by_text('Музыка остаётся в душе', exact=True)).to_be_visible()
        page.wait_for_function("document.querySelector('.hero-art img').naturalWidth > 0")
        logo = page.locator('.bar > .brand')
        box = logo.bounding_box()
        assert abs(box['x'] + box['width'] / 2 - review_desktop['width'] / 2) < 2
        first_tile = page.get_by_role('link', name='Казачьи песни')
        second_tile = page.get_by_role('link', name='Другие грани')
        assert abs(first_tile.bounding_box()['y'] - second_tile.bounding_box()['y']) < 2
        for tile in (first_tile, second_tile):
            expect(tile.locator('img')).to_have_css('object-fit', 'contain')
            assert tile.locator('img').bounding_box()['y'] < tile.locator('.direction-caption').bounding_box()['y']
        expect(page.get_by_role('link', name='Слушать', exact=True)).to_have_attribute('href', '/music')
        expect(page.get_by_role('link', name='Смотреть', exact=True)).to_have_attribute('href', '/video')
        banner = page.locator('.artist-banner')
        expect(banner).to_have_attribute('href', 'https://eduardshilov.com/')
        expect(banner).to_have_accessible_name('Эдуард Шилов Перейти на сайт')
        expect(banner.get_by_role('heading', name='Эдуард Шилов')).to_be_visible()
        portrait = banner.locator('img')
        expect(page.locator('.artist-light')).to_have_css('animation-name', 'none')
        assert page.locator('.hero-art').bounding_box()['x'] == 0
        expect(page.get_by_role('heading', name='Казачья песня')).to_be_visible()
        page.evaluate('document.fonts.ready')
        page.screenshot(path=str(OUT / 'desktop.png'), animations='disabled')
        page.set_viewport_size({'width':1920,'height':1080})
        page.screenshot(path=str(OUT / 'wide.png'), animations='disabled')
        page.locator('.directions').scroll_into_view_if_needed()
        page.wait_for_function("Array.from(document.querySelectorAll('.direction-art')).every(img => img.naturalWidth === 800)")
        page.locator('.directions').screenshot(path=str(OUT / 'directions.jpg'), animations='disabled', quality=89)
        banner.scroll_into_view_if_needed()
        page.wait_for_function("document.querySelector('.artist-art img').naturalWidth === 1440")
        banner.screenshot(path=str(OUT / 'banner.png'), animations='disabled')
        page.set_viewport_size(review_desktop)
        page.locator('.home-callouts').scroll_into_view_if_needed()
        page.wait_for_function("Array.from(document.querySelectorAll('.feature-art img')).every(img => img.naturalWidth > 0)")
        page.evaluate('window.scrollTo(0,0)')
        page.screenshot(path=str(OUT / 'home.jpg'), full_page=True, animations='disabled', quality=88)
        assert_no_overflow(page, '/', widths)
        page.set_viewport_size(review_mobile)
        page.wait_for_function("document.querySelector('.hero-art img').currentSrc.includes('evening-mobile.webp')")
        assert first_tile.bounding_box()['y'] < second_tile.bounding_box()['y'] < banner.bounding_box()['y']
        page.locator('.game-callout').scroll_into_view_if_needed()
        page.wait_for_function("document.querySelector('.game-callout-art img').naturalWidth > 0")
        banner.scroll_into_view_if_needed()
        page.wait_for_function("document.querySelector('.artist-art img').naturalWidth === 680")
        banner.screenshot(path=str(OUT / 'banner-mobile.jpg'), animations='disabled', quality=88)
        page.evaluate("window.scrollTo(0,0)")
        assert page.locator('.skip-link').evaluate("(link) => getComputedStyle(link).clipPath") == 'inset(50%)'
        page.screenshot(path=str(OUT / 'mobile.png'), full_page=True, animations='disabled')
        menu = page.get_by_role('button', name='Меню')
        menu.click()
        expect(page.locator('#nav').get_by_role('link', name='О проекте')).to_be_visible()
        page.keyboard.press('Escape')
        expect(menu).to_have_attribute('aria-expanded', 'false')
        expect(menu).to_be_focused()

        page.emulate_media(reduced_motion='no-preference')
        banner.focus()
        expect(banner).to_be_focused()
        expect(banner).to_have_css('animation-name', 'rise-in')
        expect(page.locator('.artist-light')).to_have_css('animation-name', 'pass-light')
        page.emulate_media(reduced_motion='reduce')
        expect(portrait).to_have_css('transform', 'none')

        home_listen = page.get_by_role('button', name='Слушать · Казачья песня')
        home_listen.click()
        expect(page.locator('#now-playing')).to_have_text('Казачья песня')
        page.wait_for_function("""
            document.querySelector('#audio').currentSrc.includes('example.wav') &&
            document.querySelector('#audio').readyState >= 2
        """)
        page.get_by_role('button', name='Закрыть плеер').click()
        expect(page.get_by_role('region', name='Аудиоплеер')).to_be_hidden()
        expect(home_listen).to_be_focused()

        page.get_by_role('link', name='Казачьи песни').click()
        cossack = page.get_by_role('link', name='Казачьи песни')
        all_directions = page.get_by_role('link', name='Все направления')
        expect(cossack).to_have_attribute('aria-current', 'true')
        expect(page.get_by_role('heading', name='Казачья песня')).to_be_visible()
        expect(page.get_by_role('heading', name='Другая песня')).to_have_count(0)
        tracks.insert(0, {'id': 'new', 'title': 'Новый релиз', 'direction': 'cossack', 'published': True})
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        expect(page.get_by_role('heading', name='Новый релиз')).to_be_visible()

        search = page.get_by_role('searchbox', name='Поиск')
        search.fill('нет такого названия')
        page.get_by_role('button', name='Сбросить фильтры').click()
        expect(search).to_have_value('')
        cossack.click()
        search.fill('казачья')
        expect(page.locator('#catalogue-count')).to_have_text('1 песня')
        favourite = page.get_by_role('button', name='Избранное · Казачья песня')
        favourite.click()
        expect(favourite).to_have_attribute('aria-pressed', 'true')
        page.get_by_role('button', name='Слушать · Казачья песня').click()
        expect(page.get_by_role('region', name='Аудиоплеер')).to_be_visible()
        expect(page.locator('#now-playing')).to_have_text('Казачья песня')
        toggle = page.locator('#player-toggle')
        expect(toggle).to_have_attribute('aria-label', 'Пауза')
        page.emulate_media(reduced_motion='no-preference')
        signal = page.locator('.player-signal span').first
        expect(signal).to_have_css('animation-name', 'signal')
        seek = page.locator('#player-seek')
        expect(seek).to_be_enabled()
        toggle.click()
        expect(toggle).to_have_attribute('aria-label', 'Воспроизвести')
        expect(signal).to_have_css('animation-name', 'none')
        page.emulate_media(reduced_motion='reduce')
        seek.fill('4')
        page.wait_for_function(
            "Math.abs(document.querySelector('#audio').currentTime - 4) < 0.2",
            timeout=3500
        )
        expect(page.locator('#player-time')).to_have_text('0:04 / 0:08')
        assert not views

        search.fill('')
        all_directions.click()
        expect(all_directions).to_have_attribute('aria-current', 'true')
        assert urlsplit(page.url).query == ''
        expect(page.get_by_role('heading', name='Другая песня')).to_be_visible()
        page.go_back()
        expect(cossack).to_have_attribute('aria-current', 'true')
        expect(page.get_by_role('heading', name='Другая песня')).to_have_count(0)
        expect(page.locator('#player-time')).to_have_text('0:04 / 0:08')
        all_directions.click()
        page.set_viewport_size(review_desktop)
        page.screenshot(path=str(OUT / 'music.png'), full_page=True, animations='disabled')
        assert_no_overflow(page, '/music', widths)
        page.set_viewport_size(review_mobile)
        assert page.locator('#player-toggle').bounding_box()['height'] >= 44

        page.set_viewport_size(review_desktop)
        page.goto(base + '/video')
        video = page.get_by_role('button', name='Смотреть · Запись выступления')
        expect(video).to_be_visible()
        page.screenshot(path=str(OUT / 'video.jpg'), full_page=True, animations='disabled', quality=86)
        video.click()
        expect(page.locator('.media-frame video')).to_be_visible()
        page.wait_for_function("document.querySelector('.media-frame video')?.readyState >= 2")
        assert page.locator('.media-frame video').evaluate("(video) => video.currentSrc.includes('performance.webm')")
        assert_no_overflow(page, '/video', [320, 768, 1920])

        for path in ['/about', '/contacts', '/gallery', '/privacy', '/news']:
            page.set_viewport_size(review_desktop)
            page.goto(base + path)
            expect(page.locator('h1')).to_be_visible()
            if path in ['/about', '/contacts']:
                page.screenshot(path=str(OUT / (path[1:] + '.jpg')), full_page=True, animations='disabled', quality=86)
            if path == '/contacts':
                expect(page.get_by_role('link', name='troikaband@mail.ru').first).to_have_attribute('href', re.compile(r'^mailto:troikaband@mail.ru\?subject='))
                expect(page.get_by_role('heading', name='Заявка на выступление')).to_be_visible()
                page.set_viewport_size({'width': 320, 'height': 844})
                page.get_by_role('textbox', name='Имя').focus()
                expect(page.locator('#booking-challenge')).to_have_attribute('data-fixture-size', 'compact')
                page.get_by_role('textbox', name='Имя').fill('Организатор')
                page.get_by_role('textbox', name='Почта').fill('booking@example.test')
                page.get_by_text('Дата выступления', exact=True).locator('input').fill('2027-01-23')
                page.get_by_role('textbox', name='Расскажите о мероприятии').fill('Концертная программа')
                page.get_by_role('checkbox').check()
                submit = page.get_by_role('button', name='Отправить заявку')
                submit.click()
                expect(page.locator('#booking-result')).to_contain_text('Почта временно недоступна.')
                submit.click()
                expect(page.locator('#booking-result')).to_contain_text('ES-FIXTURE')
                assert len(booking_requests) == 2
                assert booking_requests[0]['requestId'] == booking_requests[1]['requestId']
                assert not booking_requests[1]['phone']
                assert booking_requests[1]['date'] == '2027-01-23'
            if path == '/gallery':
                preview = page.get_by_role('link', name='Открыть фото · Иллюстрация для галереи')
                preview.focus()
                page.keyboard.press('Enter')
                dialog = page.get_by_role('dialog')
                expect(dialog).to_be_visible()
                page.wait_for_function("document.querySelector('#photo-dialog img').naturalWidth > 0")
                page.screenshot(path=str(OUT / 'gallery.jpg'), animations='disabled', quality=86)
                page.keyboard.press('ArrowRight')
                expect(dialog).to_have_accessible_name('Вторая иллюстрация')
                expect(page.locator('#photo-count')).to_have_text('2 из 2')
                dialog.get_by_role('button', name='Назад').click()
                expect(dialog).to_have_accessible_name('Иллюстрация для галереи')
                page.keyboard.press('Escape')
                expect(dialog).to_be_hidden()
                expect(preview).to_be_focused()
            if path == '/news':
                page.get_by_text('Читать полностью', exact=True).click()
                expect(page.get_by_text('Подробности концертной программы.')).to_be_visible()
            assert_no_overflow(page, path, [320, 768, 1920])

        page.goto(base + '/game')
        expect(page.get_by_role('heading', name='Угадай ноту')).to_be_visible()
        for index in range(5):
            page.locator('#hear').click()
            page.locator('#notes button').first.click()
            expect(page.locator('#round-progress .correct, #round-progress .incorrect')).to_have_count(index + 1)
            if index < 4:
                page.locator('#next-note').click()
        expect(page.locator('#game-result')).to_contain_text('из 5')
        expect(page.get_by_text('Открывается за серию из 7 дней.')).to_be_visible()
        assert_no_overflow(page, '/game', widths)
        page.set_viewport_size(review_mobile)
        page.screenshot(path=str(OUT / 'game.png'), full_page=True, animations='disabled')

        game_shop['enabled'] = True
        order = str(uuid4())
        page.evaluate("""([buyer, order]) => {
            localStorage.setItem('troika-shop-player', JSON.stringify(buyer));
            localStorage.setItem('troika-shop-order', JSON.stringify(order));
        }""", [str(uuid4()), order])
        page.goto(base + '/game?order=' + order)
        expect(page.get_by_role('link', name='Перейти к оплате')).to_have_attribute('href', 'https://yookassa.ru/checkout/test-order')
        expect(page.locator('#checkout')).to_be_hidden()
        game_shop['status'] = 'paid'
        page.get_by_role('button', name='Проверить оплату').click()
        expect(page.get_by_role('button', name='Интервалы')).to_be_visible()
        expect(page.get_by_role('link', name='Перейти к оплате')).to_be_hidden()

        interior_routes = ['/music', '/video', '/about', '/contacts', '/gallery', '/news', '/game', '/privacy']
        for screen, viewport, artwork in [
            ('desktop', review_desktop, 'valley.webp'),
            ('mobile', review_mobile, 'valley-small.webp'),
        ]:
            destination = OUT / ('interior-' + screen)
            destination.mkdir(exist_ok=True)
            page.set_viewport_size(viewport)
            intro_bounds = []
            for path in interior_routes:
                page.goto(base + path)
                intro = page.locator('main > .page-intro')
                heading = intro.get_by_role('heading', level=1)
                expect(heading).to_be_visible()
                expect(intro).to_have_css('text-align', 'center')
                page.wait_for_function(
                    """asset => {
                      const img = document.querySelector('.page-intro-art img');
                      return img.naturalWidth > 0 && new URL(img.currentSrc).pathname.endsWith('/' + asset);
                    }""",
                    arg=artwork,
                )
                expect(page.locator('.footer a[aria-current="page"]')).to_have_attribute('href', path)
                page.evaluate('document.fonts.ready')
                box = heading.bounding_box()
                assert abs(box['x'] + box['width'] / 2 - viewport['width'] / 2) <= 2, (path, screen)
                intro_bounds.append(intro.bounding_box()['height'])
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (path, screen)
                page.screenshot(
                    path=str(destination / (path[1:] + '.jpg')),
                    clip={'x': 0, 'y': 0, 'width': viewport['width'], 'height': 720 if screen == 'desktop' else 525},
                    animations='disabled',
                    quality=90,
                )
            assert max(intro_bounds) - min(intro_bounds) < 2, (screen, intro_bounds)

        assert not errors, errors
        report = {
            'passed': True,
            'widths': widths,
            'checks': [
                'Responsive landing and internal pages',
                'Eight internal pages share the responsive valley artwork, a centered page title and an active footer link',
                'Full direction artwork, centered masthead, direct artist banner and keyboard navigation',
                'Release refresh, direction links, browser history, search and favourites',
                'Audio plays on the home page, pauses and seeks, and audio and video retry an alternate source',
                'Gallery navigation and full news text work with keyboard-accessible controls',
                'Booking submits, recovers from failure and keeps the same request ID for a retry',
                'Five note rounds, pending payment resume and paid lesson selection',
                'Portrait uses the correct size, the banner responds to keyboard focus, and reduced motion is respected',
                'Player animation follows play and pause',
                'Analytics stays off by default'
            ],
            'pageErrors': errors
        }
        (OUT / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
        print('Troika Chromium checks passed.')
        browser.close()
finally:
    server.shutdown()
