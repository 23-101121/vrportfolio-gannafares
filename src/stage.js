/* ==========================================================================
   stage.js — what a project turns into when you "open it in space".

   Websites: every page screenshot becomes a tall page standing on the canvas,
   at its real proportions. Scrolling raises the page out of the floor, so you
   read it top to bottom without moving. Pages stand side by side; ← → slides
   to the next one.

   Everything else (apps, systems, games, branding, art): the screens stand in
   a row at their real proportions; ← → slides the row. A very long screen is
   shown in a window and scrolls inside it.

   The viewer never moves while inside a project: the work moves to them.
   ========================================================================== */
import * as THREE from 'three';
import { makeHit, removeHits } from './hits.js';
import { C, FONTS, canvasPanel, ease, fitText, imageTexture, loadImage, pageTiles, tween } from './ui.js';

const FLOOR_CLIP = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.01)]; /* keep y > 0.01 */

function captionPanel(text, width, align = 'left') {
  return canvasPanel(width, 0.12, (ctx, w, h) => {
    ctx.fillStyle = C.muted;
    ctx.font = `600 ${Math.round(h * 0.5)}px ${FONTS.body}`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = align;
    ctx.fillText(fitText(ctx, text, w), align === 'center' ? w / 2 : 0, h / 2);
  }, { ppm: 420 });
}

