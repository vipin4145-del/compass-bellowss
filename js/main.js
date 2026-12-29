(function (global) {
  'use strict';

  const SC = (global.SeaChart = global.SeaChart || {});
  const { clamp, formatDMS, toRoman } = SC.math;

  const canvas = document.getElementById('chartCanvas');
  const ctx = canvas.getContext('2d');

  // UI elements
  const chartSubtitle = document.getElementById('chartSubtitle');
  const toolbar = document.getElementById('toolbar');
  const toggleToolbar = document.getElementById('toggleToolbar');
  const btnMeasure = document.getElementById('btnMeasure');
  const btnLantern = document.getElementById('btnLantern');
  const lanternLabel = document.getElementById('lanternLabel');
  const chkRhumb = document.getElementById('chkRhumb');
  const chkSoundings = document.getElementById('chkSoundings');
  const chkWinds = document.getElementById('chkWinds');
  const chkShips = document.getElementById('chkShips');
  const btnZoomIn = document.getElementById('btnZoomIn');
  const btnZoomOut = document.getElementById('btnZoomOut');
  const btnReset = document.getElementById('btnReset');
  const btnNewChart = document.getElementById('btnNewChart');
  const btnExport = document.getElementById('btnExport');
  const zoomReadout = document.getElementById('zoomReadout');
  const coordReadout = document.getElementById('coordReadout');
  const depthReadout = document.getElementById('depthReadout');
  const modeHint = document.getElementById('modeHint');
  const tooltip = document.getElementById('featureTooltip');
  const tooltipTitle = document.getElementById('tooltipTitle');
  const tooltipMeta = document.getElementById('tooltipMeta');
  const toastEl = document.getElementById('toast');

  // Application state
  const state = {
    seed: 1747,
    world: null,
    parchmentCanvas: null,
    staticChartCanvas: null,
    deskPattern: null,
    ambience: null,
    viewW: window.innerWidth,
    viewH: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    // Camera transforms world coords -> screen coords
    fitScale: 1,
    zoom: 1,
    camX: 0, // world center X
    camY: 0, // world center Y
    minZoom: 0.85,
    maxZoom: 3.4,
    // Layer options
    showRhumb: true,
    showSoundings: true,
    showWinds: true,
    showShips: true,
    lanternMode: false,
    measureMode: false,
    // Pointer / Interaction state
    pointerScreen: null,
    pointerWorld: null,
    isPanning: false,
    isMeasuringDrag: false,
    lastPointer: null,
    measure: null, // { x1, y1, x2, y2 }
    // Game loop state
    hoveredFeature: null,
    elapsed: 0,
    toastTimer: null,
    activePointers: new Map(),
    lastPinchDist: null
  };

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('is-visible');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 2000);
  }

  function buildChart(newSeed) {
    state.seed = newSeed;
    state.world = SC.geography.generateWorld(state.seed);
    state.parchmentCanvas = SC.textures.createParchmentCanvas(
      state.world.width,
      state.world.height,
      state.seed
    );
    const deskTile = SC.textures.createDeskCanvas(256, state.seed);
    state.deskPattern = ctx.createPattern(deskTile, 'repeat');
    state.ambience = SC.elements.createAmbience(state.world);
    state.measure = null;
    state.hoveredFeature = null;

    rebakeStaticChart();
    resetView(true);

    const year = 1720 + (Math.abs(state.seed) % 75);
    chartSubtitle.textContent = `Chart No. ${toRoman(state.world.editionNum)} · Anno ${toRoman(year)}`;
  }

  function rebakeStaticChart() {
    state.staticChartCanvas = SC.cartography.renderStaticChart(
      state.world,
      state.parchmentCanvas,
      {
        showRhumb: state.showRhumb,
        showSoundings: state.showSoundings
      }
    );
  }

  function computeFitScale() {
    const padX = state.viewW < 640 ? 12 : 42;
    const padY = state.viewH < 640 ? 58 : 44;
    const availW = Math.max(240, state.viewW - padX * 2);
    const availH = Math.max(180, state.viewH - padY * 2);
    return Math.min(availW / state.world.width, availH / state.world.height);
  }

  function resetView(silent) {
    state.fitScale = computeFitScale();
    state.zoom = 1;
    state.camX = state.world.width * 0.5;
    state.camY = state.world.height * 0.5;
    updateZoomReadout();
    if (!silent) showToast('View centered on chart');
  }

  function clampCamera() {
    const marginX = state.world.width * 0.48;
    const marginY = state.world.height * 0.48;
    state.camX = clamp(state.camX, state.world.width * 0.5 - marginX, state.world.width * 0.5 + marginX);
    state.camY = clamp(state.camY, state.world.height * 0.5 - marginY, state.world.height * 0.5 + marginY);
  }

  function getScale() {
    return state.fitScale * state.zoom;
  }

  function screenToWorld(sx, sy) {
    const s = getScale();
    return {
      x: state.camX + (sx - state.viewW * 0.5) / s,
      y: state.camY + (sy - state.viewH * 0.5) / s
    };
  }

  function worldToScreen(wx, wy) {
    const s = getScale();
    return {
      x: state.viewW * 0.5 + (wx - state.camX) * s,
      y: state.viewH * 0.5 + (wy - state.camY) * s
    };
  }

  function updateZoomReadout() {
    zoomReadout.textContent = `${Math.round(state.zoom * 100)}%`;
  }

  function zoomAt(factor, pivotScreenX, pivotScreenY) {
    const px = pivotScreenX !== undefined ? pivotScreenX : state.viewW * 0.5;
    const py = pivotScreenY !== undefined ? pivotScreenY : state.viewH * 0.5;
    const before = screenToWorld(px, py);
    state.zoom = clamp(state.zoom * factor, state.minZoom, state.maxZoom);
    const s = getScale();
    state.camX = before.x - (px - state.viewW * 0.5) / s;
    state.camY = before.y - (py - state.viewH * 0.5) / s;
    clampCamera();
    updateZoomReadout();
  }

  function resize() {
    const rect = canvas.parentElement.getBoundingClientRect();
    state.viewW = Math.max(1, Math.floor(rect.width));
    state.viewH = Math.max(1, Math.floor(rect.height));
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(state.viewW * state.dpr);
    canvas.height = Math.floor(state.viewH * state.dpr);
    ctx.setTransform(state.dpr, 0, 0, state.dpr, 0, 0);

    if (state.world) {
      state.fitScale = computeFitScale();
      clampCamera();
    }
  }

  function updateCursorReadout(wx, wy) {
    const w = state.world;
    if (!w) return;
    if (wx < 0 || wx > w.width || wy < 0 || wy > w.height) {
      coordReadout.textContent = 'Chart Margin';
      depthReadout.textContent = 'Drafting Desk';
      return;
    }

    const ll = w.worldToLatLon(wx, wy);
    coordReadout.textContent = `${formatDMS(ll.lat, 'N', 'S')} · ${formatDMS(ll.lon, 'E', 'W')}`;

    const h = w.sampleHeight(wx, wy);
    if (h >= w.seaLevel) {
      const ft = Math.round((h - w.seaLevel) * 2400);
      depthReadout.textContent = ft > 480 ? `Highland (${ft} ft)` : `Land (${ft} ft)`;
    } else {
      const fms = Math.max(2, Math.round((w.seaLevel - h) * 145 + 4));
      depthReadout.textContent = `${fms} fathoms`;
    }
  }

  function hitTestFeature(wx, wy) {
    const w = state.world;
    if (!w) return null;

    // Ships first (dynamic moving targets!)
    if (state.showShips) {
      for (const s of w.ships) {
        if (Math.hypot(wx - s.x, wy - s.y) < 24) {
          return {
            type: 'ship',
            name: s.name,
            detail: `Under Sail · ${s.type.charAt(0).toUpperCase() + s.type.slice(1)}`,
            x: s.x,
            y: s.y,
            r: 26
          };
        }
      }
    }

    // Static charted landmarks
    let best = null;
    let bestDist = Infinity;
    for (const f of w.features) {
      const d = Math.hypot(wx - f.x, wy - f.y);
      if (d <= f.r && d < bestDist) {
        best = f;
        bestDist = d;
      }
    }
    return best;
  }

  function updateTooltip(feat, sx, sy) {
    if (!feat || state.isPanning || state.isMeasuringDrag) {
      tooltip.hidden = true;
      return;
    }
    tooltip.hidden = false;
    tooltipTitle.textContent = feat.name;
    tooltipMeta.textContent = feat.detail || '';

    const pad = 16;
    const tx = clamp(sx, pad, state.viewW - 235);
    const ty = clamp(sy, 54, state.viewH - 72);
    tooltip.style.left = `${tx}px`;
    tooltip.style.top = `${ty}px`;
  }

  function updateCanvasCursor() {
    canvas.classList.toggle('is-panning', state.isPanning);
    canvas.classList.toggle('is-measuring', state.measureMode || state.isMeasuringDrag);
    canvas.classList.toggle(
      'is-hovering',
      !state.isPanning && !state.measureMode && Boolean(state.hoveredFeature)
    );
  }

  function setMeasureMode(active) {
    state.measureMode = active;
    btnMeasure.classList.toggle('is-active', active);
    modeHint.textContent = active
      ? 'Drag across the sea to plot bearing & distance · Press M to exit'
      : 'Drag to pan · Scroll to zoom · Shift-drag to measure';
    if (!active) {
      state.measure = null;
      state.isMeasuringDrag = false;
    }
    updateCanvasCursor();
  }

  function setLanternMode(active) {
    state.lanternMode = active;
    document.body.classList.toggle('is-lantern', active);
    btnLantern.classList.toggle('is-active', active);
    lanternLabel.textContent = active ? 'Daylight' : 'Lantern';
    showToast(active ? 'Oil lantern lit' : 'Daylight restored');
  }

  /**
   * Advances simulation state using clamped delta-time (in seconds).
   */
  function update(dt, elapsed) {
    state.elapsed = elapsed;
    if (!state.world) return;

    if (state.showShips) {
      SC.elements.updateShips(state.world, dt);
    }

    // Keep hovered ship tooltip locked to the moving vessel
    if (state.hoveredFeature && state.hoveredFeature.type === 'ship' && state.pointerWorld) {
      const updated = hitTestFeature(state.pointerWorld.x, state.pointerWorld.y);
      state.hoveredFeature = updated;
      if (state.pointerScreen) {
        updateTooltip(updated, state.pointerScreen.x, state.pointerScreen.y);
      }
    }
  }

  /**
   * Renders the current sea-chart frame cleanly with no simulation mutations.
   */
  function render(_dt, elapsed) {
    const time = elapsed;

    const W = state.viewW;
    const H = state.viewH;
    const world = state.world;

    // 1. Mahogany drafting desk backdrop
    if (state.deskPattern) {
      ctx.fillStyle = state.deskPattern;
      ctx.fillRect(0, 0, W, H);
    } else {
      ctx.fillStyle = '#241810';
      ctx.fillRect(0, 0, W, H);
    }

    // Subtle radial spotlight on desk center
    const deskVignette = ctx.createRadialGradient(
      W * 0.5, H * 0.48, Math.min(W, H) * 0.25,
      W * 0.5, H * 0.5, Math.max(W, H) * 0.78
    );
    deskVignette.addColorStop(0, 'rgba(255, 224, 175, 0.08)');
    deskVignette.addColorStop(1, 'rgba(6, 3, 1, 0.55)');
    ctx.fillStyle = deskVignette;
    ctx.fillRect(0, 0, W, H);

    // 2. Transform into camera space for the sea-chart sheet
    const s = getScale();
    ctx.save();
    ctx.translate(W * 0.5, H * 0.5);
    ctx.scale(s, s);
    ctx.translate(-state.camX, -state.camY);

    // Drop shadow beneath the heavy parchment sheet
    ctx.save();
    ctx.fillStyle = 'rgba(8, 4, 2, 0.58)';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = 32;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 14;
    ctx.fillRect(0, 0, world.width, world.height);
    ctx.restore();

    // Subtle deckled outer sheet bevel
    ctx.strokeStyle = 'rgba(220, 198, 152, 0.42)';
    ctx.lineWidth = 2;
    ctx.strokeRect(-1, -1, world.width + 2, world.height + 2);

    // Blit cached high-detail static cartography layer
    ctx.drawImage(state.staticChartCanvas, 0, 0);

    // Clip animated interior layers inside the map border frame
    ctx.save();
    ctx.beginPath();
    ctx.rect(
      world.margin,
      world.margin,
      world.width - world.margin * 2,
      world.height - world.margin * 2
    );
    ctx.clip();

    // Open-water animated wave chevrons
    SC.elements.drawWaveChevrons(ctx, state.ambience, time);

    // Drifting trade-wind ribbons
    if (state.showWinds) {
      SC.elements.drawTradeWinds(ctx, world, state.ambience, time);
    }

    // Wind Bellows engraved motif blowing puffs into the chart
    SC.elements.drawWindBellows(ctx, world.bellows, time, state.showWinds);

    // Cresting Sea Serpent
    SC.elements.drawSeaSerpent(ctx, world.serpent, time);

    // Rotating Lighthouse Beams
    SC.elements.drawLighthouseBeams(ctx, world, time, state.lanternMode);

    // Sailing vessels & wakes
    if (state.showShips) {
      SC.elements.drawShips(ctx, world, time);
    }

    // Secondary Mini Compass Roses
    for (const mr of world.miniRoses) {
      SC.elements.drawCompassRose(ctx, mr.x, mr.y, mr.radius, time, null, false);
    }

    // Master Compass Rose (subtly reacts to cursor direction)
    let pointerAngle = null;
    if (state.pointerWorld) {
      pointerAngle = Math.atan2(
        state.pointerWorld.y - world.rose.y,
        state.pointerWorld.x - world.rose.x
      );
    }
    SC.elements.drawCompassRose(
      ctx,
      world.rose.x,
      world.rose.y,
      world.rose.radius,
      time,
      pointerAngle,
      true
    );

    // Hovered feature brass highlight ring
    SC.elements.drawHoverRing(ctx, state.hoveredFeature, time);

    // Interactive Brass Dividers measurement overlay
    SC.elements.drawMeasureOverlay(ctx, state.measure, world);

    ctx.restore(); // end interior map clip

    // Crimson Wax Seal stamp near chart corner margin
    SC.elements.drawWaxSeal(ctx, world);

    ctx.restore(); // end camera transform

    // 3. Screen-space atmosphere (dust motes, sunbeam or oil-lantern pool)
    SC.elements.drawAtmosphere(
      ctx,
      W,
      H,
      state.ambience,
      state.pointerScreen,
      time,
      state.lanternMode
    );
  }

  // ---------- Pointer & Touch Events ----------
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    state.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (state.activePointers.size === 2) {
      // Pinch zoom start
      const pts = Array.from(state.activePointers.values());
      state.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      state.isPanning = false;
      state.isMeasuringDrag = false;
      return;
    }

    const wPt = screenToWorld(e.clientX, e.clientY);
    state.pointerScreen = { x: e.clientX, y: e.clientY };
    state.pointerWorld = wPt;

    if (state.measureMode || e.shiftKey) {
      state.isMeasuringDrag = true;
      state.measure = { x1: wPt.x, y1: wPt.y, x2: wPt.x, y2: wPt.y };
      tooltip.hidden = true;
    } else {
      state.isPanning = true;
      state.lastPointer = { x: e.clientX, y: e.clientY };
      tooltip.hidden = true;
    }
    updateCanvasCursor();
  });

  canvas.addEventListener('pointermove', (e) => {
    if (state.activePointers.has(e.pointerId)) {
      state.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    // Pinch zoom move
    if (state.activePointers.size === 2) {
      const pts = Array.from(state.activePointers.values());
      const distNow = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (state.lastPinchDist && distNow > 0) {
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;
        zoomAt(distNow / state.lastPinchDist, midX, midY);
      }
      state.lastPinchDist = distNow;
      return;
    }

    const wPt = screenToWorld(e.clientX, e.clientY);
    state.pointerScreen = { x: e.clientX, y: e.clientY };
    state.pointerWorld = wPt;
    updateCursorReadout(wPt.x, wPt.y);

    if (state.isMeasuringDrag && state.measure) {
      state.measure.x2 = wPt.x;
      state.measure.y2 = wPt.y;
      return;
    }

    if (state.isPanning && state.lastPointer) {
      const dx = e.clientX - state.lastPointer.x;
      const dy = e.clientY - state.lastPointer.y;
      const s = getScale();
      state.camX -= dx / s;
      state.camY -= dy / s;
      clampCamera();
      state.lastPointer = { x: e.clientX, y: e.clientY };
      return;
    }

    state.hoveredFeature = hitTestFeature(wPt.x, wPt.y);
    updateTooltip(state.hoveredFeature, e.clientX, e.clientY);
    updateCanvasCursor();
  });

  function endPointer(e) {
    state.activePointers.delete(e.pointerId);
    if (state.activePointers.size < 2) {
      state.lastPinchDist = null;
    }
    if (state.isMeasuringDrag) {
      state.isMeasuringDrag = false;
      if (state.measure) {
        const len = Math.hypot(state.measure.x2 - state.measure.x1, state.measure.y2 - state.measure.y1);
        if (len < 10) state.measure = null;
      }
    }
    state.isPanning = false;
    state.lastPointer = null;
    updateCanvasCursor();
  }

  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', () => {
    if (!state.isPanning && !state.isMeasuringDrag) {
      state.hoveredFeature = null;
      tooltip.hidden = true;
    }
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      zoomAt(factor, e.clientX, e.clientY);
    },
    { passive: false }
  );

  canvas.addEventListener('dblclick', (e) => {
    if (state.zoom < 1.6) {
      zoomAt(1.65 / state.zoom, e.clientX, e.clientY);
    } else {
      resetView(true);
    }
  });

  // ---------- HUD Controls ----------
  toggleToolbar.addEventListener('click', () => {
    const collapsed = toolbar.classList.toggle('is-collapsed');
    toggleToolbar.setAttribute('aria-expanded', String(!collapsed));
  });

  btnMeasure.addEventListener('click', () => setMeasureMode(!state.measureMode));
  btnLantern.addEventListener('click', () => setLanternMode(!state.lanternMode));

  chkRhumb.addEventListener('change', () => {
    state.showRhumb = chkRhumb.checked;
    rebakeStaticChart();
  });
  chkSoundings.addEventListener('change', () => {
    state.showSoundings = chkSoundings.checked;
    rebakeStaticChart();
  });
  chkWinds.addEventListener('change', () => {
    state.showWinds = chkWinds.checked;
  });
  chkShips.addEventListener('change', () => {
    state.showShips = chkShips.checked;
  });

  btnZoomIn.addEventListener('click', () => zoomAt(1.22));
  btnZoomOut.addEventListener('click', () => zoomAt(1 / 1.22));
  btnReset.addEventListener('click', () => resetView(false));

  btnNewChart.addEventListener('click', () => {
    const nextSeed = Math.floor(Math.random() * 900000) + 100;
    buildChart(nextSeed);
    showToast(`Charted "${state.world.chartTitle}"`);
  });

  btnExport.addEventListener('click', () => {
    try {
      const link = document.createElement('a');
      const slug = state.world.chartTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      link.download = `sea-chart-${slug}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      showToast('Sea-chart saved as PNG');
    } catch (err) {
      showToast('Unable to export chart');
    }
  });

  // Keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const key = e.key.toLowerCase();
    if (key === 'r') resetView(false);
    else if (key === 'm') setMeasureMode(!state.measureMode);
    else if (key === 'l') setLanternMode(!state.lanternMode);
    else if (key === 'n') {
      const nextSeed = Math.floor(Math.random() * 900000) + 100;
      buildChart(nextSeed);
      showToast(`Charted "${state.world.chartTitle}"`);
    } else if (key === '+' || key === '=') zoomAt(1.22);
    else if (key === '-' || key === '_') zoomAt(1 / 1.22);
    else if (key === 'escape') {
      setMeasureMode(false);
      state.measure = null;
    } else if (e.code === 'Space') {
      e.preventDefault();
      const paused = gameLoop.togglePause();
      showToast(paused ? 'Chart animation paused' : 'Chart animation resumed');
    }
  });

  // Responsive resize
  let resizeRaf = 0;
  window.addEventListener('resize', () => {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(resize);
  });

  // Boot!
  resize();
  buildChart(1747);
  const gameLoop = SC.createGameLoop({
    update,
    render,
    maxDelta: 0.05
  });
  gameLoop.start();
})(window);
