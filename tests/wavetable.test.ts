import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { concat } from '../src/protocol.ts';
import { type Link } from '../src/session.ts';
import { periods, pitchHz } from '../src/audition.ts';
import { decodeWtb, forRom, readSample, sendWaveSample, verifyTable, verifyPack, waveNumber, type Pack, type Table } from '../src/wavetable.ts';

const dir = new URL('../wavetables/', import.meta.url);
const { tables }: { tables: Table[] } = JSON.parse(await readFile(new URL('index.json', dir), 'utf8'));
const get = async (t: Table) => new Uint8Array(await readFile(new URL(t.file, dir)));
const original = await get(tables[0]);
const dump = forRom(original, 4);
const ACK = 127, NAK = 126, WAIT = 124, CANCEL = 125;
const ctrl = (cmd: number, seq = 0, id = 0) => Uint8Array.of(240, 126, id, cmd, seq, 247);

test('All individual files contain only the selected entry and map to WAVE 0, 8, …, 120', async () => {
  assert.deepEqual(['Misc', 'Shrub', 'Tonverk'].map(name => tables.filter(t => t.collection === name).length), [24, 64, 80]);
  assert.equal(new Set(tables.map(t => t.file)).size, 168);
  assert.equal(tables.reduce((n, table) => n + table.frames, 0), 7000);
  for (const [i, t] of tables.entries()) {
    const raw = await get(t), rom = 1 + i % 16;
    const pcm = await verifyTable(t, raw);
    assert.equal(pcm.length, t.frames * 256);
    const target = forRom(raw, rom);
    assert.equal(target[4], rom - 1);
    assert.equal(waveNumber(rom), 8 * (rom - 1));
    assert.deepEqual(decodeWtb(target, rom, t.frames).subarray(256), pcm);
    assert.deepEqual(raw.subarray(5), target.subarray(5));
    assert.equal(raw[4], 0);
  }
  for (const bad of [0, -2, 1.2, 17, 48, NaN]) assert.throws(() => forRom(original, bad));
});

test('Preview uses true source frames and interpolated sweep endpoints at native pitch', async () => {
  const pcm = await verifyTable(tables[0], original);
  const data = periods(pcm);
  assert.equal(data.raw.length, 4);
  assert.deepEqual(data.waves[0], data.raw[0]);
  assert.deepEqual(data.waves[127], data.raw[3]);
  for (let i = 0; i < 4; i++) {
    assert.deepEqual(data.waves[128 + i], Float32Array.from(pcm.subarray(256 * i, 256 * (i + 1)), v => v / 32768));
  }
  assert.ok(data.fractional[64] > 1.5 && data.fractional[64] < 1.52);
  assert.ok(Math.abs(pitchHz(48) - 306.3) < 0.1);
});

type Respond = (m: Uint8Array, respond: (reply: Uint8Array) => void, attempt: number) => void;
function simulate(onMessage?: Respond, source = dump) {
  const wire: Uint8Array[] = [], seen = new Map<number, number>();
  let receive: ((m: Uint8Array) => void) | undefined, at = 0;
  const link: Link = {
    subscribe(callback) {
      assert.equal(receive, undefined);
      receive = callback;
      return () => { receive = undefined; };
    },
    send(m) {
      wire.push(m);
      const send = (r: Uint8Array) => receive?.(r);
      if (m[3] === 3) { at = 21; send(source.slice(0, at)); }
      else if (m[3] === ACK && at < source.length) { send(source.slice(at, at + 127)); at += 127; }
      else if (m[3] === 1 || m[3] === 2) {
        const key = m[3] === 1 ? -1 : m[4];
        const attempt = (seen.get(key) ?? 0) + 1;
        seen.set(key, attempt);
        if (onMessage) onMessage(m, send, attempt); else send(ctrl(ACK, m[3] === 1 ? 0 : m[4]));
      }
    },
  };
  return { link, wire, seen, subscribed: () => !!receive };
}
const fast = { timeout: 20, waitTimeout: 45 };
test('Reject damaged, extra, foreign, truncated and invalid PACK data before sending', async () => {
  const broken = dump.slice(); broken[32] ^= 1;
  const pack = dump.slice(); pack[26] ^= 64; pack[146] ^= 64; // Valid SDS checksum, wrong W3PK magic.
  const dev = simulate();
  for (const bytes of [original, dump.slice(0,-1), concat(dump, Uint8Array.of(0)), broken, pack]) {
    await assert.rejects(sendWaveSample(dev.link, bytes, 4, 4, fast));
  }
  await assert.rejects(verifyTable(tables[1], original));
  assert.equal(dev.wire.length, 0);
});

