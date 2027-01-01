# minimal · MDLab

This set contains 50 MDS 1.1 User Machines for MDX X.20-C. Choose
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

**[FM1-00](FM1-00.png)** r0002 is a single-track FM synth. Start a pattern,
set PTCH to 19, choose RBAS and turn VAL to 39. To keep it, select KEEP
and move VAL once. The first free slot is 0 on a fresh instance. Select
USR and move VAL to 0 to hear it again. KEEP never overwrites a sound.
For an explicit overwrite choose SAVE, select slot 0–31, then turn DPTH
up to 127. The DSP clears all 32 user slots on initialization.

RAND mixes seven families. In each family, VAL 0–127 selects a repeatable
seed. Try RKIK 17, RBAS 39, RPRC 65, RBEL 53, RKEY 27, RTEX 82 and RWLD 91.
MUT varies a fixed source until you leave the page. EVOL varies each result
in turn. Adjust ATK for pitch, HOLD for times, DEC for tone, LEVL for motion
and DPTH for overall strength, then move VAL. On UNDO turn VAL to restore
the previous sound. PRE 0–7 retains the original factory presets.

The order below refers to adjacent kit tracks. The destination U slots are
independent. Select a different free slot for each machine you intend to use.

| Family | Track order |
| --- | --- |
| ALM-G Paraphonic FM | ALM-G1 chord sequencer and voice → ALM-G2 harmony and FM controls |
| Exploratory Rhythm Gate | Audio source → EXP-G1 left → EXP-G2 right |
| Exploratory Transformations | EXP-T1 sequencer and voice → EXP-T2 controls |
| Exploratory Harmony | EXP-U1 chord sequencer and voice → EXP-U2 harmony and voice controls |
| Four-Channel Stereo Ducking Mixer | Four sources → MIX-S1 left → MIX-S2 right |
| Mutator Dual Filter | Audio source → MUT-A1 left → MUT-A2 right |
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

