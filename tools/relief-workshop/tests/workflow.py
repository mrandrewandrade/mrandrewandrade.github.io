"""Optional end-to-end smoke test. Requires Python Playwright and Chromium."""
import json
import os
import struct
import base64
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


def check_appearance(page):
    """Apply the Commons UX viewport and colour checks to the editor."""
    original = page.viewport_size
    expect(page).to_have_title('LayerCarve by TechEdu Commons')
    expect(page.locator('.brand a')).to_have_text('TechEdu Commons')
    expect(page.locator('.brand p')).to_have_text('Turn layered artwork into 3D reliefs.')
    page.evaluate('document.fonts.ready')
    assert page.evaluate("""()=>Array.from(document.fonts).some(
        f=>f.family.includes('Source Sans 3') && f.status==='loaded')""")
    for width, height in [(1440, 900), (1280, 800), (1024, 768), (390, 844), (320, 568)]:
        page.set_viewport_size({'width': width, 'height': height})
        issues = page.evaluate("""()=>{
          const issues=[], pick=s=>document.querySelector(s), all=s=>Array.from(document.querySelectorAll(s));
          const ids=all('[id]').map(el=>el.id);
          if (new Set(ids).size!==ids.length) issues.push('duplicate id');
          if (!pick('main h1') || !pick('header nav') || !pick('[role=status]')) issues.push('landmarks');
          if (document.documentElement.scrollWidth>innerWidth) issues.push('overflow');
          for(const el of all('button,select,input,.unit,summary')) {
            if(!el.clientWidth) continue;
            if(!el.matches('input') && el.scrollWidth>el.clientWidth+1) issues.push('clipped '+el.id);
            if(el.matches('button,input,select') && !el.getAttribute('aria-label') &&
               !el.labels?.length && !el.innerText.trim()) issues.push('label '+el.id);
          }
          const tabs=pick('.tabs').getBoundingClientRect(), tools=pick('.viewtools').getBoundingClientRect();
          if(tabs.right>tools.left && tabs.bottom>tools.top) issues.push('overlapping controls');
          const preview=pick('.preview').getBoundingClientRect();
          if(preview.width<250 || preview.height<300) issues.push('small preview');
          return issues;
        }""")
        assert not issues, (width, height, issues)
    page.set_viewport_size(original)
    page.locator('#demo').focus()
    page.keyboard.press('Tab')
    expect(page.locator('#open')).to_be_focused()
    expect(page.locator('#open')).to_have_css('outline-color', 'rgb(0, 114, 178)')
    expect(page.locator('#open')).to_have_css('outline-style', 'solid')
    expect(page.locator('#export')).to_have_css('background-color', 'rgb(17, 24, 47)')
    expect(page.locator('html')).to_have_css('background-color', 'rgb(250, 247, 242)')
    expect(page.locator('.cam a')).to_have_css('color', 'rgb(145, 86, 52)')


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
    check_appearance(page)
    expect(page.locator('#title')).to_have_text('Mississauga Firefighters Local 1212')
    expect(page.locator('#dimensions')).to_have_text('210 × 252 × 12.5 mm')
    expect(page.locator('#origin')).to_have_text('SVG')
    starter = json.loads(download(page,'save'))
    assert len(starter['layers'])==24 and starter['layers'][19]['name']=='Centre F'
    assert starter['layers'][19]['height']==7.5
    expect(page.locator('#notice')).to_be_hidden()
    logo_workflow(page)
    assert not page.evaluate("localStorage.getItem('relief-workshop:backup:v1')")
    page.locator('#demo').click()
    expect(page.locator('#dimensions')).to_have_text('160 × 121 × 11 mm')
    expect(page.locator('#demo')).to_have_text('Firefighters')
    page.locator('#demo').click()
    expect(page.locator('#dimensions')).to_have_text('210 × 252 × 12.5 mm')
    ready(page)
    assert json.loads(download(page,'save')) == starter
    page.locator('#demo').click()
    ready(page)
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
    expect(page.locator('.layer.off .level')).to_have_text('Hidden')
    expect(page.locator('#dimensions')).to_have_text('100 × 80 × 7 mm')
    page.locator('#undo').click()
    page.locator('#redo').click()
    page.locator('#undo').click()
    ready(page)
    stl = download(page, 'export')
    assert stl.startswith(b'LayerCarve by TechEdu Commons | millimetres')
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
    layer_workflow(page)
    depth_workflow(page)
    page.locator('#autosave').uncheck()
    page.reload()
    ready(page)
    expect(page.locator('#recover')).to_be_hidden()
    page.goto(url + '#scallop')
    page.reload()
    expect(page.locator('#origin')).to_have_text('Scallop')
    ready(page)
    pattern_workflow(page, url)
    cam_workflow(page, url)
    output_workflow(page, url)
    assert not errors and not external, (errors, external)
    page.close()
    print('Passed', url)


