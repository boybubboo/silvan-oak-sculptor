import * as THREE from 'three';
import { clamp, smoothstep, tileableFbm2D } from './noise.js';

/**
 * Generates a Sobel normal map CanvasTexture from a normalized float heightfield [0..1].
 */
function buildNormalTextureFromHeight(heightData, width, height, strength = 2.6, wrap = true) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  const out = img.data;

  const sample = (x, y) => {
    const sx = wrap ? ((x % width) + width) % width : clamp(x, 0, width - 1);
    const sy = wrap ? ((y % height) + height) % height : clamp(y, 0, height - 1);
    return heightData[sy * width + sx];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const tl = sample(x - 1, y - 1);
      const t = sample(x, y - 1);
      const tr = sample(x + 1, y - 1);
      const l = sample(x - 1, y);
      const r = sample(x + 1, y);
      const bl = sample(x - 1, y + 1);
      const b = sample(x, y + 1);
      const br = sample(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      const dz = 1.0;
      const invLen = 1 / Math.hypot(dx, dy, dz);

      const idx = (y * width + x) * 4;
      out[idx] = Math.round((-dx * invLen * 0.5 + 0.5) * 255);
      out[idx + 1] = Math.round((-dy * invLen * 0.5 + 0.5) * 255);
      out[idx + 2] = Math.round((dz * invLen * 0.5 + 0.5) * 255);
      out[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.wrapT = wrap ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Generates deeply fissured ancient oak bark PBR textures (albedo, normal, roughness).
 * Tileable 512x512 for fast startup on mobile with crisp world-space tiling.
 */
export function createOakBarkTextures(size = 512) {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const albedoCtx = albedoCanvas.getContext('2d');
  const albedoImg = albedoCtx.createImageData(size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const roughCtx = roughCanvas.getContext('2d');
  const roughImg = roughCtx.createImageData(size, size);

  const heightField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      // Domain-warped sinuous vertical furrows (classic deeply cracked Quercus bark)
      const warpU = tileableFbm2D(u, v, 4, 2, 3, 19) * 0.085;
      const warpV = tileableFbm2D(u, v, 3, 3, 2, 53) * 0.04;
      const wu = u + warpU;
      const wv = v + warpV;

      // Primary deep bark ridges (high frequency horizontally, elongated vertically)
      const n1 = tileableFbm2D(wu, wv, 14, 3, 4, 7);
      const ridge1 = 1 - Math.abs(n1); // sharp ridged valleys
      const primaryFurrow = Math.pow(clamp(ridge1, 0, 1), 1.65);

      // Secondary intersecting gnarled fissures
      const n2 = tileableFbm2D(wu + 0.37, wv - 0.19, 26, 6, 3, 101);
      const ridge2 = 1 - Math.abs(n2);
      const secondaryFurrow = Math.pow(clamp(ridge2, 0, 1), 1.9);

      // Horizontal plate fractures (ancient oak bark breaks into scaly plates)
      const plateCrack = tileableFbm2D(u, v, 8, 22, 2, 211);
      const crossCut = smoothstep(-0.35, -0.05, plateCrack);

      // Fine rough grain
      const microGrain = tileableFbm2D(u, v, 48, 24, 2, 307) * 0.5 + 0.5;

      const h = clamp(
        (primaryFurrow * 0.62 + secondaryFurrow * 0.26 + microGrain * 0.12) * (0.76 + 0.24 * crossCut),
        0,
        1
      );
      heightField[y * size + x] = h;

      // Lichen patches on weathered high ridges
      const lichenNoise = tileableFbm2D(u, v, 10, 10, 3, 409);
      const lichenMask = smoothstep(0.32, 0.58, lichenNoise) * smoothstep(0.55, 0.88, h);

      // Color gradient: deep charcoal-umber fissures -> rich dark oak brown -> weathered warm grey ridges
      const crevice = smoothstep(0.08, 0.45, h);
      const ridgeTop = smoothstep(0.52, 0.92, h);

      let r = 24 + crevice * 46 + ridgeTop * 38 + (microGrain - 0.5) * 14;
      let g = 19 + crevice * 37 + ridgeTop * 34 + (microGrain - 0.5) * 12;
      let b = 15 + crevice * 28 + ridgeTop * 29 + (microGrain - 0.5) * 10;

      // Blend subtle pale sage-grey ancient oak lichen
      r = r * (1 - lichenMask * 0.42) + 126 * (lichenMask * 0.42);
      g = g * (1 - lichenMask * 0.42) + 136 * (lichenMask * 0.42);
      b = b * (1 - lichenMask * 0.42) + 114 * (lichenMask * 0.42);

      const idx = (y * size + x) * 4;
      albedoImg.data[idx] = clamp(Math.round(r), 0, 255);
      albedoImg.data[idx + 1] = clamp(Math.round(g), 0, 255);
      albedoImg.data[idx + 2] = clamp(Math.round(b), 0, 255);
      albedoImg.data[idx + 3] = 255;

      // Roughness: crevices very rough (0.98), weathered outer ridge plates slightly smoother (0.76)
      const roughVal = Math.round(clamp(0.97 - ridgeTop * 0.2 - microGrain * 0.05, 0.65, 0.99) * 255);
      roughImg.data[idx] = roughVal;
      roughImg.data[idx + 1] = roughVal;
      roughImg.data[idx + 2] = roughVal;
      roughImg.data[idx + 3] = 255;
    }
  }

  albedoCtx.putImageData(albedoImg, 0, 0);
  roughCtx.putImageData(roughImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = 4;

  const normalMap = buildNormalTextureFromHeight(heightField, size, size, 3.2, true);

  return { map, normalMap, roughnessMap };
}

/**
 * Generates an authentic, deeply lobed English Oak (Quercus robur) leaf PBR texture set
 * with crisp central midrib, branching lateral veins, subtle botanical variation, and normal relief.
 */
export function createOakLeafTextures(size = 256) {
  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const ctx = albedoCanvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const heightField = new Float32Array(size * size);

  // Lobed oak contour width profile as a function of v in [0=base/petiole, 1=tip]
  const oakHalfWidth = (v, sideSign) => {
    if (v < 0.04 || v > 0.97) return 0;
    // Petiole stem at very bottom
    if (v < 0.11) return 0.022;

    const lv = (v - 0.11) / 0.86; // [0..1] blade length
    // Overall obovate oak envelope (widest around 64% up the blade)
    const envelope = Math.sin(Math.pow(lv, 0.72) * Math.PI) * (0.28 + 0.16 * smoothstep(0.15, 0.68, lv));

    // Characteristic rounded oak lobes (4 pairs + terminal tip lobe) with slight left-right botanical asymmetry
    const asymShift = sideSign > 0 ? 0.0 : 0.032;
    const lobePhase = (lv + asymShift) * Math.PI * 8.2;
    const lobeMod = 0.68 + 0.34 * Math.sin(lobePhase - 0.9);
    // Smooth terminal rounded apex lobe
    const tipBlend = smoothstep(0.84, 0.96, lv);
    const tipWidth = Math.sqrt(Math.max(0, 1 - Math.pow((lv - 0.84) / 0.16, 2))) * 0.15;

    return Math.max(0, envelope * lobeMod * (1 - tipBlend) + tipWidth * tipBlend);
  };

  for (let y = 0; y < size; y++) {
    // v=0 at bottom (stem), v=1 at top (leaf apex)
    const v = 1 - y / (size - 1);
    for (let x = 0; x < size; x++) {
      const u = x / (size - 1);
      // Slight natural central midrib curve
      const midX = 0.5 + Math.sin(v * Math.PI) * 0.014;
      const dx = u - midX;
      const absDx = Math.abs(dx);
      const sideSign = dx >= 0 ? 1 : -1;

      const maxW = oakHalfWidth(v, sideSign);
      const idx = (y * size + x) * 4;

      // Soft anti-aliased edge distance
      const edgeDist = maxW - absDx;
      const alpha = smoothstep(-0.006, 0.014, edgeDist);

      // Compute neutral base color even slightly outside alpha so mipmaps never bleed black halos!
      const edgeNorm = maxW > 0.001 ? clamp(absDx / maxW, 0, 1) : 1;

      // Central midrib vein (tapers toward tip)
      const midribW = 0.019 * (1 - v * 0.72);
      const midrib = Math.exp(-Math.pow(absDx / Math.max(0.003, midribW), 2));

      // Branching lateral veins curving upward into each oak lobe
      const veinCoord = (v - 0.11 - absDx * 0.58) * 16.5;
      const veinWave = Math.abs(Math.sin(veinCoord * Math.PI));
      const lateralVein = Math.pow(1 - veinWave, 9.0) * smoothstep(0.11, 0.18, v) * (1 - edgeNorm * 0.35);

      // Fine organic chlorophyll mottle
      const mottle = tileableFbm2D(u, v, 8, 8, 3, 73) * 0.5 + 0.5;
      const cellDetail = tileableFbm2D(u, v, 24, 24, 2, 131) * 0.5 + 0.5;

      // Leaf surface height for normal map (subtle pillowing between veins + raised midrib)
      const pillow = Math.sin(veinCoord * Math.PI) * 0.12 * (1 - edgeNorm * 0.5);
      const h = clamp(0.5 + midrib * 0.32 + lateralVein * 0.14 + pillow + (cellDetail - 0.5) * 0.06, 0, 1);
      heightField[y * size + x] = h;

      // Neutral-tinted light leaf albedo (gets multiplied by rich per-instance seasonal colors!)
      // Bright neutral-warm ivory-green base so BOTH emerald green and Lothlórien gold palettes look vibrant!
      const tipBright = smoothstep(0.12, 0.92, v) * 0.14;
      const edgeHighlight = smoothstep(0.75, 0.98, edgeNorm) * 0.08;
      const veinLift = (midrib * 0.22 + lateralVein * 0.12);
      const baseLum = clamp(0.72 + tipBright + edgeHighlight + (mottle - 0.5) * 0.14 + (cellDetail - 0.5) * 0.06, 0.52, 0.98);

      // Stem slightly woodier
      const isStem = v < 0.12;
      let r = isStem ? 145 : Math.round(clamp((baseLum * 0.96 + veinLift * 0.18) * 255, 0, 255));
      let g = isStem ? 132 : Math.round(clamp((baseLum * 1.0 + veinLift * 0.16) * 255, 0, 255));
      let b = isStem ? 98 : Math.round(clamp((baseLum * 0.88 + veinLift * 0.08) * 255, 0, 255));

      img.data[idx] = r;
      img.data[idx + 1] = g;
      img.data[idx + 2] = b;
      img.data[idx + 3] = Math.round(alpha * 255);
    }
  }

  ctx.putImageData(img, 0, 0);

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const normalMap = buildNormalTextureFromHeight(heightField, size, size, 2.0, false);

  return { map, normalMap };
}

/**
 * Generates mossy forest floor knoll textures (dark woodland soil, moss beds, organic loam).
 */
export function createGroundTextures(size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(size, size);
  const heightField = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const nMacro = tileableFbm2D(u, v, 5, 5, 4, 61) * 0.5 + 0.5;
      const nMoss = tileableFbm2D(u, v, 8, 8, 3, 149) * 0.5 + 0.5;
      const nFine = tileableFbm2D(u, v, 28, 28, 2, 263) * 0.5 + 0.5;

      const mossAmt = smoothstep(0.38, 0.72, nMoss);
      heightField[y * size + x] = clamp(nMacro * 0.55 + nFine * 0.45, 0, 1);

      // Rich woodland earth -> mossy forest turf
      const soilR = 38 + nMacro * 24 + (nFine - 0.5) * 14;
      const soilG = 33 + nMacro * 20 + (nFine - 0.5) * 12;
      const soilB = 22 + nMacro * 14 + (nFine - 0.5) * 8;

      const mossR = 38 + nFine * 22;
      const mossG = 58 + nFine * 30;
      const mossB = 28 + nFine * 14;

      const idx = (y * size + x) * 4;
      img.data[idx] = clamp(Math.round(soilR * (1 - mossAmt) + mossR * mossAmt), 0, 255);
      img.data[idx + 1] = clamp(Math.round(soilG * (1 - mossAmt) + mossG * mossAmt), 0, 255);
      img.data[idx + 2] = clamp(Math.round(soilB * (1 - mossAmt) + mossB * mossAmt), 0, 255);
      img.data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(5, 5);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;

  const normalMap = buildNormalTextureFromHeight(heightField, size, size, 2.2, true);
  normalMap.repeat.set(5, 5);

  return { map, normalMap };
}
