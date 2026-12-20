import { reverbOutput } from '../src/reverb.ts';

const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function detailedControls(code, info, controls, cycleNote) {
  const { parameters, cycles } = info;
  if (!controls || Object.keys(controls).length !== parameters.length ||
      parameters.some(p => !controls[p.name]?.trim())) {
    throw new Error('Review parameter descriptions for ' + code);
  }
  const rows = parameters.map(p => `
    <tr>
      <th scope="row">${esc(p.name)}<small>${p.min}–${p.max}</small></th>
      <td><b>${p.default}</b></td>
      <td>${esc(controls[p.name])}</td>
    </tr>`).join('');
  const values = [['MKII', cycles.mkii], ['MKI DRAM', cycles.mkiDram], ['MKI SRAM', cycles.mkiSram]];
  if (values.some(([, n]) => !Number.isSafeInteger(n) || n <= 0)) throw new Error('Invalid cycle counts for ' + code);
  if (!cycleNote && new Set(values.map(([, n]) => n)).size > 1) throw new Error('Review cycle note for ' + code);
  const note = cycleNote ?? 'The MKI average is reported in all three fields. Actual load can be higher.';
  return `
    <table aria-label="Controls and raw defaults">
      <thead><tr><th>Knob</th><th>Start</th><th>Function</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <aside>
      <h2>Reported DSP cycles <span>per 32 samples</span></h2>
      <dl>${values.map(([label, count]) => `<div><dt>${label}</dt><dd>${count}</dd></div>`).join('')}</dl>
      <p>${esc(note)}</p>
    </aside>`;
}

export function guideCard({ code, info, author, title, type, summary, setup, sampleBankNote, trackMemoryNote, controls, cycleNote, version, note }) {
  const output = reverbOutput(author, code);
  const params = author === 'minimal' ? detailedControls(code, info, controls, cycleNote)
    : '<h2>Controls · raw defaults</h2><section>' + info.parameters.map(p =>
      `<div><b>${esc(p.name)}</b><span>${p.default}</span></div>`).join('') + '</section>';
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
    .return { margin-top: 24px; padding: 19px 24px; border-left: 7px solid #285781; background: #e6eff7 }
    .return h2 { margin: 0 0 7px; color: #214e76 }
    .return p { font-size: 30px; line-height: 1.28 }
    .sample-bank, .track-memory { margin-top: 26px; padding: 21px 25px; border-left: 7px solid }
    .sample-bank { border-color: #aa570e; background: #fff0d6 }
    .track-memory { border-color: #087566; background: #e4eee8 }
    .sample-bank h2, .track-memory h2 { margin: 0 0 7px }
    .sample-bank h2 { color: #854007 }
    .sample-bank p, .track-memory p { font-size: 30px; line-height: 1.28 }
    section { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-top: 18px }
    section div { display: flex; justify-content: space-between; padding: 14px; background: #e4eee8;
      font: 32px Consolas, monospace; font-variant-numeric: tabular-nums }
    footer { border-top: 2px solid #aebfb9; padding-top: 21px; margin-top: 40px; color: #415b55; font-size: 26px }
    table { border-collapse: collapse; width: 100%; margin-top: 32px; text-align: left; line-height: 1.24 }
    thead th { color: #006a59; font-size: 24px; text-transform: uppercase; letter-spacing: 1.4px; padding-bottom: 12px }
    th, td { padding: 14px 0; vertical-align: top }
    tbody tr { border-top: 2px solid #d6e1dc }
    tbody th { width: 101px; font: bold 34px/1.17 Consolas, monospace; color: #006a59 }
    th small { display: block; margin-top: 3px; font-size: 24px; font-weight: normal; color: #47665f }
    td:nth-child(2) { width: 112px }
    td b { display: inline-block; font: 30px/1.32 Consolas, monospace; width: 72px;
      background: #e4eee8; text-align: center; border-radius: 6px }
    aside { padding: 26px 28px; margin-top: 28px; background: #e4eee8; border-radius: 12px }
    aside h2 { margin: 0; display: flex; justify-content: space-between; align-items: baseline }
    aside h2 span { font-size: 26px; font-weight: normal; letter-spacing: 0; text-transform: none }
    dl { display: grid; grid-template-columns: repeat(3, 1fr); margin: 22px 0; text-align: center }
    dl div + div { border-left: 2px solid #aebfb9 }
    dt { color: #34554f; font-size: 26px }
    dd { margin: 2px 0 0; font: bold 42px/1.1 Consolas, monospace }
    aside p { font-size: 28px; line-height: 1.26; color: #34554f }
    aside + footer { border: 0; padding: 0; margin-top: 22px }
  </style><article>
    <header><strong>${esc(code)}</strong><span>${esc(author)} · ${esc(type)}</span></header>
    <h1>${esc(title)}</h1>
    <p>${esc(summary)}</p>
    ${output ? `<div class="return">
      <h2>${esc(output.mode)} output</h2><p>${esc(output.guide)}</p>
    </div>` : ''}
    ${trackMemoryNote ? `<div class="track-memory">
      <h2>No RAM slot required</h2><p>${esc(trackMemoryNote)}</p>
    </div>` : ''}
    <h2>Setup</h2><p>${esc(setup)}</p>
    ${sampleBankNote ? `<div class="sample-bank">
      <h2>User Sample Bank</h2><p>${esc(sampleBankNote)}</p>
    </div>` : ''}
    ${params}
    <footer><span>MDS ${esc(info.mdsVersion)} · ${esc(version)}</span>
      <span>${esc(note)}</span></footer>
  </article></html>`;
}
