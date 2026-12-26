import './style.css';
import './mobile.css';
import { reverbOutput } from './reverb.ts';
import { waveBrowser } from './waves.ts';
import { decodeDump, sha256 } from './protocol.ts';
import { filterMachines, machineLabel, type Machine } from './library.ts';
import { indexChains, planPlacement, queueIssue, slotName, slotRange } from './chains.ts';
import { Session, SlotBusyError } from './session.ts';
import type { SlotState, Commit, ManualCommit } from './session.ts';
import { WebMidiLink } from './webmidi.ts';
import { download } from './download.ts';
import { Navigation } from './navigation.ts';
import type { MobileView, Route } from './navigation.ts';

interface Job { id: string; machine: Machine; target: SlotState; status: 'queued' | 'running' | 'done' | 'error'; message: string; fraction: number; commit?: Commit }
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const esc = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const kb = (n: number) => (n / 1024).toLocaleString('en-GB', { maximumFractionDigits: 1 }) + ' KB';
let machines: Machine[] = [], selected: Machine | undefined, session: Session | undefined, native: WebMidiLink | undefined, midi: MIDIAccess | undefined;
let working = false, controller: AbortController | undefined, jobs: Job[] = [], selectedSlot = 1;
let slots: SlotState[] = Array.from({ length: 48 }, (_, i) => ({ slot: i + 1, status: 'unknown' }));
let lockRelease: (() => void) | undefined;
const mobile = matchMedia('(max-width: 740px)');
let navigation: Navigation | undefined;
let mobileView: MobileView = 'library', mobileMachine: Machine | undefined;
const mobileScroll: Record<MobileView, number> = { library: 0, detail: 0, slots: 0, queue: 0 };
function showMobileView(view: MobileView, resetScroll = false) {
  if (navigation && mobile.matches) {
    if (view === 'library') navigation.toLibrary();
    else navigation.open({ view, machine: selected?.key, image: false }, resetScroll);
    return;
  }
  renderMobileView(view, resetScroll);
}
function renderMobileView(view: MobileView, resetScroll = false) {
  if (mobile.matches) mobileScroll[mobileView] = window.scrollY;
  mobileView = view; document.body.dataset.mobileView = view;
  document.querySelectorAll<HTMLElement>('.mobile-nav [data-mobile-view]').forEach(button => {
    const current = button.dataset.mobileView === (view === 'detail' ? 'library' : view);
    if (current) button.setAttribute('aria-current', 'page'); else button.removeAttribute('aria-current');
  });
  if (mobile.matches) {
    window.scrollTo({ top: resetScroll ? 0 : mobileScroll[view], behavior: 'instant' });
    const section = { library: '.library', detail: '.detail', slots: '.device', queue: '.queue' }[view];
    const heading = document.querySelector<HTMLElement>(view === 'detail' ? '.detail-heading h2' : section + ' h2');
    heading?.setAttribute('tabindex', '-1'); heading?.focus({ preventScroll: true });
  }
}
function applyRoute(route: Route, resetScroll: boolean) {
  const dialog = $<HTMLDialogElement>('image-dialog');
  if (!route.image && dialog.open) dialog.close();
  const machine = machines.find(m => m.key === route.machine);
  if (machine && machine !== selected) { selected = machine; renderLibrary(); renderDetail(); }
  if (route.view !== mobileView || resetScroll) renderMobileView(route.view, resetScroll);
  if (route.image && machine) {
    $<HTMLImageElement>('large-image').src = machine.image;
    $<HTMLImageElement>('large-image').alt = 'Description ' + machineLabel(machine);
    if (!dialog.open) dialog.showModal();
    // A hidden dialog has no scroll box. Reset it only after it becomes visible.
    $('image-dialog-content').scrollTop = 0;
  }
}
let chains = new Map<string, Machine[]>();
const groupFor = (machine: Machine) => chains.get(machine.key) ?? [machine];

function renderMobileSelection() {
  $('mobile-selection').hidden = !mobileMachine;
  $('mobile-machine-name').textContent = mobileMachine ? machineLabel(mobileMachine) : '';
  const count = mobileMachine && chains.get(mobileMachine.key)?.length;
  $('mobile-slot-label').textContent = count ? 'Choose a start slot for ' + count + ' machines' : 'Choose a slot for';
}

