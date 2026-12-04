// src/games/meteor-defense/scene.ts
// Thin three.js render layer for meteor defense. Game rules live in logic.ts;
// this module only draws logic state. It is intentionally untested — WebGL is
// unavailable under jsdom — so it must stay free of game logic (the DOM
// fallback in the component renders the same state without WebGL).

import * as THREE from 'three';
import { METEOR_KM_AT_SPAWN, type Meteor, type MeteorPos } from './logic';

export interface SceneFrame {
  meteors: readonly Meteor[];
  targetId: number | null;
  /** Typed characters of the locked target word (drives label highlighting). */
  targetTyped: number;
  shields: number;
  /** Tractor-beam time left in ms; >0 shows the beam cone. */
  slowMs: number;
}

const SPAWN_Z = -34;
const STATION_Z = -2;
const LANE_SPREAD = 6;
const MAX_LASERS = 3;
const MAX_BURSTS = 6;

/** Label sprites keep a roughly constant on-screen size: world height per
 *  unit of camera distance for ~10% of the stage height at 55° vfov
 *  (0.10 * 2 * tan(27.5°)), with a floor so close-ups stay dramatic. */
const LABEL_HEIGHT_PER_DIST = 0.104;
const LABEL_MIN_HEIGHT = 1.5;
const LABEL_ASPECT = 288 / 96; // label canvas is 288x96 (word + distance lines)
/** Rocks grow as they approach: an incoming meteor reads as a rising threat. */
const ROCK_BASE_RADIUS = 0.85;
const ROCK_GROWTH = 0.9; // +90% radius by the time it reaches the station
/** Camera shake duration after a station hit (skipped in reduced motion). */
const HIT_SHAKE_MS = 320;
const MELTDOWN_SHAKE_MS = 1200;

interface MeteorVisual {
  group: THREE.Group;
  rock: THREE.Mesh;
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  label: HTMLCanvasElement;
  word: string;
  golden: boolean;
  lastTyped: number;
  lastKm: number;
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
  private readonly hitFlash: THREE.PointLight;
  private readonly beamCone: THREE.Mesh;
  private stationDomeMaterial: THREE.MeshStandardMaterial | null = null;
  private shakeLeftMs = 0;

  private readonly visuals = new Map<number, MeteorVisual>();

  private readonly lasers: { mesh: THREE.Mesh; ttlMs: number }[] = [];
  private readonly bursts: { points: THREE.Points | THREE.Mesh; velocities: Float32Array; ttlMs: number; ttl0: number }[] = [];
  private readonly fireworks: { x: number; y: number; z: number; color: number; delayMs: number }[] = [];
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

    // Station-hit flash: a red light over the base that spikes on impact.
    this.hitFlash = new THREE.PointLight(0xff4433, 0, 26);
    this.hitFlash.position.set(0, 3.2, STATION_Z + 1);
    this.scene.add(this.hitFlash);

