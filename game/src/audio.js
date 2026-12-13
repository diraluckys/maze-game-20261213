// Synthesized sound: every noise is made with WebAudio oscillators and
// filtered noise — no audio files, nothing loaded. Starts on first gesture.
let ctx = null;
let master = null;
let muted = false;
let ambientTimer = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
  startAmbient();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export function isMuted() { return muted; }

function tone({ freq = 440, end = null, type = 'sine', dur = 0.2, gain = 0.2, delay = 0 }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (end) osc.frequency.exponentialRampToValueAtTime(Math.max(20, end), t0 + dur);
  env.gain.setValueAtTime(0, t0);
  env.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(env).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst({ dur = 0.25, gain = 0.15, from = 1200, to = 300, delay = 0 }) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const length = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 0.9;
  filter.frequency.setValueAtTime(from, t0);
  filter.frequency.exponentialRampToValueAtTime(Math.max(40, to), t0 + dur);
  const env = ctx.createGain();
  env.gain.setValueAtTime(gain, t0);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  source.connect(filter).connect(env).connect(master);
  source.start(t0);
}

// A low drone plus the odd water drip: the flooded dark, breathing.
function startAmbient() {
  const drone = ctx.createOscillator();
  const droneGain = ctx.createGain();
  drone.type = 'triangle';
  drone.frequency.value = 55;
  droneGain.gain.value = 0.035;
  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 0.07;
  lfoGain.gain.value = 0.015;
  lfo.connect(lfoGain).connect(droneGain.gain);
  drone.connect(droneGain).connect(master);
  drone.start();
  lfo.start();
  const drip = () => {
    if (!muted) tone({ freq: 900 + Math.random() * 500, end: 320, dur: 0.16, gain: 0.045 });
    ambientTimer = window.setTimeout(drip, 2600 + Math.random() * 5200);
  };
  ambientTimer = window.setTimeout(drip, 1800);
}

export const sfx = {
  step: () => noiseBurst({ dur: 0.05, gain: 0.035, from: 500, to: 220 }),
  chalk: () => noiseBurst({ dur: 0.12, gain: 0.08, from: 2400, to: 1400 }),
  flask: () => { tone({ freq: 620, end: 930, dur: 0.14, gain: 0.12 }); tone({ freq: 1240, dur: 0.1, gain: 0.06, delay: 0.07 }); },
  key: () => [880, 1174, 1568].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.22, gain: 0.13, delay: i * 0.09 })),
  gateLocked: () => { tone({ freq: 140, type: 'square', dur: 0.12, gain: 0.07 }); noiseBurst({ dur: 0.1, gain: 0.06, from: 900, to: 400 }); },
  gateOpen: () => { noiseBurst({ dur: 0.7, gain: 0.12, from: 300, to: 90 }); tone({ freq: 98, end: 65, type: 'sawtooth', dur: 0.7, gain: 0.05 }); },
  brazier: () => { noiseBurst({ dur: 0.55, gain: 0.16, from: 500, to: 2400 }); tone({ freq: 523, type: 'triangle', dur: 0.4, gain: 0.1, delay: 0.08 }); tone({ freq: 784, type: 'triangle', dur: 0.45, gain: 0.09, delay: 0.18 }); },
  hurt: () => { tone({ freq: 220, end: 70, type: 'sawtooth', dur: 0.35, gain: 0.16 }); noiseBurst({ dur: 0.25, gain: 0.12, from: 1600, to: 300 }); },
  wispNear: () => tone({ freq: 1560, end: 1180, dur: 0.3, gain: 0.035 }),
  click: () => tone({ freq: 740, dur: 0.06, gain: 0.08 }),
  clear: () => [523, 659, 784, 1046].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.5, gain: 0.13, delay: i * 0.13 })),
  victory: () => [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.8, gain: 0.13, delay: i * 0.16 })),
  defeat: () => [330, 262, 196, 131].forEach((f, i) => tone({ freq: f, type: 'triangle', dur: 0.6, gain: 0.12, delay: i * 0.2 })),
};
