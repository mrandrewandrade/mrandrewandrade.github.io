"""Assemble the offline editor and deterministic, allowlisted source archive."""
from pathlib import Path
import base64
import re
import zipfile

root = Path(__file__).resolve().parent
modules = ['core.js', 'depth.js', 'map-io.js', 'estimate.js', 'surface.js', 'layers.js', 'art.js', 'firefighters.js',
           'svg.js', 'preview.js', 'patterns.js', 'samples.js', 'pattern-panel.js', 'vbit.js', 'cam-panel.js',
           'lithophane.js', 'output-panel.js', 'local1212.js', 'examples.js', 'compare.js', 'compare-panel.js', 'app.js']


def read(name):
    return (root / name).read_text(encoding='utf-8')


def inline(name):
    source = re.sub(r'^import .*?;\s*', '', read(name), flags=re.MULTILINE)
    return re.sub(r'^export ', '', source, flags=re.MULTILINE)


font = 'fonts/SourceSans3-VariableFont_wght.ttf'
licence = 'fonts/OFL-1.1.txt'
font_bytes = (root / font).read_bytes()
uri = 'data:font/ttf;base64,' + base64.b64encode(font_bytes).decode('ascii')
css = read('style.css').replace(font, uri)
html = read('index.html').replace('<link rel="stylesheet" href="style.css">',
                                  '<style>\n' + css + '\n</style>')
html = html.replace('</head>', '<script type="text/plain" id="font-licence">\n' +
                    read(licence) + '\n</script>\n</head>')
script = '\n'.join(inline(name) for name in modules)
html = html.replace('<script type="module" src="app.js"></script>',
                    '<script>\n(()=>{\n' + script + '\n})();\n</script>')
for name in ['source.zip', 'LICENSE', 'README.md', 'relief-workshop.html']:
    html = html.replace('href="' + name + '"',
                        'href="https://andrewandrade.ca/tools/relief-workshop/' + name + '"')
(root / 'relief-workshop.html').write_bytes(html.encode('utf-8'))

sources = [font, licence, 'index.html', 'style.css', 'build.py', 'package.json', 'LICENSE', 'README.md',
           'CODEX_HANDOFF.md', 'relief-workshop.html', 'tests/core.test.mjs', 'tests/depth.test.mjs',
           'tests/patterns.test.mjs', 'tests/vbit.test.mjs', 'tests/outputs.test.mjs', 'tests/compare.test.mjs', 'tests/workflow.py']
with zipfile.ZipFile(root / 'source.zip', 'w') as archive:
    for path in sorted(sources + modules):
        info = zipfile.ZipInfo(path)
        info.external_attr = 0o100644 << 16
        data = font_bytes if path == font else read(path).encode('utf-8')
        archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED)
