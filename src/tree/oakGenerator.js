import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, createRNG, fbm3D, getKnollHeight, lerp, randRange } from './noise.js';
import { buildGnarledSplineTube } from './splineTube.js';

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

/**
 * Generates an editable, multi-layered spline skeleton for an ancient gnarled oak.
 * Every primary spline (trunk, hero boughs, buttress roots, burls) can be interactively
 * sculpted or layered upon while preserving coherent child limbs and foliage clusters.
 */
export function createOakSkeleton(params) {
  const rng = createRNG(params.seed);
  const age = params.age;
  const gnarl = params.gnarl;
  const spread = params.spread;
  const droop = params.droop;
  const rootFlare = params.rootFlare;

  const baseY = getKnollHeight(0, 0);
  const trunkHeight = (4.15 + randRange(rng, -0.35, 0.55)) * (0.78 + 0.28 * age);
  const trunkBaseRadius = (0.76 + randRange(rng, -0.06, 0.09)) * (0.58 + 0.48 * age);
  const trunkTopRadius = trunkBaseRadius * (0.46 + randRange(rng, -0.04, 0.05));

  // Global wind/lean direction for characterful asymmetry
  const leanAngle = randRange(rng, 0, Math.PI * 2);
  const leanStrength = (0.35 + randRange(rng, 0.1, 0.55)) * gnarl;
  const leanDirX = Math.cos(leanAngle);
  const leanDirZ = Math.sin(leanAngle);

  // LAYER 1: Hero Trunk Spline (5 sculptable control points)
  const trunkPoints = [];
  const trunkSteps = 5;
  for (let i = 0; i < trunkSteps; i++) {
    const t = i / (trunkSteps - 1);
    const y = baseY - 0.35 + t * (trunkHeight + 0.35);
    const sCurve = Math.sin(t * Math.PI * 1.35) * 0.42 * gnarl;
    const perpX = -leanDirZ;
    const perpZ = leanDirX;
    const jitterX = i === 0 ? 0 : randRange(rng, -0.22, 0.22) * gnarl * t;
    const jitterZ = i === 0 ? 0 : randRange(rng, -0.22, 0.22) * gnarl * t;
    const x = leanDirX * leanStrength * Math.pow(t, 1.35) + perpX * sCurve + jitterX;
    const z = leanDirZ * leanStrength * Math.pow(t, 1.35) + perpZ * sCurve + jitterZ;
    trunkPoints.push(new THREE.Vector3(x, y, z));
  }

  const trunkCurve = new THREE.CatmullRomCurve3(trunkPoints, false, 'centripetal', 0.5);
  const fluteCount = Math.round(5 + clamp(rootFlare * 2.2, 1, 4));
  const flutePhase = randRange(rng, 0, Math.PI * 2);

  // LAYER 0: Anchoring Buttress Surface Roots (aligned with trunk flutes!)
  const roots = [];
  const rootCount = Math.max(5, Math.min(9, Math.round(5 + rootFlare * 2.4)));
  for (let r = 0; r < rootCount; r++) {
    const baseAngle = (r / rootCount) * Math.PI * 2 + flutePhase / Math.max(fluteCount, 1) + randRange(rng, -0.24, 0.24);
    roots.push(generateSingleRoot(r, baseAngle, trunkCurve, trunkBaseRadius, rootFlare, gnarl, rng));
  }

  // LAYER 2: Primary Hero Boughs (sweeping, crooked, gravity-weighed oak limbs)
  const boughs = [];
  const boughCount = Math.round(params.boughCount);
  const goldenAngle = 2.399963229728653;
  const startAzimuth = randRange(rng, 0, Math.PI * 2);

  for (let b = 0; b < boughCount; b++) {
    // Distribute around trunk with natural height staggering (lower wide limbs + upper cathedral arches)
    const frac = b / Math.max(1, boughCount - 1);
    const attachT = lerp(0.56, 0.98, Math.pow(frac, 0.85));
    const azimuth = startAzimuth + b * goldenAngle + randRange(rng, -0.32, 0.32);
    const isCrownLeader = b === boughCount - 1 || (boughCount >= 6 && b === boughCount - 2);
    boughs.push(
      generateSingleBough(
        b,
        attachT,
        azimuth,
        isCrownLeader,
        trunkCurve,
        trunkBaseRadius,
        trunkTopRadius,
        params,
        rng
      )
    );
  }

  // Ancient Burls & Knot Swellings layered onto the trunk & lower boughs
  const burls = [];
  const burlCount = Math.round(2 + gnarl * 2.4);
  for (let k = 0; k < burlCount; k++) {
    const t = randRange(rng, 0.16, 0.86);
    const pt = trunkCurve.getPoint(t);
    const ang = randRange(rng, 0, Math.PI * 2);
    const localR = lerp(trunkBaseRadius, trunkTopRadius, t);
    const pos = new THREE.Vector3(
      pt.x + Math.cos(ang) * localR * 0.82,
      pt.y,
      pt.z + Math.sin(ang) * localR * 0.82
    );
    burls.push({
      id: `burl-${k}`,
      attachType: 'trunk',
      attachT: t,
      angle: ang,
      pos,
      radius: localR * randRange(rng, 0.38, 0.65),
      strength: localR * randRange(rng, 0.22, 0.42) * (0.65 + 0.45 * gnarl)
    });
  }

  return {
    seed: params.seed,
    trunk: {
      points: trunkPoints,
      baseRadius: trunkBaseRadius,
      topRadius: trunkTopRadius,
      fluteCount,
      flutePhase
    },
    roots,
    boughs,
    burls,
    nextRootId: roots.length,
    nextBoughId: boughs.length,
    nextBurlId: burls.length
  };
}