    // Tractor beam: a translucent cone over the base while the beam lasts.
    this.beamCone = new THREE.Mesh(
      new THREE.ConeGeometry(4.4, 7, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0x7fe7c4, transparent: true, opacity: 0.12,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    this.beamCone.position.set(0, 3.9, STATION_Z - 4);
    this.beamCone.visible = false;
    this.scene.add(this.beamCone);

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
      // The distance readout ticks down as the meteor closes in; redraw only
      // when the rounded value (or the typed state) actually changes.
      const km = Math.round(METEOR_KM_AT_SPAWN * (1 - m.progress) * 10) / 10;
      if (isTarget !== v.isTarget || (isTarget && frame.targetTyped !== v.lastTyped) || km !== v.lastKm) {
        v.isTarget = isTarget;
        v.lastTyped = isTarget ? frame.targetTyped : 0;
        v.lastKm = km;
        this.drawLabel(v, v.lastTyped, km);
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

    // Tractor beam cone while the slow effect lasts.
    this.beamCone.visible = frame.slowMs > 0;

    // Impact shake: the camera trembles briefly after a station hit.
    if (this.shakeLeftMs > 0) {
      this.shakeLeftMs = Math.max(0, this.shakeLeftMs - dtMs);
      const amp = this.reducedMotion ? 0 : 0.16 * (this.shakeLeftMs / HIT_SHAKE_MS);
      this.camera.position.set(
        (Math.random() - 0.5) * amp,
        3.6 + (Math.random() - 0.5) * amp,
        9,
      );
      this.camera.lookAt(0, 2.3, -14);
    }

    // The hit flash decays back to dark.
    if (this.hitFlash.intensity > 0) {
      this.hitFlash.intensity = Math.max(0, this.hitFlash.intensity - dtMs * 0.03);
    }

    if (!this.reducedMotion) {
      this.stars.rotation.y += dtMs * 0.000012;
      this.stationRing.rotation.z += dtMs * 0.001;
    }

    this.stepFireworks(dtMs);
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
      this.bursts.push({ points: ring, velocities: new Float32Array(0), ttlMs: 260, ttl0: 260 });
      return;
    }
    this.spawnBurst(p, 0xffb066, 42, 0.16);
  }

  /** A meteor got through: sparks at the dome, red flash, camera shake. */
  stationHit(): void {
    if (this.disposed) return;
    this.shakeLeftMs = Math.max(this.shakeLeftMs, HIT_SHAKE_MS);
    this.hitFlash.intensity = 30;
    if (this.reducedMotion) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.5, 0.62, 24),
        new THREE.MeshBasicMaterial({ color: 0xff5533, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
      );
      ring.position.set(0, 1.4, STATION_Z);
      ring.lookAt(this.camera.position);
      this.scene.add(ring);
      this.bursts.push({ points: ring, velocities: new Float32Array(0), ttlMs: 260, ttl0: 260 });
      return;
    }
    this.spawnBurst(new THREE.Vector3(0, 1.4, STATION_Z), 0xff5533, 30, 0.14);
  }

  /** Ion burst: a cyan shockwave ring sweeps out from the station. */
  ionBurst(): void {
    if (this.disposed) return;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 0.9, 40),
      new THREE.MeshBasicMaterial({ color: 0x7fe7c4, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
    );
    ring.position.set(0, 1.6, STATION_Z);
    ring.rotation.x = -Math.PI / 2;
    this.scene.add(ring);
    this.bursts.push({ points: ring, velocities: new Float32Array(0), ttlMs: 600, ttl0: 600 });
    this.hitFlash.intensity = 12;
  }

