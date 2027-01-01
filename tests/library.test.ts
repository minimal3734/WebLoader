import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { reverbOutput } from '../src/reverb.ts';
import { indexChains } from '../src/chains.ts';
import { decodeDump, sha256 } from '../src/protocol.ts';
import { filterMachines, machineLabel, readEntry, type Machine } from '../src/library.ts';

const root = new URL('../', import.meta.url);
const { machines }: { machines: Machine[] } = JSON.parse(await readFile(new URL('catalog.json', root), 'utf8'));
const codes = (query: string) => filterMachines(machines, { query }).map(m => m.code);

test('Editorial metadata matches the catalog and leaves all package identities intact', async () => {
  const sources = new Map<string, Record<string, unknown>>();
  for (const m of machines) {
    if (!sources.has(m.manufacturer)) {
      const file = new URL('machines/' + m.manufacturer + '/library.json', root);
      sources.set(m.manufacturer, JSON.parse(await readFile(file, 'utf8')));
    }
    const { info } = await decodeDump(new Uint8Array(await readFile(new URL(m.file, root))));
    assert.equal(m.code, info.category + '-' + info.label);
    assert.equal(m.name, info.name);
    assert.equal(m.sha256, info.sha256);
    assert.equal(m.contentId, info.contentId);
    assert.notEqual(m.title, m.code);
    const entry = readEntry(sources.get(m.manufacturer)![m.code], m.key);
    assert.deepEqual(entry, { title: m.title, type: m.type, keywords: m.keywords });
    assert.equal(machineLabel(m), m.title + ' · ' + m.code);
  }
});

test('Search recognizes codes, file names, descriptions and aliases in any order', () => {
  assert.deepEqual(codes('  mO  formant    VOCAL  '), ['SYN-MO']);
  assert.deepEqual(codes('tx8bd'), ['TX8-BD']);
  assert.deepEqual(codes('DBX-K2'), ['DBX-K2']);
  assert.deepEqual(codes('kick2-0.9.slot1.syx'), ['DBX-K2']);
  assert.deepEqual(codes('guirO'), ['MP7-GU']);
  assert.deepEqual(codes('GÜIRO'), ['MP7-GU']);
  assert.deepEqual(codes('kompressor'), ['NFX-BC', 'NFX-FC', 'OTT-01']);
  assert.deepEqual(codes('  '), machines.map(m => m.code));
  assert.deepEqual(codes('no-such-machine'), []);
});

