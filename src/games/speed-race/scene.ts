// src/games/speed-race/scene.ts
// Thin three.js render layer for speed race. Game rules live in the typing
// session + rival timer inside the component; this module only draws race
// state. Intentionally untested — WebGL is unavailable under jsdom — so it
// must stay free of game logic (the DOM fallback in the component renders
// the same state without WebGL).

import * as THREE from 'three';

export interface SceneFrame {
  /** Your fraction of the passage typed, 0..1. */
  youProgress: number;
  /** The rival's fraction of the race completed, 0..1. */
  rivalProgress: number;
}

const START_Z = 10;
const TRACK_LEN = 190;
const FINISH_Z = START_Z - TRACK_LEN;
const LANE_X = 2.6;
const ROAD_WIDTH = 11;
const ROAD_LENGTH = 300;
const DASH_SPACING = 14;
const POST_SPACING = 12;
const POST_COUNT = 20;
const MAX_BURSTS = 4;

const YOU_COLOR = 0x1d9e75;
const RIVAL_COLOR = 0xd94f4f;

interface CarVisual {
  group: THREE.Group;
  wheels: THREE.Mesh[];
}

function clamp01(v: number): number {
  return Math.min(Math.max(v, 0), 1);
}

export class RaceScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly reducedMotion: boolean;

  private readonly roadTexture: THREE.CanvasTexture;
  private readonly youCar: CarVisual;
  private readonly rivalCar: CarVisual;

  private readonly bursts: { points: THREE.Points | THREE.Mesh; velocities: Float32Array; ttlMs: number }[] = [];
  private readonly fireworks: { x: number; y: number; color: number; delayMs: number }[] = [];
  private cameraZ = START_Z + 17;
  private lastYouZ = START_Z;
  private lastRivalZ = START_Z;
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, opts: { reducedMotion: boolean }) {
    this.reducedMotion = opts.reducedMotion;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio ?? 1, 2));

    this.scene.background = new THREE.Color(0x8fc3e8);
    this.scene.fog = new THREE.Fog(0x8fc3e8, 60, 240);

    this.camera = new THREE.PerspectiveCamera(58, 1, 0.1, 400);
    this.camera.position.set(0, 6.2, this.cameraZ);
    this.camera.lookAt(0, 1.4, this.cameraZ - 26);

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.7));
    const sun = new THREE.DirectionalLight(0xfff3d6, 1.3);
    sun.position.set(6, 14, 6);
    this.scene.add(sun);

    // Road surface: a scrolling dash texture gives the speed read.
    const roadCanvas = document.createElement('canvas');
    roadCanvas.width = 64;
    roadCanvas.height = 256;
    this.drawRoadTexture(roadCanvas);
    this.roadTexture = new THREE.CanvasTexture(roadCanvas);
    this.roadTexture.wrapS = THREE.RepeatWrapping;
    this.roadTexture.wrapT = THREE.RepeatWrapping;
    this.roadTexture.repeat.set(2, ROAD_LENGTH / DASH_SPACING);
    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_LENGTH),
      new THREE.MeshStandardMaterial({ map: this.roadTexture, roughness: 0.95 }),
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, START_Z - ROAD_LENGTH / 2 + 30);
    this.scene.add(road);

    const shoulder = new THREE.Mesh(
      new THREE.PlaneGeometry(220, ROAD_LENGTH),
      new THREE.MeshStandardMaterial({ color: 0x7fae6a, roughness: 1 }),
    );
    shoulder.rotation.x = -Math.PI / 2;
    shoulder.position.set(0, -0.05, road.position.z);
    this.scene.add(shoulder);

    // Start line.
    const startLine = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_WIDTH, 0.6),
      new THREE.MeshBasicMaterial({ color: 0xf2f0e8 }),
    );
    startLine.rotation.x = -Math.PI / 2;
    startLine.position.set(0, 0.01, START_Z - 2);
    this.scene.add(startLine);

    // Checkered strip across the track just past the finish gantry.
    const checkerCanvas = document.createElement('canvas');
    checkerCanvas.width = 128;
    checkerCanvas.height = 32;
    this.drawCheckerTexture(checkerCanvas);
    const checkerTexture = new THREE.CanvasTexture(checkerCanvas);
    checkerTexture.wrapS = THREE.RepeatWrapping;
    checkerTexture.repeat.set(2, 1);
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_WIDTH, 3.2),
      new THREE.MeshStandardMaterial({ map: checkerTexture, roughness: 0.9 }),
    );
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.01, FINISH_Z + 1.6);
    this.scene.add(strip);

    // Finish gantry: posts plus a checkered beam over the line.
    const postGeometry = new THREE.BoxGeometry(0.4, 5.6, 0.4);
    const postMaterial = new THREE.MeshStandardMaterial({ color: 0x20303f, roughness: 0.6 });
    for (const x of [-ROAD_WIDTH / 2 - 0.8, ROAD_WIDTH / 2 + 0.8]) {
      const gantryPost = new THREE.Mesh(postGeometry, postMaterial);
      gantryPost.position.set(x, 2.8, FINISH_Z);
      this.scene.add(gantryPost);
    }
    const beamTexture = new THREE.CanvasTexture(checkerCanvas);
    beamTexture.wrapS = THREE.RepeatWrapping;
    beamTexture.repeat.set(6, 1);
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(ROAD_WIDTH + 2.4, 1, 0.6),
      new THREE.MeshStandardMaterial({ map: beamTexture, roughness: 0.8 }),
    );
    beam.position.set(0, 5.6, FINISH_Z);
    this.scene.add(beam);

    // Roadside posts for a parallax cue (they sit in world space; the cars
    // move past them, so no per-frame bookkeeping is needed).
    const markerGeometry = new THREE.BoxGeometry(0.25, 1.1, 0.25);
    const markerMaterial = new THREE.MeshStandardMaterial({ color: 0xe8e2d4 });
    for (let i = 0; i < POST_COUNT; i++) {
      const marker = new THREE.Mesh(markerGeometry, markerMaterial);
      marker.position.set(i % 2 === 0 ? -7 : 7, 0.55, START_Z - 4 - i * POST_SPACING);
      this.scene.add(marker);
    }

    this.youCar = this.buildCar(YOU_COLOR, this.buildTag('YOU', '#7fe7c4'));
    this.youCar.group.position.set(-LANE_X, 0, START_Z);
    this.scene.add(this.youCar.group);

    this.rivalCar = this.buildCar(RIVAL_COLOR, this.buildTag('RIVAL', '#ffb0a6'));
    this.rivalCar.group.position.set(LANE_X, 0, START_Z);
    this.scene.add(this.rivalCar.group);
  }

  /** Sync meshes with race state and advance transient effects. */
  render(frame: SceneFrame, dtMs: number): void {
    if (this.disposed) return;
    const youZ = START_Z - TRACK_LEN * clamp01(frame.youProgress);
    const rivalZ = START_Z - TRACK_LEN * clamp01(frame.rivalProgress);
    this.youCar.group.position.z = youZ;
    this.rivalCar.group.position.z = rivalZ;

    // Wheels roll with each car's own pace.
    const seconds = Math.max(dtMs, 1) / 1000;
    const youSpeed = Math.abs(this.lastYouZ - youZ) / seconds;
    const rivalSpeed = Math.abs(this.lastRivalZ - rivalZ) / seconds;
    this.lastYouZ = youZ;
    this.lastRivalZ = rivalZ;
    const youSpin = (youSpeed * seconds) / 0.42;
    const rivalSpin = (rivalSpeed * seconds) / 0.42;
    for (const w of this.youCar.wheels) w.rotation.x -= youSpin;
    for (const w of this.rivalCar.wheels) w.rotation.x -= rivalSpin;

    // Chase camera tracks whichever car leads; a smooth follow normally, a
    // hard cut per frame in reduced-motion mode.
    const leaderZ = Math.min(youZ, rivalZ);
    const targetZ = leaderZ + 17;
    if (this.reducedMotion) {
      this.cameraZ = targetZ;
    } else {
      this.cameraZ += (targetZ - this.cameraZ) * (1 - Math.pow(0.002, seconds));
    }
    this.camera.position.set(0, 6.2, this.cameraZ);
    this.camera.lookAt(0, 1.4, this.cameraZ - 26);

    // The road texture scrolls with the camera so the dashes always read.
    this.roadTexture.offset.y = (this.cameraZ - START_Z - 17) / DASH_SPACING;

    this.stepFireworks(dtMs);
    this.stepEffects(dtMs);
    this.renderer.render(this.scene, this.camera);
  }

  /** Confetti waves at the finish line for a win (calm ring if reduced). */
  celebrate(): void {
    if (this.disposed) return;
    if (this.reducedMotion) {
      this.spawnBurst(new THREE.Vector3(0, 3, FINISH_Z), 0xffd54f);
      return;
    }
    const colors = [0xffd54f, 0x7fe7c4, 0xff8fb0, 0x9ad6ff];
    for (let i = 0; i < 4; i++) {
      this.fireworks.push({
        x: (Math.random() - 0.5) * 10,
        y: 2.5 + Math.random() * 3,
        color: colors[i % colors.length],
        delayMs: i * 150,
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
    // Solid white edge lines.
    ctx.fillStyle = '#e8e2d4';
    ctx.fillRect(2, 0, 4, canvas.height);
    ctx.fillRect(canvas.width - 6, 0, 4, canvas.height);
    // Dashed centre divider between the two lanes.
    ctx.fillStyle = '#f2c14e';
    ctx.fillRect(canvas.width / 2 - 2, 20, 4, 100);
  }

  private drawCheckerTexture(canvas: HTMLCanvasElement): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const cell = 16;
    for (let y = 0; y < canvas.height / cell; y++) {
      for (let x = 0; x < canvas.width / cell; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#20303f' : '#f2f0e8';
        ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }
  }

  private buildTag(text: string, color: string): THREE.Sprite {
    const label = document.createElement('canvas');
    label.width = 160;
    label.height = 40;
    const ctx = label.getContext('2d');
    if (ctx) {
      ctx.font = '700 26px ui-monospace, Menlo, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(32, 48, 63, 0.9)';
      ctx.fillText(text, label.width / 2 + 2, label.height / 2 + 2);
      ctx.fillStyle = color;
      ctx.fillText(text, label.width / 2, label.height / 2);
    }
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(label), transparent: true }),
    );
    sprite.scale.set(1.8, 0.45, 1);
    sprite.position.y = 2.5;
    return sprite;
  }

  private buildCar(color: number, tag: THREE.Sprite): CarVisual {
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 0.85, 4.4),
      new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.3 }),
    );
    body.position.y = 0.7;
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(1.7, 0.7, 2),
      new THREE.MeshStandardMaterial({ color: 0x20303f, roughness: 0.2 }),
    );
    cabin.position.set(0, 1.4, -0.3);
    const spoiler = new THREE.Mesh(
      new THREE.BoxGeometry(2, 0.12, 0.5),
      new THREE.MeshStandardMaterial({ color, roughness: 0.4 }),
    );
    spoiler.position.set(0, 1.25, 2);
    group.add(body, cabin, spoiler, tag);

    const wheels: THREE.Mesh[] = [];
    const wheelGeometry = new THREE.CylinderGeometry(0.42, 0.42, 0.3, 12);
    const wheelMaterial = new THREE.MeshStandardMaterial({ color: 0x1a1a1f, roughness: 0.9 });
    for (const [x, z] of [[-1.1, 1.5], [1.1, 1.5], [-1.1, -1.5], [1.1, -1.5]] as const) {
      const wheel = new THREE.Mesh(wheelGeometry, wheelMaterial);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.42, z);
      group.add(wheel);
      wheels.push(wheel);
    }
    return { group, wheels };
  }

  private spawnBurst(at: THREE.Vector3, color: number): void {
    if (this.reducedMotion) {
      // Calm mode: a brief expanding ring, no particles.
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.6, 0.74, 24),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
      );
      ring.position.copy(at);
      ring.lookAt(this.camera.position);
      this.scene.add(ring);
      this.bursts.push({ points: ring, velocities: new Float32Array(0), ttlMs: 260 });
      return;
    }
    if (this.bursts.length >= MAX_BURSTS) return;
    const count = 48;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = at.x; positions[i * 3 + 1] = at.y; positions[i * 3 + 2] = at.z;
      velocities[i * 3] = (Math.random() - 0.5) * 7;
      velocities[i * 3 + 1] = Math.random() * 6;
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 7;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(
      geometry,
      new THREE.PointsMaterial({ color, size: 0.16, transparent: true, opacity: 1 }),
    );
    this.scene.add(points);
    this.bursts.push({ points, velocities, ttlMs: 700 });
  }

  private stepFireworks(dtMs: number): void {
    for (let i = this.fireworks.length - 1; i >= 0; i--) {
      const fw = this.fireworks[i];
      fw.delayMs -= dtMs;
      if (fw.delayMs <= 0) {
        this.spawnBurst(new THREE.Vector3(fw.x, fw.y, FINISH_Z), fw.color);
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