  /** All shields down: the dome goes dark under a big slow explosion. */
  meltdown(): void {
    if (this.disposed) return;
    this.shakeLeftMs = Math.max(this.shakeLeftMs, MELTDOWN_SHAKE_MS);
    this.hitFlash.intensity = 60;
    if (this.stationDomeMaterial) {
      this.stationDomeMaterial.emissiveIntensity = 0.05;
    }
    if (this.reducedMotion) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.2, 1.5, 32),
        new THREE.MeshBasicMaterial({ color: 0xff5533, transparent: true, opacity: 0.9, side: THREE.DoubleSide }),
      );
      ring.position.set(0, 1.6, STATION_Z);
      ring.lookAt(this.camera.position);
      this.scene.add(ring);
      this.bursts.push({ points: ring, velocities: new Float32Array(0), ttlMs: 800, ttl0: 800 });
      return;
    }
    this.spawnBurst(new THREE.Vector3(0, 1.6, STATION_Z), 0xff7733, 72, 0.24);
    this.spawnBurst(new THREE.Vector3(0, 2.2, STATION_Z - 1), 0xff4433, 48, 0.18);
  }

  /** Sector saved: staggered confetti over the station. */
  celebrate(): void {
    if (this.disposed) return;
    const colors = [0xffd54f, 0x7fe7c4, 0x9ad6ff, 0xff8fb0];
    for (let i = 0; i < 4; i++) {
      this.fireworks.push({
        x: (Math.random() - 0.5) * 8,
        y: 3 + Math.random() * 2.5,
        z: STATION_Z - 2 - Math.random() * 4,
        color: colors[i % colors.length],
        delayMs: i * 170,
      });
    }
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
    const domeMaterial = new THREE.MeshStandardMaterial({
      color: 0x1d9e75, emissive: 0x1d9e75, emissiveIntensity: 0.55, roughness: 0.35,
    });
    this.stationDomeMaterial = domeMaterial;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.72, 20, 16, 0, Math.PI * 2, 0, Math.PI / 2),
      domeMaterial,
    );
    dome.position.y = 0.6;
    group.add(base, dome);
    group.position.set(0, 0, STATION_Z);
    return group;
  }

  private addMeteor(m: Meteor): MeteorVisual {
    const group = new THREE.Group();
    group.userData.id = m.id;
    const golden = m.powerUp !== null;
    const rock = new THREE.Mesh(
      new THREE.IcosahedronGeometry(ROCK_BASE_RADIUS, 0),
      new THREE.MeshStandardMaterial({
        color: golden ? 0xb0842f : 0x8a5a34,
        roughness: 0.9,
        emissive: golden ? 0xef9f27 : 0xff7733,
        emissiveIntensity: golden ? 0.5 : 0.25,
      }),
    );
    const label = document.createElement('canvas');
    label.width = 288;
    label.height = 96;
    const texture = new THREE.CanvasTexture(label);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
    sprite.scale.set(LABEL_MIN_HEIGHT * LABEL_ASPECT, LABEL_MIN_HEIGHT, 1);
    sprite.position.y = 0.95;
    group.add(rock, sprite);
    this.scene.add(group);
    const v: MeteorVisual = {
      group, rock, sprite, texture, label,
      word: m.word, golden, lastTyped: 0, lastKm: -1, isTarget: false,
    };
    this.visuals.set(m.id, v);
    this.drawLabel(v, 0, METEOR_KM_AT_SPAWN);
    v.lastKm = METEOR_KM_AT_SPAWN;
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

  private drawLabel(v: MeteorVisual, typed: number, km: number): void {
    const ctx = v.label.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, v.label.width, v.label.height);
    const cx = v.label.width / 2;

    // Word line.
    ctx.font = '700 40px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const wordY = 34;
    ctx.fillStyle = 'rgba(6, 10, 20, 0.85)';
    ctx.fillText(v.word, cx + 2, wordY + 2);
    const typedWidth = ctx.measureText(v.word.slice(0, typed)).width;
    const fullWidth = ctx.measureText(v.word).width;
    const startX = cx - fullWidth / 2;
    ctx.fillStyle = '#7fe7c4';
    ctx.fillText(v.word.slice(0, typed), startX + typedWidth / 2, wordY);
    ctx.fillStyle = v.golden ? '#ffd54f' : '#ffffff';
    ctx.fillText(v.word.slice(typed), startX + typedWidth + (fullWidth - typedWidth) / 2, wordY);

    // Distance line: ticks down as the meteor closes in.
    ctx.font = '700 24px ui-monospace, Menlo, monospace';
    ctx.fillStyle = v.golden ? '#e8c36a' : '#9db4d0';
    ctx.fillText(`${km.toFixed(1)} km`, cx, 74);
    v.texture.needsUpdate = true;
  }

  private spawnBurst(at: THREE.Vector3, color: number, count: number, size: number): void {
    if (this.bursts.length >= MAX_BURSTS) return;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = at.x; positions[i * 3 + 1] = at.y; positions[i * 3 + 2] = at.z;
      velocities[i * 3] = (Math.random() - 0.5) * 7;
      velocities[i * 3 + 1] = Math.random() * 5;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 7;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color, size, transparent: true, opacity: 1 }),
    );
    this.scene.add(points);
    this.bursts.push({ points, velocities, ttlMs: 700, ttl0: 700 });
  }

  private stepFireworks(dtMs: number): void {
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const fw = this.fireworks[i];
      fw.delayMs -= dtMs;
      if (fw.delayMs <= 0) {
        this.spawnBurst(new THREE.Vector3(fw.x, fw.y, fw.z), fw.color, 48, 0.16);
        this.fireworks.splice(i, 1);
      }
    }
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
        (b.points.material as THREE.PointsMaterial).opacity = Math.max(0, b.ttlMs / b.ttl0);
      } else {
        const ring = b.points;
        ring.scale.multiplyScalar(1 + dtMs * 0.004);
        (ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, b.ttlMs / b.ttl0) * 0.85;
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
