/* ==========================================================================
   gallery.js — "Spin the archive": the website's Dome gallery, but you stand
   inside it. Your real project covers line the inside of a big sphere, but
   never in front (behind the panels): faint on your left and right, so you
   notice there is more, and at its normal strength behind you. Rings (alternate rings shifted half
   a frame), faint so it stays in the background. It turns slowly by itself (off in Settings → Gallery spin).
   Point at a frame → it lights up and grows a little, its name shows in a
   pill under it; trigger / click → you turn back to the
   workspace and the picture flies onto the canvas, which zooms to it.
   Hold the trigger on a frame and move → spin the dome (it keeps going a bit).
   Frames are cut at the floor. Hidden in mixed reality (your room shows).
   ========================================================================== */
import * as THREE from 'three';
import { makeHit } from './hits.js';
import { C, FONTS, REDUCED, canvasPanel, fitText, roundRect, textureFrom, tween } from './ui.js';

const R = 8.5; /* metres from your eyes */
const ROWS = [-6, 14, 34, 54]; /* latitude of each ring (°), like the site's ROWS */
const PER = 14; /* frames per ring, like the site */
const AUTO = THREE.MathUtils.degToRad(1.2); /* idle spin, °/s — slow, for comfort */
const TILE_H = 2.3;
const DIM = 0.9; /* like filter: brightness(.85) saturate(.85), a bit more for VR */
const OPACITY = 0.42; /* see-through so it stays in the background; full when pointed at */
/* nothing in front (behind the panels); on your left and right it starts,
   faint, so people notice there's more around them; behind you it's at its
   normal (still faint) strength */
const SIDE_FROM = THREE.MathUtils.degToRad(70); /* only in the gap past the side panels, never behind them */
const SIDE_FULL = THREE.MathUtils.degToRad(78);
const BACK_FROM = THREE.MathUtils.degToRad(105);
const BACK_FULL = THREE.MathUtils.degToRad(135);
const SIDE = 0.85; /* how strong the sides are, compared with behind you */
const FLOOR = [new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.02)]; /* keep frames above the floor (world y) */

