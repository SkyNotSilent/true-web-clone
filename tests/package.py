"""Build or check the small, installable True Web Clone archive. Python 3.9+."""
import argparse
import hashlib
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

root = Path(__file__).resolve().parents[1]
skill = root / 'skills' / 'true-web-clone'
target = root / 'docs' / 'download' / 'true-web-clone.zip'
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--check', action='store_true')
options = parser.parse_args()

inputs = [skill / f for f in ['SKILL.md', 'package.json', 'package-lock.json']]
for folder, patterns in {
    'agents': ('*.yaml',),
    'references': ('*.md',),
    'scripts': ('*.mjs',),
    'assets': ('*.html', '*.js'),
}.items():
    for pattern in patterns:
        inputs.extend(sorted((skill / folder).glob(pattern)))

files = {'true-web-clone/' + p.relative_to(skill).as_posix(): p.read_bytes() for p in inputs}
files['true-web-clone/LICENSE'] = (root / 'LICENSE').read_bytes()
studio = root / 'docs' / 'demo' / 'studio.js'
editor = files['true-web-clone/assets/studio.js']
if not options.check:
    target.parent.mkdir(exist_ok=True)
    studio.write_bytes(editor)
    with ZipFile(target, 'w') as archive:
        for name, data in files.items():
            archive.writestr(ZipInfo(name), data, compress_type=ZIP_DEFLATED)
with ZipFile(target) as archive:
    if archive.namelist() != list(files) or any(archive.read(name) != data for name, data in files.items()):
        raise SystemExit('Skill archive differs from source. Run python3 tests/package.py')
if not studio.exists() or studio.read_bytes() != editor:
    raise SystemExit('Demo editor differs from the skill. Run python3 tests/package.py')
print(hashlib.sha256(target.read_bytes()).hexdigest(), target.name, len(files), 'files')