test('The minimal catalog contains the active MDLab snapshot with its original dumps and guides', async () => {
  const local = filterMachines(machines, { manufacturer: 'minimal' });
  const snapshots = JSON.parse(await readFile(new URL('scripts/data/minimal-revisions.json', root), 'utf8'));
  const guides = JSON.parse(await readFile(new URL('scripts/data/minimal-guides.json', root), 'utf8'));
  assert.equal(local.length, 50);
  assert.ok(!local.some(m => /^RVB-X[1-6]$/.test(m.code)));
  assert.deepEqual(codes('Modular Reverb'), []);
  assert.deepEqual(local.map(m => m.code), Object.keys(snapshots).sort());
  assert.deepEqual(Object.keys(guides).sort(), Object.keys(snapshots).sort());
  for (const code of ['NOI-05', 'NFX-DC', 'NFX-OT', 'RVB-MR', 'RVB-XA', 'RVB-XB']) {
    assert.ok(!snapshots[code], code);
  }
  for (const m of local) {
    const source = snapshots[m.code];
    assert.equal(m.mdsVersion, '1.1');
    assert.equal(m.fileHash, source.sysex_sha256);
    assert.equal(m.originalSlot, source.slot);
    assert.equal(m.file, 'machines/minimal/' + m.code + '.syx');
    assert.equal(m.image, 'machines/minimal/' + m.code + '.png');
    const card = await readFile(new URL(m.image, root));
    assert.equal(card.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  }
});

test('All minimal guide controls and DSP declarations match the shipped dumps', async () => {
  const { minimal_mdlab: pins } = JSON.parse(await readFile(new URL('toolchain.lock.json', root), 'utf8'));
  const source = await readFile(new URL(pins.guides.path, root));
  assert.equal(await sha256(source), pins.guides.sha256);
  const guides = JSON.parse(source.toString());
  for (const machine of filterMachines(machines, { manufacturer: 'minimal' })) {
    const { info } = await decodeDump(new Uint8Array(await readFile(new URL(machine.file, root))));
    const { controls, cycleNote } = guides[machine.code];
    assert.deepEqual(Object.keys(controls), info.parameters.map(p => p.name), machine.code);
    for (const p of info.parameters) {
      assert.ok(controls[p.name].trim(), machine.code + '/' + p.name);
    }
    assert.deepEqual(machine.cycles, info.cycles);
    assert.deepEqual(machine.parameters, info.parameters);
    assert.ok(Object.values(info.cycles).every(n => Number.isSafeInteger(n) && n > 0));
    if (new Set(Object.values(info.cycles)).size > 1) assert.ok(cycleNote?.trim(), machine.code);
  }
});

test('User Sample Bank notes cover UW workspace users and their fixed chains', async () => {
  const minimal = JSON.parse(await readFile(new URL('scripts/data/minimal-guides.json', root), 'utf8'));
  const community = JSON.parse(await readFile(new URL('scripts/data/community.json', root), 'utf8'));
  const affected = new Set<string>();
  for (const m of machines) {
    const { data } = await decodeDump(new Uint8Array(await readFile(new URL(m.file, root))));
    // MDS1 import records: word offset, kind, symbol. Service 11 borrows UW RAM, 12 records into it.
    const header = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const start = header.getUint32(48), count = header.getUint16(24);
    for (let i = 0; i < count; i++) {
      const offset = start + i * 4;
      if (data[offset + 2] === 5 && [11, 12].includes(data[offset + 3])) affected.add(m.key);
    }
  }
  for (const members of indexChains(machines).values()) {
    if (members.some(m => affected.has(m.key))) members.forEach(m => affected.add(m.key));
  }
  for (const m of machines) {
    const guide = m.manufacturer === 'minimal' ? minimal[m.code] : community[m.manufacturer + '/' + m.code];
    assert.equal(Boolean(guide?.sampleBankNote?.trim()), affected.has(m.key), m.key);
    if (affected.has(m.key)) assert.ok(guide.summary && guide.setup, m.key);
    if (guide?.trackMemoryNote) assert.ok(!affected.has(m.key), m.key);
    if (m.manufacturer === 'minimal' && ['RVB-K1', 'RVB-K2'].includes(m.code)) {
      assert.match(guide.trackMemoryNote, /R1 and R2 stay free/);
    }
  }
});

test('All reverb cards explain the return and the matching stereo setup', () => {
  const reverbs = machines.filter(m => m.type === 'Reverb' || /\breverb\b/i.test(m.title));
  for (const m of machines) {
    const output = reverbOutput(m.manufacturer, m.code);
    if (!reverbs.includes(m)) {
      assert.equal(output, undefined, m.key);
      continue;
    }
    assert.ok(output, m.key);
    const stereo = m.manufacturer === 'minimal' && /^RVB-[DKMY]/.test(m.code);
    assert.equal(output.mode, stereo ? 'Stereo' : 'Mono', m.key);
    assert.ok(codes(output.mode + ' ' + m.code).includes(m.code), m.key);
    for (const text of [output.hint, output.guide]) {
      if (!stereo) assert.match(text, /decorrelator/i, m.key);
      if (m.code.startsWith('RVB-Y')) assert.match(text, /PAN.*T3.*T4/i, m.key);
    }
  }
});

test('MIX-S titles omit the old search alias and the master queues both mixer tracks', () => {
  const pair = filterMachines(machines, { query: 'MIX-03' });
  assert.deepEqual(pair.map(m => m.code), ['MIX-S1', 'MIX-S2']);
  assert.deepEqual(pair.map(m => m.title), [
    'Four-Channel Stereo Ducking Mixer – Master / Left',
    'Four-Channel Stereo Ducking Mixer – Ducking Controls / Right',
  ]);
  assert.deepEqual(indexChains(machines).get(pair[0].key), pair);
  assert.deepEqual(pair.map(m => m.originalSlot), [1, 2]);
  assert.deepEqual(pair.map(m => m.parameters.map(p => p.name)), [
    ['MIX1', 'MIX2', 'MIX3', 'MIX4', 'PAN1', 'PAN2', 'PAN3', 'PAN4'],
    ['DEP1', 'DEP2', 'DEP3', 'DEP4', 'ATK', 'DEC', 'FORM', 'HOLD'],
  ]);
});

test('ALM-G1 queues the FM bank with matching defaults and original slots', () => {
  const pair = filterMachines(machines, { query: 'Quaid Gigaslope' });
  assert.deepEqual(pair.map(m => [m.code, m.originalSlot]), [['ALM-G1', 12], ['ALM-G2', 13]]);
  assert.deepEqual(indexChains(machines).get(pair[0].key), pair);
  assert.deepEqual(pair.map(m => m.parameters.map(p => p.name)), [
    ['-', '+', 'DIM', 'FUNC', 'AMT', 'SIZE', 'PAR', 'MOTF'],
    ['ROOT', 'QNTZ', 'RATI', 'INDX', 'TIME', 'FDBK', 'CHRD', 'LEN'],
  ]);
  assert.deepEqual(pair.map(m => m.version), ['0.11', '0.3']);
  assert.deepEqual(pair[0].parameters.map(p => p.max), [127, 127, 11, 14, 127, 16, 14, 8]);
  assert.equal(pair[1].parameters[6].max, 31);
  assert.deepEqual(pair[1].parameters.map(p => p.default), [22, 2, 72, 2, 64, 0, 0, 16]);
});

test('EXP chains ship the matching controls, defaults and rhythm references', async () => {
  const guides = JSON.parse(await readFile(new URL('scripts/data/minimal-guides.json', root), 'utf8'));
  const chains = indexChains(machines);
  const hits = codes('FEEL');
  for (const [prefix, slot] of [['EXP-G', 3], ['EXP-T', 7], ['EXP-U', 10]] as const) {
    const master = machines.find(m => m.manufacturer === 'minimal' && m.code === prefix + '1')!;
    const pair = chains.get(master.key)!;
    assert.ok(hits.includes(master.code));
    assert.deepEqual(pair.map(m => [m.code, m.originalSlot]),
      [[prefix + '1', slot], [prefix + '2', slot + 1]]);
    const [, plus, , func, amount, , selection] = master.parameters;
    const gate = prefix === 'EXP-G';
    assert.deepEqual([func.name, func.max], ['FUNC', gate ? 10 : 11]);
    assert.deepEqual([plus.name, plus.min, plus.default, plus.max], ['+', 0, 64, 127]);
    assert.deepEqual(master.parameters.map(p => p.default), [64, 64, 0, 0, 13, 5, 1, 1]);
    assert.equal(selection.name, prefix === 'EXP-T' ? 'SEL' : 'FROM');
    assert.equal(amount.max, prefix === 'EXP-T' ? 32 : 24);
    if (gate) assert.equal(pair[1].parameters[4].name, 'FEEL');
    else {
      assert.equal(pair[1].parameters[1].default, 2);
      assert.match(guides[master.code].controls.FUNC, /FEEL/);
      assert.match(guides[master.code].controls['-'], /timing/);
    }
    const html = await readFile(new URL('machines/minimal/' + prefix + '.html', root), 'utf8');
    assert.ok(html.includes('FEEL</h2>') && html.includes('href="' + prefix + '.pdf"'));
    assert.equal(html.split('class="profile"').length - 1, amount.max);
    assert.ok(html.includes('class="groups"') && !html.includes('<audio'));
    assert.equal(html.includes('id="c8c"'), prefix === 'EXP-T');
    assert.equal(html.includes('class="chords"'), prefix === 'EXP-U');
  }
});

test('RVB-K ships the matching stereo pair with optional delay modulation', async () => {
  const guides = JSON.parse(await readFile(new URL('scripts/data/minimal-guides.json', root), 'utf8'));
  const pins = JSON.parse(await readFile(new URL('scripts/data/minimal-revisions.json', root), 'utf8'));
  const pair = machines.filter(m => m.manufacturer === 'minimal' && m.code.startsWith('RVB-K'));
  assert.deepEqual(pair.map(m => pins[m.code].revision), ['r0004', 'r0005']);
  assert.deepEqual(pair.map(m => m.cycles.mkiDram), [11424, 5950]);
  assert.deepEqual(pair[1].parameters.slice(6).map(p => [p.name, p.default]), [['RATE', 24], ['DPTH', 0]]);
  for (const m of pair) {
    assert.equal(m.parameters.length, 8);
    assert.match(guides[m.code].setup, /K1 r0004 and K2 r0005/);
    assert.match(reverbOutput(m.manufacturer, m.code)!.guide, /K1 left and K2 right/);
  }
});

test('RVB-D ships the matching stereo pair with UW setup and its license', async () => {
  const guides = JSON.parse(await readFile(new URL('scripts/data/minimal-guides.json', root), 'utf8'));
  const pins = JSON.parse(await readFile(new URL('scripts/data/minimal-revisions.json', root), 'utf8'));
  const { minimal_mdlab: { dattorro_license: license } } = JSON.parse(await readFile(new URL('toolchain.lock.json', root), 'utf8'));
  assert.equal(await sha256(await readFile(new URL(license.path, root))), license.sha256);
  const pair = machines.filter(m => m.manufacturer === 'minimal' && /^RVB-D[12]$/.test(m.code));
  assert.deepEqual(pair.map(m => pins[m.code].revision), ['r0007', 'r0006']);
  assert.deepEqual(pair.map(m => m.version), ['0.7', '0.6']);
  assert.match(guides['RVB-D1'].controls.DECY, /110%.*115%.*120%/);
  assert.deepEqual(pair.map(m => m.originalSlot), [11, 12]);
  assert.deepEqual(pair.map(m => m.cycles.mkiDram), [16234, 636]);
  for (const m of pair) {
    assert.match(guides[m.code].setup, /D1 r0007 with D2 r0006/);
    assert.match(guides[m.code].setup, /source, RVB-D1 and RVB-D2 on consecutive tracks/);
    assert.match(guides[m.code].sampleBankNote, /R1.*R2 stays free.*MIX 127/);
    assert.match(reverbOutput(m.manufacturer, m.code)!.guide, /D1 hard left.*D2 hard right.*WDTH/);
  }
});

test('All three RVB-Y guides describe the matching stereo revision set', async () => {
  const guides = JSON.parse(await readFile(new URL('scripts/data/minimal-guides.json', root), 'utf8'));
  const pins = JSON.parse(await readFile(new URL('scripts/data/minimal-revisions.json', root), 'utf8'));
  const y = machines.filter(m => m.manufacturer === 'minimal' && m.code.startsWith('RVB-Y'));
  assert.deepEqual(y.map(m => pins[m.code].revision), ['r0010', 'r0004', 'r0003']);
  assert.deepEqual(y.map(m => m.cycles.mkiDram), [24192, 784, 784]);
  for (const m of y) {
    assert.match(guides[m.code].setup, /T2 LEVEL to 0/);
    assert.equal(m.parameters.length, 8);
  }
});

test('MDLab adaptations can be found by original name, alias or chain', () => {
  assert.deepEqual(codes('exploratory rhythm gate'), ['EXP-G1', 'EXP-G2']);
  assert.deepEqual(codes('exploratory transformations'), ['EXP-T1', 'EXP-T2']);
  assert.deepEqual(codes('exploratory harmony'), ['EXP-U1', 'EXP-U2']);
  assert.deepEqual(codes('hikari monos'), ['NOI-H1', 'NOI-H2']);
  assert.deepEqual(codes('over the top kompressor'), ['OTT-01']);
  assert.deepEqual(codes('ott compressor'), ['OTT-01']);
  assert.deepEqual(codes('Schlappi Interstellar Radio'), ['NOI-03']);
  assert.deepEqual(codes('xaoc oradea'), ['RES-OA']);
  assert.deepEqual(codes('xaoc odessa'), ['SYN-OD']);
  assert.deepEqual(codes('endorphin.es pacific'), ['RVB-08']);
  assert.deepEqual(codes('Moritz Klein Triple Pair'), ['RVB-K1', 'RVB-K2']);
  assert.deepEqual(codes('Dattorro stereo R1'), ['RVB-D1', 'RVB-D2']);
  assert.deepEqual(codes('no RAM slot'), ['RVB-K1', 'RVB-K2']);
  assert.deepEqual(codes('ohne RAM-Slot'), ['RVB-K1', 'RVB-K2']);
  assert.deepEqual(codes('Alesis MIDIVerb P41'), ['RVB-M1', 'RVB-M2']);
  assert.deepEqual(filterMachines(machines, { manufacturer: 'minimal', category: 'NOI', query: 'monos' })
    .map(m => m.title), ['Hikari Monos CV – Voice', 'Hikari Monos CV – Filter Controls']);
});

test('Full codes match exactly, with or without separators and with other terms', () => {
  for (const { code, manufacturer } of machines) {
    for (const query of [code, code.replaceAll('-', ''), code.replaceAll('-', ' '), manufacturer + ' ' + code]) {
      assert.deepEqual([...new Set(codes(query))], [code], query);
    }
  }
});

test('Author, category and sound type combine with the query', () => {
  const filters = { manufacturer: 'waftlord', category: 'MP7', type: 'Kick', query: 'mini pops' };
  const results = filterMachines(machines, filters);
  assert.deepEqual(results.map(m => m.code), ['MP7-BD']);
  assert.deepEqual(filterMachines(machines, { ...filters, manufacturer: 'jmamma' }), []);
  assert.deepEqual(filterMachines(machines, { ...filters, type: 'Filter' }), []);
  assert.ok(filterMachines(machines, { type: 'Kick' }).length > 2);
});

test('Catalog rejects blank titles and invalid keywords and protects decoded fields', () => {
  const entry = { title: 'Analog Kick', type: 'Kick', keywords: ['bass drum'] };
  for (const bad of [undefined, {}, { ...entry, title: ' ' }, { ...entry, keywords: [1] }]) {
    assert.throws(() => readEntry(bad, 'test'), /invalid library metadata/);
  }
  assert.deepEqual(readEntry({ ...entry, name: 'changed', sha256: 'changed' }, 'test'), entry);
});

test('MUT 0.5 aligns both parameter banks on D and H', () => {
  const pair = machines.filter(m => m.manufacturer === 'minimal' && /^MUT-A[12]$/.test(m.code));
  assert.deepEqual(pair.map(m => m.originalSlot), [15, 16]);
  assert.deepEqual(pair.map(m => m.version), ['0.5', '0.5']);
  assert.deepEqual(pair.map(m => m.parameters.map(v => v.name)), [
    ['FREQ', 'RES', 'ENV', 'PAR', 'SENS', 'ATK', 'REL', 'VAL'],
    ['SPD1', 'WAV1', 'DEP1', 'PAR', 'SPD2', 'WAV2', 'DEP2', 'VAL'],
  ]);
  for (const { parameters: p } of pair) {
    assert.deepEqual([p[3], p[7]].map(v => [v.name, v.min, v.max, v.default]), [
      ['PAR', 0, 17, 0], ['VAL', 0, 127, 0],
    ]);
  }
  assert.equal(pair[1].parameters[1].max, 5);
  assert.equal(pair[1].parameters[5].max, 5);
});
