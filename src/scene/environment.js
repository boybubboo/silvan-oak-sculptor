import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { clamp, createRNG, getKnollHeight, randRange, smoothstep } from '../tree/noise.js';
import { createGroundTextures } from '../tree/textures.js';

/**
 * Builds the atmospheric Middle-earth sky dome, mossy earthen knoll, woodland stones,
 * fallen oak leaves, drifting golden forest motes, and cinematic 3-point lighting.
 */
export function createForestEnvironment(scene, isMobile, leafTextures) {
  const group = new THREE.Group();
  scene.add(group);

  // =========================================================================
  // 1. ATMOSPHERIC GRADIENT SKY DOME WITH SOLAR GLOW
  // =========================================================================
  const skyUniforms = {
    uTopColor: { value: new THREE.Color('#111d1c') },
    uMidColor: { value: new THREE.Color('#293e3a') },
    uHorizonColor: { value: new THREE.Color('#6f8572') },
    uSunColor: { value: new THREE.Color('#f6d9a1') },
    uSunDir: { value: new THREE.Vector3(0.6, 0.65, 0.45).normalize() }
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldDir = normalize(wp.xyz);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uMidColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      varying vec3 vWorldDir;

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.2, 1.0);
        vec3 col = mix(uHorizonColor, uMidColor, smoothstep(-0.04, 0.28, h));
        col = mix(col, uTopColor, smoothstep(0.22, 0.85, h));

        // Soft warm sun halo in the misty sky
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 10.0) * 0.30 + pow(sunDot, 64.0) * 0.48;
        col += uSunColor * halo;

        gl_FragColor = vec4(col, 1.0);
      }
    `
  });

  const skyMesh = new THREE.Mesh(new THREE.SphereGeometry(120, 28, 18), skyMat);
  group.add(skyMesh);

  // =========================================================================
  // 2. SEAMLESS CIRCULAR MOSSY FOREST KNOLL (Zero square horizon edges!)
  // =========================================================================
  const groundTex = createGroundTextures(512);
  groundTex.map.repeat.set(11, 11);
  groundTex.normalMap.repeat.set(11, 11);

  const rings = 42;
  const segs = 64;
  const maxR = 68;
  const gPositions = [0, getKnollHeight(0, 0), 0];
  const gUvs = [0.5, 0.5];
  const gColors = [0.66, 0.68, 0.62];
  const gIndices = [];

  for (let r = 1; r <= rings; r++) {
    // Non-linear radial spacing: high vertex detail near gnarled roots, smooth wide horizon skirt
    const frac = r / rings;
    const rad = Math.pow(frac, 1.75) * maxR;
    for (let s = 0; s < segs; s++) {
      const ang = (s / segs) * Math.PI * 2;
      const x = Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad;
      const y = getKnollHeight(x, z);
      gPositions.push(x, y, z);
      gUvs.push(x / (maxR * 2) + 0.5, z / (maxR * 2) + 0.5);

      const underCanopyAO = 0.64 + 0.36 * smoothstep(1.2, 7.2, rad);
      const c = underCanopyAO;
      gColors.push(c, c * 1.02, c * 0.94);
    }
  }

  for (let s = 0; s < segs; s++) {
    const next = (s + 1) % segs;
    gIndices.push(0, 1 + next, 1 + s);
  }
  for (let r = 1; r < rings; r++) {
    const rowA = 1 + (r - 1) * segs;
    const rowB = 1 + r * segs;
    for (let s = 0; s < segs; s++) {
      const next = (s + 1) % segs;
      gIndices.push(rowA + s, rowA + next, rowB + s);
      gIndices.push(rowA + next, rowB + next, rowB + s);
    }
  }

  const groundGeo = new THREE.BufferGeometry();
  groundGeo.setAttribute('position', new THREE.Float32BufferAttribute(gPositions, 3));
  groundGeo.setAttribute('uv', new THREE.Float32BufferAttribute(gUvs, 2));
  groundGeo.setAttribute('color', new THREE.Float32BufferAttribute(gColors, 3));
  groundGeo.setIndex(gIndices);
  groundGeo.computeVertexNormals();

  const groundMat = new THREE.MeshStandardMaterial({
    map: groundTex.map,
    normalMap: groundTex.normalMap,
    normalScale: new THREE.Vector2(1.4, 1.4),
    roughness: 0.96,
    metalness: 0.0,
    vertexColors: true
  });

  const groundMesh = new THREE.Mesh(groundGeo, groundMat);
  groundMesh.receiveShadow = true;
  group.add(groundMesh);

  // =========================================================================
  // 3. MOSSY WOODLAND STONES AROUND THE KNOLL
  // =========================================================================
  const rockRng = createRNG(8042);
  const rockParts = [];
  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2 + randRange(rockRng, -0.25, 0.25);
    const dist = randRange(rockRng, 2.3, 6.8);
    const rx = Math.cos(angle) * dist;
    const rz = Math.sin(angle) * dist;
    const ry = getKnollHeight(rx, rz);

    const stone = new THREE.DodecahedronGeometry(randRange(rockRng, 0.2, 0.56), 1);
    const sp = stone.attributes.position;
    for (let v = 0; v < sp.count; v++) {
      const vx = sp.getX(v);
      const vy = sp.getY(v);
      const vz = sp.getZ(v);
      const wobble = 0.8 + 0.36 * Math.sin(vx * 5.2 + i) * Math.cos(vz * 4.7 - i);
      sp.setXYZ(v, vx * wobble * 1.25, vy * wobble * 0.62, vz * wobble);
    }
    stone.rotateY(randRange(rockRng, 0, Math.PI * 2));
    stone.translate(rx, ry + 0.02, rz);
    stone.computeVertexNormals();
    rockParts.push(stone);
  }
  const mergedRocks = mergeGeometries(rockParts, false);
  rockParts.forEach((g) => g.dispose());

  const rockMat = new THREE.MeshStandardMaterial({
    color: '#52594e',
    roughness: 0.94,
    metalness: 0.02
  });
  const rocksMesh = new THREE.Mesh(mergedRocks, rockMat);
  rocksMesh.castShadow = true;
  rocksMesh.receiveShadow = true;
  group.add(rocksMesh);

  // =========================================================================
  // 4. SCATTERED FALLEN LOBED OAK LEAVES ON THE MOSSY EARTH
  // =========================================================================
  const litterRng = createRNG(3319);
  const litterCount = isMobile ? 150 : 260;
  const litterGeo = new THREE.PlaneGeometry(0.24, 0.36);
  litterGeo.rotateX(-Math.PI / 2);
  const litterMat = new THREE.MeshStandardMaterial({
    map: leafTextures ? leafTextures.map : null,
    alphaTest: 0.42,
    color: '#6b4d2b',
    roughness: 0.86,
    metalness: 0.0,
    side: THREE.DoubleSide
  });
  const litterMesh = new THREE.InstancedMesh(litterGeo, litterMat, litterCount);
  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();
  for (let i = 0; i < litterCount; i++) {
    const ang = litterRng() * Math.PI * 2;
    const rad = 1.2 + Math.pow(litterRng(), 0.72) * 6.8;
    const lx = Math.cos(ang) * rad;
    const lz = Math.sin(ang) * rad;
    const ly = getKnollHeight(lx, lz) + 0.032;
    dummy.position.set(lx, ly, lz);
    dummy.rotation.set(randRange(litterRng, -0.22, 0.22), litterRng() * Math.PI * 2, randRange(litterRng, -0.22, 0.22));
    const sc = randRange(litterRng, 0.65, 1.35);
    dummy.scale.set(sc, 1, sc);
    dummy.updateMatrix();
    litterMesh.setMatrixAt(i, dummy.matrix);
    const shade = randRange(litterRng, 0.62, 1.18);
    cTmp.setRGB(shade, shade * 0.94, shade * 0.82);
    litterMesh.setColorAt(i, cTmp);
  }
  litterMesh.instanceMatrix.needsUpdate = true;
  if (litterMesh.instanceColor) litterMesh.instanceColor.needsUpdate = true;
  litterMesh.receiveShadow = true;
  group.add(litterMesh);

  // =========================================================================
  // 5. DRIFTING GOLDEN FOREST MOTES (Atmosphere in the sunbeams)
  // =========================================================================
  const moteCount = isMobile ? 55 : 95;
  const motePositions = new Float32Array(moteCount * 3);
  const moteSeeds = new Float32Array(moteCount);
  const mRng = createRNG(9012);
  for (let i = 0; i < moteCount; i++) {
    const ang = mRng() * Math.PI * 2;
    const rad = 1.8 + mRng() * 8.2;
    motePositions[i * 3] = Math.cos(ang) * rad;
    motePositions[i * 3 + 1] = 0.8 + mRng() * 9.5;
    motePositions[i * 3 + 2] = Math.sin(ang) * rad;
    moteSeeds[i] = mRng() * Math.PI * 2;
  }

  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeo.setAttribute('aSeed', new THREE.BufferAttribute(moteSeeds, 1));

  const moteUniforms = {
    uTime: { value: 0 },
    uColor: { value: new THREE.Color('#d9ebb4') },
    uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, 2) }
  };

  const moteMat = new THREE.ShaderMaterial({
    uniforms: moteUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      uniform float uPixelRatio;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.x += sin(uTime * 0.28 + aSeed) * 0.55;
        p.y += sin(uTime * 0.36 + aSeed * 1.7) * 0.38;
        p.z += cos(uTime * 0.24 + aSeed * 1.3) * 0.55;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp((18.0 * uPixelRatio) / max(-mvPosition.z, 1.0), 1.8, 7.5);
        vAlpha = 0.24 + 0.32 * (0.5 + 0.5 * sin(uTime * 1.1 + aSeed * 2.3));
      }
    `,
    fragmentShader: `
      uniform vec3 uColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float soft = smoothstep(0.5, 0.05, d);
        gl_FragColor = vec4(uColor, soft * vAlpha);
      }
    `
  });

  const motes = new THREE.Points(moteGeo, moteMat);
  group.add(motes);

  // =========================================================================
  // 6. CINEMATIC 3-POINT FOREST LIGHTING
  // =========================================================================
  const hemiLight = new THREE.HemisphereLight('#7da197', '#1b2016', 0.85);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight('#f6d9a1', 2.9);
  sunLight.position.set(13, 14, 9);
  sunLight.castShadow = true;
  const shadowSize = isMobile ? 1024 : 2048;
  sunLight.shadow.mapSize.set(shadowSize, shadowSize);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 44;
  sunLight.shadow.camera.left = -11;
  sunLight.shadow.camera.right = 11;
  sunLight.shadow.camera.top = 13;
  sunLight.shadow.camera.bottom = -4;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.035;
  scene.add(sunLight);

  const rimLight = new THREE.DirectionalLight('#98c7a8', 1.45);
  rimLight.position.set(-14, 10, -11);
  scene.add(rimLight);

  scene.fog = new THREE.FogExp2('#3b4c45', 0.024);

  function applyMood(mood) {
    skyUniforms.uTopColor.value.set(mood.skyTop);
    skyUniforms.uMidColor.value.set(mood.skyMid);
    skyUniforms.uHorizonColor.value.set(mood.skyHorizon);
    skyUniforms.uSunColor.value.set(mood.sunColor);

    sunLight.color.set(mood.sunColor);
    sunLight.intensity = mood.sunIntensity;
    sunLight.position.set(mood.sunPos[0], mood.sunPos[1], mood.sunPos[2]);
    skyUniforms.uSunDir.value.copy(sunLight.position).normalize();

    rimLight.color.set(mood.rimColor);
    rimLight.intensity = mood.rimIntensity;
    rimLight.position.set(mood.rimPos[0], mood.rimPos[1], mood.rimPos[2]);

    hemiLight.color.set(mood.hemiSky);
    hemiLight.groundColor.set(mood.hemiGround);
    hemiLight.intensity = mood.hemiIntensity;

    scene.fog.color.set(mood.fogColor);
    scene.fog.density = mood.fogDensity;

    moteUniforms.uColor.value.set(mood.moteColor);

    return sunLight.position.clone().normalize();
  }

  function applySeasonGround(season) {
    litterMat.color.set(season.groundLeafTint);
  }

  function update(elapsed) {
    moteUniforms.uTime.value = elapsed;
  }

  return {
    group,
    sunLight,
    applyMood,
    applySeasonGround,
    update
  };
}
