/* ==========================================================================
   Ganna Fares — THE INFINITE CANVAS (WebXR + three.js). Made for VR first.

   A floating design workspace around you, built from the real portfolio:
   Layers (left) · Canvas window (centre) · Preview (right) · toolbar (below).
   "Open in space" turns the selected project into room-sized pages.
   Extras: menu (help, settings, tour, recenter, Exit VR) · first-time tour ·
   Inspect tab · hold the Preview's device in your hand · teleport while a
   project is open in space · click sound + controller buzz · safety note
   before Enter VR.

   VR (Quest 3S): point + trigger select · hold trigger on the canvas and move
   to pan · stick up/down over something scrolls or zooms it · stick
   left/right = snap turn · grip on the Preview screen = hold the device,
   grip elsewhere = recenter · B / Y = back, or the menu · open in space:
   floor + trigger = go there. You stay in place on the workspace, so it's
   comfortable seated or standing.
   Laptop: same scene with the mouse — drag to pan / look, wheel to zoom /
   scroll, click to select, M menu, Esc to go back.
   ========================================================================== */
import * as THREE from 'three';
import { VRButton } from 'three/addons/webxr/VRButton.js';
import { ARButton } from 'three/addons/webxr/ARButton.js';
import { XRControllerModelFactory } from 'three/addons/webxr/XRControllerModelFactory.js';
import { XRHandModelFactory } from 'three/addons/webxr/XRHandModelFactory.js';
import { loadProjects } from './data.js';
import { createWorkspace } from './workspace.js';
import { openStage } from './stage.js';
import { createMenu } from './menu.js';
import { createTour } from './tour.js';
import { createHolder } from './device3d.js';
import { createGallery } from './gallery.js';
import { createMusic } from './music.js';
import { buzz, click, feedback } from './feedback.js';
import { hits, makeHit } from './hits.js';
import { C, FONTS, REDUCED, canvasPanel, ease, fontsReady, loadImage, roundRect, stepTweens, textureFrom, tween } from './ui.js';

