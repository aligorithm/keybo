// src/audio/sfx.ts
export type Sfx =
  | 'key' | 'correct' | 'error' | 'celebrate'
  | 'zap' | 'boom' | 'pop' | 'boost'
  | 'impact' | 'meltdown';

interface ToneSpec {
  freq: number;
  slideTo?: number;
  durationMs: number;
  type: 'sine' | 'square';
  gain: number;
}

/** Pure parameter table — swappable for sampled SFX later. */
const TONES: Record<Sfx, ToneSpec> = {
  key: { freq: 600, durationMs: 25, type: 'sine', gain: 0.03 },
  correct: { freq: 520, slideTo: 780, durationMs: 90, type: 'sine', gain: 0.06 },
  error: { freq: 220, slideTo: 160, durationMs: 140, type: 'square', gain: 0.05 },
  celebrate: { freq: 440, slideTo: 880, durationMs: 420, type: 'sine', gain: 0.08 },
  zap: { freq: 880, slideTo: 1320, durationMs: 60, type: 'square', gain: 0.04 },
  boom: { freq: 160, slideTo: 60, durationMs: 260, type: 'square', gain: 0.07 },
  pop: { freq: 660, slideTo: 990, durationMs: 45, type: 'sine', gain: 0.06 },
  boost: { freq: 330, slideTo: 990, durationMs: 200, type: 'sine', gain: 0.06 },
  // A meteor slamming into the station: deep, short, alarming.
  impact: { freq: 110, slideTo: 38, durationMs: 380, type: 'square', gain: 0.09 },
  // All shields down: a long descending wail under a heavy rumble.
  meltdown: { freq: 320, slideTo: 36, durationMs: 950, type: 'square', gain: 0.1 },
};

class SfxEngine {
  muted = false;
  private ctx: AudioContext | null = null;

  play(name: Sfx): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return; // jsdom / unsupported: silent no-op
    try {
      const t = TONES[name];
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = t.type;
      osc.frequency.setValueAtTime(t.freq, now);
      if (t.slideTo) osc.frequency.exponentialRampToValueAtTime(t.slideTo, now + t.durationMs / 1000);
      gain.gain.setValueAtTime(t.gain, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t.durationMs / 1000);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + t.durationMs / 1000);
    } catch {
      /* audio unavailable — silent no-op */
    }
  }

  /** Lazily create the AudioContext (with the legacy webkit fallback) and
   *  resume it if the browser suspended it before the first user gesture. */
  private ensureContext(): AudioContext | null {
    const scope = globalThis as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const Ctor = scope.AudioContext ?? scope.webkitAudioContext;
    if (typeof Ctor !== 'function') return null;
    try {
      this.ctx ??= new Ctor();
    } catch {
      return null;
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
    return this.ctx;
  }
}

export const sfx = new SfxEngine();
