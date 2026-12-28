import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {
  buildOakGeometry,
  cloneSkeleton,
  createOakSkeleton,
  layerNewBough,
  layerNewBurl,
  layerNewRoot,
  moveSkeletonHandle
} from '../tree/oakGenerator.js';
import { buildOakFoliageMesh, createOakSprigGeometry } from '../tree/foliageBuilder.js';
import { createOakBarkTextures, createOakLeafTextures } from '../tree/textures.js';
import { createOakBarkMaterial, createOakFoliageMaterial } from '../tree/materials.js';
import { MOODS, SEASONS, TREE_PRESETS } from '../tree/presets.js';
import { createForestEnvironment } from './environment.js';
import { SculptController } from './sculptController.js';

export class TreeStudio {
  constructor(container, { onStats, onSculptStateChange } = {}) {
    this.container = container;
    this.onStats = onStats;
    this.onSculptStateChange = onSculptStateChange;

    this.isMobile =
      window.matchMedia?.('(pointer: coarse)').matches ||
      /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
      window.innerWidth < 768;

    this.clock = new THREE.Clock();
    this.turntable = false;
    this.history = [];
    this.pendingRebuild = false;

    this._initRenderer();
    this._initTreeAssets();
    this._initScene();
    this._initSculptController();

    this.loadPreset(TREE_PRESETS[0].id);

    this._onResize = this._onResize.bind(this);
    window.addEventListener('resize', this._onResize);
    this._animate = this._animate.bind(this);
    this._animate();
  }