/* ---------- renderer, scene, camera ---------- */
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); /* alpha: see-through in mixed reality */
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.localClippingEnabled = true;
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
renderer.xr.setFoveation?.(0.35);
document.body.appendChild(renderer.domElement);
/* two ways in: full VR, or mixed reality (the workspace floats in your own room, Quest passthrough) */
const vrButton = VRButton.createButton(renderer, { optionalFeatures: ['hand-tracking'] });
const mrButton = ARButton.createButton(renderer, { optionalFeatures: ['local-floor', 'hand-tracking'] });
document.body.append(vrButton, mrButton);
/* ARButton says START/STOP AR; call it mixed reality */
new MutationObserver(() => {
  const t = mrButton.textContent;
  const want = t === 'START AR' ? 'MIXED REALITY' : t === 'STOP AR' ? 'EXIT MR' : t === 'AR NOT SUPPORTED' ? 'MR NOT SUPPORTED' : t;
  if (t !== want) mrButton.textContent = want;
}).observe(mrButton, { childList: true, characterData: true, subtree: true });
mrButton.textContent = mrButton.textContent === 'START AR' ? 'MIXED REALITY' : mrButton.textContent.replace('AR', 'MR');
/* on a laptop there's no headset: hide the buttons instead of showing "NOT SUPPORTED" */
for (const b of [vrButton, mrButton]) {
  const check = () => b.classList.toggle('is-off', /not supported|not allowed/i.test(b.textContent));
  new MutationObserver(check).observe(b, { childList: true, characterData: true, subtree: true });
  check();
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(C.bg);
scene.fog = new THREE.Fog(C.bg, 9, 40);
/* light for the 3D devices: a warm fill + a soft key from above-front */
scene.add(new THREE.HemisphereLight('#f2eadc', '#13110f', 1.1));
const key = new THREE.DirectionalLight('#ffe8d2', 1.6);
key.position.set(0.6, 3, 2);
scene.add(key);

const DESK_EYE = 1.6;
const camera = new THREE.PerspectiveCamera(66, window.innerWidth / window.innerHeight, 0.03, 120);
const rig = new THREE.Group();
rig.add(camera);
scene.add(rig);

/* the room: a soft warm floor under you with a faint canvas dot grid, your
   background colour everywhere else */
const room = new THREE.Group();
scene.add(room);
let floor;
{
  const S = 1024;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  grad.addColorStop(0, '#241f1a');
  grad.addColorStop(0.55, '#1a1714');
  grad.addColorStop(1, C.bg);
  g.fillStyle = grad;
  g.fillRect(0, 0, S, S);
  /* dots every 0.5 m (18 m across), fading out with distance */
  const step = S / 36;
  for (let y = step / 2; y < S; y += step) {
    for (let x = step / 2; x < S; x += step) {
      const r = Math.hypot(x - S / 2, y - S / 2) / (S / 2);
      if (r > 0.92) continue;
      g.fillStyle = `rgba(242, 234, 220, ${0.16 * (1 - r) ** 1.5})`;
      g.beginPath();
      g.arc(x, y, 2.2, 0, Math.PI * 2);
      g.fill();
    }
  }
  floor = new THREE.Mesh(new THREE.CircleGeometry(9, 72), new THREE.MeshBasicMaterial({ map: textureFrom(c), depthWrite: false }));
  floor.rotation.x = -Math.PI / 2;
  floor.renderOrder = -2;
  room.add(floor);
}

/* a quick fade to the background colour when you jump (comfort) */
const fader = new THREE.Mesh(
  new THREE.SphereGeometry(0.3, 16, 12),
  new THREE.MeshBasicMaterial({ color: C.bg, side: THREE.BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false, fog: false }),
);
fader.renderOrder = 9999;
fader.visible = false;
scene.add(fader);
function fade(to, dur = 0.15) {
  const from = fader.material.opacity;
  fader.visible = true;
  return tween(dur, (e) => {
    fader.material.opacity = from + (to - from) * e;
    fader.visible = fader.material.opacity > 0.001;
  }, (x) => x);
}

/* ---------- state + settings ---------- */
const app = { mode: 'loading', ws: null, stage: null, current: null, frames: [], menu: null, tour: null, holder: null, seatLift: 0, rigBefore: null };
const isXR = () => renderer.xr.isPresenting;
const helpEl = document.getElementById('help');
const backBtn = document.getElementById('back');
const linkEl = document.getElementById('linkout');
linkEl.addEventListener('click', () => { linkEl.hidden = true; });
/* another tab (a video, the website): the music stops; back here, it fades in again */
document.addEventListener('visibilitychange', () => { if (document.hidden) music.stop(); else music.apply(); });
const settings = { turn: 30, seated: false, sound: true, music: true, near: true, gallerySpin: true };
try { Object.assign(settings, JSON.parse(localStorage.getItem('vr-settings') || '{}')); } catch { /* defaults */ }
feedback.sound = settings.sound;
const music = createMusic(settings);

/* laptop view: standing just behind the workspace centre so all panels fit */
const look = { yaw: 0, pitch: 0 };
function applyDeskCamera() {
  if (isXR()) return;
  camera.position.set(0, DESK_EYE, 0.45); /* laptop: the workspace fills the screen */
  camera.rotation.set(look.pitch, look.yaw, 0, 'YXZ');
}

/* where your head is (→ head) and which way you face, flat */
const Y = new THREE.Vector3(0, 1, 0);
const head = new THREE.Vector3();
const tmpV = new THREE.Vector3();
function headYaw() {
  rig.updateMatrixWorld(true);
  camera.getWorldPosition(head);
  camera.getWorldDirection(tmpV);
  return Math.atan2(-tmpV.x, -tmpV.z);
}

/* put the workspace around your head, facing where you look */
function recenter() {
  const ws = app.ws;
  if (!ws) return;
  if (isXR()) {
    const yaw = headYaw();
    ws.root.position.copy(head);
    ws.root.rotation.set(0, yaw, 0);
    if (app.mode !== 'space') { /* while a project is open, it stays where it is */
      room.position.set(head.x, 0, head.z);
      room.rotation.set(0, yaw, 0);
    }
  } else {
    ws.root.position.set(0, DESK_EYE, 0);
    ws.root.rotation.set(0, 0, 0);
    room.position.set(0, 0, 0);
    room.rotation.set(0, 0, 0);
  }
}
/* seated mode: lift your view to standing height */
function applySeated() {
  if (!isXR()) return;
  rig.updateMatrixWorld(true);
  app.seatLift = settings.seated ? Math.max(0, DESK_EYE - camera.position.y) : 0;
  rig.position.y = app.seatLift;
  recenter();
}

/* ---------- actions (panels, toolbar, menu call these) ---------- */
const actions = {
  async enter() {
    if (app.mode !== 'intro') return;
    app.mode = 'busy';
    click('open');
    music.start(); /* needs this click to be allowed to play */
    await app.ws.unfold();
    app.gallery.show(); /* the dome gallery fades in around you */
    app.mode = 'ws';
    actions.select(app.frames[0].project, { focus: false });
    refreshHelp();
    if (!localStorage.getItem('vr-tour-done')) app.tour.start();
  },
  select(project, { focus = true } = {}) {
    if (app.mode === 'space') return;
    app.current = project;
    app.holder?.release();
    app.ws.preview.show(project);
    app.ws.canvas.select(project, focus);
    if (!focus) app.ws.canvas.home();
    app.ws.layers.setCurrent(project);
    const f = app.ws.canvas.frameOf(project);
    app.ws.setCrumb(`${f?.section || ''}  /  ${project.title}`);
  },
  /* a frame picked in the gallery behind you: it lifts off towards you, a
     quick blink turns you back to the workspace, then the picture drops onto
     the canvas, which zooms to that project */
  async pickFromGallery(project, tile) {
    if (app.mode !== 'ws') return;
    app.mode = 'busy';
    click('open');
    const ws = app.ws;
    const frame = ws.canvas.frameOf(project);
    const aspect = frame?.w || 1.4;
    const ghost = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: frame?.cover.material.map || tile.material.map, transparent: true, toneMapped: false, depthTest: false }),
    );
    ghost.renderOrder = 50;
    scene.add(ghost);
    const from = tile.getWorldPosition(new THREE.Vector3());
    camera.getWorldPosition(head);
    const near = from.clone().lerp(head, 0.8);
    ghost.quaternion.copy(tile.getWorldQuaternion(new THREE.Quaternion()));
    await tween(REDUCED ? 0.01 : 0.45, (e) => {
      ghost.position.lerpVectors(from, near, e);
      const h = THREE.MathUtils.lerp(2.3, 0.5, e);
      ghost.scale.set(h * aspect, h, 1);
    });
    /* blink, and you face the workspace again */
    await fade(1, 0.15);
    if (isXR()) {
      const d = ws.root.rotation.y - headYaw();
      rig.position.sub(head).applyAxisAngle(Y, d).add(head);
      rig.rotation.y += d;
    } else { look.yaw = 0; look.pitch = 0; applyDeskCamera(); }
    actions.select(project);
    rig.updateMatrixWorld(true);
    camera.getWorldPosition(head);
    const yaw = headYaw();
    const start = head.clone().add(new THREE.Vector3(-Math.sin(yaw) * 0.9, -0.05, -Math.cos(yaw) * 0.9));
    const q = ws.canvas.group.getWorldQuaternion(new THREE.Quaternion());
    const to = ws.canvas.group.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0, 0.03).applyQuaternion(q));
    const endH = 1.48 * 0.62 * ws.canvas.group.getWorldScale(new THREE.Vector3()).y; /* the focused frame's size */
    ghost.quaternion.copy(q);
    ghost.position.copy(start);
    fade(0, 0.25);
    await tween(REDUCED ? 0.01 : 0.75, (e) => {
      ghost.position.lerpVectors(start, to, e);
      const h = THREE.MathUtils.lerp(0.4, endH, e);
      ghost.scale.set(h * aspect, h, 1);
      ghost.material.opacity = 1 - THREE.MathUtils.smoothstep(e, 0.7, 1);
    }, ease.inOut);
    scene.remove(ghost);
    ghost.geometry.dispose();
    ghost.material.dispose();
    app.mode = 'ws';
  },
  step(dir) { app.ws.preview.step(dir); },
  project(dir) {
    const list = app.frames.map((f) => f.project);
    const i = list.indexOf(app.current);
    actions.select(list[(i + dir + list.length) % list.length]);
  },
  contact() {
    app.current = null;
    app.holder?.release();
    app.ws.preview.showContact();
    app.ws.layers.setCurrent(null);
    app.ws.setCrumb('Contact');
  },
  fit() { app.ws.canvas.fit(); },
  recenter,
  openInSpace() {
    const project = app.ws.preview.project;
    if (!project || app.mode !== 'ws') return;
    app.holder?.release();
    app.menu.close();
    const eye = isXR() ? app.ws.root.position.y : DESK_EYE;
    const from = room.worldToLocal(app.ws.preview.group.getWorldPosition(new THREE.Vector3()));
    app.stage = openStage(room, project, { eye, from });
    app.rigBefore = rig.position.clone();
    app.ws.ws.visible = false;
    app.mode = 'space';
    backPad.visible = isXR(); /* laptops get the on-screen button instead */
    closeBtn.position.set(1.15, eye + 0.62, -2.0);
    closeBtn.rotation.set(0, Math.atan2(-1.15, 2.0), 0); /* turned to face you */
    closeBtn.visible = true;
    click('open');
    refreshHelp();
  },
  async back() {
    if (app.mode !== 'space' || !app.stage) return;
    const s = app.stage;
    app.stage = null;
    app.mode = 'busy';
    backPad.visible = false;
    closeBtn.visible = false;
    marker.visible = false;
    /* if you walked around, come back to your spot first */
    if (app.rigBefore && app.rigBefore.distanceToSquared(rig.position) > 1e-4) {
      await fade(1, 0.12);
      rig.position.copy(app.rigBefore);
      await fade(0, 0.18);
    }
    await s.close();
    app.ws.ws.visible = true;
    app.mode = 'ws';
    refreshHelp();
  },
  menu() { toggleMenu(); },
  tour() { if (app.mode === 'ws') app.tour.start(); },
  hold() {
    if (app.holder.held) { app.holder.release(); return; }
    if (app.mode === 'ws' && app.holder.pickUp(null)) click('grab');
  },
  screenChanged() { app.holder?.refresh(); },
  exitXR() { renderer.xr.getSession()?.end(); },
  /* a link (YouTube walkthrough, gannafares.com) opens in a new browser tab;
     in the headset that means leaving VR first, so the session ends. If the
     browser blocks the new tab, an "Open the link" button shows instead. */
  openLink(url) {
    if (!url) return;
    click('open');
    music.pause();
    const w = window.open(url, '_blank');
    if (w) w.opener = null;
    if (isXR()) renderer.xr.getSession()?.end();
    if (!w) { linkEl.href = url; linkEl.hidden = false; }
  },
  /* headset: panels a little closer (easier to read) or at the laptop distance */
  applyDistance() { app.ws?.setDistance(isXR() && settings.near ? 0.85 : 1); },
  resetLayout() { actions.applyDistance(); recenter(); },
  saveSettings() {
    feedback.sound = settings.sound;
    music.apply();
    try { localStorage.setItem('vr-settings', JSON.stringify(settings)); } catch { /* private mode */ }
  },
  applySeated,
};

