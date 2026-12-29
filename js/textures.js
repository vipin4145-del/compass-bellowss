(function (global) {
  'use strict';

  const SC = (global.SeaChart = global.SeaChart || {});
  const { mulberry32, fbm, clamp } = SC.math;

  /**
   * Builds an aged vellum/parchment offscreen canvas with subtle fiber grain,
   * tea/salt staining, crease folds, and warm vignette edge darkening.
   */
  function createParchmentCanvas(width, height, seed) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    const rand = mulberry32(seed ^ 0x51a9d3);

    // Base warm vellum gradient
    const baseGrad = ctx.createRadialGradient(
      width * 0.48, height * 0.44, Math.min(width, height) * 0.08,
      width * 0.5, height * 0.5, Math.max(width, height) * 0.72
    );
    baseGrad.addColorStop(0, '#f3e7cb');
    baseGrad.addColorStop(0.55, '#ead8b2');
    baseGrad.addColorStop(0.86, '#dac293');
    baseGrad.addColorStop(1, '#c4a46f');
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, width, height);

    // Low-res organic tea/moisture blotch layer scaled smoothly
    const nw = Math.max(120, Math.floor(width / 8));
    const nh = Math.max(80, Math.floor(height / 8));
    const noiseCanvas = document.createElement('canvas');
    noiseCanvas.width = nw;
    noiseCanvas.height = nh;
    const nctx = noiseCanvas.getContext('2d');
    const img = nctx.createImageData(nw, nh);
    const data = img.data;

    for (let y = 0; y < nh; y++) {
      for (let x = 0; x < nw; x++) {
        const n1 = fbm(x * 0.045, y * 0.045, seed + 17, 4, 0.55, 2.0);
        const n2 = fbm(x * 0.14 + 31, y * 0.14 - 12, seed + 73, 3, 0.5, 2.1);
        const stain = clamp((n1 * 0.72 + n2 * 0.28 - 0.32) * 1.65, 0, 1);

        const idx = (y * nw + x) * 4;
        data[idx] = 138;     // warm burnt umber tint
        data[idx + 1] = 98;
        data[idx + 2] = 52;
        data[idx + 3] = Math.floor(stain * 58);
      }
    }
    nctx.putImageData(img, 0, 0);

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(noiseCanvas, 0, 0, width, height);
    ctx.restore();

    // Soft salt/foxing rings and aging patches
    for (let i = 0; i < 18; i++) {
      const cx = rand() * width;
      const cy = rand() * height;
      const r = (0.04 + rand() * 0.14) * Math.min(width, height);
      const rg = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
      const warm = rand() > 0.4;
      rg.addColorStop(0, warm ? 'rgba(155, 112, 58, 0.02)' : 'rgba(90, 68, 42, 0.015)');
      rg.addColorStop(0.75, warm ? 'rgba(148, 102, 48, 0.065)' : 'rgba(84, 62, 36, 0.045)');
      rg.addColorStop(1, 'rgba(148, 102, 48, 0)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle paper fiber strands
    ctx.save();
    ctx.lineWidth = 0.7;
    for (let i = 0; i < 950; i++) {
      const x = rand() * width;
      const y = rand() * height;
      const len = 5 + rand() * 18;
      const ang = rand() * Math.PI * 2;
      const alpha = 0.025 + rand() * 0.04;
      ctx.strokeStyle = rand() > 0.45
        ? `rgba(110, 78, 42, ${alpha.toFixed(3)})`
        : `rgba(255, 248, 226, ${(alpha * 1.1).toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
    ctx.restore();

    // Fine foxing speckles
    for (let i = 0; i < 650; i++) {
      const x = rand() * width;
      const y = rand() * height;
      const r = 0.5 + rand() * 1.5;
      ctx.fillStyle = `rgba(104, 70, 34, ${(0.04 + rand() * 0.09).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Authentic folded chart crease lines (3 vertical, 1 horizontal)
    const creases = [
      { x1: width * 0.5, y1: 0, x2: width * 0.5, y2: height, alpha: 0.14 },
      { x1: width * 0.25, y1: 0, x2: width * 0.25, y2: height, alpha: 0.085 },
      { x1: width * 0.75, y1: 0, x2: width * 0.75, y2: height, alpha: 0.085 },
      { x1: 0, y1: height * 0.5, x2: width, y2: height * 0.5, alpha: 0.13 }
    ];

    ctx.save();
    for (const c of creases) {
      const isVert = c.x1 === c.x2;
      const g = isVert
        ? ctx.createLinearGradient(c.x1 - 12, 0, c.x1 + 12, 0)
        : ctx.createLinearGradient(0, c.y1 - 12, 0, c.y1 + 12);
      g.addColorStop(0, 'rgba(92, 62, 28, 0)');
      g.addColorStop(0.45, `rgba(74, 48, 22, ${c.alpha})`);
      g.addColorStop(0.52, `rgba(255, 246, 220, ${c.alpha * 0.7})`);
      g.addColorStop(1, 'rgba(92, 62, 28, 0)');
      ctx.fillStyle = g;
      if (isVert) {
        ctx.fillRect(c.x1 - 12, 0, 24, height);
      } else {
        ctx.fillRect(0, c.y1 - 12, width, 24);
      }
    }
    ctx.restore();

    // Inner aged border burn / vignette
    const edgeGrad = ctx.createRadialGradient(
      width * 0.5, height * 0.5, Math.min(width, height) * 0.36,
      width * 0.5, height * 0.5, Math.max(width, height) * 0.66
    );
    edgeGrad.addColorStop(0, 'rgba(110, 74, 34, 0)');
    edgeGrad.addColorStop(0.75, 'rgba(98, 64, 28, 0.09)');
    edgeGrad.addColorStop(1, 'rgba(66, 40, 16, 0.32)');
    ctx.fillStyle = edgeGrad;
    ctx.fillRect(0, 0, width, height);

    return canvas;
  }

  /**
   * Builds a rich dark walnut / mahogany desk texture canvas for the background
   * around the sea-chart sheet.
   */
  function createDeskCanvas(size, seed) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const rand = mulberry32(seed ^ 0x2c7e11);

    ctx.fillStyle = '#241810';
    ctx.fillRect(0, 0, size, size);

    // Subtle horizontal wood planks
    const plankCount = 4;
    const plankH = size / plankCount;
    for (let p = 0; p < plankCount; p++) {
      const y0 = p * plankH;
      const toneShift = (rand() - 0.5) * 14;
      const pg = ctx.createLinearGradient(0, y0, 0, y0 + plankH);
      pg.addColorStop(0, `rgb(${44 + toneShift}, ${29 + toneShift * 0.6}, ${19 + toneShift * 0.4})`);
      pg.addColorStop(0.5, `rgb(${36 + toneShift}, ${23 + toneShift * 0.6}, ${15 + toneShift * 0.4})`);
      pg.addColorStop(1, `rgb(${28 + toneShift}, ${18 + toneShift * 0.6}, ${12 + toneShift * 0.4})`);
      ctx.fillStyle = pg;
      ctx.fillRect(0, y0, size, plankH);

      // Grain streaks
      for (let i = 0; i < 48; i++) {
        const gy = y0 + rand() * plankH;
        const alpha = 0.04 + rand() * 0.08;
        ctx.strokeStyle = rand() > 0.35
          ? `rgba(12, 7, 4, ${alpha.toFixed(3)})`
          : `rgba(105, 68, 38, ${(alpha * 0.6).toFixed(3)})`;
        ctx.lineWidth = 0.8 + rand() * 1.8;
        ctx.beginPath();
        ctx.moveTo(0, gy);
        const wave = (rand() - 0.5) * 8;
        ctx.bezierCurveTo(size * 0.33, gy + wave, size * 0.66, gy - wave, size, gy);
        ctx.stroke();
      }

      // Plank seam
      ctx.fillStyle = 'rgba(8, 4, 2, 0.55)';
      ctx.fillRect(0, y0, size, 1.5);
      ctx.fillStyle = 'rgba(130, 88, 52, 0.1)';
      ctx.fillRect(0, y0 + 1.5, size, 1);
    }

    return canvas;
  }

  SC.textures = {
    createParchmentCanvas,
    createDeskCanvas
  };
})(window);
