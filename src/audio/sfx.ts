// src/audio/sfx.ts
export type Sfx = 'key' | 'correct' | 'error' | 'celebrate';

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
};

class SfxEngine {
  muted = false;
  private ctx: AudioContext | null = null;

  play(name: Sfx): void {
    if (this.muted) return;
    const Ctor = (globalThis as { AudioContext?: typeof AudioContext }).AudioContext;
    if (typeof Ctor !== 'function') return; // jsdom / unsupported: silent no-op
    try {
      this.ctx ??= new Ctor();
      const t = TONES[name];
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = t.type;
      osc.frequency.setValueAtTime(t.freq, now);
      if (t.slideTo) osc.frequency.exponentialRampToValueAtTime(t.slideTo, now + t.durationMs / 1000);
      gain.gain.setValueAtTime(t.gain, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + t.durationMs / 1000);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + t.durationMs / 1000);
    } catch {
      /* audio unavailable — silent no-op */
    }
  }
}

export const sfx = new SfxEngine();
