(function (global) {
  'use strict';

  const SC = (global.SeaChart = global.SeaChart || {});

  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hash2(ix, iy, seed) {
    let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
    n = (n ^ (n >>> 13)) | 0;
    n = Math.imul(n, 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function valueNoise2D(x, y, seed) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);

    const a = hash2(ix, iy, seed);
    const b = hash2(ix + 1, iy, seed);
    const c = hash2(ix, iy + 1, seed);
    const d = hash2(ix + 1, iy + 1, seed);

    return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
  }

  function fbm(x, y, seed, octaves, persistence, lacunarity) {
    const oct = octaves || 5;
    const pers = persistence || 0.52;
    const lac = lacunarity || 2.04;
    let total = 0;
    let amp = 0.5;
    let freq = 1;
    let norm = 0;

    for (let i = 0; i < oct; i++) {
      total += valueNoise2D(x * freq, y * freq, seed + i * 97) * amp;
      norm += amp;
      amp *= pers;
      freq *= lac;
    }
    return total / norm;
  }

  function dist(x1, y1, x2, y2) {
    return Math.hypot(x2 - x1, y2 - y1);
  }

  function toRoman(num) {
    const pairs = [
      [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
      [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
      [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']
    ];
    let n = Math.max(1, Math.floor(num));
    let out = '';
    for (let i = 0; i < pairs.length; i++) {
      while (n >= pairs[i][0]) {
        out += pairs[i][1];
        n -= pairs[i][0];
      }
    }
    return out;
  }

  const CARDINALS_16 = [
    'N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE',
    'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'
  ];

  function bearingToCardinal(deg) {
    const idx = Math.round(((deg % 360) + 360) % 360 / 22.5) % 16;
    return CARDINALS_16[idx];
  }

  function formatDMS(value, posHem, negHem) {
    const hem = value >= 0 ? posHem : negHem;
    const abs = Math.abs(value);
    const d = Math.floor(abs);
    const m = Math.floor((abs - d) * 60);
    return String(d).padStart(2, '0') + '°' + String(m).padStart(2, '0') + "' " + hem;
  }

  SC.math = {
    mulberry32,
    hash2,
    smoothstep,
    clamp,
    lerp,
    valueNoise2D,
    fbm,
    dist,
    toRoman,
    bearingToCardinal,
    formatDMS,
    CARDINALS_16
  };
})(window);
