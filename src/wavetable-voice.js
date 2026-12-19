// Playback at 44.1 kHz. Approximate the MDLab packer's sample loading
// latency and ramp between successive periods over one 32-sample block.
class WtbVoice extends AudioWorkletProcessor {
  constructor() {
    super();
    this.phase = 0;
    this.direction = 1;
    this.cursor = 0;
    this.remaining = 0;
    this.playing = false;
    this.tail = 0;
    this.port.onmessage = ({ data: m }) => {
      if (!m.playing) {
        if (this.playing) this.tail = 64;
        this.playing = false;
        return;
      }
      if (m.periods || !this.playing || !m.sweep || this.sweep !== m.sweep) {
        this.cursor = m.pos;
        this.direction = m.pos === 127 ? -1 : 1;
      }
      if (m.periods) {
        this.periods = m.periods;
        this.delays = m.delays;
        this.active = m.pos;
        this.remaining = 0;
      }
      this.step = m.step;
      this.sweep = m.sweep;
      this.speed = 254 * 32 / (sampleRate * m.duration);
      this.playing = true;
    };
  }
  process(_, outputs) {
    if (!this.periods || (!this.playing && !this.tail)) return true;
    const out = outputs[0][0];
    for (let i = 0; i < out.length; i += 32) {
      const target = Math.round(this.cursor);
      if (this.sweep) {
        this.cursor = Math.min(127, Math.max(0, this.cursor + this.speed * this.direction));
        if (this.cursor === 0 || this.cursor === 127) this.direction *= -1;
      }
      let old;
      if (this.remaining && --this.remaining === 0) {
        old = this.periods[this.active];
        this.active = this.pending;
        if (this.playing) this.port.postMessage(this.active);
      }
      if (!this.remaining && this.active !== target) {
        this.pending = target;
        this.remaining = this.delays[target];
      }
      const current = this.periods[this.active];
      for (let j = 0; j < 32; j++) {
        const p = this.phase >>> 16;
        out[i + j] = old ? old[p] + (current[p] - old[p]) * j / 32 : current[p];
        this.phase = (this.phase + this.step * 8) & 0xffffff;
      }
      if (!this.playing && this.tail > 0) this.tail--;
    }
    return true;
  }
}
registerProcessor('wtb-voice', WtbVoice);