export function createGallery({ frames, onPick, settings }) {
  const group = new THREE.Group();
  group.visible = false;
  const sphere = new THREE.Group(); /* spins */
  group.add(sphere);

  /* rounded corners, like border-radius: 12px */
  const alpha = (() => {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 192;
    const g = c.getContext('2d');
    g.fillStyle = '#fff';
    roundRect(g, 0, 0, 256, 192, 14);
    g.fill();
    return textureFrom(c);
  })();

  const list = frames.filter((f) => f.cover.material.map);
  const tiles = [];
  ROWS.forEach((lat, r) => {
    const la = THREE.MathUtils.degToRad(lat);
    const arc = (2 * Math.PI * R * Math.cos(la)) / PER;
    const w = arc * 0.86;
    for (let i = 0; i < PER && list.length; i += 1) {
      const f = list[(i + r * 5) % list.length];
      const src = f.cover.material.map;
      /* object-fit: cover, shares the canvas image */
      const t = src.clone();
      t.needsUpdate = true;
      const ar = (src.image.naturalWidth || src.image.width) / (src.image.naturalHeight || src.image.height);
      const tar = w / TILE_H;
      if (ar < tar) { const k = ar / tar; t.repeat.set(1, k); t.offset.set(0, (1 - k) / 2); } else { const k = tar / ar; t.repeat.set(k, 1); t.offset.set((1 - k) / 2, 0); }
      const mat = new THREE.MeshBasicMaterial({ map: t, alphaMap: alpha, transparent: true, toneMapped: false, opacity: 0, clippingPlanes: FLOOR, side: THREE.FrontSide });
      mat.color.setScalar(DIM);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, TILE_H), mat);
      /* rotateY(lon) rotateX(lat) translateZ(-R), facing the centre */
      const holder = new THREE.Group();
      holder.rotation.set(0, THREE.MathUtils.degToRad((i + (r % 2) * 0.5) * (360 / PER)), 0, 'YXZ');
      const tilt = new THREE.Group();
      tilt.rotation.x = la;
      holder.add(tilt);
      mesh.position.z = -R;
      tilt.add(mesh);
      sphere.add(holder);
      const tile = { mesh, mat, holder, project: f.project, hover: 0, on: false, in: 0, back: 0 };
      tiles.push(tile);
      makeHit(mesh, {
        onHover: (on) => { tile.on = on; showCaption(on ? tile : null); },
        onSelect: () => onPick(f.project, mesh),
        onDragStart: (i) => { drag = { last: yawOf(i.point), v: 0 }; spin.v = 0; },
        onDrag: (ray) => {
          if (!drag) return;
          const p = ray.at(R, tmp);
          const a = yawOf(p);
          let d = a - drag.last;
          if (d > Math.PI) d -= Math.PI * 2;
          if (d < -Math.PI) d += Math.PI * 2;
          sphere.rotation.y += d;
          drag.v = d;
          drag.last = a;
        },
        onDragEnd: () => { spin.v = (drag?.v || 0) * 60; drag = null; },
      });
    }
  });

  const tmp = new THREE.Vector3();
  const yawOf = (worldPoint) => {
    const p = group.worldToLocal(tmp.copy(worldPoint));
    return Math.atan2(p.x, p.z);
  };
  let drag = null;
  const spin = { v: 0 };

  /* caption pill under the frame you point at, like .dm__caption */
  let capText = '';
  const caption = canvasPanel(2.2, 0.3, (ctx, w, h) => {
    if (!capText) return;
    ctx.font = `600 ${Math.round(h * 0.34)}px ${FONTS.body}`;
    ctx.letterSpacing = '8px';
    const text = fitText(ctx, capText.toUpperCase(), w - 120);
    const tw = ctx.measureText(text).width + 90;
    ctx.fillStyle = 'rgba(19, 17, 15, 0.85)';
    roundRect(ctx, (w - tw) / 2, 4, tw, h - 8, (h - 8) / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(240, 100, 60, 0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = C.text;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h / 2 + 2);
  }, { ppm: 300 });
  caption.visible = false;
  caption.renderOrder = 3;
  group.add(caption);
  function showCaption(tile) {
    if (!tile) { caption.visible = false; return; }
    capText = tile.project.title;
    caption.userData.redraw();
    caption.visible = true;
    caption.userData.tile = tile;
  }

  let shown = false;
  let hidden = false;
  return {
    group,
    setHidden(h) { hidden = h; group.visible = shown && !hidden; },
    async show() {
      shown = true;
      group.visible = !hidden;
      await tween(1.4, (_, k) => {
        tiles.forEach((t, i) => { t.in = THREE.MathUtils.clamp(k * 2 - (i % PER) / PER, 0, 1); });
      }, (x) => x);
    },
    update(dt) {
      if (!group.visible) return;
      if (!drag) {
        const auto = REDUCED || !settings.gallerySpin ? 0 : -AUTO;
        sphere.rotation.y += (auto + spin.v) * dt;
        spin.v *= Math.exp(-dt * 2.5);
      }
      for (const t of tiles) {
        /* how far round from the canvas direction this frame is now (0 = in front) */
        const yaw = Math.abs(THREE.MathUtils.euclideanModulo(t.holder.rotation.y + sphere.rotation.y + Math.PI, Math.PI * 2) - Math.PI);
        t.back = THREE.MathUtils.smoothstep(yaw, SIDE_FROM, SIDE_FULL) * (SIDE + (1 - SIDE) * THREE.MathUtils.smoothstep(yaw, BACK_FROM, BACK_FULL));
        t.mesh.visible = t.back > 0.01;
        if (!t.mesh.visible && t.on) { t.on = false; showCaption(null); }
        /* pointed at: full brightness, a little bigger (like :hover img) */
        t.hover += ((t.on ? 1 : 0) - t.hover) * (1 - Math.exp(-dt * 8));
        t.mat.color.setScalar(DIM + (1 - DIM) * t.hover);
        t.mat.opacity = t.back * t.in * (OPACITY + (1 - OPACITY) * t.hover);
        t.mat.depthWrite = t.hover > 0.5;
        t.mesh.scale.setScalar(1 + 0.08 * t.hover);
      }
      const ct = caption.userData.tile;
      if (caption.visible && ct) {
        /* just under the frame, a bit in front of the dome */
        ct.mesh.getWorldPosition(tmp);
        group.worldToLocal(tmp);
        tmp.multiplyScalar(0.92);
        tmp.y -= TILE_H * 0.62;
        caption.position.copy(tmp);
        caption.lookAt(group.localToWorld(new THREE.Vector3()));
      }
    },
  };
}
