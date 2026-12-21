// A guide describes the complete return, including the other tracks of a fixed chain.
// Each MD track is still mono. The MDS stereo-pair flag alone cannot identify these chains.
const mono = {
  mode: 'Mono',
  hint: 'Add a decorrelator after the reverb for stereo.',
  guide: 'For stereo, place a decorrelator such as DCR-01 immediately after the reverb. Pan the reverb left and the decorrelator right at equal levels.',
};

export function reverbOutput(author: string, code: string) {
  if (author === 'minimal') {
    if (/^RVB-0[1-8]$/.test(code)) return mono;
    if (/^RVB-X[1-6]$/.test(code)) return {
      mode: 'Mono',
      hint: 'For stereo, add a decorrelator after X6.',
      guide: 'For stereo, put a decorrelator such as DCR-01 directly after X6. Pan X6 left and the decorrelator right at equal levels. Set LEVEL to 0 on X1 through X5.',
    };
    if (/^RVB-Y[1-3]$/.test(code)) return {
      mode: 'Stereo',
      hint: 'Pan T3 and T4 to set stereo width.',
      guide: 'Set stereo width with PAN on T3 and T4. For full width, pan T3 hard left and T4 hard right at equal levels. Move both toward center to narrow the sound. Center both for mono.',
    };
    if (/^RVB-D[12]$/.test(code)) return {
      mode: 'Stereo',
      hint: 'Pan D1 left and D2 right. Reserve UW RAM slot R1.',
      guide: 'Pan D1 hard left and D2 hard right at equal LEVEL. Use WDTH on D1 to go from mono at 0 to full stereo at 127.',
    };
    if (/^RVB-K[12]$/.test(code)) return {
      mode: 'Stereo',
      hint: 'Pan K1 left and K2 right.',
      guide: 'Pan K1 left and K2 right at equal levels. Move both toward center for a narrower image. Center both for mono.',
    };
    if (/^RVB-M[12]$/.test(code)) return {
      mode: 'Stereo',
      hint: 'Set width with WDTH on M2.',
      guide: 'Pan M1 left and M2 right at equal levels. Set WDTH on M2 to 0 for mono or 127 for full stereo width.',
    };
  }
  if ((author === 'drelva' && code === 'EFX-RV') || (author === 'waftlord' && code === 'NFX-DU')) return mono;
}