function requestPlacement(machine: Machine, start: number, fromMobile = false) {
  if (working) return;
  const group = groupFor(machine);
  const plan = planPlacement(group, start, slots, jobs);
  const count = group.length;
  const range = slotRange(start, count);
  const replaces = plan.ok && plan.items.some(p => p.target.status === 'occupied');
  if (!fromMobile && !plan.ok) { toast(plan.error, true); return; }
  if (!fromMobile && (count === 1 || !replaces)) { queuePlacement(machine, start); return; }

  // On mobile review every placement. On desktop ask before replacing any
  // hardware slot by expanding a master. No MIDI is sent from this dialog.
  $('slot-review-title').textContent = count > 1
    ? machine.code + ' · ' + (plan.ok ? range : slotName(start))
    : machineLabel(machine) + ' / ' + slotName(start);
  const content = $('slot-review-content');
  if (!plan.ok) content.textContent = plan.error;
  else {
    content.innerHTML = plan.items.map(({ machine: m, target }) => {
      const state = target.status === 'occupied' ? 'Replaces ' + (target.info?.name || 'current machine')
        : target.status === 'empty' ? 'Empty slot' : 'Scan before loading';
      return `<div class="review-slot"><strong>${slotName(target.slot)} · ${esc(m.code)}</strong><span>${esc(state)}</span></div>`;
    }).join('');
  }
  const confirm = $<HTMLButtonElement>('confirm-slot');
  confirm.disabled = !plan.ok;
  confirm.textContent = count > 1 ? 'Queue ' + count + ' machines' : 'Add to queue';
  const dialog = $<HTMLDialogElement>('slot-dialog');
  confirm.onclick = () => {
    if (!queuePlacement(machine, start)) return;
    dialog.close();
    if (fromMobile) {
      mobileMachine = undefined; renderMobileSelection(); showMobileView('queue', true);
    }
  };
  dialog.showModal();
}
const cache = new Map<string, { raw: Uint8Array; data: Uint8Array }>();
const completedJobs: Job[] = [];
const manualLog: (ManualCommit & { machine: string })[] = [];
function toast(message: string, error = false) { $('notice').textContent = message; $('notice').className = 'notice visible' + (error ? ' error' : ''); }
function clearNotice() { $('notice').className = 'notice'; }
function invalidate() { slots = slots.map(s => ({ slot: s.slot, status: 'unknown' })); renderSlots(); renderStats(); }
function shell() {
  $('app').innerHTML = `
    <header class="topbar"><a class="brand" href="./">Machinedrum WebLoader</a><nav class="mode-tabs" aria-label="Library mode"><button id="view-machines" aria-pressed="true">Machines</button><button id="view-waves" aria-pressed="false">Wavetables</button></nav><button id="connection" class="connect">Connect MIDI</button></header>
    <main>
      <div id="notice" class="notice" role="status" aria-live="polite"></div>
      <div id="wt-view" hidden></div>
      <div class="workspace">
        <section class="library panel" aria-label="Machine library">
          <div class="panel-title"><h2>Library</h2><span id="catalog-count" class="count" aria-live="polite" aria-atomic="true">…</span><button id="reset-filters" hidden>Reset</button></div>
          <div class="search-wrap"><input id="search" type="search" placeholder="Name, code or keyword" aria-label="Search machines"></div>
          <div class="filters"><select id="sound-type" aria-label="Sound type"><option value="">All types</option></select><select id="manufacturer" aria-label="Author"><option value="">All authors</option></select><select id="category" aria-label="Category"><option value="">All categories</option></select></div>
          <div id="library-list" class="machine-list"></div>
        </section>
        <section class="device panel" aria-label="Machinedrum slots">
          <div class="panel-title"><h2>Slots</h2><span id="device-status" class="device-status">Not connected</span></div>
          <div class="device-toolbar"><div><h3>Current bank</h3><span id="bank-note">Selected on device</span></div><button id="scan" disabled>Refresh</button></div>
          <div class="stats"><div><strong id="used">—</strong><span>Used</span></div><div><strong id="free">—</strong><span>Free</span></div><div><strong id="unknown">48</strong><span>Unknown</span></div><div class="memory"><strong id="memory">—</strong><span>Free program memory</span></div></div>
          <div id="mobile-selection" class="mobile-only mobile-selection" hidden><div><span id="mobile-slot-label">Choose a slot for</span><strong id="mobile-machine-name"></strong></div><button id="clear-mobile-selection" class="icon-button" aria-label="Clear machine selection">×</button></div>
          <div class="slot-section-label"><span>U01–U16</span><span class="desktop-only">Drop a machine onto a slot</span><span class="mobile-only">Tap a slot</span></div>
          <div id="slots-active" class="slot-grid"></div>
          <details class="extended-slots"><summary>U17–U48 <span>Manual RECV</span></summary><p class="scan-note">Choose the slot on the Machinedrum and use Send SysEx in the machine details. These slots cannot be scanned.</p><div id="slots-extended" class="slot-grid"></div></details>
          <p id="scan-note" class="scan-note">Connect to read slots.</p>
        </section>
        <aside class="detail panel" aria-label="Machine details"><button id="back-to-library" class="mobile-only mobile-back">Back to library</button><div class="panel-title"><h2>Details</h2></div><div id="detail-content"></div></aside>
      </div>
      <section class="queue panel" aria-label="Transfers"><div class="queue-top"><div><h2>Transfers</h2><span id="queue-count" class="count">0</span></div><div><button id="cancel" hidden>Cancel</button><button id="load" class="primary" disabled>Load machines</button></div></div><p id="queue-warning" class="dialog-message" role="status" hidden></p><div id="jobs"></div></section>
      <footer><button id="log" class="text-button">Export transfer log</button></footer>
    </main>
    <nav class="mobile-nav" aria-label="Main navigation"><button data-mobile-view="library" aria-current="page">Library</button><button data-mobile-view="slots">Slots</button><button data-mobile-view="queue">Transfers <b id="mobile-queue-count">0</b></button></nav>
    <dialog id="slot-dialog" aria-labelledby="slot-review-title"><form method="dialog"><div class="dialog-heading"><h2 id="slot-review-title"></h2><button class="icon-button" aria-label="Close slot selection">×</button></div></form><div id="slot-review-content"></div><button id="confirm-slot" class="primary">Add to queue</button></dialog>
    <dialog id="manual-dialog" aria-labelledby="manual-title">
      <form method="dialog" class="dialog-heading"><h2 id="manual-title">Send SysEx</h2><button id="manual-close" class="icon-button" aria-label="Close SysEx sender">×</button></form>
      <strong id="manual-machine"></strong>
      <div id="manual-review">
        <p id="manual-chain">Only the selected machine is sent. Receive each chain member separately.</p>
        <p id="manual-connected" class="eyebrow"></p>
        <button id="manual-access">Allow MIDI access</button>
        <div id="manual-ports" hidden>
          <label>MIDI input<select id="manual-input-port"></select></label>
          <label>MIDI output<select id="manual-output-port"></select></label>
        </div>
        <p>On the MD, open <b>Global → File → Machine Mgr</b>. Select a slot and arm <b>RECV → YES</b>.</p>
        <p class="manual-warning">Without RECV, the MD may overwrite the file’s slot <strong id="manual-fallback"></strong>. Check the target on the MD.</p>
        <label class="manual-check"><input type="checkbox" id="manual-armed"> RECV is armed and the destination is empty or backed up.</label>
        <button id="manual-send" class="primary" disabled>Send SysEx</button>
      </div>
      <progress id="manual-progress" aria-label="SysEx progress" max="1" value="0" hidden></progress>
      <p role="status" id="manual-status"></p>
      <button id="manual-cancel" hidden>Cancel transfer</button>
    </dialog>
    <dialog id="midi-dialog" aria-labelledby="midi-title"><form method="dialog"><div class="dialog-heading"><h2 id="midi-title">MIDI connection</h2><button class="icon-button" aria-label="Close MIDI settings">×</button></div></form><p>Requires MDX X.20.</p><button id="midi-access" class="primary">Allow MIDI access</button><div id="port-fields" hidden><label>MIDI input<select id="input-port"></select></label><label>MIDI output<select id="output-port"></select></label><label>Device profile<select id="profile"><option value="x20c">MKI UW+ · X.20 C</option><option value="standard">MDX X.20 · Standard</option></select></label><button id="connect-now" class="primary">Connect and scan</button></div><p id="midi-error" class="dialog-message" role="status"></p></dialog>
    <dialog id="image-dialog" aria-label="Machine description"><div id="image-dialog-content" class="image-dialog-content" tabindex="0" autofocus role="region" aria-label="Description image"><form method="dialog" class="desktop-only"><button class="icon-button" aria-label="Close description">×</button></form><img id="large-image" alt="Machine description"></div><div class="mobile-only image-dialog-actions"><button id="image-to-library">Back to library</button><button id="close-image">Close</button></div></dialog>`;
}
function renderLibrary(refreshSelection = false) {
  const filters = {
    query: $<HTMLInputElement>('search').value,
    manufacturer: $<HTMLSelectElement>('manufacturer').value,
    category: $<HTMLSelectElement>('category').value,
    type: $<HTMLSelectElement>('sound-type').value,
  };
  const filtered = filterMachines(machines, filters);
  $('reset-filters').hidden = !Object.values(filters).some(Boolean);
  $('catalog-count').textContent = filtered.length + ' / ' + machines.length;
  if (refreshSelection) {
    $('library-list').scrollTop = 0;
    if (!selected || !filtered.includes(selected)) {
      selected = filtered[0];
      renderDetail();
    }
  }
  $('library-list').innerHTML = filtered.map(m => {
    const output = reverbOutput(m.manufacturer, m.code);
    return `
    <button class="machine-card ${selected === m ? 'selected' : ''}" draggable="${!mobile.matches}"
      data-machine="${esc(m.key)}" aria-pressed="${selected === m}">
      <strong>${esc(m.title)}</strong>
      <span class="machine-meta"><b>${esc(m.code)}</b> · ${esc(m.manufacturer)}${m.fileVersion ? ' · v' + esc(m.fileVersion) : ''}${chains.has(m.key) ? ' · ' + chains.get(m.key)!.length + '-slot chain' : ''}</span>
      <span class="machine-type">${esc(m.type)}${output ? ' · ' + esc(output.mode) : ''}</span>
      <span class="machine-size">${kb(m.programWords * 3)}</span>
      ${output ? `<span class="return-hint">${esc(output.hint)}</span>` : ''}
    </button>`;
  }).join('') || '<div class="empty-state">No matches. Try another name or reset the filters.</div>';
}
function renderDetail() {
  if (!selected) {
    $('detail-content').innerHTML = '<p class="empty-state">Select a machine in the library.</p>';
    return;
  }
  const m = selected;
  const count = chains.get(m.key)?.length;
  $('detail-content').innerHTML = `<div class="detail-heading"><div class="eyebrow">${esc(m.manufacturer)} · ${esc(m.type)}</div><h2>${esc(m.title)}</h2><span class="tag">${esc(m.code)} · ${m.fileVersion ? 'File v' + esc(m.fileVersion) : 'MDS ' + esc(m.mdsVersion)}</span></div><button id="show-image" class="description-preview" aria-label="Open description"><img src="${esc(m.image)}" alt="Description ${esc(machineLabel(m))}" loading="lazy"><span>Open description</span></button><dl><div><dt>Version</dt><dd>${esc(m.version || 'Not specified')}</dd></div><div><dt>Program</dt><dd>${kb(m.programWords * 3)}</dd></div></dl><div class="target-control"><label for="target-slot">${count ? 'Start slot' : 'Target slot'}</label><select id="target-slot">${Array.from({ length: 16 }, (_, i) => `<option value="${i + 1}" ${selectedSlot === i + 1 ? 'selected' : ''}>${slotName(i + 1)}</option>`).join('')}</select><button id="add-job" class="primary" ${working ? 'disabled' : ''}>${count ? 'Queue ' + count + ' machines' : 'Add to queue'}</button></div><button id="send-sysex" ${working ? 'disabled' : ''}>Send SysEx</button><span class="receiver-note">Choose the slot on the Machinedrum</span>`;
  if (m.manufacturer === 'minimal') {
    const preview = $('show-image');
    preview.classList.add('parameter-guide');
    preview.setAttribute('aria-label', 'Open description, parameters and DSP cycles');
    preview.querySelector('span')!.textContent = 'Open parameters and DSP cycles';
  }
  const expGuide = m.manufacturer === 'minimal' && /^EXP-[GTU][12]$/.test(m.code) ? m.code.slice(0, -1) : undefined;
  if (expGuide) {
    $('show-image').insertAdjacentHTML('beforebegin',
      '<div class="exp-guides"><a href="machines/minimal/' + expGuide + '.html" target="_blank" rel="noopener">Function reference ↗</a>' +
      '<a href="machines/minimal/' + expGuide + '.pdf" target="_blank" rel="noopener">PDF ↗</a></div>');
  }
  if (expGuide === 'EXP-T' || expGuide === 'EXP-U' || (m.manufacturer === 'minimal' && ['WTB-03', 'WTB-04'].includes(m.code))) {
    $('show-image').insertAdjacentHTML('beforebegin', '<button id="wave-shortcut">Browse wavetables →</button>');
    $('wave-shortcut').onclick = () => $('view-waves').click();
  }
  const credits = document.createElement('a');
  credits.href = 'https://github.com/minimal3734/WebLoader/blob/main/CREDITS.md';
  credits.textContent = 'Sources and licenses';
  credits.target = '_blank';
  credits.rel = 'noopener noreferrer';
  credits.className = 'credits-link';
  $('detail-content').append(credits);
  $('show-image').onclick = () => navigation?.open({ view: mobileView, machine: m.key, image: true });
  $('send-sysex').onclick = () => reviewSysex(m);
  $('add-job').onclick = () => requestPlacement(m, Number($<HTMLSelectElement>('target-slot').value));
  $('detail-content').insertAdjacentHTML('beforeend', '<div class="mobile-only mobile-detail-action"><button id="choose-mobile-slot" class="primary">Choose slot</button></div>');
  if (count) $('choose-mobile-slot').textContent = 'Choose start slot · ' + count + ' machines';
  $('choose-mobile-slot').onclick = () => { mobileMachine = m; renderMobileSelection(); showMobileView('slots', true); };
  $<HTMLButtonElement>('choose-mobile-slot').disabled = working;
  $('target-slot').onchange = () => { selectedSlot = Number($<HTMLSelectElement>('target-slot').value); renderSlots(); };
}
function renderSlots() {
  const markup = (s: SlotState) => {
    const queued = jobs.find(j => j.target.slot === s.slot && ['queued', 'running'].includes(j.status)), enabled = s.slot <= 16;
    return `<button class="slot ${s.status} ${queued ? 'planned' : ''} ${selectedSlot === s.slot ? 'chosen' : ''} ${!enabled ? 'unavailable' : ''}" data-slot="${s.slot}" ${!enabled ? 'disabled' : ''} aria-label="${slotName(s.slot)}: ${esc(queued ? machineLabel(queued.machine) + ' queued' : s.info?.name || (s.status === 'empty' ? 'Empty' : 'Unknown'))}"><span class="slot-number">${slotName(s.slot)}</span><strong>${esc(queued?.machine.code || s.info?.name || (s.status === 'empty' ? 'Empty' : '—'))}</strong><span class="slot-state">${queued ? (queued.status === 'running' ? 'Loading' : 'Queued') : s.status === 'occupied' ? 'Occupied' : s.status === 'empty' ? 'Available' : 'Unknown'}</span></button>`;
  };
  $('slots-active').innerHTML = slots.slice(0, 16).map(markup).join(''); $('slots-extended').innerHTML = slots.slice(16).map(markup).join('');
}
function renderStats() {
  $('used').textContent = String(slots.filter(s => s.status === 'occupied').length);
  $('free').textContent = String(slots.filter(s => s.status === 'empty').length);
  $('unknown').textContent = String(slots.filter(s => s.status === 'unknown').length);
  const cap = session?.state?.caps; $('memory').textContent = cap?.source === 'device' && cap.freeWords !== undefined ? kb(cap.freeWords * 3) : 'Unknown';
}
function renderQueue() {
  $('queue-count').textContent = String(jobs.filter(j => j.status === 'queued').length);
  $('mobile-queue-count').textContent = String(jobs.filter(j => ['queued', 'running'].includes(j.status)).length);
  $('jobs').innerHTML = jobs.map(j => `<div class="job ${j.status}"><span class="job-target">${slotName(j.target.slot)}</span><div class="job-name"><strong>${esc(machineLabel(j.machine))}</strong><span>${esc(j.target.info ? 'Replaces ' + j.target.info.name : j.target.status === 'empty' ? 'Empty slot' : 'Target checked before loading')}</span></div><span class="job-message">${esc(j.message)}</span><progress max="1" value="${j.fraction}" aria-label="Transfer progress ${slotName(j.target.slot)}"></progress><button data-remove="${j.id}" class="icon-button" aria-label="Remove transfer" ${working ? 'disabled' : ''}>×</button></div>`).join('') || '<div class="queue-empty">Queue is empty.</div>';
  const issue = session?.state && !working ? queueIssue(jobs, slots) : undefined;
  $('queue-warning').textContent = issue ?? '';
  $('queue-warning').hidden = !issue;
  $<HTMLButtonElement>('load').disabled = working || !!issue || !session?.state || session.needsReconnect || !jobs.some(j => j.status === 'queued');
}
let waves: ReturnType<typeof waveBrowser> | undefined;
function showLibraryMode() {
  const active = location.hash === '#wavetables';
  document.body.classList.toggle('wave-mode', active);
  $('wt-view').hidden = !active;
  $('view-waves').setAttribute('aria-pressed', String(active));
  $('view-machines').setAttribute('aria-pressed', String(!active));
  if (active && !waves) {
    waves = waveBrowser($('wt-view'), {
      busy: () => working,
      connected: () => !!session?.state && !session.needsReconnect,
      connect: () => $('connection').click(),
      cancel: () => controller?.abort(),
      run: task => action(async signal => {
        if (!session?.state || session.needsReconnect) throw new Error('Reconnect MIDI.');
        await task(session, signal);
      }),
    });
  }
  void waves?.show(active);
}
function renderConnection() {
  waves?.refresh();
  $<HTMLButtonElement>('view-waves').disabled = working;
  $<HTMLButtonElement>('view-machines').disabled = working;
  $('device-status').textContent = session?.needsReconnect ? 'Reconnect' : working ? 'Busy' : session?.state ? 'X.20 connected' : 'Not connected';
  $('device-status').className = 'device-status' + (session?.state && !session.needsReconnect ? ' connected' : '');
  $('connection').textContent = (session ? 'Disconnect' : 'Connect MIDI');
  $<HTMLButtonElement>('connection').disabled = working; $<HTMLButtonElement>('scan').disabled = working || !session?.state || session.needsReconnect;
  $('cancel').hidden = !working; $('bank-note').textContent = 'Selected on device';
  if ($('add-job')) $<HTMLButtonElement>('add-job').disabled = working;
  if ($('send-sysex')) $<HTMLButtonElement>('send-sysex').disabled = working;
  if ($('choose-mobile-slot')) $<HTMLButtonElement>('choose-mobile-slot').disabled = working;
  renderQueue();
}
function queuePlacement(machine: Machine, start: number) {
  if (working) return false;
  const plan = planPlacement(groupFor(machine), start, slots, jobs);
  if (!plan.ok) { toast(plan.error, true); return false; }
  const batch = plan.items.map(({ machine, target }): Job => ({
    id: crypto.randomUUID(), machine, target, status: 'queued', message: 'Ready', fraction: 0,
  }));
  jobs.push(...batch);
  selectedSlot = start;
  if ($('target-slot')) $<HTMLSelectElement>('target-slot').value = String(start);
  renderSlots(); renderQueue();
  const label = batch.length > 1 ? machine.code + ' chain · ' + batch.length + ' machines' : machineLabel(machine);
  toast(label + ' / ' + slotRange(start, batch.length) + ' queued.');
  return true;
}
async function machineFile(m: Machine) {
  if (cache.has(m.key)) return cache.get(m.key)!;
  const response = await fetch(m.file); if (!response.ok) throw new Error('Could not fetch the machine file.');
  const raw = new Uint8Array(await response.arrayBuffer());
  if (await sha256(raw) !== m.fileHash) throw new Error('File does not match the catalog.');
  const { data, info, slot } = await decodeDump(raw); if (info.sha256 !== m.sha256 || slot !== m.originalSlot) throw new Error('Package does not match the catalog.');
  const file = { raw, data }; cache.set(m.key, file); return file;
}
async function action(fn: (signal: AbortSignal) => Promise<void>) {
  if (working) return;
  working = true; controller = new AbortController(); clearNotice(); renderConnection();
  try { await fn(controller.signal); }
  catch (error) { toast(error instanceof Error ? error.message : String(error), true); }
  finally { working = false; controller = undefined; renderConnection(); renderStats(); }
}
async function scan(signal: AbortSignal) {
  if (!session) return;
  invalidate(); $('scan-note').textContent = 'Reading current bank…';
  await session.scan(s => { slots[s.slot - 1] = s; renderSlots(); renderStats(); $('scan-note').textContent = slotName(s.slot) + ' read…'; }, signal);
  // Jobs made offline have not reviewed a device target; require re-adding if occupied.
  for (const job of jobs) if (job.status === 'queued' && job.target.status === 'unknown' && slots[job.target.slot - 1].status === 'empty') job.target = { ...slots[job.target.slot - 1] };
  $('scan-note').textContent = 'U01–U16 updated · ' + new Date().toLocaleTimeString('en-GB') + '. Refresh after changing banks.';
  renderQueue();
}
async function disconnect() {
  if (working) return;
  const old = native; native = undefined; session = undefined; jobs = []; completedJobs.length = 0; invalidate();
  try { await old?.close(); } finally { lockRelease?.(); lockRelease = undefined; renderConnection(); }
  $('scan-note').textContent = 'Disconnected. Reconnect to refresh slots.';
}
async function acquireLock(): Promise<void> {
  if (!navigator.locks) throw new Error('MIDI session locking is unavailable. Use Chrome or Edge.');
  await new Promise<void>((resolve, reject) => {
    void navigator.locks.request('machinedrum-webloader-midi', { ifAvailable: true }, async lock => {
      if (!lock) { reject(new Error('Another WebLoader tab is using MIDI.')); return; }
      await new Promise<void>(release => { lockRelease = release; resolve(); });
    }).catch(reject);
  });
}
async function allowMidi() {
  if (!window.isSecureContext || !navigator.requestMIDIAccess) throw new Error('WebMIDI is unavailable. Use Chrome or Edge over HTTPS or localhost.');
  const access = await navigator.requestMIDIAccess({ sysex: true });
  if (!access.sysexEnabled) throw new Error('Allow MIDI access including SysEx.');
  midi = access;
}
function fillPorts(prefix = '') {
  if (!midi) return;
  for (const [kind, ports, preferred] of [
    ['input', midi.inputs, 'MIDIIN2 (USB MIDI cable) 1'],
    ['output', midi.outputs, 'USB MIDI cable 1'],
  ] as const) {
    const select = $<HTMLSelectElement>(prefix + kind + '-port'), prior = select.value;
    select.replaceChildren();
    for (const p of ports.values()) select.add(new Option(p.name || p.id, p.id));
    if (ports.has(prior)) select.value = prior;
    else {
      const match = Array.from(select.options).find(o => o.text === preferred);
      if (match) select.value = match.value;
    }
  }
}

