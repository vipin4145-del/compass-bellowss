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

  // Game state overlays & HUD
  const gameHud = document.getElementById('gameHud');
  const hudPorts = document.getElementById('hudPorts');
  const hudHull = document.getElementById('hudHull');
  const hudTime = document.getElementById('hudTime');
  const btnHudPause = document.getElementById('btnHudPause');
  const overlayMenu = document.getElementById('overlayMenu');
  const overlayInstructions = document.getElementById('overlayInstructions');
  const overlayPause = document.getElementById('overlayPause');
  const overlayWin = document.getElementById('overlayWin');
  const overlayLose = document.getElementById('overlayLose');
  const winSummary = document.getElementById('winSummary');
  const loseSummary = document.getElementById('loseSummary');
  const winKicker = document.getElementById('winKicker');
  const winResults = document.getElementById('winResults');
  const loseResults = document.getElementById('loseResults');
  const btnPlayLevel2 = document.getElementById('btnPlayLevel2');
  const btnPlay = document.getElementById('btnPlay');
  const btnMenuLevel2 = document.getElementById('btnMenuLevel2');
  const btnInstructions = document.getElementById('btnInstructions');
  const btnSettings = document.getElementById('btnSettings');
  const overlaySettings = document.getElementById('overlaySettings');
  const btnSettingsBack = document.getElementById('btnSettingsBack');
  const setLantern = document.getElementById('setLantern');
  const setRhumb = document.getElementById('setRhumb');
  const setSoundings = document.getElementById('setSoundings');
  const setWinds = document.getElementById('setWinds');
  const btnInstPlay = document.getElementById('btnInstPlay');
  const btnInstBack = document.getElementById('btnInstBack');
  const btnResume = document.getElementById('btnResume');
  const btnPauseRestart = document.getElementById('btnPauseRestart');
  const btnPauseMenu = document.getElementById('btnPauseMenu');
  const btnWinReplay = document.getElementById('btnWinReplay');
  const btnWinNewChart = document.getElementById('btnWinNewChart');
  const btnWinMenu = document.getElementById('btnWinMenu');
  const btnLoseRetry = document.getElementById('btnLoseRetry');
  const btnLoseMenu = document.getElementById('btnLoseMenu');

  // Azimuth-needle bellows control elements
  const bellowsPanel = document.getElementById('bellowsPanel');
  const azimuthDial = document.getElementById('azimuthDial');
  const azimuthNeedle = document.getElementById('azimuthNeedle');
  const azimuthReadout = document.getElementById('azimuthReadout');
  const btnBellowsPump = document.getElementById('btnBellowsPump');
  const bellowsVisual = document.getElementById('bellowsVisual');
  const compressionFill = document.getElementById('compressionFill');
  const compressionReadout = document.getElementById('compressionReadout');
  const forgeMeter = document.getElementById('forgeMeter');
  const forgeTempReadout = document.getElementById('forgeTempReadout');
  const hearthEls = [0, 1, 2].map((i) => ({
    card: document.querySelector(`.hearth-card[data-hearth="${i}"]`),
    temp: document.getElementById(`hearthTemp${i}`),
    bar: document.getElementById(`hearthBar${i}`)
  }));
  const airflowStrengthEl = document.getElementById('airflowStrength');
  const cyclePhaseEl = document.getElementById('cyclePhase');
  const liveStatusEl = document.getElementById('liveStatus');
  const thermalAlertEl = document.getElementById('thermalAlert');
  const tutorialCard = document.getElementById('tutorialCard');
  const tutStepEl = document.getElementById('tutStep');
  const tutDots = Array.from(document.querySelectorAll('.tut-dot'));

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
    // Game loop & voyage state
    phase: 'menu', // 'menu' | 'instructions' | 'playing' | 'paused' | 'win' | 'lose'
    level: 1,
    level2Unlocked: (function () {
      try { return localStorage.getItem('cb_level2_unlocked') === '1'; } catch (_e) { return false; }
    })(),
    bestScore: (function () {
      try { return Number(localStorage.getItem('cb_best_score')) || 0; } catch (_e) { return 0; }
    })(),
    keys: new Set(),
    voyage: {
      x: 0,
      y: 0,
      angle: 0,
      speed: 0,
      hull: 5,
      maxHull: 5,
      invuln: 0,
      timeLeft: 150,
      portsVisited: 0,
      portsTarget: 2,
      score: 0,
      visitedIndices: new Set(),
      targetPortIndex: -1,
      dualTargetIndex: -1, // secondary simultaneous beaconed port in Level 2
      compression: 0,      // 0..1 stored bellows compression while pressed
      airflow: 0,          // 0..1 smoothed continuous airflow output on release
      isPumping: false,    // pointer hold on pump button
      wasCompressing: false,
      gustFlash: 0,        // brief visual puff burst on release
      unsafeTimer: 0,      // seconds spent continuously in unsafe hearth zone
      survivalTime: 0,     // total elapsed seconds in current voyage
      stableTime: 0,       // seconds with all hearths in safe sweet spot
      adjustments: 0,      // successful bellows/needle adjustments
      forgeTemp: 22,       // °C forge brazier temperature
      ambientTemp: 22,     // °C ambient sea/room temperature
      thermalPhase: 0,     // ambient expansion/contraction cycle phase
      expansion: 1,        // current thermal scale factor
      hearths: [
        { name: 'Helm', temp: 22, min: 280, max: 680, bearingDeg: 0, airflowFactor: 0.95 },
        { name: 'Sail', temp: 22, min: 360, max: 820, bearingDeg: 120, airflowFactor: 0.85 },
        { name: 'Keel', temp: 22, min: 480, max: 980, bearingDeg: 240, airflowFactor: 0.78 }
      ]
    },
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

  function formatClock(sec) {
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, '0')}`;
  }

  function updateBellowsHud() {
    const v = state.voyage;
    // Convert ship heading (-PI/2 = North 0°) to compass azimuth degrees
    const deg = ((v.angle * 180) / Math.PI + 90 + 360) % 360;
    const cardinal = SC.math.bearingToCardinal(deg);
    azimuthNeedle.setAttribute('transform', `rotate(${deg.toFixed(1)} 50 50)`);
    azimuthReadout.textContent = `${String(Math.round(deg)).padStart(3, '0')}° ${cardinal}`;

    const pct = Math.round(clamp(v.compression, 0, 1) * 100);
    const outPct = Math.round(clamp(Math.max(v.compression, v.airflow), 0, 1) * 100);
    bellowsVisual.style.setProperty('--squeeze', clamp(v.compression, 0, 1).toFixed(3));
    compressionFill.style.width = `${outPct}%`;
    compressionReadout.textContent = v.airflow > v.compression + 0.05 ? `${outPct}%~` : `${pct}%`;

    const heatNorm = clamp((v.forgeTemp - v.ambientTemp) / 1180, 0, 1);
    forgeMeter.style.setProperty('--heat', heatNorm.toFixed(3));
    forgeMeter.style.setProperty('--expansion', v.expansion.toFixed(3));
    forgeTempReadout.textContent = `${Math.round(v.forgeTemp)}°C`;

    // Update linked hearths readings, needle aim highlight & operating status
    const needleDeg = ((v.angle * 180) / Math.PI + 90 + 360) % 360;
    let readyCount = 0;
    let hotCount = 0;
    let aimedIdx = 0;
    let bestAlign = -1;
    for (let i = 0; i < v.hearths.length; i++) {
      const h = v.hearths[i];
      const radDiff = ((needleDeg - h.bearingDeg) * Math.PI) / 180;
      const align = (Math.cos(radDiff) + 1) * 0.5;
      if (align > bestAlign) {
        bestAlign = align;
        aimedIdx = i;
      }
    }
    for (let i = 0; i < v.hearths.length; i++) {
      const h = v.hearths[i];
      const el = hearthEls[i];
      const isReady = h.temp >= h.min && h.temp <= h.max;
      const isHot = h.temp > h.max;
      if (isReady) readyCount++;
      if (isHot) hotCount++;
      if (!el || !el.card || !el.temp) continue;
      el.temp.textContent = `${Math.round(h.temp)}°C`;
      if (el.bar) {
        const pct = Math.round(clamp((h.temp - h.min) / (h.max - h.min), 0, 1) * 100);
        el.bar.style.width = `${pct}%`;
      }
      el.card.classList.toggle('is-ready', isReady);
      el.card.classList.toggle('is-hot', isHot);
      el.card.classList.toggle('is-aimed', i === aimedIdx);
    }

    // Live telemetry: airflow strength, cycle phase, and overall status
    const flowPct = Math.round(clamp(v.airflow, 0, 1) * 100);
    const flowLabel = flowPct >= 70 ? 'Gale' : flowPct >= 30 ? 'Breeze' : flowPct >= 8 ? 'Draft' : 'Calm';
    airflowStrengthEl.textContent = `${flowLabel} · ${flowPct}%`;

    const dBreath = Math.cos(v.thermalPhase);
    cyclePhaseEl.textContent = Math.abs(dBreath) < 0.15 ? 'Steady' : dBreath > 0 ? 'Expanding' : 'Contracting';

    if (hotCount > 0) {
      liveStatusEl.textContent = `Overheat (${hotCount}/3)`;
    } else if (readyCount === v.hearths.length) {
      liveStatusEl.textContent = `Optimal (3/3)`;
    } else if (readyCount > 0 || v.airflow > 0.1) {
      liveStatusEl.textContent = `Heating (${readyCount}/3)`;
    } else {
      liveStatusEl.textContent = `Cold (0/3)`;
    }

    // Overheating, cooling, weak-airflow warnings & stabilization feedback
    if (thermalAlertEl) {
      const nearOverheat = v.hearths.some((h) => (h.temp - h.min) / (h.max - h.min) > 0.86) || v.forgeTemp > 980;
      const nearCooling = v.hearths.some((h) => (h.temp - h.min) / (h.max - h.min) < 0.14);
      const weakAirflow = v.airflow < 0.16 && (v.isPumping || Math.abs(v.speed) > 15);
      const stabilized = !nearOverheat && !nearCooling && readyCount === v.hearths.length;

      thermalAlertEl.classList.remove('is-overheat', 'is-cooling', 'is-weak');
      const maxUnsafeTime = state.level === 2 ? 6.0 : 9.0;
      const unsafeLeft = Math.max(0, Math.ceil(maxUnsafeTime - (v.unsafeTimer || 0)));
      const countdown = v.unsafeTimer > 0.5 ? ` (${unsafeLeft}s)` : '';
      if (nearOverheat) {
        thermalAlertEl.classList.add('is-overheat');
        thermalAlertEl.textContent = `⚠ Unsafe overheat${countdown} — ease airflow`;
      } else if (nearCooling) {
        thermalAlertEl.classList.add('is-cooling');
        thermalAlertEl.textContent = `❄ Unsafe cooling${countdown} — pump bellows`;
      } else if (weakAirflow) {
        thermalAlertEl.classList.add('is-weak');
        thermalAlertEl.textContent = 'Weak airflow — build pressure';
      } else if (stabilized) {
        thermalAlertEl.textContent = '✓ Temperatures stabilized';
      } else {
        thermalAlertEl.textContent = 'Balancing hearths…';
      }
    }
  }

  function updateHud() {
    const v = state.voyage;
    hudPorts.textContent = `${v.portsVisited} / ${v.portsTarget}`;
    hudHull.textContent = `${v.hull} / ${v.maxHull}`;
    hudTime.textContent = formatClock(v.timeLeft);
    updateBellowsHud();
  }

  function setPhase(nextPhase) {
    state.phase = nextPhase;
    overlayMenu.hidden = nextPhase !== 'menu';
    overlayInstructions.hidden = nextPhase !== 'instructions';
    if (overlaySettings) overlaySettings.hidden = nextPhase !== 'settings';
    overlayPause.hidden = nextPhase !== 'paused';
    overlayWin.hidden = nextPhase !== 'win';
    overlayLose.hidden = nextPhase !== 'lose';
    const inGame = nextPhase === 'playing' || nextPhase === 'paused';
    gameHud.hidden = !inGame;
    bellowsPanel.hidden = !inGame;

    if (nextPhase === 'playing') {
      gameLoop.resume();
    } else if (nextPhase === 'paused') {
      gameLoop.pause();
    } else {
      gameLoop.resume();
    }
    updateHud();
  }

  function pickNextTargetPort() {
    const ports = state.world.ports;
    const v = state.voyage;
    if (!ports.length) {
      v.targetPortIndex = -1;
      v.dualTargetIndex = -1;
      return;
    }
    const candidates = [];
    for (let i = 0; i < ports.length; i++) {
      if (v.visitedIndices.has(i)) continue;
      const d = Math.hypot(ports[i].seaX - v.x, ports[i].seaY - v.y);
      candidates.push({ idx: i, dist: d });
    }
    candidates.sort((a, b) => b.dist - a.dist);
    v.targetPortIndex = candidates.length > 0 ? candidates[0].idx : -1;
    // Level 2 activates dual simultaneous targets across split lanes
    v.dualTargetIndex = state.level === 2 && candidates.length > 1 ? candidates[1].idx : -1;
  }

  function computeVoyageScore() {
    const v = state.voyage;
    const portPts = v.portsVisited * 500;
    const hullPts = v.hull * 150;
    const timePts = Math.round(v.timeLeft * 5);
    const stableBonus = v.hearths.every((h) => h.temp >= h.min && h.temp <= h.max) ? 200 : 0;
    return portPts + hullPts + timePts + stableBonus;
  }

  function renderResultsBox(el, didWin) {
    if (!el) return;
    const v = state.voyage;
    const total = computeVoyageScore();
    v.score = total;
    if (total > state.bestScore) {
      state.bestScore = total;
      try { localStorage.setItem('cb_best_score', String(total)); } catch (_e) {}
    }
    const stablePct = v.survivalTime > 0 ? Math.round((v.stableTime / v.survivalTime) * 100) : 100;
    el.innerHTML =
      `<span>Stage: <strong>Level ${state.level}</strong></span>` +
      `<span>Score: <strong>${total}</strong></span>` +
      `<span>Survival: <strong>${formatClock(v.survivalTime)}</strong></span>` +
      `<span>Stability: <strong>${stablePct}%</strong></span>` +
      `<span>Adjustments: <strong>${v.adjustments}</strong></span>` +
      `<span>Ports: <strong>${v.portsVisited}/${v.portsTarget}</strong></span>` +
      `<span>Hull: <strong>${v.hull}/${v.maxHull}</strong></span>` +
      `<span>Best: <strong>${state.bestScore}</strong></span>` +
      (didWin && state.level === 1 ? `<span>Reward: <strong>Level 2 Unlocked!</strong></span><span></span>` : '');
  }

  function startVoyage(levelOverride) {
    if (typeof levelOverride === 'number') {
      state.level = levelOverride;
    }
    const w = state.world;
    const v = state.voyage;
    const isLevel2 = state.level === 2;
    state.keys.clear();
    v.hull = isLevel2 ? 3 : 5;
    v.maxHull = v.hull;
    v.invuln = 0;
    v.timeLeft = isLevel2 ? 85 : 150;
    v.portsVisited = 0;
    v.portsTarget = Math.min(isLevel2 ? 4 : 2, Math.max(1, w.ports.length));
    v.score = 0;
    v.visitedIndices.clear();
    v.speed = 0;
    v.compression = 0;
    v.airflow = 0;
    v.unsafeTimer = 0;
    v.survivalTime = 0;
    v.stableTime = 0;
    v.adjustments = 0;

    // Seed linked hearths comfortably inside their safe operating target ranges
    for (const h of v.hearths) {
      h.temp = Math.round((h.min + h.max) * 0.5);
    }
    v.forgeTemp = 540;

    // Spawn at open water near the master compass rose
    v.x = w.rose.x;
    v.y = w.rose.y + 42;
    v.angle = -Math.PI / 2;
    pickNextTargetPort();

    resetView(true);
    setPhase('playing');
    const target = w.ports[v.targetPortIndex];
    const prefix = isLevel2 ? 'Level 2 · Gale Strait' : 'Level 1 · Calm Starter';
    showToast(target ? `${prefix} — Head to ${target.name}` : `${prefix} — Set sail!`);
  }

  function updateVoyage(dt) {
    const w = state.world;
    const v = state.voyage;
    if (!w) return;

    v.timeLeft = Math.max(0, v.timeLeft - dt);
    if (v.invuln > 0) v.invuln = Math.max(0, v.invuln - dt);

    if (v.timeLeft <= 0) {
      loseSummary.textContent = `The hourglass ran dry with ${v.portsVisited} of ${v.portsTarget} ports charted.`;
      renderResultsBox(loseResults, false);
      setPhase('lose');
      return;
    }

    // Steering & thrust (WASD / Arrow keys; hold Shift for fine precision)
    const fineAim = state.keys.has('shift');
    const turnLeft = state.keys.has('arrowleft') || state.keys.has('a');
    const turnRight = state.keys.has('arrowright') || state.keys.has('d');
    const thrust = state.keys.has('arrowup') || state.keys.has('w');
    const brake = state.keys.has('arrowdown') || state.keys.has('s');

    const turnRate = fineAim ? 1.12 : 2.65;
    if (turnLeft) v.angle -= turnRate * dt;
    if (turnRight) v.angle += turnRate * dt;

    const maxSpeed = 190;
    const compressing = thrust || v.isPumping;
    if (compressing) {
      // Smooth press-to-compress with precision slow-charge when Shift is held
      const baseRate = fineAim ? 0.68 : 1.55;
      const chargeRate = baseRate * (1 - v.compression * 0.28);
      v.compression = Math.min(1, v.compression + chargeRate * dt);
      // Gentle nonlinear bleed airflow for finer low-pressure temperature control
      const targetFlow = Math.pow(v.compression, 1.15) * 0.44;
      v.airflow += (targetFlow - v.airflow) * Math.min(1, dt * 6);
    } else if (brake) {
      v.compression = Math.max(0, v.compression - dt * 2.6);
      v.airflow = Math.max(0, v.airflow - dt * 3.0);
      v.speed = Math.max(-65, v.speed - 190 * dt);
    } else {
      // On release, transfer stored compression into smooth continuous airflow output
      if (v.wasCompressing && v.compression > 0.08) {
        v.airflow = Math.min(1, Math.max(v.airflow, v.compression));
        v.gustFlash = Math.min(1, v.compression);
        v.adjustments += 1;
      }
      v.compression = Math.max(0, v.compression - dt * 3.4);
      // Smooth exponential airflow decay drives the flagship forward seamlessly
      v.airflow *= Math.pow(0.22, dt);
      if (v.airflow < 0.01) v.airflow = 0;
    }
    v.wasCompressing = compressing;

    // Apply smooth airflow thrust along the azimuth needle heading
    if (!brake) {
      const targetSpeed = v.airflow * maxSpeed;
      v.speed += (targetSpeed - v.speed) * Math.min(1, dt * 4.5);
    }
    if (v.gustFlash > 0) v.gustFlash = Math.max(0, v.gustFlash - dt * 2.2);

    // Simulate forge temperature from smooth airflow + ambient cooling
    const maxForgeTemp = 1220;
    const heatGain = v.airflow * 340 * dt;
    const cooling = (v.forgeTemp - v.ambientTemp) * 0.24 * dt;
    v.forgeTemp = clamp(v.forgeTemp + heatGain - cooling, v.ambientTemp, maxForgeTemp);

    // Ambient expansion / contraction thermal breathing cycle (stronger in Level 2)
    const isLevel2 = state.level === 2;
    const heatNorm = clamp((v.forgeTemp - v.ambientTemp) / (maxForgeTemp - v.ambientTemp), 0, 1);
    const cycleRate = (isLevel2 ? 2.2 : 1.5) + heatNorm * (isLevel2 ? 3.2 : 2.6);
    v.thermalPhase += dt * cycleRate;
    const cycleWave = Math.sin(v.thermalPhase);
    const breath = cycleWave * (isLevel2 ? 0.12 + heatNorm * 0.18 : 0.06 + heatNorm * 0.14);
    v.expansion = 1 + heatNorm * 0.2 + breath;

    // Linked hearths: directional needle alignment × bellows pressure, conduction,
    // stronger expansion/contraction drift requiring continuous airflow adjustment,
    // and safe-range clamping.
    const hs = v.hearths;
    const needleDeg = ((v.angle * 180) / Math.PI + 90 + 360) % 360;
    const conductK = isLevel2 ? 0.52 : 0.44;
    const swingAmp = isLevel2 ? 125 : 65;
    const nextTemps = hs.map((h, i) => {
      const radDiff = ((needleDeg - h.bearingDeg) * Math.PI) / 180;
      const align = Math.max(0.12, Math.pow((Math.cos(radDiff) + 1) * 0.5, 1.35));
      const directedFlow = v.airflow * align * h.airflowFactor;
      const safeMid = (h.min + h.max) * 0.5;
      const hearthCycle = Math.sin(v.thermalPhase + i * 1.15) * swingAmp;
      let t = h.temp + directedFlow * 210 * dt;
      // Continuous expansion/contraction drift pulls each hearth away from midpoint
      t += hearthCycle * dt;
      // Gentle self-balancing damper drift toward safe midpoint
      t += (safeMid - h.temp) * (isLevel2 ? 0.18 : 0.24) * dt;
      if (i > 0) t += (hs[i - 1].temp - h.temp) * conductK * 0.35 * dt;
      if (i < hs.length - 1) t += (hs[i + 1].temp - h.temp) * conductK * 0.35 * dt;
      // Keep strictly within the hearth's safe operating range [min, max]
      return clamp(t, h.min, h.max);
    });
    for (let i = 0; i < hs.length; i++) hs[i].temp = nextTemps[i];

    // Fair time-based unsafe-temperature exposure check (with smooth recovery when stabilized)
    v.survivalTime += dt;
    const anyUnsafe = hs.some((h) => {
      const r = (h.temp - h.min) / (h.max - h.min);
      return r < 0.14 || r > 0.86;
    });
    if (!anyUnsafe) {
      v.stableTime += dt;
    }
    const maxUnsafeTime = state.level === 2 ? 6.0 : 9.0;
    if (anyUnsafe) {
      v.unsafeTimer += dt;
      if (v.unsafeTimer >= maxUnsafeTime) {
        loseSummary.textContent = `A hearth stayed in the unsafe temperature zone for ${maxUnsafeTime}s.`;
        renderResultsBox(loseResults, false);
        setPhase('lose');
        return;
      }
    } else {
      v.unsafeTimer = Math.max(0, v.unsafeTimer - dt * 1.6);
    }

    const nextX = clamp(v.x + Math.cos(v.angle) * v.speed * dt, w.margin + 18, w.width - w.margin - 18);
    const nextY = clamp(v.y + Math.sin(v.angle) * v.speed * dt, w.margin + 18, w.height - w.margin - 18);

    // Check land or reef collision
    const hitLand = w.sampleHeight(nextX, nextY) >= w.seaLevel - 0.008;
    const hitReef = w.reefs.some((r) => Math.hypot(nextX - r.x, nextY - r.y) < Math.min(r.rx, r.ry) * 0.72);

    if (hitLand || hitReef) {
      v.speed = -v.speed * 0.4;
      if (v.invuln <= 0) {
        v.hull -= 1;
        v.invuln = 1.8;
        showToast(hitReef ? 'Struck a reef! Hull damaged' : 'Ran aground! Hull damaged');
        if (v.hull <= 0) {
          loseSummary.textContent = `Your vessel was claimed by the ${hitReef ? 'reefs' : 'shoals'} after ${v.portsVisited} port(s).`;
          renderResultsBox(loseResults, false);
          setPhase('lose');
          return;
        }
      }
    } else {
      v.x = nextX;
      v.y = nextY;
    }

    // Check arrival at primary or dual target port
    const activeTargets = [v.targetPortIndex, v.dualTargetIndex].filter((idx) => idx >= 0 && !v.visitedIndices.has(idx));
    for (const tIdx of activeTargets) {
      const target = w.ports[tIdx];
      if (!target) continue;
      const d = Math.hypot(v.x - target.seaX, v.y - target.seaY);
      if (d < 40) {
        v.visitedIndices.add(tIdx);
        v.portsVisited += 1;
        // Reward maintaining both linked hearths in their safe sweet spot during tighter timing
        const bothStable = v.hearths.slice(0, 2).every((h) => {
          const r = (h.temp - h.min) / (h.max - h.min);
          return r >= 0.14 && r <= 0.86;
        });
        if (state.level === 2 && bothStable) {
          v.timeLeft += 4;
        }
        if (v.portsVisited >= v.portsTarget) {
          if (state.level === 1 && !state.level2Unlocked) {
            state.level2Unlocked = true;
            try { localStorage.setItem('cb_level2_unlocked', '1'); } catch (_e) {}
          }
          if (btnPlayLevel2) {
            btnPlayLevel2.hidden = !(state.level === 1 && state.level2Unlocked);
          }
          if (winKicker) {
            winKicker.textContent = state.level === 1 ? 'Level 1 Complete · Level 2 Unlocked!' : 'Level 2 Mastered!';
          }
          winSummary.textContent = `All ${v.portsTarget} ports charted with ${v.hull}/${v.maxHull} hull and ${formatClock(v.timeLeft)} remaining!`;
          renderResultsBox(winResults, true);
          setPhase('win');
          return;
        }
        pickNextTargetPort();
        const nextPort = w.ports[v.targetPortIndex];
        showToast(nextPort ? `Reached ${target.name}! Next: ${nextPort.name}` : `Reached ${target.name}!`);
        break;
      }
    }

    updateHud();
  }

  function drawVoyage(ctx, time) {
    if (state.phase !== 'playing' && state.phase !== 'paused') return;
    const w = state.world;
    const v = state.voyage;

    // Render pulsing beacon rings & split-lane lines coupled to their corresponding hearths
    const beaconList = [
      { idx: v.targetPortIndex, primary: true, hearthIdx: 0 },
      { idx: v.dualTargetIndex, primary: false, hearthIdx: 1 }
    ].filter((b) => b.idx >= 0 && w.ports[b.idx]);

    const pulse = 0.5 + 0.5 * Math.sin(time * 4.2);
    for (const b of beaconList) {
      const tp = w.ports[b.idx];
      const linkedHearth = v.hearths[b.hearthIdx];
      const hRatio = linkedHearth
        ? (linkedHearth.temp - linkedHearth.min) / (linkedHearth.max - linkedHearth.min)
        : 0.5;
      const laneColor = hRatio > 0.86
        ? 'rgba(155, 48, 34, 0.72)'
        : hRatio < 0.14
          ? 'rgba(58, 96, 128, 0.72)'
          : b.primary
            ? 'rgba(215, 162, 52, 0.58)'
            : 'rgba(71, 139, 134, 0.58)';

      // Split shipping lane guide line from flagship toward each active target
      if (state.level === 2) {
        ctx.save();
        ctx.strokeStyle = laneColor;
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 7]);
        ctx.beginPath();
        ctx.moveTo(v.x, v.y);
        ctx.lineTo(tp.seaX, tp.seaY);
        ctx.stroke();
        ctx.setLineDash([]);

        // Mid-lane badge showing the linked hearth's live temperature demand
        if (linkedHearth) {
          const mx = (v.x + tp.seaX) * 0.5;
          const my = (v.y + tp.seaY) * 0.5;
          const statusTag = hRatio > 0.86 ? 'HOT' : hRatio < 0.14 ? 'COOL' : 'OK';
          const demandLabel = `${linkedHearth.name} ${Math.round(linkedHearth.temp)}° (${linkedHearth.min}–${linkedHearth.max}°) · ${statusTag}`;
          ctx.font = 'bold 10px Cinzel, serif';
          const tw = ctx.measureText(demandLabel).width + 12;
          ctx.fillStyle = 'rgba(244, 232, 203, 0.9)';
          ctx.strokeStyle = laneColor;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(mx - tw * 0.5, my - 9, tw, 18, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#2c1a0e';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(demandLabel, mx, my);
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(tp.seaX, tp.seaY);
      ctx.strokeStyle = b.primary
        ? `rgba(215, 162, 52, ${(0.55 + pulse * 0.4).toFixed(2)})`
        : `rgba(71, 139, 134, ${(0.55 + pulse * 0.4).toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 18 + pulse * 10, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = b.primary ? 'rgba(255, 224, 130, 0.25)' : 'rgba(110, 198, 190, 0.22)';
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Bearing arrow around the player ship pointing to this target port
      const angToTarget = Math.atan2(tp.seaY - v.y, tp.seaX - v.x);
      ctx.save();
      ctx.translate(v.x + Math.cos(angToTarget) * 32, v.y + Math.sin(angToTarget) * 32);
      ctx.rotate(angToTarget);
      ctx.fillStyle = b.primary ? '#9b3022' : '#476d6a';
      ctx.strokeStyle = '#f8e6bd';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(9, 0);
      ctx.lineTo(-5, -5.5);
      ctx.lineTo(-2.5, 0);
      ctx.lineTo(-5, 5.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Player flagship (blinks briefly while invulnerable after collision)
    if (v.invuln > 0 && Math.floor(v.invuln * 10) % 2 === 0) return;

    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.rotate(v.angle);

    // Subtle wake trail when sailing
    if (Math.abs(v.speed) > 12) {
      ctx.strokeStyle = 'rgba(248, 238, 214, 0.65)';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-16, -5);
      ctx.lineTo(-30, -10);
      ctx.moveTo(-16, 5);
      ctx.lineTo(-30, 10);
      ctx.stroke();
    }

    // Gold halo
    ctx.fillStyle = 'rgba(235, 192, 92, 0.28)';
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, Math.PI * 2);
    ctx.fill();

    // Flagship hull
    ctx.fillStyle = '#9b3022';
    ctx.strokeStyle = '#24140a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(16, 0);
    ctx.lineTo(6, -8);
    ctx.lineTo(-13, -7);
    ctx.lineTo(-16, 0);
    ctx.lineTo(-13, 7);
    ctx.lineTo(6, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cream billowing main sail
    ctx.fillStyle = '#f8ecd0';
    ctx.strokeStyle = '#3b2615';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(2, -11);
    ctx.quadraticCurveTo(9, 0, 2, 11);
    ctx.quadraticCurveTo(-1, 0, 2, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mast brass cap
    ctx.fillStyle = '#d7b269';
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();

    // Visible bellows smooth airflow arcs behind the flagship
    const puffStrength = Math.max(v.airflow, v.compression * 0.4, v.gustFlash * 0.7);
    if (puffStrength > 0.06) {
      ctx.strokeStyle = `rgba(244, 224, 172, ${(puffStrength * 0.85).toFixed(2)})`;
      ctx.lineWidth = 1.6;
      const streamCount = v.airflow > 0.55 ? 3 : 2;
      for (let i = 0; i < streamCount; i++) {
        const wave = Math.sin(time * 9 + i * 1.7) * 3;
        const off = -22 - i * 10 - (1 - puffStrength) * 6;
        ctx.beginPath();
        ctx.arc(off, wave, 8 + i * 4.5, Math.PI * 0.68, Math.PI * 1.32);
        ctx.stroke();
      }
    }

    ctx.restore();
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

    if (state.phase === 'playing') {
      updateVoyage(dt);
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

    // Active voyage flagship & target harbor beacon
    drawVoyage(ctx, time);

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

  // Overlay & HUD button wiring
  btnPlay.addEventListener('click', () => startVoyage(1));
  if (btnMenuLevel2) {
    btnMenuLevel2.addEventListener('click', () => {
      if (!state.level2Unlocked) {
        showToast('Complete Level 1 to unlock Level 2');
        return;
      }
      const nextSeed = Math.floor(Math.random() * 900000) + 100;
      buildChart(nextSeed);
      startVoyage(2);
    });
  }
  btnInstructions.addEventListener('click', () => setPhase('instructions'));
  if (btnSettings) btnSettings.addEventListener('click', () => setPhase('settings'));
  if (btnSettingsBack) btnSettingsBack.addEventListener('click', () => setPhase('menu'));
  if (setLantern) {
    setLantern.addEventListener('change', () => setLanternMode(setLantern.checked));
  }
  if (setRhumb) {
    setRhumb.addEventListener('change', () => {
      state.showRhumb = setRhumb.checked;
      chkRhumb.checked = setRhumb.checked;
      rebakeStaticChart();
    });
  }
  if (setSoundings) {
    setSoundings.addEventListener('change', () => {
      state.showSoundings = setSoundings.checked;
      chkSoundings.checked = setSoundings.checked;
      rebakeStaticChart();
    });
  }
  if (setWinds) {
    setWinds.addEventListener('change', () => {
      state.showWinds = setWinds.checked;
      chkWinds.checked = setWinds.checked;
    });
  }
  btnInstPlay.addEventListener('click', () => startVoyage(1));
  btnInstBack.addEventListener('click', () => setPhase('menu'));
  btnHudPause.addEventListener('click', () => setPhase('paused'));
  btnResume.addEventListener('click', () => setPhase('playing'));
  btnPauseRestart.addEventListener('click', () => startVoyage(state.level));
  btnPauseMenu.addEventListener('click', () => setPhase('menu'));
  if (btnPlayLevel2) {
    btnPlayLevel2.addEventListener('click', () => {
      const nextSeed = Math.floor(Math.random() * 900000) + 100;
      buildChart(nextSeed);
      startVoyage(2);
    });
  }
  btnWinReplay.addEventListener('click', () => startVoyage(state.level));
  btnWinNewChart.addEventListener('click', () => {
    const nextSeed = Math.floor(Math.random() * 900000) + 100;
    buildChart(nextSeed);
    startVoyage(state.level);
  });
  btnWinMenu.addEventListener('click', () => setPhase('menu'));
  btnLoseRetry.addEventListener('click', () => startVoyage(state.level));
  btnLoseMenu.addEventListener('click', () => setPhase('menu'));

  // Azimuth dial drag-to-aim
  let dialing = false;
  function aimAzimuthFromPointer(e) {
    const rect = azimuthDial.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5 - 6;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    if (Math.hypot(dx, dy) > 4) {
      state.voyage.angle = Math.atan2(dy, dx);
      updateBellowsHud();
    }
  }
  azimuthDial.addEventListener('pointerdown', (e) => {
    dialing = true;
    azimuthDial.setPointerCapture(e.pointerId);
    aimAzimuthFromPointer(e);
  });
  azimuthDial.addEventListener('pointermove', (e) => {
    if (dialing) aimAzimuthFromPointer(e);
  });
  const endDial = () => { dialing = false; };
  azimuthDial.addEventListener('pointerup', endDial);
  azimuthDial.addEventListener('pointercancel', endDial);

  // Hold-to-compress bellows pump button
  const startPump = (e) => {
    e.preventDefault();
    state.voyage.isPumping = true;
  };
  const stopPump = () => {
    state.voyage.isPumping = false;
  };
  btnBellowsPump.addEventListener('pointerdown', startPump);
  btnBellowsPump.addEventListener('pointerup', stopPump);
  btnBellowsPump.addEventListener('pointercancel', stopPump);
  btnBellowsPump.addEventListener('pointerleave', stopPump);

  // Keyboard shortcuts & steering
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const key = e.key.toLowerCase();

    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd', 'shift'].includes(key)) {
      if (state.phase === 'playing' && key !== 'shift') e.preventDefault();
      state.keys.add(key);
      return;
    }

    if (key === 'r') resetView(false);
    else if (key === 'm') setMeasureMode(!state.measureMode);
    else if (key === 'l') setLanternMode(!state.lanternMode);
    else if (key === 'n') {
      const nextSeed = Math.floor(Math.random() * 900000) + 100;
      buildChart(nextSeed);
      showToast(`Charted "${state.world.chartTitle}"`);
      if (state.phase === 'playing') startVoyage();
    } else if (key === '+' || key === '=') zoomAt(1.22);
    else if (key === '-' || key === '_') zoomAt(1 / 1.22);
    else if (key === 'p') {
      if (state.phase === 'playing') setPhase('paused');
      else if (state.phase === 'paused') setPhase('playing');
    } else if (key === 'escape') {
      if (state.phase === 'playing') setPhase('paused');
      else if (state.phase === 'paused') setPhase('playing');
      else if (state.phase === 'instructions' || state.phase === 'settings') setPhase('menu');
      else {
        setMeasureMode(false);
        state.measure = null;
      }
    } else if (key === 'enter' && state.phase === 'menu') {
      startVoyage();
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (state.phase === 'menu') {
        startVoyage();
      } else if (state.phase === 'playing') {
        setPhase('paused');
      } else if (state.phase === 'paused') {
        setPhase('playing');
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    state.keys.delete(e.key.toLowerCase());
  });

  window.addEventListener('blur', () => {
    state.keys.clear();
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
  setPhase('menu');
})(window);
