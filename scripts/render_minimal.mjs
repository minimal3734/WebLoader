// Render the local MDLab documentation as the PNGs expected by the loader.
// Playwright and Chrome are only used to render the cards, never at runtime.
import { guideCard } from './guide_card.mjs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { decodeDump, sha256 } from '../src/protocol.ts';

const { chromium } = createRequire(import.meta.url)('playwright');
const library = new URL('../machines/minimal/', import.meta.url);
const json = async url => JSON.parse(await readFile(url, 'utf8'));
const entries = await json(new URL('library.json', library));
const guides = await json(new URL('data/minimal-guides.json', import.meta.url));
const revisions = await json(new URL('data/minimal-revisions.json', import.meta.url));

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 880, height: 1400 } });
  for (const code of Object.keys(entries)) {
    const data = new Uint8Array(await readFile(new URL(code + '.syx', library)));
    const { info } = await decodeDump(data);
    if (code !== info.category + '-' + info.label || await sha256(data) !== revisions[code].sysex_sha256) {
      throw new Error('Review the guide for the new package ' + code);
    }
    const { revision, certified } = revisions[code];
    await page.setContent(guideCard({
      code, info, author: 'minimal', ...entries[code], ...guides[code], version: revision,
      note: certified ? 'DSP certified' : 'Quick · Development build',
    }));
    const valid = await page.evaluate(({ parameters, cycles }) => {
      const rows = [...document.querySelectorAll('tbody tr')];
      const counts = [...document.querySelectorAll('dd')].map(el => Number(el.textContent));
      return rows.length === parameters.length && rows.every((row, i) =>
        row.cells[0].firstChild.textContent === parameters[i].name &&
        row.cells[0].querySelector('small').textContent === parameters[i].min + '–' + parameters[i].max &&
        Number(row.cells[1].textContent) === parameters[i].default &&
        row.cells[2].textContent.trim().length > 0) &&
        counts.join() === [cycles.mkii, cycles.mkiDram, cycles.mkiSram].join() &&
        [...document.querySelectorAll('article, header, .return, .sample-bank, .track-memory, th, td, aside, footer')]
          .every(el => el.scrollWidth <= el.clientWidth);
    }, info);
    if (!valid) throw new Error('Check parameters, cycles and layout for ' + code);
    await page.locator('article').screenshot({ path: fileURLToPath(new URL(code + '.png', library)) });
  }
  console.log(Object.keys(entries).length + ' minimal guides rendered.');
} finally {
  await browser.close();
}