test('WAIT, NAK, stray ACKs and correct final ACK, followed by full PCM verification', async () => {
  const dev = simulate((m, send, attempt) => {
    const seq = m[3] === 1 ? 0 : m[4];
    if (m[3] === 1) { send(ctrl(WAIT)); send(ctrl(ACK)); }
    else if (!seq && attempt === 1) {
      send(ctrl(ACK, 1)); send(ctrl(ACK, 0, 3)); send(ctrl(ACK).slice(0,5)); send(ctrl(NAK));
    } else send(ctrl(ACK, seq));
  });
  await sendWaveSample(dev.link, dump, 4, 4, fast);
  assert.equal(dev.seen.get(-1), 1); assert.equal(dev.seen.get(0), 2);
  assert.equal(dev.wire.filter(m => m[3] === 3).length, 1);
  assert.equal(dev.wire.at(-1)![3], ACK);
  assert.equal(dev.subscribed(), false);
});

test('A missing final ACK is a failure even after matching ACKs for every earlier packet', async () => {
  const final = (dump.length - 21) / 127 - 1;
  const dev = simulate((m, send) => {
    const seq = m[3] === 1 ? 0 : m[4];
    send(ctrl(ACK, seq, seq === final ? 7 : 0));
  });
  await assert.rejects(sendWaveSample(dev.link, dump, 4, 4, fast), /Missing SDS ACK/);
  assert.equal(dev.seen.get(final), 3);
  assert.ok(!dev.wire.some(m => m[3] === 3));
  assert.equal(dev.wire.at(-1)![3], CANCEL);
});

test('No resend after WAIT timeout or device cancellation, retries bounded after NAK', async () => {
  for (const cmd of [WAIT, CANCEL, NAK]) {
    const dev = simulate((_, send) => send(ctrl(cmd)));
    await assert.rejects(sendWaveSample(dev.link, dump, 4, 4, fast));
    assert.equal(dev.seen.get(-1), cmd === NAK ? 3 : 1);
    assert.ok(!dev.subscribed());
  }
});

test('User abort sends SDS CANCEL and closes the receiver', async () => {
  const ctrl = new AbortController();
  const dev = simulate(() => ctrl.abort());
  await assert.rejects(sendWaveSample(dev.link, dump, 4, 4, { ...fast, signal: ctrl.signal }), /abort/i);
  assert.equal(dev.wire.at(-1)![3], CANCEL);
  assert.ok(!dev.subscribed());
});

test('SDS backup preserves all bytes, including wrapped packet numbers, and readback rejects changes', async () => {
  const big = forRom(await get(tables[2]), 4);
  const full = simulate(undefined, big);
  assert.deepEqual((await readSample(full.link, 4, fast)).bytes, big);
  const changed = dump.slice();
  changed[21 + 10 * 127 + 5] ^= 1;
  changed[21 + 10 * 127 + 125] ^= 1;
  const dev = simulate(undefined, changed);
  await assert.rejects(sendWaveSample(dev.link, dump, 4, 4, fast), /PCM comparison/);
  assert.ok(!dev.subscribed());
});

test('Each original pack matches its eight individual tables in WAVE order, including retargeted samples', async () => {
  const { packs }: { packs: Pack[] } = JSON.parse(await readFile(new URL('index.json', dir), 'utf8'));
  assert.equal(packs.length, 21);
  const seen = new Set<string>();
  for (const pack of packs) {
    const bytes = new Uint8Array(await readFile(new URL(pack.file, dir)));
    const pcm = await verifyPack(pack, bytes);
    const members = tables.filter(t => t.pack === pack.file);
    assert.deepEqual(members.map(t => t.frames), pack.counts);
    assert.deepEqual(members.map(t => t.entry), [0, 1, 2, 3, 4, 5, 6, 7]);
    let cursor = 256;
    for (const t of members) {
      seen.add(t.file);
      assert.equal(t.collection, pack.collection);
      assert.equal(waveNumber(pack.rom, t.entry), (pack.rom - 1) * 8 + t.entry);
      const single = await verifyTable(t, await get(t));
      assert.deepEqual(pcm.subarray(cursor, cursor + single.length), single);
      cursor += single.length;
    }
    assert.equal(cursor, pcm.length);
    assert.deepEqual(decodeWtb(forRom(bytes, 16), 16, pack.counts), pcm);
    assert.throws(() => decodeWtb(bytes, pack.rom, pack.counts[0]));
  }
  assert.equal(seen.size, tables.length);
  assert.equal(waveNumber(16, 7), 127);
  assert.throws(() => waveNumber(1, 8));
});

test('Original pack transfer wraps packet numbers and compares all eight entries after the last ACK', async () => {
  const { packs }: { packs: Pack[] } = JSON.parse(await readFile(new URL('index.json', dir), 'utf8'));
  const pack = packs.find(p => p.file === 'Tonverk/PACK6.syx')!;
  const bytes = forRom(new Uint8Array(await readFile(new URL(pack.file, dir))), 16);
  const dev = simulate(undefined, bytes);
  await sendWaveSample(dev.link, bytes, 16, pack.counts, {timeout: 1000});
  assert.equal(dev.wire.filter(m => m[3] === 3).length, 1);
  assert.equal(dev.wire.filter(m => m[3] === 2).length, Math.ceil(131328 / 40));
  assert.deepEqual(concat(...dev.wire.filter(m => [1, 2].includes(m[3]))), bytes);
  assert.ok(!dev.subscribed());
});
