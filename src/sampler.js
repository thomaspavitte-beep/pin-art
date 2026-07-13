/**
 * Samples any drawable source (image, canvas — later a <video>) down to the
 * pin grid. `sample()` re-reads the source every call, so an animated source
 * just needs to be sampled once per frame.
 */
export class Sampler {
  constructor(cols, rows) {
    this.cols = cols;
    this.rows = rows;
    this.canvas = document.createElement('canvas');
    this.canvas.width = cols;
    this.canvas.height = rows;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
    this.source = null;
  }

  setSource(src) {
    this.source = src;
  }

  /** @returns {Float32Array|null} depths 0..1, row 0 = bottom of the board */
  sample({ invert = false, gamma = 1.0, mirror = false } = {}) {
    const src = this.source;
    if (!src) return null;
    const sw = src.naturalWidth || src.videoWidth || src.width;
    const sh = src.naturalHeight || src.videoHeight || src.height;
    if (!sw || !sh) return null;

    const { cols, rows, ctx } = this;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, cols, rows);

    // cover-fit crop
    const scale = Math.max(cols / sw, rows / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    if (mirror) {
      ctx.save();
      ctx.translate(cols, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(src, (cols - dw) / 2, (rows - dh) / 2, dw, dh);
    if (mirror) ctx.restore();

    const data = ctx.getImageData(0, 0, cols, rows).data;
    const out = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      const srcRow = rows - 1 - r; // canvas y-down -> board y-up
      for (let c = 0; c < cols; c++) {
        const p = (srcRow * cols + c) * 4;
        let lum = (0.2126 * data[p] + 0.7152 * data[p + 1] + 0.0722 * data[p + 2]) / 255;
        if (gamma !== 1.0) lum = Math.pow(lum, gamma);
        if (invert) lum = 1 - lum;
        out[r * cols + c] = lum;
      }
    }
    return out;
  }
}
