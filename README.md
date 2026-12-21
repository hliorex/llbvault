# LawVault V10 — LLB Class Knowledge Library (main release)

V10 is the main-site release of LawVault. It keeps the real-time 3D
grand law library modelled in Blender (V9), the HD rendering and
gentle proportional scrolling fixes from V9.1 beta, and rebuilds the
experience around an editorial "instrument" grammar inspired by a
reference site the owner supplied: one continuous pinned world, a
single hero object, subject-matter preloader, typography as material,
chapters you operate, a horizontal timeline, a blueprint anatomy
scene and a cream leader-line finale. All code, copy and scenes are
original to LawVault; no reference assets, wording or layout were
copied.

## The experience

- **Ink-dust preloader** — particles settle into a scales motif while
  a serif counter climbs and short phrases cross-fade. It never gates
  study content: it lifts when the library is ready, with a hard cap
  and a CSS failsafe, and there is no sound/entry choice.
- **Pinned HD 3D library** — Blender hall rendered locally with
  vendored Three.js r160 (no runtime CDN). Antialiasing on every
  cinematic tier, adaptive resolution starting at a DPR 2.0 cap on
  phones (2.25 high tier) that only steps down if measured frame
  pacing demands it, static shadow map, procedural environment for
  metal/marble reflections, world-space micro-detail shading (the GLB
  has no UVs/textures), dust motes, gentle camera banking between
  beats, and a brass/red-edged portal arch swelling as the camera
  passes shelves → scales → open book.
- **Proportional scrolling** — no scroll-snap anywhere. Scroll
  progress and camera playhead are critically damped springs with
  velocity caps, so a small scroll nudges the camera a small amount
  and a fast flick cannot lurch through chapters. A whisper of
  velocity skew leans the film on fast scrolls and settles back.
- **Tappable chapter rail** — hairline ticks with visible labels
  (Semester Notes / Case Law Library / Exam Preparation / Notes
  Index), progress fill, jump navigation at every width. Hero camera
  presets (Wide / Shelves / Scales / Open book) jump the scroll
  camera without fighting it.
- **Five Papers timeline** — vertical scroll pans the Semester 1
  shelf sideways: Jurisprudence, Law of Contract, Law of Crimes-I,
  Law of Tort, Constitutional Law-I, with a giant interpolating index
  (01.0 → 05.0), ghost numerals with parallax and a red progress
  hairline. Every panel opens the real configured class note.
  Semesters 2–7 are honestly shown as not yet shelved. Low/reduced
  tiers get a native horizontal scroll row instead.
- **Anatomy of an Answer** — a blueprint instrument for structuring a
  law answer (Issue → Rule → Application → Conclusion): slider,
  step buttons and red hotspots assemble the answer sheet while an
  oversized readout counts how much is built. Generic study method
  only; no legal content is invented.
- **Cream editorial finale** — wave-mask transition into the closing
  sheet, dotted leader-line index of every real section, and a huge
  sliced V10 numeral. All real sections, search, subject cards,
  announcements and empty states are preserved.

## Library system (unchanged underneath)

Google Sheet database (read via gviz with local JSON fallback),
12-module admin panel, search, themes/festivals, PWA, Drive-linked
notes and graceful empty states for demo-labelled or unconfigured
content. `app.js`, `admin.html`, `admin.js`, `admin.css`,
`search.js`, `data/*.json`, `apps-script/`, `bot/`, `worker/` and
`SHEET_MODEL.md` are unchanged from the V9/V9.1 line. Real case-law,
paper and contact content is still to be added by the administrator;
nothing in V10 invents cases, statistics or testimonials.

## Device behaviour

- **high** — full 3D stage, shadows, blur/grain/glint, particle
  preloader at full count.
- **medium** (most phones) — full flow at HD adaptive resolution
  (DPR up to 2.0), antialiasing, static shadows, every-frame
  rendering while scrolling; no blur/grain/glint.
- **low / reduced** — no model download or WebGL stage; static hero,
  stacked cards, native horizontal paper row, normal document
  scroll, designed keyframe fallback.
- **Auto / Full / Light / Custom** animation settings preserved in
  the footer (scroll camera, sliding cards, blur & grain, preloader).
  Rendering pauses offscreen or when the tab is hidden; touch
  scrolling is never hijacked; study content and search stay one tap
  away in the header.

## Status

V10 main release for `hliorex/llbvault` (GitHub Pages, `main`/root).
Rollback remains possible from the repository backup branches
(`v9-backup` should be created from the live V9 head before this
release overwrites it; `v7-backup` and `v5-backup` already exist).
See `ROLLBACK.md`. The V9.1 beta on the separate beta site is
unaffected.