def logo_workflow(page):
    svg = download(page,'exampleSvg')
    assert svg.count(b'<path ')==24 and b'<image' not in svg and b'Centre F' in svg
    for mode,kind,count in [('photo','Photo',1),('stack','PNG',24),('heightmap','Heightmap',1),('svg','SVG',24)]:
        page.locator(f'[data-example={mode}]').click()
        expect(page.locator('#origin')).to_have_text(kind,timeout=10000)
        ready(page)
        expect(page.locator('#regionCount')).to_have_text(str(count))
        saved=json.loads(download(page,'save'))
        if mode=='stack':
            assert len(saved['pngs'])==24 and all(p.startswith('data:image/png;base64,') for p in saved['pngs'])
        if mode=='photo':
            assert saved['map']['mode']=='Photo' and saved['layers'][0]['height']==1
            expect(page.locator('#dimensions')).to_have_text('63.5 × 57.05 × 12.7 mm')
    page.locator('#compareBits').click()
    left,right=page.locator('[data-side=left]'),page.locator('[data-side=right]')
    for side in [left,right]:
        expect(side.locator('.bitStats')).to_contain_text('samples',timeout=15000)
    def image(side):
        return side.locator('canvas').evaluate('c=>c.toDataURL()')
    orig=image(left)
    assert orig!=image(right)
    left.locator('.copyBit').click()
    expect(right.locator('.bitStats')).to_contain_text('samples',timeout=15000)
    assert image(left)==image(right)==orig
    page.locator('#bitZoom').check()
    assert image(left)==image(right)!=orig
    page.locator('#bitZoom').uncheck()
    assert image(left)==orig
    right.locator('[data-bit=v]').click()
    right.locator('[data-key=angle]').fill('90')
    right.locator('[data-key=step]').fill('0.4')
    expect(right.locator('.bitStats')).to_contain_text('samples',timeout=15000)
    assert image(left)==orig and image(right)!=orig
    right.locator('[data-key=diameter]').fill('0.5')
    expect(right.locator('.bitStats')).to_contain_text('too short')
    page.locator('#resetBits').click()
    expect(right.locator('.bitStats')).to_contain_text('samples',timeout=15000)
    page.locator('#bitHeat').check()
    page.locator('#bitSlice').fill('0')
    expect(page.locator('#bitY')).to_have_text('0.00 mm from top')
    assert image(left)!=orig
    page.locator('#closeBits').click()


