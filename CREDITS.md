# Credits

## Machine library

| Author | Machines | Collection and source |
| --- | ---: | --- |
| bento909 | 8 | [BenjaminThomas · MDX20 User Machines](https://github.com/bento909/MDX20-User-Machines/tree/c3d61367b10b75bc914917f9ce392d7974ea2288) |
| dbx | 2 | [MonCalamari · DBX](https://moncalamari.github.io/dbx-usr-machines/) · [DR 0.5](https://github.com/MonCalamari/DBX-DR/releases/tag/drone-v0.5) · [K2 0.9](https://github.com/MonCalamari/DBX-K2/releases/tag/kick2-v0.9) |
| drelva | 22 | [Rafael Cruz · rafaelcruz314 · Drelva source](https://github.com/Zzzzzpt/Machinedrum-USR-byDrelva/tree/70d6b939e0960c5a54b97cb570c2bf169c9fe721) |
| jmamma | 55 | [X.20-C library](machines/jmamma/README.md) |
| minimal | 43 | [MDLab snapshot](machines/minimal/README.md) |
| murdenihcam | 15 | [USR machines](https://murdenihcam.github.io/murdenihcam-usr-machines/) · [Source](https://github.com/murdenihcam/murdenihcam-usr-machines/tree/d84b8f35b20453c998e1cf0c3ddf2cd115ca5bb1) |
| waftlord | 72 | [waft soft · wftlrd USR machines](https://wftlrd.uk/machinedrum-usr/) · USR collection v1.1 |

The [community manifest](scripts/data/community.json) identifies the original
downloads by URL and SHA-256. Individual SysEx files retain their original
bytes. WebLoader adds version suffixes to the murdenihcam filenames. The two
DBX images and 24 unchanged waftlord images are the supplied originals.
The other community cards combine editorial guides with package defaults.

Copyright © 2026 murdenihcam. See the [author's notice](machines/murdenihcam/NOTICE.md).
The murdenihcam and Drelva collections are distributed under the
[GNU GPL version 3](licenses/GPL-3.0.txt) or later as described by their authors.
The source links above point to the exact revisions used. Drelva's SMP-G2
is Rafael Cruz's modification of murdenihcam's earlier E12 granulator.
See the [modification history and notice](machines/drelva/SMP-G2-NOTICE.md).
Both the current original and the independent modification are included.
No demo audio is included.

The jmamma images were generated from the supplied
`USR-Machines/README.txt` and package metadata in the local X.20-C collection.
See [sources and generation](machines/jmamma/README.md).

The [minimal snapshot](machines/minimal/README.md) comes from MDLab. Its
English descriptions use the machine documentation and package defaults.
RVB-05 is based on the reverb from Mutable Instruments Rings, copyright
2014 Emilie Gillet. See the [MIT notice](machines/minimal/RVB-05.LICENSE.txt).
RVB-D1 and RVB-D2 adapt [dattorro-verb](https://github.com/el-visio/dattorro-verb/tree/41e976a0228a2472156f5c010b3bfbb444e777d2)
by Pauli Pölkki, copyright 2022. See the [MIT notice for the pair](machines/minimal/RVB-D1.LICENSE.txt).

The WTB-03 and WTB-04 sample library comes from the owner's
MDLab collections Misc, Shrub and Tonverk. The 21 supplied packs retain
their original contents. The individual exports use the same frame data.
The listener uses the MDLab WTB-03 Packer as its reference.

Library titles, sound types and search terms are editorial additions.
Author credits and descriptions correspond to the original files. This
repository does not grant a blanket license for these third-party materials.

The implementation follows the MDS/MDX sources pinned in `toolchain.lock.json`.
No Machinedrum firmware or ROM files are provided. WebLoader is an independent
project.
