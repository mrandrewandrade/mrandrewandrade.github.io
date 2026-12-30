"""Optional end-to-end smoke test. Requires Python Playwright and Chromium."""
import json
import os
import struct
import threading
import zipfile
from collections import Counter
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
SVG = b"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="10 20 100 80">
  <script>alert('unexpected')</script>
  <image href="https://example.invalid/ignored.png"/>
  <g transform="translate(10,20)" style="fill:#53876d;fill-rule:evenodd">
    <path id="Ring" d="M5 5H95V75H5Z M25 20H75V60H25Z"/>
    <g display="none"><rect width="100" height="80"/></g>
    <circle fill="#abc0" cx="50" cy="40" r="30"/>
    <circle fill="none" stroke="black" cx="50" cy="40" r="35"/>
    <circle id="Pin" cx="15" cy="12" r="7" style="fill:#f84;opacity:.25"/>
  </g>
</svg>"""


def download(page, button):
    with page.expect_download() as event:
        page.locator('#' + button).click()
    return event.value.path().read_bytes()


def verify_mesh(data):
    count, = struct.unpack_from('<I', data, 80)
    assert count == 4 * (128 * 102 + 128 + 102)
    assert len(data) == 84 + count * 50
    tops = {}
    edges = Counter()
    for facet in struct.iter_unpack('<12fH', data[84:]):
        a, b, c = facet[3:6], facet[6:9], facet[9:12]
        for p, q in ((a, b), (b, c), (c, a)):
            assert p != q
            assert 0 <= p[0] <= 100 and 0 <= p[1] <= 80 and 0 <= p[2] <= 10
            tops[p[:2]] = max(tops.get(p[:2], 0), p[2])
            edges[p, q] += 1
    assert all(n == edges[q, p] == 1 for (p, q), n in edges.items())
    assert len(tops) == 129 * 103

    def height(x, y):
        return tops[min(tops, key=lambda pt: (pt[0]-x)**2 + (pt[1]-y)**2)]

    assert height(50, 40) == 4  # even-odd hole
    assert height(15, 68) == 10  # top left in SVG, high Y in STL
    assert height(15, 12) == 7
    assert height(99, 79) == 4


def ready(page):
    expect(page.locator('#export')).to_be_enabled()
    page.wait_for_function("document.querySelector('#preview').height > 150")


def workflow(browser, url):
    page = browser.new_page(viewport={'width': 1366, 'height': 860})
    errors, external = [], []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def local_only(route):
        if route.request.url.startswith(('http://127.0.0.1:', 'file:', 'blob:', 'data:')):
            route.continue_()
        else:
            external.append(route.request.url)
            route.abort()

    page.route('**/*', local_only)
    page.goto(url)
    ready(page)
    expect(page.locator('#dimensions')).to_have_text('160 × 121 × 11 mm')
    expect(page.locator('.cam a')).to_have_attribute('href', 'https://camlab.sienci.com/')
    page.locator('#preview').click()
    expect(page.locator('#status')).to_contain_text('Selected')
    page.locator('#file').set_input_files(dict(name='test.svg', mimeType='image/svg+xml', buffer=SVG))
    expect(page.locator('#regionCount')).to_have_text('2')
    expect(page.locator('#notice')).to_contain_text('skipped')
    for key, value in [('width', '100'), ('margin', '0'), ('height', '6')]:
        field = page.locator('#' + key)
        field.fill(value)
        field.press('Tab')
    page.locator('#resolution').select_option('128')
    ready(page)
    expect(page.locator('#dimensions')).to_have_text('100 × 80 × 10 mm')
    page.locator('#view2d').click()
    canvas = page.locator('#artwork')
    page.wait_for_function("document.querySelector('#artwork').width > 300")
    rect = canvas.bounding_box()
    scale = .9 * min(rect['width']/100, rect['height']/80)
    canvas.click(position={'x': rect['width']/2-36*scale, 'y': rect['height']/2})
    expect(page.locator('#selectedName')).to_have_text('Ring')
    page.locator('[data-shape="bevel"]').click()
    page.locator('[aria-label="Visibility of Pin"]').click()
    expect(page.locator('#dimensions')).to_have_text('100 × 80 × 7 mm')
    page.locator('#undo').click()
    page.locator('#redo').click()
    page.locator('#undo').click()
    ready(page)
    stl = download(page, 'export')
    verify_mesh(stl)
    project = download(page, 'save')
    saved = json.loads(project)
    assert 'example.invalid' not in saved['source'] and 'script' not in saved['source']
    assert saved['layers'][0]['shape'] == 'bevel'
    page.reload()
    page.locator('#recover').click()
    expect(page.locator('#dimensions')).to_have_text('100 × 80 × 10 mm')
    assert download(page, 'export') == stl
    page.locator('#demo').click()
    page.locator('#project').set_input_files(dict(name='saved.json', mimeType='application/json', buffer=project))
    expect(page.locator('#dimensions')).to_have_text('100 × 80 × 10 mm')
    assert json.loads(download(page, 'save')) == saved
    assert download(page, 'export') == stl
    saved['layers'][0]['height'] = -5
    page.locator('#project').set_input_files(dict(name='invalid.json', mimeType='application/json',
                                                 buffer=json.dumps(saved).encode()))
    expect(page.locator('#notice')).to_contain_text('Invalid region')
    assert download(page, 'export') == stl
    for width in [1024, 720, 390, 320]:
        page.set_viewport_size({'width': width, 'height': 844})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    # Legacy projects included hidden shapes in their layer array.
    old = dict(format='relief-workshop', version=1, width=100, base=3, margin=0, resolution=128,
               source='<svg width="10cm" height="50mm"><g><rect width="100%" height="100%"/>'
                      '<circle r="1" fill="none"/></g></svg>',
               layers=[dict(name=name, color='#bbb', height=height, edge=2, visible=True, shape='flat')
                       for name, height in [('Panel', 2), ('Invisible', 8)]])
    page.locator('#project').set_input_files(dict(name='old.json', mimeType='application/json',
                                                 buffer=json.dumps(old).encode()))
    expect(page.locator('#dimensions')).to_have_text('100 × 50 × 5 mm')
    assert download(page, 'export')
    page.locator('#autosave').uncheck()
    page.reload()
    ready(page)
    expect(page.locator('#recover')).to_be_hidden()
    assert not errors and not external, (errors, external)
    page.close()
    print('Passed', url)


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def translate_path(self, path):
        return super().translate_path(path.removeprefix('/tools/relief-workshop'))


if __name__ == '__main__':
    with zipfile.ZipFile(ROOT / 'source.zip') as bundle:
        for name in bundle.namelist():
            assert bundle.read(name).decode() == (ROOT / name).read_text(encoding='utf-8')
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=ROOT)) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(channel=os.getenv('BROWSER_CHANNEL'))
            workflow(browser, f'http://127.0.0.1:{server.server_port}/tools/relief-workshop/')
            workflow(browser, (ROOT / 'relief-workshop.html').as_uri())
            browser.close()
        server.shutdown()