def output_workflow(page, url):
    page.goto(url+'#litho')
    page.reload()
    expect(page.locator('#lithoDialog')).to_be_visible()
    page.locator('#lithoMin').fill('8')
    expect(page.locator('#lithoSave')).to_be_disabled()
    page.locator('#lithoMin').fill('1')
    page.locator('#lithoStep').fill('0.1')
    page.locator('#lithoCell').fill('2')
    for width in [320, 390, 1024, 1280, 1440]:
        page.set_viewport_size(dict(width=width, height=800))
        assert page.locator('#lithoDialog').evaluate('el=>el.scrollWidth<=el.clientWidth')
    panel = download(page, 'lithoSave')
    edges = Counter()
    for f in struct.iter_unpack('<12fH', panel[84:]):
        a, b, c = f[3:6], f[6:9], f[9:12]
        for u,v in [(a,b),(b,c),(c,a)]:
            assert 0 <= u[2] <= 3
            edges[u,v] += 1
    assert edges and all(n == edges[b,a] == 1 for (a,b),n in edges.items())
    page.locator('#closeLitho').click()
    expect(page.locator('#status')).to_contain_text('Lithophane updated')
    project = download(page,'save')
    assert json.loads(project)['litho']['step']==.1
    page.locator('#project').set_input_files(dict(name='panel.json',mimeType='application/json',buffer=project))
    ready(page)
    page.locator('#makeSamples [data-output="litho"]').click()
    assert download(page,'lithoSave') == panel
    page.locator('#closeLitho').click()
    page.locator('#demo').click()
    expect(page.locator('#origin')).to_have_text('Example')
    ready(page)
    photo = download(page,'exportMap')
    gallery = page.locator('#makeSamples')
    expect(gallery.locator('button:enabled')).to_have_count(9)
    assert gallery.evaluate('el => new Set([...el.querySelectorAll("canvas")].map(c=>c.toDataURL())).size') == 9
    original_thumb = gallery.locator('[data-output=litho] canvas').evaluate('el=>el.toDataURL()')
    for kind, original in [('map',photo),('relief',download(page,'export'))]:
        with page.expect_download() as event:
            gallery.locator(f'[data-output="{kind}"]').press('Enter')
        assert event.value.path().read_bytes() == original
    gallery.locator('[data-output=cam]').click()
    expect(page.locator('#camDialog')).to_be_visible()
    page.locator('#camClose').click()
    for kind in ['burst','test']:
        gallery.locator(f'[data-output="{kind}"]').click()
        expect(page.locator('#patternSamples [aria-pressed=true]')).to_have_attribute('data-output',kind)
        page.locator('#closePattern').click()
    for source in ['svg','photo']:
        if source=='photo':
            page.locator('#newMap').click()
            page.locator('[data-method="Photo"]').click()
            page.locator('#inputPhotos input').set_input_files(dict(name='art.png',mimeType='image/png',buffer=photo))
            page.locator('#processMap').click()
            expect(page.locator('#origin')).to_have_text('Photo')
            ready(page)
            assert gallery.locator('[data-output=litho] canvas').evaluate('el=>el.toDataURL()') != original_thumb
        for mode in ['hatch','cross','dots']:
            page.locator(f'#makeSamples [data-output="{mode}"]').click()
            expect(page.locator('#patternSamples [aria-pressed=true]')).to_have_attribute('data-output', mode)
            expect(page.locator('#patternSource')).to_have_value('ink')
            dxf = download(page,'patternDXF')
            if mode=='dots':
                csv = download(page,'patternCSV')
                assert len(csv.splitlines())-1 == dxf.count(b'\r\nCIRCLE\r\n') > 0
                page.locator('#fixedDot').check()
                fixed = download(page,'patternCSV').splitlines()[1:]
                assert fixed and {line.split(b',')[-1] for line in fixed} == {b'1'}
                page.locator('#fixedDot').uncheck()
            else:
                expect(page.locator('#patternCSV')).to_be_hidden()
                assert b'\r\nLINE\r\n' in dxf
            page.locator('#closePattern').click()
    page.locator('#makeSamples [data-output="litho"]').click()
    assert download(page,'lithoSave') != panel
    page.locator('#closeLitho').click()