/* menu: opens in front of you; again = close */
function toggleMenu() {
  const m = app.menu;
  if (!m || app.mode === 'loading' || app.mode === 'intro') return;
  if (m.open) { m.close(); return; }
  const yaw = headYaw();
  const dist = isXR() ? 0.95 : 0.95; /* not too close to your face */
  m.show(new THREE.Vector3(head.x - Math.sin(yaw) * dist, head.y - (isXR() ? 0.1 : 0.02), head.z - Math.cos(yaw) * dist), head);
  click('select');
}

/* "back" pad on the floor in front of you while a project is open in space */
let backHover = false;
const backPad = canvasPanel(1.2, 0.22, (ctx, w, h) => {
  ctx.fillStyle = backHover ? C.text : C.pink;
  roundRect(ctx, 2, 2, w - 4, h - 4, (h - 4) / 2);
  ctx.fill();
  ctx.fillStyle = C.bg;
  ctx.font = `600 ${Math.round(h * 0.36)}px ${FONTS.body}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('←  Back to the workspace', w / 2, h / 2 + 2);
}, { ppm: 500 });
backPad.position.set(0, 0.55, -1.25);
backPad.rotation.x = -0.9;
backPad.visible = false;
room.add(backPad);
makeHit(backPad, { onSelect: () => actions.back(), onHover: (on) => { backHover = on; backPad.userData.redraw(); } });

/* ✕ Close: up on the right of the project while it's open in space, easy
   to find in the headset and on a laptop */
let closeHover = false;
const closeBtn = canvasPanel(0.5, 0.15, (ctx, w, h) => {
  ctx.fillStyle = closeHover ? C.pink : 'rgba(19, 17, 15, 0.92)';
  roundRect(ctx, 3, 3, w - 6, h - 6, (h - 6) / 2);
  ctx.fill();
  ctx.strokeStyle = closeHover ? C.pink : 'rgba(242, 234, 220, 0.45)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = closeHover ? C.bg : C.text;
  ctx.font = `600 ${Math.round(h * 0.4)}px ${FONTS.body}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('✕   Close', w / 2, h / 2 + 2);
}, { ppm: 500 });
closeBtn.visible = false;
room.add(closeBtn);
makeHit(closeBtn, { onSelect: () => actions.back(), onHover: (on) => { closeHover = on; closeBtn.userData.redraw(); } });

