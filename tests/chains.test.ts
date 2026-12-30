import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { indexChains, planPlacement, queueIssue, slotRange } from '../src/chains.ts';
import type { Machine } from '../src/library.ts';
import type { SlotState } from '../src/session.ts';

const { machines }: { machines: Machine[] } = JSON.parse(await readFile(new URL('../catalog.json', import.meta.url), 'utf8'));
const chains = indexChains([...machines].reverse());
const group = (code: string) => {
  const m = machines.find(m => m.code === code)!;
  return chains.get(m.key) ?? [m];
};
const slots: SlotState[] = Array.from({ length: 48 }, (_, i) => ({ slot: i + 1, status: 'unknown' }));

test('Only declared MDLab masters expand, independently of catalog order and search', () => {
  const expected = { 'ALM-G1': 2, 'EXP-G1': 2, 'EXP-T1': 2, 'EXP-U1': 2, 'MIX-S1': 2, 'MUT-A1': 2, 'NOI-H1': 2, 'NOI-T1': 2, 'RVB-D1': 2, 'RVB-K1': 2, 'RVB-M1': 2, 'RVB-Y1': 3 };
  assert.equal(chains.size, Object.keys(expected).length);
  for (const [master, length] of Object.entries(expected)) {
    const codes = Array.from({ length }, (_, i) => master.slice(0, -1) + (i + 1));
    assert.deepEqual(group(master).map(m => m.code), codes);
    for (const member of codes.slice(1)) assert.equal(group(member).length, 1);
  }
  for (const code of ['RVB-01', 'RVB-08', 'OTT-01', 'NFX-D1', 'SYN-O1', 'SYN-F1']) {
    assert.equal(group(code).length, 1);
  }
  const foreign = { ...group('RVB-Y1')[0], key: 'other/RVB-Y1.syx', manufacturer: 'other' };
  assert.ok(!indexChains([...machines, foreign]).has(foreign.key));
});

test('A missing or duplicate chain member cannot silently produce a shorter chain', () => {
  assert.throws(() => indexChains(machines.filter(m => m.code !== 'RVB-Y3')), /RVB-Y3/);
  assert.throws(() => indexChains([...machines, group('NOI-H2')[0]]), /NOI-H2/);
});

test('Chains cross row boundaries and use consecutive targets through U16', () => {
  for (const members of chains.values()) {
    for (let start = 1; start <= 16; start++) {
      const plan = planPlacement(members, start, slots, []);
      assert.equal(plan.ok, start + members.length - 1 <= 16);
      if (plan.ok) {
        assert.deepEqual(plan.items.map(p => p.target.slot), members.map((_, i) => start + i));
        assert.deepEqual(plan.items.map(p => p.machine), members);
      } else {
        assert.ok(!('items' in plan));
      }
    }
  }
  assert.equal(slotRange(4, 6), 'U04–U09');
  assert.equal(slotRange(16, 1), 'U16');
  for (const start of [0, -1, 0.5, 17, 48, NaN]) assert.ok(!planPlacement(group('NOI-H2'), start, slots, []).ok);
});

test('A pending transfer anywhere blocks the entire group and leaves the queue intact', () => {
  for (const status of ['queued', 'running', 'error']) {
    for (const index of [3, 4, 5]) {
      const existing = [{ target: slots[index], status }];
      const plan = planPlacement(group('RVB-Y1'), 4, slots, existing);
      assert.ok(!plan.ok && !('items' in plan));
      assert.deepEqual(existing, [{ target: slots[index], status }]);
    }
  }
});

test('Occupied targets retain their own snapshots for review and completed transfers are not conflicts', () => {
  const scanned = structuredClone(slots);
  scanned[3].status = 'empty';
  scanned[4] = { slot: 5, status: 'occupied', info: group('OTT-01')[0] };
  const plan = planPlacement(group('NOI-H1'), 4, scanned, [{ target: scanned[4], status: 'done' }]);
  assert.ok(plan.ok);
  scanned[4].status = 'unknown';
  assert.equal(plan.items[0].target.status, 'empty');
  assert.equal(plan.items[1].target.status, 'occupied');
  assert.equal(plan.items[1].target.info?.sha256, group('OTT-01')[0].sha256);
});

test('A failed chain member cannot be silently skipped on the next load', () => {
  const scanned = slots.map(s => ({ ...s, status: 'empty' as const }));
  const jobs = ['done', 'error', 'queued'].map((status, i) => ({ status, target: scanned[i] }));
  assert.match(queueIssue(jobs, scanned)!, /failed transfer.*U02/);
  jobs[1].status = 'queued';
  assert.equal(queueIssue(jobs, scanned), undefined);
  const changed: SlotState[] = [...scanned];
  changed[1] = { slot: 2, status: 'occupied', info: group('OTT-01')[0] };
  assert.match(queueIssue(jobs, changed)!, /U02 has changed/);
});

test('An offline chain with a newly discovered conflict is blocked before the first transfer', () => {
  const plan = planPlacement(group('RVB-Y1'), 4, slots, []);
  assert.ok(plan.ok);
  const jobs = plan.items.map(({ target }) => ({ target, status: 'queued' }));
  assert.match(queueIssue(jobs, slots)!, /Refresh.*U04/);
  const scanned = structuredClone(slots);
  for (const job of jobs) {
    const index = job.target.slot - 1;
    scanned[index].status = 'empty';
    if (index !== 4) job.target = { ...scanned[index] };
  }
  scanned[4] = { slot: 5, status: 'occupied', info: group('OTT-01')[0] };
  assert.match(queueIssue(jobs, scanned)!, /U05 is occupied/);
  jobs[1].target = { ...scanned[4] };
  assert.equal(queueIssue(jobs, scanned), undefined);
  scanned[4].info = group('NOI-H2')[0];
  assert.match(queueIssue(jobs, scanned)!, /U05 has changed/);
  jobs[1].status = 'done';
  assert.equal(queueIssue(jobs, scanned), undefined);
});
