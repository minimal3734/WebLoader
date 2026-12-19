const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function guideCard({ code, info, author, title, type, summary, setup, version, note }) {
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
    <header><strong>${esc(code)}</strong><span>${esc(author)} · ${esc(type)}</span></header>
    <h1>${esc(title)}</h1>
    <p>${esc(summary)}</p>
    <h2>Setup</h2><p>${esc(setup)}</p>
    <h2>Controls · raw defaults</h2><section>${params}</section>
    <footer><span>MDS ${esc(info.mdsVersion)} · ${esc(version)}</span>
      <span>${esc(note)}</span></footer>
  </article></html>`;
}
