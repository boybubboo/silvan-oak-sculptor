import * as THREE from 'three';

/**
 * Creates the custom Ancient Oak Bark MeshStandardMaterial with world-space upward moss growth,
 * damp mossy root flare blending, and deep fissured normal relief.
 */
export function createOakBarkMaterial(textures) {
  const uniforms = {
    uMossAmount: { value: 0.65 },
    uMossColor: { value: new THREE.Color('#395224') },
    uMossLightColor: { value: new THREE.Color('#5a7531') }
  };

  const material = new THREE.MeshStandardMaterial({
    map: textures.map,
    normalMap: textures.normalMap,
    normalScale: new THREE.Vector2(2.35, 2.35),
    roughnessMap: textures.roughnessMap,
    roughness: 0.94,
    metalness: 0.02,
    vertexColors: true
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uMossAmount = uniforms.uMossAmount;
    shader.uniforms.uMossColor = uniforms.uMossColor;
    shader.uniforms.uMossLightColor = uniforms.uMossLightColor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vBarkWorldPos;
        varying vec3 vBarkWorldNormal;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 barkWp = modelMatrix * vec4(transformed, 1.0);
        vBarkWorldPos = barkWp.xyz;
        vBarkWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uMossAmount;
        uniform vec3 uMossColor;
        uniform vec3 uMossLightColor;
        varying vec3 vBarkWorldPos;
        varying vec3 vBarkWorldNormal;

        float barkHash(vec3 p) {
          p = fract(p * 0.3183099 + 0.1);
          p *= 17.0;
          return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
        }

        float barkNoise(vec3 x) {
          vec3 i = floor(x);
          vec3 f = fract(x);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(barkHash(i + vec3(0,0,0)), barkHash(i + vec3(1,0,0)), f.x),
                mix(barkHash(i + vec3(0,1,0)), barkHash(i + vec3(1,1,0)), f.x), f.y),
            mix(mix(barkHash(i + vec3(0,0,1)), barkHash(i + vec3(1,0,1)), f.x),
                mix(barkHash(i + vec3(0,1,1)), barkHash(i + vec3(1,1,1)), f.x), f.y),
            f.z
          );
        }`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        if (uMossAmount > 0.005) {
          float patchA = barkNoise(vBarkWorldPos * 1.45);
          float patchB = barkNoise(vBarkWorldPos * 4.2 + 7.1);
          float mossNoise = patchA * 0.65 + patchB * 0.35;

          // Upward-facing surfaces on boughs & roots gather lush velvety moss
          float upFacing = smoothstep(0.24, 0.78, vBarkWorldNormal.y);
          // Damp root flare near the mossy forest floor gathers extra moss
          float rootDamp = (1.0 - smoothstep(0.2, 2.35, vBarkWorldPos.y)) * smoothstep(-0.1, 0.55, vBarkWorldNormal.y);

          float mossMask = clamp((upFacing * 0.88 + rootDamp * 0.78) * smoothstep(0.32, 0.76, mossNoise) * uMossAmount * 1.35, 0.0, 0.92);
          vec3 mossCol = mix(uMossColor, uMossLightColor, patchB);
          diffuseColor.rgb = mix(diffuseColor.rgb, mossCol, mossMask);
        }`
      );
  };

  material.userData.uniforms = uniforms;
  return material;
}

/**
 * Creates the cinematic 3D Oak Foliage material featuring:
 * - GPU wind sway animation with per-sprig phase variation
 * - Canopy-normal shading blend for painterly billowing volume
 * - Warm backlit subsurface light translucency when sunlight shines through leaves
 */
export function createOakFoliageMaterial(leafTextures) {
  const uniforms = {
    uTime: { value: 0 },
    uWindStrength: { value: 0.55 },
    uSunDir: { value: new THREE.Vector3(0.6, 0.65, 0.45).normalize() },
    uBacklitColor: { value: new THREE.Color('#98ba47') }
  };

  const material = new THREE.MeshStandardMaterial({
    map: leafTextures.map,
    normalMap: leafTextures.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.64,
    metalness: 0.0,
    vertexColors: true
  });

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uniforms.uTime;
    shader.uniforms.uWindStrength = uniforms.uWindStrength;
    shader.uniforms.uSunDir = uniforms.uSunDir;
    shader.uniforms.uBacklitColor = uniforms.uBacklitColor;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec3 aCanopyNormal;
        attribute float aSwayPhase;
        uniform float uTime;
        uniform float uWindStrength;
        varying vec3 vCanopyNormalWorld;
        varying vec3 vLeafWorldPos;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        // Gentle living breeze swaying outer leaf tips more than inner stems
        float tipFlex = smoothstep(0.05, 0.55, length(transformed));
        #ifdef USE_INSTANCING
          vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
        #else
          vec3 instOrigin = vec3(0.0);
        #endif
        float gust = sin(uTime * 1.45 + instOrigin.x * 0.45 + instOrigin.z * 0.35 + aSwayPhase)
                   + 0.45 * sin(uTime * 2.9 + instOrigin.y * 0.65 + aSwayPhase * 1.7);
        float flutter = sin(uTime * 4.2 + position.z * 6.0 + aSwayPhase) * 0.25;
        float swayAmp = uWindStrength * 0.055 * (0.35 + 0.65 * tipFlex);
        transformed.x += (gust + flutter) * swayAmp;
        transformed.y += (gust * 0.45) * swayAmp;
        transformed.z += (gust * 0.65 - flutter) * swayAmp;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 leafWp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          leafWp = instanceMatrix * leafWp;
        #endif
        leafWp = modelMatrix * leafWp;
        vLeafWorldPos = leafWp.xyz;
        vCanopyNormalWorld = normalize(mat3(modelMatrix) * aCanopyNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uSunDir;
        uniform vec3 uBacklitColor;
        varying vec3 vCanopyNormalWorld;
        varying vec3 vLeafWorldPos;`
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        // Blend individual curved leaf normal with volumetric canopy dome normal for filmic cloud lighting
        vec3 canopyViewNorm = normalize((viewMatrix * vec4(vCanopyNormalWorld, 0.0)).xyz);
        normal = normalize(mix(normal, canopyViewNorm, 0.42));`
      )
      .replace(
        '#include <tonemapping_fragment>',
        `// Subsurface scattering in linear HDR space (warm sunlit translucency through oak leaves)
        vec3 viewToLeaf = normalize(vLeafWorldPos - cameraPosition);
        float sunForward = pow(clamp(dot(viewToLeaf, uSunDir), 0.0, 1.0), 2.5);
        float crownSunWrap = clamp(dot(vCanopyNormalWorld, uSunDir) * 0.55 + 0.45, 0.0, 1.0);
        float topRim = smoothstep(-0.25, 0.85, vCanopyNormalWorld.y);
        vec3 sssGlow = uBacklitColor * diffuseColor.rgb * (sunForward * 0.92 + crownSunWrap * topRim * 0.28);
        gl_FragColor.rgb += sssGlow;
        #include <tonemapping_fragment>`
      );
  };

  material.userData.uniforms = uniforms;
  return material;
}
