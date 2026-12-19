class SoundFX {
  private ctx: AudioContext | null = null;
  public muted = false;

  private getCtx(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    gainVal = 0.08,
    delay = 0
  ) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  playRoll() {
    this.tone(240, 0.06, 'triangle', 0.06, 0);
    this.tone(320, 0.06, 'triangle', 0.06, 0.06);
    this.tone(420, 0.08, 'triangle', 0.07, 0.12);
  }

  playMove() {
    this.tone(520, 0.09, 'sine', 0.08, 0);
    this.tone(660, 0.08, 'sine', 0.05, 0.05);
  }

  playCapture() {
    this.tone(480, 0.1, 'sawtooth', 0.07, 0);
    this.tone(310, 0.15, 'sawtooth', 0.07, 0.08);
    this.tone(210, 0.2, 'triangle', 0.08, 0.16);
  }

  playHome() {
    this.tone(523.25, 0.12, 'sine', 0.09, 0);
    this.tone(659.25, 0.12, 'sine', 0.09, 0.09);
    this.tone(783.99, 0.2, 'sine', 0.1, 0.18);
  }

  playWin() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, i) => this.tone(n, 0.24, 'triangle', 0.1, i * 0.11));
  }
}

export const soundFX = new SoundFX();
