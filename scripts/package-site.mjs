import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const root = new URL('../', import.meta.url);
const catalog = JSON.parse(await readFile(new URL('catalog.json', root), 'utf8'));
const waveIndex = JSON.parse(await readFile(new URL('wavetables/index.json', root), 'utf8'));
const waveFiles = [...waveIndex.tables, ...waveIndex.packs].map(t => 'wavetables/' + t.file);
const names = new Set(['wavetables/index.json', ...waveFiles,
  'catalog.json', 'icon.svg', 'CREDITS.md', 'licenses/GPL-3.0.txt',
  'machines/murdenihcam/NOTICE.md', 'machines/drelva/SMP-G2-NOTICE.md', 'machines/minimal/RVB-05.LICENSE.txt',
  'machines/minimal/RVB-D1.LICENSE.txt',
  'machines/minimal/EXP-G.html', 'machines/minimal/EXP-G.pdf',
  'machines/minimal/EXP-T.html', 'machines/minimal/EXP-T.pdf',
  'machines/minimal/EXP-U.html', 'machines/minimal/EXP-U.pdf',
  ...catalog.machines.flatMap(m => [m.file, m.image])]);
for (const name of names) {
  const destination = new URL(`artifacts/site/${name}`, root);
  await mkdir(new URL('.', destination), { recursive: true });
  await copyFile(new URL(name, root), destination);
}
await writeFile(new URL('artifacts/site/.nojekyll', root), '');
console.log(`Static site: ${fileURLToPath(new URL('artifacts/site/', root))}`);