def cam_workflow(page, url):
    page.goto(url + '#cam')
    page.reload()
    dialog = page.locator('#camDialog')
    expect(dialog).to_be_visible()
    expect(page.locator('#camSave')).to_be_enabled(timeout=20000)
    expect(page.locator('#camStatus')).to_contain_text('1.15 mm groove')
    page.locator('#camHeat').check()
    expect(page.locator('#camLegend')).to_contain_text('Left over')
    page.locator('#camSlice').fill('0')
    expect(page.locator('#camY')).to_have_text('0.00 mm from top')
    page.locator('#camFlat').fill('6.35')
    expect(page.locator('#camSave')).to_be_disabled()
    page.locator('#camRun').click()
    expect(page.locator('#camStatus')).to_contain_text('narrower')
    page.locator('#camFlat').fill('0.12')
    page.locator('#camStep').fill('0.5')
    page.locator('#camRun').click()
    study = json.loads(download(page, 'camSave'))
    assert study['format'] == 'layercarve-vbit-study' and study['spacing'] <= .5
    assert study['rows'][0]['moves'][0][0] == 0 and study['settings']['flat'] == .12
    for width in (320, 390, 1024, 1280, 1440):
        page.set_viewport_size(dict(width=width, height=800))
        assert dialog.evaluate('el => el.scrollWidth <= el.clientWidth')
    page.keyboard.press('Escape')
    saved = download(page, 'save')
    assert json.loads(saved)['cam'] == study['settings']
    original = download(page, 'export')
    page.locator('#project').set_input_files(dict(name='cam.json', mimeType='application/json', buffer=saved))
    ready(page)
    page.locator('#openCam').click()
    expect(page.locator('#camFlat')).to_have_value('0.12')
    page.locator('#camReset').click()
    expect(page.locator('#camSave')).to_be_enabled(timeout=20000)
    page.locator('#camClose').click()
    assert download(page, 'export') == original


def pattern_workflow(page, url):
    page.goto(url + '#patterns')
    page.reload()
    dialog = page.locator('#patternDialog')
    expect(dialog).to_be_visible()
    original = download(page, 'patternSVG')
    assert b'<circle ' in original and b'width="160mm"' in original
    page.locator('#patternPitch').fill('0.5')
    expect(page.locator('#patternDXF')).to_be_disabled()
    expect(page.locator('#patternSVG')).to_be_disabled()
    page.locator('#patternReset').click()
    assert download(page, 'patternSVG') == original
    for width in (320, 390, 1024, 1366):
        page.set_viewport_size({'width': width, 'height': 720})
        for mode in ['hatch', 'cross', 'burst', 'test', 'dots']:
            page.locator(f'#patternSamples [data-output="{mode}"]').click()
            assert dialog.evaluate('e=>e.scrollWidth<=e.clientWidth')
            expect(page.locator('#patternDXF')).to_be_enabled()
            if width == 1366:
                svg, dxf = download(page, 'patternSVG'), download(page, 'patternDXF')
                count = svg.count(b'<circle ') + svg.count(b'<line ')
                assert 0 < count == dxf.count(b'\r\nLINE\r\n') + dxf.count(b'\r\nCIRCLE\r\n')
                assert b'$INSUNITS\r\n70\r\n4' in dxf
    page.locator('#patternSamples [data-output="cross"]').click()
    page.locator('#patternPitch').fill('0.375')
    expected = download(page, 'patternDXF')
    page.keyboard.press('Escape')
    expect(dialog).to_be_hidden()
    expect(page.locator('#status')).to_contain_text('Pattern updated')
    project = download(page, 'save')
    assert json.loads(project)['pattern']['pitch'] == .375
    page.locator('#demo').click()
    page.locator('#project').set_input_files(dict(name='pattern.json', mimeType='application/json', buffer=project))
    expect(page.locator('#origin')).to_have_text('Scallop')
    ready(page)
    page.locator('#patterns').click()
    expect(page.locator('#patternSamples [aria-pressed=true]')).to_have_attribute('data-output','cross')
    assert download(page, 'patternDXF') == expected
    page.locator('#closePattern').click()
    expect(page.locator('#origin')).to_have_text('Scallop')


