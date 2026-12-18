/**
 * Lightweight Web Audio API procedural sound effects — zero external audio assets needed.
 */
class SoundManager {
  private ctx: AudioContext | null = null;
  private enabled = true;

  private ensureContext(): AudioContext | null {
    if (!this.enabled) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public isEnabled(): boolean {
    return this.enabled;
  }

  public toggle(): boolean {
    this.enabled = !this.enabled;
    return this.enabled;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    delay = 0,
    endFreq?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playTap(): void {
    this.playTone(420, 0.09, 'triangle', 0.15, 0, 640);
  }

  public playBlocked(): void {
    this.playTone(170, 0.12, 'sawtooth', 0.1, 0, 120);
    this.playTone(135, 0.12, 'sawtooth', 0.09, 0.07, 100);
  }

  public playCrateHit(): void {
    this.playTone(220, 0.08, 'square', 0.09, 0, 95);
  }

  public playMatch(): void {
    this.playTone(523.25, 0.12, 'triangle', 0.16, 0);
    this.playTone(659.25, 0.12, 'triangle', 0.16, 0.06);
    this.playTone(783.99, 0.18, 'triangle', 0.18, 0.12);
  }

  public playWin(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'triangle', 0.16, idx * 0.09);
    });
  }

  public playLose(): void {
    this.playTone(340, 0.18, 'sawtooth', 0.1, 0, 260);
    this.playTone(260, 0.28, 'sawtooth', 0.1, 0.16, 160);
  }
}

export const sound = new SoundManager();
