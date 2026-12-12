// Tiny WebAudio synth: every sound is generated, nothing is loaded.
// The context is created lazily on the first user gesture.

let ctx = null;
let master = null;
let muted = false;

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}

export function isMuted() {
  return muted;
}

export function unlockAudio() {
  if (ctx) {
    if (ctx.state === "suspended") ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
}

function tone(freq, startAt, duration, type, volume, slideTo) {
  if (!ctx || muted) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, startAt);
  if (slideTo) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), startAt + duration);
  }
  gain.gain.setValueAtTime(0, startAt);
  gain.gain.linearRampToValueAtTime(volume, startAt + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  osc.connect(gain);
  gain.connect(master);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.05);
}

function noiseBurst(startAt, duration, volume, filterFreq) {
  if (!ctx || muted) return;
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.value = volume;
  source.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  source.start(startAt);
}

function now() {
  return ctx ? ctx.currentTime : 0;
}

export const sfx = {
  step() {
    tone(180 + Math.random() * 40, now(), 0.05, "sine", 0.05);
  },
  bump() {
    tone(90, now(), 0.09, "square", 0.06, 60);
  },
  gem(combo) {
    const base = 660 * Math.pow(1.0595, Math.min(combo, 12));
    tone(base, now(), 0.16, "sine", 0.16);
    tone(base * 1.5, now() + 0.05, 0.2, "sine", 0.12);
  },
  key() {
    const t = now();
    [523, 659, 784, 1047].forEach((f, i) => tone(f, t + i * 0.09, 0.28, "triangle", 0.18));
  },
  doorOpen() {
    const t = now();
    noiseBurst(t, 0.5, 0.12, 500);
    tone(130, t, 0.55, "sawtooth", 0.07, 65);
    tone(392, t + 0.35, 0.4, "triangle", 0.14);
    tone(587, t + 0.5, 0.5, "triangle", 0.14);
  },
  hurt() {
    const t = now();
    tone(320, t, 0.3, "sawtooth", 0.16, 90);
    noiseBurst(t, 0.2, 0.1, 900);
  },
  heart() {
    const t = now();
    tone(494, t, 0.2, "sine", 0.15);
    tone(740, t + 0.12, 0.3, "sine", 0.15);
  },
  levelClear() {
    const t = now();
    [392, 523, 659, 784, 1047].forEach((f, i) =>
      tone(f, t + i * 0.11, 0.45, "triangle", 0.17)
    );
  },
  gameOver() {
    const t = now();
    [392, 330, 262, 196].forEach((f, i) =>
      tone(f, t + i * 0.22, 0.5, "triangle", 0.16)
    );
  },
  victory() {
    const t = now();
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) =>
      tone(f, t + i * 0.16, 0.55, "triangle", 0.18)
    );
  },
  click() {
    tone(880, now(), 0.06, "sine", 0.08);
  },
  sentinelWarn() {
    tone(1175, now(), 0.12, "square", 0.045);
  },
};
