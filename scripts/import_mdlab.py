"""Import active, verified MDLab machine dumps and editorial metadata into the local library.

Usage: python -B scripts/import_mdlab.py PATH_TO_MDLAB
No builds or MIDI. Run render_minimal.mjs and npm run build afterwards.
"""
import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'machines' / 'minimal'
DATA = ROOT / 'scripts' / 'data'
REFERENCE = ROOT / 'tests' / 'fixtures' / 'catalog-reference.json'


def read(path):
    return json.loads(path.read_bytes())


def save(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')


def pin(path):
    return dict(path=path, sha256=hashlib.sha256((ROOT / path).read_bytes()).hexdigest())


def import_machines(lab):
    sys.path.insert(0, str(lab / 'platform' / 'cli'))
    from mdlab.build import verify_revision
    from mdlab.catalog import catalog
    from mdlab.protocol import inspect_package, decode_dump

    # The modular reverb remains in MDLab but is excluded from WebLoader.
    rows = [row for row in catalog(lab)['machines'] if not re.fullmatch(r'RVB-X[1-6]', row['code'])]
    guides = read(DATA / 'minimal-guides.json')
    if set(guides) != {row['code'] for row in rows} or len(guides) != len(rows):
        raise ValueError('Review the guide list before changing the set of imported machines')
    frozen = {m['machine']: m for m in read(lab / 'machines/rvb-m1/docs/versionsfreeze.json')['machines']}
    refs = read(REFERENCE)
    files, library, revisions = {}, {}, {}
    for entry in rows:
        code = entry['code']
        if entry['manufacturer'] != 'minimal' or not re.fullmatch('[A-Z]{3}-[A-Z0-9]{2}', code):
            raise ValueError('Unexpected machine or author: ' + code)
        machine = lab / 'machines' / code.lower()
        latest = read(machine / 'latest.json')
        revision = latest['revision']
        if not re.fullmatch('r[0-9]{4}', revision):
            raise ValueError('Invalid revision: ' + code)
        directory = machine / 'revisions' / revision
        receipt = verify_revision(directory)
        wire = (directory / 'build/machine.syx').read_bytes()
        package, slot = decode_dump(wire)
        info = inspect_package(package)
        wire_hash = hashlib.sha256(wire).hexdigest()
        if (info['category'] + '-' + info['label'] != code or package != (directory / 'build/machine.mds').read_bytes()
                or slot != receipt['slot'] or not 1 <= slot <= 16 or info['mds_version'] != '1.1'
                or any(latest[key] != receipt[key] for key in ('machine', 'revision', 'slot', 'certified', 'package_sha256'))
                or latest['machine'] != machine.name or info['sha256'] != receipt['package_sha256']):
            raise ValueError('Mismatched or unsupported dump: ' + code)
        if machine.name in frozen:
            paired = frozen[machine.name]
            if paired['revision'] != revision or paired['sysex_sha256'] != wire_hash:
                raise ValueError('Frozen stereo pair changed: ' + code)
        files[code + '.syx'] = wire
        library[code] = {key: entry[key] for key in ('title', 'type', 'keywords')}
        revisions[code] = dict(revision=revision, slot=slot, certified=receipt['certified'], sysex_sha256=wire_hash)
        refs['minimal/' + code + '.syx'] = dict(hash=info['sha256'], contentId=info['content_id'], words=info['program_words'])

    files['RVB-05.LICENSE.txt'] = (lab / 'machines/rvb-05/src/LICENSE-Mutable.txt').read_bytes()
    files['RVB-D1.LICENSE.txt'] = (lab / 'machines/rvb-d1/src/LICENSE-dattorro.txt').read_bytes()
    # Do not silently overwrite an edited machine or mix older files into the snapshot.
    for path in OUT.glob('*.syx'):
        if files.get(path.name) != path.read_bytes():
            raise ValueError('Archive the previous dump before replacing it: ' + path.name)
    OUT.mkdir(exist_ok=True)
    for name, data in files.items():
        (OUT / name).write_bytes(data)
    save(OUT / 'library.json', library)
    save(DATA / 'minimal-revisions.json', revisions)
    save(REFERENCE, dict(sorted(refs.items())))
    lockfile = ROOT / 'toolchain.lock.json'
    lock = read(lockfile)
    lock['browser_reference_fixture'] = {
        **pin('tests/fixtures/catalog-reference.json'),
        'source': f"Python mdlab.protocol reference hashes, content IDs and word counts for {len(refs)} machines",
    }
    lock['minimal_mdlab'] = {
        'scope': 'MDLab development snapshot. Earlier minimal entries in this lock are historical.',
        'source': 'MDLab/machines/<code>/revisions/<revision>/build/machine.syx',
        'machine_count': len(library),
        'source_pins': pin('scripts/data/minimal-revisions.json'),
        'metadata': pin('machines/minimal/library.json'),
        'guides': pin('scripts/data/minimal-guides.json'),
        'license': pin('machines/minimal/RVB-05.LICENSE.txt'),
        'dattorro_license': pin('machines/minimal/RVB-D1.LICENSE.txt'),
        'generators': ['scripts/import_mdlab.py', 'scripts/render_minimal.mjs'],
        'card_tools': {'playwright': '1.62.1', 'chrome': '159.0.8154.113', 'fonts': 'Windows Arial and Consolas'},
    }
    save(lockfile, lock)
    print(f'{len(library)} verified MDLab machines imported, {len(refs)} reference packages.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('lab', type=Path)
    import_machines(parser.parse_args().lab.resolve(strict=True))
