/* ==========================================================================
   device3d.js — pick the Preview's device up and hold it.

   The screen in the Preview becomes a real 3D object you can hold, turn and
   look at from every side, showing the same screen:
     apps → phone · websites → laptop (the lid opens as it reaches you) ·
     systems / games → tablet · branding / art → a framed print.
   VR: squeeze the grip while pointing at the Preview screen → it flies into
   that hand; turn your wrist to inspect it; stick ← → on that hand flips
   screens; let go of the grip → it flies back.
   Laptop: "Hold it" → it floats in front of you; drag to turn it,
   ↑ ↓ flips screens, "Put it back" / Esc returns it.
   Built in code (no downloads) so it stays light on a Quest.
   ========================================================================== */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeHit, removeHits } from './hits.js';
import { C, FONTS, canvasPanel, ease, roundRect, tween } from './ui.js';

const body = () => new THREE.MeshStandardMaterial({ color: '#1d1a17', metalness: 0.45, roughness: 0.38 });
const kindFor = (p) => ({ apps: 'phone', web: 'laptop', systems: 'tablet', games: 'tablet' }[p.section] || 'print');

/* show the top of the image, filling the screen */
function coverTex(src, screenAr) {
  const t = src.clone();
  t.needsUpdate = true;
  const img = src.image;
  const ar = (img.naturalWidth || img.width) / (img.naturalHeight || img.height);
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  if (ar < screenAr) { const r = ar / screenAr; t.repeat.set(1, r); t.offset.set(0, 1 - r); }
  else { const r = screenAr / ar; t.repeat.set(r, 1); t.offset.set((1 - r) / 2, 0); }
  return t;
}
function screenMesh(w, h) {
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }));
}

/* ---------- the devices (metres, real sizes) ---------- */
function phone() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new RoundedBoxGeometry(0.078, 0.162, 0.009, 4, 0.011), body()));
  const cam = new THREE.Mesh(new RoundedBoxGeometry(0.032, 0.032, 0.004, 3, 0.007), body());
  cam.position.set(-0.016, 0.056, -0.0055);
  g.add(cam);
  const screen = screenMesh(0.071, 0.154);
  screen.position.z = 0.0047;
  g.add(screen);
  return { g, screen, ar: 0.071 / 0.154, hand: { p: [0, 0.05, -0.08], r: -Math.PI / 4 } };
}
function laptop() {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.014, 0.22, 3, 0.005), body());
  base.position.y = 0.007;
  g.add(base);
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(0.27, 0.1), new THREE.MeshStandardMaterial({ color: '#0f0d0c', roughness: 0.9 }));
  deck.rotation.x = -Math.PI / 2;
  deck.position.set(0, 0.0142, -0.03);
  g.add(deck);
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.06), new THREE.MeshStandardMaterial({ color: '#2a2622', roughness: 0.6 }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.0142, 0.06);
  g.add(pad);
  const hinge = new THREE.Group(); /* the lid turns around the back edge */
  hinge.position.set(0, 0.014, -0.108);
  g.add(hinge);
  const lid = new THREE.Mesh(new RoundedBoxGeometry(0.32, 0.21, 0.006, 3, 0.005), body());
  lid.position.y = 0.105;
  hinge.add(lid);
  const screen = screenMesh(0.296, 0.185);
  screen.position.set(0, 0.105, 0.0032);
  hinge.add(screen);
  hinge.rotation.x = Math.PI / 2; /* closed; opens when it reaches you */
  return { g, screen, ar: 0.296 / 0.185, hinge, hand: { p: [0, 0.03, -0.17], r: 0 } };
}
function tablet() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new RoundedBoxGeometry(0.25, 0.17, 0.008, 4, 0.01), body()));
  const screen = screenMesh(0.234, 0.154);
  screen.position.z = 0.0042;
  g.add(screen);
  return { g, screen, ar: 0.234 / 0.154, hand: { p: [0, 0.07, -0.13], r: -Math.PI / 4 } };
}
function print(srcAr) {
  const g = new THREE.Group();
  const w = srcAr >= 1 ? 0.26 : 0.26 * srcAr;
  const h = w / srcAr;
  g.add(new THREE.Mesh(new THREE.BoxGeometry(w + 0.024, h + 0.024, 0.014), new THREE.MeshStandardMaterial({ color: '#0e0c0b', roughness: 0.7 })));
  const screen = screenMesh(w, h);
  screen.position.z = 0.0072;
  g.add(screen);
  return { g, screen, ar: w / h, hand: { p: [0, 0.08, -0.14], r: -Math.PI / 5 } };
}