/* open in space: point at the floor → an orange Figma selection square shows
   where you'll stand; trigger / click → a blink and you're there */
const marker = new THREE.Group();
{
  const s = 0.5;
  const pts = [[-s / 2, -s / 2], [s / 2, -s / 2], [s / 2, s / 2], [-s / 2, s / 2]].map(([x, y]) => new THREE.Vector3(x, y, 0));
  const sq = new THREE.Group();
  sq.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: C.pink })));
  const hc = document.createElement('canvas');
  hc.width = hc.height = 32;
  const hg = hc.getContext('2d');
  hg.fillStyle = '#fff';
  hg.fillRect(0, 0, 32, 32);
  hg.strokeStyle = C.pink;
  hg.lineWidth = 8;
  hg.strokeRect(0, 0, 32, 32);
  const hm = new THREE.MeshBasicMaterial({ map: textureFrom(hc) });
  for (const p of pts) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.05, 0.05), hm); m.position.copy(p); sq.add(m); }
  const fill = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ color: C.pink, transparent: true, opacity: 0.15, depthWrite: false }));
  sq.add(fill);
  sq.rotation.x = -Math.PI / 2;
  marker.add(sq);
  marker.visible = false;
  scene.add(marker);
}
const FLOOR_R = 5; /* how far from where you opened it you can go */
const onFloor = (p) => { const l = room.worldToLocal(p.clone()); return Math.hypot(l.x, l.z) < FLOOR_R; };
makeHit(floor, {
  test: (i) => app.mode === 'space' && onFloor(i.point),
  onPoint: (i) => { marker.position.set(i.point.x, 0.012, i.point.z); marker.visible = true; },
  onHover: (on) => { if (!on) marker.visible = false; },
  onSelect: async (i) => {
    if (app.mode !== 'space') return;
    marker.visible = false;
    await fade(1, 0.1);
    headYaw();
    rig.position.x += i.point.x - head.x;
    rig.position.z += i.point.z - head.z;
    await fade(0, 0.16);
  },
});