function generateSingleRoot(idNum, angle, trunkCurve, trunkBaseRadius, rootFlare, gnarl, rng) {
  const attachT = randRange(rng, 0.12, 0.28);
  const origin = trunkCurve.getPoint(attachT);
  const dirX = Math.cos(angle);
  const dirZ = Math.sin(angle);
  const perpX = -dirZ;
  const perpZ = dirX;

  const rootReach = trunkBaseRadius * (2.5 + rootFlare * 1.9 + randRange(rng, -0.35, 0.85));
  const rootRadius = trunkBaseRadius * randRange(rng, 0.28, 0.42) * (0.7 + 0.32 * rootFlare);

  const points = [];
  // Point 0 tucked deep inside trunk core for seamless organic emergence
  points.push(
    new THREE.Vector3(
      origin.x + dirX * trunkBaseRadius * 0.34,
      origin.y + randRange(rng, 0.05, 0.28),
      origin.z + dirZ * trunkBaseRadius * 0.34
    )
  );

  // Point 1: bulging buttress knee sweeping down from trunk
  const d1 = trunkBaseRadius * (1.05 + 0.38 * rootFlare);
  const s1 = randRange(rng, -0.22, 0.22) * gnarl;
  const x1 = origin.x + dirX * d1 + perpX * s1;
  const z1 = origin.z + dirZ * d1 + perpZ * s1;
  const g1 = getKnollHeight(x1, z1);
  points.push(new THREE.Vector3(x1, g1 + rootRadius * randRange(rng, 0.85, 1.45), z1));

  // Point 2: gnarly exposed surface knuckle snaking over mossy earth
  const d2 = rootReach * 0.56;
  const s2 = randRange(rng, -0.65, 0.65) * gnarl;
  const x2 = origin.x + dirX * d2 + perpX * s2;
  const z2 = origin.z + dirZ * d2 + perpZ * s2;
  const g2 = getKnollHeight(x2, z2);
  points.push(new THREE.Vector3(x2, g2 + rootRadius * randRange(rng, 0.25, 0.72), z2));

  // Point 3: undulating claw ridge gripping soil
  const d3 = rootReach * 0.84;
  const s3 = s2 * 0.7 + randRange(rng, -0.55, 0.55) * gnarl;
  const x3 = origin.x + dirX * d3 + perpX * s3;
  const z3 = origin.z + dirZ * d3 + perpZ * s3;
  const g3 = getKnollHeight(x3, z3);
  points.push(new THREE.Vector3(x3, g3 + rootRadius * randRange(rng, -0.05, 0.32), z3));

  // Point 4: plunging tip anchored beneath soil
  const d4 = rootReach * 1.06;
  const s4 = s3 + randRange(rng, -0.4, 0.4) * gnarl;
  const x4 = origin.x + dirX * d4 + perpX * s4;
  const z4 = origin.z + dirZ * d4 + perpZ * s4;
  const g4 = getKnollHeight(x4, z4);
  points.push(new THREE.Vector3(x4, g4 - 0.28, z4));

  return {
    id: `root-${idNum}`,
    attachT,
    angle,
    baseRadius: rootRadius,
    seed: Math.floor(rng() * 1000000),
    points
  };
}

