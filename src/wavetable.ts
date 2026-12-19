// Original WTB-03 PACK v1 or a single table in entry zero. Only the SDS
// header's sample number changes when retargeting a validated sample.
import { check, equal, sha256 } from './protocol.ts';
import type { Link } from './session.ts';
import { Inbox, TimeoutError } from './session.ts';

interface Source { collection: string; name: string; file: string; sha256: string }
export interface Table extends Source { frames: number; pack: string; entry: number }
export interface Pack extends Source { rom: number; counts: number[] }
export const FRAME = 256;
export function waveNumber(rom: number, entry = 0) {
  check(Number.isInteger(rom) && rom >= 1 && rom <= 16, 'Choose a UW sample slot from ROM1 to ROM16.');
  check(Number.isInteger(entry) && entry >= 0 && entry < 8, 'Invalid WTB entry.');
  return (rom - 1) * 8 + entry;
}

const ACK = 127, NAK = 126, CANCEL = 125, WAIT = 124;
const control = (type: number, seq: number) => Uint8Array.of(240, 126, 0, type, seq, 247);
const isSds = (m: Uint8Array) => m[0] === 240 && m[1] === 126 && m[2] === 0 && m.at(-1) === 247;
function header(m: Uint8Array, rom: number) {
  waveNumber(rom);
  check(m.length === 21 && isSds(m) && m[3] === 1 && m[4] === rom - 1 && m[5] === 0 &&
    m.subarray(1, 20).every(b => b < 128), 'Invalid SDS header or ROM slot.');
  const field = (i: number) => m[i] | m[i + 1] << 7 | m[i + 2] << 14;
  const samples = field(10), bits = m[6];
  check((bits === 16 || bits === 12) && samples > 0, 'Unsupported or empty sample.');
  return { samples, bits, period: field(7), loopStart: field(13), loopEnd: field(16) };
}

function readData(m: Uint8Array, seq: number, bits: number, pcm: Int16Array, offset: number) {
  check(m.length === 127 && isSds(m) && m[3] === 2 && m[4] === seq, 'Unexpected SDS packet.');
  let xor = 0;
  for (let i = 1; i < 126; i++) {
    check(m[i] < 128, 'Invalid SDS data.');
    xor ^= m[i];
  }
  check(xor === 0, 'SDS checksum mismatch.');
  const width = Math.ceil(bits / 7);
  for (let i = 5; i < 125 && offset < pcm.length; i += width) {
    let v = 0;
    for (let j = 0; j < width; j++) v = (v << 7) | m[i + j];
    pcm[offset++] = ((v >> (7 * width - bits)) << (16 - bits)) - 32768;
  }
  return offset;
}

export function decodeWtb(raw: Uint8Array, rom: number, layout: number | number[]) {
  const counts = Array.isArray(layout) ? layout : [layout, 0, 0, 0, 0, 0, 0, 0];
  check(counts.length === 8 && counts.every(n => Number.isInteger(n) && n >= 0 && n <= 128), 'Invalid frame counts.');
  const frames = counts.reduce((total, n) => total + n, 0);
  const info = header(raw.subarray(0, 21), rom);
  check(frames >= 1 &&
    info.bits === 16 && info.period === 31250 && info.samples === FRAME * (1 + frames) &&
    info.loopStart === 0 && info.loopEnd === info.samples - 1 && raw[19] === 127, 'Unexpected WTB sample format.');
  check(raw.length === 21 + 127 * Math.ceil(info.samples / 40), 'Incomplete SDS sample.');
  const pcm = new Int16Array(info.samples);
  for (let i = 21, packet = 0; i < raw.length; i += 127, packet++) {
    readData(raw.subarray(i, i + 127), packet & 127, 16, pcm, packet * 40);
  }
  // Header sums over version 1 followed by eight entry lengths.
  let s1 = 1, s2 = 1;
  for (const n of counts) { s1 += n; s2 += s1; }
  const words = [0x5733, 0x504b, 1, ...counts, s1, s2, 0];
  for (let i = 0; i < FRAME; i++) {
    const expected = i >= 224 ? 0 : (words[i >> 4] & (0x8000 >> (i & 15))) ? 24576 : -24576;
    check(pcm[i] === expected, 'WTB-03 header or frame map mismatch.');
  }
  return pcm;
}

export async function verifyTable(table: Table, raw: Uint8Array) {
  check(await sha256(raw) === table.sha256, 'Wavetable file differs from the catalog.');
  return decodeWtb(raw, 1, table.frames).subarray(FRAME);
}

export async function verifyPack(pack: Pack, raw: Uint8Array) {
  check(await sha256(raw) === pack.sha256, 'Wavetable pack differs from the catalog.');
  return decodeWtb(raw, pack.rom, pack.counts);
}

export function forRom(raw: Uint8Array, rom: number) {
  waveNumber(rom);
  const bytes = Uint8Array.from(raw);
  bytes[4] = rom - 1;
  return bytes;
}

