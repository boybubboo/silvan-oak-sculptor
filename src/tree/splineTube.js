import * as THREE from 'three';
import { clamp, fbm3D, smoothstep } from './noise.js';

const _tangent = new THREE.Vector3();
const _prevTangent = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _binormal = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _radialDir = new THREE.Vector3();
const _pos = new THREE.Vector3();

/**
 * Builds an organic, gnarled, fluted, helically-twisted wood mesh along a 3D CatmullRom spline.
 * Uses Parallel Transport (Rotation Minimizing) frames so wildly twisting oak boughs never pinch.
 */
export function buildGnarledSplineTube({
  curve,
  tubularSegments = 28,
  radialSegments = 12,
  radiusStart = 0.5,
  radiusEnd = 0.15,
  taperPower = 0.85,
  collarFlare = 0.35,
  collarLength = 0.22,
  fluteCount = 0,
  fluteDepth = 0,
  fluteDecay = 2.4,
  flutePhase = 0,
  helicalTwist = 0.8,
  barkNoiseAmp = 0.11,
  barkNoiseFreq = 1.6,
  gnarlRibAmp = 0.06,
  ovalGravitySquash = 0,
  burls = [],
  seedOffset = 0,
  uvScaleV = 0.55,
  uvScaleU = 1.0,
  aoBase = 0.78,
  aoTip = 0.98,
  deadwoodTint = false,
  capTip = true,
  capBase = false,
  radiusModFn = null
}) {
  const rings = tubularSegments + 1;
  const cols = radialSegments + 1;

  // Precompute center points, arc lengths, and parallel-transport frames
  const centers = new Array(rings);
  const tangents = new Array(rings);
  const normals = new Array(rings);
  const binormals = new Array(rings);
  const arcLengths = new Float32Array(rings);

  let totalLen = 0;
  for (let i = 0; i < rings; i++) {
    const t = i / tubularSegments;
    const c = curve.getPoint(t);
    centers[i] = c;
    if (i > 0) {
      totalLen += c.distanceTo(centers[i - 1]);
    }
    arcLengths[i] = totalLen;

    const tan = curve.getTangent(t).normalize();
    tangents[i] = tan;

    if (i === 0) {
      // Pick stable orthogonal initial normal
      const ref = Math.abs(tan.x) < 0.82 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 0, 1);
      _normal.crossVectors(tan, ref).normalize();
      normals[0] = _normal.clone();
      binormals[0] = new THREE.Vector3().crossVectors(tan, normals[0]).normalize();
    } else {
      _prevTangent.copy(tangents[i - 1]);
      _tangent.copy(tan);
      const dot = clamp(_prevTangent.dot(_tangent), -1, 1);
      if (dot > 0.99999) {
        normals[i] = normals[i - 1].clone();
      } else {
        _quat.setFromUnitVectors(_prevTangent, _tangent);
        normals[i] = normals[i - 1].clone().applyQuaternion(_quat);
        // Re-orthogonalize against current tangent to prevent numerical drift
        normals[i].addScaledVector(_tangent, -normals[i].dot(_tangent)).normalize();
      }
      binormals[i] = new THREE.Vector3().crossVectors(_tangent, normals[i]).normalize();
    }
  }

  const tipVertexCount = capTip ? 1 : 0;
  const baseVertexCount = capBase ? 1 : 0;
  const vertCount = rings * cols + tipVertexCount + baseVertexCount;

  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);

  const avgCircumference = Math.PI * (radiusStart + radiusEnd);
  const uRepeats = Math.max(1, Math.round((avgCircumference * 0.42) * uvScaleU));

  let vPtr = 0;
  let uvPtr = 0;
  let cPtr = 0;

  for (let i = 0; i < rings; i++) {
    const t = i / tubularSegments;
    const center = centers[i];
    const N = normals[i];
    const B = binormals[i];
    const T = tangents[i];

    // Base taper curve with smooth non-linear organic swelling
    let rBase = radiusEnd + (radiusStart - radiusEnd) * Math.pow(1 - t, taperPower);

    // Collar / root flare near t=0
    if (collarFlare > 0 && t < collarLength) {
      const k = 1 - t / collarLength;
      rBase *= 1 + collarFlare * k * k * (1.25 - 0.25 * k);
    }

    // Optional external radius modifier (e.g. trunk waist, branch elbow swell)
    if (radiusModFn) {
      rBase *= radiusModFn(t, center);
    }

    // Subtle organic wave along limb length
    const lengthWave = 1 + 0.065 * Math.sin(t * Math.PI * 3.5 + seedOffset * 2.1);
    rBase *= lengthWave;

    // Helical twist angle accumulated along spline
    const twistAngle = t * helicalTwist * Math.PI * 2 + 0.22 * Math.sin(t * 5.0 + seedOffset);

    // Horizontal gravity ovalization (heavy oak boughs become subtly taller-oval like real reaction wood)
    const horizontality = 1 - Math.abs(T.y);
    const ovalFactor = ovalGravitySquash * horizontality;

    const fluteFade = fluteCount > 0 ? Math.pow(1 - t, fluteDecay) : 0;

    // Vertical UV based on physical arc length so bark grain scale stays consistent across branches
    const vCoord = arcLengths[i] * uvScaleV;

    for (let j = 0; j < cols; j++) {
      // Wrap exact seam at j === radialSegments so seam vertices coincide
      const frac = j === radialSegments ? 0 : j / radialSegments;
      const theta = frac * Math.PI * 2;
      const twistedTheta = theta + twistAngle;

      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);

      // Base radial unit vector in parallel-transport frame
      _radialDir.set(
        N.x * cosT + B.x * sinT,
        N.y * cosT + B.y * sinT,
        N.z * cosT + B.z * sinT
      );

      let localR = rBase;
      let creviceMask = 0; // 0 = ridge/outer, 1 = deep flute valley

      // 1. Deep buttress root fluting (broad rounded lobes + deep recessed valleys)
      if (fluteFade > 0.002 && fluteDepth > 0) {
        const primaryWave = Math.cos(fluteCount * twistedTheta + flutePhase);
        const harmonicA = 0.42 * Math.cos((fluteCount - 2) * twistedTheta - flutePhase * 0.65);
        const harmonicB = 0.22 * Math.sin((fluteCount + 3) * twistedTheta + flutePhase * 1.3);
        const combined = clamp((primaryWave + harmonicA + harmonicB) / 1.64, -1, 1);

        // Shape into distinct gnarled ridges and indented hollows
        const ridge = combined > 0 ? Math.pow(combined, 0.85) : -Math.pow(-combined, 1.15) * 0.82;
        localR *= 1 + fluteDepth * fluteFade * ridge;

        if (combined < 0) {
          creviceMask = Math.max(creviceMask, -combined * fluteFade);
        }
      }

      // 2. Spiral gnarl ribs along limbs (twisting wood sinews)
      if (gnarlRibAmp > 0) {
        const rib =
          Math.sin(3 * twistedTheta + t * 4.5 + seedOffset) * 0.65 +
          Math.cos(5 * twistedTheta - t * 3.0 + seedOffset * 1.7) * 0.35;
        localR *= 1 + gnarlRibAmp * rib * (1 - 0.55 * t);
        if (rib < -0.25) {
          creviceMask = Math.max(creviceMask, (-rib - 0.25) * 0.5);
        }
      }

      // 3. Reaction-wood vertical ovalization on sweeping heavy boughs
      if (ovalFactor > 0.01) {
        const verticalAlign = Math.abs(_radialDir.y);
        localR *= 1 + ovalFactor * (verticalAlign - 0.5) * 0.34;
      }

      // 4. World-space 3D FBM woody roughness & organic asymmetry
      _pos.copy(center).addScaledVector(_radialDir, localR);
      if (barkNoiseAmp > 0) {
        const n = fbm3D(
          _pos.x * barkNoiseFreq + seedOffset * 13.7,
          _pos.y * barkNoiseFreq * 0.85,
          _pos.z * barkNoiseFreq - seedOffset * 7.3,
          2
        );
        localR *= 1 + barkNoiseAmp * n;
        if (n < 0) {
          creviceMask = Math.max(creviceMask, -n * 0.45);
        }
      }

      // 5. Localized ancient burls & gnarly knots
      if (burls && burls.length > 0) {
        for (let b = 0; b < burls.length; b++) {
          const burl = burls[b];
          const dx = _pos.x - burl.pos.x;
          const dy = _pos.y - burl.pos.y;
          const dz = _pos.z - burl.pos.z;
          const dist2 = dx * dx + dy * dy + dz * dz;
          const r2 = burl.radius * burl.radius;
          if (dist2 < r2 * 2.6) {
            const falloff = Math.exp(-dist2 / (r2 * 0.55));
            const knotRipple =
              0.78 +
              0.35 *
                fbm3D(
                  _pos.x * 4.5 + b * 5.1,
                  _pos.y * 4.5,
                  _pos.z * 4.5 - b * 3.7,
                  2
                );
            localR += burl.strength * falloff * knotRipple;
            creviceMask = Math.max(creviceMask, falloff * 0.28);
          }
        }
      }

      localR = Math.max(localR, 0.008);
      _pos.copy(center).addScaledVector(_radialDir, localR);

      positions[vPtr++] = _pos.x;
      positions[vPtr++] = _pos.y;
      positions[vPtr++] = _pos.z;

      // Twist UV horizontally along with helical grain so bark fissures literally spiral!
      const uCoord = (j / radialSegments) * uRepeats + (twistAngle / (Math.PI * 2)) * uRepeats * 0.42;
      uvs[uvPtr++] = uCoord;
      uvs[uvPtr++] = vCoord;

      // Baked vertex AO + subtle wood aging tint
      const tAo = aoBase + (aoTip - aoBase) * smoothstep(0.0, 0.45, t);
      const valleyDarken = 1 - clamp(creviceMask, 0, 1) * 0.42;
      const shade = clamp(tAo * valleyDarken, 0.34, 1.06);

      if (deadwoodTint) {
        // Silvery weathered ancient snag tips
        const silver = smoothstep(0.25, 0.9, t);
        colors[cPtr++] = shade * (0.94 + 0.16 * silver);
        colors[cPtr++] = shade * (0.91 + 0.18 * silver);
        colors[cPtr++] = shade * (0.87 + 0.21 * silver);
      } else {
        // Deep rich oak umber with slightly darker soil-damp base
        const baseDamp = 0.84 + 0.16 * smoothstep(0.0, 1.8, _pos.y);
        colors[cPtr++] = shade * baseDamp;
        colors[cPtr++] = shade * baseDamp * 0.985;
        colors[cPtr++] = shade * baseDamp * 0.96;
      }
    }
  }

  // Build triangle index list
  const quadCount = tubularSegments * radialSegments;
  const tipTriCount = capTip ? radialSegments : 0;
  const baseTriCount = capBase ? radialSegments : 0;
  const indices = new Uint32Array((quadCount * 2 + tipTriCount + baseTriCount) * 3);
  let idxPtr = 0;

  for (let i = 0; i < tubularSegments; i++) {
    const rowA = i * cols;
    const rowB = (i + 1) * cols;
    for (let j = 0; j < radialSegments; j++) {
      const a = rowA + j;
      const b = rowB + j;
      const c = rowB + j + 1;
      const d = rowA + j + 1;

      indices[idxPtr++] = a;
      indices[idxPtr++] = d;
      indices[idxPtr++] = b;

      indices[idxPtr++] = d;
      indices[idxPtr++] = c;
      indices[idxPtr++] = b;
    }
  }

  let extraIndex = rings * cols;

  if (capTip) {
    const tipCenter = centers[rings - 1].clone().addScaledVector(tangents[rings - 1], radiusEnd * 0.75);
    positions[vPtr++] = tipCenter.x;
    positions[vPtr++] = tipCenter.y;
    positions[vPtr++] = tipCenter.z;
    uvs[uvPtr++] = 0.5;
    uvs[uvPtr++] = arcLengths[rings - 1] * uvScaleV + 0.05;
    colors[cPtr++] = deadwoodTint ? 1.0 : 0.85;
    colors[cPtr++] = deadwoodTint ? 0.98 : 0.82;
    colors[cPtr++] = deadwoodTint ? 0.95 : 0.78;

    const lastRow = (rings - 1) * cols;
    for (let j = 0; j < radialSegments; j++) {
      indices[idxPtr++] = lastRow + j;
      indices[idxPtr++] = lastRow + j + 1;
      indices[idxPtr++] = extraIndex;
    }
    extraIndex++;
  }

  if (capBase) {
    const baseCenter = centers[0];
    positions[vPtr++] = baseCenter.x;
    positions[vPtr++] = baseCenter.y;
    positions[vPtr++] = baseCenter.z;
    uvs[uvPtr++] = 0.5;
    uvs[uvPtr++] = 0;
    colors[cPtr++] = 0.65;
    colors[cPtr++] = 0.63;
    colors[cPtr++] = 0.6;

    for (let j = 0; j < radialSegments; j++) {
      indices[idxPtr++] = j + 1;
      indices[idxPtr++] = j;
      indices[idxPtr++] = extraIndex;
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  geometry.computeVertexNormals();

  // Weld wrap-around seam normals (j === 0 and j === radialSegments) for seamless lighting
  const normAttr = geometry.attributes.normal;
  for (let i = 0; i < rings; i++) {
    const i0 = i * cols;
    const iLast = i0 + radialSegments;
    const nx = normAttr.getX(i0) + normAttr.getX(iLast);
    const ny = normAttr.getY(i0) + normAttr.getY(iLast);
    const nz = normAttr.getZ(i0) + normAttr.getZ(iLast);
    const len = Math.hypot(nx, ny, nz) || 1;
    normAttr.setXYZ(i0, nx / len, ny / len, nz / len);
    normAttr.setXYZ(iLast, nx / len, ny / len, nz / len);
  }
  normAttr.needsUpdate = true;

  return geometry;
}
