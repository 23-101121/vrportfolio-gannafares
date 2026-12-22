# Ganna Fares — Portfolio in VR

A VR version of Ganna's portfolio (the website is gannafares.com, source in
`../porftoliofinal`). University assignment: "make your portfolio for a VR device".
Target headset: **Meta Quest 3S** (course "XR Museum Development Guide").
It's a **WebXR website** (Enter VR in the headset browser) that also works on a
normal screen (drag to look, click to open, wheel to scroll).

## Run
- `npm start` → https://localhost:5195 (self-signed cert: Advanced → Proceed).
  Port 5190 is taken by another copy of the website's dev server, hence 5195.
- On a headset on the same Wi-Fi: open https://<PC's IP>:5195 in the headset browser.
  WebXR only works over https; that's why `@vitejs/plugin-basic-ssl` is used.
- `npm run build` → `dist/` (relative paths, can go in any folder/subdomain).

## Concept (agreed with Ganna, 2026-12-14): "The Infinite Canvas", VR first
A floating Figma-like workspace around the viewer (inspired by Figma on a headset):
Layers panel (left) · Canvas window (centre, sections + one frame per real
project, real covers, Figma selection outline/handles/size pill) · Preview
panel (right: selected project's real screens on its device, long screens
scroll inside) · toolbar below · title bar above. Intro first: real covers fly
in around "GANNA Fares" + ENTER THE CANVAS. "Open in space" turns the
selected project into room-sized pages (websites rise out of the floor as you
scroll; other kinds stand in a row). The viewer never moves (comfort).
Stage plan: 1 = this workspace (built) · 2 = per-kind "open in space"
behaviours (systems/games/branding/art), About (needs real About text from the
website), passthrough on Quest 3 · 3 = video (needs .mp4), seated/comfort
options, polish. Laptop is only the fallback; design for the headset.

## Stack / files
- Vite 5 + three.js 0.170 (no React). Everything is a canvas-drawn panel (ui.js canvasPanel).
- `main.js` renderer, room floor, pointers (mouse + XR controllers: click,
  drag, scroll), actions, keyboard, recenter, loop.