// Reuse an existing connection or borrow only the two MIDI ports. Connecting
// for a manual receive must not scan slots or touch MACHINE MGR.
async function withReceiver(send: (receiver: Session) => Promise<void>) {
  if (session) return send(session);
  if (!midi) throw new Error('Allow MIDI access first.');
  const input = midi.inputs.get($<HTMLSelectElement>('manual-input-port').value);
  const output = midi.outputs.get($<HTMLSelectElement>('manual-output-port').value);
  if (!input || !output) throw new Error('Select MIDI input and output.');
  await acquireLock();
  let temporary: WebMidiLink | undefined;
  try {
    await input.open(); await output.open();
    temporary = new WebMidiLink(midi, input, output, () => controller?.abort());
    await send(new Session(temporary));
  } finally {
    try {
      if (temporary) await temporary.close();
      else await Promise.allSettled([input.close(), output.close()]);
    } finally { lockRelease?.(); lockRelease = undefined; }
  }
}

function reviewSysex(machine: Machine) {
  if (working) return;
  const dialog = $<HTMLDialogElement>('manual-dialog');
  const armed = $<HTMLInputElement>('manual-armed'), send = $<HTMLButtonElement>('manual-send');
  const input = $<HTMLSelectElement>('manual-input-port'), output = $<HTMLSelectElement>('manual-output-port');
  const notice = $('manual-status'), bar = $<HTMLProgressElement>('manual-progress');
  const access = $<HTMLButtonElement>('manual-access');
  $('manual-machine').textContent = machineLabel(machine);
  $('manual-fallback').textContent = slotName(machine.originalSlot);
  $('manual-chain').hidden = !chains.has(machine.key);
  $('manual-connected').textContent = native ? 'MIDI output · ' + (native.output.name || native.output.id) : '';
  $('manual-connected').hidden = !native;
  $('manual-review').hidden = false;
  $('manual-cancel').hidden = true;
  $('manual-close').hidden = false;
  bar.hidden = true; bar.value = 0;
  armed.checked = false;
  notice.textContent = '';
  notice.className = '';
  function ready() {
    send.disabled = !armed.checked || !(session || (input.value && output.value)) || !!session?.needsReconnect;
  }
  function ports() {
    access.hidden = !!midi || !!session;
    $('manual-ports').hidden = !!session || !midi;
    if (!session) fillPorts('manual-');
    armed.checked = false; ready();
  }
  ports();
  if (session?.needsReconnect) notice.textContent = 'Disconnect the previous MIDI session first.';
  access.onclick = async () => {
    access.disabled = true;
    try { await allowMidi(); ports(); notice.textContent = ''; }
    catch (e) { notice.textContent = e instanceof Error ? e.message : String(e); }
    finally { access.disabled = false; }
  };
  input.onchange = output.onchange = () => { armed.checked = false; ready(); };
  armed.onchange = ready;
  $('manual-cancel').onclick = () => controller?.abort();
  dialog.oncancel = e => { if (working) { e.preventDefault(); controller?.abort(); } };
  send.onclick = () => {
    if (working || !dialog.open || !armed.checked || send.disabled) return;
    void action(async signal => {
      $('manual-review').hidden = true;
      $('manual-close').hidden = true;
      $('manual-cancel').hidden = false;
      bar.hidden = false;
      notice.textContent = 'Checking machine file…';
      let started = false, committed = false;
      try {
        const { raw } = await machineFile(machine);
        signal.throwIfAborted();
        await withReceiver(async receiver => {
          const ack = await receiver.sendSysex(raw, progress => {
            started = true;
            bar.value = progress.fraction;
            notice.textContent = 'Sending · ' + Math.floor(100 * progress.fraction) + '%';
          }, signal);
          committed = true;
          bar.value = 1;
          notice.textContent = 'Storage confirmed by the Machinedrum. Check the destination on the device.';
          manualLog.push({ machine: machine.key, ...ack });
        });
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        notice.className = 'dialog-message';
        notice.textContent = committed ? 'Storage confirmed. Error closing MIDI ports. ' + message :
          (started ? 'Storage unconfirmed. Check the device before retrying. ' : '') + message;
      } finally {
        if (started) {
          // RECV can redirect to any slot, including one previously scanned.
          invalidate();
          $('scan-note').textContent = 'Manual SysEx · Check the destination on the device. Refresh before loading queued machines.';
        }
        $('manual-close').hidden = false;
        $('manual-cancel').hidden = true;
      }
    });
  };
  dialog.showModal();
}
function events() {
  $('view-waves').onclick = () => {
    if (location.hash === '#wavetables' || working) return;
    history.pushState({ ...history.state, fromMachines: true }, '', '#wavetables');
    showLibraryMode();
    window.scrollTo(0, 0);
  };
  $('view-machines').onclick = () => {
    if (location.hash !== '#wavetables' || working) return;
    if (history.state?.fromMachines) history.back();
    else {
      history.replaceState(history.state, '', location.pathname + location.search);
      showLibraryMode();
    }
  };
  document.querySelectorAll<HTMLElement>('.mobile-nav [data-mobile-view]').forEach(button => { button.onclick = () => showMobileView(button.dataset.mobileView as MobileView); });
  $('back-to-library').onclick = () => showMobileView('library');
  $('image-to-library').onclick = () => navigation?.toLibrary();
  $('close-image').onclick = () => $<HTMLDialogElement>('image-dialog').close();
  // Native Android dismiss gestures and Escape close the dialog first. Consume
  // its history entry too, so the next Back goes to the library, not an empty step.
  $('image-dialog').addEventListener('close', () => {
    if (!$<HTMLDialogElement>('image-dialog').open && navigation?.current.image) navigation.back();
  });
  window.addEventListener('popstate', event => {
    showLibraryMode();
    navigation?.restore(event.state);
  });
  $('clear-mobile-selection').onclick = () => { mobileMachine = undefined; renderMobileSelection(); };
  mobile.addEventListener('change', () => { renderLibrary(); renderMobileView(mobileView); });
  const controls = ['search', 'manufacturer', 'category', 'sound-type'];
  for (const id of controls) $(id).addEventListener(id === 'search' ? 'input' : 'change', () => renderLibrary(true));
  $('reset-filters').onclick = () => {
    for (const id of controls) $<HTMLInputElement | HTMLSelectElement>(id).value = '';
    renderLibrary(true);
    $<HTMLInputElement>('search').focus();
  };
  $('library-list').addEventListener('click', event => { const card = (event.target as HTMLElement).closest<HTMLElement>('[data-machine]'); if (!card) return; selected = machines.find(m => m.key === card.dataset.machine); renderLibrary(); renderDetail(); if (mobile.matches) showMobileView('detail', true); });
  let dragged: Machine | undefined;
  const grid = $('slots-active');
  function clearPreview() {
    grid.querySelectorAll<HTMLElement>('.drop-over').forEach(cell => {
      cell.classList.remove('drop-over', 'drop-blocked');
      delete cell.dataset.preview;
    });
  }
  function finishDrag() {
    dragged = undefined;
    document.body.classList.remove('dragging');
    clearPreview();
  }
  $('library-list').addEventListener('dragstart', event => {
    const card = (event.target as HTMLElement).closest<HTMLElement>('[data-machine]');
    if (!card || !event.dataTransfer || working) { event.preventDefault(); return; }
    dragged = machines.find(m => m.key === card.dataset.machine);
    if (!dragged) { event.preventDefault(); return; }
    event.dataTransfer.setData('application/x-md-machine', dragged.key);
    event.dataTransfer.setData('text/plain', dragged.key);
    event.dataTransfer.effectAllowed = 'copy';
    document.body.classList.add('dragging');
  });
  document.addEventListener('dragend', finishDrag);
  const acceptDrop = (event: DragEvent) => {
    if (working || !dragged || !event.dataTransfer?.types.includes('application/x-md-machine')) return;
    const cell = (event.target as HTMLElement).closest<HTMLElement>('[data-slot]');
    if (!cell) { clearPreview(); return; }
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
    const start = Number(cell.dataset.slot);
    const group = groupFor(dragged);
    const plan = planPlacement(group, start, slots, jobs);
    clearPreview();
    group.forEach((member, offset) => {
      const target = grid.querySelector<HTMLElement>('[data-slot="' + (start + offset) + '"]');
      if (!target) return;
      target.classList.add('drop-over');
      if (!plan.ok) target.classList.add('drop-blocked');
      else if (group.length > 1 && !target.classList.contains('occupied')) target.dataset.preview = member.code;
    });
  };
  grid.addEventListener('dragenter', acceptDrop);
  grid.addEventListener('dragover', acceptDrop);
  grid.addEventListener('dragleave', event => {
    if (!(event.relatedTarget instanceof Node && grid.contains(event.relatedTarget))) clearPreview();
  });
  grid.addEventListener('drop', event => {
    event.preventDefault();
    const cell = (event.target as HTMLElement).closest<HTMLElement>('[data-slot]');
    const key = event.dataTransfer?.getData('application/x-md-machine');
    const machine = machines.find(m => m.key === key);
    finishDrag();
    if (cell && machine) requestPlacement(machine, Number(cell.dataset.slot));
  });
  $('slots-active').addEventListener('click', event => { const cell = (event.target as HTMLElement).closest<HTMLElement>('[data-slot]'); if (cell && !working) { selectedSlot = Number(cell.dataset.slot); renderSlots(); renderDetail(); if (mobile.matches) { if (mobileMachine) requestPlacement(mobileMachine, selectedSlot, true); else { toast(slotName(selectedSlot) + ' selected. Choose a machine.'); showMobileView('library'); } } } });
  $('jobs').addEventListener('click', event => { const button = (event.target as HTMLElement).closest<HTMLElement>('[data-remove]'); if (button && !working) { jobs = jobs.filter(j => j.id !== button.dataset.remove); renderSlots(); renderQueue(); } });
  $('connection').onclick = () => { if (session) void disconnect(); else $<HTMLDialogElement>('midi-dialog').showModal(); };
  $('midi-access').onclick = async () => {
    try {
      await allowMidi();
      fillPorts(); $('port-fields').hidden = false; $('midi-access').hidden = true; $('midi-error').textContent = '';
    } catch (error) { $('midi-error').textContent = String(error); }
  };
  $('connect-now').onclick = () => void action(async signal => {
    if (!midi) throw new Error('Allow MIDI access first.');
    const input = midi.inputs.get($<HTMLSelectElement>('input-port').value), output = midi.outputs.get($<HTMLSelectElement>('output-port').value);
    if (!input || !output) throw new Error('Select MIDI input and output.');
    await acquireLock();
    try {
      await input.open(); await output.open();
      native = new WebMidiLink(midi, input, output, () => { controller?.abort(); if (session) session.needsReconnect = true; invalidate(); renderConnection(); toast('MIDI connection lost. Disconnect and reconnect.', true); });
      session = new Session(native, $<HTMLSelectElement>('profile').value === 'x20c');
      await session.connect(signal); $<HTMLDialogElement>('midi-dialog').close(); renderConnection(); await scan(signal);
    } catch (e) {
      const old = native; native = undefined; session = undefined;
      try { if (old) await old.close(); else await Promise.allSettled([input.close(), output.close()]); }
      finally { lockRelease?.(); lockRelease = undefined; invalidate(); }
      $('midi-error').textContent = String(e); throw e;
    }
  });
  $('scan').onclick = () => void action(scan);
  $('cancel').onclick = () => controller?.abort();
  $('load').onclick = () => void action(async signal => {
    if (!session) throw new Error('Connect MIDI first.');
    const issue = queueIssue(jobs, slots);
    if (issue) throw new Error(issue);
    for (const job of jobs.filter(j => j.status === 'queued')) {
      if (signal.aborted) break;
      job.status = 'running'; job.message = 'Preparing'; renderQueue();
      try {
        const { data } = await machineFile(job.machine);
        const result = await session.install(data, job.target, p => { job.message = p.stage; job.fraction = p.fraction; renderQueue(); }, commit => {
          job.commit = commit; job.status = 'done'; job.fraction = 1; job.message = 'Loaded';
          slots[job.target.slot - 1] = { slot: job.target.slot, status: 'occupied', info: job.machine, source: 'Confirmed by commit ACK', checkedAt: commit.receivedAt };
          renderSlots(); renderStats(); renderQueue();
        }, signal);
        slots[job.target.slot - 1] = result; job.status = 'done'; job.message = 'Loaded';
        renderSlots(); renderStats(); renderQueue();
      } catch (error) {
        if (error instanceof SlotBusyError && !job.commit) {
          // No write started. Keep the reviewed snapshot and retry this slot first.
          job.status = 'queued';
          job.message = 'Still busy · choose Load machines to resume';
        } else {
          job.status = job.commit ? 'done' : 'error';
          job.message = (job.commit ? 'Loaded · completion error: ' : '') + (error instanceof Error ? error.message : String(error));
          if (!job.commit) slots[job.target.slot - 1] = { slot: job.target.slot, status: 'unknown' };
        }
        renderSlots(); renderStats(); renderQueue(); throw error;
      }
    }
    if (jobs.length && jobs.every(job => job.status === 'done')) {
      completedJobs.push(...jobs);
      toast(jobs.length === 1 ? '1 machine loaded.' : jobs.length + ' machines loaded.');
      jobs = [];
    }
  });
  $('log').onclick = () => download(new TextEncoder().encode(JSON.stringify({ version: '0.1.0', device: session?.state, slots, jobs: [...completedJobs, ...jobs], manualLog, trace: session?.trace ?? [] }, null, 2)), 'webloader-log.json', 'application/json');
  document.addEventListener('keydown', event => { if (event.key === '/' && !(event.target instanceof HTMLInputElement) && !document.querySelector('dialog[open]')) { event.preventDefault(); $(location.hash === '#wavetables' ? 'wt-search' : 'search').focus(); } });
  window.addEventListener('beforeunload', event => { if (working) { event.preventDefault(); event.returnValue = ''; } });
}
async function init() {
  shell(); events(); renderSlots(); renderQueue(); showMobileView('library');
  try {
    const response = await fetch('./catalog.json', { cache: 'no-cache' }); if (!response.ok) throw new Error('Catalog unavailable.');
    const catalog = await response.json(); machines = catalog.machines;
    if (!machines.length) throw new Error('The catalog is empty.');
    chains = indexChains(machines);
    for (const [id, values] of [['sound-type', [...new Set(machines.map(m => m.type))].sort()], ['manufacturer', [...new Set(machines.map(m => m.manufacturer))].sort()], ['category', [...new Set(machines.map(m => m.category))].sort()]] as [string, string[]][]) {
      $<HTMLSelectElement>(id).insertAdjacentHTML('beforeend', values.map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join(''));
    }
    selected = machines.find(m => m.key.includes('SYN-MW')) ?? machines[0]; renderLibrary(); renderDetail();
    history.scrollRestoration = 'manual';
    navigation = new Navigation(history, applyRoute);
    navigation.restore(history.state);
    showLibraryMode();
  } catch (error) { toast(String(error), true); }
}
void init();
