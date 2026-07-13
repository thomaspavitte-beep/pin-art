// Procedurally drawn demo images — no assets to load, and each is designed
// for good relief: smooth gradients, soft edges, high contrast.

const W = 400;
const H = 500;

function makeCanvas() {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  return [c, ctx];
}

function capsule(ctx, x1, y1, x2, y2, w) {
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** The classic pin-art gesture: a hand pressed into the board. */
function hand() {
  const [tmp, t] = makeCanvas();
  t.fillStyle = '#fff';
  t.strokeStyle = '#fff';

  // palm
  t.save();
  t.translate(205, 345);
  t.rotate(-0.06);
  t.beginPath();
  t.ellipse(0, 0, 70, 88, 0, 0, Math.PI * 2);
  t.fill();
  t.restore();

  // fingers + thumb
  capsule(t, 168, 288, 152, 152, 35); // index
  capsule(t, 202, 280, 204, 128, 37); // middle
  capsule(t, 236, 284, 248, 148, 35); // ring
  capsule(t, 266, 298, 292, 194, 31); // pinky
  capsule(t, 145, 362, 70, 296, 40); // thumb

  const [c, ctx] = makeCanvas();
  ctx.filter = 'blur(5px)';
  ctx.drawImage(tmp, 0, 0);
  return c;
}

/** Smooth-shaded sphere — shows off gradient relief. */
function orb() {
  const [c, ctx] = makeCanvas();
  const g = ctx.createRadialGradient(162, 200, 12, 200, 248, 168);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.55, '#8a8a8a');
  g.addColorStop(1, '#000000');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(200, 248, 168, 0, Math.PI * 2);
  ctx.fill();
  return c;
}

/** Bold type — high-contrast edges. */
function type() {
  const [tmp, t] = makeCanvas();
  t.fillStyle = '#fff';
  t.textAlign = 'center';
  t.textBaseline = 'middle';
  t.font = '900 128px -apple-system, "Helvetica Neue", sans-serif';
  t.fillText('PIN', W / 2, 178);
  t.fillText('ART', W / 2, 322);

  const [c, ctx] = makeCanvas();
  ctx.filter = 'blur(2.5px)';
  ctx.drawImage(tmp, 0, 0);
  return c;
}

/** Interference waves — organic rolling relief. */
function waves() {
  const [c, ctx] = makeCanvas();
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const v =
        Math.sin(x * 0.028) +
        Math.sin(y * 0.036) +
        Math.sin((x + y) * 0.02) +
        Math.sin(Math.hypot(x - 200, y - 250) * 0.045);
      const lum = Math.round(((v / 4 + 1) / 2) * 255);
      const p = (y * W + x) * 4;
      d[p] = d[p + 1] = d[p + 2] = lum;
      d[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

export const demos = [
  { name: 'Hand', make: hand },
  { name: 'Orb', make: orb },
  { name: 'Type', make: type },
  { name: 'Waves', make: waves },
];