def depth_workflow(page):
    page.set_viewport_size({'width': 320, 'height': 600})
    page.locator('#newMap').click()
    for mode in ['Photo', 'Four lights', 'AI depth', 'Heightmap']:
        page.locator(f'[data-method="{mode}"]').click()
        assert page.locator('#mapDialog').evaluate('e=>e.scrollWidth<=e.clientWidth')
    page.locator('#tryShell').click()
    expect(page.locator('#origin')).to_have_text('Scallop')
    ready(page)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.set_viewport_size({'width': 1366, 'height': 860})
    page.locator('#resolution').select_option('128')
    ready(page)
    png = download(page, 'exportMap')
    assert png[24:26] == bytes([16, 0])
    page.locator('#newMap').click()
    image = dict(name='shell.png', mimeType='image/png', buffer=png)
    page.locator('#inputPhotos input').set_input_files(image)
    page.locator('#processMap').click()
    expect(page.locator('#origin')).to_have_text('Heightmap')
    ready(page)
    page.locator('#invert').check()
    page.locator('#smooth').press('ArrowRight')
    page.locator('#contrast').press('ArrowRight')
    page.locator('#resolution').select_option('128')
    ready(page)
    page.locator('#overlayFile').set_input_files(dict(name='letter.svg', mimeType='image/svg+xml', buffer=
        b'<svg viewBox="0 0 129 109"><rect id="Bar" x="32" y="40" width="60" height="25"/></svg>'))
    expect(page.locator('#regionCount')).to_have_text('2')
    ready(page)
    project = download(page, 'save')
    data = json.loads(project)
    assert data['version']==3 and data['layers'][0]['invert']
    assert data['layers'][0]['smooth']==1 and data['layers'][0]['contrast']==105
    stl = download(page, 'export')
    edges = Counter()
    for f in struct.iter_unpack('<12fH', stl[84:]):
        a,b,c = f[3:6], f[6:9], f[9:12]
        for pair in [(a,b),(b,c),(c,a)]:
            edges[pair] += 1
    assert edges and all(n == edges[b,a] == 1 for (a,b),n in edges.items())
    page.locator('#demo').click()
    page.locator('#project').set_input_files(dict(name='mixed.json',mimeType='application/json',buffer=project))
    expect(page.locator('#origin')).to_have_text('Heightmap')
    ready(page)
    assert download(page,'export')==stl
    page.locator('#resolution').select_option('1600')
    ready(page)
    high=download(page,'export')
    assert len(high)==84+50*struct.unpack_from('<I',high,80)[0] and len(high)>len(stl)
    page.locator('#demo').click()
    page.locator('#newMap').click()
    page.locator('[data-method="Photo"]').click()
    page.locator('#placement').select_option('below')
    page.locator('#inputPhotos input').set_input_files(image)
    page.locator('#processMap').click()
    expect(page.locator('#origin')).to_have_text('Photo')
    expect(page.locator('#regionCount')).to_have_text('9')
    ready(page)
    page.locator('#newMap').click()
    page.locator('[data-method="Four lights"]').click()
    for i,el in enumerate(page.locator('#inputPhotos input').all()):
        raw=page.evaluate("""i=>{
          const c=document.createElement('canvas');
          c.width=c.height=64;
          const g=c.getContext('2d');
          const fill=g.createLinearGradient(0,0,i<2?64:0,i<2?0:64);
          fill.addColorStop(0,i%2?'#555':'#ddd');
          fill.addColorStop(1,i%2?'#ddd':'#555');
          g.fillStyle=fill;
          g.fillRect(0,0,64,64);
          return c.toDataURL().split(',')[1];
        }""", i)
        el.set_input_files(dict(name='lit.png',mimeType='image/png',buffer=base64.b64decode(raw)))
    page.locator('#processMap').click()
    expect(page.locator('#origin')).to_have_text('Four lights')
    ready(page)
    assert json.loads(download(page,'save'))['map']['w']==64