const helpText = helpEl.querySelector('span');
let helpTimer = 0;
function hideHelp() { clearTimeout(helpTimer); helpEl.classList.add('is-gone'); }
helpEl.querySelector('button').addEventListener('click', hideHelp);
function refreshHelp() {
  backBtn.hidden = app.mode !== 'space';
  let text = {
    intro: 'Click ENTER THE CANVAS, or press Enter',
    ws: 'Click a frame to preview it · Drag the canvas to move around · Scroll over it to zoom · Hold it · ⤢ Open in space · M for the menu',
    space: 'Scroll to read · ← → next page · Click the floor to go closer · Esc to go back',
  }[app.mode] || '';
  if (REDUCED && text) text += ' · Reduced motion on';
  if (text === helpText.textContent) return; /* same tip: leave it as it is */
  helpText.textContent = text;
  clearTimeout(helpTimer);
  helpEl.classList.toggle('is-gone', !text);
  if (text) helpTimer = setTimeout(hideHelp, 8000); /* it goes away by itself */
}
backBtn.addEventListener('click', () => actions.back());

/* ---------- safety note before entering VR ---------- */
{
  const dlg = document.getElementById('safety');
  let ok = false;
  let pending = vrButton;
  /* catch the Enter VR click first, show the note, then enter for real */
  document.addEventListener('click', (e) => {
    const btn = e.target === vrButton || e.target === mrButton ? e.target : null;
    if (ok || !btn || isXR() || !/enter|mixed/i.test(btn.textContent)) return;
    pending = btn;
    e.preventDefault();
    e.stopImmediatePropagation();
    dlg.hidden = false;
    dlg.querySelector('[data-go]').focus();
  }, true);
  dlg.querySelector('[data-go]').addEventListener('click', () => {
    dlg.hidden = true;
    ok = true;
    pending.click();
    ok = false;
  });
  dlg.querySelector('[data-cancel]').addEventListener('click', () => { dlg.hidden = true; });
}

/* ---------- pointing ---------- */
const raycaster = new THREE.Raycaster();
const shown = (o) => { for (let n = o; n; n = n.parent) if (!n.visible) return false; return true; };
function pick(ray) {
  raycaster.ray.copy(ray);
  raycaster.far = 60;
  const list = raycaster.intersectObjects(hits.filter(shown), false);
  return list.find((i) => !i.object.userData.hit.test || i.object.userData.hit.test(i)) || null;
}
const hitOf = (i) => i?.object.userData.hit;

/* one pointer = mouse or a controller: hover, click, drag, scroll.
   onDragStart may return false = "no drag here", so the press still clicks. */
function makePointer(source) { return { ray: new THREE.Ray(), hit: null, press: null, source }; }
function pointerDown(ptr) {
  ptr.hit = pick(ptr.ray);
  ptr.press = { hit: ptr.hit, dir: ptr.ray.direction.clone(), started: false, declined: false };
}
function pointerMove(ptr) {
  const pr = ptr.press;
  if (!pr || pr.declined) return;
  const h = hitOf(pr.hit);
  if (!h?.onDrag) return;
  if (!pr.started && pr.dir.angleTo(ptr.ray.direction) > 0.012) {
    pr.started = true;
    if (h.onDragStart?.(pr.hit) === false) { pr.declined = true; return; }
  }
  if (pr.started) h.onDrag(ptr.ray);
}
function pointerUp(ptr) {
  const pr = ptr.press;
  ptr.press = null;
  if (!pr) return;
  const h = hitOf(pr.hit);
  if (pr.started && !pr.declined) h?.onDragEnd?.();
  else if (h?.onSelect && app.mode !== 'busy') {
    click('select');
    buzz(ptr.source?.(), 0.3, 25);
    pressPop(pr.hit.object);
    h.onSelect(pr.hit);
  }
}

/* a button you press dips in and springs back (big panels barely move) */
function pressPop(o) {
  if (!o || o.userData.popping) return;
  const w = (o.geometry?.parameters?.width || 1) * o.scale.x;
  if (w > 0.9) return;
  const s0 = o.scale.clone();
  const k = w > 0.5 ? 0.98 : 0.92;
  o.userData.popping = true;
  tween(0.22, (_, t) => {
    const f = 1 - (1 - k) * Math.sin(Math.PI * t);
    o.scale.set(s0.x * f, s0.y * f, s0.z);
  }, (x) => x).then(() => { o.scale.copy(s0); o.userData.popping = false; });
}

