(function (global) {
  'use strict';

  const SC = (global.SeaChart = global.SeaChart || {});
  const { mulberry32, clamp, bearingToCardinal } = SC.math;

  /**
   * Pre-generates decorative wind ribbons, open-water wave chevrons, and
   * ambient dust motes tied to the current chart seed.
   */
  function createAmbience(world) {
    const rand = mulberry32(world.seed ^ 0x77b12c);

    // Subtle ink wave chevrons in open sea
    const waves = [];
    for (let i = 0; i < 480 && waves.length < 75; i++) {
      const x = world.margin + 40 + rand() * (world.width - world.margin * 2 - 80);
      const y = world.margin + 40 + rand() * (world.height - world.margin * 2 - 80);
      if (world.sampleHeight(x, y) > world.seaLevel - 0.06) continue;
      if (Math.hypot(x - world.cartouche.x, y - world.cartouche.y) < 185) continue;
      waves.push({
        x,
        y,
        w: 14 + rand() * 14,
        phase: rand() * Math.PI * 2,
        speed: 0.7 + rand() * 0.65
      });
    }

    // Trade-wind streams flowing generally outward from the bellows corner
    const winds = [];
    for (let i = 0; i < 16; i++) {
      winds.push({
        x: world.margin + 60 + rand() * (world.width - world.margin * 2 - 120),
        y: world.margin + 60 + rand() * (world.height - world.margin * 2 - 120),
        len: 75 + rand() * 90,
        amp: 6 + rand() * 10,
        speed: 22 + rand() * 20,
        phase: rand() * Math.PI * 2,
        offset: rand() * 1000
      });
    }

    // Floating dust motes in screen-normalized coordinates (0..1)
    const motes = [];
    for (let i = 0; i < 42; i++) {
      motes.push({
        x: rand(),
        y: rand(),
        r: 0.9 + rand() * 2.1,
        vx: 0.004 + rand() * 0.009,
        vy: -0.003 + rand() * 0.007,
        alpha: 0.14 + rand() * 0.34,
        phase: rand() * Math.PI * 2
      });
    }

    return { waves, winds, motes };
  }

  /**
   * Draws an intricately faceted 16-point portolan compass rose.
   */
  function drawCompassRose(ctx, x, y, radius, time, pointerAngle, isMaster) {
    ctx.save();
    ctx.translate(x, y);

    // Subtle soft ambient backing ring
    const backing = ctx.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius * 1.18);
    backing.addColorStop(0, 'rgba(244, 232, 202, 0.56)');
    backing.addColorStop(0.75, 'rgba(244, 232, 202, 0.22)');
    backing.addColorStop(1, 'rgba(244, 232, 202, 0)');
    ctx.fillStyle = backing;
    ctx.beginPath();
    ctx.arc(0, 0, radius * 1.18, 0, Math.PI * 2);
    ctx.fill();

    // Outer engraved degree ring (master rose only)
    if (isMaster) {
      ctx.strokeStyle = 'rgba(46, 30, 18, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.94, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(155, 48, 34, 0.55)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.88, 0, Math.PI * 2);
      ctx.stroke();

      // Fine degree tick marks
      for (let d = 0; d < 72; d++) {
        const a = (d / 72) * Math.PI * 2;
        const major = d % 9 === 0;
        const mid = d % 3 === 0;
        const rIn = radius * (major ? 0.82 : mid ? 0.85 : 0.88);
        const rOut = radius * 0.94;
        ctx.strokeStyle = major ? '#2e1e12' : 'rgba(60, 40, 24, 0.62)';
        ctx.lineWidth = major ? 1.3 : 0.75;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
        ctx.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
        ctx.stroke();
      }
    }

    // Helper for a faceted needle point
    function drawStar(count, len, halfWidth, rotOffset, darkFill, lightFill) {
      for (let i = 0; i < count; i++) {
        const a = rotOffset + (i / count) * Math.PI * 2;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        const px = -sin * halfWidth;
        const py = cos * halfWidth;
        const tipX = cos * len;
        const tipY = sin * len;

        // Shaded half
        ctx.fillStyle = darkFill;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(px, py);
        ctx.closePath();
        ctx.fill();

        // Lit half
        ctx.fillStyle = lightFill;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(-px, -py);
        ctx.closePath();
        ctx.fill();

        // Fine ink edge
        ctx.strokeStyle = '#2d1c10';
        ctx.lineWidth = isMaster ? 0.8 : 0.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(px, py);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(-px, -py);
        ctx.closePath();
        ctx.stroke();
      }
    }

    // 16-point tertiary ring (verdigris / cream)
    drawStar(8, radius * 0.62, radius * 0.085, Math.PI / 8, '#466a67', '#e9d8b3');
    // 4-point intercardinal (vermilion / parchment)
    drawStar(4, radius * 0.72, radius * 0.125, Math.PI / 4, '#8f2e20', '#f1e1bf');
    // 4-point cardinal (sepia-ink / antique gold)
    drawStar(4, radius * 0.92, radius * 0.15, 0, '#2e1e12', '#d7b269');

    // North Fleur-de-lis crest on master rose
    if (isMaster) {
      ctx.save();
      ctx.translate(0, -radius * 1.06);
      ctx.fillStyle = '#9b3022';
      ctx.strokeStyle = '#2d1c10';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.quadraticCurveTo(6, -4, 3.5, 4);
      ctx.quadraticCurveTo(10, -2, 12, 3);
      ctx.quadraticCurveTo(7, 8, 2.5, 7);
      ctx.lineTo(4, 12);
      ctx.lineTo(-4, 12);
      ctx.lineTo(-2.5, 7);
      ctx.quadraticCurveTo(-7, 8, -12, 3);
      ctx.quadraticCurveTo(-10, -2, -3.5, 4);
      ctx.quadraticCurveTo(-6, -4, 0, -14);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Subtle cardinal letters
      ctx.font = '700 13px "Cinzel", Georgia, serif';
      ctx.fillStyle = '#2e1e12';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('E', radius * 1.07, 1);
      ctx.fillText('S', 0, radius * 1.09);
      ctx.fillText('W', -radius * 1.07, 1);
    }

    // Subtle live quivering magnetic brass pointer needle
    const drift = Math.sin(time * 1.4) * 0.028 + Math.sin(time * 0.63) * 0.016;
    const needleTarget = isMaster && pointerAngle !== null
      ? -Math.PI / 2 + Math.sin(pointerAngle + Math.PI / 2) * 0.14 + drift
      : -Math.PI / 2 + drift;

    ctx.save();
    ctx.rotate(needleTarget);
    ctx.fillStyle = '#b43e2d';
    ctx.strokeStyle = '#24150c';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(radius * (isMaster ? 0.54 : 0.48), 0);
    ctx.lineTo(0, -radius * 0.055);
    ctx.lineTo(-radius * 0.24, 0);
    ctx.lineTo(0, radius * 0.055);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Central brass pivot boss
    const bossGrad = ctx.createRadialGradient(-2, -2, 1, 0, 0, isMaster ? 10 : 6);
    bossGrad.addColorStop(0, '#f8e3a3');
    bossGrad.addColorStop(0.65, '#a87b32');
    bossGrad.addColorStop(1, '#4d3213');
    ctx.fillStyle = bossGrad;
    ctx.beginPath();
    ctx.arc(0, 0, isMaster ? 9 : 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2a1a0e';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draws an engraved wooden-and-leather Wind Bellows blowing gentle wind curls
   * in the upper corner (a loving nod to "Compass Bellows").
   */
  function drawWindBellows(ctx, bellows, time, showWinds) {
    const dirAngle = Math.atan2(bellows.dirY, bellows.dirX);
    const puff = 0.5 + 0.5 * Math.sin(time * 1.15);

    ctx.save();
    ctx.translate(bellows.x, bellows.y);

    // Engraved puffing cloud halo
    ctx.fillStyle = 'rgba(241, 229, 200, 0.55)';
    ctx.strokeStyle = 'rgba(72, 50, 32, 0.42)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.arc(-18, 12, 18, 0, Math.PI * 2);
    ctx.arc(16, -10, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Rotate bellows body toward prevailing trade wind
    ctx.save();
    ctx.rotate(dirAngle);

    const squeeze = 1 - puff * 0.14;
    // Lower board
    ctx.fillStyle = '#5e3c20';
    ctx.strokeStyle = '#28170b';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-24, 4);
    ctx.quadraticCurveTo(-8, 19 * squeeze, 14, 4);
    ctx.lineTo(14, 0);
    ctx.lineTo(-24, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Leather pleated bellows ribs
    ctx.fillStyle = '#a07246';
    ctx.beginPath();
    ctx.moveTo(-21, -2);
    ctx.quadraticCurveTo(-6, -15 * squeeze, 12, -2);
    ctx.lineTo(12, 3);
    ctx.quadraticCurveTo(-6, 15 * squeeze, -21, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brass nozzle tip
    ctx.fillStyle = '#d3ac60';
    ctx.beginPath();
    ctx.moveTo(12, -4);
    ctx.lineTo(27, -2);
    ctx.lineTo(27, 2);
    ctx.lineTo(12, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Upper handle board
    ctx.fillStyle = '#734a27';
    ctx.beginPath();
    ctx.moveTo(-28, -5 * squeeze);
    ctx.quadraticCurveTo(-8, -19 * squeeze, 13, -4);
    ctx.lineTo(13, 0);
    ctx.lineTo(-28, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Animated swirling puff gusts emitting from the brass nozzle
    if (showWinds) {
      for (let i = 0; i < 3; i++) {
        const cycle = (time * 0.55 + i * 0.33) % 1;
        const gx = 32 + cycle * 95;
        const gy = (i - 1) * (10 + cycle * 16) + Math.sin(cycle * Math.PI * 2 + i) * 6;
        const alpha = Math.sin(cycle * Math.PI) * 0.45;
        ctx.strokeStyle = `rgba(64, 92, 90, ${alpha.toFixed(3)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(gx - 18, gy);
        ctx.bezierCurveTo(gx - 6, gy - 5, gx + 8, gy + 5, gx + 18, gy);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Small engraved caption matching prevailing wind direction
    const windLabel = bellows.dirX < 0 ? 'Eurus · East Bellows' : 'Zephyrus · West Bellows';
    ctx.font = 'italic 11.5px "IM Fell English", Georgia, serif';
    ctx.fillStyle = 'rgba(62, 42, 24, 0.78)';
    ctx.textAlign = 'center';
    ctx.fillText(windLabel, 0, 44);

    ctx.restore();
  }

  /**
   * Draws drifting trade-wind ink ribbons across open sea.
   */
  function drawTradeWinds(ctx, world, ambience, time) {
    const dirX = world.bellows.dirX;
    const dirY = world.bellows.dirY;
    const lenNorm = Math.hypot(dirX, dirY) || 1;
    const ux = dirX / lenNorm;
    const uy = dirY / lenNorm;
    const nx = -uy;
    const ny = ux;

    ctx.save();
    ctx.lineCap = 'round';
    for (const w of ambience.winds) {
      const spanX = world.width - world.margin * 2;
      const spanY = world.height - world.margin * 2;
      const drift = time * w.speed + w.offset;
      const px = world.margin + (((w.x - world.margin + ux * drift) % spanX) + spanX) % spanX;
      const py = world.margin + (((w.y - world.margin + uy * drift) % spanY) + spanY) % spanY;

      if (world.sampleHeight(px, py) > world.seaLevel - 0.04) continue;
      if (Math.hypot(px - world.cartouche.x, py - world.cartouche.y) < 190) continue;

      const fade = 0.5 + 0.5 * Math.sin(time * 0.9 + w.phase);
      const alpha = 0.1 + fade * 0.16;
      ctx.strokeStyle = `rgba(60, 96, 94, ${alpha.toFixed(3)})`;
      ctx.lineWidth = 1.1;

      ctx.beginPath();
      const segs = 10;
      for (let s = 0; s <= segs; s++) {
        const f = s / segs - 0.5;
        const wave = Math.sin(f * Math.PI * 2.5 + time * 1.6 + w.phase) * w.amp;
        const sx = px + ux * f * w.len + nx * wave;
        const sy = py + uy * f * w.len + ny * wave;
        if (s === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.stroke();

      // Tiny arrow chevron at tip
      const tx = px + ux * w.len * 0.5;
      const ty = py + uy * w.len * 0.5;
      ctx.beginPath();
      ctx.moveTo(tx - ux * 6 + nx * 3.5, ty - uy * 6 + ny * 3.5);
      ctx.lineTo(tx, ty);
      ctx.lineTo(tx - ux * 6 - nx * 3.5, ty - uy * 6 - ny * 3.5);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Draws gentle animated ink wave chevrons in open water.
   */
  function drawWaveChevrons(ctx, ambience, time) {
    ctx.save();
    ctx.lineWidth = 0.95;
    ctx.lineCap = 'round';
    for (const w of ambience.waves) {
      const bob = Math.sin(time * w.speed + w.phase) * 2.4;
      const alpha = 0.15 + (0.5 + 0.5 * Math.sin(time * w.speed + w.phase + 1)) * 0.18;
      ctx.strokeStyle = `rgba(52, 82, 80, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(w.x - w.w * 0.5, w.y + bob);
      ctx.quadraticCurveTo(w.x - w.w * 0.25, w.y + bob - 3.6, w.x, w.y + bob);
      ctx.quadraticCurveTo(w.x + w.w * 0.25, w.y + bob - 3.6, w.x + w.w * 0.5, w.y + bob);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Draws an engraved cresting Sea Serpent in the outer charted sea.
   */
  function drawSeaSerpent(ctx, serpent, time) {
    ctx.save();
    ctx.translate(serpent.x, serpent.y);
    ctx.scale(serpent.scale, serpent.scale);

    const wave = Math.sin(time * 1.45 + serpent.phase);

    // Subtle concentric water ripples around coils
    ctx.strokeStyle = 'rgba(54, 86, 84, 0.28)';
    ctx.lineWidth = 0.9;
    const ripple = (time * 0.5) % 1;
    ctx.beginPath();
    ctx.ellipse(-28, 7, 12 + ripple * 10, 4 + ripple * 3, 0, 0, Math.PI * 2);
    ctx.ellipse(2, 7, 15 + ((ripple + 0.35) % 1) * 11, 4.5 + ((ripple + 0.35) % 1) * 3, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Two undulating dorsal coils
    const coils = [
      { cx: -32, cy: 5, rx: 14, h: 12 + wave * 2.5 },
      { cx: -2, cy: 5, rx: 16, h: 15 - wave * 2.2 }
    ];
    for (const c of coils) {
      ctx.fillStyle = '#4c6d68';
      ctx.strokeStyle = '#251910';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(c.cx - c.rx, c.cy);
      ctx.quadraticCurveTo(c.cx, c.cy - c.h * 1.45, c.cx + c.rx, c.cy);
      ctx.quadraticCurveTo(c.cx, c.cy - c.h * 0.45, c.cx - c.rx, c.cy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Tiny dorsal fin spines
      ctx.fillStyle = '#9b3022';
      ctx.beginPath();
      ctx.moveTo(c.cx - 4, c.cy - c.h * 0.72);
      ctx.lineTo(c.cx, c.cy - c.h * 1.05);
      ctx.lineTo(c.cx + 4, c.cy - c.h * 0.72);
      ctx.closePath();
      ctx.fill();
    }

    // Elevated serpent neck & horned head
    const headY = -12 + wave * 2.6;
    ctx.fillStyle = '#537772';
    ctx.strokeStyle = '#251910';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(18, 6);
    ctx.bezierCurveTo(18, -8, 28, headY - 2, 34, headY);
    ctx.lineTo(44, headY + 3);
    ctx.lineTo(35, headY + 7);
    ctx.bezierCurveTo(30, headY + 12, 27, 0, 27, 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Eye glint
    ctx.fillStyle = '#f2cc6c';
    ctx.beginPath();
    ctx.arc(34, headY + 2, 1.3, 0, Math.PI * 2);
    ctx.fill();

    // Water foam baseline
    ctx.strokeStyle = 'rgba(244, 234, 206, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-48, 6);
    ctx.lineTo(31, 6);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Draws rotating warm amber beams sweeping from each lighthouse.
   */
  function drawLighthouseBeams(ctx, world, time, isLantern) {
    ctx.save();
    for (const lh of world.lighthouses) {
      const ang = time * lh.speed + lh.phase;
      const beamLen = isLantern ? 145 : 88;
      const spread = 0.28;

      ctx.save();
      ctx.translate(lh.x, lh.y - 13.5);
      ctx.rotate(ang);

      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, beamLen);
      if (isLantern) {
        g.addColorStop(0, 'rgba(255, 220, 118, 0.72)');
        g.addColorStop(0.38, 'rgba(246, 188, 72, 0.28)');
        g.addColorStop(1, 'rgba(246, 188, 72, 0)');
      } else {
        g.addColorStop(0, 'rgba(246, 198, 78, 0.44)');
        g.addColorStop(0.45, 'rgba(246, 198, 78, 0.14)');
        g.addColorStop(1, 'rgba(246, 198, 78, 0)');
      }

      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, beamLen, -spread, spread);
      ctx.closePath();
      ctx.fill();

      // Tiny bright flame spark
      ctx.fillStyle = '#fff0b2';
      ctx.beginPath();
      ctx.arc(0, 0, isLantern ? 3.2 : 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Advances sailing vessels along their trade routes using delta-time (dt).
   */
  function updateShips(world, dt) {
    if (!world || !world.ships) return;
    for (const s of world.ships) {
      const r = world.routes[s.routeIndex];
      if (!r) continue;

      s.t += s.dir * s.speed * dt;
      if (s.t >= 0.96) {
        s.t = 0.96;
        s.dir = -1;
      } else if (s.t <= 0.04) {
        s.t = 0.04;
        s.dir = 1;
      }

      const t = s.t;
      const omt = 1 - t;
      s.x = omt * omt * r.x1 + 2 * omt * t * r.cx + t * t * r.x2;
      s.y = omt * omt * r.y1 + 2 * omt * t * r.cy + t * t * r.y2;

      const dx = 2 * omt * (r.cx - r.x1) + 2 * t * (r.x2 - r.cx);
      const dy = 2 * omt * (r.cy - r.y1) + 2 * t * (r.y2 - r.cy);
      s.movingRight = dx * s.dir >= 0;
      s.angle = Math.atan2(dy * s.dir, dx * s.dir);
    }
  }

  /**
   * Renders sailing vessels at their current simulated positions.
   */
  function drawShips(ctx, world, time) {
    ctx.save();
    for (const s of world.ships) {
      const r = world.routes[s.routeIndex];
      if (!r) continue;

      const movingRight = s.movingRight !== undefined ? s.movingRight : true;
      const heading = s.angle || 0;

      const bob = Math.sin(time * 2.2 + s.bobPhase) * 2.1;
      const tilt = Math.sin(time * 1.6 + s.bobPhase) * 0.06;
      const billow = 0.92 + 0.14 * Math.sin(time * 1.8 + s.bobPhase);

      ctx.save();
      ctx.translate(s.x, s.y + bob);
      ctx.scale(s.scale, s.scale);

      // Wake ripples trailing behind hull
      const wx = -Math.cos(heading);
      const wy = -Math.sin(heading);
      const wnx = -wy;
      const wny = wx;
      ctx.strokeStyle = 'rgba(244, 232, 204, 0.65)';
      ctx.lineWidth = 1.25;
      for (let k = 1; k <= 3; k++) {
        const distK = 10 + k * 8;
        const spread = 4 + k * 3.8;
        const alpha = 0.52 - k * 0.13;
        ctx.strokeStyle = `rgba(248, 238, 214, ${alpha.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(wx * distK + wnx * spread, wy * distK + wny * spread);
        ctx.lineTo(wx * (distK - 5), wy * (distK - 5));
        ctx.lineTo(wx * distK - wnx * spread, wy * distK - wny * spread);
        ctx.stroke();
      }

      // Flip miniature ship silhouette horizontally to face sailing direction
      ctx.rotate(tilt);
      if (!movingRight) ctx.scale(-1, 1);

      // Subtle hull shadow on water
      ctx.fillStyle = 'rgba(34, 22, 12, 0.25)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 15, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();

      // Timber hull
      ctx.fillStyle = '#5c381c';
      ctx.strokeStyle = '#24140a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-10, 6);
      ctx.lineTo(10, 6);
      ctx.lineTo(16, -2);
      ctx.lineTo(12, -2);
      ctx.lineTo(9, 1);
      ctx.lineTo(-11, 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Masts
      ctx.strokeStyle = '#2e1b0e';
      ctx.lineWidth = 1.3;
      const masts = s.type === 'galleon' ? [-6, 2, 8] : s.type === 'caravel' ? [-3, 6] : [1];
      const mastH = s.type === 'galleon' ? [18, 24, 15] : s.type === 'caravel' ? [20, 14] : [22];

      for (let i = 0; i < masts.length; i++) {
        const mx = masts[i];
        const mh = mastH[i];
        ctx.beginPath();
        ctx.moveTo(mx, 0);
        ctx.lineTo(mx, -mh);
        ctx.stroke();

        // Billowing canvas sail
        ctx.fillStyle = '#f6ebd0';
        ctx.strokeStyle = '#3b2615';
        ctx.lineWidth = 0.9;
        const sailW = mh * 0.42;
        ctx.beginPath();
        ctx.moveTo(mx - sailW * 0.5, -mh + 3);
        ctx.quadraticCurveTo(mx + sailW * 0.78 * billow, -mh * 0.55, mx - sailW * 0.4, -3.5);
        ctx.quadraticCurveTo(mx + sailW * 0.12, -mh * 0.55, mx - sailW * 0.5, -mh + 3);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Fluttering vermilion pennant at masthead
        if (i === (s.type === 'galleon' ? 1 : 0)) {
          const flutter = Math.sin(time * 6 + s.bobPhase) * 2.2;
          ctx.fillStyle = '#a43022';
          ctx.beginPath();
          ctx.moveTo(mx, -mh);
          ctx.lineTo(mx - 10, -mh + 2 + flutter);
          ctx.lineTo(mx, -mh + 4.5);
          ctx.closePath();
          ctx.fill();
        }
      }

      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * Draws an authentic red-wax cartographer's seal near the bottom-left border.
   */
  function drawWaxSeal(ctx, world) {
    const sx = world.cartouche.x < world.width / 2 ? world.width - 118 : 118;
    const sy = world.height - 96;

    ctx.save();
    ctx.translate(sx, sy);

    // Shadow
    ctx.fillStyle = 'rgba(32, 18, 8, 0.28)';
    ctx.beginPath();
    ctx.arc(3, 4, 24, 0, Math.PI * 2);
    ctx.fill();

    // Irregular melted crimson wax rim
    ctx.fillStyle = '#8b2419';
    ctx.strokeStyle = '#53120b';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = 22 + Math.sin(i * 3.1) * 2.4 + Math.cos(i * 5.2) * 1.4;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inner stamped ring
    ctx.strokeStyle = 'rgba(230, 165, 130, 0.42)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.stroke();

    // Embossed anchor/compass monogram
    ctx.strokeStyle = '#d98f76';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(0, 8);
    ctx.moveTo(-6, -3);
    ctx.lineTo(6, -3);
    ctx.arc(0, 3, 6.5, 0.25, Math.PI - 0.25);
    ctx.stroke();

    ctx.restore();
  }

  /**
   * Subtle rotating brass ring highlighting the hovered feature or vessel.
   */
  function drawHoverRing(ctx, feature, time) {
    if (!feature) return;
    ctx.save();
    ctx.translate(feature.x, feature.y);
    ctx.rotate(time * 0.65);
    ctx.strokeStyle = 'rgba(155, 48, 34, 0.8)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, (feature.r || 24) * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Draws the interactive Brass Dividers / Bearing Plotter measurement overlay.
   */
  function drawMeasureOverlay(ctx, measure, world) {
    if (!measure) return;
    const { x1, y1, x2, y2 } = measure;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const pxDist = Math.hypot(dx, dy);
    if (pxDist < 4) return;

    const nm = pxDist * world.nmPerPx;
    const leagues = nm / 3;
    const rawDeg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    const bearing = ((rawDeg % 360) + 360) % 360;
    const cardinal = bearingToCardinal(bearing);

    ctx.save();

    // Faint reference north meridian from start point
    ctx.strokeStyle = 'rgba(54, 86, 84, 0.55)';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1, y1 - Math.min(72, Math.max(36, pxDist * 0.45)));
    ctx.stroke();

    // Bearing arc sector
    const arcR = Math.min(34, pxDist * 0.35);
    const startA = -Math.PI / 2;
    const endA = Math.atan2(dy, dx);
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(155, 48, 34, 0.14)';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.arc(x1, y1, arcR, startA, endA, false);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = 'rgba(155, 48, 34, 0.65)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(x1, y1, arcR, startA, endA, false);
    ctx.stroke();

    // Master crimson course rhumb line
    ctx.strokeStyle = '#9b3022';
    ctx.lineWidth = 2.1;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Stylized brass divider endpoints
    for (const [px, py] of [[x1, y1], [x2, y2]]) {
      ctx.fillStyle = '#e6c373';
      ctx.strokeStyle = '#332011';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#9b3022';
      ctx.beginPath();
      ctx.arc(px, py, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Readout parchment badge at midpoint
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5 - 18;
    const line1 = `${Math.round(bearing).toString().padStart(3, '0')}° ${cardinal}`;
    const line2 = `${nm.toFixed(1)} NM · ${leagues.toFixed(1)} lgs`;

    ctx.font = '700 12px "Cinzel", Georgia, serif';
    const w1 = ctx.measureText(line1).width;
    ctx.font = 'italic 11.5px "IM Fell English", Georgia, serif';
    const w2 = ctx.measureText(line2).width;
    const bw = Math.max(w1, w2) + 20;
    const bh = 36;

    ctx.fillStyle = 'rgba(247, 237, 212, 0.95)';
    ctx.strokeStyle = '#5c3d19';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.roundRect(mx - bw * 0.5, my - bh * 0.5, bw, bh, 4);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 12px "Cinzel", Georgia, serif';
    ctx.fillStyle = '#8b2419';
    ctx.fillText(line1, mx, my - 7);
    ctx.font = 'italic 11.5px "IM Fell English", Georgia, serif';
    ctx.fillStyle = '#332011';
    ctx.fillText(line2, mx, my + 8);

    ctx.restore();
  }

  /**
   * Renders atmospheric afternoon sunbeam + floating golden dust motes
   * (or warm flickering oil-lantern light pool in Lantern Night mode).
   */
  function drawAtmosphere(ctx, viewW, viewH, ambience, pointerScreen, time, isLantern) {
    // Update drifting dust motes
    ctx.save();
    for (const m of ambience.motes) {
      const mx = ((m.x + time * m.vx) % 1 + 1) % 1;
      const my = ((m.y + time * m.vy + Math.sin(time * 0.7 + m.phase) * 0.008) % 1 + 1) % 1;
      const twinkle = 0.55 + 0.45 * Math.sin(time * 1.9 + m.phase);
      const px = mx * viewW;
      const py = my * viewH;

      let alpha = m.alpha * twinkle * (isLantern ? 0.95 : 0.48);
      if (isLantern && pointerScreen) {
        const d = Math.hypot(px - pointerScreen.x, py - pointerScreen.y);
        alpha *= clamp(1 - d / (Math.max(viewW, viewH) * 0.42), 0.08, 1);
      }

      ctx.fillStyle = isLantern
        ? `rgba(255, 214, 128, ${alpha.toFixed(3)})`
        : `rgba(255, 244, 210, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    if (isLantern) {
      // Flickering brass oil-lantern pool following cursor (or gently resting at center)
      const lx = pointerScreen ? pointerScreen.x : viewW * 0.5;
      const ly = pointerScreen ? pointerScreen.y : viewH * 0.48;
      const flicker = 1 + Math.sin(time * 6.5) * 0.025 + Math.sin(time * 11.3) * 0.015;
      const outerR = Math.max(viewW, viewH) * 0.48 * flicker;

      ctx.save();
      const dark = ctx.createRadialGradient(lx, ly, outerR * 0.06, lx, ly, outerR);
      dark.addColorStop(0, 'rgba(255, 198, 102, 0.10)');
      dark.addColorStop(0.28, 'rgba(24, 16, 8, 0.18)');
      dark.addColorStop(0.68, 'rgba(14, 9, 5, 0.68)');
      dark.addColorStop(1, 'rgba(8, 5, 3, 0.88)');
      ctx.fillStyle = dark;
      ctx.fillRect(0, 0, viewW, viewH);

      // Warm golden additive glow inside the pool
      ctx.globalCompositeOperation = 'screen';
      const glow = ctx.createRadialGradient(lx, ly, 4, lx, ly, outerR * 0.46);
      glow.addColorStop(0, 'rgba(255, 192, 92, 0.24)');
      glow.addColorStop(0.55, 'rgba(214, 134, 48, 0.08)');
      glow.addColorStop(1, 'rgba(214, 134, 48, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    } else {
      // Gentle warm afternoon window sunbeam sweeping diagonally across the chart
      ctx.save();
      const sun = ctx.createLinearGradient(0, 0, viewW * 0.72, viewH * 0.72);
      sun.addColorStop(0, 'rgba(255, 240, 196, 0.13)');
      sun.addColorStop(0.45, 'rgba(255, 232, 180, 0.04)');
      sun.addColorStop(1, 'rgba(42, 24, 10, 0.12)');
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, viewW, viewH);
      ctx.restore();
    }
  }

  SC.elements = {
    createAmbience,
    drawCompassRose,
    drawWindBellows,
    drawTradeWinds,
    drawWaveChevrons,
    drawSeaSerpent,
    drawLighthouseBeams,
    updateShips,
    drawShips,
    drawWaxSeal,
    drawHoverRing,
    drawMeasureOverlay,
    drawAtmosphere
  };
})(window);
