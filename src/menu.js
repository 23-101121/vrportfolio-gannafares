/* ==========================================================================
   menu.js — the menu, like Figma's main menu: a small dark panel that
   opens in front of you (toolbar "☰ Menu", B / Y button, M key).
   Drag its top bar to move it; ✕ hides it.

   Main:      Help · Settings · Replay the tour · Recenter · Exit VR
   Help:      the controls
   Settings:  turning angle, seated mode, sound
   ========================================================================== */
import * as THREE from 'three';
import { makeHit } from './hits.js';
import { C, FONTS, canvasPanel, ease, fitText, roundRect, tween } from './ui.js';

const W = 0.5;
const H = 0.56;
const PPM = 1300;
const HEAD = 118;
const ROW = 62;

const HELP_XR = [
  ['Point + trigger', 'select'],
  ['Hold trigger on the canvas', 'move it'],
  ['Stick ↑ ↓ while pointing', 'scroll / zoom'],
  ['Stick ← →', 'turn'],
  ['Grip on the Preview screen', 'hold the device'],
  ['Floor + trigger (open in space)', 'go there'],
  ['Grip elsewhere', 'recenter'],
  ['Bar under a panel + trigger', 'move the panel'],
  ['Hands: pinch', 'select'],
  ['B / Y', 'back · this menu'],
];
const HELP_DESK = [
  ['Click', 'select'],
  ['Drag the canvas', 'move it'],
  ['Mouse wheel', 'scroll / zoom'],
  ['Drag elsewhere', 'look around'],
  ['Hold it (Preview)', 'hold the device'],
  ['Click the floor (open in space)', 'go there'],
  ['M', 'this menu'],
  ['Esc', 'back'],
];