/* ---------- VR controllers ---------- */
const controllers = [];
const modelFactory = new XRControllerModelFactory();
const handFactory = new XRHandModelFactory();
const cursorTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  g.strokeStyle = 'rgba(242, 234, 220, 0.95)';
  g.lineWidth = 5;
  g.beginPath(); g.arc(32, 32, 24, 0, Math.PI * 2); g.stroke();
  g.fillStyle = C.pink;
  g.beginPath(); g.arc(32, 32, 11, 0, Math.PI * 2); g.fill();
  return textureFrom(c);
})();
for (let i = 0; i < 2; i += 1) {
  const ctrl = renderer.xr.getController(i);
  /* laser: strong at the hand, fading towards what you point at */
  const lg = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]);
  const pc = new THREE.Color(C.pink);
  lg.setAttribute('color', new THREE.Float32BufferAttribute([pc.r, pc.g, pc.b, 0.95, pc.r, pc.g, pc.b, 0.12], 4));
  const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
  line.scale.z = 3;
  ctrl.add(line);
  /* cursor: a light ring with an orange centre, the same size whatever the distance */
  const dot = new THREE.Mesh(new THREE.PlaneGeometry(0.03, 0.03), new THREE.MeshBasicMaterial({ map: cursorTex, transparent: true, depthTest: false, depthWrite: false }));
  dot.renderOrder = 998;
  dot.visible = false;
  scene.add(dot);
  const grip = renderer.xr.getControllerGrip(i);
  const ctrlModel = modelFactory.createControllerModel(grip);
  grip.add(ctrlModel);
  /* hand tracking (Quest): your real hands; pinch = select */
  const hand = renderer.xr.getHand(i);
  hand.add(handFactory.createHandModel(hand, 'mesh'));
  rig.add(ctrl, grip, hand);
  const st = { ctrl, grip, line, dot, source: null, axesReady: true, buttons: [], lastHit: null };
  st.ptr = makePointer(() => st.source);
  ctrl.addEventListener('connected', (e) => {
    st.source = e.data;
    line.visible = e.data.targetRayMode !== 'gaze';
    ctrlModel.visible = !e.data.hand; /* hands show the hand model instead */
  });
  ctrl.addEventListener('disconnected', () => {
    st.source = null;
    st.ptr.press = null;
    dot.visible = false;
    if (app.holder?.grip === grip) app.holder.release();
  });
  ctrl.addEventListener('selectstart', () => { updateRay(st); pointerDown(st.ptr); });
  ctrl.addEventListener('selectend', () => { updateRay(st); pointerUp(st.ptr); });
  /* grip: on the Preview screen = hold the device in this hand; elsewhere = recenter */
  ctrl.addEventListener('squeezestart', () => {
    updateRay(st);
    const h = hitOf(pick(st.ptr.ray));
    if (h?.grabbable && app.mode === 'ws' && !app.holder.held && app.holder.pickUp(grip)) {
      click('grab');
      buzz(st.source, 0.6, 50);
    } else if (!app.holder.held) recenter();
  });
  ctrl.addEventListener('squeezeend', () => {
    if (app.holder?.grip === grip) { app.holder.release(); buzz(st.source, 0.25, 20); }
  });
  controllers.push(st);
}
const tmpM = new THREE.Matrix4();
function updateRay(st) {
  st.ctrl.updateMatrixWorld(true);
  tmpM.identity().extractRotation(st.ctrl.matrixWorld);
  st.ptr.ray.origin.setFromMatrixPosition(st.ctrl.matrixWorld);
  st.ptr.ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
}

renderer.xr.addEventListener('sessionstart', () => {
  /* mixed reality: your room instead of the dark background */
  const mr = renderer.xr.getSession()?.environmentBlendMode && renderer.xr.getSession().environmentBlendMode !== 'opaque';
  scene.background = mr ? null : new THREE.Color(C.bg);
  scene.fog = mr ? null : new THREE.Fog(C.bg, 9, 40);
  floor.visible = !mr;
  app.gallery.setHidden(mr); /* mixed reality: your room instead of the dome */
  actions.applyDistance();
  rig.position.set(0, 0, 0);
  rig.rotation.set(0, 0, 0);
  app.menu?.close();
  app.holder?.release();
  setTimeout(applySeated, 350); /* wait for the first head pose (also recenters) */
});
renderer.xr.addEventListener('sessionend', () => {
  scene.background = new THREE.Color(C.bg);
  scene.fog = new THREE.Fog(C.bg, 9, 40);
  floor.visible = true;
  app.gallery?.setHidden(false);
  app.ws?.setDistance(1);
  rig.position.set(0, 0, 0);
  rig.rotation.set(0, 0, 0);
  app.seatLift = 0;
  app.menu?.close();
  app.holder?.release();
  recenter();
  applyDeskCamera();
});

