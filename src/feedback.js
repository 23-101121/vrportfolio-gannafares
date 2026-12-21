/* ==========================================================================
   feedback.js — what you feel and hear when you do something:
   a short buzz in the controller and a soft click (made in code, no files).
   Sound can be turned off in ☰ Settings.
   ========================================================================== */
let audio = null;
export const feedback = { sound: true };

function ctx() {
  if (!audio) {
    const A = window.AudioContext || window.webkitAudioContext;
    if (!A) return null;
    audio = new A();
  }
  if (audio.state === 'suspended') audio.resume();
  return audio;
}

/* kind: 'select' (soft tick) · 'grab' (lower, rounder) · 'open' (two notes) */
export function click(kind = 'select') {
  if (!feedback.sound) return;
  const a = ctx();
  if (!a) return;
  const notes = { select: [[1250, 0, 0.05]], grab: [[520, 0, 0.09]], open: [[660, 0, 0.07], [990, 0.06, 0.09]] }[kind] || [[1250, 0, 0.05]];
  for (const [freq, delay, len] of notes) {
    const t = a.currentTime + delay;
    const o = a.createOscillator();
    const g = a.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(freq * 0.7, t + len);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + len + 0.02);
  }
}

/* buzz the controller (XRInputSource) if it can */
export function buzz(source, strength = 0.3, ms = 25) {
  source?.gamepad?.hapticActuators?.[0]?.pulse?.(strength, ms);
}
