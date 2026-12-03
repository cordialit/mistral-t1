// Sound: komplett per Web Audio API generiert (Square-/Triangle-/Noise-Wellen).
// Keine Audiodateien. Mute-Einstellung wird in localStorage gemerkt.

const MUTE_KEY = "retro-games-muted-v1";

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === "1";
    } catch { /* ignorieren */ }
  }

  /** Muss einmalig bei einem User-Gesture aufgerufen werden (AudioContext-Policy). */
  init() {
    if (this.ctx) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.22;
    this.master.connect(this.ctx.destination);
  }

  setMuted(muted) {
    this.muted = muted;
    try { localStorage.setItem(MUTE_KEY, muted ? "1" : "0"); } catch { /* ignorieren */ }
    if (this.master) this.master.gain.value = muted ? 0 : 0.22;
  }

  toggleMuted() { this.setMuted(!this.muted); return this.muted; }
  isMuted() { return this.muted; }

  /** Spielt einen kurzen, generierten Effekt. */
  play(name) {
    if (!this.ctx || this.muted) return;
    if (this.ctx.state === "suspended") this.ctx.resume();
    const fn = EFFECTS[name];
    if (fn) fn(this);
  }

  /** Ein kurzer Ton mit gegebener Frequenz/Dauer/Wellenform. */
  tone({ freq = 440, freqEnd = null, dur = 0.12, type = "square", vol = 1, delay = 0 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(freqEnd, 1), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  /** Kurzes Noise-Geräusch (z. B. Explosion). */
  noise({ dur = 0.25, vol = 1, delay = 0, lowpass = 1200 }) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const length = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = lowpass;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }
}

// Vordefinierte Chiptune-Effekte für alle Spiele (s = SoundEngine-Instanz)
const EFFECTS = {
  dig: (s) => s.tone({ freq: 180, freqEnd: 90, dur: 0.07, type: "square", vol: 0.5 }),
  gem: (s) => {
    s.tone({ freq: 880, dur: 0.07, type: "square", vol: 0.7 });
    s.tone({ freq: 1320, dur: 0.09, type: "square", vol: 0.7, delay: 0.07 });
  },
  hit: (s) => s.tone({ freq: 220, freqEnd: 110, dur: 0.1, type: "sawtooth", vol: 0.6 }),
  jump: (s) => s.tone({ freq: 300, freqEnd: 640, dur: 0.15, type: "square", vol: 0.6 }),
  stomp: (s) => s.noise({ dur: 0.12, vol: 0.8, lowpass: 900 }),
  coin: (s) => {
    s.tone({ freq: 990, dur: 0.06, type: "square", vol: 0.7 });
    s.tone({ freq: 1490, dur: 0.12, type: "square", vol: 0.7, delay: 0.06 });
  },
  powerup: (s) => {
    [523, 659, 784, 1047].forEach((f, i) => s.tone({ freq: f, dur: 0.09, type: "square", vol: 0.7, delay: i * 0.07 }));
  },
  shoot: (s) => s.tone({ freq: 1200, freqEnd: 400, dur: 0.08, type: "square", vol: 0.5 }),
  brick: (s) => s.noise({ dur: 0.08, vol: 0.6, lowpass: 2000 }),
  life: (s) => {
    [660, 880, 1100, 1320].forEach((f, i) => s.tone({ freq: f, dur: 0.1, type: "triangle", vol: 0.8, delay: i * 0.08 }));
  },
  explode: (s) => s.noise({ dur: 0.5, vol: 1, lowpass: 700 }),
  die: (s) => s.tone({ freq: 400, freqEnd: 60, dur: 0.5, type: "sawtooth", vol: 0.8 }),
  win: (s) => {
    [523, 659, 784, 1047, 1319].forEach((f, i) => s.tone({ freq: f, dur: 0.12, type: "square", vol: 0.8, delay: i * 0.1 }));
  },
  lose: (s) => {
    [392, 330, 262, 196].forEach((f, i) => s.tone({ freq: f, dur: 0.16, type: "triangle", vol: 0.8, delay: i * 0.14 }));
  },
  levelup: (s) => {
    [440, 554, 659, 880].forEach((f, i) => s.tone({ freq: f, dur: 0.1, type: "square", vol: 0.75, delay: i * 0.08 }));
  },
  click: (s) => s.tone({ freq: 700, dur: 0.05, type: "square", vol: 0.5 }),
};

export const sound = new SoundEngine();
