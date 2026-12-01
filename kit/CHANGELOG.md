# Kit changelog

## 0.3.0 (2026-12-01)

ProofEr's addendum for its first motion essay, which plays on viewers' own laptops, tablets and phones. Minor bump:
new files and options. Essays written for 0.2.0 still play (words inside the essay still work). The one change in
behaviour: Space now pauses and plays instead of going to the next beat.

- **Portrait is a first-class layout.** Scenes lay out again when the screen is taller than wide: bars turn
  horizontal (labels above, values at the end), dots and circles re-pack into a band across the middle, and corner
  text goes full width above and below it. `essay-qa.js` is run at 390x844 and 1920x1080, and now flags words or
  labels that overlap or are cut off (`E.layoutCheck()`).
- **Plays by itself with a pause button that stays on screen** (top right, round), Space or K to pause and play.
  Presenter notes and the scene grid are not part of the essay player.
- `essay/track.js` (`DHS.essayTrack`): **on-screen words as a separate track**, one JSON per language, keyed by
  scene id and beat number, loaded by the player (inline `<script type="application/json" data-eo-track="en">`, or
  `data-src` over http). Holds come from the active language's words. `?lang=es` or a language menu picks the
  track; switching keeps the place. Player buttons and notes are translatable (`ui`). Numbers are formatted for the
  language.
- **Data-driven scene templates:** `{ sequence: 'country', rows: [...], scale: 'all' }` turns every data row into a
  short run of scenes from `essay.templates.country.steps` (each step: a scene, the row fields it charts, its
  beats); the track's `{field}` placeholders are filled from the row. A missing value is drawn as nothing and
  labelled `ui.noData`, never as zero.
- `gl/scenes.js`: new **`nested`** scene (part of a whole: circles on one baseline, areas proportional). Bars take
  `orient`; tally takes `boxPortrait`; `GL.band(aspect)` is the shared data area.
- `audio/bed.js` (`DHS.bed`): **one quiet generative drone bed** on the DSP: a seamless loop (every partial and swell
  a whole number of cycles), normalised to a loudness target (default -36 LUFS) and true-peak limited (-1.5 dBTP),
  rendered in a background worker made from the inlined kit files (main-thread slices where workers are blocked),
  starting as soon as the page loads (about 2 s of work for the default 30 s loop), so it is usually ready before
  the viewer presses Begin. `essay.sound = { bed: knobs }`; the start screen
  offers with sound or silently, and M or the sound button turns it on or off. Checked with ffmpeg: -36.0 LUFS,
  true peak -26.8 dBTP. `tools/render-bed.js` writes it to a WAV (with the exact true peak) for that check.
- **Sources chapter:** `{ id: 'sources', type: 'sources', perPage: 3 }` shows the track's sources as a list:
  titles are working links (http/https, new tab), with the site's name and a short note, paged with reading-time
  holds up to 40 s. Then the `takeaway` text kind for the closing statement.

## 0.2.0 (2026-12-01)

The essay engine: what ProofEr needs to build its first motion essay. Minor bump: new files, and one new entry point
on the lens; nothing in 0.1.0 changed behaviour.

- `essay/beats.js` (`DHS.beats`): scenes as lists of beats (`delay`, `dur`, `hold`), holds from reading time
  (2.6 s + 0.31 s a word, 5.2 to 16 s), eases, `k(beat, t0, t1, ease)`, a fixed-step 1/60 s clock and a seeded
  random generator. The whole essay is a pure function of the playhead, so seeks, stills and exports replay exactly.
- `essay/player.js` (`DHS.essay.mount`): the player shell. Start screen (with sound / silently when the essay has
  sound; "Begin" otherwise), plays by itself or waits for clicks (A), click / keys / swipe / right-click, back runs
  2.4x faster, progress bar with gaps between chapters, `#scene-beat` links with the back button, help card (?),
  black screen (.), controls hidden until the mouse moves and fading after 3 s, safe-area padding, a live region for
  screen readers, and a no-WebGL2 path that still plays the words and numbers. Test hooks on `window.EOMD_ESSAY`:
  `seek(scene, beat, t)`, `trans(scene, p)`, `at(t)`, `perf(scene)`, `flashCheck(scene)`, `contrast()`; `?manual`
  starts paused with no start screen. Presenter notes (N) are not in yet.
- `essay/text.js` (`DHS.essayText`): HTML words over the picture. Named positions, a soft dark patch behind each
  group, word-by-word fade-in, data labels from the scene, prefers-reduced-motion, and a WCAG check per paragraph
  against the brightest and darkest picture under it, with the patch and the text's opacity composited in.
- `gl/gl.js` (`DHS.gl`): plain WebGL2 helpers (context, programs, half-float targets) and a shared GLSL preamble:
  hash, value noise, fbm, distance-field shapes, smooth min, and a fake studio light.
- `gl/scenes.js`: shader scene cartridges with plain-JS layout: `field` (quiet backdrop), `bars` (start at zero,
  height linear in the value, one bar can be brought forward), `tally` (one dot per unit), `areas` (circle area
  proportional to the value), and `plain` (the fallback when a shader won't build).
- `gl/transitions.js`: cut, crossfade, dip (through black), wipe, dissolve, push. Each changes every part of the
  screen once (dip: down and up once over 2 s); worst case white to black measures 0 flashes a second. Under
  prefers-reduced-motion, wipe, dissolve and push become a crossfade.
- `gl/host.js` (`DHS.gl.host`): the compositor. Outgoing and incoming scenes into two half-float buffers, a
  transition shader between them, then the lens on the GPU texture (or a plain presenter with dither).
- `fx/lens.js`: `DHS.lens.create(knobs, { gl })` shares a WebGL2 context, and `L.drawTexture(texture, w, h, t)`
  takes a linear-light texture (highlights above 1 keep their strength). The 2D path is unchanged and still passes
  through pixel-exact with every knob at 0.
- `tools/essay-qa.js`: Node + Playwright, not for inlining. Stills of every beat and every transition at 0.25, 0.5
  and 0.75, the flash check, the contrast check and ms a frame per scene, as `report.md` + `report.json`.

Next (not in this kit): GPU letter-by-letter type, sound hits and beds, MP4 export of an essay, presenter tools.

## 0.1.0 (2026-11-28)

First kit.

- `fx/lens.js`: the WebGL2 finish over a 2D canvas:
  - glow from up to 6 levels at halving sizes, mixed in linear light;
  - halation, streak, and a colour fringe that grows toward the edges;
  - tone curve (none, ACES, AgX) and grade (contrast, saturation, lift, gain);
  - vignette, grain weighted to the midtones, and an anti-banding dither;
  - with every knob at 0 the picture passes through pixel-exact.
- `audio/dsp.js`: EOMD's DSP:
  - synthesis, effects, loudness, true peak, limiter;
  - `P.steps.*` generator twins (sample-identical to the plain functions), `P.drain` and `P.runAsync` for synthesis
    on the main thread in ~8 ms slices.
