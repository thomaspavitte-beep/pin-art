import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Critically-damped spring constants: omega = settle speed
const OMEGA = 14;
const K = OMEGA * OMEGA;
const C = 2 * OMEGA;

const PRESS_DURATION = 0.9; // seconds for the radial press-in wave to cross the board
const REST_EPS = 1e-3;

// Click ripple: expanding ring added on top of the base image
const RIPPLE_SPEED = 38; // board units / s
const RIPPLE_WIDTH = 10;
const RIPPLE_LIFE = 2.6;
const RIPPLE_TAU = 1.0;

// Cursor press: gaussian bump that pushes pins to full depth under the pointer
const PRESS_RADIUS = 9;

export class Board {
  constructor(scene, cols, rows, { travelMax = 8 } = {}) {
    this.cols = cols;
    this.rows = rows;
    this.count = cols * rows;
    this.travelMax = travelMax;
    this.depthScale = 6;

    this.cur = new Float32Array(this.count);
    this.vel = new Float32Array(this.count);
    this.base = new Float32Array(this.count); // image layer, in board units
    this.norm = new Float32Array(this.count); // last sampled image, 0..1
    this.delays = new Float32Array(this.count);
    this.pending = null; // { depths, elapsed } while a press-in wave is running
    this.ripples = []; // { x, y, t }
    this.press = { x: 0, y: 0, active: false };
    this.active = false;

    // Hex-packed pin positions, board centred on origin in the XY plane
    const dy = Math.sqrt(3) / 2;
    this.width = cols; // spacing = 1
    this.height = (rows - 1) * dy;
    this.px = new Float32Array(this.count);
    this.py = new Float32Array(this.count);
    let maxDist = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const x = c - (cols - 1) / 2 + (r % 2 ? 0.25 : -0.25);
        const y = (r - (rows - 1) / 2) * dy;
        this.px[i] = x;
        this.py[i] = y;
        const d = Math.hypot(x, y);
        if (d > maxDist) maxDist = d;
      }
    }
    // Press-in wave: delay grows with distance from centre
    for (let i = 0; i < this.count; i++) {
      this.delays[i] = (Math.hypot(this.px[i], this.py[i]) / maxDist) * PRESS_DURATION;
    }

    this.mesh = this._buildMesh();
    scene.add(this.mesh);
  }

  _buildMesh() {
    // Pin = shaft + round head, axis along +Z. Shaft is long enough to stay
    // hidden behind the face plate at full travel.
    const shaftLen = this.travelMax + 3;
    const shaft = new THREE.CylinderGeometry(0.3, 0.3, shaftLen, 8, 1, true);
    shaft.translate(0, -shaftLen / 2 + 0.1, 0); // top of shaft at y = 0.1
    const head = new THREE.SphereGeometry(0.48, 10, 8);
    head.translate(0, 0.5, 0);
    const geo = mergeGeometries([shaft, head]);
    geo.rotateX(Math.PI / 2); // +Y -> +Z

    this.offsets = new THREE.InstancedBufferAttribute(new Float32Array(this.count), 1);
    this.offsets.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('aOffset', this.offsets);

    const mat = new THREE.MeshStandardMaterial({
      color: 0xd4d6da,
      metalness: 0.9,
      roughness: 0.32,
    });
    this.uTravel = { value: this.depthScale };
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uTravel = this.uTravel;
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          '#include <common>\nattribute float aOffset;\nvarying float vOffset;'
        )
        .replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\ntransformed.z += aOffset;\nvOffset = aOffset;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform float uTravel;\nvarying float vOffset;'
        )
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float occ = smoothstep(-0.6, max(uTravel, 1.0), vOffset);
          diffuseColor.rgb *= mix(0.5, 1.0, occ);`
        );
    };

    const mesh = new THREE.InstancedMesh(geo, mat, this.count);
    const m = new THREE.Matrix4();
    for (let i = 0; i < this.count; i++) {
      m.makeTranslation(this.px[i], this.py[i], 0);
      mesh.setMatrixAt(i, m);
    }
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false; // aOffset moves verts in-shader; skip stale bounds

    // Shadow pass needs the same vertex displacement
    const depthMat = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depthMat.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aOffset;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += aOffset;');
    };
    mesh.customDepthMaterial = depthMat;

    return mesh;
  }

  /** Set the base image (Float32Array of 0..1). Live sources use wave: false. */
  setBase(norm, { wave = true } = {}) {
    this.norm.set(norm);
    if (wave) {
      const depths = new Float32Array(this.count);
      for (let i = 0; i < this.count; i++) depths[i] = norm[i] * this.depthScale;
      this.pending = { depths, elapsed: 0 };
    } else {
      this._rebase();
    }
    this.active = true;
  }

  /** Re-aim the base layer at norm * depthScale (no wave). */
  _rebase() {
    for (let i = 0; i < this.count; i++) this.base[i] = this.norm[i] * this.depthScale;
    this.pending = null;
    this.active = true;
  }

  setDepthScale(v) {
    this.depthScale = v;
    this.uTravel.value = v;
    this._rebase();
  }

  flatten() {
    this.norm.fill(0);
    const depths = new Float32Array(this.count);
    this.pending = { depths, elapsed: 0 };
    this.active = true;
  }

  setPress(x, y) {
    this.press.x = x;
    this.press.y = y;
    this.press.active = true;
    this.active = true;
  }

  clearPress() {
    if (this.press.active) {
      this.press.active = false;
      this.active = true;
    }
  }

  addRipple(x, y) {
    this.ripples.push({ x, y, t: 0 });
    this.active = true;
  }

  update(dt) {
    if (!this.active) return;

    if (this.pending) {
      this.pending.elapsed += dt;
      const t = this.pending.elapsed;
      for (let i = 0; i < this.count; i++) {
        if (t >= this.delays[i]) this.base[i] = this.pending.depths[i];
      }
      if (t >= PRESS_DURATION) this.pending = null;
    }

    // advance + expire ripples, precompute per-ripple ring params
    let ripples = null;
    if (this.ripples.length) {
      for (const r of this.ripples) r.t += dt;
      this.ripples = this.ripples.filter((r) => r.t < RIPPLE_LIFE);
      ripples = this.ripples.map((r) => ({
        x: r.x,
        y: r.y,
        radius: RIPPLE_SPEED * r.t,
        amp: this.depthScale * 1.1 * Math.exp(-r.t / RIPPLE_TAU),
      }));
    }
    const press = this.press.active ? this.press : null;
    const pressCut = (PRESS_RADIUS * 3) ** 2;
    const invPressVar = 1 / (PRESS_RADIUS * PRESS_RADIUS * 0.45);
    const invRippleVar = 1 / (RIPPLE_WIDTH * RIPPLE_WIDTH);

    const { cur, vel, base, px, py, travelMax } = this;
    let maxMove = 0;
    for (let i = 0; i < this.count; i++) {
      let T = base[i];

      if (ripples) {
        for (const r of ripples) {
          const dx = px[i] - r.x;
          const dy = py[i] - r.y;
          const g = Math.sqrt(dx * dx + dy * dy) - r.radius;
          T += r.amp * Math.exp(-g * g * invRippleVar);
        }
      }
      if (T > travelMax) T = travelMax;
      else if (T < 0) T = 0;

      if (press) {
        const dx = px[i] - press.x;
        const dy = py[i] - press.y;
        const d2 = dx * dx + dy * dy;
        if (d2 < pressCut) {
          const pt = this.depthScale * Math.exp(-d2 * invPressVar);
          if (pt > T) T = pt;
        }
      }

      const x = cur[i];
      const err = T - x;
      const v = vel[i] + (K * err - C * vel[i]) * dt;
      vel[i] = v;
      cur[i] = x + v * dt;
      const move = Math.abs(err) + Math.abs(v);
      if (move > maxMove) maxMove = move;
    }

    this.offsets.array.set(cur);
    this.offsets.needsUpdate = true;

    if (!this.pending && !ripples && !press && maxMove < REST_EPS) this.active = false;
  }
}
