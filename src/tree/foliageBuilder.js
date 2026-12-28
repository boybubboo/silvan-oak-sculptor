import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, createRNG, lerp, randRange, smoothstep } from './noise.js';

/**
 * Builds a single sculpted 3D curved & V-folded oak leaf mesh (NOT a flat 2-tri card).
 * Uses 3x3 vertices (8 triangles) with realistic longitudinal arch, midrib V-trough, and twist.
 */
function buildSingle3DOakLeaf(length, width, arch, vFold, twist, shadeTint) {
  const cols = 3; // left margin, midrib, right margin
  const rows = 3; // stem base -> arched mid-blade -> drooping apex
  const positions = [];
  const uvs = [];
  const colors = [];
  const indices = [];

  for (let r = 0; r < rows; r++) {
    const v = r / (rows - 1); // 0, 0.5, 1
    const zPos = v * length;
    // Graceful organic bow upward in mid-blade then gently dipping toward tip
    const archY = Math.sin(v * Math.PI) * arch - Math.pow(v, 2.0) * arch * 0.45;
    const localTwist = (v - 0.15) * twist;
    const cosTw = Math.cos(localTwist);
    const sinTw = Math.sin(localTwist);

    for (let c = 0; c < cols; c++) {
      const u = c / (cols - 1); // 0, 0.5, 1
      const side = (u - 0.5) * 2; // -1, 0, +1
      const lx = side * width * 0.5;
      // V-shaped midrib crease (edges lift slightly above central vein)
      const ly = Math.abs(side) * vFold * (0.25 + 0.75 * Math.sin(v * Math.PI * 0.92));

      const rx = lx * cosTw - ly * sinTw;
      const ry = lx * sinTw + ly * cosTw + archY;

      positions.push(rx, ry, zPos);
      uvs.push(u, v);

      const lum = clamp(shadeTint * (0.86 + 0.18 * v), 0.55, 1.15);
      colors.push(lum, lum, lum);
    }
  }

  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols - 1; c++) {
      const a = r * cols + c;
      const b = (r + 1) * cols + c;
      const d = r * cols + (c + 1);
      const e = (r + 1) * cols + (c + 1);
      indices.push(a, b, d, d, b, e);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Builds a true 3D multi-leaf compound oak sprig (7 curved, V-folded 3D oak leaves arranged in
 * golden-angle spiral phyllotaxis around a central twig shoot).
 * Looks lush and volumetric from every angle — zero paper-thin edge-on disappearance.
 */
export function createOakSprigGeometry() {
  const leafGeoms = [];
  const rng = createRNG(1337);
  const goldenAngle = 2.399963229728653;

  // 7 bold, individually curved 3D oak leaves spiraling outward in 3D space
  const leafSpecs = [
    { t: 0.10, yaw: 0.0, pitch: -0.24, roll: 0.38, len: 0.50, wid: 0.31, arch: 0.085, fold: 0.055, twist: 0.25, shade: 0.84 },
    { t: 0.22, yaw: goldenAngle, pitch: -0.10, roll: -0.42, len: 0.53, wid: 0.33, arch: 0.095, fold: 0.06, twist: -0.24, shade: 0.88 },
    { t: 0.36, yaw: goldenAngle * 2, pitch: 0.14, roll: 0.30, len: 0.55, wid: 0.34, arch: 0.10, fold: 0.062, twist: 0.20, shade: 0.92 },
    { t: 0.50, yaw: goldenAngle * 3, pitch: -0.06, roll: -0.35, len: 0.54, wid: 0.33, arch: 0.09, fold: 0.058, twist: -0.28, shade: 0.95 },
    { t: 0.66, yaw: goldenAngle * 4, pitch: 0.32, roll: 0.26, len: 0.52, wid: 0.32, arch: 0.09, fold: 0.055, twist: 0.22, shade: 0.99 },
    { t: 0.80, yaw: goldenAngle * 5, pitch: 0.12, roll: -0.32, len: 0.48, wid: 0.29, arch: 0.08, fold: 0.05, twist: -0.20, shade: 1.03 },
    { t: 0.92, yaw: goldenAngle * 6, pitch: 0.58, roll: 0.14, len: 0.46, wid: 0.28, arch: 0.075, fold: 0.048, twist: 0.16, shade: 1.07 }
  ];

  const shootLength = 0.56;
  const mat = new THREE.Matrix4();
  const euler = new THREE.Euler();
  const quat = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3(1, 1, 1);

  for (const s of leafSpecs) {
    const g = buildSingle3DOakLeaf(s.len, s.wid, s.arch, s.fold, s.twist, s.shade);

    const radialAngle = s.yaw + randRange(rng, -0.14, 0.14);
    const elevation = s.pitch + randRange(rng, -0.1, 0.1);
    const zOffset = (s.t - 0.45) * shootLength;
    const radOffset = 0.038;

    pos.set(
      Math.sin(radialAngle) * radOffset,
      Math.cos(radialAngle) * radOffset * 0.6,
      zOffset
    );

    euler.set(-elevation, radialAngle, s.roll, 'YXZ');
    quat.setFromEuler(euler);
    mat.compose(pos, quat, scale);
    g.applyMatrix4(mat);

    leafGeoms.push(g);
  }

  const sprig = mergeGeometries(leafGeoms, false);
  leafGeoms.forEach((g) => g.dispose());

  // Softly blend geometric leaf normals with outward sprig radial normals (38%)
  // so sunlight wraps warmly around each 3D rosette without harsh dark razor edges
  sprig.computeBoundingBox();
  const center = new THREE.Vector3();
  sprig.boundingBox.getCenter(center);

  const posAttr = sprig.attributes.position;
  const normAttr = sprig.attributes.normal;
  const radial = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i < posAttr.count; i++) {
    radial.set(
      posAttr.getX(i) - center.x,
      posAttr.getY(i) - center.y,
      posAttr.getZ(i) - center.z
    );
    if (radial.lengthSq() > 1e-5) {
      radial.normalize();
      n.set(normAttr.getX(i), normAttr.getY(i), normAttr.getZ(i));
      n.lerp(radial, 0.38).normalize();
      normAttr.setXYZ(i, n.x, n.y, n.z);
    }
  }
  normAttr.needsUpdate = true;

  return sprig;
}

