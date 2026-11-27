// src/games/meteor-defense/scene.ts
// Thin three.js render layer for meteor defense. Game rules live in logic.ts;
// this module only draws logic state. It is intentionally untested — WebGL is
// unavailable under jsdom — so it must stay free of game logic (the DOM
// fallback in the component renders the same state without WebGL).

import * as THREE from 'three';
import type { Meteor, MeteorPos } from './logic';

export interface SceneFrame {
  meteors: readonly Meteor[];
  targetId: number | null;
  /** Typed characters of the locked target word (drives label highlighting). */
  targetTyped: number;
  shields: number;
}

const SPAWN_Z = -34;
const STATION_Z = -2;
const LANE_SPREAD = 6;
const MAX_LASERS = 3;
const MAX_BURSTS = 4;

/** Label sprites keep a roughly constant on-screen size: world height per
 *  unit of camera distance for ~10% of the stage height at 55° vfov
 *  (0.10 * 2 * tan(27.5°)), with a floor so close-ups stay dramatic. */
const LABEL_HEIGHT_PER_DIST = 0.104;
const LABEL_MIN_HEIGHT = 1.5;
const LABEL_ASPECT = 288 / 72; // label canvas is 288x72
/** Rocks grow as they approach: an incoming meteor reads as a rising threat. */
const ROCK_BASE_RADIUS = 0.85;
const ROCK_GROWTH = 0.9; // +90% radius by the time it reaches the station

interface MeteorVisual {
  group: THREE.Group;
  rock: THREE.Mesh;
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  label: HTMLCanvasElement;
  word: string;
  lastTyped: number;
  isTarget: boolean;
}

