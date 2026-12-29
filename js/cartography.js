(function (global) {
  'use strict';

  const SC = (global.SeaChart = global.SeaChart || {});
  const { mulberry32, clamp, toRoman } = SC.math;

  /**
   * Renders the static illustrated sea-chart onto an offscreen canvas so the
   * animation loop can composite it effortlessly at 60 FPS.
   */
  function renderStaticChart(world, parchmentCanvas, options) {
    const opts = options || { showRhumb: true, showSoundings: true };
    const W = world.width;
    const H = world.height;
    const M = world.margin;

    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const rand = mulberry32(world.seed ^ 0x993a1f);

    // 1. Aged vellum parchment backdrop
    ctx.drawImage(parchmentCanvas, 0, 0, W, H);

    // Clip interior map drawing neatly inside the degree scale frame
    ctx.save();
    ctx.beginPath();
    ctx.rect(M, M, W - M * 2, H - M * 2);
    ctx.clip();

    // 2. Subtle sea & land watercolor wash baked from the heightfield
    const washW = world.gridW;
    const washH = world.gridH;
    const washCanvas = document.createElement('canvas');
    washCanvas.width = washW;
    washCanvas.height = washH;
    const wctx = washCanvas.getContext('2d');
    const img = wctx.createImageData(washW, washH);
    const data = img.data;
    const sea = world.seaLevel;

    for (let i = 0; i < world.grid.length; i++) {
      const h = world.grid[i];
      const p = i * 4;
      if (h < sea) {
        const depth = clamp((sea - h) / 0.38, 0, 1);
        // Shallow verdigris-cerulean glow near coastlines fading to soft parchment sea
        const coastal = Math.pow(1 - depth, 2.2);
        data[p] = Math.round(78 + coastal * 42);
        data[p + 1] = Math.round(118 + coastal * 40);
        data[p + 2] = Math.round(114 + coastal * 28);
        data[p + 3] = Math.round(28 + coastal * 86);
      } else {
        // Warm sepia-ochre tinted landmass with gentle relief darkening
        const alt = clamp((h - sea) / 0.32, 0, 1);
        data[p] = Math.round(218 - alt * 34);
        data[p + 1] = Math.round(191 - alt * 36);
        data[p + 2] = Math.round(138 - alt * 34);
        data[p + 3] = Math.round(170 + alt * 55);
      }
    }
    wctx.putImageData(img, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(washCanvas, 0, 0, W, H);
    ctx.restore();

    // 3. Soft coastal hill-shadow hatch lines inside the land
    ctx.save();
    ctx.strokeStyle = 'rgba(84, 58, 34, 0.08)';
    ctx.lineWidth = 0.8;
    for (let y = M; y < H - M; y += 7) {
      let drawing = false;
      ctx.beginPath();
      for (let x = M; x < W - M; x += 7) {
        const h = world.sampleHeight(x, y);
        const onLand = h >= sea && h < sea + 0.055;
        if (onLand) {
          if (!drawing) {
            ctx.moveTo(x, y);
            drawing = true;
          } else {
            ctx.lineTo(x, y);
          }
        } else {
          drawing = false;
        }
      }
      ctx.stroke();
    }
    ctx.restore();

    // 4. Bathymetric coastal ripple contours
    ctx.save();
    ctx.lineCap = 'round';
    for (const band of world.bathyContours) {
      ctx.strokeStyle = `rgba(54, 86, 84, ${band.alpha})`;
      ctx.lineWidth = band.width;
      ctx.beginPath();
      for (let i = 0; i < band.segs.length; i++) {
        const s = band.segs[i];
        ctx.moveTo(s[0][0], s[0][1]);
        ctx.lineTo(s[1][0], s[1][1]);
      }
      ctx.stroke();
    }
    ctx.restore();

    // 5. Radiating Portolan Rhumb-Line Network (optional toggle)
    if (opts.showRhumb) {
      drawRhumbLines(ctx, world);
    }

    // 6. Subtle latitude / longitude graticule lines
    drawGraticule(ctx, world);

    // 7. Reefs & stippled sandbanks
    drawReefs(ctx, world, rand);

    // 8. Double-inked hand-drawn coastlines
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Outer subtle ink bleed
    ctx.strokeStyle = 'rgba(54, 34, 18, 0.24)';
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    for (let i = 0; i < world.coastSegments.length; i++) {
      const s = world.coastSegments[i];
      ctx.moveTo(s[0][0], s[0][1]);
      ctx.lineTo(s[1][0], s[1][1]);
    }
    ctx.stroke();

    // Crisp sepia master shoreline
    ctx.strokeStyle = '#332114';
    ctx.lineWidth = 1.95;
    ctx.beginPath();
    for (let i = 0; i < world.coastSegments.length; i++) {
      const s = world.coastSegments[i];
      ctx.moveTo(s[0][0], s[0][1]);
      ctx.lineTo(s[1][0], s[1][1]);
    }
    ctx.stroke();
    ctx.restore();

    // 9. Dotted curved trade routes connecting ports
    drawTradeRoutes(ctx, world);

    // 10. Ink-drawn pine forest clusters
    drawForests(ctx, world);

    // 11. Hand-engraved molehill mountains (depth-sorted)
    drawMountains(ctx, world);

    // 12. Ports / walled towns and Lighthouse towers
    drawPorts(ctx, world);
    drawLighthouses(ctx, world);

    // 13. Fathom soundings (optional toggle)
    if (opts.showSoundings) {
      drawSoundings(ctx, world);
    }

    // 14. Typography: Seas, Islands, Ports, Reefs
    drawLabels(ctx, world);

    // 15. Ornate Title Cartouche & Scale Bar
    drawCartouche(ctx, world);

    // Restore outside interior clip so degree border paints sharply
    ctx.restore();

    // 16. Alternating Degree Scale Frame & Outer Ornamental Border
    drawBorderFrame(ctx, world);

    return canvas;
  }

  function drawRhumbLines(ctx, world) {
    const W = world.width;
    const H = world.height;
    const hubs = [
      { x: world.rose.x, y: world.rose.y, count: 32, strong: true },
      ...world.miniRoses.map((r) => ({ x: r.x, y: r.y, count: 16, strong: false }))
    ];
    const maxLen = Math.hypot(W, H);

    ctx.save();
    for (const hub of hubs) {
      for (let i = 0; i < hub.count; i++) {
        const ang = (i / hub.count) * Math.PI * 2;
        const isCardinal = hub.count === 32 ? i % 8 === 0 : i % 4 === 0;
        const isInter = hub.count === 32 ? i % 4 === 0 : i % 2 === 0;

        if (isCardinal) {
          ctx.strokeStyle = hub.strong ? 'rgba(62, 42, 24, 0.25)' : 'rgba(62, 42, 24, 0.14)';
          ctx.lineWidth = hub.strong ? 0.95 : 0.65;
        } else if (isInter) {
          ctx.strokeStyle = hub.strong ? 'rgba(155, 48, 34, 0.2)' : 'rgba(155, 48, 34, 0.12)';
          ctx.lineWidth = 0.65;
        } else {
          ctx.strokeStyle = hub.strong ? 'rgba(54, 92, 88, 0.16)' : 'rgba(54, 92, 88, 0.1)';
          ctx.lineWidth = 0.5;
        }

        const r0 = hub.strong ? 28 : 18;
        ctx.beginPath();
        ctx.moveTo(hub.x + Math.cos(ang) * r0, hub.y + Math.sin(ang) * r0);
        ctx.lineTo(hub.x + Math.cos(ang) * maxLen, hub.y + Math.sin(ang) * maxLen);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawGraticule(ctx, world) {
    const { width: W, height: H, margin: M } = world;
    const cols = 10;
    const rows = 6;
    const stepX = (W - M * 2) / cols;
    const stepY = (H - M * 2) / rows;

    ctx.save();
    ctx.strokeStyle = 'rgba(72, 50, 30, 0.16)';
    ctx.lineWidth = 0.7;
    ctx.setLineDash([4, 6]);
    for (let i = 1; i < cols; i++) {
      const x = M + i * stepX;
      ctx.beginPath();
      ctx.moveTo(x, M);
      ctx.lineTo(x, H - M);
      ctx.stroke();
    }
    for (let j = 1; j < rows; j++) {
      const y = M + j * stepY;
      ctx.beginPath();
      ctx.moveTo(M, y);
      ctx.lineTo(W - M, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawReefs(ctx, world, rand) {
    ctx.save();
    for (const r of world.reefs) {
      ctx.save();
      ctx.translate(r.x, r.y);
      ctx.rotate(r.angle);

      // Stippled sandbank dots
      ctx.fillStyle = 'rgba(92, 66, 38, 0.42)';
      for (let i = 0; i < 24; i++) {
        const a = rand() * Math.PI * 2;
        const d = Math.sqrt(rand());
        const px = Math.cos(a) * r.rx * d;
        const py = Math.sin(a) * r.ry * d;
        ctx.beginPath();
        ctx.arc(px, py, 0.75 + rand() * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }

      // Traditional '+' rock danger marks
      ctx.strokeStyle = 'rgba(64, 38, 20, 0.72)';
      ctx.lineWidth = 1.05;
      for (let i = 0; i < r.rocks; i++) {
        const px = (rand() - 0.5) * r.rx * 1.15;
        const py = (rand() - 0.5) * r.ry * 1.15;
        ctx.beginPath();
        ctx.moveTo(px - 2.6, py);
        ctx.lineTo(px + 2.6, py);
        ctx.moveTo(px, py - 2.6);
        ctx.lineTo(px, py + 2.6);
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawTradeRoutes(ctx, world) {
    ctx.save();
    ctx.strokeStyle = 'rgba(132, 42, 30, 0.45)';
    ctx.lineWidth = 1.45;
    ctx.setLineDash([6, 7]);
    ctx.lineCap = 'round';
    for (const r of world.routes) {
      ctx.beginPath();
      ctx.moveTo(r.x1, r.y1);
      ctx.quadraticCurveTo(r.cx, r.cy, r.x2, r.y2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawForests(ctx, world) {
    ctx.save();
    for (const f of world.forests) {
      for (let i = 0; i < f.tufts; i++) {
        const ox = (i - (f.tufts - 1) * 0.5) * 6.5 * f.scale;
        const oy = (i % 2) * 2.5 * f.scale;
        const tx = f.x + ox;
        const ty = f.y + oy;
        const s = 4.6 * f.scale;

        ctx.fillStyle = 'rgba(94, 114, 72, 0.36)';
        ctx.strokeStyle = 'rgba(54, 48, 28, 0.65)';
        ctx.lineWidth = 0.85;
        ctx.beginPath();
        ctx.moveTo(tx, ty - s * 1.5);
        ctx.lineTo(tx - s * 0.85, ty);
        ctx.lineTo(tx + s * 0.85, ty);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx, ty + s * 0.45);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawMountains(ctx, world) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (const m of world.mountains) {
      const s = m.size;
      const baseW = s * 1.05;
      const h = s * 0.72;

      // Soft parchment fill masks background lines behind the peak
      ctx.beginPath();
      ctx.moveTo(m.x - baseW, m.y + h * 0.25);
      ctx.quadraticCurveTo(m.x - baseW * 0.22, m.y - h * 0.7, m.x, m.y - h);
      ctx.quadraticCurveTo(m.x + baseW * 0.24, m.y - h * 0.68, m.x + baseW, m.y + h * 0.25);
      ctx.closePath();
      ctx.fillStyle = 'rgba(218, 194, 146, 0.88)';
      ctx.fill();

      // Right-hand engraved shadow hatching slope (west sun!)
      ctx.beginPath();
      ctx.moveTo(m.x, m.y - h);
      ctx.quadraticCurveTo(m.x + baseW * 0.24, m.y - h * 0.68, m.x + baseW, m.y + h * 0.25);
      ctx.lineTo(m.x + baseW * 0.08, m.y + h * 0.12);
      ctx.closePath();
      ctx.fillStyle = 'rgba(84, 58, 34, 0.22)';
      ctx.fill();

      // Diagonal pen hatches on shaded side
      ctx.strokeStyle = 'rgba(58, 38, 22, 0.42)';
      ctx.lineWidth = 0.75;
      for (let k = 1; k <= 4; k++) {
        const f = k / 5;
        const sx = m.x + baseW * f * 0.18;
        const sy = m.y - h * (1 - f * 0.85);
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + baseW * (0.28 + f * 0.26), sy + h * 0.28);
        ctx.stroke();
      }

      // Crisp silhouette ridge stroke
      ctx.strokeStyle = '#3c2817';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(m.x - baseW, m.y + h * 0.25);
      ctx.quadraticCurveTo(m.x - baseW * 0.22, m.y - h * 0.7, m.x, m.y - h);
      ctx.quadraticCurveTo(m.x + baseW * 0.24, m.y - h * 0.68, m.x + baseW, m.y + h * 0.25);
      ctx.stroke();

      // Slight ridge crest divider
      ctx.strokeStyle = 'rgba(60, 40, 23, 0.55)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y - h);
      ctx.quadraticCurveTo(m.x + baseW * 0.06, m.y - h * 0.25, m.x + baseW * 0.04, m.y + h * 0.14);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawPorts(ctx, world) {
    ctx.save();
    for (const p of world.ports) {
      // Tiny harbor anchorage ring
      ctx.strokeStyle = 'rgba(132, 42, 30, 0.62)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(p.seaX, p.seaY, 4.5, 0, Math.PI * 2);
      ctx.stroke();

      // Delicate town spires / fort icon
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = '#f2e4c2';
      ctx.strokeStyle = '#321f12';
      ctx.lineWidth = 1.15;

      if (p.isCapital) {
        // Citadel / capital marker (concentric red-gold seal + tiny spire)
        ctx.fillStyle = '#9b3022';
        ctx.beginPath();
        ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ecd393';
        ctx.beginPath();
        ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#321f12';
        ctx.beginPath();
        ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function drawLighthouses(ctx, world) {
    ctx.save();
    for (const lh of world.lighthouses) {
      ctx.save();
      ctx.translate(lh.x, lh.y);

      // Base stone plinth
      ctx.fillStyle = '#e7d5af';
      ctx.strokeStyle = '#2d1c11';
      ctx.lineWidth = 1.15;
      ctx.beginPath();
      ctx.moveTo(-5, 4);
      ctx.lineTo(-3, -12);
      ctx.lineTo(3, -12);
      ctx.lineTo(5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Red warning stripe
      ctx.fillStyle = '#9b3022';
      ctx.fillRect(-3.6, -7, 7.2, 4);

      // Lantern room cap
      ctx.fillStyle = '#f2cc6c';
      ctx.beginPath();
      ctx.arc(0, -13.5, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawSoundings(ctx, world) {
    ctx.save();
    ctx.font = 'italic 11.5px "IM Fell English", Georgia, serif';
    ctx.fillStyle = 'rgba(48, 66, 66, 0.72)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const s of world.soundings) {
      ctx.fillText(String(s.depth), s.x, s.y);
    }
    ctx.restore();
  }

  function drawHaloText(ctx, text, x, y, fill, halo, lineWidth) {
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.miterLimit = 2;
    ctx.strokeStyle = halo || 'rgba(238, 224, 192, 0.78)';
    ctx.lineWidth = lineWidth || 4;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function drawLabels(ctx, world) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Wide spaced italic sea names
    for (const s of world.seaLabels) {
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(s.rot);
      ctx.font = 'italic 22px "IM Fell English", Georgia, serif';
      const spaced = s.name.split('').join(' ');
      drawHaloText(ctx, spaced, 0, 0, 'rgba(44, 72, 72, 0.78)', 'rgba(236, 222, 188, 0.55)', 3);
      ctx.restore();
    }

    // Island / Landmass names in dignified serif small-caps
    for (const l of world.landLabels) {
      ctx.font = l.isMajor
        ? '700 17px "Cinzel", Georgia, serif'
        : '600 13px "IM Fell English SC", Georgia, serif';
      const text = l.isMajor ? l.name.toUpperCase() : l.name;
      drawHaloText(ctx, text, l.x, l.y - 2, 'rgba(44, 28, 16, 0.88)', 'rgba(229, 206, 160, 0.82)', 4.5);
    }

    // Port labels
    ctx.font = 'italic 14.5px "IM Fell English", Georgia, serif';
    for (const p of world.ports) {
      const offsetY = p.seaY > p.y ? -15 : 17;
      drawHaloText(ctx, p.name, p.x, p.y + offsetY, '#3a1f14', 'rgba(241, 228, 198, 0.86)', 4);
    }

    // Named Reef labels
    ctx.font = 'italic 11.5px "IM Fell English", Georgia, serif';
    for (const r of world.reefs) {
      if (!r.name) continue;
      drawHaloText(ctx, r.name, r.x, r.y + r.ry + 11, 'rgba(92, 54, 34, 0.82)', 'rgba(236, 222, 188, 0.72)', 3);
    }

    ctx.restore();
  }

  function drawCartouche(ctx, world) {
    const c = world.cartouche;
    const hw = c.w * 0.5;
    const hh = c.h * 0.5;

    ctx.save();
    ctx.translate(c.x, c.y);

    // Subtle soft drop shadow beneath parchment scroll
    ctx.fillStyle = 'rgba(44, 28, 14, 0.22)';
    ctx.beginPath();
    ctx.roundRect(-hw + 5, -hh + 6, c.w, c.h, 14);
    ctx.fill();

    // Scrolled baroque shield body
    const bg = ctx.createLinearGradient(0, -hh, 0, hh);
    bg.addColorStop(0, '#f4e8ca');
    bg.addColorStop(0.55, '#ead8b2');
    bg.addColorStop(1, '#d9c08e');
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#3b2615';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-hw + 16, -hh);
    ctx.lineTo(hw - 16, -hh);
    ctx.quadraticCurveTo(hw + 10, -hh + 6, hw, -hh + 28);
    ctx.lineTo(hw, hh - 28);
    ctx.quadraticCurveTo(hw + 10, hh - 6, hw - 16, hh);
    ctx.lineTo(-hw + 16, hh);
    ctx.quadraticCurveTo(-hw - 10, hh - 6, -hw, hh - 28);
    ctx.lineTo(-hw, -hh + 28);
    ctx.quadraticCurveTo(-hw - 10, -hh + 6, -hw + 16, -hh);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner double filigree border
    ctx.strokeStyle = 'rgba(138, 92, 34, 0.72)';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.roundRect(-hw + 10, -hh + 10, c.w - 20, c.h - 20, 8);
    ctx.stroke();

    ctx.strokeStyle = '#9b3022';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.roundRect(-hw + 14, -hh + 14, c.w - 28, c.h - 28, 6);
    ctx.stroke();

    // Small corner brass rivets / flourish dots
    const corners = [
      [-hw + 20, -hh + 20], [hw - 20, -hh + 20],
      [-hw + 20, hh - 20], [hw - 20, hh - 20]
    ];
    for (const [cx, cy] of corners) {
      ctx.fillStyle = '#a87b32';
      ctx.beginPath();
      ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#3b2615';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Typography inside cartouche
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '700 10px "Cinzel", Georgia, serif';
    ctx.fillStyle = '#8b2f21';
    ctx.fillText('HYDROGRAPHIC SURVEY · FOLIO ' + toRoman(world.editionNum), 0, -hh + 34);

    ctx.font = '700 22px "Cinzel Decorative", "Cinzel", Georgia, serif';
    ctx.fillStyle = '#2d1c10';
    ctx.fillText(world.chartTitle, 0, -14);

    // Ornamental divider flourish
    ctx.strokeStyle = 'rgba(138, 92, 34, 0.65)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-98, 9);
    ctx.lineTo(-14, 9);
    ctx.moveTo(14, 9);
    ctx.lineTo(98, 9);
    ctx.stroke();
    ctx.fillStyle = '#a87b32';
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(6, 9);
    ctx.lineTo(0, 14);
    ctx.lineTo(-6, 9);
    ctx.closePath();
    ctx.fill();

    ctx.font = 'italic 12.5px "IM Fell English", Georgia, serif';
    ctx.fillStyle = '#5c4128';
    ctx.fillText('Soundings in Fathoms · Winds & Shoals Verified', 0, 26);

    // Scale Bar in Nautical Miles (50 NM ≈ 119 px)
    const barW = 200; // 5 segments of 40px
    const barY = hh - 32;
    const bx0 = -barW * 0.5;
    const segW = barW / 5;
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#322014' : '#f1e3c4';
      ctx.fillRect(bx0 + i * segW, barY, segW, 6);
    }
    ctx.strokeStyle = '#322014';
    ctx.lineWidth = 1;
    ctx.strokeRect(bx0, barY, barW, 6);

    ctx.font = '10.5px "IM Fell English", Georgia, serif';
    ctx.fillStyle = '#47311e';
    const labels = [0, 17, 34, 50, 67, 84];
    for (let i = 0; i <= 5; i++) {
      ctx.fillText(String(labels[i]), bx0 + i * segW, barY + 15);
    }
    ctx.font = 'italic 10px "IM Fell English", Georgia, serif';
    ctx.fillText('Nautical Miles', 0, barY - 8);

    ctx.restore();
  }

  function drawBorderFrame(ctx, world) {
    const W = world.width;
    const H = world.height;
    const M = world.margin;
    const bw = 12; // alternating black/cream degree strip width

    ctx.save();

    // Outer parchment framing stroke
    ctx.strokeStyle = '#3a2616';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(M - bw - 6, M - bw - 6, W - (M - bw - 6) * 2, H - (M - bw - 6) * 2);

    ctx.strokeStyle = 'rgba(138, 92, 34, 0.7)';
    ctx.lineWidth = 1.1;
    ctx.strokeRect(M - bw - 2, M - bw - 2, W - (M - bw - 2) * 2, H - (M - bw - 2) * 2);

    // Alternating degree scale blocks along all 4 sides
    const cols = 10;
    const rows = 6;
    const stepX = (W - M * 2) / cols;
    const stepY = (H - M * 2) / rows;

    for (let i = 0; i < cols; i++) {
      const x = M + i * stepX;
      ctx.fillStyle = i % 2 === 0 ? '#2e1e13' : '#f1e2c1';
      ctx.fillRect(x, M - bw, stepX, bw);
      ctx.fillStyle = i % 2 === 1 ? '#2e1e13' : '#f1e2c1';
      ctx.fillRect(x, H - M, stepX, bw);
    }
    for (let j = 0; j < rows; j++) {
      const y = M + j * stepY;
      ctx.fillStyle = j % 2 === 0 ? '#2e1e13' : '#f1e2c1';
      ctx.fillRect(M - bw, y, bw, stepY);
      ctx.fillStyle = j % 2 === 1 ? '#2e1e13' : '#f1e2c1';
      ctx.fillRect(W - M, y, bw, stepY);
    }

    // Inner/outer border box of degree band
    ctx.strokeStyle = '#2c1c11';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(M - bw, M - bw, W - (M - bw) * 2, H - (M - bw) * 2);
    ctx.strokeRect(M, M, W - M * 2, H - M * 2);

    // Solid brass-gold corner squares
    const sqs = [
      [M - bw, M - bw], [W - M, M - bw],
      [M - bw, H - M], [W - M, H - M]
    ];
    for (const [sx, sy] of sqs) {
      ctx.fillStyle = '#9b3022';
      ctx.fillRect(sx, sy, bw, bw);
      ctx.strokeStyle = '#2c1c11';
      ctx.strokeRect(sx, sy, bw, bw);
      ctx.fillStyle = '#e7c97e';
      ctx.beginPath();
      ctx.arc(sx + bw * 0.5, sy + bw * 0.5, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Degree tick labels
    ctx.font = '11px "IM Fell English", Georgia, serif';
    ctx.fillStyle = '#3b2615';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i <= cols; i++) {
      const x = M + i * stepX;
      const lon = Math.round(-24 + (i / cols) * 26);
      const txt = lon < 0 ? `${Math.abs(lon)}°W` : lon > 0 ? `${lon}°E` : '0°';
      ctx.fillText(txt, x, M - bw - 15);
      ctx.fillText(txt, x, H - M + bw + 15);
    }

    for (let j = 0; j <= rows; j++) {
      const y = M + j * stepY;
      const lat = Math.round(49.5 - (j / rows) * 15);
      const txt = `${lat}°N`;
      ctx.save();
      ctx.translate(M - bw - 16, y);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(txt, 0, 0);
      ctx.restore();

      ctx.save();
      ctx.translate(W - M + bw + 16, y);
      ctx.rotate(Math.PI / 2);
      ctx.fillText(txt, 0, 0);
      ctx.restore();
    }

    ctx.restore();
  }

  SC.cartography = {
    renderStaticChart
  };
})(window);
