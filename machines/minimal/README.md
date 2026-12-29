# minimal · MDLab

This set contains 47 MDS 1.1 User Machines for MDX X.20-C. Choose
**minimal** under **Author** or search by title, original module, keyword
or MD code. Open a card for setup and a row for each knob. The small
numbers below the knob name give its raw range. **Start** shows the raw
default before any display conversion on the Machinedrum.

The bottom of each card lists the cycles declared in that machine’s
SysEx header per 32 samples for MKII, MKI DRAM and MKI SRAM. When using
a chain, count the master and each bank separately. Actual processing
can exceed these declarations, especially with extra voices or effects.
The library uses descriptive titles. The MD still shows the short code.

## Using the machines

The order below refers to adjacent kit tracks. The destination U slots are
independent. Select a different free slot for each machine you intend to use.

| Family | Track order |
| --- | --- |
| ALM-G Paraphonic FM | ALM-G1 chord sequencer and voice → ALM-G2 harmony and FM controls |
| Exploratory Rhythm Gate | Audio source → EXP-G1 left → EXP-G2 right |
| Exploratory Transformations | EXP-T1 sequencer and voice → EXP-T2 controls |
| Exploratory Harmony | EXP-U1 chord sequencer and voice → EXP-U2 harmony and voice controls |
| Four-Channel Stereo Ducking Mixer | Four sources → MIX-S1 left → MIX-S2 right |
| Hikari Monos CV | NOI-H1 voice → NOI-H2 filter controls |
| Noise Texture Synth | NOI-T1 voice → NOI-T2 controls |
| el-visio Dattorro Stereo Plate | Source → RVB-D1 left → RVB-D2 right |
| Moritz Klein Triple Pair Reverb | Source → RVB-K1 left → RVB-K2 right |
| Alesis MIDIVerb I P41 Large Dark | Source → RVB-M1 left → RVB-M2 right |
| Resonant Loop Reverb | Source → RVB-Y1 mono → RVB-Y2 left → RVB-Y3 right |

