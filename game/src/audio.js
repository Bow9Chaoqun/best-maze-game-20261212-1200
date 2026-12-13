// Synthesised sound: no audio files, just oscillators and filtered noise.
// The context is created lazily on the first user gesture, as browsers require.

export class LanternAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.stepFlip = false;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  tone(freq, dur, { type = "sine", gain = 0.12, slideTo = null, delay = 0 } = {}) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  noise(dur, { gain = 0.08, freq = 900, delay = 0 } = {}) {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const t0 = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.value = freq;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, t0);
    amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter).connect(amp).connect(ctx.destination);
    src.start(t0);
  }

  footstep() {
    this.stepFlip = !this.stepFlip;
    this.noise(0.07, { gain: 0.035, freq: this.stepFlip ? 420 : 340 });
  }
  coin() { this.tone(1180, 0.09, { type: "triangle", gain: 0.10 }); this.tone(1760, 0.14, { type: "triangle", gain: 0.08, delay: 0.06 }); }
  flask() { this.tone(520, 0.16, { type: "sine", gain: 0.11, slideTo: 880 }); }
  keyPickup() { [880, 1174, 1568].forEach((f, i) => this.tone(f, 0.16, { type: "triangle", gain: 0.10, delay: i * 0.07 })); }
  chalk() { this.noise(0.12, { gain: 0.05, freq: 2400 }); }
  pulse() { this.tone(660, 0.5, { type: "sine", gain: 0.07, slideTo: 1320 }); }
  trap() { this.noise(0.18, { gain: 0.14, freq: 1800 }); this.tone(160, 0.22, { type: "square", gain: 0.06, slideTo: 70 }); }
  locked() { this.tone(220, 0.12, { type: "square", gain: 0.05 }); this.tone(196, 0.16, { type: "square", gain: 0.05, delay: 0.1 }); }
  doorOpen() {
    this.noise(0.7, { gain: 0.09, freq: 240 });
    [392, 523, 659, 784].forEach((f, i) => this.tone(f, 0.34, { type: "triangle", gain: 0.10, delay: 0.12 + i * 0.11 }));
  }
  fanfare() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) =>
      this.tone(f, 0.4, { type: "triangle", gain: 0.11, delay: i * 0.16 }));
  }
  sputter() { this.noise(0.3, { gain: 0.07, freq: 600 }); this.tone(320, 0.4, { type: "sawtooth", gain: 0.03, slideTo: 90 }); }
}
