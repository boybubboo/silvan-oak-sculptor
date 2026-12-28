// Deterministic PRNG and smooth 3D procedural noise utilities for organic oak growth

export function createRNG(seed) {
  let s = (seed >>> 0) || 1;
  return function next() {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randRange(rng, min, max) {
  return min + (max - min) * rng();
}

export function clamp(x, min, max) {
  return x < min ? min : x > max ? max : x;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Fast deterministic integer hash -> [-1, 1]
function hash3(ix, iy, iz) {
  let n =
    Math.imul(ix, 374761393) +
    Math.imul(iy, 668265263) +
    Math.imul(iz, 2147483647);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  n = (n ^ (n >>> 16)) >>> 0;
  return (n / 2147483648) - 1;
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

// Smooth 3D value noise in [-1, 1]
export function noise3D(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);

  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const fz = fade(z - iz);

  const n000 = hash3(ix, iy, iz);
  const n100 = hash3(ix + 1, iy, iz);
  const n010 = hash3(ix, iy + 1, iz);
  const n110 = hash3(ix + 1, iy + 1, iz);
  const n001 = hash3(ix, iy, iz + 1);
  const n101 = hash3(ix + 1, iy, iz + 1);
  const n011 = hash3(ix, iy + 1, iz + 1);
  const n111 = hash3(ix + 1, iy + 1, iz + 1);

  const nx00 = lerp(n000, n100, fx);
  const nx10 = lerp(n010, n110, fx);
  const nx01 = lerp(n001, n101, fx);
  const nx11 = lerp(n011, n111, fx);

  const nxy0 = lerp(nx00, nx10, fy);
  const nxy1 = lerp(nx01, nx11, fy);

  return lerp(nxy0, nxy1, fz);
}

export function fbm3D(x, y, z, octaves = 3, lacunarity = 2.05, gain = 0.5) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise3D(x * freq, y * freq, z * freq);
    norm += amp;
    freq *= lacunarity;
    amp *= gain;
  }
  return sum / norm;
}

// 2D tileable noise for seamless procedural PBR textures
function hash2Wrap(ix, iy, periodX, periodY, seed) {
  const wx = ((ix % periodX) + periodX) % periodX;
  const wy = ((iy % periodY) + periodY) % periodY;
  return hash3(wx, wy, seed);
}

export function tileableNoise2D(u, v, periodX, periodY, seed = 17) {
  const x = u * periodX;
  const y = v * periodY;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = fade(x - ix);
  const fy = fade(y - iy);

  const n00 = hash2Wrap(ix, iy, periodX, periodY, seed);
  const n10 = hash2Wrap(ix + 1, iy, periodX, periodY, seed);
  const n01 = hash2Wrap(ix, iy + 1, periodX, periodY, seed);
  const n11 = hash2Wrap(ix + 1, iy + 1, periodX, periodY, seed);

  return lerp(lerp(n00, n10, fx), lerp(n01, n11, fx), fy);
}

export function tileableFbm2D(u, v, basePeriodX, basePeriodY, octaves = 4, seed = 17) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = basePeriodX;
  let py = basePeriodY;
  for (let i = 0; i < octaves; i++) {
    sum += amp * tileableNoise2D(u, v, px, py, seed + i * 31);
    norm += amp;
    px *= 2;
    py *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

// Ground knoll elevation shared by roots, trunk base, and mossy terrain mesh
export function getKnollHeight(x, z) {
  const r2 = x * x + z * z;
  const mound = 0.72 * Math.exp(-r2 / 26.0);
  const undulation =
    0.16 * noise3D(x * 0.24 + 3.1, 0.5, z * 0.24 - 1.7) +
    0.06 * noise3D(x * 0.75 - 5.2, 1.3, z * 0.75 + 4.4);
  const rimFade = Math.exp(-r2 / 145.0);
  return (mound + undulation * 0.7) * rimFade - 0.12;
}
