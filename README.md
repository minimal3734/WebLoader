# Machinedrum WebLoader

Browse 224 MDS User Machines by seven authors, view their descriptions, and load them into
**MDX X.20** over WebMIDI. The **Wavetables** view supports
individual tables and original sample packs for WTB-03, WTB-04, EXP-T and EXP-U.

**Exploratory Rhythm Gate** · [Function reference](https://minimal3734.github.io/WebLoader/machines/minimal/EXP-G.html) · [PDF](machines/minimal/EXP-G.pdf)

**Exploratory Transformations** · [Function reference](https://minimal3734.github.io/WebLoader/machines/minimal/EXP-T.html) · [PDF](machines/minimal/EXP-T.pdf)

**Exploratory Harmony** · [Function reference](https://minimal3734.github.io/WebLoader/machines/minimal/EXP-U.html) · [PDF](machines/minimal/EXP-U.pdf)

**[Open WebLoader](https://minimal3734.github.io/WebLoader/)**

The app runs in your browser. GitHub Pages serves the static files; MIDI
access stays on the device running the browser.

**Development builds.** Of the 50 machines by **minimal**, 49 are Quick
builds. Most use average MKI cycle counts, which can understate peak DSP
load. Check the [development notes](machines/minimal/README.md#development-status)
and back up affected slots before testing.

## Finding a machine

Search for a sound, a device code or an author. Try `vocal formant`, `kick dbx`,
`TX8BD`, `Hikari Monos` or `OTT Kompressor`. All search terms must match, in any order. Combine
the sound type with the author and device category to narrow the results.
**Reset** clears all filters. The short code identifies the machine on the MD.

## Loading User Machines

1. Choose **Connect MIDI → Allow MIDI access**, allow SysEx, and select the
   MIDI input and output. Close other applications using those ports.
2. Select a device profile and choose **Connect and scan**. The default
   profile is for the MKI UW+ with X.20 C examined in this project.
3. Choose a machine in **Library**. On a phone, choose **Choose slot**, tap
   a slot, then **Add to queue**. On desktop, drag a machine onto a slot
   or select a target in its details. A master queues its complete chain.
4. Open **Transfers** and choose **Load machines**. Keep the device idle and
   leave the current bank selected during the transfer.

The PNG viewer has a fixed bottom bar on phones. **Back to library** returns
straight to the list; **Close** returns to the machine details. Browser Back
and Android Back dismiss the image first, then return to the library.
Filters and the list position are preserved. Selecting a machine or adding
it to the queue does not send it to the device.

The queue works with the bank selected on the Machinedrum. Use **Refresh**
after changing banks on the device. The queue can replace a machine that
the current kit uses. It checks each target again before sending and stops
if the slot contents have changed since selection. It does not request
the current kit. If the device rejects a slot in use (NAK 10), the transfer
stops. Enhanced GUI must be available. The loader sends four NO key presses
to leave an open MACHINE MGR. Retargeting preserves the MDS payload bytes.

The queue clears automatically once the device confirms every machine.
Completed transfers remain in the session log. When the device reports Busy
while checking a slot, WebLoader retries the read for up to 30 seconds.
If the device stays busy, leave the same bank selected and choose **Load
machines** when it is idle. The queue checks the same slot again and skips
machines already confirmed in this queue. If a transfer fails or you
cancel, review and remove any failed entry before continuing.

For a User Machine, **Loaded** means the device returned the final commit ACK.
Machine transfers have no automatic backup or readback comparison. If a commit is unconfirmed, refresh
the target slot before retrying. Canceling cannot undo a completed commit.
**Export transfer log** saves the current session status and SysEx trace as JSON.

## Send SysEx with the destination chosen on the MD

1. Open a machine in the library and choose **Send SysEx**. If needed,
   allow MIDI and select both ports. A separate connection and scan
   is unnecessary. The existing connection is reused when available.
2. On the Machinedrum, open **Global → File → Machine Mgr**. Choose the
   bank and an empty or backed-up destination, including U17–U48 if
   available. Arm **RECV → YES** and leave it active.
3. Verify the destination on the MD, check the confirmation box and
   select **Send SysEx**. Check the actual destination on the device
   after the final acknowledgment. Repeat for each chain member.

Manual sends use the original file byte for byte. The slot on the grid
does not affect them. **Without an armed receiver, the device may replace
the slot embedded in the file.** The review shows that slot. WebLoader
sends no slot queries, kit checks, remote key presses or automatic backup
requests in this mode. It waits for the correct reply to each packet and
a matching commit acknowledgment. The replies repeat the file slot even
when the receiver redirects storage. Refresh before using the grid again.

## Placing a chain

Drag a master onto the first slot or choose its start slot in Details.
On a phone, tap the start slot and check the list before confirming.
A master shows its chain length in the library. You can find it by its
code even when the other members are hidden by your search.

| Master by minimal | Machines queued in order |
| --- | --- |
| [ALM-G1](machines/minimal/README.md#alm-g-paraphonic-fm) | ALM-G1 → ALM-G2 |
| EXP-G1 | EXP-G1 → EXP-G2 |
| EXP-T1 | EXP-T1 → EXP-T2 |
| EXP-U1 | EXP-U1 → EXP-U2 |
| [MIX-S1](machines/minimal/README.md#four-channel-stereo-ducking-mixer) | MIX-S1 → MIX-S2 |
| MUT-A1 | MUT-A1 → MUT-A2 |
| NOI-H1 | NOI-H1 → NOI-H2 |
| NOI-T1 | NOI-T1 → NOI-T2 |
| RVB-D1 | RVB-D1 → RVB-D2 |
| RVB-K1 | RVB-K1 → RVB-K2 |
| RVB-M1 | RVB-M1 → RVB-M2 |
| RVB-Y1 | RVB-Y1 → RVB-Y2 → RVB-Y3 |

For example, dropping RVB-Y1 on U04 fills U04–U06 across grid rows.
The whole chain must fit within U01–U16 without overlapping pending
transfers. If a scan shows an occupied slot, review the replacements.
For a conflict discovered after an offline placement, remove and re-add
the affected transfer before loading.

Each transfer can be removed separately. Dropping any follower on its own
queues just that machine. **Load machines** sends the queue one item at a
time. A failed transfer can leave earlier items installed. Assign the
machines to neighboring kit tracks on the device as described on their cards.

## Wavetables for WTB-03 and WTB-04

Open **Wavetables** in the top bar or use **Browse wavetables** in either
machine's details. The library has 168 tables in 21 original packs.
Misc has 24 tables, Shrub has 64, and Tonverk has 80. The waveform display
uses the actual 256-sample frames. **Play** previews the base oscillator
with adjustable pitch and volume. Auto sweep moves through POS and back.
Use the slider or the step buttons to hold a particular source frame.
The preview approximates the loader timing and omits warp, extra voices,
scale quantization and track processing.

- **Single table** places the selected sound in entry zero. The other
  seven entries are empty. For ROM1 set WAVE to 0, for ROM2 use 8, and
  for ROM16 use 120.
- **Full pack** uses the original eight tables in order. Select a pack
  or a member to audition. The current pack's original target is suggested.
  Changing the destination updates every WAVE value. For example, on ROM16
  the pack occupies WAVE 120–127.
- **Download SysEx** saves the current selection addressed to the chosen ROM.
  It works offline from MIDI. Machine slots U01–U16 and UW sample slots
  ROM1–16 are separate.

Both modes replace **one entire sample slot** in the current UW bank.
Some collections share destination numbers. Check the target after
switching packs. Stop playback on the MD, check available sample memory
and keep the same sample bank active. For a populated slot, use **Back up
sample slot** and check the downloaded SDS file before confirming the load.
The app flags packs above 102,912 samples, the largest previously tested
in the local MKI UW study. Actual free memory depends on the device and bank.

Connect MIDI and choose **Load table** or **Load pack**. Review the
replacement and confirm to start. Sample transfers require matching SDS
acknowledgments through the last packet. WebLoader then reads back the
sample and compares every PCM value. A failed verification or cancellation
can leave the destination changed. This path was tested with a simulated
device. Physical WebMIDI sample transfers remain unverified.

The sample catalog is generated from the original MDLab checkout with
`python -B scripts/import_wavetables.py ..\..\MDLab` from the WebLoader
root. The importer checks the original WAV, manifest and SDS files, preserves
each pack and verifies each extracted single-table sample. Use
`npm run build` and `npm test` after refreshing it.

## Version 0.1 limits

- Scanning and queued installs are limited to U01–U16. Direct reads of
  U17–U48 timed out on the tested device. Manual RECV redirection to high
  slots was tested in simulation only. The bank number and remote bank
  switching remain unverified.
- The MKI UW+ / X.20 C profile treats matching dump-request **NAK 12, detail 0**
  as an empty slot. This is a user-approved heuristic checked against the
  observed slot contents, not a general rule for all firmware or models.
  Timeouts and other errors never mean empty.
- Matching capability **NAK 15, detail 0** enables conservative transfer
  limits in that profile. Free memory stays unknown. An empty slot does not
  guarantee enough DSP memory or package storage.
- The **Standard** profile enables neither heuristic. Identity `X20` does
  not distinguish hardware models or firmware subrevisions. Support for
  other models has not been established.
- File versions and MDS package versions may differ. Package integrity
  checks are not DSP certification.
- Responsive layouts and navigation were checked in desktop Chrome at
  phone sizes. Physical Android gesture testing and a real WebMIDI write
  test remain outstanding. Earlier hardware reads used Python/RtMidi.

## Local development

Requires Node.js 22.18 or newer. Use a browser with WebMIDI and SysEx support,
such as desktop Chrome or Edge.

```powershell
npm ci
npm run dev
```

Open **http://127.0.0.1:5173/**. After installing dependencies, `start.cmd`
also starts the server. Keep its terminal open; stop with Ctrl+C.
WebMIDI requires HTTPS or localhost. Opening `index.html` as a file does not
work. The localhost address is accessible only on the computer running it.

```powershell
npm test
npm run build
npm run preview
```

The static build is in `artifacts/site/`; preview runs at
**http://127.0.0.1:4173/**. Relative asset paths support GitHub Pages subpaths.
Pushes to `main` run the tests, build, and Pages deployment.

## Library and sources

The [credits and sources](CREDITS.md) list all seven authors. Search also
recognizes forum handles such as BenjaminThomas and rafaelcruz314. The two
SMP-G2 packages share a device code. Select **murdenihcam** for the original
or **drelva** for the version with sample names and pitch compensation.
Drum banks contain independent voices and can be loaded individually.

The [community manifest](scripts/data/community.json) records the source URL
and SysEx SHA-256 by author and device code. For a refresh, compare the
actual download hashes, even if an embedded version has stayed the same.
Use one active file per author and code. Check the package with both
decoders, update the reference fixture and lock, and review the matching
guide. With Playwright and Chrome available, `node scripts/render_community.mjs`
renders the entries that have a summary and setup. The remaining descriptions
are original images. Browser rendering is optional for a normal site build.

Add matching `name.syx` and `name.png` files under `machines/<author>/`.
In that folder, add the device code to `library.json`. Follow the
[dbx example](machines/dbx/library.json) for the English title, sound type and
search keywords. Include common aliases and local spellings where useful.
`npm run catalog` joins these fields to the decoded machine by author and code.
It checks for missing or unused entries and rebuilds `catalog.json`, preserving
package names, content IDs, hashes and image paths.

The 50 machines by **minimal** are an [MDLab development snapshot](machines/minimal/README.md).
Their cards explain each knob alongside its range and default value. Scroll
to the bottom for the reported DSP cycles for MKII, MKI DRAM and MKI SRAM.

The 55 original X.20-C machines by **jmamma** have generated description
images. See [image generation](machines/jmamma/README.md) and [credits](CREDITS.md).

Original machine payloads are unchanged. No firmware or ROM files are included.

- `src/protocol.ts`: package validation, checksums, content IDs, retargeting.
- `src/session.ts`, `src/webmidi.ts`: serial transfers, WAIT/NAK/timeouts and
  final commit validation. `src/demo.ts` is a test adapter only.
- `src/main.ts`, `src/navigation.ts`, CSS: interface and browser history.
- `tests/`: tests covering navigation, all library packages, corrupt and
  unrelated responses, time limits, and missing or incorrect final ACKs.
- `package-lock.json`, `toolchain.lock.json`: pinned dependencies and sources.

There are no external fonts, trackers, or runtime CDNs. Local lab notes,
hardware traces, and diagnostic scripts are excluded from the public repository
and website build.