function generateSingleBough(
  idNum,
  attachT,
  azimuth,
  isCrownLeader,
  trunkCurve,
  trunkBaseRadius,
  trunkTopRadius,
  params,
  rng
) {
  const gnarl = params.gnarl;
  const spread = params.spread;
  const droop = params.droop;
  const age = params.age;

  const origin = trunkCurve.getPoint(attachT);
  const trunkRadiusAtAttach = lerp(trunkBaseRadius, trunkTopRadius, attachT);

  const dirX = Math.cos(azimuth);
  const dirZ = Math.sin(azimuth);
  const perpX = -dirZ;
  const perpZ = dirX;

  // Lower boughs stretch wide horizontally; upper crown leaders rise higher
  const baseLength =
    (isCrownLeader ? 4.4 : lerp(5.7, 4.7, attachT)) *
    (0.76 + 0.28 * age) *
    (0.72 + 0.32 * spread) *
    randRange(rng, 0.86, 1.16);

  const baseRadius =
    trunkRadiusAtAttach *
    (isCrownLeader ? randRange(rng, 0.56, 0.68) : randRange(rng, 0.42, 0.58));

  // Elevation profile: oaks emerge upward-outward, dip in mid-span under weight, curl upward at tips
  const startPitch = isCrownLeader
    ? randRange(rng, 0.62, 0.92)
    : lerp(0.22, 0.65, attachT) + randRange(rng, -0.1, 0.14);

  const points = [];
  // Control point 0: embedded inside trunk center so collar emerges organically
  points.push(origin.clone());

  const numPts = 4; // 4 additional control points along bough
  let cur = origin.clone();
  let curAz = azimuth;
  let curPitch = startPitch;

  for (let i = 1; i <= numPts; i++) {
    const frac = i / numPts;
    const segLen = (baseLength / numPts) * (i === 1 ? 0.92 : 1.03);

    // Gnarled sympodial oak kink in azimuth and pitch
    curAz += randRange(rng, -0.52, 0.52) * gnarl * (i === 1 ? 0.55 : 1.0);

    // Gravity pulls mid-span down, phototropism curls outer tips gently back toward sky
    const gravityPull = droop * (frac < 0.72 ? 0.48 : -0.12);
    const skyLift = isCrownLeader ? 0.14 : frac > 0.65 ? 0.22 : 0.0;
    curPitch = clamp(
      curPitch - gravityPull + skyLift + randRange(rng, -0.28, 0.3) * gnarl,
      -0.48,
      1.18
    );

    const cosP = Math.cos(curPitch);
    const sinP = Math.sin(curPitch);
    const stepX = Math.cos(curAz) * cosP * segLen;
    const stepY = sinP * segLen;
    const stepZ = Math.sin(curAz) * cosP * segLen;

    // Slight lateral elbow offset for dramatic ancient bends
    const elbowJitter = randRange(rng, -0.35, 0.35) * gnarl * frac;
    cur = new THREE.Vector3(
      cur.x + stepX + perpX * elbowJitter * 0.4,
      Math.max(getKnollHeight(cur.x + stepX, cur.z + stepZ) + 1.15, cur.y + stepY),
      cur.z + stepZ + perpZ * elbowJitter * 0.4
    );
    points.push(cur);
  }

  return {
    id: `bough-${idNum}`,
    attachT,
    azimuth,
    isCrownLeader,
    baseRadius,
    seed: Math.floor(rng() * 1000000),
    points
  };
}

/**
 * Interactive Layering: Graft an additional hero primary bough onto the existing oak skeleton.
 */
