(function (global) {
  'use strict';

  const SC = (global.SeaChart = global.SeaChart || {});

  /**
   * Creates a managed requestAnimationFrame game loop with clamped delta-time,
   * clean update/render separation, pause/resume support, and tab-visibility
   * recovery so frame jumps never destabilize simulation state.
   */
  function createGameLoop(options) {
    const opts = options || {};
    const onUpdate = typeof opts.update === 'function' ? opts.update : function () {};
    const onRender = typeof opts.render === 'function' ? opts.render : function () {};
    const maxDelta = typeof opts.maxDelta === 'number' ? opts.maxDelta : 0.05;

    let rafId = null;
    let running = false;
    let paused = false;
    let lastTimestamp = 0;
    let elapsed = 0;
    let frameCount = 0;
    let lastDelta = 0;

    // Smoothed FPS readout updated roughly twice per second
    let fpsAccum = 0;
    let fpsFrames = 0;
    let fps = 60;

    function tick(timestamp) {
      if (!running) return;

      if (lastTimestamp === 0) {
        lastTimestamp = timestamp;
      }

      const rawDt = (timestamp - lastTimestamp) / 1000;
      lastTimestamp = timestamp;
      const dt = rawDt > 0 ? Math.min(rawDt, maxDelta) : 0;
      lastDelta = dt;

      if (!paused) {
        elapsed += dt;
        frameCount += 1;
        onUpdate(dt, elapsed);
      }

      onRender(dt, elapsed, paused);

      fpsAccum += rawDt;
      fpsFrames += 1;
      if (fpsAccum >= 0.5) {
        fps = Math.round(fpsFrames / fpsAccum);
        fpsAccum = 0;
        fpsFrames = 0;
      }

      rafId = requestAnimationFrame(tick);
    }

    function handleVisibilityChange() {
      if (!document.hidden) {
        // Reset timestamp so returning to the tab does not create a giant delta
        lastTimestamp = 0;
      }
    }

    function start() {
      if (running) return;
      running = true;
      lastTimestamp = 0;
      document.addEventListener('visibilitychange', handleVisibilityChange);
      rafId = requestAnimationFrame(tick);
    }

    function stop() {
      if (!running) return;
      running = false;
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    }

    function pause() {
      paused = true;
    }

    function resume() {
      if (!paused) return;
      paused = false;
      lastTimestamp = 0;
    }

    function togglePause() {
      if (paused) resume();
      else pause();
      return paused;
    }

    return {
      start,
      stop,
      pause,
      resume,
      togglePause,
      isRunning: () => running,
      isPaused: () => paused,
      getElapsed: () => elapsed,
      getDelta: () => lastDelta,
      getFrameCount: () => frameCount,
      getFps: () => fps
    };
  }

  SC.createGameLoop = createGameLoop;
})(window);
