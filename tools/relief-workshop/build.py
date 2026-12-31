"""Assemble the offline editor and deterministic, allowlisted source archive."""
from pathlib import Path
import re
import zipfile

root = Path(__file__).resolve().parent
modules = ['core.js', 'surface.js', 'layers.js', 'art.js', 'svg.js', 'preview.js', 'app.js']


def read(name):
    return (root / name).read_text(encoding='utf-8')


def inline(name):
    source = re.sub(r'^import .*?;\s*', '', read(name), flags=re.MULTILINE)
    return re.sub(r'^export ', '', source, flags=re.MULTILINE)


html = read('index.html').replace('<link rel="stylesheet" href="style.css">',
                                  '<style>\n' + read('style.css') + '\n</style>')
script = '\n'.join(inline(name) for name in modules)
html = html.replace('<script type="module" src="app.js"></script>',
                    '<script>\n(()=>{\n' + script + '\n})();\n</script>')
for name in ['source.zip', 'LICENSE', 'README.md', 'relief-workshop.html']:
    html = html.replace('href="' + name + '"',
                        'href="https://andrewandrade.ca/tools/relief-workshop/' + name + '"')
(root / 'relief-workshop.html').write_bytes(html.encode('utf-8'))

sources = ['index.html', 'style.css', 'build.py', 'package.json', 'LICENSE', 'README.md',
           'CODEX_HANDOFF.md', 'relief-workshop.html', 'tests/core.test.mjs', 'tests/workflow.py']
with zipfile.ZipFile(root / 'source.zip', 'w') as archive:
    for path in sorted(sources + modules):
        info = zipfile.ZipInfo(path)
        info.external_attr = 0o100644 << 16
        archive.writestr(info, read(path).encode('utf-8'), compress_type=zipfile.ZIP_DEFLATED)
