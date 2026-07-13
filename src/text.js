// Renders a string to a portrait canvas sized for the sampler — white bold
// text on black, auto-fit with word wrap, soft blur for smooth pin edges.

const W = 400;
const H = 500;
const MAX_W = 352;
const MAX_H = 452;
const FONT = '-apple-system, "Helvetica Neue", sans-serif';

function wrapLines(ctx, text, maxWidth) {
  const out = [];
  for (const raw of text.split('\n')) {
    const words = raw.split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const tryLine = line + ' ' + words[i];
      if (ctx.measureText(tryLine).width <= maxWidth) line = tryLine;
      else {
        out.push(line);
        line = words[i];
      }
    }
    out.push(line);
  }
  return out;
}

export function textToCanvas(text) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  if (!text.trim()) return c;

  // largest size where every wrapped line fits the width and the block fits the height
  let size = 168;
  let lines = [];
  for (; size >= 24; size -= 8) {
    ctx.font = `900 ${size}px ${FONT}`;
    lines = wrapLines(ctx, text, MAX_W);
    const widest = Math.max(...lines.map((l) => ctx.measureText(l).width));
    if (widest <= MAX_W && lines.length * size * 1.14 <= MAX_H) break;
  }

  const tmp = document.createElement('canvas');
  tmp.width = W;
  tmp.height = H;
  const t = tmp.getContext('2d');
  t.fillStyle = '#fff';
  t.textAlign = 'center';
  t.textBaseline = 'middle';
  t.font = `900 ${size}px ${FONT}`;
  const lineH = size * 1.14;
  const y0 = H / 2 - ((lines.length - 1) * lineH) / 2;
  lines.forEach((l, i) => t.fillText(l, W / 2, y0 + i * lineH));

  ctx.filter = 'blur(2.5px)';
  ctx.drawImage(tmp, 0, 0);
  return c;
}
