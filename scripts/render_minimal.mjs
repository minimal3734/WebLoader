// Render the local MDLab documentation as the PNGs expected by the loader.
// Playwright and Chrome are only used to render the cards, never at runtime.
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
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function documentFor(code, info) {
  const { title, type } = entries[code];
  const { summary, setup } = guides[code];
  const { revision, certified } = revisions[code];
  const params = info.parameters.map(p =>
    `<div><b>${esc(p.name)}</b><span>${p.default}</span></div>`).join('');
  return `<!doctype html><html lang="en"><meta charset="utf-8">
  <style>
    * { box-sizing: border-box }
    body { margin: 0; color: #172724; font: 32px/1.33 Arial, sans-serif }
    article { padding: 48px; background: #f9f9f5; border-top: 12px solid #087566 }
    header, footer { display: flex; justify-content: space-between; align-items: center }
    header { font-size: 30px; color: #34554f }
    strong { font: bold 38px Consolas, monospace; color: #006a59 }
    h1 { margin: 28px 0 20px; font-size: 54px; letter-spacing: -1.5px; line-height: 1.08; text-wrap: balance }
    h2 { font-size: 25px; letter-spacing: 2px; margin: 36px 0 12px; color: #006a59; text-transform: uppercase }
    p { margin: 0; text-wrap: pretty }
    section { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 18px }
    section div { display: flex; justify-content: space-between; padding: 14px; background: #e4eee8;
      font: 32px Consolas, monospace; font-variant-numeric: tabular-nums }
    footer { border-top: 2px solid #aebfb9; padding-top: 21px; margin-top: 40px; color: #415b55; font-size: 26px }
  </style><article>
    <header><strong>${esc(code)}</strong><span>minimal · ${esc(type)}</span></header>
    <h1>${esc(title)}</h1>
    <p>${esc(summary)}</p>
    <h2>Setup</h2><p>${esc(setup)}</p>
    <h2>Controls · raw defaults</h2><section>${params}</section>
    <footer><span>MDS ${esc(info.mdsVersion)} · ${esc(revision)}</span>
      <span>${certified ? 'DSP certified' : 'Quick · Development build'}</span></footer>
  </article></html>`;
}

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 880, height: 1400 } });
  for (const code of Object.keys(entries)) {
    const data = new Uint8Array(await readFile(new URL(code + '.syx', library)));
    const { info } = await decodeDump(data);
    if (code !== info.category + '-' + info.label || await sha256(data) !== revisions[code].sysex_sha256) {
      throw new Error('Review the guide for the new package ' + code);
    }
    await page.setContent(documentFor(code, info));
    if (await page.evaluate(() => [...document.querySelectorAll('article, section div')]
      .some(el => el.scrollWidth > el.clientWidth))) throw new Error('Overflow in ' + code);
    await page.locator('article').screenshot({ path: fileURLToPath(new URL(code + '.png', library)) });
  }
  console.log(Object.keys(entries).length + ' minimal guides rendered.');
} finally {
  await browser.close();
}
