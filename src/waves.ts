import './waves.css';
import { Audition, periods, pitchHz, type Periods } from './audition.ts';
import { paint } from './waveform.ts';
import { download } from './download.ts';
import { forRom, readSample, sendWaveSample, verifyPack, verifyTable, waveNumber, type Pack, type Table } from './wavetable.ts';
import type { Session } from './session.ts';

interface Host {
  busy(): boolean;
  connected(): boolean;
  connect(): void;
  cancel(): void;
  run(task: (session: Session, signal: AbortSignal) => Promise<void>): Promise<void>;
}
const markup = `
  <section class="panel wt-library">
    <div class="wt-row"><h2>Wavetables</h2><span id="wt-count" class="count"></span></div>
    <input id="wt-search" type="search" aria-label="Search wavetables" placeholder="Search wavetables">
    <div id="wt-categories" aria-label="Collection">
      <button>All</button><button>Misc</button><button>Shrub</button><button>Tonverk</button>
    </div>
    <div id="wt-list"></div>
  </section>
  <section class="panel wt-preview" aria-label="Wavetable preview">
    <div class="wt-row">
      <div><span id="wt-source" class="eyebrow"></span><h2 id="wt-title">Loading…</h2></div>
      <button id="wt-play" type="button" disabled>▶ Play</button>
    </div>
    <div id="wt-graph">
      <div class="wt-row wt-legend"><span>Frame stack</span><strong id="wt-frame-label"></strong></div>
      <canvas id="wt-stack" role="img" aria-label="Wavetable frames, current wave highlighted"></canvas>
      <div class="wt-row wt-legend"><span>Waveform</span><span>256 samples</span></div>
      <canvas id="wt-cycle" role="img" aria-label="Current waveform"></canvas>
    </div>
    <div class="wt-step">
      <button id="wt-prev" aria-label="Previous frame">−</button>
      <input id="wt-frame" type="range" min="1" max="64" step="1" value="1" aria-label="Frame">
      <button id="wt-next" aria-label="Next frame">+</button>
    </div>
    <div id="wt-mode" class="wt-row">
      <label><input id="wt-sweep" type="checkbox" checked> Auto sweep</label>
      <select id="wt-time" aria-label="Sweep time"><option value="2">2 seconds</option><option value="4" selected>4 seconds</option><option value="8">8 seconds</option><option value="16">16 seconds</option></select>
    </div>
    <div class="wt-knobs">
      <label>Pitch · PTC1 <output id="wt-hz"></output><input type="range" min="0" max="127" value="48" id="wt-pitch"></label>
      <label>Volume <output id="wt-pct"></output><input type="range" min="0" max="100" value="35" id="wt-volume"></label>
    </div>
    <p id="wt-error" role="status" class="dialog-message"></p>
  </section>
  <aside class="panel wt-load" aria-label="Load sample">
    <h2>Load to UW</h2>
    <p class="wt-sub">WTB-03 &amp; WTB-04 · Machinedrum UW</p>
    <div class="wt-scope" role="group" aria-label="Transfer size">
      <button id="wt-single" aria-pressed="true">Single table</button>
      <button id="wt-full" aria-pressed="false">Full pack</button>
    </div>
    <select id="wt-packs" aria-label="Original pack" hidden></select>
    <div class="wt-row"><label for="wt-rom">Sample slot</label><select id="wt-rom"></select></div>
    <div class="wt-destination">
      <div class="wt-row"><strong id="wt-slot"></strong><span>→</span><strong id="wt-wave"></strong></div>
      <span id="wt-target"></span><span id="wt-samples"></span>
    </div>
    <div id="wt-members" aria-label="Pack contents" hidden></div>
    <p class="wt-sub" id="wt-caution"></p>
    <button id="wt-load" class="primary">Connect MIDI</button>
    <button id="wt-download">Download SysEx</button>
    <button id="wt-backup" class="text-button">Back up sample slot</button>
    <div id="wt-transfer" hidden>
      <progress id="wt-progress" max="1" value="0" aria-label="Sample transfer progress"></progress>
      <button id="wt-cancel">Cancel transfer</button>
    </div>
    <p id="wt-status" role="status"></p>
    <hr>
    <h3>On the Machinedrum</h3>
    <p class="wt-sub">Set WAVE to the value shown above. Turn POS to move through the frames. The preview plays one voice without warp or effects.</p>
  </aside>
  <dialog id="wt-confirm" aria-labelledby="wt-confirm-title">
    <form method="dialog" class="dialog-heading"><h2 id="wt-confirm-title"></h2><button class="icon-button" aria-label="Close transfer review">×</button></form>
    <p id="wt-summary"></p>
    <p>Stop playback and keep the current UW sample bank selected. This replaces the entire slot, including any other tables it contains. The sample will be read back and checked.</p>
    <label class="wt-check"><input id="wt-safe" type="checkbox"> The slot is empty or I have a backup.</label>
    <button id="wt-send" class="primary" disabled>Send wavetable</button>
  </dialog>`;