def layer_workflow(page):
    page.set_viewport_size({'width': 1366, 'height': 860})
    svg = b"""<svg viewBox="0 0 100 50"><path id="Base" d="M0 10L50 0L100 10V40L50 50L0 40Z"/>
    <g data-name="Letters"><circle cx="32" cy="25" r="8" fill="red"/>
    <rect x="65" y="15" width="10" height="20" fill="green"/></g></svg>"""
    page.locator('#file').set_input_files(dict(name='layers.svg', mimeType='image/svg+xml', buffer=svg))
    expect(page.locator('#regionCount')).to_have_text('3')
    page.locator('#outline').select_option('layer')
    page.locator('#inch').click()
    for key, value in [('width', '20'), ('base', '0.5'), ('height', '0.25'), ('edge', '0.125')]:
        if key == 'edge':
            page.locator('[data-shape="round"]').click()
        field = page.locator('#' + key)
        field.fill(value)
        field.press('Tab')
    page.locator('#applyGroup').click()
    expect(page.locator('#dimensions')).to_have_text('20 × 10 × 0.75 in')
    page.locator('#mm').click()
    expect(page.locator('#dimensions')).to_have_text('508 × 254 × 19.05 mm')
    expect(page.locator('#edge')).to_have_value('3.175')
    page.locator('#down').click()
    page.locator('#search').fill('letters')
    expect(page.locator('.layer:visible')).to_have_count(2)
    page.locator('#search').fill('')
    page.locator('#resolution').select_option('1600')
    ready(page)
    data = download(page, 'export')
    assert data.startswith(b'LayerCarve by TechEdu Commons | millimetres')
    assert len(data) == 84 + struct.unpack_from('<I', data, 80)[0]*50
    expect(page.locator('#status')).to_contain_text('508 × 254 × 19.05 mm')
    page.locator('#inch').click()
    ready(page)
    assert download(page, 'export') == data
    saved = download(page, 'save')
    obj = json.loads(saved)
    assert [l['index'] for l in obj['layers']] == [0, 2, 1]
    assert obj['units'] == 'in' and obj['outline'] and obj['layers'][2]['height'] == 6.35
    page.locator('#project').set_input_files(dict(name='stack.json', mimeType='application/json', buffer=saved))
    expect(page.locator('#group')).to_have_text('Group · Letters')
    ready(page)
    assert download(page, 'export') == data

    def png(name, width, inset):
        raw = page.evaluate("""([w,n])=>{
          const c=document.createElement('canvas');
          c.width=w; c.height=50;
          c.getContext('2d').fillRect(n,n,w-2*n,50-2*n);
          return c.toDataURL().split(',')[1];
        }""", [width, inset])
        return dict(name=name+'.png', mimeType='image/png', buffer=base64.b64decode(raw))

    bottom, top = png('01 Panel', 100, 0), png('02 Stamp', 100, 10)
    page.locator('#pngFiles').set_input_files([top, png('wrong', 50, 2)])
    expect(page.locator('#notice')).to_contain_text('same canvas')
    page.locator('#pngFiles').set_input_files([top, bottom])
    expect(page.locator('#selectedName')).to_have_text('02 Stamp')
    ready(page)
    page.locator('#height').fill('6')
    page.locator('#height').press('Tab')
    expect(page.locator('#dimensions')).to_have_text('160 × 85 × 10 mm')
    page.locator('#resolution').select_option('128')
    ready(page)
    stl = download(page, 'export')
    saved = download(page, 'save')
    page.locator('#demo').click()
    page.locator('#project').set_input_files(dict(name='png.json', mimeType='application/json', buffer=saved))
    expect(page.locator('#origin')).to_have_text('PNG')
    ready(page)
    assert download(page, 'export') == stl
    bad = json.loads(saved)
    bad['pngs'][0] = 'https://example.invalid/image.png'
    page.locator('#project').set_input_files(dict(name='invalid.json', mimeType='application/json',
                                                 buffer=json.dumps(bad).encode()))
    expect(page.locator('#notice')).to_contain_text('embedded PNG')


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def translate_path(self, path):
        return super().translate_path(path.removeprefix('/tools/relief-workshop'))


if __name__ == '__main__':
    with zipfile.ZipFile(ROOT / 'source.zip') as bundle:
        for name in bundle.namelist():
            if name.endswith('.ttf'):
                assert bundle.read(name) == (ROOT / name).read_bytes()
            else:
                assert bundle.read(name).decode() == (ROOT / name).read_text(encoding='utf-8')
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=ROOT)) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(channel=os.getenv('BROWSER_CHANNEL'))
            workflow(browser, f'http://127.0.0.1:{server.server_port}/tools/relief-workshop/')
            workflow(browser, (ROOT / 'relief-workshop.html').as_uri())
            browser.close()
        server.shutdown()
