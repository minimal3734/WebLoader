import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { DemoLink, demoKit } from '../src/demo.ts';
import { Session, Rejected, TimeoutError, SlotBusyError } from '../src/session.ts';
import type { Commit } from '../src/session.ts';
import { CMD, packet, decodePacket, encodePacket, decodeDump, encodeDump, concat, equal } from '../src/protocol.ts';
import type { Packet } from '../src/protocol.ts';
const sample = await decodeDump(new Uint8Array(await readFile(new URL('../machines/dbx/drone-0.5.syx', import.meta.url))));
const replacement = await decodeDump(new Uint8Array(await readFile(new URL('../machines/dbx/kick2-0.9.slot1.syx', import.meta.url))));
class Device extends DemoLink {
  onRead?: (request: Packet) => boolean;
  behavior = ''; sent: Uint8Array[] = []; replies = new Map<string, number>();
  send(raw: Uint8Array) {
    this.sent.push(raw);
    if (raw[6] === 116 && raw[8] === CMD.REQUEST && this.onRead?.(decodePacket(raw))) return;
    if (this.behavior === 'legacy-timeout' && raw[1] === 126) return;
    if (this.behavior === 'in-use' && raw[6] === 83) { this.emit(demoKit([196, ...Array(15).fill(1)])); return; }
    if (this.behavior === 'read-timeout' && raw[6] === 116 && raw[8] === CMD.REQUEST) return;
    if (this.behavior === 'no-read-after-commit' && this.generation > 1 && raw[6] === 116 && raw[8] === CMD.REQUEST) throw new Error('Unexpected dump after commit');
    super.send(raw);
  }
  reply(p: Packet) {
    if (p.command === CMD.NAK && p.body[0] === CMD.CAP_REQUEST && this.behavior === 'wrong-cap-nak') { super.reply({ ...p, body: new Uint8Array([CMD.CAP_REQUEST, 11, 0, 0]) }); return; }
    if (this.behavior === 'slot-nak' && p.command === CMD.ACK && p.body[0] === CMD.HEADER) {
      super.reply({ ...p, command: CMD.NAK, body: new Uint8Array([CMD.HEADER, 10, 0, 0]) });
      return;
    }
    if (p.command === CMD.ACK) {
      const key = p.transaction + ':' + p.sequence, count = (this.replies.get(key) ?? 0) + 1; this.replies.set(key, count);
      if (this.behavior === 'lost' && p.body[0] === CMD.DATA && p.sequence === 0 && count === 1) return;
      if (this.behavior === 'missing-final' && p.body[0] === CMD.END) return;
      if (this.behavior === 'lost-final-once' && p.body[0] === CMD.END && count === 1) return;
      if (this.behavior === 'wrong-final' && p.body[0] === CMD.END) { const body = p.body.slice(); body[6] ^= 1; super.reply({ ...p, body }); return; }
      if (this.behavior === 'nak' && p.body[0] === CMD.DATA) { super.reply({ ...p, command: CMD.NAK, body: new Uint8Array([CMD.DATA, 7, 0, 0]) }); return; }
      if (this.behavior === 'wait') super.reply({ ...p, command: CMD.WAIT, body: new Uint8Array([p.body[0], 0]) });
      if (this.behavior === 'endless-wait') {
        for (let i = 0; i < 30; i++) super.reply({ ...p, command: CMD.WAIT, body: new Uint8Array([p.body[0], 0]) }); return;
      }
      if (this.behavior === 'foreign') {
        super.reply({ ...p, transaction: p.transaction + 1 });
        super.reply({ ...p, slot: p.slot + 1 });
        const corrupted = encodePacket(p); corrupted[10] ^= 1; this.emit(corrupted);
      }
    }
    super.reply(p);
  }
  commands() { return this.sent.filter(raw => raw[6] === 116).map(decodePacket); }
}
const setup = async (behavior = '', compatibility = true) => {
  const link = new Device(); link.behavior = behavior;
  const session = new Session(link, compatibility, { reply: 15, total: 120, read: 100, readBusy: 5, legacy: 50, hold: 1, gap: 1 });
  await session.connect(); return { link, session };
};
test('X20 capability NAK15 enables only the scoped conservative limits', async () => {
  const { session } = await setup(); assert.equal(session.state?.caps.source, 'compatibility'); assert.equal(session.state?.caps.freeBytes, undefined); assert.equal(session.state?.caps.slots, 16);
  await assert.rejects(setup('wrong-cap-nak'), Rejected); await assert.rejects(setup('', false), Rejected);
});
test('NAK12 is empty only for the configured X20 profile; timeout stays unknown', async () => {
  const { link, session } = await setup(); assert.equal((await session.readSlot(1)).status, 'empty');
  session.compatibility = false; await assert.rejects(session.readSlot(1), Rejected);
  session.compatibility = true; link.behavior = 'read-timeout'; await assert.rejects(session.readSlot(1), TimeoutError);
});
const busyRead = (p: Packet) => packet(CMD.WAIT, p.transaction, p.slot, p.sequence, Uint8Array.of(CMD.REQUEST, 11));