export function waveBrowser(root: HTMLElement, host: Host) {
  root.innerHTML = markup;
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>('#wt-' + id)!;
  const input = (id: string) => $<HTMLInputElement>(id);
  const button = (id: string) => $<HTMLButtonElement>(id);
  const rom = $<HTMLSelectElement>('rom'), speed = $<HTMLSelectElement>('time');
  const dialog = $<HTMLDialogElement>('confirm');
  const frame = input('frame'), sweep = input('sweep'), search = input('search');
  const stack = $<HTMLCanvasElement>('stack'), cycle = $<HTMLCanvasElement>('cycle');
  const player = new Audition();
  let tables: Table[] = [], selected: Table | undefined, bytes: Uint8Array | undefined;
  let collection = 'All', data: Periods | undefined, pos = 0, playing = false, loading = false;
  let open = false, sending = false, revision = 0, playToken = 0;
  let filtered: Table[] = [], packs: Pack[] = [];
  let full = false, singleRom = '1';
  const packMenu = $<HTMLSelectElement>('packs');
  const currentPack = () => packs.find(p => p.file === selected?.pack);
  const scope = () => full ? currentPack() : selected;
  function showContents() {
    const group = currentPack();
    packMenu.hidden = !full;
    packMenu.value = group?.file ?? '';
    $('members').hidden = !full || !group;
    button('single').setAttribute('aria-pressed', String(!full));
    button('full').setAttribute('aria-pressed', String(full));
    if (!full || !group) return;
    const entries = tables.filter(t => t.pack === group.file);
    $('members').replaceChildren(...entries.map(t => {
      const row = document.createElement('button');
      row.setAttribute('aria-pressed', String(t === selected));
      row.innerHTML = '<span></span><strong></strong>';
      row.children[0].textContent = 'WAVE ' + waveNumber(+rom.value, t.entry);
      row.children[1].textContent = t.name;
      row.onclick = () => pickMember(t);
      return row;
    }));
  }
  function pickMember(table: Table) {
    if (!filtered.includes(table)) {
      collection = table.collection; search.value = ''; list(table);
    } else void select(table);
    const row = $('list').querySelector<HTMLElement>('.wt-item[aria-pressed=true]');
    if (row) $('list').scrollTop += row.getBoundingClientRect().top - $('list').getBoundingClientRect().top;
  }
  function changeScope(asPack: boolean) {
    if (asPack === full) return;
    if (asPack) singleRom = rom.value;
    full = asPack;
    rom.value = full ? String(currentPack()?.rom ?? 1) : singleRom;
    $('status').textContent = '';
    showContents(); refresh();
  }
  button('full').onclick = () => changeScope(true);
  button('single').onclick = () => changeScope(false);
  packMenu.onchange = () => {
    const first = tables.find(t => t.pack === packMenu.value);
    if (first) pickMember(first);
  };

  for (let i = 1; i <= 16; i++) rom.add(new Option('ROM' + i, String(i)));
  function refresh() {
    const n = Number(rom.value), connected = host.connected(), busy = host.busy();
    $('slot').textContent = 'ROM' + n;
    const source = scope();
    const counts = source && 'counts' in source ? source.counts : undefined;
    $('wave').textContent = selected ? 'WAVE ' + waveNumber(n, full ? selected.entry : 0) : '—';
    $('target').textContent = source && selected ? (counts
      ? source.collection + ' · ' + source.name + ' · ' + counts.filter(Boolean).length + ' tables'
      : selected.name + ' · ' + selected.frames + ' frames') : 'Select a wavetable';
    const samples = selected ? 256 * (1 + (counts ? counts.reduce((a, b) => a + b, 0) : selected.frames)) : 0;
    $('samples').textContent = samples ? samples.toLocaleString('en-GB') + ' samples · ' + (samples / 512) + ' KiB PCM' : '';
    $('caution').textContent = 'Sending replaces all of ROM' + n + ' in the current UW sample bank.' +
      (samples > 102912 ? ' This pack exceeds the largest sample tested on MKI UW. Check available memory.' : '');
    button('load').textContent = connected ? 'Load ' + (full ? 'pack' : 'table') + ' to ROM' + n : 'Connect MIDI';
    button('load').disabled = busy || !bytes;
    button('backup').disabled = busy || !connected;
    button('download').disabled = sending || !bytes;
    button('play').disabled = sending || !data;
    button('play').textContent = playing ? '■ Stop' : '▶ Play';
    button('play').setAttribute('aria-pressed', String(playing));
    rom.disabled = packMenu.disabled = button('full').disabled = button('single').disabled = sending;
    $('members').inert = sending;
    $('transfer').hidden = !sending;
    for (const id of ['prev', 'next', 'frame', 'sweep']) input(id).disabled = !data || sending;
    speed.disabled = !sweep.checked;
    $('hz').textContent = input('pitch').value + ' · ' + pitchHz(+input('pitch').value).toFixed(1) + ' Hz';
    $('pct').textContent = input('volume').value + '%';
    for (const id of ['library', 'preview']) root.querySelector<HTMLElement>('.wt-' + id)!.inert = sending;
  }

  function draw() {
    if (!data || !open) return;
    const i = pos >= 128 ? pos - 128 : Math.round(data.fractional[pos]);
    frame.value = String(i + 1);
    $('frame-label').textContent = (i + 1) + ' / ' + data.raw.length;
    frame.setAttribute('aria-valuetext', $('frame-label').textContent);
    button('prev').disabled = i === 0;
    button('next').disabled = i === data.raw.length - 1;
    paint(stack, cycle, data, pos);
  }
  function update(replace = false) {
    if (playing && data) player.update(true, sweep.checked, +input('pitch').value, +speed.value,
      +input('volume').value, pos, replace ? data : undefined);
    refresh(); draw();
  }
  function stop() {
    playToken++;
    playing = false;
    player.stop();
    refresh();
  }
  function fail(error: unknown) {
    $('error').textContent = error instanceof Error ? error.message : String(error);
    stop();
  }
  function manual(index: number) {
    if (!data) return;
    sweep.checked = false;
    pos = 128 + Math.max(0, Math.min(data.raw.length - 1, index));
    update();
  }
  function setSweep() {
    if (!data) return;
    if (sweep.checked) {
      if (pos >= 128) pos = Math.round((pos - 128) * 127 / Math.max(1, data.raw.length - 1));
      update();
    } else manual(+frame.value - 1);
  }
  const track = (p: number) => { if (playing && sweep.checked && p < 128) { pos = p; draw(); } };
  button('play').onclick = async () => {
    if (playing) { stop(); return; }
    const token = ++playToken;
    try {
      $('error').textContent = '';
      await player.start(track);
      if (token !== playToken || !data || !open) return;
      playing = true; update(true);
    } catch (e) { fail(e); }
  };
  frame.oninput = () => manual(+frame.value - 1);
  button('prev').onclick = () => manual(+frame.value - 2);
  button('next').onclick = () => manual(+frame.value);
  sweep.onchange = setSweep;
  for (const el of [input('pitch'), input('volume'), speed]) el.oninput = () => update();
  new ResizeObserver(draw).observe(stack);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  window.addEventListener('pagehide', stop);
  function resetResults() {
    search.value = ''; collection = 'All'; list();
    search.focus();
  }
  function list(preferred?: Table) {
    const terms = search.value.toLowerCase().trim().split(/\s+/);
    filtered = tables.filter(t => (collection === 'All' || t.collection === collection)
      && terms.every(term => (t.collection + ' ' + t.name).toLowerCase().includes(term)));
    $('count').textContent = filtered.length + ' / ' + tables.length;
    for (const b of $('categories').querySelectorAll('button')) b.setAttribute('aria-pressed', String(collection === b.textContent));
    const results = $('list');
    results.replaceChildren(...filtered.map(table => {
      const row = document.createElement('button');
      row.className = 'wt-item';
      row.setAttribute('aria-pressed', String(selected === table));
      row.innerHTML = '<strong></strong><span></span><small></small>';
      row.children[0].textContent = table.name;
      row.children[1].textContent = table.collection;
      row.children[2].textContent = table.frames + ' frames';
      row.onclick = () => { void select(table); };
      return row;
    }));
    results.scrollTop = 0;
    if (!filtered.length) {
      results.textContent = 'No matching wavetables. ';
      const reset = document.createElement('button');
      reset.className = 'text-button'; reset.textContent = 'Reset filters'; reset.onclick = resetResults;
      results.append(reset);
    }
    if (preferred) void select(preferred);
    else if (!filtered.includes(selected!)) void select(filtered[0]);
  }
  async function select(table?: Table) {
    const token = ++revision;
    if (playing) player.stop();
    if (full && table && selected?.pack !== table.pack) rom.value = String(packs.find(p => p.file === table.pack)!.rom);
    selected = table;
    showContents();
    bytes = undefined; data = undefined; pos = 0;
    $('status').textContent = ''; $('error').textContent = '';
    $('title').textContent = table?.name ?? 'No match';
    $('source').textContent = table ? table.collection + ' · ' + currentPack()!.name : 'Change your search';
    $('frame-label').textContent = '—';
    for (const canvas of [stack, cycle]) canvas.getContext('2d')!.clearRect(0, 0, canvas.width, canvas.height);
    $('list').querySelectorAll('.wt-item').forEach((row, i) => row.setAttribute('aria-pressed', String(filtered[i] === table)));
    refresh();
    if (!table) { stop(); return; }
    try {
      const res = await fetch('./wavetables/' + table.file);
      if (!res.ok) throw new Error('Could not load ' + table.name + '.');
      const raw = new Uint8Array(await res.arrayBuffer());
      const pcm = await verifyTable(table, raw);
      if (token !== revision) return;
      bytes = raw; data = periods(pcm);
      frame.max = String(table.frames);
      pos = sweep.checked ? 0 : 128;
      if (playing && open) {
        await player.start(track);
        if (token !== revision) return;
      }
      update(true);
    } catch (e) { if (token === revision) fail(e); }
  }
  search.oninput = () => list();
  $('categories').onclick = e => {
    const b = (e.target as HTMLElement).closest('button');
    if (b) { collection = b.textContent!; list(); }
  };
  rom.onchange = () => { $('status').textContent = ''; showContents(); refresh(); };

  async function sampleBytes(source: Table | Pack, target: number) {
    if ('counts' in source) {
      const res = await fetch('./wavetables/' + source.file);
      if (!res.ok) throw new Error('Could not load pack.');
      const raw = new Uint8Array(await res.arrayBuffer());
      await verifyPack(source, raw);
      return forRom(raw, target);
    }
    const raw = bytes!;
    await verifyTable(source, raw);
    return forRom(raw, target);
  }
  button('download').onclick = async () => {
    const source = scope(), target = +rom.value;
    if (!bytes || !source) return;
    try {
      const name = source.name.replace(/[^A-Za-z0-9_-]+/g, '-');
      download(await sampleBytes(source, target), source.collection + '-' + name + '-ROM' + target + '.syx');
    } catch (e) { $('status').textContent = e instanceof Error ? e.message : String(e); }
  };
  function destination(source: Table | Pack, target: number) {
    const range = 'counts' in source ? '–' + waveNumber(target, 7) : '';
    return source.collection + ' / ' + source.name + ' · WAVE ' + waveNumber(target) + range;
  }
  async function transfer(backup: boolean) {
    if (sending || host.busy() || !host.connected()) return;
    const source = scope();
    if (!backup && (!bytes || !source)) return;
    const target = +rom.value, label = 'ROM' + target;
    const status = $('status'), bar = $<HTMLProgressElement>('progress');
    const report = (stage: string, fraction: number) => {
      bar.value = fraction;
      status.textContent = stage + ' · ' + label + ' · ' + Math.floor(100 * fraction) + '%';
    };
    stop(); sending = true; refresh(); report('Checking device', 0);
    try {
      await host.run(async (session, signal) => {
        try {
          await session.exclusive(async () => {
            if (await session.identity(signal) !== 'X20') throw new Error('Device changed. Reconnect MIDI.');
            const opts = { signal, report };
            if (backup) {
              const sample = await readSample(session.link, target, opts);
              download(sample.bytes, 'UW-backup-' + label + '.syx');
              status.textContent = label + ' backup downloaded. Check the file before replacing this slot.';
            } else if (source) {
              const raw = await sampleBytes(source, target);
              const layout = 'counts' in source ? source.counts : source.frames;
              await sendWaveSample(session.link, raw, target, layout, opts);
              status.textContent = destination(source, target) + ' verified in ' + label + '.';
            }
          });
        } catch (e) {
          status.textContent = e instanceof Error ? e.message : String(e);
        }
      });
    } finally { sending = false; refresh(); draw(); }
  }
  button('cancel').onclick = () => host.cancel();
  button('backup').onclick = () => void transfer(true);
  button('load').onclick = () => {
    if (!host.connected()) { stop(); host.connect(); return; }
    const source = scope();
    if (!source || !bytes) return;
    stop();
    $('confirm-title').textContent = 'Replace ROM' + rom.value + '?';
    $('summary').textContent = (full ? 'Full pack · ' : 'Single table · ') + destination(source, +rom.value);
    button('send').textContent = full ? 'Send full pack' : 'Send wavetable';
    input('safe').checked = false;
    button('send').disabled = true;
    dialog.showModal();
  };
  input('safe').onchange = () => { button('send').disabled = !input('safe').checked; };
  button('send').onclick = () => {
    if (!dialog.open || !input('safe').checked) return;
    dialog.close(); void transfer(false);
  };
  return {
    refresh,
    show: async (visible: boolean) => {
      open = visible;
      if (!visible) { stop(); return; }
      refresh(); draw();
      if (tables.length || loading) return;
      loading = true;
      try {
        const response = await fetch('./wavetables/index.json', { cache: 'no-cache' });
        if (!response.ok) throw new Error('Wavetable catalog unavailable.');
        const catalog = await response.json();
        if (catalog.format !== 'WTB-03 PACK v1' || !catalog.tables?.length || !catalog.packs?.length) throw new Error('Invalid wavetable catalog.');
        packs = catalog.packs;
        tables = catalog.tables;
        for (const p of packs) packMenu.add(new Option(p.collection + ' · ' + p.name, p.file));
        selected = tables.find(t => t.collection === 'Misc' && t.name === 'Sweep20') ?? tables[0];
        list(); await select(selected);
      } catch (e) { fail(e); }
      finally { loading = false; }
    },
  };
}
