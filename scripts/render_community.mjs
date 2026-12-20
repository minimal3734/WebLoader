// Optional offline renderer. The website ships the PNGs and never runs Chrome itself.
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { decodeDump, sha256 } from '../src/protocol.ts';
import { guideCard } from './guide_card.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const library = new URL('../machines/', import.meta.url);
const json = async url => JSON.parse(await readFile(url, 'utf8'));
const records = await json(new URL('data/community.json', import.meta.url));
const entries = new Map();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 880, height: 1400 } });
  let count = 0;
  for (const [key, record] of Object.entries(records)) {
    if (!record.summary) continue; // Keep existing author-supplied cards.
    const [author, code] = key.split('/');
    if (!entries.has(author)) entries.set(author, await json(new URL(author + '/library.json', library)));
    const data = await readFile(new URL(record.file, library));
    const { info } = await decodeDump(new Uint8Array(data));
    if (code !== info.category + '-' + info.label || await sha256(data) !== record.sha256) {
      throw new Error('Review the guide for the new package ' + key);
    }
    await page.setContent(guideCard({
      code, info, author, ...entries.get(author)[code], summary: record.summary, setup: record.setup,
      sampleBankNote: record.sampleBankNote,
      version: info.version ? 'Package v' + info.version : 'USR', note: 'Machinedrum WebLoader',
    }));
    if (await page.evaluate(() => [...document.querySelectorAll('article, header, .return, .sample-bank, section div, footer')]
      .some(el => el.scrollWidth > el.clientWidth))) throw new Error('Overflow in ' + key);
    const path = fileURLToPath(new URL(record.file.replace(/\.syx$/, '.png'), library));
    await page.locator('article').screenshot({ path });
    count++;
  }
  console.log(count + ' community guides rendered.');
} finally {
  await browser.close();
}