The EXP-T1 envelope update (cloud build r0006, following r0040) works
with the existing T2 r0012 on the next track to the right. T1 advances on
normal track trigs. DIM 11–17 add volume attack, pitch and position envelopes
to each step. ALL now includes all seven new rows. For a first sweep, see
[Step envelopes](https://minimal3734.github.io/WebLoader/machines/minimal/EXP-T.html#env).
Moving POS takes about three times the DSP load of a steady tone in offline
tests. Start with few tracks. This Quick build has not been hardware tested.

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
and U13. Check both destinations before loading. Put [G1 v0.11, r0024](ALM-G1.png)
on the left and [G2 v0.3, r0003](ALM-G2.png) immediately to its right.
Use cooperative memory and set G2 to TONAL. Trigger G2 on step 1 and G1
on every step. Set the G2 track LEVEL to 0 when listening to G1 directly.

**Unison.** Turn G2 CHRD one or two steps above MONO. The display reads
**2** for a pair at −4 and +4 cents and **3** for a centre oscillator
with two more at −11 and +11 cents. Each has its own FM modulator and
feedback. They play one note with shared envelopes, LFOs and octave shifts.
In Ratio each modulator follows its carrier. In Fixed they share one frequency.
Try a longer TIME to hear the beating.

**Updating existing kits.** Load G1 v0.11 before or together with G2 v0.3.
G1 v0.11 can also read G2 v0.2 with its original chord numbers. When switching
to G2 v0.3, adjust CHRD on the kit and any parameter locks or MIDI automation.
The first family now spans 0–15 and the parallel family spans 16–31.

| G2 v0.2 | G2 v0.3 | Sound |
| --- | --- | --- |
| 0 | 0 | MONO |
| 1–13 | 3–15 | FIF through CLST |
| 14 | 16 | Parallel MONO |
| 15–27 | 19–31 | Parallel FIF through CLST |

Use values 1 and 2 for the new unisons, or 17 and 18 in the parallel family.
G1 CHRD SET uses the same new numbers.

**First pattern.** The default donk uses RATI 72 (2:1), INDX 2, TIME 64,
FDBK 0 and CHRD MONO. A short FM envelope brightens the attack before
the bass fades. With G1 at its defaults move − once for five Funk Bass hits.

**TRIG RAND** resets all 16 steps to G2-relative offsets of zero and
the default envelopes, LFOs and ratio tuning. This clears pitch, chord and
voicing edits too. Then − applies a base figure and + a variation, each with
its own accents, timing and FM contours. G2 and SAVE copies stay intact.

**Feedback.** All 32 figures now vary FDBK ENVD and DEC. At FEEL + 64,
each hit adds 1–12 steps of feedback, then returns to the live G2 value.
If G2 FDBK is 52–63 when you load the figure, G1 stores a dip instead.
Feedback decays two DEC steps faster than INDX. Slightly wider INDX
depths make bright stabs stand out from softer notes. Try AMT 29, SIZE 5
and − with G2 FDBK at 0.

**Dubstep bass.** Set LEN 16 and choose TRIG RAND on G1. Use − for
the patterns below and + for variations. At these densities step 9 stays
free for the half-time snare in the base pattern. Each new figure uses
timing, accents and FM envelopes with no LFO depth.

| AMT | Figure | SIZE | Steps |
| --- | --- | --- | --- |
| 25 | Half-Time Sub | 5 | 1, 7, 11, 14, 16 |
| 26 | 2-Step Shuffle | 5 | 1, 4, 7, 12, 15 |
| 27 | Triplet Bass | 5 | 1, 3, 6, 11, 14 with triplet timing at FEEL − 64 |
| 28 | Dotted Push | 5 | 1, 4, 7, 10, 13 |
| 29 | Sub & Stabs | 5 | 1, 6, 8, 11, 12 |
| 30 | Eighth Wobble | 7 | 1, 3, 5, 7, 11, 13, 15 |
| 31 | Double Chops | 8 | 1, 5, 6, 7, 12, 13, 14, 15 |
| 32 | Turnaround | 6 | 1, 7, 13, 14, 15, 16 |

**Decay.** On G1 select LEVL, DEC, RAND and SIZE 16. Move + at AMT 1
for subtle changes around each stored decay. At AMT 8 the range runs
from half to twice the duration. AMT 16 gives a quarter to four times the
duration within the parameter limits. G2 TIME still scales the result.
For a single envelope or LFO parameter, − restores the selected steps
from before the first +. Use it before editing another row.

| DIM | FUNC | AMT | SIZE | Encoder | Result |
| --- | --- | --- | --- | --- | --- |
| EXPR | RAND | 1 | 16 | + | Vary expression while keeping the LFOs |
| EXPR | RAND | 2 | 16 | + | A new, wider variation |
| EXPR | RAND | 2 | 16 | − | Restore the original five hits with their accents and envelopes |
| ALL | RAND | 18 | 16 | + | Distribute two complete sets including pitch and chord |

**Timing.** Since G1 v0.10, TONE, EXPR and ALL leave the GROV offset on each
step intact. This includes RAND + and − across all eight sound families.
Select GROV (DIM 8) to edit the offsets directly. For triplets use TRPL
with GROV or TRIG. TRIG RAND still loads the timing of the new figure.

**TONE (DIM 11).** Use TONE RAND to keep a bass line in tune. It varies
LEVL, INDX and FDBK, including ATK, DEC, CURV and ENVD for each.
It leaves PTCH, CHRD, VOIC, RATI, pitch and ratio envelopes
and all LFOs untouched. Existing pitch sweeps keep playing, even on PAR 8.
A TONE − only restores the TONE rows. To undo a pitch sweep from EXPR,
use EXPR −.

**Other groups.** EXPR (DIM 10) groups VOIC, LEVL, INDX, RATI and FDBK.
EXPR RAND edits base values, ATK, DEC, CURV and ENVD. Both + and −
leave LFRQ and LDEP intact. ALL RAND (DIM 9) also edits PTCH, CHRD
and LFOs. All three groups preserve the hit pattern during RAND.
For PAR 0–6, AMT 1–16 sets the range. AMT 17–24 shares one to eight
sets across the selection.
A single − restores the selected group and steps from before the first +.
Do this before another pattern edit, a recall or a motif switch. Keep G2 active.
For other functions PAR 0 selects the base value. SHFT, REV and PERM
at PAR 0 move hits, rests and the corresponding modulation together.

**Sound families.** Start with TRIG RAND, AMT 10, SIZE 8 and +.
Switch to EXPR RAND, set SIZE 16 and turn PAR past LDEP to 8. At AMT 16
each + gives the clave a new percussion kit. Try PAR 7 for bass or 10 for
noise. One − restores your original selection even after changing families.
For percussion without new pitch sweeps, choose TONE before the first +.
TONE uses the same eight families and skips their ratio and voicing changes.

| PAR | Family | Typical sound |
| --- | --- | --- |
| 7 | Bass | Low octaves and simple ratios |
| 8 | Percussion | Kicks, toms, rims and ticks with short pitch sweeps |
| 9 | Texture | Moving ratios with swelling or inverted envelopes |
| 10 | Noise | Rough FM bursts with high feedback |
| 11 | Metallic | Inharmonic bells and ringing bars |
| 12 | Pluck | Fast attacks with short, pitched tails |
| 13 | Pad | Gradual attacks, slow decays and gentle movement |
| 14 | Glitch | Broken accents, octave leaps and sharp ratio changes |

With PAR 7–14, AMT 1–16 blends from the values before the first + toward
a fresh sound in the family. AMT 16 takes the full sound. AMT 17–24
shares one to eight complete sounds, giving priority to audible steps.
Each family combines eight starting sounds with variations in colour,
decay and curvature. ALL also varies harmony and LFO motion.
In EXPR only percussion changes the pitch envelope. Rolling another
family or using − restores that envelope on the selected steps. EXPR
preserves pitch steps, chord shapes and all LFO controls.
Use PAR 0–6 again for individual sound edits and group operations
such as SHFT. The numeric family choices add no new display labels.

**FEEL.** Turn − for timing and + for accents. The latter scales differences
in level, volume decay, FM depth, FM decay and feedback depth. At 0 these use neutral values,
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
and five LFOs. **TUNE** appears as **FUNC 14** without a text label.
Select FUNC 14 and VOIC, then move + for a fixed modulator or − for Ratio.
With FUNC 14 and CHRD, ± sets the fine offset to ± AMT cents.

Both machines are Quick builds, untested on hardware. Try an empty kit
first. The pair averaged about 8,658 cycles per block in a short five-voice
MKI DRAM simulation. Group edits reached 39,990 cycles in testing.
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
49 entries are Quick builds. DSP checks do not establish firmware or
hardware compatibility. For 46 machines, MDLab reports the measured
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
