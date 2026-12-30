import type { Machine } from './library.ts';
import type { SlotState } from './session.ts';

// Only declared masters expand. Other authors also use letter/digit suffixes
// for unrelated voices, and RVB-01 through RVB-08 are independent reverbs.
const fixedChains = [
  ['minimal', 'ALM-G1', 'ALM-G2'],
  ['minimal', 'EXP-G1', 'EXP-G2'],
  ['minimal', 'EXP-T1', 'EXP-T2'],
  ['minimal', 'EXP-U1', 'EXP-U2'],
  ['minimal', 'MIX-S1', 'MIX-S2'],
  ['minimal', 'MUT-A1', 'MUT-A2'],
  ['minimal', 'NOI-H1', 'NOI-H2'],
  ['minimal', 'NOI-T1', 'NOI-T2'],
  ['minimal', 'RVB-D1', 'RVB-D2'],
  ['minimal', 'RVB-K1', 'RVB-K2'],
  ['minimal', 'RVB-M1', 'RVB-M2'],
  ['minimal', 'RVB-Y1', 'RVB-Y2', 'RVB-Y3'],
];

export function indexChains(catalog: Machine[]) {
  const chains = new Map<string, Machine[]>();
  for (const [author, ...codes] of fixedChains) {
    const members = codes.map(code => catalog.filter(m => m.manufacturer === author && m.code === code));
    if (members.every(matches => matches.length === 0)) continue;
    const invalid = members.findIndex(matches => matches.length !== 1);
    if (invalid >= 0) throw new Error('Missing or ambiguous chain member: ' + author + '/' + codes[invalid]);
    const chain = members.map(([machine]) => machine);
    chains.set(chain[0].key, chain);
  }
  return chains;
}

export const slotName = (n: number) => 'U' + String(n).padStart(2, '0');
export const slotRange = (start: number, count: number) =>
  count === 1 ? slotName(start) : slotName(start) + '–' + slotName(start + count - 1);

type Transfer = { target: SlotState; status: string };
type Placement = { ok: true; items: { machine: Machine; target: SlotState }[] } | { ok: false; error: string };

// Plan the complete range before adding any jobs. Never skip a busy slot or wrap U16.
export function planPlacement(group: Machine[], start: number, slots: SlotState[], jobs: Transfer[]): Placement {
  const lastStart = 16 - group.length + 1;
  if (!Number.isInteger(start) || start < 1 || start > lastStart || !group.length) {
    return { ok: false, error: group.length > 1
      ? group[0].code + ' needs ' + group.length + ' consecutive slots. Start at ' + slotName(lastStart) + ' or earlier.'
      : 'Choose a slot from U01 to U16.' };
  }
  const items = [];
  for (const [offset, machine] of group.entries()) {
    const slot = start + offset;
    const target = slots[slot - 1];
    if (target?.slot !== slot) return { ok: false, error: slotName(slot) + ' is unavailable.' };
    if (jobs.some(job => job.target.slot === slot && job.status !== 'done')) {
      return { ok: false, error: slotName(slot) + ' already has a transfer. Remove it or choose another slot.' };
    }
    items.push({ machine, target: { ...target } });
  }
  return { ok: true, items };
}

// A scan can reveal an occupied follower after an offline placement. Check
// the entire queue before the first write. Session.install still rechecks
// the device separately for every transfer.
export function queueIssue(jobs: Transfer[], slots: SlotState[]) {
  for (const { status, target } of jobs) {
    if (status === 'error') return 'Review and remove the failed transfer for ' + slotName(target.slot) + ' before continuing.';
    if (status !== 'queued') continue;
    const current = slots[target.slot - 1];
    if (!current || current.status === 'unknown') return 'Refresh slots to check ' + slotName(target.slot) + '.';
    if (target.status !== current.status || (current.status === 'occupied' && target.info?.sha256 !== current.info?.sha256)) {
      const reason = target.status === 'unknown' && current.status === 'occupied' ? ' is occupied.' : ' has changed.';
      return slotName(target.slot) + reason + ' Remove and re-add the affected transfer to review the slot.';
    }
  }
}