test('Queued installs retry only the busy slot read after each commit', async () => {
  const { session, link } = await setup();
  const targets = [await session.readSlot(1), await session.readSlot(2), await session.readSlot(3)];
  link.sent = [];
  const busy = new Set<number>();
  link.onRead = p => {
    if (link.generation === 1 || busy.has(p.slot)) return false;
    busy.add(p.slot); link.reply(busyRead(p)); return true;
  };
  const commits: number[] = [];
  for (const target of targets) await session.install(sample.data, target, () => {}, c => commits.push(c.slot));
  assert.deepEqual(commits, [1, 2, 3]);
  const reads = link.commands().filter(p => p.command === CMD.REQUEST);
  assert.deepEqual(reads.map(p => p.slot + 1), [1, 2, 2, 3, 3]);
  assert.equal(new Set(reads.map(p => p.transaction)).size, reads.length);
  for (const command of [CMD.HEADER, CMD.END]) {
    assert.deepEqual(link.commands().filter(p => p.command === command).map(p => p.slot + 1), commits);
  }
  assert.equal(link.commands().at(-1)?.command, CMD.END);
  assert.equal(link.listeners.size, 0);
});

test('Six queued machines load U01–U06 in order through repeated WAIT/Busy after each commit', async () => {
  const { session, link } = await setup();
  session.timing.read = 1000;
  session.timing.readBusy = 2;
  session.timing.total = 2000;
  const codes = ['RVB-M1', 'RVB-M2', 'RVB-Y1', 'RVB-Y2', 'RVB-Y3', 'DCR-01'];
  const slots = codes.map((_, i) => i + 1);
  const commits: number[] = [];
  const attempts = new Map<number, number>();
  link.onRead = p => {
    const n = (attempts.get(p.slot) ?? 0) + 1;
    attempts.set(p.slot, n);
    if (!p.slot || n > 5) return false;
    link.reply(busyRead(p));
    return true;
  };
  const stages: string[] = [];
  for (const slot of slots) {
    const file = new URL('../machines/minimal/' + codes[slot - 1] + '.syx', import.meta.url);
    const { data } = await decodeDump(new Uint8Array(await readFile(file)));
    await session.install(data, { slot, status: 'empty' }, p => stages.push(p.stage), c => commits.push(c.slot));
    assert.deepEqual(link.memory.get(slot), data);
  }
  assert.deepEqual(commits, slots);
  assert.deepEqual([...attempts.values()], [1, 6, 6, 6, 6, 6]);
  const reads = link.commands().filter(p => p.command === CMD.REQUEST);
  assert.equal(new Set(reads.map(p => p.transaction)).size, reads.length);
  for (const command of [CMD.HEADER, CMD.END]) {
    assert.deepEqual(link.commands().filter(p => p.command === command).map(p => p.slot + 1), slots);
  }
  assert.ok(stages.some(s => /busy/i.test(s)));
  assert.equal(link.listeners.size, 0);
});

test('A stale empty reply after Busy cannot authorize overwriting a changed target', async () => {
  const { session, link } = await setup();
  const target = await session.readSlot(2);
  let first: Packet | undefined;
  link.onRead = p => {
    if (!first) { first = p; link.reply(busyRead(p)); return true; }
    link.reply(packet(CMD.NAK, first.transaction, first.slot, 127, Uint8Array.of(CMD.REQUEST, 12, 0, 0)));
    link.memory.set(2, replacement.data);
    return false;
  };
  await assert.rejects(session.install(sample.data, target, () => {}, () => {}), /Target contents changed/);
  assert(!link.commands().some(p => p.command === CMD.HEADER));
});

test('A dump starting during the busy wait cancels the retry, even for slow data', async () => {
  const { session, link } = await setup();
  const frames = await encodeDump(sample.data, 1, 1);
  link.onRead = p => {
    const reply = (frame: Packet) => link.reply({ ...frame, transaction: p.transaction });
    link.reply(busyRead(p)); reply(frames[0]); link.reply(busyRead(p));
    setTimeout(() => frames.slice(1).forEach(reply), 20);
    return true;
  };
  assert.equal((await session.readSlot(1)).info?.sha256, sample.info.sha256);
  assert.equal(link.commands().filter(p => p.command === CMD.REQUEST).length, 1);
});