export class MeteorScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly reducedMotion: boolean;

  private readonly stars: THREE.Points;
  private readonly stationRing: THREE.Mesh;
  private readonly shieldOrbs: THREE.Mesh[] = [];
  private readonly targetRing: THREE.Mesh;

  private readonly visuals = new Map<number, MeteorVisual>();

  private readonly lasers: { mesh: THREE.Mesh; ttlMs: number }[] = [];
  private readonly bursts: { points: THREE.Points | THREE.Mesh; velocities: Float32Array; ttlMs: number }[] = [];
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean }) {
    this.reducedMotion = opts.reducedMotion;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio ?? 1, 2));

    this.scene.background = new THREE.Color(0x0a0f1e);
    this.scene.fog = new THREE.Fog(0x0a0f1e, 24, 70);

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 200);
    this.camera.position.set(0, 3.6, 9);
    this.camera.lookAt(0, 2.3, -14);

    this.scene.add(new THREE.AmbientLight(0x8899bb, 0.7));
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(4, 8, 6);
    this.scene.add(key);
    const glow = new THREE.PointLight(0x1d9e75, 14, 18);
    glow.position.set(0, 1.4, STATION_Z);
    this.scene.add(glow);

    this.stars = this.buildStars();
    this.scene.add(this.stars);

    const grid = new THREE.GridHelper(140, 46, 0x2a3a5c, 0x1a2438);
    grid.position.y = 0;
    this.scene.add(grid);

    this.scene.add(this.buildStation());

    this.stationRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.05, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0x1d9e75, transparent: true, opacity: 0.8 }),
    );
    this.stationRing.rotation.x = Math.PI / 2;
    this.stationRing.position.set(0, 0.85, STATION_Z);
    this.scene.add(this.stationRing);

    for (let i = 0; i < 3; i++) {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 12, 12),
        new THREE.MeshBasicMaterial({ color: 0x378add, transparent: true }),
      );
      orb.position.set((i - 1) * 0.7, 2.6, STATION_Z - 0.6);
      this.shieldOrbs.push(orb);
      this.scene.add(orb);
    }

    this.targetRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.0, 0.06, 8, 40),
      new THREE.MeshBasicMaterial({ color: 0xef9f27, transparent: true, opacity: 0.95 }),
    );
    this.targetRing.visible = false;
    this.scene.add(this.targetRing);
  }

  /** Map a logic position to its 3D place: meteors converge toward the station. */
  private positionOf(at: MeteorPos, out: THREE.Vector3): THREE.Vector3 {
    // Partial convergence: lanes keep 60% of their spread mid-flight so the
    // constant-size word labels don't stack on top of each other.
    const converge = 1 - at.progress * 0.6;
    return out.set(at.lane * LANE_SPREAD * converge, 2.3 + 0.8 * at.progress, SPAWN_Z + (STATION_Z - SPAWN_Z) * at.progress);
  }

  /** Sync meshes with logic state and advance transient effects. */
  render(frame: SceneFrame, dtMs: number): void {
    if (this.disposed) return;
    const seen = new Set<number>();
    const pos = new THREE.Vector3();

    for (const m of frame.meteors) {
      seen.add(m.id);
      let v = this.visuals.get(m.id);
      if (!v) v = this.addMeteor(m);
      this.positionOf(m, pos);
      v.group.position.copy(pos);
      if (!this.reducedMotion) {
        v.group.rotation.x += dtMs * 0.0012;
        v.group.rotation.y += dtMs * 0.0016;
      }
      const isTarget = frame.targetId === m.id;
      if (isTarget !== v.isTarget || (isTarget && frame.targetTyped !== v.lastTyped)) {
        v.isTarget = isTarget;
        v.lastTyped = isTarget ? frame.targetTyped : 0;
        this.drawLabel(v, isTarget ? frame.targetTyped : 0);
      }
      // Rocks grow as they close in; the label floats just above the grown
      // rock (its own half-height included, so the two never overlap).
      const rockR = ROCK_BASE_RADIUS * (1 + m.progress * ROCK_GROWTH);
      v.rock.scale.setScalar(1 + m.progress * ROCK_GROWTH);
      // Distance-compensated label: roughly constant on-screen size along
      // the whole flight path, slightly larger when it's the locked target.
      const dist = this.camera.position.distanceTo(pos);
      const h = Math.max(LABEL_MIN_HEIGHT, dist * LABEL_HEIGHT_PER_DIST) * (isTarget ? 1.15 : 1);
      v.sprite.scale.set(h * LABEL_ASPECT, h, 1);
      v.sprite.position.y = rockR + h / 2 + 0.18;
    }

    for (const [id, v] of this.visuals) {
      if (!seen.has(id)) {
        this.removeMeteor(id, v);
      }
    }

    // Target ring follows the locked meteor and grows with the rock.
    const target = frame.meteors.find((m) => m.id === frame.targetId);
    if (target) {
      this.targetRing.visible = true;
      this.positionOf(target, pos);
      this.targetRing.position.copy(pos);
      this.targetRing.scale.setScalar(1 + target.progress * ROCK_GROWTH);
      if (!this.reducedMotion) this.targetRing.rotation.z += dtMs * 0.004;
    } else {
      this.targetRing.visible = false;
    }

    // Shield orbs dim as shields are lost.
    for (let i = 0; i < this.shieldOrbs.length; i++) {
      const mat = this.shieldOrbs[i].material as THREE.MeshBasicMaterial;
      mat.opacity = i < frame.shields ? 0.95 : 0.12;
    }

    if (!this.reducedMotion) {
      this.stars.rotation.y += dtMs * 0.000012;
      this.stationRing.rotation.z += dtMs * 0.001;
    }

    this.stepEffects(dtMs);
    this.renderer.render(this.scene, this.camera);
  }

  /** Laser strike from the station to a meteor (fired on each correct key). */
  zap(at: MeteorPos): void {
    if (this.disposed || this.lasers.length >= MAX_LASERS) return;
    const from = new THREE.Vector3(0, 1.3, STATION_Z);
    const to = this.positionOf(at, new THREE.Vector3());
    const dir = to.clone().sub(from);
    const length = dir.length();
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, length, 6),
      new THREE.MeshBasicMaterial({ color: 0x7fe7c4, transparent: true, opacity: 0.9 }),
    );
    mesh.position.copy(from).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    this.scene.add(mesh);
    this.lasers.push({ mesh, ttlMs: 110 });
  }

  /** Particle burst where a meteor was destroyed (or landed, at the base). */
  explode(at: MeteorPos): void {
    if (this.disposed) return;
    const p = this.positionOf(at, new THREE.Vector3());
    if (this.reducedMotion) {
      // Calm mode: a brief expanding ring, no particles.
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.5, 0.62, 24),
        new THREE.MeshBasicMaterial({ color: 0xef9f27, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
      );
      ring.position.copy(p);
      ring.lookAt(this.camera.position);
      this.scene.add(ring);
      this.bursts.push({ points: ring, velocities: new Float32Array(0), ttlMs: 260 });
      return;
    }
    if (this.bursts.length >= MAX_BURSTS) return;
    const count = 42;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = p.x; positions[i * 3 + 1] = p.y; positions[i * 3 + 2] = p.z;
      velocities[i * 3] = (Math.random() - 0.5) * 7;
      velocities[i * 3 + 1] = Math.random() * 5;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 7;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color: 0xffb066, size: 0.16, transparent: true, opacity: 1 }),
    );
    this.scene.add(points);
    this.bursts.push({ points, velocities, ttlMs: 700 });
  }

  resize(w: number, h: number): void {
    if (this.disposed || w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const [id, v] of [...this.visuals]) this.removeMeteor(id, v);
    this.visuals.clear();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
    this.renderer.dispose();
  }

  // --- internals ---

  private buildStars(): THREE.Points {
    const count = 900;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 130;
      positions[i * 3 + 1] = Math.random() * 46;
      positions[i * 3 + 2] = -Math.random() * 90 + 4;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return new THREE.Points(geometry, new THREE.PointsMaterial({
      color: 0xdde7ff, size: 0.14, transparent: true, opacity: 0.85,
      sizeAttenuation: true,
    }));
  }

  private buildStation(): THREE.Group {
    const group = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(1.35, 1.7, 0.6, 14),
      new THREE.MeshStandardMaterial({ color: 0x33455f, roughness: 0.6, metalness: 0.2 }),
    );
    base.position.y = 0.3;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 20, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({
        color: 0x1d9e75, emissive: 0x1d9e75, emissiveIntensity: 0.55, roughness: 0.35,
      }),
    );
    dome.position.y = 0.6;
    group.add(base, dome);
    group.position.set(0, 0, STATION_Z);
    return group;
  }

  private addMeteor(m: Meteor): MeteorVisual {
    const group = new THREE.Group();
    group.userData.id = m.id;
    const rock = new THREE.Mesh(
      new THREE.IcosahedronGeometry(ROCK_BASE_RADIUS, 0),
      new THREE.MeshStandardMaterial({
        color: 0x8a5a34, roughness: 0.9, emissive: 0xff7733, emissiveIntensity: 0.25,
      }),
    );
    const label = document.createElement('canvas');
    label.width = 288;
    label.height = 72;
    const texture = new THREE.CanvasTexture(label);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
    sprite.scale.set(LABEL_MIN_HEIGHT * LABEL_ASPECT, LABEL_MIN_HEIGHT, 1);
    sprite.position.y = 0.95;
    group.add(rock, sprite);
    this.scene.add(group);
    const v: MeteorVisual = { group, rock, sprite, texture, label, word: m.word, lastTyped: 0, isTarget: false };
    this.visuals.set(m.id, v);
    this.drawLabel(v, 0);
    return v;
  }

  private removeMeteor(id: number, v: MeteorVisual): void {
    this.scene.remove(v.group);
    v.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    v.texture.dispose();
    (v.sprite.material).dispose();
    this.visuals.delete(id);
  }

  private drawLabel(v: MeteorVisual, typed: number): void {
    const ctx = v.label.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, v.label.width, v.label.height);
    ctx.font = '700 40px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cx = v.label.width / 2;
    const cy = v.label.height / 2;
    ctx.fillStyle = 'rgba(6, 10, 20, 0.85)';
    ctx.fillText(v.word, cx + 2, cy + 2);
    const typedWidth = ctx.measureText(v.word.slice(0, typed)).width;
    const fullWidth = ctx.measureText(v.word).width;
    const startX = cx - fullWidth / 2;
    ctx.fillStyle = '#7fe7c4';
    ctx.fillText(v.word.slice(0, typed), startX + typedWidth / 2, cy);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(v.word.slice(typed), startX + typedWidth + (fullWidth - typedWidth) / 2, cy);
    v.texture.needsUpdate = true;
  }

  private stepEffects(dtMs: number): void {
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      l.ttlMs -= dtMs;
      const mat = l.mesh.material as THREE.MeshBasicMaterial;
      mat.opacity = Math.max(0, l.ttlMs / 110) * 0.9;
      if (l.ttlMs <= 0) {
        this.scene.remove(l.mesh);
        l.mesh.geometry.dispose();
        mat.dispose();
        this.lasers.splice(i, 1);
      }
    }
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i];
      b.ttlMs -= dtMs;
      if (b.points instanceof THREE.Points) {
        const positions = b.points.geometry.getAttribute('position') as THREE.BufferAttribute;
        const arr = positions.array as Float32Array;
        const seconds = dtMs / 1000;
        for (let p = 0; p < arr.length; p += 3) {
          arr[p] += b.velocities[p] * seconds;
          arr[p + 1] += (b.velocities[p + 1] - 4.5 * seconds * seconds * 60) * seconds;
          arr[p + 2] += b.velocities[p + 2] * seconds;
        }
        positions.needsUpdate = true;
        (b.points.material as THREE.PointsMaterial).opacity = Math.max(0, b.ttlMs / 700);
      } else {
        const ring = b.points;
        ring.scale.multiplyScalar(1 + dtMs * 0.004);
        (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, b.ttlMs / 260) * 0.85;
      }
      if (b.ttlMs <= 0) {
        this.scene.remove(b.points);
        if (b.points instanceof THREE.Points) {
          b.points.geometry.dispose();
          (b.points.material as THREE.PointsMaterial).dispose();
        } else {
          (b.points).geometry.dispose();
          ((b.points).material as THREE.MeshBasicMaterial).dispose();
        }
        this.bursts.splice(i, 1);
      }
    }
  }
}
