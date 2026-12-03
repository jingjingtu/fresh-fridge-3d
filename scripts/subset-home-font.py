"""Subset the user's installed MiSans Heavy for the homepage headings."""
from pathlib import Path
import json
import sys
from fontTools import subset
from fontTools.ttLib import TTFont

project = Path(__file__).resolve().parent.parent
source = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / 'Library/Fonts/MiSans-Heavy.ttf'
font = TTFont(source)
font.recalcTimestamp = False
if font['OS/2'].fsType & 0x0002:
    raise RuntimeError('The selected font restricts embedding.')
text = ''.join((project / 'landing' / name).read_text() for name in ['index.html', 'main.js', 'style.css'])
text += ''.join(f.read_text() for folder in ['shared','app'] for f in (project / 'landing' / folder).glob('*') if f.suffix in {'.js','.css','.html'})
text += ''.join(chr(c) for c in range(32, 127))
options = subset.Options()
options.flavor = 'woff2'
options.name_IDs = ['*']
options.name_legacy = True
options.name_languages = ['*']
options.layout_features = ['*']
subsetter = subset.Subsetter(options=options)
subsetter.populate(text=text)
subsetter.subset(font)
font.flavor = 'woff2'
destination = project / 'landing/assets/misans-heavy-subset.woff2'
destination.parent.mkdir(parents=True, exist_ok=True)
font.save(destination)
metadata = {
    'family': 'MiSans Heavy', 'weight': 900, 'source': str(source),
    'embeddingFlags': font['OS/2'].fsType, 'characters': len(set(text)),
    'bytes': destination.stat().st_size,
    'copyright': sorted({r.toUnicode() for r in font['name'].names if r.nameID == 0}),
}
(project / 'landing/qa/font-subset.json').write_text(json.dumps(metadata, ensure_ascii=False, indent=2))
print(json.dumps(metadata, ensure_ascii=False, indent=2))
