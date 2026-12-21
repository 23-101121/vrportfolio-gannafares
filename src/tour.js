/* ==========================================================================
   tour.js — first-time onboarding, like Figma's tooltip tours: a small card
   floats in front of each part of the workspace ("1 of 4 · Next →") and
   explains the controls there. Shown once after ENTER THE CANVAS; replay it
   from ☰ Menu. Works with the controllers or the mouse.
   ========================================================================== */
import * as THREE from 'three';
import { makeHit } from './hits.js';
import { C, FONTS, canvasPanel, ease, roundRect, tween, wrapLines } from './ui.js';

const W = 0.6;
const H = 0.34;
const PPM = 1100;

const STEPS = [
  {
    at: [0, 1.5, 0.36],
    title: 'This is my design file',
    xr: 'Every frame is a real project. Point and pull the trigger to select one. Hold the trigger and move to slide the canvas; stick up / down zooms.',
    desk: 'Every frame is a real project. Click to select one. Drag to slide the canvas; the mouse wheel zooms.',
  },
  {
    at: [40, 1.4, 0.2],
    title: 'Layers',
    xr: 'Every section and project, like Figma’s layers panel. Point at one to jump to it; stick up / down scrolls the list.',
    desk: 'Every section and project, like Figma’s layers panel. Click one to jump to it; the wheel scrolls the list.',
  },
  {
    at: [-42, 1.4, 0.2],
    title: 'Preview · Inspect',
    xr: 'The real screens on their device. ◀ ▶ flip through them, Inspect shows the details. Squeeze the grip on the screen to hold the device in your hand. ⤢ opens it at room size.',
    desk: 'The real screens on their device. ◀ ▶ flip through them, Inspect shows the details. “Hold it” puts the device in front of you. ⤢ opens it at room size.',
  },
  {
    at: [0, 1.35, -0.5],
    title: '☰ Menu',
    xr: 'Help, settings (seated mode, turning, sound), recenter and Exit VR. Press B or Y any time to open it.',
    desk: 'Help, settings, recenter and this tour again. Press M any time to open it.',
  },
];

export function createTour({ parent, isXR, onClose }) {
  let step = -1;
  let hover = null;
  const card = canvasPanel(W, H, () => {}, { ppm: PPM });
  card.visible = false;
  card.renderOrder = 5;
  parent.add(card);

  function draw() {
    const s = STEPS[step];
    if (!s) return;
    card.userData.redraw((ctx, w, h) => {
      ctx.fillStyle = C.surface2;
      roundRect(ctx, 2, 2, w - 4, h - 4, 28);
      ctx.fill();
      ctx.strokeStyle = C.pink;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = C.muted;
      ctx.font = `600 22px ${FONTS.body}`;
      ctx.letterSpacing = '4px';
      ctx.fillText(`${step + 1} OF ${STEPS.length}`, 36, 56);
      ctx.letterSpacing = '0px';
      ctx.fillStyle = C.text;
      ctx.font = `600 38px ${FONTS.body}`;
      ctx.fillText(s.title, 36, 106);
      ctx.fillStyle = C.soft;
      ctx.font = `400 25px ${FONTS.body}`;
      wrapLines(ctx, isXR() ? s.xr : s.desk, w - 72, 5).forEach((l, i) => ctx.fillText(l, 36, 150 + i * 34));
      /* Skip · Next → */
      const by = h - 58;
      ctx.textBaseline = 'middle';
      ctx.fillStyle = hover === 'skip' ? C.pink : C.muted;
      ctx.font = `600 24px ${FONTS.body}`;
      ctx.fillText(step < STEPS.length - 1 ? 'Skip the tour' : '', 36, by + 2);
      const label = step < STEPS.length - 1 ? 'Next  →' : 'Got it';
      ctx.fillStyle = hover === 'next' ? C.text : C.pink;
      roundRect(ctx, w - 216, by - 26, 180, 52, 26);
      ctx.fill();
      ctx.fillStyle = C.bg;
      ctx.textAlign = 'center';
      ctx.fillText(label, w - 126, by + 2);
    });
  }

  function place() {
    const [deg, dist, y] = STEPS[step].at;
    const a = THREE.MathUtils.degToRad(deg);
    card.position.set(-Math.sin(a) * dist, y, -Math.cos(a) * dist);
    card.rotation.set(0, a, 0);
  }

  async function go(i) {
    if (i >= STEPS.length) { stop(); return; }
    step = i;
    hover = null;
    draw();
    place();
    card.visible = true;
    card.scale.setScalar(0.85);
    await tween(0.25, (e) => card.scale.setScalar(0.85 + 0.15 * e), ease.out);
  }
  function stop() {
    if (step < 0) return;
    step = -1;
    card.visible = false;
    onClose?.();
  }

  const part = (i) => {
    const x = i.uv.x * W * PPM;
    const y = (1 - i.uv.y) * H * PPM;
    if (y < H * PPM - 100) return null;
    if (x > W * PPM - 230) return 'next';
    if (x < 260) return 'skip';
    return null;
  };
  makeHit(card, {
    onPoint: (i) => { const p = part(i); if (p !== hover) { hover = p; draw(); } },
    onHover: (on) => { if (!on && hover) { hover = null; draw(); } },
    onSelect: (i) => {
      const p = part(i);
      if (p === 'next') go(step + 1);
      else if (p === 'skip') stop();
    },
  });

  return {
    get active() { return step >= 0; },
    start: () => go(0),
    next: () => go(step + 1),
    stop,
  };
}