type Report = (stage: string, fraction: number) => void;
export interface SdsOptions { signal?: AbortSignal; report?: Report; timeout?: number; waitTimeout?: number }
function cancel(link: Link, seq: number) {
  try { link.send(control(CANCEL, seq)); } catch { /* The port may already be gone. */ }
}

export async function sendWaveSample(link: Link, raw: Uint8Array, rom: number, layout: number | number[], options: SdsOptions = {}) {
  const { signal, report, timeout = 5000, waitTimeout = 300000 } = options;
  const expected = decodeWtb(raw, rom, layout);
  const total = 1 + (raw.length - 21) / 127;
  signal?.throwIfAborted();
  const box = new Inbox(link);
  let seq = 0;
  try {
    for (let i = 0; i < total; i++) {
      seq = i ? (i - 1) & 127 : 0;
      const frame = i ? raw.subarray(21 + 127 * (i - 1), 21 + 127 * i) : raw.subarray(0, 21);
      let done = false;
      for (let attempt = 0; !done && attempt < 3; attempt++) {
        signal?.throwIfAborted();
        box.queue.length = 0;
        link.send(frame);
        let deadline = Date.now() + timeout, waiting = false;
        while (true) {
          let reply;
          try {
            if (Date.now() >= deadline) throw new TimeoutError();
            reply = await box.next(deadline - Date.now(), signal);
          } catch (e) {
            if (!(e instanceof TimeoutError)) throw e;
            if (waiting) throw new Error('No ACK after SDS WAIT. Transfer unconfirmed.');
            break;
          }
          if (reply.length !== 6 || !isSds(reply) || reply[4] !== seq) continue;
          if (reply[3] === CANCEL) throw new Error('The Machinedrum canceled the sample transfer.');
          if (reply[3] === NAK) break;
          if (reply[3] === ACK) { done = true; break; }
          if (reply[3] === WAIT) {
            if (!waiting) deadline = Date.now() + waitTimeout;
            waiting = true; report?.('Device busy', i / total);
          }
        }
      }
      check(done, 'Missing SDS ACK for packet ' + (i + 1) + ' of ' + total + '. Transfer unconfirmed.');
      report?.('Sending', (i + 1) / total);
    }
  } catch (e) { cancel(link, seq); throw e; }
  finally { box.close(); }

  try {
    const received = await readSample(link, rom, options, expected.length);
    check(received.pcm.every((v, i) => v === expected[i]), 'PCM comparison failed.');
  } catch (e) {
    throw new Error('Sent and acknowledged, but readback was not verified. ' + (e instanceof Error ? e.message : e));
  }
}

// Receive the original SDS messages for a backup, or verify a just-sent table.
export async function readSample(link: Link, rom: number, options: SdsOptions = {}, expectedLength?: number) {
  waveNumber(rom);
  const { signal, timeout = 5000, report } = options;
  signal?.throwIfAborted();
  const box = new Inbox(link);
  let seq = 0;
  try {
    let pcm: Int16Array | undefined, bytes: Uint8Array | undefined, previous: Uint8Array | undefined;
    let bits = 0, offset = 0, at = 21, bad = 0;
    const stage = expectedLength ? 'Verifying' : 'Backing up';
    report?.(stage, 0);
    link.send(Uint8Array.of(240, 126, 0, 3, rom - 1, 0, 247));
    let deadline = Date.now() + timeout;
    while (true) {
      if (Date.now() >= deadline) throw new TimeoutError();
      const m = await box.next(deadline - Date.now(), signal);
      if (!isSds(m)) continue;
      if (m.length === 6 && m[3] === CANCEL && m[4] === seq) throw new Error('Sample read canceled by device.');
      if (!pcm || !bytes) {
        if (m[3] !== 1 || m[4] !== rom - 1 || m[5] !== 0) continue;
        const info = header(m, rom);
        check(!expectedLength || info.samples === expectedLength, 'Readback length mismatch.');
        bits = info.bits;
        pcm = new Int16Array(info.samples);
        bytes = new Uint8Array(21 + 127 * Math.ceil(info.samples / (bits === 16 ? 40 : 60)));
        bytes.set(m);
        link.send(control(ACK, 0));
      } else {
        if (m[3] !== 2) continue;
        if (previous && equal(m, previous)) { link.send(control(ACK, (seq + 127) & 127)); continue; }
        try { offset = readData(m, seq, bits, pcm, offset); }
        catch (e) {
          if (++bad > 5) throw e;
          link.send(control(NAK, seq)); continue;
        }
        bytes.set(m, at); at += m.length; previous = m; bad = 0;
        link.send(control(ACK, seq)); seq = (seq + 1) & 127;
        report?.(stage, offset / pcm.length);
        if (offset === pcm.length) return { pcm, bytes };
      }
      deadline = Date.now() + timeout;
    }
  } catch (e) { cancel(link, seq); throw e; }
  finally { box.close(); }
}
