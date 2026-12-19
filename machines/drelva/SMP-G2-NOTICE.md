# SMP-G2 0.63 — modified

Based on **SMP-G2 0.6 (E12 GRANULAR) by murdenihcam**, from
https://github.com/murdenihcam/murdenihcam-usr-machines at commit `cdef12ec70ced4f339818f0eb4f61edc6057ebd7`.
GPL-3.0 (see `LICENSE`); this modified version is GPL-3.0 too.

**Modified by Rafael Cruz, 2026-11-16.** One change: SMPL is a 0..127 knob with 5 settings per sample
(0-4 = slot 01 … 100-104 = slot 21, 105 and up stay on 21) and shows the sample names, the same knob as SMP-PL.
In the code: 8 words in TRIG (`granular_engine.inc`, under `if SMPL_WIDE`) and the SMPL entry in `SMP-G2_e12.json`.
Everything else is the original.

## Files
- `original/` — the untouched 0.6 sources and package (byte-identical to the one in the repo).
- `granular_engine.inc`, `tables.inc`, `SMP-G2_e12.asm56k`, `SMP-G2_e12.pbm` — sources of the mod.
- `build_g2.py [--certify] [--slot N]` — writes the JSON (names from `gen/gen_smp.py`), assembles with our
  `tools/asm56k.py` (auto_short), packs and certifies with `mds-tools`. Output `SMP-G2_mod.mds`, `SMP-G2_mod.syx`. The package in this folder is the generic build (names 01-21, every slot at 1/1).
- `compare.py <src> <mds>` — our assembly vs a package, word by word. With `SMPL_WIDE equ 0` the mod source
  assembles byte for byte to the original 0.6 program.
- `test_smpl.py` — runs TRIG in our emulator for SMPL 0..127 and checks the slot asked of SAMPLE_INFO.

When the samples change: update `NAMES` in `gen/gen_smp.py`, rebuild SMP-PL and this.

## 0.62 (2026-11-17)
Modified by Rafael Cruz: TRIG reads the SMP-PL SPEED table (gen/gen_smp.py, two bit masks SPD1/SPD2 written into SMP-G2_e12.asm56k by build_g2.py) and divides the native step by the speed each slot is stored at, so PTCH 64 is the original pitch on every slot (1/2, 1/4 and 1/8 too). Test: test_speed.py. 0.61 archived in usr/archive/smp_g2_v061.

## 0.63 (2026-11-25)
Modified by Rafael Cruz: the SPEED code in TRIG has no branch (`granular_engine.inc`, marked 0.63), so every slot runs the same instructions and the measured cycles do not depend on the sample set. Sound as 0.62.
