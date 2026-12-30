"""Build a self-contained offline HTML and a reproducible source archive."""
from pathlib import Path
import re
import zipfile

root = Path(__file__).resolve().parent
html = (root / 'index.html').read_text()
css = (root / 'style.css').read_text()
core = re.sub(r'\bexport (?=function)', '', (root / 'core.js').read_text())
app = re.sub(r'^import .*?;\s*', '', (root / 'app.js').read_text(), count=1, flags=re.MULTILINE)
standalone = html.replace('<link rel="stylesheet" href="style.css">', '<style>' + css + '</style>')
standalone = standalone.replace('<script type="module" src="app.js"></script>', '<script>\n(()=>{\n' + core + '\n' + app + '\n})();\n</script>')
# Optional navigation remains available when the offline file has no sibling assets.
for name in ['source.zip', 'LICENSE', 'README.md']:
    standalone = standalone.replace('href="' + name + '"', 'href="https://andrewandrade.ca/tools/relief-workshop/' + name + '"')
(root / 'relief-workshop.html').write_text(standalone)
with zipfile.ZipFile(root / 'source.zip', 'w', zipfile.ZIP_DEFLATED) as archive:
    for path in sorted(root.rglob('*')):
        if path.is_file() and path.name != 'source.zip' and '__pycache__' not in path.parts:
            archive.write(path, path.relative_to(root).as_posix())
