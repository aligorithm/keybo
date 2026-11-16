// src/games/balloon-pop/scene.ts
// Thin three.js render layer for balloon pop. Game rules live in logic.ts;
// this module only draws logic state. Intentionally untested — WebGL is
// unavailable under jsdom — so it must stay free of game logic (the DOM
// fallback in the component renders the same state without WebGL).

import * as THREE from 'three';
import type { Balloon } from './logic';

export interface SceneFrame {
  balloons: readonly Balloon[];
  targetId: number | null;
  /** Typed characters of the locked word (drives label highlighting). */
  targetTyped: number;
}

const FLOOR_Y = -3;
const TOP_Y = 6.5;
const COLUMN_SPREAD = 3.4;
const BALLOON_Z = -5;
const MAX_BURSTS = 6;

const PALETTE = [0xef5da8, 0x4fc3f7, 0xffd54f, 0x81c784, 0xba68c8];

interface BalloonVisual {
  group: THREE.Group;
  body: THREE.Mesh;
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  label: HTMLCanvasElement;
  word: string;
  isTarget: boolean;
  lastTyped: number;
}

interface Firework {
  x: number;
  y: number;
  color: number;
  delayMs: number;
}

export class BalloonScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly reducedMotion: boolean;

  private readonly clouds: THREE.Mesh[] = [];
  private readonly visuals = new Map<number, BalloonVisual>();

  private readonly bursts: { points: THREE.Points | THREE.Mesh; velocities: Float32Array; ttlMs: number }[] = [];
  private readonly fireworks: Firework[] = [];
  private phase = 0;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean }) {
    this.reducedMotion = opts.reducedMotion;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio ?? 1, 2));

    this.scene.background = new THREE.Color(0xbfe0f5);
    this.scene.fog = new THREE.Fog(0xbfe0f5, 12, 40);

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
    this.camera.position.set(0, 1.5, 7);
    this.camera.lookAt(0, 1.8, -5);

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.75));
    const sun = new THREE.DirectionalLight(0xfff3d6, 1.2);
    sun.position.set(4, 9, 5);
    this.scene.add(sun);

    this.buildClouds();
  }

  /** Map a logic balloon to its 3D place: a gentle rise up the column. */
  private positionOf(b: Balloon, out: THREE.Vector3): THREE.Vector3 {
    const x = (b.column - 2) * COLUMN_SPREAD;
    const y = FLOOR_Y + (TOP_Y - FLOOR_Y) * b.progress;
    return out.set(x, y, BALLOON_Z + (b.column - 2) * 0.4);
  }

  /** Sync meshes with logic state and advance transient effects. */
  render(frame: SceneFrame, dtMs: number): void {
    if (this.disposed) return;
    const seen = new Set<number>();
    const pos = new THREE.Vector3();
    this.phase += dtMs * 0.001;

    for (const b of frame.balloons) {
      seen.add(b.id);
      let v = this.visuals.get(b.id);
      if (!v) v = this.addBalloon(b);
      this.positionOf(b, pos);
      // A gentle sway; still in reduced motion (positions stay logic-driven).
      const sway = this.reducedMotion ? 0 : Math.sin(this.phase * 1.4 + b.id) * 0.18;
      v.group.position.set(pos.x + sway, pos.y, pos.z);
      const isTarget = frame.targetId === b.id;
      if (isTarget !== v.isTarget || (isTarget && frame.targetTyped !== v.lastTyped)) {
        v.isTarget = isTarget;
        v.lastTyped = isTarget ? frame.targetTyped : 0;
        this.drawLabel(v, isTarget ? frame.targetTyped : 0);
      }
      v.sprite.scale.set(isTarget ? 2.7 : 2.2, isTarget ? 0.68 : 0.55, 1);
    }

    for (const [id, v] of this.visuals) {
      if (!seen.has(id)) this.removeBalloon(id, v);
    }

    if (!this.reducedMotion) {
      for (const cloud of this.clouds) cloud.position.x += dtMs * 0.0006;
    }

    this.stepFireworks(dtMs);
    this.stepEffects(dtMs);
    this.renderer.render(this.scene, this.camera);
  }

  /** Confetti burst where a balloon was popped. */
  pop(b: Balloon, colorOverride: number | null = null): void {
    if (this.disposed) return;
    const p = this.positionOf(b, new THREE.Vector3());
    this.spawnBurst(p, colorOverride ?? PALETTE[b.hue] ?? 0xef5da8, 36, 0.14);
  }

  /** A chain-combo firework: staggered bursts high in the sky. */
  firework(): void {
    if (this.disposed) return;
    const colors = [0xffb066, 0x7fe7c4, 0xff8fb0, 0x9ad6ff];
    for (let i = 0; i < 3; i++) {
      this.fireworks.push({
        x: (Math.random() - 0.5) * 12,
        y: 4 + Math.random() * 3,
        color: colors[i % colors.length],
        delayMs: i * 160,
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
    for (const [id, v] of [...this.visuals]) this.removeBalloon(id, v);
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

  private buildClouds(): void {
    const material = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 });
    for (let i = 0; i < 5; i++) {
      const cloud = new THREE.Group();
      for (let j = 0; j < 3; j++) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.5 + Math.random() * 0.4, 10, 8), material);
        puff.position.set(j * 0.7 - 0.7, Math.random() * 0.2, 0);
        puff.scale.y = 0.6;
        cloud.add(puff);
      }
      cloud.position.set((i - 2) * 5 + Math.random() * 2, 3.4 + Math.random() * 1.6, -12 - Math.random() * 6);
      this.scene.add(cloud);
      this.clouds.push(cloud as unknown as THREE.Mesh);
    }
  }

  private addBalloon(b: Balloon): BalloonVisual {
    const group = new THREE.Group();
    group.userData.id = b.id;
    const color = PALETTE[b.hue] ?? 0xef5da8;
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 18, 18),
      new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.05 }),
    );
    body.scale.set(1, 1.18, 1);
    const knot = new THREE.Mesh(
      new THREE.ConeGeometry(0.09, 0.14, 8),
      new THREE.MeshStandardMaterial({ color }),
    );
    knot.position.y = -0.68;
    knot.rotation.x = Math.PI;
    const string = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.9, 4),
      new THREE.MeshBasicMaterial({ color: 0x8a7f6f }),
    );
    string.position.y = -1.1;
    const label = document.createElement('canvas');
    label.width = 256;
    label.height = 64;
    const texture = new THREE.CanvasTexture(label);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
    sprite.scale.set(2.2, 0.55, 1);
    sprite.position.y = 1.05;
    group.add(body, knot, string, sprite);
    this.scene.add(group);
    const v: BalloonVisual = { group, body, sprite, texture, label, word: b.word, isTarget: false, lastTyped: 0 };
    this.visuals.set(b.id, v);
    this.drawLabel(v, 0);
    return v;
  }

  private removeBalloon(id: number, v: BalloonVisual): void {
    this.scene.remove(v.group);
    v.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    v.texture.dispose();
    (v.sprite.material).dispose();
    this.visuals.delete(id);
  }

  private drawLabel(v: BalloonVisual, typed: number): void {
    const ctx = v.label.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, v.label.width, v.label.height);
    ctx.font = '700 34px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cx = v.label.width / 2;
    const cy = v.label.height / 2;
    ctx.fillStyle = 'rgba(40, 30, 20, 0.9)';
    ctx.fillText(v.word, cx + 2, cy + 2);
    const typedWidth = ctx.measureText(v.word.slice(0, typed)).width;
    const fullWidth = ctx.measureText(v.word).width;
    const startX = cx - fullWidth / 2;
    ctx.fillStyle = '#1d9e75';
    ctx.fillText(v.word.slice(0, typed), startX + typedWidth / 2, cy);
    ctx.fillStyle = '#20303f';
    ctx.fillText(v.word.slice(typed), startX + typedWidth + (fullWidth - typedWidth) / 2, cy);
    v.texture.needsUpdate = true;
  }

  private spawnBurst(at: THREE.Vector3, color: number, count: number, size: number): void {
    if (this.reducedMotion) {
      // Calm mode: a brief expanding ring, no particles.
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.4, 0.5, 24),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
      );
      ring.position.copy(at);
      ring.lookAt(this.camera.position);
      this.scene.add(ring);
      this.bursts.push({ points: ring, velocities: new Float32Array(0), ttlMs: 260 });
      return;
    }
    if (this.bursts.length >= MAX_BURSTS) return;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = at.x; positions[i * 3 + 1] = at.y; positions[i * 3 + 2] = at.z;
      velocities[i * 3] = (Math.random() - 0.5) * 6;
      velocities[i * 3 + 1] = Math.random() * 6;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 6;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color, size, transparent: true, opacity: 1 }),
    );
    this.scene.add(points);
    this.bursts.push({ points, velocities, ttlMs: 700 });
  }

  private stepFireworks(dtMs: number): void {
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const fw = this.fireworks[i];
      fw.delayMs -= dtMs;
      if (fw.delayMs <= 0) {
        this.spawnBurst(new THREE.Vector3(fw.x, fw.y, -9), fw.color, 56, 0.18);
        this.fireworks.splice(i, 1);
      }
    }
  }

  private stepEffects(dtMs: number): void {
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
        b.points.geometry.dispose();
        const mat = (b.points as unknown as { material: THREE.Material }).material;
        mat.dispose();
        this.bursts.splice(i, 1);
      }
    }
  }
}
