export class ProceduralAudio {
  private context: AudioContext | null = null;
  private engineOscillator: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private muted = false;

  async unlock(): Promise<void> {
    if (typeof window === "undefined" || !("AudioContext" in window)) return;
    if (!this.context) {
      this.context = new AudioContext();
      this.engineOscillator = this.context.createOscillator();
      this.engineGain = this.context.createGain();
      this.engineOscillator.type = "sawtooth";
      this.engineOscillator.frequency.value = 52;
      this.engineGain.gain.value = 0;
      this.engineOscillator.connect(this.engineGain); this.engineGain.connect(this.context.destination);
      this.engineOscillator.start();
    }
    if (this.context.state === "suspended") await this.context.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.engineGain && this.context) this.engineGain.gain.setTargetAtTime(muted ? 0 : 0.035, this.context.currentTime, 0.08);
  }

  setEngineIntensity(normalizedSpeed: number, drifting: boolean): void {
    if (!this.context || !this.engineOscillator || !this.engineGain) return;
    const now = this.context.currentTime; const speed = Math.max(0, Math.min(1, normalizedSpeed));
    this.engineOscillator.frequency.setTargetAtTime(48 + speed * 112, now, 0.06);
    this.engineGain.gain.setTargetAtTime(this.muted ? 0 : 0.012 + speed * 0.045 + (drifting ? 0.016 : 0), now, 0.08);
  }

  playShot(weapon: "rotary" | "arc" | "mortar"): void {
    if (this.muted || !this.context) return;
    const oscillator = this.context.createOscillator(); const gain = this.context.createGain(); const now = this.context.currentTime;
    oscillator.type = weapon === "arc" ? "sine" : weapon === "mortar" ? "triangle" : "square";
    const frequency = weapon === "arc" ? 780 : weapon === "mortar" ? 115 : 240;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(35, frequency * 0.42), now + 0.11);
    gain.gain.setValueAtTime(0.12, now); gain.gain.exponentialRampToValueAtTime(0.001, now + (weapon === "mortar" ? 0.28 : 0.13));
    oscillator.connect(gain); gain.connect(this.context.destination); oscillator.start(now); oscillator.stop(now + 0.3);
  }

  playExplosion(): void {
    if (this.muted || !this.context) return;
    const oscillator = this.context.createOscillator(); const gain = this.context.createGain(); const now = this.context.currentTime;
    oscillator.type = "sawtooth"; oscillator.frequency.setValueAtTime(94, now); oscillator.frequency.exponentialRampToValueAtTime(28, now + 0.42);
    gain.gain.setValueAtTime(0.2, now); gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    oscillator.connect(gain); gain.connect(this.context.destination); oscillator.start(now); oscillator.stop(now + 0.46);
  }

  destroy(): void {
    if (this.engineOscillator) {
      try { this.engineOscillator.stop(); } catch { /* Already stopped. */ }
      this.engineOscillator.disconnect(); this.engineOscillator = null;
    }
    this.engineGain?.disconnect(); this.engineGain = null;
    if (this.context) { void this.context.close(); this.context = null; }
  }
}