/* ---------- laptop input ---------- */
const canvasEl = renderer.domElement;
const mouse = makePointer();
const ndc = new THREE.Vector2();
let mouseIn = false;
let lookDrag = null;
const setMouseRay = (e) => {
  ndc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  mouse.ray.copy(raycaster.ray);
};
canvasEl.addEventListener('pointerdown', (e) => {
  if (isXR()) return;
  canvasEl.setPointerCapture(e.pointerId);
  setMouseRay(e);
  pointerDown(mouse);
  /* nothing draggable under the mouse → drag looks around */
  if (!hitOf(mouse.press.hit)?.onDrag) lookDrag = { x: e.clientX, y: e.clientY };
});
canvasEl.addEventListener('pointermove', (e) => {
  mouseIn = true;
  setMouseRay(e);
  if (lookDrag) {
    look.yaw += (e.clientX - lookDrag.x) * 0.003; /* all the way round: the gallery is behind you */
    look.pitch = THREE.MathUtils.clamp(look.pitch + (e.clientY - lookDrag.y) * 0.003, -0.8, 0.8);
    lookDrag.x = e.clientX;
    lookDrag.y = e.clientY;
    applyDeskCamera();
  } else pointerMove(mouse);
});
canvasEl.addEventListener('pointerup', (e) => {
  setMouseRay(e);
  if (lookDrag) {
    const moved = mouse.press && mouse.press.dir.angleTo(mouse.ray.direction) > 0.01;
    lookDrag = null;
    if (moved) { mouse.press = null; return; }
  }
  pointerUp(mouse);
});
canvasEl.addEventListener('pointerleave', () => { mouseIn = false; });
canvasEl.addEventListener('wheel', (e) => {
  e.preventDefault();
  if (isXR()) return;
  const notches = (e.deltaY || e.deltaX) / 100;
  if (app.mode === 'space') { app.stage.scroll(notches * 0.35); return; }
  const h = hitOf(mouse.hit);
  if (h?.onScroll) h.onScroll(notches, mouse.hit);
}, { passive: false });

