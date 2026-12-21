/* ==========================================================================
   music.js — quiet background music. Put a track at public/music.mp3 (a
   calm, loopable, royalty-free piece). It starts when you enter the canvas
   (browsers only allow sound after a click), fades in and out, loops, and
   can be turned off in ☰ Menu → Settings → Music. No file → no music, no error.
   ========================================================================== */
const VOLUME = 0.22; /* background: under the click sounds */

export function createMusic(settings) {
  const audio = new Audio('./music.mp3');
  audio.loop = true;
  audio.preload = 'auto';
  audio.volume = 0;
  let ok = true;
  let started = false;
  let target = 0;
  audio.addEventListener('error', () => { ok = false; });
  const play = () => { if (ok) audio.play().catch(() => { /* not allowed yet / no file */ }); };
  return {
    get available() { return ok; },
    /* call from a click (enter the canvas) */
    start() { started = true; if (settings.music) { target = VOLUME; play(); } },
    apply() { target = started && settings.music ? VOLUME : 0; if (target) play(); },
    pause() { target = 0; },
    stop() { target = 0; audio.volume = 0; audio.pause(); },
    update(dt) {
      if (!ok) return;
      const v = audio.volume + Math.sign(target - audio.volume) * Math.min(Math.abs(target - audio.volume), dt * 0.25);
      audio.volume = Math.max(0, Math.min(1, v));
      if (target === 0 && audio.volume === 0 && !audio.paused) audio.pause();
    },
  };
}