export function layerNewBough(skeleton, params) {
  const rng = createRNG(skeleton.seed + skeleton.nextBoughId * 7919 + 137);
  const trunkCurve = new THREE.CatmullRomCurve3(skeleton.trunk.points, false, 'centripetal', 0.5);

  // Find the widest angular gap among existing boughs so the new limb fills the silhouette artistically
  const existingAngles = skeleton.boughs.map((b) => ((b.azimuth % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2));
  existingAngles.sort((a, b) => a - b);
  let bestAngle = randRange(rng, 0, Math.PI * 2);
  let maxGap = 0;
  for (let i = 0; i < existingAngles.length; i++) {
    const a = existingAngles[i];
    const next = i === existingAngles.length - 1 ? existingAngles[0] + Math.PI * 2 : existingAngles[i + 1];
    const gap = next - a;
    if (gap > maxGap) {
      maxGap = gap;
      bestAngle = a + gap * 0.5;
    }
  }

  const attachT = randRange(rng, 0.58, 0.92);
  const bough = generateSingleBough(
    skeleton.nextBoughId++,
    attachT,
    bestAngle,
    false,
    trunkCurve,
    skeleton.trunk.baseRadius,
    skeleton.trunk.topRadius,
    params,
    rng
  );
  skeleton.boughs.push(bough);
  return bough;
}

/**
 * Interactive Layering: Add another gnarled surface buttress root anchored into the mossy earth.
 */
export function layerNewRoot(skeleton, params) {
  const rng = createRNG(skeleton.seed + skeleton.nextRootId * 6151 + 29);
  const trunkCurve = new THREE.CatmullRomCurve3(skeleton.trunk.points, false, 'centripetal', 0.5);
  const angle = randRange(rng, 0, Math.PI * 2);
  const root = generateSingleRoot(
    skeleton.nextRootId++,
    angle,
    trunkCurve,
    skeleton.trunk.baseRadius,
    params.rootFlare,
    params.gnarl,
    rng
  );
  skeleton.roots.push(root);
  return root;
}

/**
 * Interactive Layering: Add an ancient gnarled knot/burl onto the trunk.
 */
export function layerNewBurl(skeleton, params) {
  const rng = createRNG(skeleton.seed + skeleton.nextBurlId * 4217 + 83);
  const trunkCurve = new THREE.CatmullRomCurve3(skeleton.trunk.points, false, 'centripetal', 0.5);
  const t = randRange(rng, 0.14, 0.85);
  const pt = trunkCurve.getPoint(t);
  const ang = randRange(rng, 0, Math.PI * 2);
  const localR = lerp(skeleton.trunk.baseRadius, skeleton.trunk.topRadius, t);
  const burl = {
    id: `burl-${skeleton.nextBurlId++}`,
    attachType: 'trunk',
    attachT: t,
    angle: ang,
    pos: new THREE.Vector3(
      pt.x + Math.cos(ang) * localR * 0.84,
      pt.y,
      pt.z + Math.sin(ang) * localR * 0.84
    ),
    radius: localR * randRange(rng, 0.42, 0.72),
    strength: localR * randRange(rng, 0.28, 0.48) * (0.7 + 0.4 * params.gnarl)
  };
  skeleton.burls.push(burl);
  return burl;
}

/**
 * Moves a sculptable control point and keeps child attachments coherent.
 */
export function moveSkeletonHandle(skeleton, handle, newPos) {
  if (handle.kind === 'trunk') {
    const oldCurve = new THREE.CatmullRomCurve3(skeleton.trunk.points, false, 'centripetal', 0.5);
    const oldBoughOrigins = skeleton.boughs.map((b) => oldCurve.getPoint(b.attachT));
    const oldRootOrigins = skeleton.roots.map((r) => oldCurve.getPoint(r.attachT));

    skeleton.trunk.points[handle.pointIndex].copy(newPos);

    const newCurve = new THREE.CatmullRomCurve3(skeleton.trunk.points, false, 'centripetal', 0.5);

    // Carry attached boughs smoothly with the sculpted trunk spine
    skeleton.boughs.forEach((bough, idx) => {
      const newOrigin = newCurve.getPoint(bough.attachT);
      const delta = newOrigin.clone().sub(oldBoughOrigins[idx]);
      for (let i = 0; i < bough.points.length; i++) {
        bough.points[i].add(delta);
      }
    });

    // Keep root origins anchored to lower trunk
    skeleton.roots.forEach((root, idx) => {
      const newOrigin = newCurve.getPoint(root.attachT);
      const delta = newOrigin.clone().sub(oldRootOrigins[idx]);
      root.points[0].add(delta);
      root.points[1].addScaledVector(delta, 0.55);
    });

    // Keep burls riding on trunk surface
    skeleton.burls.forEach((burl) => {
      const pt = newCurve.getPoint(burl.attachT);
      const localR = lerp(skeleton.trunk.baseRadius, skeleton.trunk.topRadius, burl.attachT);
      burl.pos.set(
        pt.x + Math.cos(burl.angle) * localR * 0.82,
        pt.y,
        pt.z + Math.sin(burl.angle) * localR * 0.82
      );
    });
  } else if (handle.kind === 'bough') {
    const bough = skeleton.boughs.find((b) => b.id === handle.parentId);
    if (bough && handle.pointIndex > 0) {
      const delta = newPos.clone().sub(bough.points[handle.pointIndex]);
      bough.points[handle.pointIndex].copy(newPos);
      // Softly propagate part of the drag to downstream points so dragging a mid-elbow feels like sculpting living wood
      for (let i = handle.pointIndex + 1; i < bough.points.length; i++) {
        const weight = 0.65 * Math.pow(0.75, i - handle.pointIndex - 1);
        bough.points[i].addScaledVector(delta, weight);
      }
    }
  } else if (handle.kind === 'root') {
    const root = skeleton.roots.find((r) => r.id === handle.parentId);
    if (root && handle.pointIndex > 0) {
      // Keep sculpted roots near or above soil knoll
      const minSoil = getKnollHeight(newPos.x, newPos.z) - 0.15;
      newPos.y = Math.max(newPos.y, minSoil);
      root.points[handle.pointIndex].copy(newPos);
    }
  }
}

/**
 * Serializes skeleton + params for sharing or undo history.
 */
export function cloneSkeleton(skeleton) {
  return {
    seed: skeleton.seed,
    trunk: {
      ...skeleton.trunk,
      points: skeleton.trunk.points.map((p) => p.clone())
    },
    roots: skeleton.roots.map((r) => ({
      ...r,
      points: r.points.map((p) => p.clone())
    })),
    boughs: skeleton.boughs.map((b) => ({
      ...b,
      points: b.points.map((p) => p.clone())
    })),
    burls: skeleton.burls.map((k) => ({
      ...k,
      pos: k.pos.clone()
    })),
    nextRootId: skeleton.nextRootId,
    nextBoughId: skeleton.nextBoughId,
    nextBurlId: skeleton.nextBurlId
  };
}

/**
 * Builds the full layered wood BufferGeometry, foliage cluster anchors, and interactive sculpt handles.
 */
export function buildOakGeometry(skeleton, params) {
  const parts = [];
  const foliageClusters = []; // Each cluster: { center, radius, anchors: [{ pos, dir, scale }] }
  const handles = [];
  const guideCurves = [];

  const gnarl = params.gnarl;
  const twist = params.twist;
  const rootFlare = params.rootFlare;
  const droop = params.droop;
  const deadwood = params.deadwood;

  // =========================================================================
  // 1. HERO TRUNK
  // =========================================================================
  const trunkCurve = new THREE.CatmullRomCurve3(skeleton.trunk.points, false, 'centripetal', 0.5);
  guideCurves.push({ kind: 'trunk', curve: trunkCurve });

  skeleton.trunk.points.forEach((pt, idx) => {
    if (idx >= 1) {
      handles.push({
        id: `trunk-${idx}`,
        kind: 'trunk',
        parentId: 'trunk',
        pointIndex: idx,
        position: pt.clone()
      });
    }
  });

  parts.push(
    buildGnarledSplineTube({
      curve: trunkCurve,
      tubularSegments: 36,
      radialSegments: 22,
      radiusStart: skeleton.trunk.baseRadius,
      radiusEnd: skeleton.trunk.topRadius,
      taperPower: 0.78,
      collarFlare: 0.42 * rootFlare,
      collarLength: 0.34,
      fluteCount: skeleton.trunk.fluteCount,
      fluteDepth: 0.24 * rootFlare,
      fluteDecay: 1.9,
      flutePhase: skeleton.trunk.flutePhase,
      helicalTwist: 0.55 * twist,
      barkNoiseAmp: 0.1 + 0.05 * gnarl,
      barkNoiseFreq: 1.45,
      gnarlRibAmp: 0.075 * gnarl,
      burls: skeleton.burls,
      seedOffset: skeleton.seed * 0.001,
      uvScaleV: 0.52,
      uvScaleU: 1.15,
      aoBase: 0.72,
      aoTip: 0.96,
      capTip: true,
      capBase: false,
      radiusModFn: (t) => {
        // Classic ancient oak waist slight narrow + muscular upper crown swelling before primary fork
        const crownSwell = Math.exp(-Math.pow((t - 0.84) / 0.18, 2)) * 0.14;
        return 1 + crownSwell;
      }
    })
  );

  // =========================================================================
  // 2. LAYERED SURFACE BUTTRESS ROOTS + SECONDARY ROOT TENDRILS
  // =========================================================================
  for (let r = 0; r < skeleton.roots.length; r++) {
    const root = skeleton.roots[r];
    const rRng = createRNG(root.seed);
    const rootCurve = new THREE.CatmullRomCurve3(root.points, false, 'centripetal', 0.5);
    guideCurves.push({ kind: 'root', curve: rootCurve });

    // Expose mid-knuckle handles on roots for sculpting
    handles.push({
      id: `${root.id}-pt2`,
      kind: 'root',
      parentId: root.id,
      pointIndex: 2,
      position: root.points[2].clone()
    });

    parts.push(
      buildGnarledSplineTube({
        curve: rootCurve,
        tubularSegments: 18,
        radialSegments: 10,
        radiusStart: root.baseRadius,
        radiusEnd: root.baseRadius * 0.14,
        taperPower: 0.88,
        collarFlare: 0.48,
        collarLength: 0.25,
        fluteCount: 3,
        fluteDepth: 0.14,
        fluteDecay: 1.8,
        flutePhase: r * 1.4,
        helicalTwist: 0.42 * twist,
        barkNoiseAmp: 0.13,
        barkNoiseFreq: 1.85,
        gnarlRibAmp: 0.08 * gnarl,
        ovalGravitySquash: 0.55,
        seedOffset: r * 7.3 + 1.1,
        uvScaleV: 0.65,
        aoBase: 0.68,
        aoTip: 0.78,
        capTip: true
      })
    );

    // Forked secondary root tendrils snaking outward into the knoll
    const forkCount = rRng() > 0.35 ? 2 : 1;
    for (let f = 0; f < forkCount; f++) {
      const ft = randRange(rRng, 0.34, 0.68);
      const startPt = rootCurve.getPoint(ft);
      const tangent = rootCurve.getTangent(ft);
      const forkSign = f % 2 === 0 ? 1 : -1;
      const baseDir = new THREE.Vector2(tangent.x, tangent.z).normalize();
      const rot = forkSign * randRange(rRng, 0.48, 0.95);
      const cosR = Math.cos(rot);
      const sinR = Math.sin(rot);
      const fx = baseDir.x * cosR - baseDir.y * sinR;
      const fz = baseDir.x * sinR + baseDir.y * cosR;
      const len = root.baseRadius * randRange(rRng, 3.6, 5.8);

      const p1x = startPt.x + fx * len * 0.48;
      const p1z = startPt.z + fz * len * 0.48;
      const p2x = startPt.x + fx * len + randRange(rRng, -0.3, 0.3);
      const p2z = startPt.z + fz * len + randRange(rRng, -0.3, 0.3);

      const forkCurve = new THREE.CatmullRomCurve3(
        [
          startPt.clone(),
          new THREE.Vector3(p1x, getKnollHeight(p1x, p1z) + root.baseRadius * 0.16, p1z),
          new THREE.Vector3(p2x, getKnollHeight(p2x, p2z) - 0.18, p2z)
        ],
        false,
        'centripetal',
        0.5
      );

      parts.push(
        buildGnarledSplineTube({
          curve: forkCurve,
          tubularSegments: 10,
          radialSegments: 7,
          radiusStart: root.baseRadius * lerp(0.54, 0.32, ft),
          radiusEnd: 0.032,
          taperPower: 0.95,
          collarFlare: 0.32,
          collarLength: 0.28,
          helicalTwist: 0.28 * twist,
          barkNoiseAmp: 0.12,
          barkNoiseFreq: 2.2,
          gnarlRibAmp: 0.05,
          seedOffset: r * 19 + f * 5,
          uvScaleV: 0.85,
          aoBase: 0.66,
          aoTip: 0.72,
          capTip: true
        })
      );
    }
  }

  // =========================================================================
  // 3. PRIMARY HERO BOUGHS + LAYERED SECONDARY LIMBS + CROOKED TWIGS
  // =========================================================================
  for (let b = 0; b < skeleton.boughs.length; b++) {
    const bough = skeleton.boughs[b];
    const bRng = createRNG(bough.seed);
    const boughCurve = new THREE.CatmullRomCurve3(bough.points, false, 'centripetal', 0.5);
    guideCurves.push({ kind: 'bough', curve: boughCurve });

    // Expose mid & outer control points on each hero bough for tactile sculpting
    [2, 4].forEach((ptIdx) => {
      if (bough.points[ptIdx]) {
        handles.push({
          id: `${bough.id}-pt${ptIdx}`,
          kind: 'bough',
          parentId: bough.id,
          pointIndex: ptIdx,
          position: bough.points[ptIdx].clone()
        });
      }
    });

    // Build primary hero bough mesh
    const boughTipR = Math.max(0.055, bough.baseRadius * 0.21);
    parts.push(
      buildGnarledSplineTube({
        curve: boughCurve,
        tubularSegments: 22,
        radialSegments: 12,
        radiusStart: bough.baseRadius,
        radiusEnd: boughTipR,
        taperPower: 0.86,
        collarFlare: 0.44,
        collarLength: 0.2,
        fluteCount: 4,
        fluteDepth: 0.11,
        fluteDecay: 2.5,
        flutePhase: b * 2.1,
        helicalTwist: 0.68 * twist * (b % 2 === 0 ? 1 : -1),
        barkNoiseAmp: 0.11 + 0.04 * gnarl,
        barkNoiseFreq: 1.75,
        gnarlRibAmp: 0.075 * gnarl,
        ovalGravitySquash: 0.48,
        seedOffset: b * 11.7,
        uvScaleV: 0.62,
        aoBase: 0.74,
        aoTip: 0.98,
        capTip: true
      })
    );

    // Layer 3: Secondary crooked limbs growing along the primary bough
    const subCount = Math.round(4 + randRange(bRng, 0, 2.2));
    for (let s = 0; s < subCount; s++) {
      const st = lerp(0.24, 0.93, s / Math.max(1, subCount - 1)) + randRange(bRng, -0.04, 0.04);
      const tClamped = clamp(st, 0.22, 0.95);
      const sOrigin = boughCurve.getPoint(tClamped);
      const sTan = boughCurve.getTangent(tClamped).normalize();

      const parentR = lerp(bough.baseRadius, boughTipR, Math.pow(tClamped, 0.86));
      const isDeadSnag = s === 0 && bRng() < deadwood * 0.72;

      // Alternate left/right/upward in oak-characteristic wide crotch angles (45°-72°)
      const sideSign = s % 2 === 0 ? 1 : -1;
      const horizTan = new THREE.Vector3(sTan.x, 0, sTan.z);
      if (horizTan.lengthSq() < 0.001) horizTan.set(Math.cos(bough.azimuth), 0, Math.sin(bough.azimuth));
      horizTan.normalize();
      const sideVec = new THREE.Vector3(-horizTan.z * sideSign, 0, horizTan.x * sideSign);

      const spreadAngle = randRange(bRng, 0.55, 1.05);
      const subDir = horizTan
        .clone()
        .multiplyScalar(Math.cos(spreadAngle))
        .addScaledVector(sideVec, Math.sin(spreadAngle));

      const upwardBias = isDeadSnag
        ? randRange(bRng, -0.18, 0.35)
        : lerp(0.32, 0.62, tClamped) - droop * 0.22 + randRange(bRng, -0.14, 0.24);
      subDir.y = upwardBias;
      subDir.normalize();

      const subLen =
        (isDeadSnag ? randRange(bRng, 1.2, 2.2) : randRange(bRng, 2.0, 3.4)) *
        lerp(1.08, 0.66, tClamped) *
        (0.76 + 0.28 * params.spread);
      const subBaseR = parentR * randRange(bRng, 0.48, 0.66);
      const subTipR = isDeadSnag ? Math.max(0.025, subBaseR * 0.34) : Math.max(0.024, subBaseR * 0.24);

      // Sympodial gnarled zig-zag segments (3 bends along secondary limb)
      const subPts = [sOrigin.clone()];
      let curP = sOrigin.clone();
      let curD = subDir.clone();

      for (let k = 1; k <= 3; k++) {
        const segL = (subLen / 3) * randRange(bRng, 0.85, 1.15);
        // Crooked lateral & vertical elbow kink
        curD.x += randRange(bRng, -0.45, 0.45) * gnarl;
        curD.z += randRange(bRng, -0.45, 0.45) * gnarl;
        curD.y += (k === 3 && !isDeadSnag ? 0.26 : -droop * 0.22) + randRange(bRng, -0.26, 0.28) * gnarl;
        curD.normalize();

        curP = curP.clone().addScaledVector(curD, segL);
        // Keep limbs clear of ground
        const floorY = getKnollHeight(curP.x, curP.z) + 1.35;
        if (curP.y < floorY) curP.y = floorY;
        subPts.push(curP);
      }

      const subCurve = new THREE.CatmullRomCurve3(subPts, false, 'centripetal', 0.5);
      parts.push(
        buildGnarledSplineTube({
          curve: subCurve,
          tubularSegments: isDeadSnag ? 9 : 11,
          radialSegments: 7,
          radiusStart: subBaseR,
          radiusEnd: subTipR,
          taperPower: 0.92,
          collarFlare: 0.36,
          collarLength: 0.24,
          helicalTwist: 0.45 * twist,
          barkNoiseAmp: 0.1 + 0.04 * gnarl,
          barkNoiseFreq: 2.3,
          gnarlRibAmp: 0.05 * gnarl,
          seedOffset: b * 43 + s * 13,
          uvScaleV: 0.82,
          aoBase: 0.78,
          aoTip: 0.98,
          deadwoodTint: isDeadSnag,
          capTip: true
        })
      );

      if (isDeadSnag) {
        // Optional jagged forked splinter on deadwood snag
        if (bRng() < 0.65) {
          const spStart = subCurve.getPoint(0.55);
          const spDir = curD
            .clone()
            .add(new THREE.Vector3(randRange(bRng, -0.7, 0.7), randRange(bRng, 0.1, 0.6), randRange(bRng, -0.7, 0.7)))
            .normalize();
          const spCurve = new THREE.CatmullRomCurve3([
            spStart,
            spStart.clone().addScaledVector(spDir, 0.55),
            spStart.clone().addScaledVector(spDir, 1.05).add(new THREE.Vector3(0, 0.2, 0))
          ]);
          parts.push(
            buildGnarledSplineTube({
              curve: spCurve,
              tubularSegments: 6,
              radialSegments: 5,
              radiusStart: subBaseR * 0.42,
              radiusEnd: 0.016,
              collarFlare: 0.25,
              helicalTwist: 0.3,
              barkNoiseAmp: 0.14,
              deadwoodTint: true,
              capTip: true
            })
          );
        }
        continue; // Deadwood snags have no leaves — dramatic bare silhouette!
      }

      // Layer 4: Fine outer twigs & volumetric foliage lobe cluster
      const lobeCenter = subCurve.getPoint(0.86).clone();
      lobeCenter.y += 0.35;
      const clusterAnchors = [];

      const twigCount = 3 + (bRng() > 0.45 ? 1 : 0);
      for (let tw = 0; tw < twigCount; tw++) {
        const twT = lerp(0.45, 0.98, tw / Math.max(1, twigCount - 1));
        const twStart = subCurve.getPoint(twT);
        const twTan = subCurve.getTangent(twT);

        const twAz = Math.atan2(twTan.z, twTan.x) + (tw % 2 === 0 ? 1 : -1) * randRange(bRng, 0.45, 1.15);
        const twPitch = randRange(bRng, 0.08, 0.78) - droop * 0.16;
        const twLen = randRange(bRng, 0.95, 1.75) * (0.85 + 0.18 * params.spread);

        const twDir = new THREE.Vector3(
          Math.cos(twAz) * Math.cos(twPitch),
          Math.sin(twPitch),
          Math.sin(twAz) * Math.cos(twPitch)
        ).normalize();

        const mid = twStart
          .clone()
          .addScaledVector(twDir, twLen * 0.52)
          .add(
            new THREE.Vector3(
              randRange(bRng, -0.24, 0.24) * gnarl,
              randRange(bRng, -0.1, 0.24),
              randRange(bRng, -0.24, 0.24) * gnarl
            )
          );
        const end = twStart
          .clone()
          .addScaledVector(twDir, twLen)
          .add(
            new THREE.Vector3(
              randRange(bRng, -0.3, 0.3) * gnarl,
              randRange(bRng, 0.05, 0.35),
              randRange(bRng, -0.3, 0.3) * gnarl
            )
          );

        const twCurve = new THREE.CatmullRomCurve3([twStart, mid, end], false, 'centripetal', 0.5);
        const twBaseR = Math.max(0.022, lerp(subBaseR, subTipR, twT) * 0.56);

        parts.push(
          buildGnarledSplineTube({
            curve: twCurve,
            tubularSegments: 5,
            radialSegments: 5,
            radiusStart: twBaseR,
            radiusEnd: 0.011,
            collarFlare: 0.2,
            collarLength: 0.3,
            helicalTwist: 0.2,
            barkNoiseAmp: 0.08,
            gnarlRibAmp: 0,
            seedOffset: b * 97 + s * 29 + tw * 7,
            uvScaleV: 1.2,
            aoBase: 0.84,
            aoTip: 0.98,
            capTip: true
          })
        );

        // Emit foliage anchors along outer half of each twig
        clusterAnchors.push({
          pos: mid.clone(),
          dir: twDir.clone(),
          scale: randRange(bRng, 0.82, 1.15)
        });
        clusterAnchors.push({
          pos: end.clone(),
          dir: end.clone().sub(mid).normalize(),
          scale: randRange(bRng, 0.92, 1.26)
        });
      }

      // Also cap the secondary limb tip with a lush billowing anchor
      const subTipPt = subCurve.getPoint(1);
      const subTipTan = subCurve.getTangent(1);
      clusterAnchors.push({
        pos: subTipPt.clone(),
        dir: subTipTan.clone(),
        scale: randRange(bRng, 1.0, 1.32)
      });

      foliageClusters.push({
        center: lobeCenter,
        radius: 1.95,
        anchors: clusterAnchors
      });
    }

    // Terminal crown twigs at the very tip of each primary hero bough
    const tipPt = boughCurve.getPoint(1);
    const tipTan = boughCurve.getTangent(1);
    const tipAnchors = [];
    for (let k = 0; k < 4; k++) {
      const ang = (k / 4) * Math.PI * 2 + randRange(bRng, -0.35, 0.35);
      const dir = tipTan
        .clone()
        .add(new THREE.Vector3(Math.cos(ang) * 0.72, randRange(bRng, 0.2, 0.7), Math.sin(ang) * 0.72))
        .normalize();
      const len = randRange(bRng, 1.05, 1.85);
      const mid = tipPt.clone().addScaledVector(dir, len * 0.5).add(new THREE.Vector3(0, 0.14, 0));
      const end = tipPt.clone().addScaledVector(dir, len).add(new THREE.Vector3(0, 0.26, 0));
      const twCurve = new THREE.CatmullRomCurve3([tipPt.clone(), mid, end]);
      parts.push(
        buildGnarledSplineTube({
          curve: twCurve,
          tubularSegments: 5,
          radialSegments: 5,
          radiusStart: boughTipR * 0.65,
          radiusEnd: 0.012,
          collarFlare: 0.22,
          barkNoiseAmp: 0.08,
          gnarlRibAmp: 0,
          uvScaleV: 1.2,
          aoBase: 0.86,
          aoTip: 1.0,
          capTip: true
        })
      );
      tipAnchors.push({ pos: mid, dir, scale: 0.95 });
      tipAnchors.push({ pos: end, dir, scale: 1.18 });
    }
    foliageClusters.push({
      center: tipPt.clone().add(new THREE.Vector3(0, 0.55, 0)),
      radius: 2.1,
      anchors: tipAnchors
    });
  }

  // Optional dramatic lower trunk deadwood snag (classic Tolkien ancient tree character!)
  if (deadwood > 0.22) {
    const dRng = createRNG(skeleton.seed + 55103);
    const snagCount = deadwood > 0.68 ? 2 : 1;
    for (let d = 0; d < snagCount; d++) {
      const t = randRange(dRng, 0.34, 0.62);
      const origin = trunkCurve.getPoint(t);
      const az = randRange(dRng, 0, Math.PI * 2);
      const len = (1.35 + deadwood * 1.4) * randRange(dRng, 0.8, 1.25);
      const p1 = origin
        .clone()
        .add(new THREE.Vector3(Math.cos(az) * len * 0.52, randRange(dRng, 0.15, 0.55), Math.sin(az) * len * 0.52));
      const p2 = p1
        .clone()
        .add(
          new THREE.Vector3(
            Math.cos(az + randRange(dRng, -0.5, 0.5)) * len * 0.52,
            randRange(dRng, -0.2, 0.55),
            Math.sin(az + randRange(dRng, -0.5, 0.5)) * len * 0.52
          )
        );
      const snagCurve = new THREE.CatmullRomCurve3([origin, p1, p2]);
      parts.push(
        buildGnarledSplineTube({
          curve: snagCurve,
          tubularSegments: 9,
          radialSegments: 7,
          radiusStart: skeleton.trunk.baseRadius * 0.24,
          radiusEnd: 0.028,
          collarFlare: 0.42,
          collarLength: 0.26,
          helicalTwist: 0.85 * twist,
          barkNoiseAmp: 0.16,
          gnarlRibAmp: 0.09,
          deadwoodTint: true,
          capTip: true
        })
      );
    }
  }

  // Merge all wood splines into ONE single high-performance BufferGeometry (1 draw call!)
  const woodGeometry = mergeGeometries(parts, false);
  parts.forEach((g) => g.dispose());
  woodGeometry.computeBoundingBox();
  woodGeometry.computeBoundingSphere();

  return {
    woodGeometry,
    foliageClusters,
    handles,
    guideCurves
  };
}