test('Only a matching, intact WAIT/Busy for Dump Request schedules a retry', async () => {
  const { session, link } = await setup();
  link.onRead = p => {
    const w = busyRead(p), damaged = encodePacket(w);
    damaged[10] ^= 1; link.emit(damaged);
    link.reply({ ...w, transaction: p.transaction + 1 });
    link.reply({ ...w, slot: p.slot + 1 });
    link.reply({ ...w, sequence: 0 });
    link.reply({ ...w, body: Uint8Array.of(CMD.END, 11) });
    link.reply({ ...w, body: Uint8Array.of(CMD.REQUEST, 9) });
    link.reply({ ...w, body: Uint8Array.of(CMD.REQUEST, 11, 0) });
    return true;
  };
  await assert.rejects(session.readSlot(1), TimeoutError);
  assert.equal(link.commands().filter(p => p.command === CMD.REQUEST).length, 1);
});

const flush = () => new Promise<void>(resolve => setImmediate(resolve));

test('Continuous Busy backs off to 2 s and stops at 30 s without writing', async t => {
  const link = new Device(), session = new Session(link);
  await session.connect();
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 0 });
  const reads: number[] = [];
  link.onRead = p => {
    reads.push(Date.now());
    link.reply(busyRead(p));
    link.reply(busyRead(p));
    return true;
  };
  const stopped = assert.rejects(session.readSlot(1), SlotBusyError);
  await flush();
  for (let ms = 0; ms < 30000; ms += 250) {
    t.mock.timers.tick(250);
    await flush();
  }
  await stopped;
  assert.deepEqual(reads, [0, 250, 750, 1750, ...Array.from({ length: 14 }, (_, i) => 3750 + 2000 * i)]);
  assert.ok(link.commands().every(p => p.command === CMD.CAP_REQUEST || p.command === CMD.REQUEST));
  assert.equal(link.listeners.size, 0);
});

test('A late header after Busy has time for the dump without another request', async t => {
  const { session, link } = await setup();
  const frames = await encodeDump(sample.data, 1, 1);
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] });
  session.timing.readBusy = 90;
  let attempt = 0;
  link.onRead = p => {
    if (++attempt === 1) link.reply(busyRead(p));
    else {
      const reply = (frame: Packet) => link.reply({ ...frame, transaction: p.transaction });
      reply(frames[0]);
      setTimeout(() => frames.slice(1).forEach(reply), 80);
    }
    return true;
  };
  const result = session.readSlot(1);
  await flush();
  t.mock.timers.tick(90);
  await flush();
  t.mock.timers.tick(80);
  assert.equal((await result).info?.sha256, sample.info.sha256);
  assert.equal(attempt, 2);
});

test('Busy wait can be canceled and does not retry silence, NAK or a partial dump', async () => {
  const [header] = await encodeDump(sample.data, 1, 1);
  for (const mode of ['abort', 'silent', 'reject', 'partial']) {
    const { session, link } = await setup();
    const controller = new AbortController();
    let attempts = 0;
    link.onRead = p => {
      if (++attempts === 1) {
        link.reply(busyRead(p));
        if (mode === 'abort') controller.abort();
      } else if (mode !== 'silent') {
        if (mode === 'partial') link.reply({ ...header, transaction: p.transaction });
        link.reply(packet(CMD.NAK, p.transaction, p.slot, 127, Uint8Array.of(CMD.REQUEST, mode === 'partial' ? 12 : 11, 0, 0)));
      }
      return true;
    };
    await assert.rejects(session.readSlot(1, controller.signal), mode === 'abort' ? { name: 'AbortError' } :
      mode === 'silent' ? (e: unknown) => e instanceof TimeoutError && !(e instanceof SlotBusyError) : Rejected);
    assert.equal(attempts, mode === 'abort' ? 1 : 2);
    assert.equal(link.listeners.size, 0);
  }
});

