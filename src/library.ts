import { reverbOutput } from './reverb.ts';
import type { MachineInfo } from './protocol.ts';

export interface LibraryEntry {
  title: string;
  type: string;
  keywords: string[];
}

export interface Machine extends MachineInfo, LibraryEntry {
  code: string;
  key: string;
  manufacturer: string;
  file: string;
  image: string;
  fileHash: string;
  originalSlot: number;
  fileVersion?: string;
}

export function readEntry(value: unknown, key: string): LibraryEntry {
  const entry = value as Partial<LibraryEntry> | undefined;
  const text = (s: unknown): s is string => typeof s === 'string' && !!s.trim();
  if (!text(entry?.title) || !text(entry.type) || !Array.isArray(entry.keywords) || !entry.keywords.every(text)) {
    throw new Error('Missing or invalid library metadata for ' + key);
  }
  // Restrict editorial metadata to these fields. Keep the decoded package intact.
  return { title: entry.title, type: entry.type, keywords: entry.keywords };
}

export const machineLabel = (machine: Machine) => machine.title + ' · ' + machine.code;

function normalize(value: string) {
  return value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/ß/g, 'ss')
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

// The forum handle, release name and repository owner can all be different.
const authorAliases: Record<string, string[]> = {
  bento909: ['Benjamin Thomas'],
  dbx: ['MonCalamari'],
  drelva: ['Rafael Cruz', 'rafaelcruz314', 'Zzzzzpt'],
  waftlord: ['wftlrd', 'waft soft'],
};

function searchText(machine: Machine) {
  const fields = [machine.title, machine.code, machine.type, machine.manufacturer,
    machine.name, machine.category, machine.key, ...(authorAliases[machine.manufacturer] ?? []), ...machine.keywords];
  const output = reverbOutput(machine.manufacturer, machine.code);
  if (output) fields.push(output.mode);
  return fields.map(field => {
    const words = normalize(field);
    return words + ' ' + words.replaceAll(' ', '');
  }).join(' ');
}

export interface Filters { query?: string; manufacturer?: string; category?: string; type?: string }

export function filterMachines(machines: Machine[], filters: Filters) {
  const query = normalize(filters.query ?? '');
  const terms = query.split(' ').filter(Boolean);
  // Keep complete device codes together, even inside a longer query like "jmamma NFX-CH".
  const phrase = ' ' + query + ' ';
  const code = query && machines.find(m => {
    const spaced = normalize(m.code);
    const compact = spaced.replaceAll(' ', '');
    return phrase.includes(' ' + spaced + ' ') || phrase.includes(' ' + compact + ' ')
      || query.replaceAll(' ', '') === compact;
  })?.code;
  return machines.filter(m => {
    if (code && m.code !== code) return false;
    if (filters.manufacturer && filters.manufacturer !== m.manufacturer) return false;
    if (filters.category && filters.category !== m.category) return false;
    if (filters.type && filters.type !== m.type) return false;
    if (!terms.length) return true;
    const search = searchText(m);
    return terms.every(term => search.includes(term));
  });
}
