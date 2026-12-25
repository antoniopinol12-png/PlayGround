// Tiny WebAudio synthesizer: no asset downloads, everything is generated.
export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    try {
      this.muted = localStorage.getItem('marcos-locos-muted') === '1';
    } catch {
      this.muted = false;
    }
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.55;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(muted ? 0 : 0.55, this.ctx.currentTime, 0.015);
    }
    try {
      localStorage.setItem('marcos-locos-muted', muted ? '1' : '0');
    } catch {
      /* storage may be unavailable */
    }
  }

  toggle() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  tone({ freq = 440, to = null, dur = 0.15, type = 'sine', gain = 0.2, delay = 0, attack = 0.008 }) {
    if (!this.ctx || !this.master || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  }

  noise({ dur = 0.15, gain = 0.12, delay = 0, freq = 900 }) {
    if (!this.ctx || !this.master || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    src.connect(filter);
    filter.connect(g);
    g.connect(this.master);
    src.start(t0);
  }

  click() {
    this.tone({ freq: 520, to: 660, dur: 0.07, type: 'triangle', gain: 0.14 });
  }

  select() {
    this.tone({ freq: 620, to: 820, dur: 0.09, type: 'triangle', gain: 0.14 });
    this.tone({ freq: 930, dur: 0.08, type: 'sine', gain: 0.07, delay: 0.04 });
  }

  count() {
    this.tone({ freq: 440, dur: 0.16, type: 'triangle', gain: 0.24 });
    this.tone({ freq: 220, dur: 0.16, type: 'sine', gain: 0.14 });
  }

  go() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.tone({ freq: f, dur: 0.26, type: 'triangle', gain: 0.16, delay: i * 0.045 });
    });
  }

  reveal(human = false, count = 0, combo = 1, total = 50) {
    const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1568, 1760, 1975.5, 2093];
    const progress = total > 0 ? (count - 1) / total : 0;
    const idx = Math.min(scale.length - 1, Math.floor(progress * scale.length) + Math.min(4, Math.max(0, combo - 1)));
    const f = scale[idx] * (human ? 1 : 0.75);
    const boost = human ? Math.min(0.05, Math.max(0, combo - 1) * 0.008) : 0;
    this.tone({ freq: f, to: f * 1.25, dur: 0.13, type: 'sine', gain: (human ? 0.16 : 0.045) + boost });
    if (human) {
      this.tone({ freq: f * 2, dur: 0.07, type: 'triangle', gain: 0.05 + boost * 0.5, delay: 0.025 });
      if (combo >= 3) {
        this.tone({ freq: f * 3, dur: 0.06, type: 'sine', gain: 0.025, delay: 0.04 });
      }
    }
  }

  panelClear(human = false) {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568, 2093];
    const g = human ? 0.18 : 0.06;
    notes.forEach((f, i) => {
      this.tone({ freq: f, dur: 0.3, type: 'triangle', gain: g, delay: i * 0.065 });
      this.tone({ freq: f * 0.5, dur: 0.24, type: 'sine', gain: g * 0.35, delay: i * 0.065 });
    });
    this.tone({ freq: 1046.5, to: 2093, dur: 0.45, type: 'sine', gain: g * 0.75, delay: 0.42 });
    this.tone({ freq: 1568, to: 3136, dur: 0.38, type: 'sine', gain: g * 0.45, delay: 0.48 });
    if (human) this.noise({ dur: 0.55, gain: 0.06, freq: 3200, delay: 0.3 });
  }

  jump() {
    this.tone({ freq: 280, to: 640, dur: 0.16, type: 'sine', gain: 0.13 });
  }

  land() {
    this.tone({ freq: 140, to: 70, dur: 0.09, type: 'sine', gain: 0.12 });
  }

  bump() {
    this.tone({ freq: 180, to: 90, dur: 0.1, type: 'square', gain: 0.035 });
  }

  stun(human = false) {
    this.tone({ freq: 340, to: 90, dur: 0.32, type: 'sawtooth', gain: human ? 0.16 : 0.06 });
    this.tone({ freq: 160, to: 70, dur: 0.25, type: 'square', gain: human ? 0.08 : 0.03, delay: 0.04 });
    this.noise({ dur: 0.12, gain: human ? 0.1 : 0.04, freq: 500 });
  }

  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      this.tone({ freq: f, dur: 0.32, type: 'triangle', gain: 0.17, delay: i * 0.11 });
    });
    [523.25, 659.25, 783.99, 1046.5].forEach((f) => {
      this.tone({ freq: f, dur: 0.9, type: 'sine', gain: 0.07, delay: 0.6 });
    });
  }

  lose() {
    [392, 349.23, 293.66, 261.63].forEach((f, i) => {
      this.tone({ freq: f, dur: 0.3, type: 'triangle', gain: 0.12, delay: i * 0.13 });
    });
  }

  tie() {
    [440, 554.37, 440, 554.37].forEach((f, i) => {
      this.tone({ freq: f, dur: 0.22, type: 'triangle', gain: 0.13, delay: i * 0.11 });
    });
  }
}