/* ---------- holding ---------- */
export function createHolder({ scene, camera, preview, onChange, isXR = () => false }) {
  let held = null; /* { d, kind, grip, from, t, back } */
  const tmpP = new THREE.Vector3();
  const tmpQ = new THREE.Quaternion();
  const tmpS = new THREE.Vector3();
  const spin = new THREE.Euler(0.25, -0.5, 0, 'YXZ'); /* laptop: how you turned it */

  /* "Hold it" button: the device floats in front of you (not stuck to your
     face: it stays where it appeared, an arm's length away, bigger), with a
     hint that it turns and a "Put it back" pill under it */
  const ctrl = new THREE.Group();
  ctrl.visible = false;
  scene.add(ctrl);
  let hintText = '';
  const hint = canvasPanel(0.2, 0.028, (ctx, w, h) => {
    ctx.fillStyle = 'rgba(19, 17, 15, 0.9)';
    roundRect(ctx, 2, 2, w - 4, h - 4, (h - 4) / 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(242, 234, 220, 0.3)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = C.text;
    ctx.font = `600 ${Math.round(h * 0.4)}px ${FONTS.body}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hintText, w / 2, h / 2 + 2);
  }, { ppm: 3000 });
  hint.position.x = -0.06;
  ctrl.add(hint);
  let backHover = false;
  const backPill = canvasPanel(0.11, 0.028, (ctx, w, h) => {
    ctx.fillStyle = backHover ? C.text : C.pink;
    roundRect(ctx, 2, 2, w - 4, h - 4, (h - 4) / 2);
    ctx.fill();
    ctx.fillStyle = C.bg;
    ctx.font = `600 ${Math.round(h * 0.4)}px ${FONTS.body}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Put it back', w / 2, h / 2 + 2);
  }, { ppm: 3000 });
  backPill.position.x = 0.105;
  ctrl.add(backPill);
  makeHit(backPill, { onSelect: () => api.release(), onHover: (on) => { backHover = on; backPill.userData.redraw(); } });

  function build(project, tex) {
    const kind = kindFor(project);
    const img = tex?.image;
    const srcAr = img ? (img.naturalWidth || img.width) / (img.naturalHeight || img.height) : 1;
    const d = kind === 'phone' ? phone() : kind === 'laptop' ? laptop() : kind === 'tablet' ? tablet() : print(srcAr);
    if (tex) { d.screen.material.map = coverTex(tex, d.ar); d.screen.material.needsUpdate = true; }
    /* laptop: drag the device to turn it */
    let last = null;
    d.g.traverse((o) => {
      if (!o.isMesh) return;
      makeHit(o, {
        onDragStart: (i) => { if (held?.grip) return false; last = null; return true; },
        onDrag: (ray) => {
          const yaw = Math.atan2(ray.direction.x, -ray.direction.z);
          const pitch = Math.asin(THREE.MathUtils.clamp(ray.direction.y, -1, 1));
          if (last) { spin.y += (yaw - last[0]) * 5; spin.x = THREE.MathUtils.clamp(spin.x - (pitch - last[1]) * 5, -1.3, 1.3); }
          last = [yaw, pitch];
        },
        onDragEnd: () => { last = null; },
      });
    });
    return { ...d, kind };
  }

  /* where it should be right now (world) */
  function targetPose(pos, quat) {
    if (held.grip) {
      held.grip.updateMatrixWorld(true);
      const local = new THREE.Matrix4().compose(new THREE.Vector3(...held.d.hand.p), new THREE.Quaternion().setFromEuler(new THREE.Euler(held.d.hand.r, 0, 0)), new THREE.Vector3(1, 1, 1));
      new THREE.Matrix4().multiplyMatrices(held.grip.matrixWorld, local).decompose(pos, quat, tmpS);
    } else {
      pos.copy(held.anchor.p);
      quat.copy(held.anchor.q).multiply(new THREE.Quaternion().setFromEuler(spin));
    }
  }

  const api = {
    get held() { return !!held; },
    get grip() { return held?.grip || null; },
    /* grip = a controller grip (VR) or null (laptop) */
    pickUp(grip) {
      const p = preview.project;
      if (!p || held) return false;
      const d = build(p, preview.texture);
      preview.screenMesh.updateMatrixWorld(true);
      const from = { p: new THREE.Vector3(), q: new THREE.Quaternion(), s: 0.001 };
      preview.screenMesh.matrixWorld.decompose(from.p, from.q, tmpS);
      d.g.position.copy(from.p);
      d.g.quaternion.copy(from.q);
      scene.add(d.g);
      spin.set(0.25, d.kind === 'laptop' ? -0.35 : -0.5, 0);
      held = { d, grip, from, t: 0, back: false, size: 1 };
      if (!grip) {
        /* a fixed spot in front of you, at arm's length (further for a laptop) */
        camera.updateMatrixWorld(true);
        const eye = camera.getWorldPosition(new THREE.Vector3());
        const dir = camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize();
        const lap = d.kind === 'laptop';
        const yaw = Math.atan2(-dir.x, -dir.z);
        held.anchor = {
          p: eye.clone().addScaledVector(dir, lap ? 1.0 : 0.85).add(new THREE.Vector3(0, lap ? -0.2 : -0.05, 0)),
          q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0)),
        };
        held.size = lap ? 1.5 : 2.0;
        /* the hint + Put it back, under the device, facing you */
        hintText = isXR() ? '↻  Trigger + move to turn it' : '↻  Drag to turn it around';
        hint.userData.redraw();
        ctrl.position.copy(held.anchor.p).add(new THREE.Vector3(0, lap ? -0.1 : -0.25, 0));
        ctrl.quaternion.copy(held.anchor.q);
        ctrl.scale.setScalar(1.9);
      }
      if (d.hinge) tween(0.9, (e) => { d.hinge.rotation.x = Math.PI / 2 - (Math.PI / 2 + 0.28) * e; }, ease.out);
      onChange?.(true);
      return true;
    },
    release() {
      if (!held || held.back) return;
      held.back = true;
      held.t = 0;
      held.start = { p: held.d.g.position.clone(), q: held.d.g.quaternion.clone(), s: held.d.g.scale.x };
      ctrl.visible = false;
      if (held.d.hinge) tween(0.35, (e) => { held && (held.d.hinge.rotation.x = -0.28 + (Math.PI / 2 + 0.28) * e); });
    },
    /* the Preview changed screen → show the same one */
    refresh() {
      if (!held || !preview.texture) return;
      const m = held.d.screen.material;
      m.map?.dispose();
      m.map = coverTex(preview.texture, held.d.ar);
      m.needsUpdate = true;
    },
    update(dt) {
      if (!held) return;
      const g = held.d.g;
      if (held.back) {
        held.t = Math.min(1, held.t + dt / 0.4);
        const e = ease.inOut(held.t);
        preview.screenMesh.updateMatrixWorld(true);
        preview.screenMesh.matrixWorld.decompose(tmpP, tmpQ, tmpS);
        g.position.lerpVectors(held.start.p, tmpP, e);
        g.quaternion.slerpQuaternions(held.start.q, tmpQ, e);
        g.scale.setScalar(held.start.s + (0.4 - held.start.s) * e);
        if (held.t >= 1) {
          scene.remove(g);
          removeHits(g);
          g.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } });
          held = null;
          onChange?.(false);
        }
        return;
      }
      targetPose(tmpP, tmpQ);
      if (held.t < 1) {
        held.t = Math.min(1, held.t + dt / 0.45);
        const e = ease.out(held.t);
        g.position.lerpVectors(held.from.p, tmpP, e);
        g.quaternion.slerpQuaternions(held.from.q, tmpQ, e);
        g.scale.setScalar(1 + (held.size - 1) * e);
        /* once it has arrived: a little turn back and forth, so you see it turns */
        if (held.t >= 1 && !held.grip) {
          const y0 = spin.y;
          tween(1.4, (k) => { if (held && !held.back) spin.y = y0 + Math.sin(k * Math.PI * 2) * 0.5; }, (x) => x);
        }
      } else {
        g.position.copy(tmpP);
        g.quaternion.copy(tmpQ);
      }
      if (!held.grip) ctrl.visible = held.t >= 1;
    },
  };
  return api;
}
