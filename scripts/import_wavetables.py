"""Import original WTB-03/04 packs and extract individual tables from a private MDLab checkout. No MIDI."""
import argparse
import hashlib
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'wavetables'
COLLECTIONS = ('Misc', 'Shrub', 'Tonverk')


def collect(lab):
    machine = lab / 'machines' / 'wtb-03'
    sys.path.insert(0, str(machine / 'tools'))
    from catalog import series  # Verify metadata, WAV and matching SDS dump before extraction.
    from sds_pcm import sds_messages
    from wtb_pcm import decode_sds
    from wtb3_pack import pack, unpack, decode_header, FORMAT

    records = []
    groups = []
    data = {}
    for category in COLLECTIONS:
        folder = machine / 'Wavetables' / category
        packs = series(folder)
        if not packs:
            raise ValueError(f'No packs in {folder}')
        for source in packs:
            rom = source['rom']
            if source['format'] != FORMAT or source['name'] != f'PACK{rom}' or len(source['entries']) != 8:
                raise ValueError(f'Unexpected format in {folder}')
            original = (folder / source['sysex']).read_bytes()
            if hashlib.sha256(original).hexdigest() != source['sysex_sha256']:
                raise ValueError(f'Original changed during import: {folder}')
            pcm = unpack(decode_sds(original, rom - 1, validator=decode_header))
            pack_file = f'{category}/PACK{rom}.syx'
            data[pack_file] = original
            groups.append(dict(collection=category, name=source['name'], rom=rom, file=pack_file,
                               counts=source['counts'], sha256=source['sysex_sha256']))
            for i, entry in enumerate(source['entries']):
                if not entry:
                    continue
                single = pack([pcm[i]] + [None] * 7)
                wire = b''.join(sds_messages(single, 0))
                decoded = decode_sds(wire, 0, validator=decode_header)
                if decoded != single or unpack(decoded)[0] != pcm[i] or len(pcm[i]) != entry['frames'] * 256:
                    raise ValueError(f'Failed single-table round trip for {entry["name"]}')
                file = f'{category}/{rom:02}-{i}.syx'
                data[file] = wire
                records.append(dict(collection=category, name=entry['name'], frames=entry['frames'],
                                    pack=pack_file, entry=i, file=file, sha256=hashlib.sha256(wire).hexdigest()))
    for file, raw in data.items():
        path = OUT / file
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(raw)
    index = json.dumps(dict(format=FORMAT, packs=groups, tables=records), indent=2, ensure_ascii=False) + '\n'
    (OUT / 'index.json').write_text(index, encoding='utf-8', newline='\n')
    lockfile = ROOT / 'toolchain.lock.json'
    lock = json.loads(lockfile.read_bytes())
    lock['wtb_wavetables'] = {
        'scope': 'WTB-03/04 samples, single-table exports and unchanged source packs',
        'source': 'MDLab/machines/wtb-03/Wavetables',
        'source_pins': {'path': 'wavetables/index.json', 'sha256': hashlib.sha256(index.encode()).hexdigest()},
        'importer': 'scripts/import_wavetables.py',
        'reference_code': {
            path: hashlib.sha256((machine / 'tools' / path).read_bytes()).hexdigest()
            for path in ('catalog.py', 'sds_pcm.py', 'wtb_pcm.py', 'wtb3_pack.py',
                         'packer/js/sds.js', 'packer/js/synth.js', 'packer/js/worklet.js')
        },
    }
    lockfile.write_text(json.dumps(lock, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(f"{len(groups)} original packs, {len(records)} individual tables, {sum(t['frames'] for t in records)} frames")


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('lab', type=Path)
    collect(args.parse_args().lab.resolve(strict=True))
