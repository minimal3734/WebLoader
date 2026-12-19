import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { sha256 } from '../src/protocol.ts';
import { filterMachines, type Machine } from '../src/library.ts';

const root = new URL('../', import.meta.url);
const read = (file: string) => readFile(new URL(file, root));
const { machines }: { machines: Machine[] } = JSON.parse((await read('catalog.json')).toString());
const sources = await read('scripts/data/community.json');
const records = JSON.parse(sources.toString());
const lock = JSON.parse((await read('toolchain.lock.json')).toString());

test('Each community download has one matching package and one valid card', async () => {
  assert.equal(await sha256(sources), lock.community_library.sha256);
  assert.equal(await sha256(await read(lock.browser_reference_fixture.path)), lock.browser_reference_fixture.sha256);
  const counts = { bento909: 8, dbx: 2, drelva: 22, murdenihcam: 15, waftlord: 72 };
  const expected = new Set(Object.keys(records));
  for (const [manufacturer, count] of Object.entries(counts)) {
    const group = filterMachines(machines, { manufacturer });
    assert.equal(group.length, count, manufacturer);
    for (const m of group) {
      const key = manufacturer + '/' + m.code;
      assert.ok(expected.delete(key), key);
      const record = records[key];
      assert.equal(record.file, m.key);
      assert.equal(new URL(record.url).protocol, 'https:');
      assert.equal(record.sha256, m.fileHash);
      assert.equal(await sha256(await read(m.file)), m.fileHash);
      const card = await read(m.image);
      assert.equal(card.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
      if (record.summary) {
        assert.ok(record.setup?.trim());
        assert.equal(card.readUInt32BE(16), 880);
      }
    }
  }
  assert.equal(expected.size, 0);
});

test('Forum handles and repository names find the same authors', () => {
  for (const [manufacturer, aliases] of Object.entries({
    bento909: ['BenjaminThomas', 'Benjamin Thomas'], dbx: ['MonCalamari'],
    drelva: ['rafaelcruz314', 'Rafael Cruz', 'Zzzzzpt'], waftlord: ['wftlrd', 'waft soft'],
  })) {
    const expected = filterMachines(machines, { manufacturer }).map(m => m.key);
    for (const query of aliases) {
      assert.deepEqual(filterMachines(machines, { query }).map(m => m.key), expected, query);
    }
  }
});

test('Both SMP-G2 branches remain independently searchable by author and code', () => {
  const versions = filterMachines(machines, { query: 'SMP-G2' });
  assert.equal(versions.length, 2);
  assert.notEqual(versions[0].contentId, versions[1].contentId);
  for (const [manufacturer, version] of [['drelva', '0.63'], ['murdenihcam', '0.7']]) {
    const found = filterMachines(machines, { query: manufacturer + ' smpg2' });
    assert.deepEqual(found.map(m => m.version), [version]);
    assert.deepEqual(found, filterMachines(versions, { manufacturer }));
  }
});