**EXP-G** · [Function reference](https://minimal3734.github.io/WebLoader/machines/minimal/EXP-G.html) · [Print PDF](EXP-G.pdf) · [EXP-G1 card](EXP-G1.png) · [EXP-G2 card](EXP-G2.png)

G1 r0013 gates the track on its left. G2 r0006 provides the right output.
The pair requires cooperative memory and equal track levels, with G1 panned
hard left and G2 hard right. G2 FEEL scales timing, level and decay together.
The reference covers 24 profiles and per-step PAN, HOLD and GROV.

**EXP-T** · [Function reference](https://minimal3734.github.io/WebLoader/machines/minimal/EXP-T.html) · [Print PDF](EXP-T.pdf) · [EXP-T1 card](EXP-T1.png) · [EXP-T2 card](EXP-T2.png)

T1 r0040 and T2 r0012 combine a monophonic wavetable voice with 32 rhythm
profiles and 16 selection masks. T1 advances on normal track trigs. T2 belongs
immediately to its right. The reference covers each SEL mask, the DIM matrix
and the separate timing and accent controls in FEEL.

**EXP-U** · [Function reference](https://minimal3734.github.io/WebLoader/machines/minimal/EXP-U.html) · [Print PDF](EXP-U.pdf) · [EXP-U1 card](EXP-U1.png) · [EXP-U2 card](EXP-U2.png)

U1 r0009 and U2 r0003 play up to five voices with a shared filter and
envelope. U2 locks on matching trigs control ROOT, QNTZ and CHRD.
The reference covers 24 rhythm profiles, diatonic and parallel chords,
voicing, microtiming and parameter locks.

All three EXP pairs are Quick builds with volatile motif memory. A new kit
starts at TRIG · RAND, AMT 13 and SIZE 5. The first + generates a five-hit
variation. EXP-T and EXP-U default to natural minor and require cooperative
memory and WTB-03 packs in UW ROM1–8. The machines contain no samples.
Existing kits and parameter locks retain numeric values. Check DIM, FUNC
and the selection controls when changing versions.

**RVB-D stereo** uses [D1 r0007](RVB-D1.png) with [D2 r0006](RVB-D2.png).
If both machines are at r0006, only D1 needs updating. DECY 0–124 is unchanged.
Steps 125, 126 and 127 now give 110%, 115% and 120% feedback per stage.
Check old kits and parameter locks. Use 125 for the previous maximum.

Reserve UW RAM slot R1 for the pair. Keep it clear of recordings and other
machines. R2 stays free. If R1 is unavailable or the User Sample Bank leaves
too little room, both returns fall silent at MIX 127. Pan D1 hard left and D2
hard right at equal levels. Trigger both once before the source and keep them
active. Use WDTH on D1 to narrow the image. Start with low return levels,
as high RES or DECY above 120 can make the tail grow.

**RVB-Y stereo** uses Y1 r0010, Y2 r0004 and Y3 r0003 together. Leave R1
free. With the source on T1, set T2 LEVEL to 0 and keep all three effects
active. Pan T3 left and T4 right at equal levels. Move both PAN controls
toward center to narrow the image. WET on Y1 controls both channels.

For stereo from a mono reverb, put a decorrelator such as DCR-01 directly
after any of the eight standalone reverbs (RVB-01 through RVB-08).
Pan the return left and the decorrelator right at equal levels.

**RVB-K needs no RAM slot.** Its six delays use the memory of the two
effect tracks. R1 and R2 stay free, and the User Sample Bank has no
effect on the delay times. Pan K1 left and K2 right at equal levels.
Load K1 r0004 and K2 r0005 together for delay modulation. RATE and DPTH
on K2 move the two main delays together. Try RATE 48 and DPTH 36 for
a gentle shimmer. DPTH 0 preserves the previous sound. SR switches
the whole stereo reverb between 100%, 50% and 25% speed.

RVB-01 through RVB-08 are independent reverbs. Check each description for
UW RAM requirements. Keep the requested RAM slots free of recordings and
other users of the same memory. WTB-03 and WTB-04 read WTB-03 PACK v1
samples in UW ROM slots. Open [Wavetables](../../README.md#wavetables-for-wtb-03-and-wtb-04)
to audition and load a single table or all eight members of a pack.
Loading the machine itself leaves the samples unchanged.

### ALM-G Paraphonic FM

Select **ALM-G1** and **Queue 2 machines**. The original targets are U12
and U13. Check both destinations before loading. Put [G1 v0.3, r0010](ALM-G1.png)
on the left and [G2 v0.1, r0001](ALM-G2.png) immediately to its right.
G2 is unchanged. Use cooperative memory and set G2 to TONAL. Trigger G2 on
step 1 and G1 on every step. Set the G2 track LEVEL to 0 when listening to
G1 directly. No samples are needed. Locks from v0.2 keep their DIM numbers.

**First pattern.** Leave G1 at its defaults and move − once for five Funk
Bass hits. TRIG RAND gives each hit timing, level, volume decay and an FM
envelope. LEVL and INDX start at ATK 0. Move + to vary the profile.
For a bass line choose MONO on G2. On G1 choose a DIM, PAR, FUNC, AMT and
SIZE, then move the indicated encoder once. Its turn direction is immaterial.

| DIM | PAR | FUNC | AMT | SIZE | Encoder | Result |
| --- | --- | --- | --- | --- | --- | --- |
| PTCH | 0 | RAND | 4 | 16 | + | Small scale changes |
| EXPR | 0 | RAND | 18 | 16 | + | Distribute two sets of expression values |
| ALL | 0 | SHFT | 1 | 16 | + | Shift the whole motif forward one step |
| INDX | ENVD | SET | 40 | 16 | + | Positive FM envelope |
| INDX | DEC | RAND | 12 | 16 | + | Different decay times |
| INDX | LDEP | SET | 12 | 16 | + | Sine modulation |
| INDX | LFRQ | RAND | 16 | 16 | + | Different speeds |

**Groups.** PAR 0 selects the base value. EXPR (DIM 10) groups VOIC, LEVL,
INDX, RATI, FDBK and GROV. ALL (DIM 9) adds PTCH and CHRD. RAND keeps
the hit pattern. With PAR 0, SHFT, REV and PERM move hits and rests together
with the selected values, envelopes and LFOs. Other PAR settings change
only the selected modulation parameter.

**FEEL.** Turn − for timing and + for accents. The latter scales differences
in level, volume decay, FM depth and FM decay. At 0 these use neutral values,
64 reproduces the stored accents and 127 exaggerates them.

**Selection.** FROM + stores SIZE as the first step. For steps 9–16 set
SIZE to 9, move + in FROM, then set SIZE to 8 and choose the edit. FROM −
returns to step 1. SET and value RAND include rests. TRIG RAND uses the full
pattern. SAVE + stores the motif. SAVE − recalls it. Eight drafts and their
checkpoints are volatile and depend on G2 remaining active.

**Sound.** Each step has its own ATK, DEC, CURV, ENVD, LFRQ and LDEP for
PTCH, INDX, RATI, LEVL and FDBK. ENVD is bipolar. Set it with SET + or −.
CURV 32 is linear. LFRQ 40 gives 4 Hz. G2 TIME scales attack and decay,
leaving LFO rates alone. Every sounding chord restarts the five envelopes
and five LFOs. For a fixed modulator select TUNE and VOIC, then move +.
Move − for Ratio. TUNE and CHRD set the signed fine offset in cents.

Both machines are Quick builds, untested on hardware. Try an empty kit
first. The pair averaged about 8,608 cycles per block in a short five-voice
MKI DRAM simulation. Group edits reached 22,958 cycles in testing.
Actual peaks can be higher.

### Four-Channel Stereo Ducking Mixer

Search for **MIX-S1** and select **Queue 2 machines** to add the pair. Both r0001
files are Quick builds. Their original targets are U01 and U02. They use
track memory and leave both UW recording slots free.

1. Keep four adjacent source tracks active. Set their track LEVEL to 0
   to hear only the stereo mix. For example, put bass, pad, hats and kick
   on T1–T4.
2. Put [MIX-S1](MIX-S1.png) on T5 and [MIX-S2](MIX-S2.png) on T6.
   Pan T5 hard left and T6 hard right at equal levels. Trigger both once.
3. Use MIX1–MIX4 and PAN1–PAN4 on S1 to mix the sources in track order.
   Try PAN values of 64, 40, 88 and 64.
4. Place trigs on S2 wherever the mix should duck. Try DEP values of 112,
   96, 32 and 0 to leave the kick at full level. ATK sets the time to
   full depth, HOLD keeps it there and DEC sets the recovery time.
   FORM opens the mix early at 0, linearly at 64 or late at 127.

## Development status

These are development builds. The current NOI-03 is the r0007
noise gate test. NOI-04 r0005 passed MDLab DSP certification. The other
46 entries are Quick builds. DSP checks do not establish firmware or
hardware compatibility. For 45 machines, MDLab reports the measured
MKI mean in all three cycle fields. Peak load can be higher, especially
with additional voices and effects. NOI-03 and NOI-04 retain their separate
cycle fields. Back up affected slots before testing on hardware.

## Reproducing this snapshot

The [revision manifest](../../scripts/data/minimal-revisions.json) records
the MDLab revisions, original file slots, DSP status and dump SHA-256 values.
The importer checks the latest revision of each machine selected for WebLoader.
It copies the SysEx bytes unchanged and keeps the frozen stereo pair together.
It refuses a changed set of machine codes or conflicting destination dumps.
Review the [guides](../../scripts/data/minimal-guides.json) before updating.

With the matching MDLab checkout, Python, the WebLoader dependencies,
Chrome and Playwright 1.62.1 available to Node, run from the WebLoader root

```powershell
python -B scripts/import_mdlab.py ..\..\MDLab
node scripts/render_minimal.mjs
npm run build
npm test
```

The standard site build uses the existing PNGs and SysEx files. It does
not need MDLab, Python, Playwright or Chrome. The RVB-05 package includes
the [Mutable Instruments MIT notice](RVB-05.LICENSE.txt).
RVB-D1 and RVB-D2 share the [dattorro-verb MIT notice](RVB-D1.LICENSE.txt).
