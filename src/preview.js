/* ==========================================================================
   preview.js — the Preview panel on your right (like Figma's prototype view):
   the selected project's real screens on the device they were made for —
   a phone for apps, a browser window for websites, a plain screen for the
   rest. Long screens scroll inside (wheel / thumbstick while pointing).
   ◀ ▶ change screen · ⤢ Open in space · also shows the contact card.
   Tabs like Figma's right panel: Prototype (the screens) · Inspect (overview,
   role, tools, collaborators, tags, live site). "Hold it" / grip on the
   screen picks the device up (device3d.js).
   ========================================================================== */
import * as THREE from 'three';
import { PERSON } from './data.js';
import { makeHit } from './hits.js';
import { C, FONTS, canvasPanel, ease, fitText, imageTexture, loadImage, roundRect, tween, wrapLines } from './ui.js';

export const W = 0.94; /* wide enough that the button names fit */
const H = 1.3;
const AREA_W = 0.68; /* the space the device can use */
const AREA_H = 0.6;
const AREA_Y = -0.06;
const TABS_Y = 0.3;

function pill(label, w, onSelect, accent = false, h = 0.1) {
  let hover = false;
  const m = canvasPanel(w, h, (ctx, cw, ch) => {
    const fill = hover ? (accent ? C.text : C.pink) : accent ? C.pink : 'rgba(242, 234, 220, 0.08)';
    ctx.fillStyle = fill;
    roundRect(ctx, 2, 2, cw - 4, ch - 4, (ch - 4) / 2);
    ctx.fill();
    if (!hover && !accent) { ctx.strokeStyle = C.lineStrong; ctx.lineWidth = 3; ctx.stroke(); }
    ctx.fillStyle = hover || accent ? C.bg : C.text;
    let fs = Math.round(ch * 0.38);
    ctx.font = `600 ${fs}px ${FONTS.body}`;
    while (fs > 10 && ctx.measureText(label).width > cw - ch * 0.9) { fs -= 2; ctx.font = `600 ${fs}px ${FONTS.body}`; }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cw / 2, ch / 2 + 2);
  }, { ppm: 700 });
  makeHit(m, { onSelect, onHover: (on) => { hover = on; m.userData.redraw(); } });
  return m;
}

