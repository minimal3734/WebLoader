import type { Periods } from './audition.ts';

function prepare(canvas: HTMLCanvasElement) {
  const width = canvas.clientWidth, height = canvas.clientHeight, ratio = Math.min(2, window.devicePixelRatio || 1);
  if (!width || !height) return;
  const w = Math.round(width * ratio), h = Math.round(height * ratio);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(w / width, 0, 0, h / height, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return { ctx, width, height };
}

function path(ctx: CanvasRenderingContext2D, wave: Float32Array, x: number, y: number, width: number, height: number) {
  ctx.beginPath();
  for (let i = 0; i <= wave.length; i++) {
    ctx.lineTo(x + i * width / wave.length, y - wave[i % wave.length] * height);
  }
}

export function paint(stack: HTMLCanvasElement, cycle: HTMLCanvasElement, data: Periods, pos: number) {
  const back = prepare(stack), front = prepare(cycle);
  if (!back || !front) return;
  const { ctx, width, height } = back;
  const amp = height * 0.158, dx = width * 0.23, inner = width - dx - 26;
  const span = height - 2 * amp - 16;
  const frames = data.raw.length, at = data.fractional[pos];
  const draw = (index: number, wave: Float32Array, highlight = false) => {
    const z = frames === 1 ? 0.5 : index / (frames - 1);
    const x = 13 + dx * z, y = height - 8 - amp - z * span;
    path(ctx, wave, x, y, inner, amp);
    ctx.strokeStyle = highlight ? '#ffbd71' : 'rgba(116,224,205,' + (0.82 - 0.48 * z) + ')';
    ctx.lineWidth = highlight ? 2.6 : 1.15;
    ctx.stroke();
    if (highlight) {
      ctx.fillStyle = '#ffbd71';
      ctx.beginPath(); ctx.arc(x, y - wave[0] * amp, 3.5, 0, 2 * Math.PI); ctx.fill();
    } else {
      ctx.lineTo(x + inner, y + amp); ctx.lineTo(x, y + amp);
      ctx.fillStyle = 'rgba(15,35,34,.43)';
      ctx.fill();
    }
  };
  ctx.lineJoin = 'round';
  for (let i = frames - 1; i >= 0; i--) draw(i, data.raw[i]);
  draw(at, data.waves[pos], true);

  const { ctx: c, width: w, height: h } = front;
  c.lineWidth = 1;
  for (let n = 1; n < 8; n++) {
    c.strokeStyle = '#293333';
    c.beginPath(); c.moveTo(w * n / 8, 0); c.lineTo(w * n / 8, h); c.stroke();
  }
  c.strokeStyle = '#42504f';
  c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke();
  path(c, data.waves[pos], 0, h / 2, w, h * 0.47);
  c.lineJoin = 'round'; c.lineWidth = 2; c.strokeStyle = '#ffbd71'; c.stroke();
  c.lineTo(w, h / 2); c.lineTo(0, h / 2); c.fillStyle = '#ffbd7119'; c.fill();
}