export function createMenu({ settings, actions, isXR }) {
  const group = new THREE.Group();
  group.visible = false;
  let view = 'main';
  let rows = [];
  let hoverRow = -1;
  let hoverHead = null;

  const build = () => {
    if (view === 'main') {
      rows = [
        { text: 'Help', right: 'controls  ›', go: () => setView('help') },
        { text: 'Settings', right: '›', go: () => setView('settings') },
        { text: 'Replay the tour', go: () => { api.close(); actions.tour(); } },
        { text: 'Recenter', go: () => actions.recenter() },
        { text: 'Reset the layout', right: 'panels back', go: () => actions.resetLayout() },
        { text: 'My website', right: 'gannafares.com  ↗', go: () => actions.openLink('https://gannafares.com') },
      ];
      if (isXR()) rows.push({ line: true }, { text: 'Exit VR', accent: true, go: () => actions.exitXR() });
    } else if (view === 'help') {
      rows = (isXR() ? HELP_XR : HELP_DESK).map(([a, b]) => ({ help: true, text: a, right: b }));
    } else {
      rows = [
        { text: 'Turning', right: `Snap ${settings.turn}°`, go: () => { settings.turn = settings.turn === 30 ? 45 : 30; actions.saveSettings(); } },
        { text: 'Seated mode', right: settings.seated ? 'On' : 'Off', go: () => { settings.seated = !settings.seated; actions.saveSettings(); actions.applySeated(); } },
        { text: 'Sound', right: settings.sound ? 'On' : 'Off', go: () => { settings.sound = !settings.sound; actions.saveSettings(); } },
        { text: 'Music', right: settings.music ? 'On' : 'Off', go: () => { settings.music = !settings.music; actions.saveSettings(); } },
        { text: 'Gallery spin', right: settings.gallerySpin ? 'On' : 'Off', go: () => { settings.gallerySpin = !settings.gallerySpin; actions.saveSettings(); } },
        { text: 'Panels', right: settings.near ? 'Near' : 'Far', go: () => { settings.near = !settings.near; actions.saveSettings(); actions.applyDistance(); } },
        { note: 'Seated lifts your view to standing height.' },
        { note: 'Near brings the panels closer, easier to read.' },
      ];
    }
  };

  const panel = canvasPanel(W, H, () => {}, { ppm: PPM });
  group.add(panel);

  function draw() {
    build();
    panel.userData.redraw((ctx, w, h) => {
      ctx.fillStyle = C.surface;
      roundRect(ctx, 0, 0, w, h, 30);
      ctx.fill();
      ctx.strokeStyle = C.lineStrong;
      ctx.lineWidth = 3;
      ctx.stroke();
      /* top bar: title, ✕ — drag it to move the menu */
      ctx.textBaseline = 'middle';
      ctx.fillStyle = hoverHead === 'back' ? C.pink : C.text;
      ctx.font = `600 34px ${FONTS.body}`;
      ctx.fillText({ main: '☰   Menu', help: '←   Help', settings: '←   Settings' }[view], 34, 58);
      ctx.textAlign = 'right';
      ctx.fillStyle = hoverHead === 'close' ? C.pink : C.muted;
      ctx.font = `400 40px ${FONTS.body}`;
      ctx.fillText('✕', w - 34, 58);
      if (hoverHead === 'drag') {
        ctx.fillStyle = C.dim;
        ctx.font = `400 20px ${FONTS.body}`;
        ctx.fillText('hold + move to drag', w - 96, 60);
      }
      ctx.textAlign = 'left';
      ctx.fillStyle = C.line;
      ctx.fillRect(24, HEAD - 10, w - 48, 2);

      rows.forEach((r, i) => {
        const y = HEAD + i * ROW;
        const mid = y + ROW / 2;
        if (r.line) { ctx.fillStyle = C.line; ctx.fillRect(30, mid, w - 60, 2); return; }
        if (r.note) {
          ctx.fillStyle = C.dim;
          ctx.font = `400 22px ${FONTS.body}`;
          ctx.fillText(fitText(ctx, r.note, w - 68), 34, mid);
          return;
        }
        const active = !r.help && i === hoverRow;
        if (active) { ctx.fillStyle = 'rgba(242, 234, 220, 0.07)'; roundRect(ctx, 14, y + 4, w - 28, ROW - 8, 10); ctx.fill(); }
        ctx.fillStyle = r.accent ? C.pink : r.help ? C.soft : C.text;
        ctx.font = `${r.help ? 400 : 600} ${r.help ? 24 : 30}px ${FONTS.body}`;
        ctx.fillText(fitText(ctx, r.text, w * (r.help ? 0.56 : 0.55)), 34, mid);
        if (r.right) {
          ctx.textAlign = 'right';
          ctx.fillStyle = r.help ? C.muted : active ? C.pink : C.dim;
          ctx.font = `400 ${r.help ? 22 : 26}px ${FONTS.body}`;
          ctx.fillText(fitText(ctx, r.right, w * 0.36), w - 34, mid);
          ctx.textAlign = 'left';
        }
      });
    });
  }

  const setView = (v) => { view = v; hoverRow = -1; draw(); };
  const px = (i) => ({ x: i.uv.x * W * PPM, y: (1 - i.uv.y) * H * PPM });
  const rowAt = (i) => { const { y } = px(i); return y < HEAD ? -1 : Math.floor((y - HEAD) / ROW); };
  const headPart = (i) => {
    const { x, y } = px(i);
    if (y >= HEAD) return null;
    if (x > W * PPM - 100) return 'close';
    if (view !== 'main' && x < 300) return 'back';
    return 'drag';
  };

  let drag = null;
  makeHit(panel, {
    onPoint: (i) => {
      const r = rowAt(i);
      const hh = headPart(i);
      if (r !== hoverRow || hh !== hoverHead) { hoverRow = r; hoverHead = hh; draw(); }
    },
    onHover: (on) => { if (!on) { hoverRow = -1; hoverHead = null; draw(); } },
    onSelect: (i) => {
      const hh = headPart(i);
      if (hh === 'close') { api.close(); return; }
      if (hh === 'back') { setView('main'); return; }
      const r = rows[rowAt(i)];
      if (r?.go) { r.go(); if (group.visible) draw(); }
    },
    /* drag the top bar to move the menu; anywhere else a shaky press still clicks */
    onDragStart: (i) => {
      drag = headPart(i) === 'drag' ? i.distance : null;
      return drag != null;
    },
    onDrag: (ray) => {
      if (drag == null) return;
      ray.at(drag, group.position);
      group.lookAt(ray.origin.x, group.position.y, ray.origin.z);
    },
    onDragEnd: () => { drag = null; },
  });

  const api = {
    group,
    get open() { return group.visible; },
    show(pos, faceFrom) {
      view = 'main';
      group.position.copy(pos);
      group.lookAt(faceFrom.x, pos.y, faceFrom.z);
      group.visible = true;
      draw();
      /* pops open from slightly smaller */
      group.scale.setScalar(0.88);
      tween(0.22, (e) => group.scale.setScalar(0.88 + 0.12 * e), ease.out);
    },
    close() { group.visible = false; },
  };
  return api;
}