export function createPreview({ onOpenInSpace, onStep, onHold, onScreen, onVideo }) {
  const group = new THREE.Group();
  const bg = canvasPanel(W, H, (ctx, w, h) => {
    ctx.fillStyle = C.surface;
    roundRect(ctx, 0, 0, w, h, 34);
    ctx.fill();
    ctx.strokeStyle = C.lineStrong;
    ctx.lineWidth = 3;
    ctx.stroke();
  }, { ppm: 300 });
  bg.position.z = -0.004;
  group.add(bg);

  const header = canvasPanel(W - 0.08, 0.26, () => {}, { ppm: 1100 });
  header.position.set(0, H / 2 - 0.17, 0);
  group.add(header);
  const footer = canvasPanel(W - 0.08, 0.09, () => {}, { ppm: 1100 });
  footer.position.set(0, -H / 2 + 0.24, 0);
  group.add(footer);

  /* device: bezel (phone) or bar (browser) + the screen */
  const device = new THREE.Group();
  device.position.y = AREA_Y;
  device.visible = false; /* nothing to show until a project is picked (no white square) */
  group.add(device);
  const bezel = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#0b0a09' }));
  bezel.position.z = 0.001;
  device.add(bezel);
  const bar = canvasPanel(1, 0.04, (ctx, w, h) => {
    ctx.fillStyle = C.surface2;
    ctx.fillRect(0, 0, w, h);
    ['#ff5f57', '#febc2e', '#28c840'].forEach((c, i) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(h * 0.6 + i * h * 0.55, h / 2, h * 0.16, 0, Math.PI * 2); ctx.fill(); });
  }, { ppm: 1500 });
  bar.position.z = 0.003;
  device.add(bar);
  const screenMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), screenMat);
  screen.position.z = 0.004;
  device.add(screen);
  const track = new THREE.Mesh(new THREE.PlaneGeometry(0.006, 1), new THREE.MeshBasicMaterial({ color: '#3a332c' }));
  const thumb = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 1), new THREE.MeshBasicMaterial({ color: C.pink }));
  device.add(track, thumb);
  const contactCard = canvasPanel(AREA_W, AREA_H, (ctx, w, h) => {
    const lines = [['Email', PERSON.email], ['Website', PERSON.website], ['Behance', PERSON.behance], ['LinkedIn', PERSON.linkedin], ['Instagram', PERSON.instagram]];
    ctx.textBaseline = 'alphabetic';
    lines.forEach(([k, v], i) => {
      const y = 90 + i * 118;
      ctx.fillStyle = C.pink;
      ctx.font = `600 26px ${FONTS.body}`;
      ctx.fillText(k.toUpperCase(), 10, y);
      ctx.fillStyle = C.text;
      ctx.font = `400 38px ${FONTS.body}`;
      ctx.fillText(fitText(ctx, v, w - 20), 10, y + 50);
    });
  }, { ppm: 1100 });
  contactCard.position.y = AREA_Y;
  contactCard.visible = false;
  group.add(contactCard);

  /* tabs: Prototype · Inspect, and Watch video + Hold it on the right */
  let tab = 'prototype';
  let tabHover = null;
  const TW = W - 0.08;
  const TPPM = 1100;
  const tabs = canvasPanel(TW, 0.07, () => {}, { ppm: TPPM });
  tabs.position.set(0, TABS_Y, 0);
  group.add(tabs);
  const tabZones = { prototype: [0, 190], inspect: [210, 380], video: [TW * TPPM - 230, TW * TPPM] };
  const hasVideo = () => !!state.project?.videos?.length;
  function drawTabs() {
    tabs.userData.redraw((ctx, w, h) => {
      ctx.textBaseline = 'middle';
      ctx.font = `600 28px ${FONTS.body}`;
      [['prototype', 'Prototype', 0], ['inspect', 'Inspect', 210]].forEach(([id, label, x]) => {
        const on = tab === id;
        ctx.fillStyle = on ? C.text : tabHover === id ? C.pink : C.muted;
        ctx.fillText(label, x, h / 2 - 4);
        if (on) { ctx.fillStyle = C.pink; ctx.fillRect(x, h - 8, ctx.measureText(label).width, 4); }
      });
      ctx.fillStyle = C.line;
      ctx.fillRect(0, h - 3, w - (hasVideo() ? 250 : 0), 2);
      if (!state.project) return;
      if (hasVideo()) {
        /* the walkthrough video opens on YouTube */
        const vh = tabHover === 'video';
        ctx.fillStyle = vh ? C.pink : 'rgba(240, 100, 60, 0.16)';
        roundRect(ctx, w - 230, 6, 230, h - 12, (h - 12) / 2);
        ctx.fill();
        ctx.fillStyle = vh ? C.bg : C.pink;
        ctx.font = `600 24px ${FONTS.body}`;
        ctx.textAlign = 'center';
        ctx.fillText('▶  Watch video', w - 115, h / 2 + 1);
        ctx.textAlign = 'left';
      }
    });
  }
  const tabAt = (i) => {
    const x = i.uv.x * TW * TPPM;
    return Object.keys(tabZones).find((k) => x >= tabZones[k][0] && x <= tabZones[k][1]) || null;
  };
  makeHit(tabs, {
    onPoint: (i) => { const t = tabAt(i); if (t !== tabHover) { tabHover = t; drawTabs(); } },
    onHover: (on) => { if (!on && tabHover) { tabHover = null; drawTabs(); } },
    onSelect: (i) => {
      const t = tabAt(i);
      if (t === 'video') { if (hasVideo()) onVideo?.(state.project.videos[0]); return; }
      if (t && t !== tab) setTab(t);
    },
  });

  /* Inspect: the project's details, like Figma's inspect panel */
  const inspect = canvasPanel(AREA_W, AREA_H, () => {}, { ppm: 1100 });
  inspect.position.y = AREA_Y;
  inspect.visible = false;
  group.add(inspect);
  function drawInspect() {
    const p = state.project;
    inspect.userData.redraw((ctx, w, h) => {
      if (!p) return;
      let y = 30;
      const label = (t) => {
        ctx.fillStyle = C.pink;
        ctx.font = `600 22px ${FONTS.body}`;
        ctx.letterSpacing = '4px';
        ctx.fillText(t, 0, y);
        ctx.letterSpacing = '0px';
        y += 40;
      };
      const chips = (items) => {
        ctx.font = `400 25px ${FONTS.body}`;
        let x = 0;
        for (const t of items) {
          const cw = ctx.measureText(t).width + 34;
          if (x + cw > w && x > 0) { x = 0; y += 50; }
          if (y > h - 10) return;
          ctx.strokeStyle = C.lineStrong;
          ctx.lineWidth = 2;
          roundRect(ctx, x + 1, y - 30, cw, 42, 21);
          ctx.stroke();
          ctx.fillStyle = C.soft;
          ctx.fillText(t, x + 17, y);
          x += cw + 10;
        }
        y += 62;
      };
      ctx.textBaseline = 'alphabetic';
      const text = p.overview || p.statement || p.summary;
      if (text) {
        label('OVERVIEW');
        ctx.fillStyle = C.soft;
        ctx.font = `400 27px ${FONTS.body}`;
        const lines = wrapLines(ctx, text, w, 6);
        lines.forEach((l) => { ctx.fillText(l, 0, y); y += 38; });
        y += 22;
      }
      const row = (k, v) => {
        if (!v || y > h - 20) return;
        ctx.fillStyle = C.muted;
        ctx.font = `600 22px ${FONTS.body}`;
        ctx.letterSpacing = '4px';
        ctx.fillText(k, 0, y);
        ctx.letterSpacing = '0px';
        ctx.fillStyle = C.text;
        ctx.font = `400 27px ${FONTS.body}`;
        ctx.fillText(fitText(ctx, v, w - 250), 250, y);
        y += 46;
      };
      row('ROLE', p.role);
      row('TYPE', [p.type, p.category].filter((x, i, a) => x && a.indexOf(x) === i).join('  ·  '));
      row('WITH', p.collaborators.join(', '));
      row('LIVE', p.liveUrl ? p.liveUrl.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '') : '');
      if (p.tools.length && y < h - 60) { y += 8; label('TOOLS'); chips(p.tools); }
      if (p.tags.length && y < h - 60) { label('TAGS'); chips(p.tags.slice(0, 8)); }
    });
  }
  function setTab(t) {
    tab = t;
    const insp = t === 'inspect' && !!state.project;
    inspect.visible = insp;
    device.visible = !insp && !!state.project;
    prev.visible = next.visible = footer.visible = !insp && !!state.project;
    drawTabs();
    if (insp) drawInspect();
  }

  /* ◀ ▶ on the right of the counter row; under it two big buttons side by
     side, same size: Hold it (light) and Open in space (orange) */
  const prev = pill('◀', 0.12, () => onStep(-1), false, 0.085);
  const next = pill('▶', 0.12, () => onStep(1), false, 0.085);
  const BIG_W = (W - 0.1) / 2;
  const hold = pill('Hold it', BIG_W, () => { if (state.project) onHold?.(); }, false, 0.12);
  const open = pill('⤢  Open in space', BIG_W, () => onOpenInSpace(), true, 0.12);
  prev.position.set(W / 2 - 0.2, -H / 2 + 0.24, 0.002);
  next.position.set(W / 2 - 0.07, -H / 2 + 0.24, 0.002);
  hold.position.set(-(BIG_W / 2 + 0.01), -H / 2 + 0.1, 0.002);
  open.position.set(BIG_W / 2 + 0.01, -H / 2 + 0.1, 0.002);
  group.add(prev, next, hold, open);

  const state = { project: null, index: 0, token: 0, long: false, frac: 1, scroll: 0, target: 0, tex: null, sw: 0, sh: 0 };

  function drawHeader(eyebrow, title, meta) {
    header.userData.redraw((ctx, w, h) => {
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = C.pink;
      ctx.font = `600 26px ${FONTS.body}`;
      ctx.letterSpacing = '5px';
      ctx.fillText(fitText(ctx, eyebrow.toUpperCase(), w), 0, 40);
      ctx.letterSpacing = '0px';
      ctx.fillStyle = C.text;
      ctx.font = `92px ${FONTS.display}`;
      const lines = wrapLines(ctx, title.toUpperCase(), w, 2);
      lines.forEach((l, i) => ctx.fillText(l, 0, 138 + i * 92));
      ctx.fillStyle = C.muted;
      ctx.font = `400 28px ${FONTS.body}`;
      ctx.fillText(fitText(ctx, meta, w), 0, 138 + lines.length * 92 - 22 + (lines.length > 1 ? 0 : 6));
    });
  }
  function drawFooter() {
    const p = state.project;
    footer.userData.redraw((ctx, w, h) => {
      if (!p) return;
      const img = p.images[state.index];
      ctx.textBaseline = 'middle';
      ctx.fillStyle = C.text;
      ctx.font = `600 30px ${FONTS.body}`;
      const n = `${String(state.index + 1).padStart(2, '0')} / ${String(p.images.length).padStart(2, '0')}`;
      ctx.fillText(n, 0, h / 2);
      const nw = ctx.measureText(`${n}   `).width;
      ctx.fillStyle = C.muted;
      ctx.font = `400 30px ${FONTS.body}`;
      ctx.fillText(fitText(ctx, img?.caption || (state.long ? 'Point here and scroll to read it all' : ''), w - nw - 0.3 * 1100), nw, h / 2); /* ◀ ▶ sit on the right */
    });
  }

  /* lay the device out for this image's shape */
  function fit(ar) {
    const p = state.project;
    const phone = p.section === 'apps'; /* websites and the rest stay in a browser / plain screen, long ones scroll */
    const browser = !phone && p.section === 'web';
    let sw;
    let sh;
    state.long = false;
    state.frac = 1;
    if (phone) {
      sh = AREA_H - 0.04;
      sw = sh * (9 / 19.5);
      if (ar > 9 / 19.5 + 0.03) { sw = Math.min(sw, sh * ar); sh = sw / ar; } /* shorter than a phone: show it whole */
      else if (ar < 9 / 19.5 - 0.03) { state.long = true; state.frac = ar / (sw / sh); }
    } else {
      const areaH = AREA_H - (browser ? 0.05 : 0);
      sw = AREA_W;
      sh = sw / ar;
      if (sh > areaH) {
        if (browser || ar < 0.8) { sh = browser ? Math.min(areaH, sw / 1.6 + 0.12) : areaH; state.long = true; state.frac = (sw / sh) > 0 ? ar / (sw / sh) : 1; }
        else { sh = areaH; sw = sh * ar; }
      }
    }
    state.sw = sw;
    state.sh = sh;
    screen.scale.set(sw, sh, 1);
    const pad = phone ? 0.016 : 0;
    bezel.visible = phone;
    bezel.scale.set(sw + pad * 2, sh + pad * 2, 1);
    bar.visible = browser;
    bar.scale.set(sw, 1, 1);
    bar.position.y = sh / 2 + 0.02;
    screen.position.y = browser ? -0.02 : 0;
    bezel.position.y = screen.position.y;
    track.visible = thumb.visible = state.long;
    track.scale.y = sh;
    track.position.set(sw / 2 + 0.03, screen.position.y, 0.004);
    thumb.position.x = track.position.x;
    thumb.scale.y = Math.max(0.05, sh * state.frac);
    if (state.tex) {
      state.tex.repeat.set(1, state.frac);
      state.tex.offset.set(0, 1 - state.frac);
    }
  }

  function showImage(i) {
    const p = state.project;
    if (!p?.images.length) return;
    const n = p.images.length;
    state.index = ((i % n) + n) % n;
    state.scroll = state.target = 0;
    drawFooter();
    const token = ++state.token;
    screen.visible = false;
    loadImage(p.images[state.index].src).then((img) => {
      if (token !== state.token) return;
      state.tex?.dispose();
      state.tex = imageTexture(img, 4096);
      screenMat.map = state.tex;
      screenMat.needsUpdate = true;
      fit(img.naturalWidth / img.naturalHeight);
      screen.visible = true;
      /* the new screen fades in and settles */
      screenMat.transparent = true;
      tween(0.35, (e) => { screenMat.opacity = e; device.scale.setScalar(0.96 + 0.04 * e); }, ease.out)
        .then(() => { screenMat.transparent = false; screenMat.opacity = 1; });
      drawFooter();
      onScreen?.();
    }).catch(() => {});
  }

  makeHit(screen, {
    grabbable: true, /* VR: squeeze the grip while pointing here to hold the device */
    onScroll: (a) => {
      if (!state.long) return;
      const perScreen = state.frac / (1 - state.frac);
      state.target = THREE.MathUtils.clamp(state.target + a * perScreen * 0.25, 0, 1);
    },
  });

  return {
    group,
    get project() { return state.project; },
    get index() { return state.index; },
    get texture() { return screen.visible ? state.tex : null; },
    screenMesh: screen,
    show(project) {
      state.project = project;
      contactCard.visible = false;
      open.visible = hold.visible = true;
      drawHeader(project.category || project.type || 'Project', project.title, [project.type, project.year].filter(Boolean).join('  ·  '));
      setTab(tab);
      showImage(0);
    },
    showContact() {
      state.project = null;
      state.token += 1;
      device.visible = false;
      inspect.visible = false;
      footer.visible = true;
      contactCard.visible = true;
      prev.visible = next.visible = open.visible = hold.visible = false;
      drawTabs();
      drawHeader('Contact', "Let's talk", `${PERSON.name}  ·  ${PERSON.location}`);
      footer.userData.redraw(() => {});
    },
    step(dir) { if (state.project) showImage(state.index + dir); },
    update(dt) {
      if (!state.long || !state.tex) return;
      state.scroll += (state.target - state.scroll) * (1 - Math.exp(-dt * 10));
      state.tex.offset.y = (1 - state.frac) * (1 - state.scroll);
      const travel = state.sh - thumb.scale.y;
      thumb.position.y = screen.position.y + travel / 2 - travel * state.scroll;
    },
  };
}
