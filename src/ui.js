/* Small helpers: colours from the website, canvas text → textures, images. */
import * as THREE from 'three';

export const C = {
  bg: '#13110f',
  surface: '#1e1a16',
  surface2: '#27221d',
  text: '#f2eadc',
  soft: '#d8cfc0',
  muted: '#a59b8b',
  dim: '#6f675b',
  pink: '#f0643c',
  line: 'rgba(242, 234, 220, 0.12)',
  lineStrong: 'rgba(242, 234, 220, 0.24)',
};

export const FONTS = {
  display: 'Anton, Impact, sans-serif',
  serif: '"Playfair Display", Georgia, serif',
  body: 'Inter, system-ui, sans-serif',
  hand: 'Caveat, cursive',
};

/* Wait for the web fonts so canvas text doesn't draw in a fallback font. */
export function fontsReady() {
  const loads = ['80px Anton', '30px Inter', '600 30px Inter', 'italic 80px "Playfair Display"', '60px Caveat'].map((f) => document.fonts.load(f));
  return Promise.race([Promise.all(loads), new Promise((r) => setTimeout(r, 4000))]);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/* Split text into lines that fit maxW; stops at maxLines with an ellipsis. */
export function wrapLines(ctx, text, maxW, maxLines = Infinity) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
      if (lines.length === maxLines) break;
    } else line = test;
  }
  if (lines.length < maxLines && line) lines.push(line);
  else if (lines.length === maxLines && words.length) {
    let last = lines[maxLines - 1];
    while (ctx.measureText(`${last}…`).width > maxW && last.includes(' ')) last = last.slice(0, last.lastIndexOf(' '));
    if (lines.join(' ').length < words.join(' ').length) lines[maxLines - 1] = `${last}…`;
  }
  return lines;
}

export function fitText(ctx, text, maxW) {
  let t = String(text || '');
  if (ctx.measureText(t).width <= maxW) return t;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t.trimEnd()}…`;
}

/* A flat panel (width × height metres) whose face is drawn on a canvas.
   Returns the mesh; mesh.userData.redraw(fn) draws it again. */
export function canvasPanel(width, height, draw, { ppm = 600, transparent = true } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * ppm);
  canvas.height = Math.round(height * ppm);
  const ctx = canvas.getContext('2d');
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  const redraw = (fn = draw) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = 'left'; /* start every redraw from a clean slate */
    ctx.textBaseline = 'alphabetic';
    ctx.letterSpacing = '0px';
    fn(ctx, canvas.width, canvas.height);
    tex.needsUpdate = true;
  };
  redraw();
  mesh.userData.redraw = redraw;
  mesh.userData.ctx = ctx;
  return mesh;
}

export function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Image failed: ${url}`));
    img.src = url;
  });
}

/* ---------- motion ---------- */
export const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const ease = {
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
  out: (t) => 1 - (1 - t) ** 3,
};
const tweens = new Set();
/* tween(seconds, (e, t) => {...}) → Promise. e = eased 0..1. Reduced motion: jumps to the end. */
export function tween(dur, update, easing = ease.inOut) {
  return new Promise((resolve) => {
    if (REDUCED || dur <= 0) { update(1, 1); resolve(); return; }
    tweens.add({ t: 0, dur, update, easing, resolve });
  });
}
export function stepTweens(dt) {
  for (const tw of tweens) {
    tw.t = Math.min(1, tw.t + dt / tw.dur);
    tw.update(tw.easing(tw.t), tw.t);
    if (tw.t >= 1) { tweens.delete(tw); tw.resolve(); }
  }
}

/* ---------- textures ---------- */
export function textureFrom(source) {
  const t = new THREE.Texture(source);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/* An image as one texture, shrunk if a side is longer than `max` px
   (headsets have texture size limits and little memory). */
export function imageTexture(img, max = 2048) {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const s = Math.min(1, max / w, max / h);
  if (s === 1) return textureFrom(img);
  const c = document.createElement('canvas');
  c.width = Math.round(w * s);
  c.height = Math.round(h * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return textureFrom(c);
}

/* A long page cut into horizontal strips (each ≤ tileH px tall, ≤ maxW wide),
   so a 7000 px tall screenshot works everywhere. Returns [{ texture, h }] with
   h as a share of the page height. */
export function pageTiles(img, maxW = 1280, tileH = 2048) {
  const s = Math.min(1, maxW / img.naturalWidth);
  const W = Math.round(img.naturalWidth * s);
  const H = Math.round(img.naturalHeight * s);
  const tiles = [];
  for (let y = 0; y < H; y += tileH) {
    const th = Math.min(tileH, H - y);
    const c = document.createElement('canvas');
    c.width = W;
    c.height = th;
    c.getContext('2d').drawImage(img, 0, y / s, img.naturalWidth, th / s, 0, 0, W, th);
    tiles.push({ texture: textureFrom(c), h: th / H });
  }
  return tiles;
}
