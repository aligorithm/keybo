// src/games/road-rally/scene.ts
// Thin three.js render layer for road rally. Game rules live in logic.ts;
// this module only draws logic state. Intentionally untested — WebGL is
// unavailable under jsdom — so it must stay free of game logic (the DOM
// fallback in the component renders the same state without WebGL).

import * as THREE from 'three';
import type { Obstacle, Rival } from './logic';

export interface SceneFrame {
  obstacles: readonly Obstacle[];
  rivals: readonly Rival[];
  targetId: number | null;
  /** Typed characters of the locked word (drives label highlighting). */
  targetTyped: number;
  distanceM: number;
  speedMps: number;
}

const PLAYER_Z = 6;
const ROAD_LENGTH = 220;
const DASH_SPACING = 14;
const MAX_BURSTS = 4;

const RIVAL_COLORS = [0xd94f4f, 0x4f7fd9, 0xb0842f];

interface ObstacleVisual {
  group: THREE.Group;
  sprite: THREE.Sprite;
  texture: THREE.CanvasTexture;
  label: HTMLCanvasElement;
  word: string;
  isTarget: boolean;
  lastTyped: number;
}

interface RivalVisual {
  group: THREE.Group;
  speed: number;
}

export class RallyScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly reducedMotion: boolean;

  private readonly road: THREE.Mesh;
  private readonly roadTexture: THREE.CanvasTexture;
  private readonly posts: THREE.Mesh[] = [];
  private readonly playerCar: THREE.Group;
  private readonly speedLines: THREE.Points;

  private readonly obstacleVisuals = new Map<number, ObstacleVisual>();
  private readonly rivalVisuals = new Map<number, RivalVisual>();
  private readonly bursts: { points: THREE.Points | THREE.Mesh; velocities: Float32Array; ttlMs: number }[] = [];
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean }) {
    this.reducedMotion = opts.reducedMotion;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio ?? 1, 2));

    this.scene.background = new THREE.Color(0x9fd0e8);
    this.scene.fog = new THREE.Fog(0x9fd0e8, 40, 190);

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 300);
    this.camera.position.set(0, 4.4, 14);
    this.camera.lookAt(0, 1.2, -30);

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.7));
    const sun = new THREE.DirectionalLight(0xfff3d6, 1.3);
    sun.position.set(6, 12, 4);
    this.scene.add(sun);

    // Road surface: a scrolling dash texture gives the speed read.
    const roadCanvas = document.createElement('canvas');
    roadCanvas.width = 64;
    roadCanvas.height = 256;
    this.drawRoadTexture(roadCanvas);
    this.roadTexture = new THREE.CanvasTexture(roadCanvas);
    this.roadTexture.wrapS = THREE.RepeatWrapping;
    this.roadTexture.wrapT = THREE.RepeatWrapping;
    this.roadTexture.repeat.set(3, ROAD_LENGTH / DASH_SPACING);
    this.road = new THREE.Mesh(
      new THREE.PlaneGeometry(13, ROAD_LENGTH),
      new THREE.MeshStandardMaterial({ map: this.roadTexture, roughness: 0.95 }),
    );
    this.road.rotation.x = -Math.PI / 2;
    this.road.position.set(0, 0, -ROAD_LENGTH / 2 + 16);
    this.scene.add(this.road);

    const shoulder = new THREE.Mesh(
      new THREE.PlaneGeometry(200, ROAD_LENGTH),
      new THREE.MeshStandardMaterial({ color: 0x7fae6a, roughness: 1 }),
    );
    shoulder.rotation.x = -Math.PI / 2;
    shoulder.position.set(0, -0.05, -ROAD_LENGTH / 2 + 16);
    this.scene.add(shoulder);

    // Roadside posts give a second parallax cue.
    const postGeometry = new THREE.BoxGeometry(0.25, 1.1, 0.25);
    const postMaterial = new THREE.MeshStandardMaterial({ color: 0xe8e2d4 });
    for (let i = 0; i < 24; i++) {
      const post = new THREE.Mesh(postGeometry, postMaterial);
      post.position.set(i % 2 === 0 ? -7.4 : 7.4, 0.55, -i * 10 + 10);
      this.scene.add(post);
      this.posts.push(post);
    }

    this.playerCar = this.buildCar(0x1d9e75, 1.1);
    this.playerCar.position.set(0, 0, PLAYER_Z);
    this.scene.add(this.playerCar);

    // Speed streaks: a sparse particle sheet that appears at high speed.
    const count = 120;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 26;
      positions[i * 3 + 1] = 0.6 + Math.random() * 5;
      positions[i * 3 + 2] = -Math.random() * 160;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.speedLines = new THREE.Points(geometry, new THREE.PointsMaterial({
      color: 0xffffff, size: 0.1, transparent: true, opacity: 0,
    }));
    this.scene.add(this.speedLines);
  }

  /** Sync meshes with logic state and advance transient effects. */
  render(frame: SceneFrame, dtMs: number): void {
    if (this.disposed) return;
    const seenObstacles = new Set<number>();
    const seenRivals = new Set<number>();

    // The road scrolls by travelled distance; posts parallax the same way.
    this.roadTexture.offset.y = -frame.distanceM / DASH_SPACING;
    for (let i = 0; i < this.posts.length; i++) {
      const base = -Math.floor(i / 2) * 10 + 10;
      this.posts[i].position.z = ((base - frame.distanceM) % 120 + 130) % 120 - 110;
    }

    // Speed streaks fade in above ~80 km/h.
    const streaks = this.reducedMotion ? 0 : Math.max(0, (frame.speedMps * 3.6 - 80) / 70);
    (this.speedLines.material as THREE.PointsMaterial).opacity = streaks * 0.6;

    for (const o of frame.obstacles) {
      seenObstacles.add(o.id);
      let v = this.obstacleVisuals.get(o.id);
      if (!v) v = this.addObstacle(o);
      v.group.position.z = PLAYER_Z - o.distAhead;
      const isTarget = frame.targetId === o.id;
      if (isTarget !== v.isTarget || (isTarget && frame.targetTyped !== v.lastTyped)) {
        v.isTarget = isTarget;
        v.lastTyped = isTarget ? frame.targetTyped : 0;
        this.drawLabel(v, isTarget ? frame.targetTyped : 0);
      }
      v.sprite.scale.set(isTarget ? 3.0 : 2.4, isTarget ? 0.75 : 0.6, 1);
    }
    for (const [id, v] of this.obstacleVisuals) {
      if (!seenObstacles.has(id)) this.removeObstacle(id, v);
    }

    for (const r of frame.rivals) {
      seenRivals.add(r.id);
      let v = this.rivalVisuals.get(r.id);
      if (!v) {
        v = { group: this.buildCar(RIVAL_COLORS[r.id % RIVAL_COLORS.length] ?? 0xd94f4f, 0.9), speed: r.speed };
        this.rivalVisuals.set(r.id, v);
        this.scene.add(v.group);
      }
      // Rivals cruise in the side lanes.
      v.group.position.set(r.id % 2 === 0 ? -3.9 : 3.9, 0, PLAYER_Z - r.distAhead);
    }
    for (const [id, v] of this.rivalVisuals) {
      if (!seenRivals.has(id)) {
        this.scene.remove(v.group);
        v.group.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry) mesh.geometry.dispose();
        });
        this.rivalVisuals.delete(id);
      }
    }

    this.stepEffects(dtMs);
    this.renderer.render(this.scene, this.camera);
  }

  /** Sparks where a crash or a cleared swerve happened (near the player). */
  burst(atZ: number, color: number): void {
    if (this.disposed) return;
    if (this.reducedMotion) {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.5, 0.62, 24),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
      );
      ring.position.set(0, 1, atZ);
      ring.rotation.x = -Math.PI / 2;
      this.scene.add(ring);
      this.bursts.push({ points: ring, velocities: new Float32Array(0), ttlMs: 260 });
      return;
    }
    if (this.bursts.length >= MAX_BURSTS) return;
    const count = 40;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = 0; positions[i * 3 + 1] = 0.8; positions[i * 3 + 2] = atZ;
      velocities[i * 3] = (Math.random() - 0.5) * 8;
      velocities[i * 3 + 1] = Math.random() * 6;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 8;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color, size: 0.15, transparent: true, opacity: 1 }),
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
    for (const [id, v] of [...this.obstacleVisuals]) this.removeObstacle(id, v);
    this.obstacleVisuals.clear();
    for (const [, v] of this.rivalVisuals) {
      this.scene.remove(v.group);
      v.group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
      });
    }
    this.rivalVisuals.clear();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else if (mat) mat.dispose();
    });
    this.roadTexture.dispose();
    this.renderer.dispose();
  }

  // --- internals ---

  private drawRoadTexture(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#3c4250';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Lane dividers at the edges of the repeating tile (3 lanes).
    ctx.fillStyle = '#e8e2d4';
    ctx.fillRect(canvas.width / 3 - 2, 0, 4, canvas.height);
    ctx.fillRect((canvas.width * 2) / 3 - 2, 0, 4, canvas.height);
    // The dashed centre dashes.
    ctx.fillStyle = '#f2c14e';
    ctx.fillRect(canvas.width / 3 - 2, 20, 4, 100);
    ctx.fillRect((canvas.width * 2) / 3 - 2, 20, 4, 100);
  }

  private buildCar(color: number, scale: number): THREE.Group {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.4 * scale, 0.9, 4.4 * scale),
      new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.3 }),
    );
    body.position.y = 0.75;
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.9 * scale, 0.75, 2.0 * scale),
      new THREE.MeshStandardMaterial({ color: 0x20303f, roughness: 0.2 }),
    );
    cabin.position.set(0, 1.5, -0.3 * scale);
    const wheelGeometry = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12);
    const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x1a1a1f, roughness: 0.9 });
    for (const [x, z] of [[-1.2, 1.5], [1.2, 1.5], [-1.2, -1.5], [1.2, -1.5]] as const) {
      const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x * scale, 0.42, z * scale);
      group.add(wheel);
    }
    group.add(body, cabin);
    return group;
  }

  private addObstacle(o: Obstacle): ObstacleVisual {
    const group = new THREE.Group();
    group.userData.id = o.id;
    const barrier = new THREE.Mesh(
      new THREE.BoxGeometry(9, 0.9, 0.5),
      new THREE.MeshStandardMaterial({
        color: 0xd94f4f, roughness: 0.6, emissive: 0x662222, emissiveIntensity: 0.4,
      }),
    );
    barrier.position.y = 0.45;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(9.1, 0.25, 0.55),
      new THREE.MeshStandardMaterial({ color: 0xf2f0e8 }),
    );
    stripe.position.y = 0.65;
    const label = document.createElement('canvas');
    label.width = 256;
    label.height = 64;
    const texture = new THREE.CanvasTexture(label);
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true }));
    sprite.scale.set(2.4, 0.6, 1);
    sprite.position.y = 2.1;
    group.add(barrier, stripe, sprite);
    this.scene.add(group);
    const v: ObstacleVisual = { group, sprite, texture, label, word: o.word, isTarget: false, lastTyped: 0 };
    this.obstacleVisuals.set(o.id, v);
    this.drawLabel(v, 0);
    return v;
  }

  private removeObstacle(id: number, v: ObstacleVisual): void {
    this.scene.remove(v.group);
    v.group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    v.texture.dispose();
    (v.sprite.material).dispose();
    this.obstacleVisuals.delete(id);
  }

  private drawLabel(v: ObstacleVisual, typed: number): void {
    const ctx = v.label.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, v.label.width, v.label.height);
    ctx.font = '700 34px ui-monospace, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const cx = v.label.width / 2;
    const cy = v.label.height / 2;
    ctx.fillStyle = 'rgba(40, 20, 15, 0.9)';
    ctx.fillText(v.word, cx + 2, cy + 2);
    const typedWidth = ctx.measureText(v.word.slice(0, typed)).width;
    const fullWidth = ctx.measureText(v.word).width;
    const startX = cx - fullWidth / 2;
    ctx.fillStyle = '#1d9e75';
    ctx.fillText(v.word.slice(0, typed), startX + typedWidth / 2, cy);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(v.word.slice(typed), startX + typedWidth + (fullWidth - typedWidth) / 2, cy);
    v.texture.needsUpdate = true;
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
