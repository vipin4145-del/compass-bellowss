(function (global) {
  'use strict';

  const SC = (global.SeaChart = global.SeaChart || {});
  const { mulberry32, fbm, clamp, lerp, dist, smoothstep } = SC.math;

  const WORLD_W = 1680;
  const WORLD_H = 1080;
  const FRAME_MARGIN = 52;
  const GRID_STEP = 7;
  const GRID_W = Math.floor(WORLD_W / GRID_STEP) + 1;
  const GRID_H = Math.floor(WORLD_H / GRID_STEP) + 1;
  const SEA_LEVEL = 0.38;

  const ISLAND_NAMES = [
    'Bellows Isle', 'Insula Solis', 'Caput Ventorum', 'Albatross Key',
    'Corvus Reach', 'Vespera Atoll', 'Aurelia Holm', 'Sable Cay',
    'Halcyon Isle', 'Marengo Rock', 'Bellwether Bank', 'Cinder Isle',
    'Astrolabe Key', 'Tempest Holm', 'Galleon Head', 'Caldera Isle'
  ];

  const SEA_NAMES = [
    'Mare Ventorum', 'Bellows Strait', 'Gulf of Lanterns', 'Meridian Deep',
    'The Roaring Reach', 'Siren Basin', 'Azure Sound', 'Tradesman Passage'
  ];

  const PORT_NAMES = [
    'Portus Corona', 'Old Haver', 'St. Jude Harbor', 'Compass Quay',
    'Brasshaven', 'Saltmere', 'Fort Meridian', 'Bellmouth',
    'Anchorwatch', 'Oakhaven', 'Lantern Port', 'Cape Vane'
  ];

  const REEF_NAMES = [
    'Siren Reefs', 'Widow Shoals', 'Iron Teeth', 'Bellows Bank',
    'Pale Shallows', 'Serpent Spit', 'Needle Rocks', 'Sunken Arch'
  ];

  const LIGHTHOUSE_NAMES = [
    'Pharos Point', 'Vigil Light', 'Bellows Beacon', 'Starward Tower',
    'Sovereign Light', 'Eastwatch Pharos'
  ];

  const CHART_TITLES = [
    'Compass Bellows', 'Mare Ventorum', 'The Amber Isles',
    'Tradesman’s Reach', 'Meridian Shoals', 'The Windward Sea'
  ];

  /**
   * Builds a complete procedurally generated sea-chart world model.
   */
  function generateWorld(seed) {
    const rand = mulberry32(seed);
    const grid = new Float32Array(GRID_W * GRID_H);

    // Choose 1 of 2 balanced compositional archetypes
    const flipX = rand() > 0.5;
    const fx = (x) => (flipX ? WORLD_W - x : x);

    // Primary mainland / large archipelago clusters positioned artfully
    // around an open central sea where the master Wind Rose breathes.
    const blobs = [
      // Main northern-west continent headland
      {
        x: fx(250 + rand() * 140),
        y: 230 + rand() * 130,
        rx: 250 + rand() * 90,
        ry: 175 + rand() * 70,
        amp: 0.72 + rand() * 0.14
      },
      // Secondary extension curving toward central-west
      {
        x: fx(420 + rand() * 120),
        y: 440 + rand() * 120,
        rx: 155 + rand() * 55,
        ry: 130 + rand() * 45,
        amp: 0.54 + rand() * 0.12
      },
      // Southern archipelago cluster
      {
        x: fx(580 + rand() * 220),
        y: 830 + rand() * 70,
        rx: 190 + rand() * 65,
        ry: 105 + rand() * 35,
        amp: 0.62 + rand() * 0.14
      },
      // Eastern highland island
      {
        x: fx(1330 + rand() * 120),
        y: 380 + rand() * 170,
        rx: 190 + rand() * 65,
        ry: 185 + rand() * 70,
        amp: 0.66 + rand() * 0.14
      },
      // Small south-eastern jewel island
      {
        x: fx(1170 + rand() * 140),
        y: 770 + rand() * 90,
        rx: 95 + rand() * 40,
        ry: 82 + rand() * 35,
        amp: 0.58 + rand() * 0.14
      },
      // Northern sentinel island
      {
        x: fx(980 + rand() * 180),
        y: 215 + rand() * 75,
        rx: 110 + rand() * 45,
        ry: 78 + rand() * 32,
        amp: 0.56 + rand() * 0.14
      }
    ];

    // Add 3–4 small satellite islets
    const extraCount = 3 + Math.floor(rand() * 2);
    for (let i = 0; i < extraCount; i++) {
      const parent = blobs[Math.floor(rand() * blobs.length)];
      const ang = rand() * Math.PI * 2;
      const d = 140 + rand() * 120;
      const ex = clamp(parent.x + Math.cos(ang) * d, 160, WORLD_W - 160);
      const ey = clamp(parent.y + Math.sin(ang) * d, 150, WORLD_H - 150);
      blobs.push({
        x: ex,
        y: ey,
        rx: 48 + rand() * 42,
        ry: 42 + rand() * 36,
        amp: 0.52 + rand() * 0.16
      });
    }

    // Reserve open water basin for the master Compass Rose near center
    const roseX = fx(835 + (rand() - 0.5) * 90);
    const roseY = 535 + (rand() - 0.5) * 70;

    // Reserve corner space for Title Cartouche (bottom-left or bottom-right opposite heavy land)
    const cartoucheOnRight = flipX ? false : true;
    const cartouche = {
      x: cartoucheOnRight ? WORLD_W - 275 : 275,
      y: WORLD_H - 165,
      w: 360,
      h: 168
    };

    // Wind Bellows (cloud-blowing cherub/bellows motif) tucked in opposite top corner
    const bellows = {
      x: cartoucheOnRight ? WORLD_W - 175 : 175,
      y: 168,
      dirX: cartoucheOnRight ? -0.9 : 0.9,
      dirY: 0.32
    };

    // Populate elevation grid with domain-warped fBM + radial island envelopes
    for (let gy = 0; gy < GRID_H; gy++) {
      const wy = gy * GRID_STEP;
      for (let gx = 0; gx < GRID_W; gx++) {
        const wx = gx * GRID_STEP;

        // Subtle domain warp for organic bays & headlands
        const warpX = (fbm(wx * 0.0044, wy * 0.0044, seed + 11, 3) - 0.5) * 105;
        const warpY = (fbm(wx * 0.0044 + 41, wy * 0.0044 - 19, seed + 29, 3) - 0.5) * 105;
        const px = wx + warpX;
        const py = wy + warpY;

        let mask = 0;
        for (let i = 0; i < blobs.length; i++) {
          const b = blobs[i];
          const nx = (px - b.x) / b.rx;
          const ny = (py - b.y) / b.ry;
          const dd = Math.sqrt(nx * nx + ny * ny);
          const falloff = dd >= 1 ? 0 : Math.pow(1 - dd * dd, 1.35);
          const contrib = falloff * (b.amp + 0.16);
          mask = 1 - (1 - mask) * (1 - clamp(contrib, 0, 0.96));
        }

        const detail = fbm(wx * 0.0105, wy * 0.0105, seed + 101, 5, 0.54, 2.05);
        const fine = fbm(wx * 0.028, wy * 0.028, seed + 211, 2, 0.5, 2.0);
        let elev = mask * 0.92 + (detail - 0.46) * 0.42 + (fine - 0.5) * 0.07;

        // Carve out central compass rose basin gently so it sits in clear open sea
        const dRose = dist(wx, wy, roseX, roseY);
        const roseClear = smoothstep(115, 210, dRose);
        elev *= 0.25 + 0.75 * roseClear;

        // Carve out cartouche area gently with generous water buffer
        const dCart = Math.hypot((wx - cartouche.x) / (cartouche.w * 0.72), (wy - cartouche.y) / (cartouche.h * 0.96));
        if (dCart < 1.35) {
          elev *= smoothstep(0.75, 1.35, dCart);
        }

        // Taper strictly to open water at frame edges so coasts breathe nicely
        const edgeDist = Math.min(
          wx - FRAME_MARGIN,
          WORLD_W - FRAME_MARGIN - wx,
          wy - FRAME_MARGIN,
          WORLD_H - FRAME_MARGIN - wy
        );
        const edgeFade = smoothstep(-4, 72, edgeDist);
        elev *= edgeFade;

        grid[gy * GRID_W + gx] = clamp(elev, 0, 1);
      }
    }

    function sampleHeight(x, y) {
      const fxG = clamp(x / GRID_STEP, 0, GRID_W - 1.001);
      const fyG = clamp(y / GRID_STEP, 0, GRID_H - 1.001);
      const ix = Math.floor(fxG);
      const iy = Math.floor(fyG);
      const tx = fxG - ix;
      const ty = fyG - iy;

      const i00 = iy * GRID_W + ix;
      const v00 = grid[i00];
      const v10 = grid[i00 + 1];
      const v01 = grid[i00 + GRID_W];
      const v11 = grid[i00 + GRID_W + 1];

      return lerp(lerp(v00, v10, tx), lerp(v01, v11, tx), ty);
    }

    // Marching squares helper for crisp contour segments
    function extractContours(threshold) {
      const segs = [];
      for (let gy = 0; gy < GRID_H - 1; gy++) {
        const y = gy * GRID_STEP;
        for (let gx = 0; gx < GRID_W - 1; gx++) {
          const x = gx * GRID_STEP;
          const idx = gy * GRID_W + gx;
          const v0 = grid[idx];             // TL
          const v1 = grid[idx + 1];         // TR
          const v2 = grid[idx + GRID_W + 1];// BR
          const v3 = grid[idx + GRID_W];    // BL

          let state = 0;
          if (v0 >= threshold) state |= 8;
          if (v1 >= threshold) state |= 4;
          if (v2 >= threshold) state |= 2;
          if (v3 >= threshold) state |= 1;
          if (state === 0 || state === 15) continue;

          const interp = (a, b, va, vb) => {
            const denom = vb - va;
            const t = Math.abs(denom) < 1e-5 ? 0.5 : (threshold - va) / denom;
            return a + clamp(t, 0, 1) * (b - a);
          };

          const top = [interp(x, x + GRID_STEP, v0, v1), y];
          const right = [x + GRID_STEP, interp(y, y + GRID_STEP, v1, v2)];
          const bottom = [interp(x, x + GRID_STEP, v3, v2), y + GRID_STEP];
          const left = [x, interp(y, y + GRID_STEP, v0, v3)];

          switch (state) {
            case 1: segs.push([left, bottom]); break;
            case 2: segs.push([bottom, right]); break;
            case 3: segs.push([left, right]); break;
            case 4: segs.push([top, right]); break;
            case 5: segs.push([left, top], [bottom, right]); break;
            case 6: segs.push([top, bottom]); break;
            case 7: segs.push([left, top]); break;
            case 8: segs.push([left, top]); break;
            case 9: segs.push([top, bottom]); break;
            case 10: segs.push([left, bottom], [top, right]); break;
            case 11: segs.push([top, right]); break;
            case 12: segs.push([left, right]); break;
            case 13: segs.push([bottom, right]); break;
            case 14: segs.push([left, bottom]); break;
          }
        }
      }
      return segs;
    }

    // Extract coastline and 3 coastal bathymetry ripple contours
    const coastSegments = extractContours(SEA_LEVEL);
    const bathyContours = [
      { threshold: SEA_LEVEL - 0.04, segs: extractContours(SEA_LEVEL - 0.04), alpha: 0.42, width: 1.05 },
      { threshold: SEA_LEVEL - 0.09, segs: extractContours(SEA_LEVEL - 0.09), alpha: 0.28, width: 0.85 },
      { threshold: SEA_LEVEL - 0.145, segs: extractContours(SEA_LEVEL - 0.145), alpha: 0.16, width: 0.7 }
    ];

    // Identify distinct named landmasses from our blobs
    const shuffledIslands = [...ISLAND_NAMES].sort(() => rand() - 0.5);
    const usedLabels = [];
    const features = [];

    function labelTooClose(x, y, minDist) {
      return usedLabels.some((l) => dist(x, y, l.x, l.y) < minDist);
    }

    const landLabels = [];
    for (let i = 0; i < blobs.length; i++) {
      const b = blobs[i];
      // Find peak height near blob center
      let bestX = b.x;
      let bestY = b.y;
      let bestH = sampleHeight(b.x, b.y);
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        for (let r = 20; r <= Math.min(b.rx, b.ry) * 0.65; r += 22) {
          const tx = b.x + Math.cos(ang) * r;
          const ty = b.y + Math.sin(ang) * r;
          const h = sampleHeight(tx, ty);
          if (h > bestH) {
            bestH = h;
            bestX = tx;
            bestY = ty;
          }
        }
      }
      if (bestH < SEA_LEVEL + 0.05) continue;
      if (labelTooClose(bestX, bestY, 130)) continue;

      const name = shuffledIslands[landLabels.length % shuffledIslands.length];
      const lbl = {
        name,
        x: bestX,
        y: bestY,
        isMajor: i < 4,
        elevation: bestH
      };
      landLabels.push(lbl);
      usedLabels.push({ x: bestX, y: bestY });
      features.push({
        type: 'island',
        name,
        x: bestX,
        y: bestY,
        r: i < 4 ? 54 : 34,
        detail: i < 4 ? 'Principal Landmass' : 'Charted Isle',
        elevation: Math.round((bestH - SEA_LEVEL) * 2400)
      });
    }

    // Place molehill mountains along higher inland ridges
    const mountains = [];
    for (let gy = 10; gy < GRID_H - 10; gy += 3) {
      for (let gx = 10; gx < GRID_W - 10; gx += 3) {
        const x = gx * GRID_STEP + (rand() - 0.5) * 14;
        const y = gy * GRID_STEP + (rand() - 0.5) * 14;
        const h = sampleHeight(x, y);
        if (h > SEA_LEVEL + 0.25) {
          const tooClose = mountains.some((m) => dist(m.x, m.y, x, y) < 26);
          if (!tooClose && rand() < 0.74) {
            mountains.push({
              x,
              y,
              size: 11 + (h - (SEA_LEVEL + 0.25)) * 46 + rand() * 7,
              shade: rand()
            });
          }
        }
      }
    }
    mountains.sort((a, b) => a.y - b.y);

    // Place delicate ink pine/forest clusters on rolling coastal & mid-elevation plains
    const forests = [];
    for (let i = 0; i < 650 && forests.length < 48; i++) {
      const x = FRAME_MARGIN + 40 + rand() * (WORLD_W - 2 * FRAME_MARGIN - 80);
      const y = FRAME_MARGIN + 40 + rand() * (WORLD_H - 2 * FRAME_MARGIN - 80);
      const h = sampleHeight(x, y);
      if (h > SEA_LEVEL + 0.04 && h < SEA_LEVEL + 0.25) {
        const nearMtn = mountains.some((m) => dist(m.x, m.y, x, y) < 19);
        const nearTree = forests.some((f) => dist(f.x, f.y, x, y) < 18);
        if (!nearMtn && !nearTree && rand() < 0.65) {
          forests.push({
            x,
            y,
            scale: 0.78 + rand() * 0.45,
            tufts: 2 + Math.floor(rand() * 3)
          });
        }
      }
    }

    // Place coastal Ports / Towns directly along shorelines
    const ports = [];
    const shuffledPorts = [...PORT_NAMES].sort(() => rand() - 0.5);
    let attempts = 0;
    while (ports.length < 6 && attempts < 1400) {
      attempts++;
      const x = FRAME_MARGIN + 95 + rand() * (WORLD_W - 2 * FRAME_MARGIN - 190);
      const y = FRAME_MARGIN + 95 + rand() * (WORLD_H - 2 * FRAME_MARGIN - 190);
      const h = sampleHeight(x, y);
      if (h < SEA_LEVEL + 0.015 || h > SEA_LEVEL + 0.075) continue;
      if (ports.some((p) => dist(p.x, p.y, x, y) < 210)) continue;
      if (dist(x, y, cartouche.x, cartouche.y) < 210) continue;

      // Verify adjacent open water direction for harbor pier
      let seaAngle = -1;
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2;
        if (sampleHeight(x + Math.cos(ang) * 28, y + Math.sin(ang) * 28) < SEA_LEVEL - 0.03) {
          seaAngle = ang;
          break;
        }
      }
      if (seaAngle < 0) continue;

      const name = shuffledPorts[ports.length % shuffledPorts.length];
      const port = {
        name,
        x,
        y,
        seaX: x + Math.cos(seaAngle) * 32,
        seaY: y + Math.sin(seaAngle) * 32,
        seaAngle,
        isCapital: ports.length < 2
      };
      ports.push(port);
      features.push({
        type: 'port',
        name,
        x,
        y,
        r: 24,
        detail: port.isCapital ? 'Royal Haven & Anchorage' : 'Coastal Trading Port'
      });
    }

    // Place 2–3 dramatic Lighthouses on outer headlands
    const lighthouses = [];
    const shuffledLights = [...LIGHTHOUSE_NAMES].sort(() => rand() - 0.5);
    attempts = 0;
    while (lighthouses.length < 3 && attempts < 1200) {
      attempts++;
      const x = FRAME_MARGIN + 90 + rand() * (WORLD_W - 2 * FRAME_MARGIN - 180);
      const y = FRAME_MARGIN + 90 + rand() * (WORLD_H - 2 * FRAME_MARGIN - 180);
      const h = sampleHeight(x, y);
      if (h < SEA_LEVEL + 0.012 || h > SEA_LEVEL + 0.065) continue;
      if (ports.some((p) => dist(p.x, p.y, x, y) < 120)) continue;
      if (lighthouses.some((l) => dist(l.x, l.y, x, y) < 280)) continue;

      // Must face wide sea
      let openCount = 0;
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        if (sampleHeight(x + Math.cos(ang) * 44, y + Math.sin(ang) * 44) < SEA_LEVEL - 0.04) openCount++;
      }
      if (openCount < 4) continue;

      const name = shuffledLights[lighthouses.length % shuffledLights.length];
      lighthouses.push({
        name,
        x,
        y,
        phase: rand() * Math.PI * 2,
        speed: 0.55 + rand() * 0.28
      });
      features.push({
        type: 'lighthouse',
        name,
        x,
        y,
        r: 22,
        detail: 'Beacon Tower · Sweep 14 NM'
      });
    }

    // Place Reefs & Shoals (stippled sandbanks / rocky `+` marks)
    const reefs = [];
    const shuffledReefs = [...REEF_NAMES].sort(() => rand() - 0.5);
    for (let i = 0; i < 160 && reefs.length < 18; i++) {
      const x = FRAME_MARGIN + 85 + rand() * (WORLD_W - 2 * FRAME_MARGIN - 170);
      const y = FRAME_MARGIN + 85 + rand() * (WORLD_H - 2 * FRAME_MARGIN - 170);
      const h = sampleHeight(x, y);
      if (h < SEA_LEVEL - 0.13 || h > SEA_LEVEL - 0.025) continue;
      if (dist(x, y, roseX, roseY) < 130) continue;
      if (dist(x, y, cartouche.x, cartouche.y) < 190) continue;
      if (reefs.some((r) => dist(r.x, r.y, x, y) < 62)) continue;

      const named = reefs.length < 3;
      const reef = {
        x,
        y,
        rx: 14 + rand() * 18,
        ry: 9 + rand() * 12,
        angle: rand() * Math.PI,
        rocks: 2 + Math.floor(rand() * 4),
        name: named ? shuffledReefs[reefs.length] : null
      };
      reefs.push(reef);
      if (named) {
        features.push({
          type: 'reef',
          name: reef.name,
          x,
          y,
          r: 24,
          detail: 'Treacherous Shallows · 3–6 fms'
        });
      }
    }

    // Place Soundings (integer fathom depths in clear water)
    const soundings = [];
    for (let gy = 14; gy < GRID_H - 14; gy += 11) {
      for (let gx = 14; gx < GRID_W - 14; gx += 12) {
        const x = gx * GRID_STEP + (rand() - 0.5) * 44;
        const y = gy * GRID_STEP + (rand() - 0.5) * 44;
        if (x < FRAME_MARGIN + 42 || x > WORLD_W - FRAME_MARGIN - 42) continue;
        if (y < FRAME_MARGIN + 42 || y > WORLD_H - FRAME_MARGIN - 42) continue;
        const h = sampleHeight(x, y);
        if (h > SEA_LEVEL - 0.03) continue;
        if (dist(x, y, roseX, roseY) < 120) continue;
        if (dist(x, y, cartouche.x, cartouche.y) < 195) continue;
        if (rand() > 0.72) continue;

        const depthFms = Math.round(clamp((SEA_LEVEL - h) * 145 + 4 + (rand() - 0.5) * 4, 4, 78));
        soundings.push({ x, y, depth: depthFms });
      }
    }

    // Sea labels in wide open-water areas
    const seaLabels = [];
    const shuffledSeas = [...SEA_NAMES].sort(() => rand() - 0.5);
    const seaCandidates = [
      { x: roseX, y: roseY - 195 },
      { x: fx(1050), y: 560 },
      { x: fx(340), y: 740 },
      { x: fx(1260), y: 195 },
      { x: fx(620), y: 205 }
    ];
    for (const c of seaCandidates) {
      if (seaLabels.length >= 3) break;
      if (sampleHeight(c.x, c.y) > SEA_LEVEL - 0.07) continue;
      if (dist(c.x, c.y, cartouche.x, cartouche.y) < 200) continue;
      if (dist(c.x, c.y, bellows.x, bellows.y) < 130) continue;
      if (seaLabels.some((s) => dist(s.x, s.y, c.x, c.y) < 240)) continue;
      seaLabels.push({
        name: shuffledSeas[seaLabels.length],
        x: c.x,
        y: c.y,
        rot: (rand() - 0.5) * 0.14
      });
    }

    // Secondary mini compass roses tucked in opposite quadrants
    const miniRoses = [];
    const miniCandidates = [
      { x: fx(255), y: 895 },
      { x: fx(1445), y: 190 },
      { x: fx(1450), y: 870 },
      { x: fx(260), y: 195 }
    ];
    for (const mc of miniCandidates) {
      if (miniRoses.length >= 2) break;
      if (dist(mc.x, mc.y, cartouche.x, cartouche.y) < 240) continue;
      if (dist(mc.x, mc.y, bellows.x, bellows.y) < 140) continue;
      if (sampleHeight(mc.x, mc.y) < SEA_LEVEL - 0.05) {
        miniRoses.push({ x: mc.x, y: mc.y, radius: 42 });
      }
    }

    // Pick a dramatic open-water spot for the engraved Sea Serpent
    let serpent = { x: fx(460), y: 690, scale: 1.0, phase: rand() * Math.PI * 2 };
    for (let i = 0; i < 120; i++) {
      const tx = FRAME_MARGIN + 150 + rand() * (WORLD_W - 2 * FRAME_MARGIN - 300);
      const ty = FRAME_MARGIN + 150 + rand() * (WORLD_H - 2 * FRAME_MARGIN - 300);
      if (sampleHeight(tx, ty) > SEA_LEVEL - 0.11) continue;
      if (dist(tx, ty, roseX, roseY) < 185) continue;
      if (dist(tx, ty, cartouche.x, cartouche.y) < 220) continue;
      if (dist(tx, ty, bellows.x, bellows.y) < 160) continue;
      if (miniRoses.some((m) => dist(tx, ty, m.x, m.y) < 120)) continue;
      serpent = { x: tx, y: ty, scale: 0.92 + rand() * 0.25, phase: rand() * Math.PI * 2 };
      features.push({
        type: 'serpent',
        name: 'Leviathan of the Deep',
        x: tx,
        y: ty,
        r: 40,
        detail: 'Uncharted Sighting · Proceed w/ Care'
      });
      break;
    }

    // Build smooth water-avoiding curved Trade Routes between ports
    function buildWaterRoute(pA, pB) {
      const x1 = pA.seaX;
      const y1 = pA.seaY;
      const x2 = pB.seaX;
      const y2 = pB.seaY;
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;

      // Try several perpendicular bow offsets and choose one with deepest average water
      let bestOffset = 0;
      let bestScore = -Infinity;
      const offsets = [0, 75, -75, 145, -145, 220, -220];
      for (const off of offsets) {
        const cx = clamp(mx + nx * off, FRAME_MARGIN + 40, WORLD_W - FRAME_MARGIN - 40);
        const cy = clamp(my + ny * off, FRAME_MARGIN + 40, WORLD_H - FRAME_MARGIN - 40);
        let score = -Math.abs(off) * 0.00018;
        let dryHits = 0;
        for (let s = 1; s < 14; s++) {
          const t = s / 14;
          const omt = 1 - t;
          const px = omt * omt * x1 + 2 * omt * t * cx + t * t * x2;
          const py = omt * omt * y1 + 2 * omt * t * cy + t * t * y2;
          const h = sampleHeight(px, py);
          if (h > SEA_LEVEL - 0.015) {
            dryHits++;
            score -= (h - (SEA_LEVEL - 0.015)) * 8 + 1.5;
          } else {
            score += (SEA_LEVEL - h) * 0.4;
          }
        }
        if (dryHits === 0) score += 2.0;
        if (score > bestScore) {
          bestScore = score;
          bestOffset = off;
        }
      }

      return {
        from: pA.name,
        to: pB.name,
        x1, y1,
        cx: clamp(mx + nx * bestOffset, FRAME_MARGIN + 40, WORLD_W - FRAME_MARGIN - 40),
        cy: clamp(my + ny * bestOffset, FRAME_MARGIN + 40, WORLD_H - FRAME_MARGIN - 40),
        x2, y2
      };
    }

    const routes = [];
    if (ports.length >= 2) {
      const sorted = [...ports].sort((a, b) => a.x - b.x);
      for (let i = 0; i < sorted.length - 1; i++) {
        routes.push(buildWaterRoute(sorted[i], sorted[i + 1]));
      }
      if (sorted.length >= 4) {
        routes.push(buildWaterRoute(sorted[0], sorted[sorted.length - 2]));
      }
    }

    // Generate animated sailing vessels cruising along routes
    const shipNames = ['HMS Albatross', 'La Bellona', 'Golden Astrolabe', 'Siren’s Vow', 'Kestrel'];
    const shipTypes = ['galleon', 'caravel', 'sloop'];
    const ships = [];
    for (let i = 0; i < Math.min(3, routes.length); i++) {
      const rIdx = i % routes.length;
      const ship = {
        name: shipNames[i % shipNames.length],
        type: shipTypes[i % shipTypes.length],
        routeIndex: rIdx,
        t: 0.15 + i * 0.28,
        dir: i % 2 === 0 ? 1 : -1,
        speed: 0.022 + rand() * 0.011,
        x: routes[rIdx].x1,
        y: routes[rIdx].y1,
        angle: 0,
        bobPhase: rand() * Math.PI * 2,
        scale: i === 0 ? 1.05 : i === 1 ? 0.88 : 0.78
      };
      ships.push(ship);
    }

    // Chart title & Roman numeral edition
    const chartTitle = CHART_TITLES[Math.abs(seed) % CHART_TITLES.length];
    const editionNum = (Math.abs(seed) % 12) + 1;

    // Geographic mapping: logical coords <-> fictional nautical Lat/Lon
    function worldToLatLon(wx, wy) {
      const nx = (wx - FRAME_MARGIN) / (WORLD_W - FRAME_MARGIN * 2);
      const ny = (wy - FRAME_MARGIN) / (WORLD_H - FRAME_MARGIN * 2);
      const lat = lerp(49.5, 34.5, ny);
      const lon = lerp(-24.0, 2.0, nx);
      return { lat, lon };
    }

    // Scale: 100 logical px = 42 nautical miles (approx. 14 marine leagues)
    const NM_PER_PX = 0.42;

    return {
      seed,
      width: WORLD_W,
      height: WORLD_H,
      margin: FRAME_MARGIN,
      gridStep: GRID_STEP,
      gridW: GRID_W,
      gridH: GRID_H,
      grid,
      seaLevel: SEA_LEVEL,
      sampleHeight,
      coastSegments,
      bathyContours,
      landLabels,
      seaLabels,
      mountains,
      forests,
      ports,
      lighthouses,
      reefs,
      soundings,
      routes,
      ships,
      rose: { x: roseX, y: roseY, radius: 92 },
      miniRoses,
      cartouche,
      bellows,
      serpent,
      features,
      chartTitle,
      editionNum,
      worldToLatLon,
      nmPerPx: NM_PER_PX
    };
  }

  SC.geography = {
    WORLD_W,
    WORLD_H,
    FRAME_MARGIN,
    SEA_LEVEL,
    generateWorld
  };
})(window);
