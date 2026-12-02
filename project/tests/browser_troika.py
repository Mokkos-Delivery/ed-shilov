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
     'audio_mp3': '/troika/media/fixture-audio-one/example.wav'},
    {'id': 'two', 'title': 'Другая песня', 'direction': 'facets', 'published': True,
     'cover': '/troika/media/fixture-cover-two/facets.webp',
     'audio_mp3': '/troika/media/fixture-audio-two/example.wav'},
]
videos = [
    {'id': 'film', 'title': 'Запись выступления', 'published': True,
     'cover': '/troika/media/fixture-cover-video/hero-small.webp',
     'video720pUrl': '/troika/media/fixture-video-one/performance.webm'},
]
views = []
wav = audio_fixture()
webm = video_fixture()
widths = [320, 390, 430, 768, 1366, 1600, 1920, 2560]
review_desktop = {'width': 1440, 'height': 1000}
review_mobile = {'width': 390, 'height': 844}
headers = {'Access-Control-Allow-Origin': base}

try:
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        context = browser.new_context(viewport=review_desktop, reduced_motion='reduce')

        def route(request_route):
            request = request_route.request
            url = request.url
            if url.startswith(base) and request.resource_type == 'document':
                response = request_route.fetch()
                page_html = response.text().replace('data-worker=""', f'data-worker="{worker}"')
                request_route.fulfill(response=response, body=page_html)
            elif url.startswith(worker):
                parts = urlsplit(url)
                if parts.path.endswith('/analytics'):
                    views.append(request.post_data)
                    data = {'ok': True}
                elif parts.path.endswith('/game/shop'):
                    data = {'ok': True, 'enabled': False}
                elif parts.path.startswith('/troika/media/'):
                    name = parts.path.rsplit('/', 1)[-1]
                    if name == 'example.wav':
                        serve_media(request_route, wav, 'audio/wav', headers)
                    elif name == 'performance.webm':
                        serve_media(request_route, webm, 'video/webm', headers)
                    else:
                        request_route.fulfill(path=PUBLIC / 'assets' / 'troika' / name, headers=headers, content_type='image/webp')
                    return
                else:
                    items = tracks if 'kind=tracks' in parts.query else videos if 'kind=videos' in parts.query else []
                    data = {'ok': True, 'seeded': True, 'items': items}
                request_route.fulfill(json=data, headers=headers)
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
        expect(page.get_by_role('link', name='Слушать', exact=True)).to_have_attribute('href', '/music')
        expect(page.get_by_role('link', name='Смотреть', exact=True)).to_have_attribute('href', '/video')
        banner = page.locator('.artist-banner')
        expect(banner).to_have_attribute('href', 'https://eduardshilov.com/')
        expect(banner.get_by_role('heading', name='Эдуард Шилов')).to_be_visible()
        assert page.locator('.hero-art').bounding_box()['x'] == 0
        expect(page.get_by_role('heading', name='Казачья песня')).to_be_visible()
        page.evaluate('document.fonts.ready')
        page.screenshot(path=str(OUT / 'desktop.png'), animations='disabled')
        page.set_viewport_size({'width':1920,'height':1080})
        page.screenshot(path=str(OUT / 'wide.png'), animations='disabled')
        banner.screenshot(path=str(OUT / 'banner.png'), animations='disabled')
        assert_no_overflow(page, '/', widths)
        page.set_viewport_size(review_mobile)
        page.wait_for_function("document.querySelector('.hero-art img').currentSrc.includes('evening-mobile.webp')")
        assert first_tile.bounding_box()['y'] < second_tile.bounding_box()['y'] < banner.bounding_box()['y']
        page.evaluate("window.scrollTo(0,0)")
        assert page.locator('.skip-link').evaluate("(link) => getComputedStyle(link).clipPath") == 'inset(50%)'
        page.screenshot(path=str(OUT / 'mobile.png'), full_page=True, animations='disabled')
        menu = page.get_by_role('button', name='Меню')
        menu.click()
        expect(page.get_by_role('navigation').get_by_role('link', name='О проекте')).to_be_visible()
        page.keyboard.press('Escape')
        expect(menu).to_have_attribute('aria-expanded', 'false')
        expect(menu).to_be_focused()

        page.get_by_role('link', name='Казачьи песни').click()
        expect(page.locator('#filter')).to_have_value('cossack')
        expect(page.get_by_role('heading', name='Казачья песня')).to_be_visible()
        expect(page.get_by_role('heading', name='Другая песня')).to_have_count(0)
        tracks.insert(0, {'id': 'new', 'title': 'Новый релиз', 'direction': 'cossack', 'published': True})
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        expect(page.get_by_role('heading', name='Новый релиз')).to_be_visible()

        search = page.get_by_role('searchbox', name='Поиск')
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
        seek = page.locator('#player-seek')
        expect(seek).to_be_enabled()
        toggle.click()
        expect(toggle).to_have_attribute('aria-label', 'Воспроизвести')
        seek.fill('4')
        page.wait_for_function(
            "Math.abs(document.querySelector('#audio').currentTime - 4) < 0.2",
            timeout=3500
        )
        expect(page.locator('#player-time')).to_have_text('0:04 / 0:08')
        assert not views

        search.fill('')
        page.locator('#filter').select_option('')
        expect(page.get_by_role('heading', name='Другая песня')).to_be_visible()
        page.set_viewport_size(review_desktop)
        page.screenshot(path=str(OUT / 'music.png'), full_page=True, animations='disabled')
        assert_no_overflow(page, '/music', widths)
        page.set_viewport_size(review_mobile)
        assert page.locator('#player-toggle').bounding_box()['height'] >= 44

        page.goto(base + '/video')
        page.get_by_role('button', name='Смотреть · Запись выступления').click()
        expect(page.locator('.media-frame video')).to_be_visible()
        page.wait_for_function("document.querySelector('.media-frame video')?.readyState >= 2")
        assert_no_overflow(page, '/video', [320, 768, 1920])

        for path in ['/about', '/contacts', '/gallery', '/privacy', '/news']:
            page.goto(base + path)
            expect(page.locator('h1')).to_be_visible()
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

        assert not errors, errors
        report = {
            'passed': True,
            'widths': widths,
            'checks': [
                'Responsive landing and internal pages',
                'Centered masthead, responsive directions, direct artist banner and keyboard navigation',
                'Release refresh, direction filter, search and favourites',
                'Audio plays, pauses and seeks, and the video opens with controls',
                'Five note rounds give visual feedback and show reward requirements',
                'Analytics stays off by default'
            ],
            'pageErrors': errors
        }
        (OUT / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
        print('Troika Chromium checks passed.')
        browser.close()
finally:
    server.shutdown()