test('The scanned queue cannot address high slots directly', async () => {
  const { link, session } = await setup(); await assert.rejects(session.readSlot(17));
  await assert.rejects(session.upload(sample.data, 17, () => {})); assert.equal(link.commands().filter(p => p.command === CMD.HEADER).length, 0);
});
test('Upload handles WAIT, foreign/corrupt responses and bounded lost packet retry', async () => {
  for (const behavior of ['wait', 'foreign', 'lost']) {
    const { session, link } = await setup(behavior); const commit = await session.upload(sample.data, 2, () => {});
    assert.equal(commit.contentPrefix, sample.info.contentId.slice(0, 16)); assert(equal(link.memory.get(2)!, sample.data));
  }
});
test('NAK, infinite WAIT, missing commit and wrong final content are failures', async () => {
  for (const behavior of ['nak', 'endless-wait', 'missing-final', 'wrong-final']) {
    const { session } = await setup(behavior); await assert.rejects(session.upload(sample.data, 2, () => {}));
  }
});
test('A missing final ACK retries END only and does not duplicate the commit', async () => {
  const { session, link } = await setup('lost-final-once'); await session.upload(sample.data, 1, () => {});
  assert.equal(link.commands().filter(p => p.command === CMD.HEADER).length, 1);
  assert.equal(link.commands().filter(p => p.command === CMD.END).length, 2); assert.equal(link.generation, 2);
});
test('Install rechecks the target and finishes with the commit ACK', async () => {
  const { link, session } = await setup(); link.memory.set(3, sample.data);
  session.state!.caps.freeWords = 1000; session.state!.caps.freeBytes = 4000;
  const target = await session.readSlot(3), commits: Commit[] = [];
  const after = await session.install(replacement.data, target, () => {}, commit => commits.push(commit));
  assert.equal(commits.length, 1);
  assert.equal(after.info?.sha256, replacement.info.sha256); assert.equal(after.slot, 3);
  assert.equal(after.source, 'Confirmed by commit ACK');
  assert.equal(link.commands().at(-1)?.command, CMD.END);
  assert.equal(session.state!.caps.freeWords, undefined); assert.equal(session.state!.caps.freeBytes, undefined);
});
test('A slot assigned to the current kit can be replaced without a kit request', async () => {
  const { link, session } = await setup('in-use');
  link.memory.set(3, sample.data);
  const target = await session.readSlot(3), commits: Commit[] = [];
  link.sent = [];
  const result = await session.install(replacement.data, target, () => {}, c => commits.push(c));
  assert.equal(link.sent.some(raw => raw[6] === 83), false);
  assert.equal(link.commands().filter(p => p.command === CMD.REQUEST).length, 1);
  assert.deepEqual(commits.map(c => c.slot), [3]);
  assert.equal(result.info?.sha256, replacement.info.sha256);
  assert.deepEqual(link.memory.get(3), replacement.data);
});

test('A changed target still stops installation before the upload header', async () => {
  const { link, session } = await setup('in-use');
  link.memory.set(3, sample.data);
  const target = await session.readSlot(3);
  link.memory.set(3, replacement.data);
  await assert.rejects(session.install(replacement.data, target, () => {}, () => {}), /Target contents changed/);
  assert.equal(link.commands().filter(p => p.command === CMD.HEADER).length, 0);
});

test('A device slot-in-use NAK stops the transfer without retry or commit', async () => {
  const { link, session } = await setup('slot-nak');
  link.memory.set(3, sample.data);
  const target = await session.readSlot(3), commits: Commit[] = [];
  await assert.rejects(session.install(replacement.data, target, () => {}, c => commits.push(c)),
    (error: unknown) => error instanceof Rejected && error.reason === 10 && error.reference === CMD.HEADER);
  assert.equal(link.commands().filter(p => p.command === CMD.HEADER).length, 1);
  assert.ok(!link.commands().some(p => p.command === CMD.DATA || p.command === CMD.END));
  assert.equal(commits.length, 0);
  assert.deepEqual(link.memory.get(3), sample.data);
  assert.equal(link.listeners.size, 0);
});
test('Install sends no dump after commit, including cancellation after the ACK', async () => {
  const { link, session } = await setup('no-read-after-commit');
  const target = await session.readSlot(3), abort = new AbortController(), stages: string[] = [];
  link.sent = [];
  const result = await session.install(replacement.data, target, p => stages.push(p.stage), () => abort.abort(), abort.signal);
  assert.equal(result.status, 'occupied'); assert.equal(result.info?.sha256, replacement.info.sha256);
  assert.equal(link.commands().filter(p => p.command === CMD.REQUEST).length, 1); // Target check before upload only.
  assert.equal(link.commands().at(-1)?.command, CMD.END);
  assert.equal(stages.at(-1), 'Loaded'); assert(stages.every(stage => !/readback|compar|backup/i.test(stage)));
});
test('Install needs no IndexedDB access even when browser storage is unavailable', async () => {
  const { link, session } = await setup(), commits: Commit[] = [];
  const target = await session.readSlot(3);
  const original = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB');
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, get() { throw new Error('Storage disabled'); } });
  try { await session.install(replacement.data, target, () => {}, c => commits.push(c)); }
  finally { if (original) Object.defineProperty(globalThis, 'indexedDB', original); else Reflect.deleteProperty(globalThis, 'indexedDB'); }
  assert.equal(commits.length, 1); assert(equal(link.memory.get(3)!, replacement.data));
  assert.equal(link.commands().at(-1)?.command, CMD.END);
});
test('Legacy timeout quarantines subsequent operations until reconnection', async () => {
  const { session, link } = await setup(); link.behavior = 'legacy-timeout'; await assert.rejects(session.identity(), TimeoutError);
  assert.equal(session.needsReconnect, true); const before = link.sent.length;
  await assert.rejects(session.scan(() => {}), /Reconnect/); assert.equal(link.sent.length, before);
});
test('Abort releases the remote NO key and never uploads a package', async () => {
  const { session, link } = await setup(), abort = new AbortController();
  const send = link.send.bind(link);
  link.send = raw => { send(raw); if (raw[6] === 64 && raw[8] === 127) abort.abort(); };
  await assert.rejects(session.prepare(abort.signal), { name: 'AbortError' });
  assert(link.sent.some(raw => raw[6] === 64 && raw[7] === 41 && raw[8] === 0));
  assert.equal(link.commands().filter(p => p.command === CMD.HEADER).length, 0);
});
test('Concurrent operations are rejected without opening another MIDI transaction', async () => {
  const { session, link } = await setup('read-timeout'); const running = session.scan(() => {});
  await assert.rejects(session.scan(() => {}), /already/); await assert.rejects(running); assert.equal(session.busy, false);
});