function loadingPanel(w, h) {
  return canvasPanel(w, h, (ctx, cw, ch) => {
    ctx.fillStyle = C.surface;
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = C.dim;
    ctx.font = `400 ${Math.round(Math.min(cw, ch) * 0.06)}px ${FONTS.body}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Loading…', cw / 2, Math.min(ch / 2, cw * 0.4));
  }, { ppm: 60, transparent: false });
}

/* ---------- websites: tall pages ---------- */
const PAGE_W = 2.3;
const PAGE_GAP = 0.75;
const PAGE_TOP = 3.25;

function buildPages(stage, project) {
  const strip = new THREE.Group();
  stage.group.add(strip);
  const pages = project.images.map((img, i) => {
    const g = new THREE.Group();
    g.position.x = i * (PAGE_W + PAGE_GAP);
    strip.add(g);
    const page = new THREE.Group(); /* moves up as you scroll */
    page.position.y = PAGE_TOP;
    g.add(page);
    const ph = loadingPanel(PAGE_W, 4);
    ph.position.y = -2;
    ph.material.clippingPlanes = FLOOR_CLIP;
    page.add(ph);
    const label = captionPanel(`${String(i + 1).padStart(2, '0')}  ${img.caption || project.title}`, PAGE_W);
    label.position.set(0, PAGE_TOP + 0.14, 0);
    g.add(label);
    /* scrollbar beside the page */
    const track = new THREE.Mesh(new THREE.PlaneGeometry(0.012, PAGE_TOP - 0.4), new THREE.MeshBasicMaterial({ color: '#3a332c' }));
    track.position.set(PAGE_W / 2 + 0.09, (PAGE_TOP + 0.4) / 2, 0);
    const thumb = new THREE.Mesh(new THREE.PlaneGeometry(0.02, 1), new THREE.MeshBasicMaterial({ color: C.pink }));
    thumb.position.set(track.position.x, PAGE_TOP, 0.002);
    g.add(track, thumb);
    const p = { g, page, placeholder: ph, thumb, track, height: 4, scroll: 0, target: 0, loaded: false, src: img.src, caption: img.caption };
    makeHit(ph, { scope: 'stage', onSelect: () => stage.focus(i) });
    return p;
  });

  const load = (p) => {
    if (p.loading) return;
    p.loading = true;
    loadImage(p.src).then((img) => {
      if (stage.disposed) return;
      const tiles = pageTiles(img, 1280, 2048);
      const H = PAGE_W * (img.naturalHeight / img.naturalWidth);
      let y = 0;
      for (const t of tiles) {
        const th = H * t.h;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(PAGE_W, th), new THREE.MeshBasicMaterial({ map: t.texture, toneMapped: false, clippingPlanes: FLOOR_CLIP }));
        m.position.y = -y - th / 2;
        p.page.add(m);
        makeHit(m, { scope: 'stage', onSelect: () => stage.focus(pages.indexOf(p)) });
        y += th;
      }
      p.page.remove(p.placeholder);
      removeHits(p.placeholder);
      p.height = H;
      p.loaded = true;
      p.thumb.scale.y = Math.max(0.12, Math.min(1, (PAGE_TOP - 0.4) / H)) * (PAGE_TOP - 0.4);
    }).catch(() => {});
  };

  stage.count = pages.length;
  stage.ensureLoaded = () => {
    [stage.index, stage.index + 1, stage.index - 1].forEach((i) => pages[i] && load(pages[i]));
  };
  stage.scroll = (dm) => {
    const p = pages[stage.index];
    if (!p?.loaded) return;
    p.target = THREE.MathUtils.clamp(p.target + dm, 0, Math.max(0, p.height - (PAGE_TOP - 0.85)));
  };
  stage.update = (dt) => {
    const k = 1 - Math.exp(-dt * 9);
    strip.position.x = THREE.MathUtils.lerp(strip.position.x, -stage.index * (PAGE_W + PAGE_GAP), k);
    for (const p of pages) {
      p.scroll = THREE.MathUtils.lerp(p.scroll, p.target, k);
      p.page.position.y = PAGE_TOP + p.scroll;
      const max = Math.max(0.001, p.height - (PAGE_TOP - 0.85));
      const travel = PAGE_TOP - 0.4 - p.thumb.scale.y;
      p.thumb.position.y = PAGE_TOP - p.thumb.scale.y / 2 - travel * Math.min(1, p.scroll / max);
    }
  };
  stage.label = () => pages[stage.index]?.caption || `Page ${stage.index + 1}`;
}

/* ---------- everything else: a row of screens ---------- */
function buildRow(stage, project) {
  const phone = project.section === 'apps';
  const maxH = phone ? 1.55 : 1.7;
  const maxW = phone ? 1.25 : 2.6;
  const gap = 0.45;
  const row = new THREE.Group();
  stage.group.add(row);
  let x = 0;
  const items = project.images.map((img, i) => {
    const g = new THREE.Group();
    row.add(g);
    /* until the image loads we assume a typical shape for the section */
    const guess = phone ? 9 / 19.5 : 16 / 10;
    const it = { g, src: img.src, caption: img.caption, w: maxH * guess, h: maxH, x: 0, scroll: 0, target: 0, long: false, loaded: false };
    const ph = loadingPanel(Math.min(it.w, maxW), Math.min(it.h, maxH));
    g.add(ph);
    it.placeholder = ph;
    makeHit(ph, { scope: 'stage', onSelect: () => stage.focus(i) });
    return it;
  });

  const layout = () => {
    x = 0;
    for (const it of items) {
      it.x = x + it.w / 2;
      it.g.position.set(it.x, stage.eye - 0.05, 0);
      x += it.w + gap;
    }
  };
  layout();

  const load = (it) => {
    if (it.loading) return;
    it.loading = true;
    loadImage(it.src).then((img) => {
      if (stage.disposed) return;
      const ar = img.naturalWidth / img.naturalHeight;
      let w = maxH * ar;
      let h = maxH;
      if (w > maxW) { w = maxW; h = w / ar; }
      const tex = imageTexture(img, 2048);
      /* very long screen → a window you scroll inside */
      const isLong = phone ? ar < 0.42 : ar < 0.5;
      if (isLong) {
        h = maxH;
        w = phone ? h * (9 / 19.5) : h * 0.62;
        it.long = true;
        it.full = w / ar; /* full height of the screen at this width */
        tex.repeat.set(1, h / it.full);
        tex.offset.set(0, 1 - h / it.full);
      }
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
      it.g.remove(it.placeholder);
      removeHits(it.placeholder);
      it.g.add(m);
      it.tex = tex;
      makeHit(m, { scope: 'stage', onSelect: () => stage.focus(items.indexOf(it)) });
      if (it.caption) {
        const cap = captionPanel(it.caption, Math.max(w, 1), 'center');
        cap.position.y = -h / 2 - 0.12;
        it.g.add(cap);
      }
      it.w = w;
      it.h = h;
      it.loaded = true;
      layout();
    }).catch(() => {});
  };

  stage.count = items.length;
  stage.ensureLoaded = () => items.forEach(load); /* rows are light: load them all */
  stage.scroll = (dm) => {
    const it = items[stage.index];
    if (!it?.long) return;
    it.target = THREE.MathUtils.clamp(it.target + dm, 0, it.full - it.h);
  };
  stage.update = (dt) => {
    const k = 1 - Math.exp(-dt * 9);
    const it = items[stage.index];
    if (it) row.position.x = THREE.MathUtils.lerp(row.position.x, -it.x, k);
    items.forEach((o, i) => {
      o.g.position.z = THREE.MathUtils.lerp(o.g.position.z, i === stage.index ? 0 : -0.35, k);
      if (o.long && o.tex) {
        o.scroll = THREE.MathUtils.lerp(o.scroll, o.target, k);
        const f = o.h / o.full;
        o.tex.offset.y = (1 - f) * (1 - o.scroll / Math.max(0.001, o.full - o.h));
      }
    });
  };
  stage.label = () => items[stage.index]?.caption || `Screen ${stage.index + 1}`;
}

/* ---------- open / close ----------
   room: the group that stands for your space (floor at y = 0, you at the
   origin looking towards -Z). The project grows out of `from` (the Preview
   panel) and fills the room in front of you. */
export function openStage(room, project, { eye = 1.6, from = new THREE.Vector3(0.8, 1.4, -1.4) } = {}) {
  const group = new THREE.Group();
  const stage = { group, project, eye, index: 0, count: 0, disposed: false };
  stage.focus = (i) => {
    stage.index = THREE.MathUtils.clamp(i, 0, stage.count - 1);
    stage.ensureLoaded();
  };
  stage.step = (dir) => stage.focus(stage.index + dir);
  if (project.section === 'web') buildPages(stage, project);
  else buildRow(stage, project);
  room.add(group);
  stage.ensureLoaded();

  const to = new THREE.Vector3(0, 0, -2.7);
  group.position.copy(from);
  group.scale.setScalar(0.15);
  tween(0.8, (e) => {
    group.position.lerpVectors(from, to, e);
    group.scale.setScalar(0.15 + 0.85 * e);
  }, ease.out);

  stage.close = async () => {
    const start = group.position.clone();
    await tween(0.45, (e) => {
      group.position.lerpVectors(start, from, e);
      group.scale.setScalar(1 - 0.85 * e);
    });
    stage.disposed = true;
    removeHits(group);
    room.remove(group);
    group.traverse((o) => {
      o.geometry?.dispose();
      if (o.material) { o.material.map?.dispose(); o.material.dispose(); }
    });
  };
  return stage;
}
