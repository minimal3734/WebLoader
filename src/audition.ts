// Base oscillator shared by WTB-03/04. Matches the MDLab packer model:
// 256 samples per cycle, integer POS mapping, no interpolation in phase.
import { FRAME } from './wavetable.ts';

export const pitchStep = (v: number) => Math.round(1625 * (538240 / 1625) ** (v / 127));
export const pitchHz = (v: number) => pitchStep(v) * 44100 / (8192 * FRAME);

export function periods(pcm: Int16Array) {
  const count = pcm.length / FRAME;
  const raw = Array.from({ length: count }, (_, i) =>
    Float32Array.from(pcm.subarray(i * FRAME, (i + 1) * FRAME), v => v / 32768));
  const fractional: number[] = [];
  const waves = Array.from({ length: 128 }, (_, pos) => {
    const p16 = pos * 65536;
    const scaled = (p16 + Math.floor(p16 * 66052 / 8388608)) * (count - 1);
    const t = count === 128 ? pos : pos === 127 ? count - 1 : scaled / 8388608;
    fractional.push(t);
    const left = Math.floor(t), mix = t - left;
    if (!mix) return raw[left];
    return raw[left].map((v, j) => v + (raw[left + 1][j] - v) * mix);
  });
  // Positions 128+ address exact source frames for manual audition only.
  return { raw, waves: waves.concat(raw), fractional: fractional.concat(raw.map((_, i) => i)) };
}

export type Periods = ReturnType<typeof periods>;

export class Audition {
  private ctx?: AudioContext;
  private node?: AudioWorkletNode;
  private volume?: GainNode;
  private starting?: Promise<void>;
  private draw?: (pos: number) => void;

  async start(draw: (pos: number) => void) {
    this.draw = draw;
    if (!this.ctx) {
      const ctx = this.ctx = new AudioContext({ sampleRate: 44100 });
      this.starting = ctx.audioWorklet.addModule(new URL('./wavetable-voice.js', import.meta.url)).then(() => {
        const node = this.node = new AudioWorkletNode(ctx, 'wtb-voice', { numberOfInputs: 0, outputChannelCount: [1] });
        node.port.onmessage = event => this.draw?.(event.data);
        this.volume = ctx.createGain();
        this.volume.gain.value = 0;
        node.connect(this.volume).connect(ctx.destination);
      });
    }
    await Promise.all([this.ctx.resume(), this.starting]);
  }

  update(playing: boolean, sweep: boolean, pitch: number, duration: number, level: number, pos: number, data?: Periods) {
    if (!this.node || !this.volume || !this.ctx) return;
    this.node.port.postMessage({
      playing, sweep, pos, step: pitchStep(pitch), duration,
      periods: data?.waves, delays: data?.fractional.map(v => Number.isInteger(v) ? 10 : 18),
    });
    this.volume.gain.setTargetAtTime(playing ? level * 0.005 : 0, this.ctx.currentTime, 0.008);
  }
  stop() {
    this.draw = undefined;
    if (this.ctx && this.volume) this.volume.gain.setTargetAtTime(0, this.ctx.currentTime, 0.008);
    this.node?.port.postMessage({ playing: false });
  }
}
