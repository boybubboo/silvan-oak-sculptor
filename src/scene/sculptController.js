import * as THREE from 'three';

const HANDLE_COLORS = {
  trunk: '#f4c96b',
  bough: '#f29a4b',
  root: '#8fd182'
};

/**
 * Interactive 3D spline handle & guide curve controller optimized for both iPhone touch
 * (generous 38px screen-space hit radius) and desktop mouse dragging.
 */
export class SculptController {
  constructor({ scene, camera, domElement, controls, onDragStart, onDragMove, onDragEnd }) {
    this.scene = scene;
    this.camera = camera;
    this.domElement = domElement;
    this.controls = controls;
    this.onDragStart = onDragStart;
    this.onDragMove = onDragMove;
    this.onDragEnd = onDragEnd;

    this.enabled = false;
    this.handles = [];
    this.activeHandle = null;
    this.activePointerId = null;

    this.group = new THREE.Group();
    this.group.visible = false;
    this.scene.add(this.group);

    this.dragPlane = new THREE.Plane();
    this.raycaster = new THREE.Raycaster();
    this.ndc = new THREE.Vector2();
    this.hitPoint = new THREE.Vector3();
    this.dragOffset = new THREE.Vector3();
    this.projected = new THREE.Vector3();

    this.nodeGeo = new THREE.SphereGeometry(0.18, 16, 12);
    this.haloGeo = new THREE.RingGeometry(0.24, 0.31, 20);
    this.materials = {
      trunk: new THREE.MeshBasicMaterial({ color: HANDLE_COLORS.trunk, depthTest: false }),
      bough: new THREE.MeshBasicMaterial({ color: HANDLE_COLORS.bough, depthTest: false }),
      root: new THREE.MeshBasicMaterial({ color: HANDLE_COLORS.root, depthTest: false }),
      active: new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false })
    };
    this.lineMaterials = {
      trunk: new THREE.LineBasicMaterial({ color: '#f4c96b', transparent: true, opacity: 0.72, depthTest: false }),
      bough: new THREE.LineBasicMaterial({ color: '#f29a4b', transparent: true, opacity: 0.52, depthTest: false }),
      root: new THREE.LineBasicMaterial({ color: '#8fd182', transparent: true, opacity: 0.52, depthTest: false })
    };

    this._onPointerDown = this._onPointerDown.bind(this);
    this._onPointerMove = this._onPointerMove.bind(this);
    this._onPointerUp = this._onPointerUp.bind(this);

    domElement.addEventListener('pointerdown', this._onPointerDown, { passive: false });
    window.addEventListener('pointermove', this._onPointerMove, { passive: false });
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
  }

  setEnabled(flag) {
    this.enabled = flag;
    this.group.visible = flag;
    if (!flag && this.activeHandle) {
      this._endDrag();
    }
  }

  updateHandles(handles, guideCurves) {
    // Clear existing guide meshes
    while (this.group.children.length > 0) {
      const child = this.group.children.pop();
      if (child.isLine) {
        child.geometry.dispose();
      }
    }

    this.handles = handles.map((h) => ({ ...h, mesh: null }));

    // Draw glowing spline guides
    for (const gc of guideCurves) {
      const pts = gc.curve.getPoints(22);
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const line = new THREE.Line(geo, this.lineMaterials[gc.kind] || this.lineMaterials.bough);
      line.renderOrder = 990;
      this.group.add(line);
    }

    // Draw glowing draggable spline nodes
    for (const h of this.handles) {
      const isSelected = this.activeHandle && this.activeHandle.id === h.id;
      const mat = isSelected ? this.materials.active : this.materials[h.kind] || this.materials.bough;
      const mesh = new THREE.Mesh(this.nodeGeo, mat);
      mesh.position.copy(h.position);
      mesh.scale.setScalar(isSelected ? 1.38 : h.kind === 'trunk' ? 1.12 : 0.96);
      mesh.renderOrder = 999;
      this.group.add(mesh);
      h.mesh = mesh;
    }
  }

  _findClosestHandle(clientX, clientY) {
    const rect = this.domElement.getBoundingClientRect();
    const hitRadiusPx = 38; // Generous iPhone thumb touch target
    let best = null;
    let bestDist = hitRadiusPx;

    for (const h of this.handles) {
      this.projected.copy(h.position).project(this.camera);
      if (this.projected.z > 1) continue;
      const sx = (this.projected.x * 0.5 + 0.5) * rect.width + rect.left;
      const sy = (-this.projected.y * 0.5 + 0.5) * rect.height + rect.top;
      const dist = Math.hypot(clientX - sx, clientY - sy);
      if (dist < bestDist) {
        bestDist = dist;
        best = h;
      }
    }
    return best;
  }

  _setRayFromPointer(clientX, clientY) {
    const rect = this.domElement.getBoundingClientRect();
    this.ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.ndc, this.camera);
  }

  _onPointerDown(e) {
    if (!this.enabled || this.activePointerId !== null) return;
    const hit = this._findClosestHandle(e.clientX, e.clientY);
    if (!hit) return;

    e.preventDefault();
    e.stopPropagation();

    this.activeHandle = hit;
    this.activePointerId = e.pointerId;
    this.controls.enabled = false;

    // Drag in a camera-facing plane passing through the selected handle
    const camDir = new THREE.Vector3();
    this.camera.getWorldDirection(camDir);
    this.dragPlane.setFromNormalAndCoplanarPoint(camDir, hit.position);

    this._setRayFromPointer(e.clientX, e.clientY);
    if (this.raycaster.ray.intersectPlane(this.dragPlane, this.hitPoint)) {
      this.dragOffset.copy(hit.position).sub(this.hitPoint);
    } else {
      this.dragOffset.set(0, 0, 0);
    }

    if (hit.mesh) {
      hit.mesh.material = this.materials.active;
      hit.mesh.scale.setScalar(1.38);
    }

    this.onDragStart?.(hit);
  }

  _onPointerMove(e) {
    if (!this.activeHandle || e.pointerId !== this.activePointerId) return;
    e.preventDefault();
    this._setRayFromPointer(e.clientX, e.clientY);
    if (this.raycaster.ray.intersectPlane(this.dragPlane, this.hitPoint)) {
      const targetPos = this.hitPoint.clone().add(this.dragOffset);
      // Soft safety bounds so nodes never fly into infinity
      targetPos.x = THREE.MathUtils.clamp(targetPos.x, -9, 9);
      targetPos.z = THREE.MathUtils.clamp(targetPos.z, -9, 9);
      targetPos.y = THREE.MathUtils.clamp(targetPos.y, -0.3, 13.5);
      this.onDragMove?.(this.activeHandle, targetPos);
    }
  }

  _onPointerUp(e) {
    if (this.activePointerId === null || e.pointerId !== this.activePointerId) return;
    this._endDrag();
  }

  _endDrag() {
    const finished = this.activeHandle;
    this.activeHandle = null;
    this.activePointerId = null;
    this.controls.enabled = true;
    if (finished) {
      this.onDragEnd?.(finished);
    }
  }

  dispose() {
    this.domElement.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
  }
}