- `workspace.js` intro + panel layout around the head (root group) + toolbar.
- `canvasWindow.js` sections/frames, pan (drag) + zoom (wheel/thumbstick) with clipping planes.
- `layersPanel.js`, `preview.js`, `stage.js` (open in space), `data.js`
  (Supabase + section rules copied from the website's deviceFor), `hits.js`
  (pointable things: onSelect/onHover/onPoint/onDrag*/onScroll/test), `ui.js`
  (colours = website tokens, fonts, tweens, textures, page tiles).
- Gotcha: canvasPanel redraws reset textAlign/baseline/letterSpacing (state leaked before).
- Gotcha: floor uses depthWrite:false + renderOrder -2 or it hides things.
- VR controls: trigger/pinch select · hold trigger + move on canvas = pan ·
  thumbstick up/down over something = scroll/zoom it · left/right = snap turn
  (next page when open in space) · B/Y back · grip = recenter workspace.

## Guide requirements, added INSIDE the workspace concept (2026-12-15)
Ganna rejected a walkable "rooms" version ("u changed the concept") — keep the
floating workspace; add features into it, never replace the layout.
- `menu.js` menu (toolbar "Menu" replaced Recenter, B/Y, M key): Help,
  Settings (snap 30/45, seated mode lift, sound), Replay the tour, Recenter,
  Exit VR (XR only). Drag top bar to move. Settings in localStorage `vr-settings`.
- `tour.js` first-time Figma-style tooltip tour (4 cards next to canvas, layers,
  preview, toolbar); done flag `vr-tour-done`.
- Preview tabs: Prototype · Inspect (overview, role, type, collaborators, live,
  tools, tags from Supabase) + "Hold it".
- `device3d.js` hold the Preview's device: built-in-code phone (apps), laptop
  with opening lid (web), tablet (systems/games), framed print (brand/art).
  VR: grip while pointing at the Preview screen → into that hand, stick ←→
  flips screens, release grip → flies back. Laptop: H / Hold it, drag to
  turn, ↑↓ screens, Esc / "Put it back". Her own 3D models (.glb) come later.
- Open in space: floor + trigger/click = teleport closer (radius 5, fade blink,
  Figma selection-square marker); Back returns you to your spot first.
- `feedback.js` click sounds (WebAudio, no files) + controller haptics.
- Safety dialog (#safety in index.html) intercepts the Enter VR click first.
- Hemisphere + directional light (for the 3D devices); floor has faint dot grid.
- pointer: onDragStart may return false → the press still counts as a click.
- VR-first pass: panels 15% closer in a headset (Settings → Panels Near/Far,
  ws.setDistance); visionOS-style bars under Layers + Preview to drag them
  around you (Menu → Reset the layout); hand tracking (XRHandModelFactory,
  pinch = select); MIXED REALITY button (ARButton → passthrough, no
  background/fog/floor); fading laser, constant-size ring cursor, tiny haptic
  tick when the laser lands on something pressable.
- Intro (workspace.js) = the website's intro step "4 WIDE": 28 rounded 16:10
  cover cards (cover-fit top, thin edge, soft shadow; textures shared with
  the canvas) fly in onto one wall that starts tilted and flattens to face you
  straight (Ganna asked for straight), rows drift + wrap; "DIFFERENT SCREENS. /
  ONE designer." over a dark pool, name · roles, ENTER THE CANVAS; the wall
  folds down into the canvas window on enter.
- Motion: `gallery.js` = the website's Dome gallery ("Spin the archive",
  DomeGallery.jsx) around the workspace: covers on the inside of a sphere
  (R 8.5 m, rings at -6/14/34/54°, 14 per ring, alternate rings shifted),
  dimmed 0.72, rounded, cut at the floor; slow auto spin (Settings → Gallery
  spin), hold trigger on a frame + move = spin with inertia; hover = bright +
  bigger + caption pill; click = select. Hidden in mixed reality. It replaced
  floating covers (ambient.js, deleted) which Ganna said looked random.
  Tiles sit at 28% opacity (OPACITY in gallery.js) so they don't distract;
  a hovered tile goes to full. Main windows (Canvas, Layers, Preview, title)
  are scaled 1.2 (SIZE in workspace.js), toolbar 1.15; side windows at
  flat beside the canvas in the same wall, facing straight
  (Ganna didn't want them angled), scaled 1.65 (SIDE); their bar slides them
  flat; desktop camera z 0.95 so it all fits on a laptop.
  Canvas window is 2.3 × 1.48 (before SIZE); on load it tries 1–3 rows per
  section and 2–4 sections per line and keeps the layout that shows frames
  biggest. Frame names are 0.26 tall, white.
  Panels float a few mm; buttons dip when pressed; Preview screens fade in;
  menu pops open. No decorative shapes (Ganna dislikes them); the hand emoji
  was removed on request, other icons (☰ ⤢ ◀ ▶) stay.

## Data and keys (important)
- Same Supabase project as the website (ref zzogqvhegulklqdbjeab, bucket `projects`).
- `.env` holds ONLY the public `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`
  (copied from the website). Never put the secret/service key in this project.
- New projects are added through the website's upload script
  (`npm run images -- <slug>` in ../porftoliofinal); they appear here automatically.

## Working with Ganna
- Commit/push only when she asks. Never add a "Co-Authored-By: Claude" line.
- Don't invent personal facts; personal details are in `src/data.js` (from the
  website's resume data).
- Design taste: dark warm palette (#13110f bg, #f0643c accent, Anton + Playfair
  italic + Inter). Dislikes decorative shapes, things moving over text, and
  dimming on hover (the dim while a project is open is the only exception so far;
  ask if unsure).
- She prefers being shown the result; explain in plain words, not code terms.

## Not done yet / ideas
- Test on the real headset once she knows which one (panel distances/angles in workspace.js may need tuning).
- Not in git yet (`git init` only if she asks). No deploy yet; could go on a
  subdomain like vr.gannafares.com (Namecheap) — needs https, which Namecheap has.

## 2026-12-21 changes
- Canvas window SIZE 1.38; Layers/Preview flat in the same wall (SIDE 1.4). Laptop camera z 0.45.
- Canvas opens zoomed in (canvas.home(): first line of sections fills the height,
  starts at the left); Zoom to fit still shows everything.
- Gallery only shows BEHIND you (fades in past 100°, full from 125° from the
  canvas direction). Picking a frame there: it lifts off towards you, a blink
  turns you back to the workspace, the picture flies onto the canvas which
  zooms to it (actions.pickFromGallery). Laptop look-around is no longer clamped.
- The help line is now a tip at the top that hides after 8 s, or with ✕ / Esc.
- VR / MR buttons hide when the browser can't do them (laptop), and are smaller.
- Click a section on the canvas (its box or its title) → zoom to fit that section (focusBox); its outline brightens on hover.
- Layers text is bigger and white (rows 74 px, titles 37–40 px at 1300 ppm).
- Links out: Preview shows "▶ Watch video" when a project has videos (video_url + videos
  from Supabase, same as the website); toolbar "gannafares.com ↗" and Menu → My website.
  actions.openLink opens a new tab and ends the VR session (a fallback "Open the link"
  button shows if the tab is blocked).
- Background music: src/music.js plays public/music.mp3 (loop, volume 0.22) from Enter;
  Menu → Settings → Music; stops when the tab is hidden. No file → silent.
- public/music.mp3 = "Ambient Cinematic Background Music" (2:43), taken from a YouTube download Ganna supplied (she checked it's free to use); 128 kbps, 2 s fade in / 3 s fade out so the loop is smooth.

## Comfort pass (Dec 2026)
- Intro sits further (z -1, scale 1.15). Toolbar at y -1.24, z -1.98, tilted; XR menu 0.95 m.
- Canvas has its own bar: drag moves it up/down only (title + toolbar follow).
- Gallery: on the left/right only past the panels (70°+) (SIDE 0.85), full behind; OPACITY 0.42, DIM 0.9.
- Preview panel W 0.94; "Hold it" + "Open in space" share the bottom row (pill text shrinks to fit).
- Held device floats 0.85–1 m away, world-fixed, with a "turn it" hint + small wiggle.
- Open in space shows a "✕ Close" pill up-right (VR + laptop).