window.addEventListener('keydown', (e) => {
  const k = e.key;
  if (k === 'Escape' && !helpEl.classList.contains('is-gone')) { hideHelp(); if (app.mode === 'ws' && !app.menu?.open && !app.tour?.active) return; }
  if (!document.getElementById('safety').hidden) { if (k === 'Escape') document.getElementById('safety').hidden = true; return; }
  if (app.mode === 'intro') { if (k === 'Enter' || k === ' ') { e.preventDefault(); actions.enter(); } return; }
  if (k === 'm' || k === 'M') { toggleMenu(); return; }
  if (k === 'Escape' && app.menu?.open) { app.menu.close(); return; }
  if (k === 'Escape' && app.tour?.active) { app.tour.stop(); return; }
  if (app.mode === 'space') {
    if (k === 'Escape' || k === 'Backspace') actions.back();
    else if (k === 'ArrowDown' || k === 'PageDown' || k === ' ') { e.preventDefault(); app.stage.scroll(k === 'ArrowDown' ? 0.6 : 1.6); }
    else if (k === 'ArrowUp' || k === 'PageUp') app.stage.scroll(k === 'ArrowUp' ? -0.6 : -1.6);
    else if (k === 'ArrowRight') app.stage.step(1);
    else if (k === 'ArrowLeft') app.stage.step(-1);
    return;
  }
  if (app.mode !== 'ws') return;
  if (k === 'Escape' && app.holder.held) app.holder.release();
  else if (k === 'ArrowRight') actions.project(1);
  else if (k === 'ArrowLeft') actions.project(-1);
  else if (k === 'ArrowDown') actions.step(1);
  else if (k === 'ArrowUp') actions.step(-1);
  else if (k === 'f' || k === 'F') actions.fit();
  else if (k === 'h' || k === 'H') actions.hold();
  else if (k === 'Enter') actions.openInSpace();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

/* ---------- every frame ---------- */
let hovered = new Set();
const clock = new THREE.Clock();
const quat = new THREE.Quaternion();
function tick() {
  const raw = clock.getDelta();
  const dt = Math.min(raw, 0.1);
  stepTweens(Math.min(raw, 0.5)); /* animations follow real time even on a slow frame */
  app.ws?.update(dt);
  app.stage?.update(dt);
  app.holder?.update(dt);
  app.gallery?.update(dt);
  music.update(dt);
  const now = new Set();

  if (isXR()) {
    for (const s of controllers) {
      if (!s.source) { s.dot.visible = false; continue; }
      updateRay(s);
      pointerMove(s.ptr);
      const hit = s.ptr.press?.started && !s.ptr.press.declined ? s.ptr.press.hit : pick(s.ptr.ray);
      s.ptr.hit = hit;
      s.line.scale.z = hit ? hit.distance : 3;
      s.dot.visible = !!hit && s.line.visible;
      /* a tiny tick in the hand when the laser lands on something you can press */
      const hh = hitOf(hit);
      if (hh !== s.lastHit) { if (hh?.onSelect && !s.ptr.press) buzz(s.source, 0.08, 8); s.lastHit = hh; }
      if (hit) {
        s.dot.position.copy(hit.point);
        s.dot.quaternion.copy(hit.object.getWorldQuaternion(quat));
        s.dot.translateZ(0.004);
        s.dot.scale.setScalar(THREE.MathUtils.clamp(hit.distance, 0.4, 4));
        const h = hitOf(hit);
        now.add(h);
        h.onPoint?.(hit);
      }
      const gp = s.source.gamepad;
      if (!gp) continue;
      const ax = gp.axes[2] ?? 0;
      const ay = gp.axes[3] ?? 0;
      const holding = app.holder.grip === s.grip;
      /* up/down: scroll or zoom whatever you point at (or the open project) */
      if (Math.abs(ay) > 0.18 && !holding) {
        const amount = ay * dt * 5;
        if (app.mode === 'space') app.stage.scroll(amount * 0.45);
        else if (hitOf(hit)?.onScroll) hitOf(hit).onScroll(amount, hit);
      }
      /* left/right flick: next screen (in space, or on the device you hold), otherwise turn */
      if (Math.abs(ax) < 0.3) s.axesReady = true;
      else if (s.axesReady && Math.abs(ax) > 0.75) {
        s.axesReady = false;
        if (app.mode === 'space') app.stage.step(ax > 0 ? 1 : -1);
        else if (holding) { actions.step(ax > 0 ? 1 : -1); buzz(s.source, 0.2, 15); }
        else {
          camera.getWorldPosition(tmpV);
          const pivot = tmpV.clone();
          const d = -Math.sign(ax) * THREE.MathUtils.degToRad(settings.turn);
          rig.position.sub(pivot).applyAxisAngle(Y, d).add(pivot);
          rig.rotation.y += d;
        }
      }
      /* B / Y: back from an open project, otherwise the menu */
      gp.buttons.forEach((b, i) => {
        const was = s.buttons[i];
        s.buttons[i] = b.pressed;
        if (b.pressed && !was && i === 5) { if (app.mode === 'space') actions.back(); else toggleMenu(); }
      });
    }
  } else if (mouseIn) {
    mouse.hit = mouse.press?.started && !mouse.press.declined ? mouse.press.hit : pick(mouse.ray);
    if (mouse.hit) { const h = hitOf(mouse.hit); now.add(h); h.onPoint?.(mouse.hit); }
    canvasEl.style.cursor = mouse.press?.started ? 'grabbing' : mouse.hit ? (hitOf(mouse.hit).onSelect ? 'pointer' : 'grab') : '';
  }
  for (const h of hovered) if (!now.has(h)) h.onHover?.(false);
  for (const h of now) if (!hovered.has(h)) h.onHover?.(true);
  hovered = now;
  if (fader.visible) { rig.updateMatrixWorld(true); camera.getWorldPosition(fader.position); }
  renderer.render(scene, camera);
}

/* ---------- start ---------- */
(async () => {
  const loading = document.getElementById('loading');
  const status = loading.querySelector('.loading__text');
  await fontsReady();
  let projects;
  try {
    projects = await loadProjects();
  } catch (err) {
    console.error(err);
    status.textContent = 'Could not load the projects. Check the internet connection and reload.';
    return;
  }
  /* covers first: every frame takes its real proportions from its cover */
  let done = 0;
  const covers = new Map();
  await Promise.all(projects.map((p) => loadImage(p.cover)
    .then((img) => covers.set(p.slug, img))
    .catch(() => {})
    .finally(() => { done += 1; status.textContent = `Placing frames… ${done} / ${projects.length}`; })));

  backPad.userData.redraw(); /* drawn again now the fonts are in */
  app.ws = createWorkspace({ projects, coverOf: (slug) => covers.get(slug), actions });
  app.frames = app.ws.canvas.frames;
  scene.add(app.ws.root);
  app.menu = createMenu({ settings, actions, isXR });
  scene.add(app.menu.group);
  app.tour = createTour({ parent: app.ws.ws, isXR, onClose: () => { try { localStorage.setItem('vr-tour-done', '1'); } catch { /* ok */ } } });
  app.holder = createHolder({ scene, camera, preview: app.ws.preview, isXR });
  app.gallery = createGallery({ frames: app.frames, settings, onPick: (p, tile) => actions.pickFromGallery(p, tile) });
  app.ws.root.add(app.gallery.group);
  recenter();
  applyDeskCamera();
  app.mode = 'intro';
  refreshHelp();
  if (import.meta.env.DEV) window.__vr = { app, actions, scene, camera, rig, settings, toggleMenu };
  renderer.setAnimationLoop(tick);
  loading.classList.add('is-done');
})();