/**
 * Populates an InstancedMesh of 3D oak leaf sprigs around the tree's outer twig clusters.
 * Distributes sprigs in organic billowing clouds with full 3D rotational diversity,
 * canopy-normal volumetric shading attributes, and seasonal depth tinting.
 */
export function buildOakFoliageMesh({
  sprigGeometry,
  material,
  foliageClusters,
  params,
  season
}) {
  const density = params.leafDensity;
  if (density <= 0.01 || foliageClusters.length === 0) {
    const emptyGeo = sprigGeometry.clone();
    const emptyMesh = new THREE.InstancedMesh(emptyGeo, material, 1);
    emptyMesh.count = 0;
    emptyMesh.visible = false;
    return emptyMesh;
  }

  const rng = createRNG(params.seed + 99401);
  const isTouchDevice =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(pointer: coarse)').matches || /iPhone|iPad|iPod|Android/i.test(navigator.userAgent));

  // Compute global crown centroid & bounding height for realistic top-sun vs under-shadow gradient
  const crownCenter = new THREE.Vector3();
  let minY = Infinity;
  let maxY = -Infinity;
  for (const c of foliageClusters) {
    crownCenter.add(c.center);
    if (c.center.y < minY) minY = c.center.y;
    if (c.center.y > maxY) maxY = c.center.y;
  }
  crownCenter.divideScalar(foliageClusters.length);
  const heightSpan = Math.max(1.5, maxY - minY);

  // Tuned for rich billowing oak volume AND silky 60fps on iPhone Safari
  const basePerAnchor = isTouchDevice ? 2.5 : 3.2;
  const maxInstances = isTouchDevice ? 1050 : 1450;

  const transforms = [];
  const paletteColors = season.baseColors.map((hex) => new THREE.Color(hex));

  const dummy = new THREE.Object3D();
  const outward = new THREE.Vector3();
  const sprigPos = new THREE.Vector3();
  const upVec = new THREE.Vector3(0, 1, 0);
  const lookMat = new THREE.Matrix4();
  const randQuat = new THREE.Quaternion();
  const alignQuat = new THREE.Quaternion();
  const color = new THREE.Color();

  for (let ci = 0; ci < foliageClusters.length; ci++) {
    const cluster = foliageClusters[ci];
    for (let ai = 0; ai < cluster.anchors.length; ai++) {
      const anchor = cluster.anchors[ai];
      const count = Math.max(1, Math.round(basePerAnchor * density * randRange(rng, 0.72, 1.3)));

      for (let k = 0; k < count; k++) {
        if (transforms.length >= maxInstances) break;

        // Organic ellipsoidal cloud puff around each outer twig anchor (wider horizontally like real oak crowns!)
        const u = rng();
        const v = rng();
        const theta = u * Math.PI * 2;
        const phi = Math.acos(2 * v - 1);
        const rad = Math.pow(rng(), 0.58) * (0.72 + 0.36 * params.leafSize);

        const ox = Math.sin(phi) * Math.cos(theta) * rad * 1.22;
        const oy = Math.cos(phi) * rad * 0.78 + 0.14;
        const oz = Math.sin(phi) * Math.sin(theta) * rad * 1.22;

        sprigPos.set(anchor.pos.x + ox, anchor.pos.y + oy, anchor.pos.z + oz);

        // Compute volumetric canopy-outward normal (blending local lobe outward + global crown dome outward)
        const lobeOut = sprigPos.clone().sub(cluster.center);
        if (lobeOut.lengthSq() < 0.001) lobeOut.set(0, 1, 0);
        lobeOut.normalize();

        const crownOut = sprigPos.clone().sub(crownCenter);
        crownOut.y *= 1.25;
        if (crownOut.lengthSq() < 0.001) crownOut.set(0, 1, 0);
        crownOut.normalize();

        outward.copy(lobeOut).lerp(crownOut, 0.52).normalize();

        // Orient sprig along outward twig/canopy growth PLUS rich 3D random pitch/yaw/roll
        // so NO two neighboring sprigs share the same plane or direction!
        const aimDir = outward
          .clone()
          .lerp(anchor.dir, 0.35)
          .add(new THREE.Vector3(randRange(rng, -0.58, 0.58), randRange(rng, -0.42, 0.46), randRange(rng, -0.58, 0.58)))
          .normalize();

        lookMat.lookAt(aimDir, new THREE.Vector3(0, 0, 0), upVec);
        alignQuat.setFromRotationMatrix(lookMat);
        randQuat.setFromEuler(
          new THREE.Euler(
            randRange(rng, -0.7, 0.7),
            randRange(rng, -0.7, 0.7),
            randRange(rng, 0, Math.PI * 2)
          )
        );
        alignQuat.multiply(randQuat);

        const s =
          params.leafSize *
          anchor.scale *
          randRange(rng, 0.78, 1.32) *
          (0.94 + 0.14 * smoothstep(minY, maxY, sprigPos.y));

        dummy.position.copy(sprigPos);
        dummy.quaternion.copy(alignQuat);
        dummy.scale.set(s, s * randRange(rng, 0.88, 1.14), s);
        dummy.updateMatrix();

        // Rich natural per-sprig color: pick from season palette, deepen shaded underside, warm sunlit crown tips
        const baseColor = paletteColors[Math.floor(rng() * paletteColors.length)];
        color.copy(baseColor);

        const heightNorm = clamp((sprigPos.y - minY) / heightSpan, 0, 1);
        const sunExposure = clamp(outward.y * 0.5 + 0.5, 0, 1);
        const distFromLobe = clamp(sprigPos.distanceTo(cluster.center) / 1.45, 0, 1);

        const brightness = lerp(0.56, 1.24, heightNorm * 0.48 + sunExposure * 0.32 + distFromLobe * 0.2);
        color.multiplyScalar(brightness * randRange(rng, 0.91, 1.09));

        if (heightNorm > 0.58 && sunExposure > 0.55) {
          color.r = Math.min(1.15, color.r * 1.06);
          color.g = Math.min(1.15, color.g * 1.04);
        }

        transforms.push({
          matrix: dummy.matrix.clone(),
          canopyNormal: outward.clone(),
          phase: rng() * Math.PI * 2,
          color: color.clone()
        });
      }
      if (transforms.length >= maxInstances) break;
    }
    if (transforms.length >= maxInstances) break;
  }

  const instCount = transforms.length;
  const instGeo = sprigGeometry.clone();

  const canopyNormals = new Float32Array(instCount * 3);
  const phases = new Float32Array(instCount);

  for (let i = 0; i < instCount; i++) {
    const t = transforms[i];
    canopyNormals[i * 3] = t.canopyNormal.x;
    canopyNormals[i * 3 + 1] = t.canopyNormal.y;
    canopyNormals[i * 3 + 2] = t.canopyNormal.z;
    phases[i] = t.phase;
  }

  instGeo.setAttribute('aCanopyNormal', new THREE.InstancedBufferAttribute(canopyNormals, 3));
  instGeo.setAttribute('aSwayPhase', new THREE.InstancedBufferAttribute(phases, 1));

  const mesh = new THREE.InstancedMesh(instGeo, material, instCount);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;

  for (let i = 0; i < instCount; i++) {
    mesh.setMatrixAt(i, transforms[i].matrix);
    mesh.setColorAt(i, transforms[i].color);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  return mesh;
}
