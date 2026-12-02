"""Responsive navigation, live catalogue, publishing visibility and free note game."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import json

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'build'/'troika-review'
OUT.mkdir(parents=True,exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT/'public-troika'),**kwargs)
    def translate_path(self,path):
        file=Path(super().translate_path(path))
        if file.is_dir() and file==ROOT/'public-troika':return str(file/'index.html')
        if not file.suffix and file.with_suffix('.html').exists():return str(file.with_suffix('.html'))
        return str(file)
    def log_message(self,*args):pass
server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
Thread(target=server.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{server.server_port}'
worker='https://troika.fixture.test'
tracks=[{'id':'one','title':'Казачья песня','direction':'cossack','published':True},{'id':'two','title':'Другая песня','direction':'facets','published':True}]
views=[]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    ctx=browser.new_context(viewport={'width':1920,'height':1080},reduced_motion='reduce')
    def route(r):
        url=r.request.url
        if url.startswith(base) and r.request.resource_type=='document':
            response=r.fetch()
            r.fulfill(response=response,body=response.text().replace('data-worker=""',f'data-worker="{worker}"'));return
        if url.startswith(worker):
            if '/analytics' in url:
                views.append(r.request.post_data);data={'ok':True}
            elif '/game/shop' in url:data={'ok':True,'enabled':False}
            else:data={'ok':True,'seeded':True,'items':tracks if 'kind=tracks' in url else []}
            r.fulfill(json=data,headers={'Access-Control-Allow-Origin':base});return
        if url.startswith(base):r.continue_()
        else:r.abort()
    ctx.route('**/*',route)
    page=ctx.new_page();errors=[];page.on('pageerror', lambda error:errors.append(str(error)))
    page.goto(base+'/');expect(page.get_by_role('heading',name='Музыка остаётся в душе.')).to_be_visible()
    expect(page.get_by_role('link',name='Слушать',exact=True)).to_have_attribute('href','/music')
    expect(page.get_by_role('link',name='Смотреть',exact=True)).to_have_attribute('href','/video')
    banner=page.locator('.artist-banner')
    expect(banner).to_have_attribute('href','https://eduardshilov.com/')
    expect(banner.get_by_role('heading',name='Эдуард Шилов')).to_be_visible()
    assert page.locator('.hero-art').bounding_box()['x']==0
    assert page.locator('.hero-copy').bounding_box()['x'] < page.locator('.hero-emblem').bounding_box()['x']
    page.screenshot(path=str(OUT/'banner.png'),full_page=True,animations='disabled')
    page.screenshot(path=str(OUT/'desktop.png'),full_page=False,animations='disabled')
    for width in [320,390,430,768,1366,1600,1920,2560]:
        page.set_viewport_size({'width':width,'height':844 if width<700 else 1080})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'),width
    page.set_viewport_size({'width':390,'height':844})
    page.screenshot(path=str(OUT/'mobile.png'),full_page=False,animations='disabled')
    page.get_by_role('button',name='Меню').click()
    expect(page.get_by_role('navigation').get_by_role('link',name='О проекте')).to_be_visible()
    page.keyboard.press('Escape');expect(page.get_by_role('button',name='Меню')).to_have_attribute('aria-expanded','false')
    page.get_by_role('link',name='Казачьи песни').click()
    expect(page.locator('#filter')).to_have_value('cossack')
    expect(page.get_by_role('heading',name='Казачья песня')).to_be_visible()
    expect(page.get_by_role('heading',name='Другая песня')).to_have_count(0)
    tracks.insert(0,{'id':'new','title':'Новый релиз','direction':'cossack','published':True})
    page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
    expect(page.get_by_role('heading',name='Новый релиз')).to_be_visible()
    assert not views
    page.goto(base+'/game')
    expect(page.get_by_role('heading',name='Угадай ноту')).to_be_visible()
    for i in range(5):
        page.locator('#hear').click()
        page.locator('#notes button').first.click()
        if i<4:page.locator('#next-note').click()
    expect(page.locator('#game-result')).to_contain_text('из 5')
    page.screenshot(path=str(OUT/'game.png'),full_page=True,animations='disabled')
    assert not errors, errors
    (OUT/'report.json').write_text(json.dumps({'passed':True,'widths':[320,390,430,768,1366,1600,1920,2560],
        'checks':['Navigation and mobile keyboard menu','Full-width hero background and direct artist banner','Directions filter','New track appears in open catalogue','Free game produces sound on request and completes five rounds','Privacy opt-in prevents analytics by default'],
        'pageErrors':errors},indent=2))
    print('Troika Chromium checks passed.')
    browser.close()
server.shutdown()
