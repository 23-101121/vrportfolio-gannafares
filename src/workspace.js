/* ==========================================================================
   workspace.js — the floating workspace around you (origin = your eyes,
   looking towards -Z):

                [ GANNA Fares · breadcrumb · THE INFINITE CANVAS ]
     [Layers]   [            canvas window            ]   [Preview]
                [ Zoom to fit · ‹ Prev · Next › · Contact · Menu ]

   Before that, the intro: real covers drift in from deep space and settle
   around your name, with ENTER THE CANVAS.
   ========================================================================== */
import * as THREE from 'three';
import { PERSON } from './data.js';
import { makeHit } from './hits.js';
import { createCanvasWindow } from './canvasWindow.js';
import { createLayersPanel } from './layersPanel.js';
import { createPreview, W as PREVIEW_W } from './preview.js';
import { C, FONTS, REDUCED, canvasPanel, ease, fitText, roundRect, textureFrom, tween } from './ui.js';


function pillButton(label, w, h, onSelect, { accent = false } = {}) {
  let hover = false;
  const m = canvasPanel(w, h, (ctx, cw, ch) => {
    ctx.fillStyle = hover ? (accent ? C.text : C.pink) : accent ? C.pink : 'rgba(242, 234, 220, 0.06)';
    roundRect(ctx, 2, 2, cw - 4, ch - 4, (ch - 4) / 2);
    ctx.fill();
    ctx.fillStyle = hover || accent ? C.bg : C.text;
    ctx.font = `600 ${Math.round(ch * 0.36)}px ${FONTS.body}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cw / 2, ch / 2 + 2);
  }, { ppm: 800 });
  makeHit(m, { onSelect, onHover: (on) => { hover = on; m.userData.redraw(); m.scale.setScalar(on ? 1.05 : 1); } });
  return m;
}

export function createWorkspace({ projects, coverOf, actions }) {
  const root = new THREE.Group(); /* follows your head position on "Recenter" */
  const ws = new THREE.Group(); /* the panels */
  ws.visible = false;
  root.add(ws);

  /* ---------- panels ---------- */
  /* the main windows are drawn 20% bigger than their design size (easier to see in a headset) */
  const SIZE = 1.38;
  const canvas = createCanvasWindow({ projects, coverOf, width: 2.3, height: 1.48, onSelect: (p) => actions.select(p) });
  canvas.group.scale.setScalar(SIZE);
  canvas.group.position.set(0, 0.05, -2.05);
  ws.add(canvas.group);

  const layers = createLayersPanel({
    sections: canvas.sections,
    onPick: (p) => actions.select(p),
    onSection: (id) => canvas.focusSection(id),
    onContact: () => actions.contact(),
  });
  const SIDE = 1.65; /* Layers + Preview are further to the side, so a bit bigger */
  layers.mesh.scale.setScalar(SIDE);
  /* flat beside the canvas, facing you straight (no angle) */
  layers.mesh.position.set(-(2.3 * SIZE) / 2 - 0.12 - (0.56 * SIDE) / 2, 0.05, -2.05);
  ws.add(layers.mesh);

  const preview = createPreview({
    onOpenInSpace: () => actions.openInSpace(),
    onStep: (d) => actions.step(d),
    onHold: () => actions.hold(),
    onScreen: () => actions.screenChanged(),
    onVideo: (url) => actions.openLink(url),
  });
  preview.group.scale.setScalar(SIDE);
  preview.group.position.set((2.3 * SIZE) / 2 + 0.12 + (PREVIEW_W * SIDE) / 2, 0.05, -2.05);
  ws.add(preview.group);

  /* title bar */
  let crumb = '';
  const title = canvasPanel(2.3, 0.16, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(30, 26, 22, 0.94)';
    roundRect(ctx, 0, 0, w, h, h / 2);
    ctx.fill();
    ctx.textBaseline = 'middle';
    const y = h / 2 + 3;
    ctx.fillStyle = C.text;
    ctx.font = `${Math.round(h * 0.5)}px ${FONTS.display}`;
    ctx.fillText('GANNA', 40, y);
    const gw = ctx.measureText('GANNA ').width;
    ctx.fillStyle = C.pink;
    ctx.font = `italic ${Math.round(h * 0.5)}px ${FONTS.serif}`;
    ctx.fillText('Fares', 40 + gw, y);
    ctx.fillStyle = C.soft;
    ctx.font = `400 ${Math.round(h * 0.3)}px ${FONTS.body}`;
    ctx.textAlign = 'center';
    ctx.fillText(fitText(ctx, crumb, w * 0.5), w / 2, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = C.muted;
    ctx.font = `600 ${Math.round(h * 0.22)}px ${FONTS.body}`;
    ctx.letterSpacing = '4px';
    ctx.fillText('THE INFINITE CANVAS', w - 40, y);
    ctx.letterSpacing = '0px';
  }, { ppm: 900 });
  title.scale.setScalar(SIZE);
  title.position.set(0, 1.25, -2.05);
  ws.add(title);

  /* toolbar, tilted up towards you like a desk */
  const toolbar = new THREE.Group();
  toolbar.scale.setScalar(1.15);
  /* further away and flatter than before (it felt too close to your face) */
  toolbar.position.set(0, -1.24, -1.98);
  toolbar.rotation.x = -0.22;
  const barBg = canvasPanel(2.12, 0.17, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(30, 26, 22, 0.96)';
    roundRect(ctx, 0, 0, w, h, h / 2);
    ctx.fill();
    ctx.strokeStyle = C.lineStrong;
    ctx.lineWidth = 3;
    ctx.stroke();
  }, { ppm: 400 });
  barBg.position.z = -0.003;
  toolbar.add(barBg);
  const tools = [
    ['Zoom to fit', 0.27, () => actions.fit()],
    ['‹  Prev', 0.2, () => actions.project(-1)],
    ['Next  ›', 0.2, () => actions.project(1)],
    ['Contact', 0.22, () => actions.contact()],
    ['gannafares.com  ↗', 0.5, () => actions.openLink('https://gannafares.com')],
    ['☰  Menu', 0.24, () => actions.menu()],
  ];
  const totalW = tools.reduce((a, t) => a + t[1], 0) + 0.04 * (tools.length - 1);
  let tx = -totalW / 2;
  for (const [label, w, fn] of tools) {
    const b = pillButton(label, w, 0.11, fn);
    b.position.set(tx + w / 2, 0, 0.002);
    toolbar.add(b);
    tx += w + 0.04;
  }
  ws.add(toolbar);

  /* ---------- layout: distance + window bars ----------
     In a headset the panels sit a little closer (bigger, easier to read).
     Layers and Preview have a bar under them, like visionOS windows: point at
     it, hold the trigger and move to put the panel where you like it.
     The canvas has one too: it moves up / down (with its title + toolbar). */
  const panels = [canvas.group, title, layers.mesh, preview.group, toolbar];
  const base = panels.map((o) => ({ o, p: o.position.clone(), r: o.rotation.clone() }));
  let dist = 1;
  const bob = new Map(); /* gentle float, a few millimetres */
  let floatT = 0;
  function applyLayout() {
    bob.clear();
    for (const b of base) {
      b.o.position.copy(b.p).multiplyScalar(dist);
      b.o.rotation.copy(b.r);
    }
  }
  function windowBar(panel, panelH, { yOnly = false, followers = [] } = {}) {
    let hover = false;
    let drag = null;
    const bar = canvasPanel(0.2, 0.03, (ctx, w, h) => {
      ctx.fillStyle = hover || drag ? C.text : 'rgba(242, 234, 220, 0.35)';
      roundRect(ctx, 4, 4, w - 8, h - 8, (h - 8) / 2);
      ctx.fill();
    }, { ppm: 1000 });
    bar.position.set(0, -panelH / 2 - 0.045, 0.002);
    panel.add(bar);
    makeHit(bar, {
      onHover: (on) => { hover = on; bar.userData.redraw(); },
      onDragStart: (i) => {
        /* the panel slides on its flat wall, still facing you straight */
        const local = ws.worldToLocal(panel.getWorldPosition(new THREE.Vector3()));
        const hit = ws.worldToLocal(i.point.clone());
        drag = { t: i.distance, dx: local.x - hit.x, dy: local.y - hit.y, y: panel.position.y };
        bar.userData.redraw();
      },
      onDrag: (ray) => {
        if (!drag) return;
        const p = ws.worldToLocal(ray.at(drag.t, new THREE.Vector3()));
        if (!yOnly) panel.position.x = THREE.MathUtils.clamp(p.x + drag.dx, -3, 3);
        panel.position.y = THREE.MathUtils.clamp(p.y + drag.dy, -0.9, 0.9);
        const move = panel.position.y - drag.y;
        drag.y = panel.position.y;
        followers.forEach((f) => { f.position.y += move; });
      },
      onDragEnd: () => { drag = null; bar.userData.redraw(); },
    });
  }
  windowBar(layers.mesh, 1.24);
  windowBar(preview.group, 1.3);
  windowBar(canvas.group, 1.48, { yOnly: true, followers: [title, toolbar] });

  /* ---------- intro: "Different screens. One designer." ----------
     The same moment as the website's intro (4 WIDE), at room size: your
     screens fly in from deep space and land on one big wall that starts
     tilted and flattens until it faces you straight; the rows keep drifting slowly. Over
     it, in a dark pool so it reads: DIFFERENT SCREENS. / ONE designer.
     Then ENTER THE CANVAS: the wall folds down into the canvas window. */
  const intro = new THREE.Group();
  /* a step further away than the panels (it felt too close in the headset),
     a little bigger so it still reads */
  intro.position.z = -1.0;
  intro.scale.setScalar(1.15);
  root.add(intro);

  /* rounded card with a thin light edge and a soft shadow, like .ir__card */
  const roundTex = (w, h, r, fill, blur = 0) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    if (blur) g.filter = `blur(${blur}px)`;
    g.fillStyle = fill;
    const p = blur * 2;
    roundRect(g, p, p, w - p * 2, h - p * 2, r);
    g.fill();
    return textureFrom(c);
  };
  const CARD_W = 1.2;
  const CARD_H = CARD_W / 1.6; /* 16:10 like the website cards */
  const cardAlpha = roundTex(320, 200, 16, '#ffffff');
  const edgeTex = roundTex(328, 208, 19, 'rgba(255, 255, 255, 0.16)');
  const shadowTex = roundTex(400, 280, 30, 'rgba(0, 0, 0, 0.85)', 18);
  const cardGeo = new THREE.PlaneGeometry(CARD_W, CARD_H);
  const edgeGeo = new THREE.PlaneGeometry(CARD_W * 1.025, CARD_H * 1.04);
  const shadowGeo = new THREE.PlaneGeometry(CARD_W * 1.25, CARD_H * 1.4);

  const COLS = 7;
  const ROWS = 4;
  const GAP_X = CARD_W * 1.1;
  const GAP_Y = CARD_W * 0.72;
  const SPAN = COLS * GAP_X; /* a row wraps around after this */
  const wall = new THREE.Group();
  intro.add(wall);
  const frameTex = projects.map((p) => canvas.frameOf(p)?.cover.material.map).filter(Boolean);
  const cards = [];
  for (let i = 0; i < COLS * ROWS && frameTex.length; i += 1) {
    const src = frameTex[(i * 7) % frameTex.length];
    /* cover-fit, top centre (object-fit: cover; object-position: top) — shares the canvas image */
    const t = src.clone();
    t.needsUpdate = true;
    const ar = (src.image.naturalWidth || src.image.width) / (src.image.naturalHeight || src.image.height);
    if (ar < 1.6) { const r = ar / 1.6; t.repeat.set(1, r); t.offset.set(0, 1 - r); } else { const r = 1.6 / ar; t.repeat.set(r, 1); t.offset.set((1 - r) / 2, 0); }
    const g = new THREE.Group();
    const shadow = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0 }));
    shadow.position.set(0, -0.08, -0.03);
    const edge = new THREE.Mesh(edgeGeo, new THREE.MeshBasicMaterial({ map: edgeTex, transparent: true, depthWrite: false, opacity: 0 }));
    edge.position.z = -0.002;
    const pic = new THREE.Mesh(cardGeo, new THREE.MeshBasicMaterial({ map: t, alphaMap: cardAlpha, transparent: true, toneMapped: false, opacity: 0 }));
    g.add(shadow, edge, pic);
    const col = i % COLS;
    const row = Math.floor(i / COLS);
    const slot = new THREE.Vector3((col - (COLS - 1) / 2) * GAP_X, (row - (ROWS - 1) / 2) * GAP_Y, 0);
    /* start: scattered deep in space, turned */
    const from = new THREE.Vector3((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 8, -14 - Math.random() * 10);
    g.position.copy(from);
    wall.add(g);
    cards.push({ g, mats: [pic.material, edge.material, shadow.material], slot, from, x: slot.x, dir: row % 2 ? 1 : -1, delay: 0.15 + (i % 5) * 0.06 + row * 0.08, spin: (Math.random() - 0.5) * 1.6, k: 0 });
  }
  /* the wall: below and ahead of you, tilted back and turned, like the site */
  wall.position.set(0, 0.3, -4.3);
  const TILT = { x: 0, z: 0, s: 1 }; /* ends flat, facing you straight */
  const START = { x: -1.0, z: 0.38, s: 1.3 }; /* starts tilted, like the site */
  wall.rotation.set(START.x, 0, START.z);
  wall.scale.setScalar(START.s);

  /* the words, in front of the wall with a dark pool behind them */
  const pool = (() => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(256, 128, 0, 256, 128, 256);
    grad.addColorStop(0, 'rgba(19, 17, 15, 0.92)');
    grad.addColorStop(0.6, 'rgba(19, 17, 15, 0.6)');
    grad.addColorStop(1, 'rgba(19, 17, 15, 0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 256);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.6), new THREE.MeshBasicMaterial({ map: textureFrom(c), transparent: true, depthWrite: false, opacity: 0 }));
    m.scale.y = 0.75;
    return m;
  })();
  pool.position.set(0, -0.48, -2.75);
  const line1 = canvasPanel(2.6, 0.36, (ctx, w, h) => {
    ctx.fillStyle = C.text;
    let size = Math.round(h * 0.95);
    ctx.font = `${size}px ${FONTS.display}`;
    while (ctx.measureText('DIFFERENT SCREENS.').width > w * 0.98) { size -= 4; ctx.font = `${size}px ${FONTS.display}`; }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('DIFFERENT SCREENS.', w / 2, h * 0.92);
  }, { ppm: 500 });
  line1.position.set(0, -0.16, -2.6);
  const line2 = canvasPanel(2.6, 0.46, (ctx, w, h) => {
    ctx.textBaseline = 'alphabetic';
    const a = 'ONE ';
    const b = 'designer.';
    ctx.font = `${Math.round(h * 0.74)}px ${FONTS.display}`;
    const aw = ctx.measureText(a).width;
    ctx.font = `italic ${Math.round(h * 0.86)}px ${FONTS.serif}`;
    const bw = ctx.measureText(b).width;
    const x = (w - aw - bw) / 2;
    ctx.fillStyle = C.text;
    ctx.font = `${Math.round(h * 0.74)}px ${FONTS.display}`;
    ctx.fillText(a, x, h * 0.78);
    ctx.fillStyle = C.pink;
    ctx.font = `italic ${Math.round(h * 0.86)}px ${FONTS.serif}`;
    ctx.fillText(b, x + aw, h * 0.78);
  }, { ppm: 500 });
  line2.position.set(0, -0.54, -2.58);
  /* name · roles on a dark pill so they read over the wall behind */
  const roles = canvasPanel(3.2, 0.18, (ctx, w, h) => {
    const name = PERSON.name.toUpperCase();
    const rest = `   ·   ${PERSON.roles.join('   ·   ').toUpperCase()}`;
    ctx.font = `700 ${Math.round(h * 0.34)}px ${FONTS.body}`;
    ctx.letterSpacing = '5px';
    const nw = ctx.measureText(name).width;
    ctx.font = `600 ${Math.round(h * 0.34)}px ${FONTS.body}`;
    const rw = ctx.measureText(rest).width;
    const pw = Math.min(w - 8, nw + rw + h * 0.9);
    ctx.fillStyle = 'rgba(19, 17, 15, 0.82)';
    roundRect(ctx, (w - pw) / 2, 4, pw, h - 8, (h - 8) / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(242, 234, 220, 0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.textBaseline = 'middle';
    let x = (w - nw - rw) / 2;
    ctx.fillStyle = C.pink;
    ctx.font = `700 ${Math.round(h * 0.34)}px ${FONTS.body}`;
    ctx.fillText(name, x, h / 2 + 2);
    x += nw;
    ctx.fillStyle = C.text;
    ctx.font = `600 ${Math.round(h * 0.34)}px ${FONTS.body}`;
    ctx.fillText(rest, x, h / 2 + 2);
  }, { ppm: 900 });
  roles.position.set(0, -0.9, -2.5);
  const enter = pillButton('ENTER THE CANVAS  →', 0.98, 0.17, () => actions.enter(), { accent: true });
  enter.position.set(0, -1.2, -2.3);
  const words = [[pool, 0.9], [line1, 1.25], [line2, 1.75], [roles, 2.15], [enter, 2.35]];
  words.forEach(([m]) => { m.material.opacity = 0; intro.add(m); });
  const wordY = words.map(([m]) => m.position.y);

  /* play: cards land (0 → ~2 s), the wall eases into its tilt, the words rise in */
  let introT = 0;
  let introDone = REDUCED;
  const LAND = 1.1;
  function placeIntro(time) {
    for (const c of cards) {
      c.k = ease.out(THREE.MathUtils.clamp((time - c.delay) / LAND, 0, 1));
      c.g.position.lerpVectors(c.from, tmpSlot.set(c.x, c.slot.y, 0), c.k);
      c.g.rotation.set(0, 0, c.spin * (1 - c.k));
      const fadeEdge = 1 - THREE.MathUtils.smoothstep(Math.abs(c.x), SPAN / 2 - 0.55, SPAN / 2);
      const o = c.k * fadeEdge;
      c.mats[0].opacity = o;
      c.mats[1].opacity = o;
      c.mats[2].opacity = o * 0.7;
    }
    const w = ease.inOut(THREE.MathUtils.clamp((time - 0.3) / 2.2, 0, 1));
    wall.rotation.set(START.x + (TILT.x - START.x) * w, 0, START.z + (TILT.z - START.z) * w);
    wall.scale.setScalar(START.s + (TILT.s - START.s) * w);
    words.forEach(([m, at], i) => {
      const k = ease.out(THREE.MathUtils.clamp((time - at) / 0.5, 0, 1));
      m.material.opacity = k;
      m.position.y = wordY[i] - (1 - k) * 0.08;
    });
  }
  const tmpSlot = new THREE.Vector3();
  placeIntro(REDUCED ? 99 : 0);
  /* rows drift slowly in turns, wrapping round — the wall never stands still */
  function updateIntro(dt) {
    if (!intro.visible || unfolding) return;
    introT += dt;
    if (!REDUCED) for (const c of cards) { c.x += c.dir * dt * 0.07; if (c.x > SPAN / 2) c.x -= SPAN; if (c.x < -SPAN / 2) c.x += SPAN; }
    placeIntro(introDone ? 99 : introT);
    if (introT > 4) introDone = true;
  }

  /* intro → workspace: the wall folds down into the canvas window, the panels unfold */
  let unfolding = false;
  async function unfold() {
    unfolding = true;
    const p0 = wall.position.clone();
    const r0 = wall.rotation.clone();
    const s0 = wall.scale.x;
    const target = new THREE.Vector3(0, 0, -2.05).multiplyScalar(dist).sub(intro.position).divideScalar(intro.scale.x);
    await tween(0.7, (e) => {
      wall.position.lerpVectors(p0, target, e);
      wall.rotation.set(r0.x * (1 - e), 0, r0.z * (1 - e));
      wall.scale.setScalar(s0 + (0.3 - s0) * e);
      for (const c of cards) { c.mats[0].opacity = c.mats[1].opacity = (1 - e) * c.k; c.mats[2].opacity = (1 - e) * 0.7 * c.k; }
      words.forEach(([m]) => { m.material.opacity = Math.min(m.material.opacity, 1 - e); });
    }, ease.inOut);
    intro.visible = false;
    ws.visible = true;
    const parts = [
      [canvas.group, 0], [title, 0.08], [layers.mesh, 0.16], [preview.group, 0.22], [toolbar, 0.3],
    ];
    const base = parts.map(([o]) => ({ o, s: o.scale.clone(), p: o.position.clone() }));
    parts.forEach(([o]) => o.scale.setScalar(0.001));
    await tween(1.0, (_, t) => {
      parts.forEach(([o, d], i) => {
        const k = ease.out(THREE.MathUtils.clamp((t - d) / 0.6, 0, 1));
        o.scale.set(base[i].s.x * Math.max(k, 0.001), base[i].s.y * Math.max(k, 0.001), 1);
        o.position.y = base[i].p.y - (1 - k) * 0.15;
      });
    }, (x) => x);
  }

  return {
    root, ws, intro, canvas, layers, preview,
    unfold,
    setCrumb(text) { crumb = text; title.userData.redraw(); },
    /* 1 = laptop layout; < 1 = closer (headset). Also puts moved panels back. */
    setDistance(k) { dist = k; applyLayout(); },
    resetLayout: applyLayout,
    update(dt) {
      updateIntro(dt);
      canvas.update(dt);
      preview.update(dt);
      /* the panels float very gently, each in its own rhythm (like windows in space) */
      if (!ws.visible || REDUCED) return;
      floatT += dt;
      panels.forEach((o, i) => {
        const v = Math.sin(floatT * 0.55 + i * 1.3) * 0.006;
        o.position.y += v - (bob.get(o) || 0);
        bob.set(o, v);
      });
    },
  };
}