  _initRenderer() {
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.isMobile ? 2 : 1.75));
    this.renderer.setSize(this.container.clientWidth, this.container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.container.appendChild(this.renderer.domElement);
  }

  _initScene() {
    this.scene = new THREE.Scene();

    const aspect = this.container.clientWidth / Math.max(1, this.container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(this.isMobile ? 48 : 40, aspect, 0.15, 220);
    this.camera.position.set(10.5, 6.2, 13.5);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 4.2;
    this.controls.maxDistance = 36;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.minPolarAngle = 0.12;
    this.controls.target.set(0, 4.1, 0);
    this.controls.update();

    this.environment = createForestEnvironment(this.scene, this.isMobile, this.leafTextures);

    this.treeGroup = new THREE.Group();
    this.treeGroup.name = 'HeroAncientOak';
    this.scene.add(this.treeGroup);
  }

  _initTreeAssets() {
    this.barkTextures = createOakBarkTextures(512);
    this.leafTextures = createOakLeafTextures(256);

    this.barkMaterial = createOakBarkMaterial(this.barkTextures);
    this.foliageMaterial = createOakFoliageMaterial(this.leafTextures);
    this.sprigGeometry = createOakSprigGeometry();

    this.woodMesh = null;
    this.foliageMesh = null;
  }

  _initSculptController() {
    this.sculptController = new SculptController({
      scene: this.scene,
      camera: this.camera,
      domElement: this.renderer.domElement,
      controls: this.controls,
      onDragStart: () => {
        this._pushUndo();
      },
      onDragMove: (handle, targetPos) => {
        moveSkeletonHandle(this.skeleton, handle, targetPos);
        this.scheduleRebuild();
      },
      onDragEnd: () => {
        this.rebuildMesh();
      }
    });
  }

  _pushUndo() {
    if (!this.skeleton) return;
    this.history.push(cloneSkeleton(this.skeleton));
    if (this.history.length > 24) this.history.shift();
  }

  loadPreset(presetId) {
    const preset = TREE_PRESETS.find((p) => p.id === presetId) || TREE_PRESETS[0];
    this.activePresetId = preset.id;
    this.params = { ...preset.params };
    this.activeMoodId = preset.mood;
    this.activeSeasonId = preset.season;
    this.history = [];

    this.applyMood(this.activeMoodId);
    this.applySeason(this.activeSeasonId, false);
    this.regenerateSkeleton();
    this.frameTree();
    return preset;
  }

  applyMood(moodId) {
    const mood = MOODS.find((m) => m.id === moodId) || MOODS[0];
    this.activeMoodId = mood.id;
    const sunDir = this.environment.applyMood(mood);
    this.foliageMaterial.userData.uniforms.uSunDir.value.copy(sunDir);
    this.renderer.shadowMap.needsUpdate = true;
  }

  applySeason(seasonId, rebuild = true) {
    const season = SEASONS.find((s) => s.id === seasonId) || SEASONS[0];
    this.activeSeasonId = season.id;
    this.foliageMaterial.userData.uniforms.uBacklitColor.value.set(season.backlitColor);
    this.environment.applySeasonGround(season);
    if (rebuild && this.skeleton) {
      this.rebuildFoliageOnly();
    }
  }

  updateParam(key, value) {
    this.params[key] = value;

    // Live shader-only parameters (instant 60fps with zero mesh rebuild!)
    if (key === 'moss') {
      this.barkMaterial.userData.uniforms.uMossAmount.value = value;
      return;
    }
    if (key === 'wind') {
      this.foliageMaterial.userData.uniforms.uWindStrength.value = value;
      return;
    }

    // Foliage-only parameters
    if (key === 'leafDensity' || key === 'leafSize') {
      this.rebuildFoliageOnly();
      return;
    }

    // Structural parameters that re-sculpt the base oak skeleton
    if (key === 'age' || key === 'spread' || key === 'droop' || key === 'boughCount' || key === 'rootFlare') {
      this.regenerateSkeleton();
      return;
    }

    // Surface/gnarl/twist/deadwood parameters preserve custom spline edits!
    this.scheduleRebuild();
  }

  randomizeSeed() {
    this.params.seed = Math.floor(Math.random() * 99999) + 1;
    this.history = [];
    this.regenerateSkeleton();
  }

  regenerateSkeleton() {
    this.skeleton = createOakSkeleton(this.params);
    this.barkMaterial.userData.uniforms.uMossAmount.value = this.params.moss;
    this.foliageMaterial.userData.uniforms.uWindStrength.value = this.params.wind;
    this.rebuildMesh();
  }

  addBoughLayer() {
    this._pushUndo();
    layerNewBough(this.skeleton, this.params);
    this.rebuildMesh();
  }

  addRootLayer() {
    this._pushUndo();
    layerNewRoot(this.skeleton, this.params);
    this.rebuildMesh();
  }

  addBurlLayer() {
    this._pushUndo();
    layerNewBurl(this.skeleton, this.params);
    this.rebuildMesh();
  }

  undoSculpt() {
    if (this.history.length === 0) return false;
    this.skeleton = this.history.pop();
    this.rebuildMesh();
    return true;
  }

  resetSculpt() {
    this.history = [];
    this.regenerateSkeleton();
  }

  setSculptMode(enabled) {
    this.sculptController.setEnabled(enabled);
    this.onSculptStateChange?.(enabled);
  }

  setTurntable(flag) {
    this.turntable = flag;
  }

  scheduleRebuild() {
    if (this.pendingRebuild) return;
    this.pendingRebuild = true;
    requestAnimationFrame(() => {
      this.pendingRebuild = false;
      this.rebuildMesh();
    });
  }

  rebuildMesh() {
    const built = buildOakGeometry(this.skeleton, this.params);
    this.lastFoliageClusters = built.foliageClusters;

    if (this.woodMesh) {
      this.treeGroup.remove(this.woodMesh);
      this.woodMesh.geometry.dispose();
    }

    this.woodMesh = new THREE.Mesh(built.woodGeometry, this.barkMaterial);
    this.woodMesh.name = 'GnarledOakWood';
    this.woodMesh.castShadow = true;
    this.woodMesh.receiveShadow = true;
    this.treeGroup.add(this.woodMesh);

    this.sculptController.updateHandles(built.handles, built.guideCurves);
    this.rebuildFoliageOnly();
  }

  rebuildFoliageOnly() {
    if (this.foliageMesh) {
      this.treeGroup.remove(this.foliageMesh);
      this.foliageMesh.geometry.dispose();
    }

    const season = SEASONS.find((s) => s.id === this.activeSeasonId) || SEASONS[0];
    this.foliageMesh = buildOakFoliageMesh({
      sprigGeometry: this.sprigGeometry,
      material: this.foliageMaterial,
      foliageClusters: this.lastFoliageClusters || [],
      params: this.params,
      season
    });
    this.foliageMesh.name = 'OakLeafSprigs';
    this.treeGroup.add(this.foliageMesh);

    this.renderer.shadowMap.needsUpdate = true;
    this._emitStats();
  }

  _emitStats() {
    if (!this.onStats || !this.woodMesh) return;
    const woodTris = this.woodMesh.geometry.index
      ? this.woodMesh.geometry.index.count / 3
      : this.woodMesh.geometry.attributes.position.count / 3;
    const sprigCount = this.foliageMesh?.visible ? this.foliageMesh.count : 0;
    const leafCount = sprigCount * 7;
    this.onStats({
      boughs: this.skeleton.boughs.length,
      roots: this.skeleton.roots.length,
      burls: this.skeleton.burls.length,
      woodTris: Math.round(woodTris),
      leafCount
    });
  }

  frameTree() {
    if (!this.woodMesh) return;
    const box = new THREE.Box3().setFromObject(this.treeGroup);
    if (box.isEmpty()) return;

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Frame slightly lower in target on tall iPhone screens so the tree sits above the bottom dock
    const aspect = this.camera.aspect || 1;
    const isPortrait = aspect < 0.85;
    const targetY = center.y - (isPortrait ? size.y * 0.07 : 0.15);
    this.controls.target.set(center.x, Math.max(2.5, targetY), center.z);

    const vFovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const hFovRad = 2 * Math.atan(Math.tan(vFovRad * 0.5) * aspect);
    const horizSpan = Math.max(size.x, size.z);

    const fitVert = (size.y * 0.62) / Math.tan(vFovRad * 0.5);
    const fitHoriz = (horizSpan * 0.58) / Math.tan(hFovRad * 0.5);
    const fitDist = Math.max(fitVert, fitHoriz);
    const dist = THREE.MathUtils.clamp(fitDist * (isPortrait ? 1.06 : 1.04), 9.5, 29);

    this.camera.position.set(
      center.x + dist * 0.66,
      targetY + dist * 0.22,
      center.z + dist * 0.74
    );
    this.controls.update();
  }

  /**
   * Exports the sculpted ancient oak (wood + baked 3D leaf sprigs) as a standard binary .glb file.
   */
  async exportGLB() {
    const exportGroup = new THREE.Group();
    exportGroup.name = 'Silvan_Ancient_Oak';

    // Clone wood mesh with standard PBR material (without custom shader hooks) for universal GLTF compatibility
    if (this.woodMesh) {
      const exportWoodMat = new THREE.MeshStandardMaterial({
        map: this.barkTextures.map,
        normalMap: this.barkTextures.normalMap,
        roughness: 0.92,
        metalness: 0.02,
        vertexColors: true
      });
      const woodClone = new THREE.Mesh(this.woodMesh.geometry.clone(), exportWoodMat);
      woodClone.name = 'OakTrunkAndBoughs';
      exportGroup.add(woodClone);
    }

    // Bake instanced 3D leaf sprigs into one merged mesh with per-instance colors baked into vertex colors
    if (this.foliageMesh && this.foliageMesh.visible && this.foliageMesh.count > 0) {
      const baseSprig = this.sprigGeometry;
      const instCount = this.foliageMesh.count;
      const bakedParts = [];
      const mat4 = new THREE.Matrix4();
      const instColor = new THREE.Color();

      for (let i = 0; i < instCount; i++) {
        this.foliageMesh.getMatrixAt(i, mat4);
        this.foliageMesh.getColorAt(i, instColor);

        const g = baseSprig.clone();
        g.applyMatrix4(mat4);

        const cAttr = g.attributes.color;
        for (let v = 0; v < cAttr.count; v++) {
          cAttr.setXYZ(
            v,
            cAttr.getX(v) * instColor.r,
            cAttr.getY(v) * instColor.g,
            cAttr.getZ(v) * instColor.b
          );
        }
        bakedParts.push(g);
      }

      const mergedFoliage = mergeGeometries(bakedParts, false);
      bakedParts.forEach((g) => g.dispose());

      const exportLeafMat = new THREE.MeshStandardMaterial({
        map: this.leafTextures.map,
        normalMap: this.leafTextures.normalMap,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.65,
        metalness: 0.0,
        vertexColors: true
      });
      const foliageBakedMesh = new THREE.Mesh(mergedFoliage, exportLeafMat);
      foliageBakedMesh.name = 'Oak3DLeafSprigs';
      exportGroup.add(foliageBakedMesh);
    }

    const exporter = new GLTFExporter();
    const glbBuffer = await new Promise((resolve, reject) => {
      exporter.parse(
        exportGroup,
        (result) => resolve(result),
        (err) => reject(err),
        { binary: true }
      );
    });

    // Clean up temporary cloned geometries/materials
    exportGroup.traverse((obj) => {
      if (obj.isMesh) {
        obj.geometry.dispose();
        obj.material.dispose();
      }
    });

    const blob = new Blob([glbBuffer], { type: 'model/gltf-binary' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `silvan-oak-${this.activePresetId}-${this.params.seed}.glb`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  exportPNG() {
    const wasSculpting = this.sculptController.enabled;
    if (wasSculpting) this.sculptController.group.visible = false;
    this.renderer.render(this.scene, this.camera);
    const dataUrl = this.renderer.domElement.toDataURL('image/png');
    if (wasSculpting) this.sculptController.group.visible = true;

    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `silvan-oak-${this.activePresetId}-${this.params.seed}.png`;
    a.click();
  }

  getRecipeJSON() {
    return JSON.stringify(
      {
        preset: this.activePresetId,
        mood: this.activeMoodId,
        season: this.activeSeasonId,
        params: this.params,
        boughs: this.skeleton.boughs.length,
        roots: this.skeleton.roots.length,
        burls: this.skeleton.burls.length
      },
      null,
      2
    );
  }

  _onResize() {
    const w = this.container.clientWidth;
    const h = Math.max(1, this.container.clientHeight);
    this.isMobile = w < 768;
    this.camera.aspect = w / h;
    this.camera.fov = this.isMobile ? 46 : 40;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _animate() {
    const t0 = performance.now();
    const elapsed = this.clock.getElapsedTime();

    this.foliageMaterial.userData.uniforms.uTime.value = elapsed;
    this.environment.update(elapsed);

    if (this.turntable && !this.sculptController.activeHandle) {
      const target = this.controls.target;
      const offset = this.camera.position.clone().sub(target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.0028);
      this.camera.position.copy(target).add(offset);
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);

    const frameMs = performance.now() - t0;
    if (frameMs > 60) {
      setTimeout(() => requestAnimationFrame(this._animate), 32);
    } else {
      requestAnimationFrame(this._animate);
    }
  }
}
