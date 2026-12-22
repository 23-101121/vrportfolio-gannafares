/* ==========================================================================
   canvasWindow.js — the big window in the middle: your portfolio as a Figma
   file. Sections (Websites, Apps, …) hold one frame per real project, with
   its real cover. Drag to pan, wheel / thumbstick to zoom around the pointer,
   point at a frame to see the selection outline, select it to open it in
   the Preview panel. Everything outside the window is clipped away.
   ========================================================================== */
import * as THREE from 'three';
import { SECTIONS } from './data.js';
import { makeHit } from './hits.js';
import { C, FONTS, canvasPanel, fitText, roundRect, textureFrom, imageTexture } from './ui.js';

const FRAME_H = 1; /* canvas units; the window shows `zoom` metres per unit */
const GAP = 0.2;
const PAD = 0.26;
const LABEL_H = 0.56;
const SECTION_GAP = 0.4;
const TAG = 0.36; /* room for a frame's name above it */

function handleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  g.fillStyle = C.pink;
  g.fillRect(0, 0, 32, 32);
  g.fillStyle = '#ffffff';
  g.fillRect(6, 6, 20, 20);
  return textureFrom(c);
}

export function createCanvasWindow({ projects, coverOf, width = 2.1, height = 1.3, onSelect }) {
  const W = width;
  const H = height;
  const group = new THREE.Group();

  /* window chrome */
  const chrome = canvasPanel(W + 0.06, H + 0.06, (ctx, w, h) => {
    ctx.fillStyle = C.surface;
    roundRect(ctx, 0, 0, w, h, 28);
    ctx.fill();
    ctx.strokeStyle = C.lineStrong;
    ctx.lineWidth = 3;
    ctx.stroke();
  }, { ppm: 300 });
  chrome.position.z = -0.006;
  group.add(chrome);
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ color: '#181512' }));
  group.add(surface);

  /* clip planes (world space, refreshed every frame) */
  const localPlanes = [
    new THREE.Plane(new THREE.Vector3(1, 0, 0), W / 2),
    new THREE.Plane(new THREE.Vector3(-1, 0, 0), W / 2),
    new THREE.Plane(new THREE.Vector3(0, 1, 0), H / 2),
    new THREE.Plane(new THREE.Vector3(0, -1, 0), H / 2),
  ];
  const clip = localPlanes.map((p) => p.clone());
  const clipped = (mat) => { mat.clippingPlanes = clip; return mat; };

  const content = new THREE.Group(); /* panned + zoomed */
  content.position.z = 0.004;
  group.add(content);

  /* ---------- sections and frames ---------- */
  const handleTex = handleTexture();
  const frames = [];
  /* one section box, with `perRow` frames per row */
  const sectionBox = (s, items, perRow) => {
    const rows = [];
    for (let i = 0; i < items.length; i += perRow) rows.push(items.slice(i, i + perRow));
    const sizes = new Map(items.map((p) => {
      const img = coverOf(p.slug);
      const ar = img ? img.naturalWidth / img.naturalHeight : 4 / 3;
      return [p.slug, Math.min(FRAME_H * ar, 1.9)];
    }));
    const rowW = rows.map((r) => r.reduce((a, p) => a + sizes.get(p.slug), 0) + GAP * (r.length - 1));
    const bw = Math.max(...rowW, 2.4) + PAD * 2;
    const rowH = FRAME_H + TAG; /* frame + its name above */
    const bh = LABEL_H + rows.length * rowH + (rows.length - 1) * GAP + PAD;
    return { section: s, items, rows, sizes, rowW, bw, bh };
  };
  /* each section can be 1, 2 or 3 rows tall */
  const choices = SECTIONS.map((s) => projects.filter((p) => p.section === s.id))
    .map((items, i) => [items, SECTIONS[i]]).filter(([items]) => items.length)
    .map(([items, s]) => [...new Set([1, 2, 3].map((r) => Math.ceil(items.length / r)))].map((n) => sectionBox(s, items, n)));

  /* place the section boxes in a grid of 2–4 per line */
  const arrange = (boxes, cols) => {
    const lines = [];
    for (let i = 0; i < boxes.length; i += cols) lines.push(boxes.slice(i, i + cols));
    const lw = lines.map((l) => l.reduce((a, b) => a + b.bw, 0) + SECTION_GAP * (l.length - 1));
    const lh = lines.map((l) => Math.max(...l.map((b) => b.bh)));
    const tw = Math.max(...lw);
    const th = lh.reduce((a, b) => a + b, 0) + SECTION_GAP * (lines.length - 1);
    return { boxes, lines, lw, lh, tw, th, fit: Math.min((W * 0.96) / tw, (H * 0.94) / th) };
  };
  /* try every mix and keep the one that shows the frames biggest */
  let best = null;
  const walk = (i, picked) => {
    if (i === choices.length) {
      for (const cols of [2, 3, 4]) { const a = arrange(picked, cols); if (!best || a.fit > best.fit) best = a; }
      return;
    }
    for (const c of choices[i]) walk(i + 1, [...picked, c]);
  };
  walk(0, []);
  const boxes = best.boxes;
  let y = best.th / 2;
  best.lines.forEach((line, li) => {
    let x = -best.lw[li] / 2;
    for (const b of line) {
      b.x = x + b.bw / 2;
      b.y = y - b.bh / 2;
      x += b.bw + SECTION_GAP;
    }
    y -= best.lh[li] + SECTION_GAP;
  });

  for (const b of boxes) {
    /* Figma-style section: a soft box with its name on a tab */
    const box = new THREE.Mesh(new THREE.PlaneGeometry(b.bw, b.bh), clipped(new THREE.MeshBasicMaterial({ color: C.surface })));
    box.position.set(b.x, b.y, 0);
    content.add(box);
    const outline = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => new THREE.Vector3((sx * b.bw) / 2, (sy * b.bh) / 2, 0.001))),
      clipped(new THREE.LineBasicMaterial({ color: C.text, transparent: true, opacity: 0.14 })),
    );
    outline.position.copy(box.position);
    content.add(outline);
    const count = String(b.items.length).padStart(2, '0');
    const label = canvasPanel(Math.min(b.bw - 0.2, 3.6), 0.44, (ctx, w, h) => {
      ctx.textBaseline = 'middle';
      ctx.fillStyle = C.text;
      ctx.font = `${Math.round(h * 0.72)}px ${FONTS.display}`;
      const t = b.section.title.toUpperCase();
      ctx.fillText(t, 0, h * 0.55);
      const tw = ctx.measureText(`${t} `).width;
      ctx.fillStyle = C.pink;
      ctx.font = `italic ${Math.round(h * 0.5)}px ${FONTS.serif}`;
      ctx.fillText(`(${count})`, tw, h * 0.55);
    }, { ppm: 260 });
    clipped(label.material);
    /* click a section (its box or its title) → zoom to fit it; drag still pans */
    for (const m of [box, label]) {
      makeHit(m, {
        test: inside,
        onHover: (on) => { outline.material.opacity = on ? 0.55 : 0.14; },
        onSelect: () => focusBox(b),
        onDragStart: (i) => startPan(i),
        onDrag: (ray) => dragPan(ray),
        onDragEnd: () => { panFrom = null; },
        onScroll: (a, i) => zoomAt(a, i.point),
      });
    }
    label.position.set(b.x - b.bw / 2 + PAD + label.geometry.parameters.width / 2, b.y + b.bh / 2 - LABEL_H / 2 - 0.04, 0.002);
    content.add(label);
    b.rows.forEach((r, ri) => {
      let fx = b.x - b.rowW[ri] / 2;
      const fy = b.y + b.bh / 2 - LABEL_H - TAG - FRAME_H / 2 - ri * (FRAME_H + TAG + GAP);
      for (const p of r) {
        const w = b.sizes.get(p.slug);
        frames.push(buildFrame(p, coverOf(p.slug), fx + w / 2, fy, w, b.section.title));
        fx += w + GAP;
      }
    });
    b.center = new THREE.Vector2(b.x, b.y);
  }

  function buildFrame(project, img, x, y, w, sectionTitle) {
    const g = new THREE.Group();
    g.position.set(x, y, 0.003);
    content.add(g);
    const cover = new THREE.Mesh(
      new THREE.PlaneGeometry(w, FRAME_H),
      clipped(new THREE.MeshBasicMaterial({ map: img ? imageTexture(img, 1024) : null /* smaller on the GPU: light on the Quest */, color: img ? '#ffffff' : C.surface2, toneMapped: false })),
    );
    g.add(cover);
    /* the name stays over its own frame (never runs into the next one): long
       names get a slightly smaller font, then "…" if they still don't fit */
    const tagW = w + GAP * 0.5;
    const tag = canvasPanel(tagW, 0.26, (ctx, cw, ch) => {
      ctx.fillStyle = C.text;
      ctx.textBaseline = 'middle';
      let size = Math.round(ch * 0.62);
      ctx.font = `600 ${size}px ${FONTS.body}`;
      while (ctx.measureText(project.title).width > cw && size > ch * 0.44) {
        size -= 2;
        ctx.font = `600 ${size}px ${FONTS.body}`;
      }
      ctx.fillText(fitText(ctx, project.title, cw), 0, ch / 2);
    }, { ppm: 360 });
    clipped(tag.material);
    tag.position.set((tagW - w) / 2, FRAME_H / 2 + TAG / 2, 0);
    g.add(tag);

    /* selection: outline + handles + size, sized in metres so it reads at any zoom */
    const sel = new THREE.Group();
    sel.visible = false;
    const edgeMat = clipped(new THREE.MeshBasicMaterial({ color: C.pink, toneMapped: false }));
    const edges = [0, 1, 2, 3].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), edgeMat); m.position.z = 0.001; sel.add(m); return m; });
    const handles = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([hx, hy]) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), clipped(new THREE.MeshBasicMaterial({ map: handleTex, toneMapped: false })));
      m.position.set((hx * w) / 2, (hy * FRAME_H) / 2, 0.002);
      sel.add(m);
      return m;
    });
    const sizeText = img ? `${img.naturalWidth} × ${img.naturalHeight}` : '';
    const pill = canvasPanel(0.5, 0.08, (ctx, cw, ch) => {
      ctx.fillStyle = C.pink;
      roundRect(ctx, 0, 0, cw, ch, 6);
      ctx.fill();
      ctx.fillStyle = C.bg;
      ctx.font = `600 ${Math.round(ch * 0.55)}px ${FONTS.body}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(sizeText, cw / 2, ch / 2 + 1);
    }, { ppm: 600 });
    clipped(pill.material);
    pill.position.z = 0.002;
    sel.add(pill);
    g.add(sel);

    const f = { project, group: g, cover, sel, x, y, w, h: FRAME_H, section: sectionTitle, hover: false, selected: false };
    /* outline thickness etc. stay the same size on screen whatever the zoom */
    f.fitSelection = (zoom) => {
      const t = 0.004 / zoom;
      const hs = 0.022 / zoom;
      const [top, bottom, left, right] = edges;
      top.scale.set(w + t, t, 1); top.position.set(0, FRAME_H / 2, 0.001);
      bottom.scale.set(w + t, t, 1); bottom.position.set(0, -FRAME_H / 2, 0.001);
      left.scale.set(t, FRAME_H + t, 1); left.position.set(-w / 2, 0, 0.001);
      right.scale.set(t, FRAME_H + t, 1); right.position.set(w / 2, 0, 0.001);
      handles.forEach((m) => m.scale.set(hs, hs, 1));
      pill.scale.setScalar(0.13 / (0.5 * zoom)); /* ~13 cm wide in the window */
      pill.position.y = -FRAME_H / 2 - 0.035 / zoom;
      pill.visible = zoom > 0.22;
    };
    f.refresh = () => { sel.visible = f.hover || f.selected; };
    makeHit(cover, {
      test: inside,
      onHover: (on) => { f.hover = on; f.refresh(); },
      onSelect: () => onSelect(project),
      onDragStart: (i) => startPan(i),
      onDrag: (ray) => dragPan(ray),
      onScroll: (a, i) => zoomAt(a, i.point),
    });
    return f;
  }

  /* ---------- pan + zoom ---------- */
  const fitZoom = best.fit;
  /* the start view: zoomed in on the first line of sections so the frames
     are big; scroll down / Zoom to fit for the rest */
  const home = (() => {
    /* the first line fills the window's height; it starts at the left edge
       and you drag to see the rest, like an infinite canvas */
    const zoom = Math.min((H * 0.94) / best.lh[0], 1.4);
    const x = Math.max(0, (best.lw[0] * zoom - W * 0.96) / 2);
    return { zoom, x, y: -(best.th / 2 - best.lh[0] / 2) * zoom };
  })();
  const view = { zoom: home.zoom * 0.6, x: 0, y: 0 };
  const target = { ...home };
  const clampTarget = () => {
    target.zoom = THREE.MathUtils.clamp(target.zoom, fitZoom * 0.8, 1.4);
    const mx = Math.max(0, (best.tw * target.zoom - W) / 2 + 0.3);
    const my = Math.max(0, (best.th * target.zoom - H) / 2 + 0.3);
    target.x = THREE.MathUtils.clamp(target.x, -mx, mx);
    target.y = THREE.MathUtils.clamp(target.y, -my, my);
  };
  const toLocal = (worldPoint) => group.worldToLocal(worldPoint.clone());
  function inside(i) {
    const p = toLocal(i.point);
    return Math.abs(p.x) <= W / 2 && Math.abs(p.y) <= H / 2;
  }
  function zoomAt(amount, worldPoint) {
    const p = toLocal(worldPoint);
    const z0 = target.zoom;
    target.zoom = z0 * Math.exp(-amount * 0.22); /* one wheel notch ≈ 20% */
    clampTarget();
    const k = target.zoom / z0;
    /* keep the point under the pointer where it is */
    target.x = p.x - (p.x - target.x) * k;
    target.y = p.y - (p.y - target.y) * k;
    clampTarget();
  }
  const plane = new THREE.Plane();
  let panFrom = null;
  function rayPoint(ray) {
    plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 0, 1).applyQuaternion(group.getWorldQuaternion(new THREE.Quaternion())), group.getWorldPosition(new THREE.Vector3()));
    const out = new THREE.Vector3();
    return ray.intersectPlane(plane, out) ? toLocal(out) : null;
  }
  function startPan(i) { panFrom = { p: toLocal(i.point), x: target.x, y: target.y }; }
  function dragPan(ray) {
    if (!panFrom) return;
    const p = rayPoint(ray);
    if (!p) return;
    target.x = panFrom.x + (p.x - panFrom.p.x);
    target.y = panFrom.y + (p.y - panFrom.p.y);
    clampTarget();
  }
  makeHit(surface, {
    onDragStart: startPan,
    onDrag: dragPan,
    onDragEnd: () => { panFrom = null; },
    onScroll: (a, i) => zoomAt(a, i.point),
  });
  frames.forEach((f) => { f.cover.userData.hit.onDragEnd = () => { panFrom = null; }; });

  function focusBox(b) {
    target.zoom = THREE.MathUtils.clamp(Math.min((W * 0.9) / b.bw, (H * 0.9) / b.bh), fitZoom, 1.4);
    target.x = -b.x * target.zoom;
    target.y = -b.y * target.zoom;
    clampTarget();
  }
  function focusFrame(f) {
    target.zoom = THREE.MathUtils.clamp((H * 0.62) / FRAME_H, fitZoom, 1.4);
    target.x = -f.x * target.zoom;
    target.y = -f.y * target.zoom;
    clampTarget();
  }

  return {
    group,
    frames,
    sections: boxes.map((b) => ({ ...b.section, center: b.center, frames: frames.filter((f) => f.section === b.section.title) })),
    frameOf: (project) => frames.find((f) => f.project === project),
    select(project, focus = true) {
      for (const f of frames) { f.selected = f.project === project; f.refresh(); }
      const f = frames.find((x) => x.project === project);
      if (f && focus) focusFrame(f);
    },
    focusSection(id) {
      const b = boxes.find((x) => x.section.id === id);
      if (b) focusBox(b);
    },
    fit() { target.zoom = fitZoom; target.x = 0; target.y = 0; },
    home() { Object.assign(target, home); clampTarget(); },
    update(dt) {
      const k = 1 - Math.exp(-dt * 8);
      view.zoom += (target.zoom - view.zoom) * k;
      view.x += (target.x - view.x) * k;
      view.y += (target.y - view.y) * k;
      content.scale.set(view.zoom, view.zoom, 1);
      content.position.set(view.x, view.y, 0.004);
      for (const f of frames) if (f.sel.visible) f.fitSelection(view.zoom);
      group.updateMatrixWorld(true);
      localPlanes.forEach((p, i) => clip[i].copy(p).applyMatrix4(group.matrixWorld));
    },
  };
}
