// ONE SEASON LATER — synthesized WebAudio, no audio files. A find is a
// bright two-note chirp that climbs with the combo, a miss a soft low
// thud, a hint a shimmer, a win a little season-turning arpeggio. The
// context is created on the first user gesture (browser autoplay rules)
// and every call is a no-op while muted or before that gesture.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = !!value; }
export function isMuted() { return muted; }

function ensure() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, at, dur, type = 'sine', gain = 0.12) {
  const ac = ensure();
  if (!ac) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const t0 = ac.currentTime + at;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export function playFind(combo = 1) {
  const base = 660 * Math.pow(1.059, Math.min(combo - 1, 8));
  tone(base, 0, 0.16, 'triangle', 0.16);
  tone(base * 1.5, 0.07, 0.22, 'triangle', 0.14);
}

export function playMiss() { tone(160, 0, 0.18, 'sine', 0.10); }
export function playHint() { tone(1180, 0, 0.3, 'sine', 0.07); tone(1560, 0.1, 0.3, 'sine', 0.06); }
export function playBlink() { tone(880, 0, 0.1, 'square', 0.04); tone(660, 0.09, 0.1, 'square', 0.04); }
export function playClick() { tone(520, 0, 0.06, 'triangle', 0.06); }

export function playWin() {
  [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.11, 0.34, 'triangle', 0.14));
}

export function playLose() {
  [392, 330, 262].forEach((f, i) => tone(f, i * 0.14, 0.3, 'sine', 0.10));
}
