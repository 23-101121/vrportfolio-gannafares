/* ==========================================================================
   layersPanel.js — the Layers panel floating on your left, like Figma's.
   Sections fold open/closed, projects jump the canvas to that frame, the
   current one is marked. Point + wheel / thumbstick scrolls a long list.
   ========================================================================== */
import { makeHit } from './hits.js';
import { C, FONTS, canvasPanel, fitText, roundRect } from './ui.js';

export function createLayersPanel({ sections, onPick, onSection, onContact }) {
  const W = 0.56;
  const H = 1.24;
  const PPM = 1300;
  const HEAD = 132;
  const ROW = 74;
  const open = new Set(sections.length ? [sections[0].id] : []);
  let rows = [];
  let current = null;
  let hoverRow = -1;
  let scroll = 0;

  const build = () => {
    rows = [];
    for (const s of sections) {
      rows.push({ section: s });
      if (open.has(s.id)) s.frames.forEach((f) => rows.push({ project: f.project }));
    }
    rows.push({ contact: true });
  };
  const maxScroll = () => Math.max(0, HEAD + rows.length * ROW + 30 - H * PPM);

  const panel = canvasPanel(W, H, () => {}, { ppm: PPM });
  function draw() {
    build();
    scroll = Math.min(scroll, maxScroll());
    panel.userData.redraw((ctx, w, h) => {
      ctx.fillStyle = C.surface;
      roundRect(ctx, 0, 0, w, h, 34);
      ctx.fill();
      ctx.strokeStyle = C.lineStrong;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.save();
      roundRect(ctx, 0, HEAD - 10, w, h - HEAD + 10, 0);
      ctx.clip();
      rows.forEach((r, i) => {
        const y = HEAD + i * ROW - scroll;
        if (y < HEAD - ROW || y > h) return;
        const mid = y + ROW / 2;
        const isCur = r.project && r.project === current;
        if (i === hoverRow) { ctx.fillStyle = 'rgba(242, 234, 220, 0.07)'; roundRect(ctx, 14, y + 3, w - 28, ROW - 6, 10); ctx.fill(); }
        ctx.textBaseline = 'middle';
        if (r.section) {
          ctx.fillStyle = C.pink;
          ctx.font = `700 40px ${FONTS.body}`;
          ctx.fillText(open.has(r.section.id) ? '▾' : '▸', 30, mid);
          ctx.fillText('#', 62, mid);
          ctx.fillStyle = C.text;
          ctx.fillText(r.section.title, 96, mid);
          ctx.fillStyle = C.muted;
          ctx.textAlign = 'right';
          ctx.font = `500 34px ${FONTS.body}`;
          ctx.fillText(String(r.section.frames.length), w - 34, mid);
          ctx.textAlign = 'left';
        } else if (r.contact) {
          ctx.fillStyle = C.text;
          ctx.font = `700 40px ${FONTS.body}`;
          ctx.fillText('Contact', 62, mid);
        } else {
          if (isCur) { ctx.fillStyle = C.pink; ctx.beginPath(); ctx.arc(80, mid, 7, 0, Math.PI * 2); ctx.fill(); }
          ctx.fillStyle = isCur ? C.pink : C.text;
          ctx.font = `${isCur ? 700 : 500} 37px ${FONTS.body}`;
          ctx.fillText(fitText(ctx, r.project.title, w - 140), 98, mid);
        }
      });
      ctx.restore();
      ctx.fillStyle = C.muted;
      ctx.font = `700 28px ${FONTS.body}`;
      ctx.letterSpacing = '6px';
      ctx.textBaseline = 'middle';
      ctx.fillText('LAYERS', 34, 66);
      ctx.letterSpacing = '0px';
      ctx.fillStyle = C.line;
      ctx.fillRect(24, HEAD - 14, w - 48, 2);
      if (maxScroll() > 0) {
        const track = h - HEAD - 30;
        const th = Math.max(60, (track * (h - HEAD)) / (h - HEAD + maxScroll()));
        ctx.fillStyle = C.lineStrong;
        roundRect(ctx, w - 14, HEAD + (track - th) * (scroll / maxScroll()), 6, th, 3);
        ctx.fill();
      }
    });
  }
  const rowAt = (i) => (i?.uv ? Math.floor(((1 - i.uv.y) * H * PPM - HEAD + scroll) / ROW) : -1);
  makeHit(panel, {
    onPoint: (i) => { const r = rowAt(i); if (r !== hoverRow) { hoverRow = r; draw(); } },
    onHover: (on) => { if (!on && hoverRow !== -1) { hoverRow = -1; draw(); } },
    onScroll: (a) => { scroll = Math.max(0, Math.min(maxScroll(), scroll + a * 90)); draw(); },
    onSelect: (i) => {
      const r = rows[rowAt(i)];
      if (!r) return;
      if (r.section) {
        if (open.has(r.section.id)) open.delete(r.section.id); else open.add(r.section.id);
        onSection(r.section.id);
        draw();
      } else if (r.contact) onContact();
      else onPick(r.project);
    },
  });
  draw();

  return {
    mesh: panel,
    setCurrent(project) {
      current = project;
      const s = sections.find((x) => x.frames.some((f) => f.project === project));
      if (s) open.add(s.id);
      build();
      /* keep the current row in view */
      const i = rows.findIndex((r) => r.project === project);
      if (i >= 0) {
        const y = HEAD + i * ROW;
        if (y - scroll > H * PPM - ROW * 2) scroll = y - H * PPM + ROW * 3;
        if (y - scroll < HEAD) scroll = Math.max(0, y - HEAD - ROW);
      }
      draw();
    },
  };
}