test('Manual RECV sends the unchanged dump alone, with the destination chosen on the MD', async () => {
  for (const destination of [17, 48]) {
    const link = new Device();
    // Model RECV redirecting storage without changing any ACK address.
    const save = link.memory.set.bind(link.memory);
    link.memory.set = (_, bytes) => save(destination, bytes);
    const session = new Session(link);
    const raw = new Uint8Array(await readFile(new URL('../machines/minimal/RVB-M1.syx', import.meta.url)));
    const parsed = await decodeDump(raw);
    const result = await session.sendSysex(raw, () => {});
    assert.deepEqual(concat(...link.sent), raw);
    assert.deepEqual(link.memory.get(destination), parsed.data);
    assert.equal(link.memory.size, 1);
    assert.ok(!('slot' in result));
    assert.equal(result.wireSlot, parsed.slot);
    assert.equal(result.contentPrefix, parsed.info.contentId.slice(0, 16));
    assert.equal(link.listeners.size, 0);
  }
});

test('Manual RECV preserves wire addresses up to U48 and ignores WAIT, corrupt or unrelated replies', async () => {
  for (const behavior of ['wait', 'foreign', 'lost-final-once']) {
    const { session, link } = await setup(behavior);
    link.sent = [];
    session.state!.enhancedGui = false;
    const file = concat(...(await encodeDump(sample.data, 48, 25)).map(encodePacket));
    const result = await session.sendSysex(file, () => {});
    assert.equal(result.wireSlot, 48);
    assert.ok(link.commands().every(p => p.slot === 47 && p.transaction === 25));
    assert.equal(link.generation, 2);
    assert.equal(link.commands().filter(p => p.command === CMD.HEADER).length, 1);
  }
});

test('Manual RECV requires the final commit and stops on rejection, timeout or wrong contents', async () => {
  const file = concat(...(await encodeDump(sample.data, 1, 23)).map(encodePacket));
  for (const behavior of ['nak', 'endless-wait', 'missing-final', 'wrong-final']) {
    const { session, link } = await setup(behavior);
    link.sent = [];
    await assert.rejects(session.sendSysex(file, () => {}));
    assert.ok(link.commands().length > 0);
    assert.ok(link.commands().every(p => [CMD.HEADER, CMD.DATA, CMD.END].includes(p.command as 1)));
    assert.equal(link.listeners.size, 0);
  }
});

test('Manual RECV rejects corrupt files, closed sessions and cancellation before sending', async () => {
  const { session, link } = await setup();
  link.sent = [];
  const file = concat(...(await encodeDump(sample.data, 1, 33)).map(encodePacket));
  const corrupt = file.slice(); corrupt[10] ^= 1;
  for (const bad of [corrupt, file.slice(0, -1), concat(file, Uint8Array.of(248)), demoKit()]) {
    await assert.rejects(session.sendSysex(bad, () => {}));
  }
  await assert.rejects(session.sendSysex(file, () => {}, AbortSignal.abort()));
  session.needsReconnect = true;
  await assert.rejects(session.sendSysex(file, () => {}), /Reconnect/);
  assert.equal(link.sent.length, 0);
});
