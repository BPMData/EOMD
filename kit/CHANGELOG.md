# Kit changelog

## 0.8.0 (2026-12-09)

Hosted public-domain JPGs and 3D flying-camera scenes (`gl/stills.js`), loaded by URL (never base64-inlined) so
the player HTML stays small while still working across GitHub Pages, local QA, and MP4 export. Minor bump: one new
file and additive options; essays built on 0.7.0 play unchanged.

- **`gl/stills.js` (`DHS.gl.stills`):**
  - `S.load(items, { base })` loads and decodes images via URL with `crossOrigin = 'anonymous'` (compatible with GitHub
    Pages CORS) and never rejects: missing/offline images resolve to `{ ok: false }` so scenes render quiet matte
    fallback cards instead of failing.
  - `S.textures(gl, loaded)` uploads decoded images with `LINEAR_MIPMAP_LINEAR` mipmaps and anisotropic filtering (up to
    4× when available) so tilted 3D cards do not shimmer during camera fly-bys.
  - `S.arrange(spec, t, p, aspect, motion, media)` lays out cards in `gallery`, `corridor`, or `orbit` 3D space and
    flies the camera smoothly between beat `focus` targets, adapting camera distance to landscape (`16:9`), portrait
    (`9:16`), and ultrawide (`21:9`) viewports and dampening drift under `prefers-reduced-motion`.
  - `S.create(gl, { linear })` draws back-to-front sorted 3D quads with screen-space `fwidth` antialiased edges and
    sRGB-to-linear conversion (`toLin`) directly into `host.js`'s half-float buffer before `DHS.lens`.
- **`gl/host.js` & `gl/scenes.js`:** `host.js` adds `H.setMedia(loaded)` and an optional `def.draw(gl, ctx)` scene hook
  after the backdrop shader; `scenes.js` adds the `stills` scene cartridge.
- **`essay/player.js`:** adds `essay.media`, `essay.mediaBase` (overridable with `?mediaBase=`), preloading in `start()`,
  and `E.ready` on `window.EOMD_ESSAY`.
- **`tools/essay-qa.js`:** serves local files over an ephemeral `127.0.0.1` HTTP server instead of `file://` (avoiding
  local WebGL2 CORS tainting on relative media) and awaits `window.EOMD_ESSAY.ready` before capturing stills.
- **Demo & checks:** `players/stills-demo.html` (`tools/build_stills_demo.py`, ~215 KB with external JPGs in
  `media/stills-demo/`) and `engine/tools/stills-check.js`.

## 0.7.0 (2026-12-09)

The letter army charges: the last letter of each line now arrives first, like the front of a charging army
(Bryan's call after trying 0.6.0), and the order is a parameter. Minor bump: a new option and a new default.

- **`order` in `gl/army.js`:** `A.march(runs, { ..., order: 'last' | 'first' }, t)`. `'last'` (the default) brings
  the last letter of each line in first; `'first'` brings the first letter in first, as 0.6.0 did. Counted within
  each line, by the runs' `line`. The formations carry it as `enter.order` (all `'last'`); a spec's `order`
  overrides it. Pass `order: 'first'` to keep 0.6.0's arrivals.
- **Fix:** a spec's `enter: true` no longer replaces the formation's arrival (it only turns it on; `false` turns it
  off; an object still replaces it).
- **Checks:** `engine/tools/army-check.js` also checks the arrival order, both ways and per line.
- Sampler: Last letter first / First letter first buttons, and the link option `?order=first`.

## 0.6.0 (2026-12-09)

The letter army: a crowd scene of letters and numbers, drawn the way the 1970 cartoon of The Phantom Tollbooth drew
its armies. Minor bump: two new files. Nothing else changed; essays built on 0.5.0 play unchanged.

- **`gl/army.js` (`DHS.gl.army`):** each letter trails a column of flat copies (echoes) back along a path behind it,
  every copy a darker fill from a shade ramp with the same dark outline, painted back to front, the front letter the
  lightest with a second, inner line. Not real 3D, so it is cheap: letters x (echoes + 1) rectangles in one draw
  call, one texture read a pixel. `A.march(runs, spec, t)` is a pure function of time (seeks, stills and MP4 frames
  match playback); it takes the runs `gl/type.js` lays out (`T.layout` or `T.fromElements`), so `gl/type.js` comes
  first. The march: every letter steps up and down in turn and the step ripples back along its trail; an arrival
  brings each letter in along its own trail (from off screen, or out of the distance). `A.create(canvasOrGl)` draws
  on its own transparent canvas or into your WebGL2 context, in linear light if asked. Nothing changes brightness
  over time: every copy keeps its colour, only places move.
- **The letter sheet with outlines:** each letter is drawn once into three channels of one sheet: fill, outline and
  the distance to the letter shrunk by the inset (the inner line). One sheet serves every shade and every echo; the
  inner line is left out of strokes too thin to hold it, rather than broken into dashes. Use a font without
  overlapping contours (most variable fonts have them, and their outline then shows lines inside the letters).
- **`gl/army-presets.js`:** the recipe as data. Formations `march`, `wave` (the trail swings like a ribbon),
  `staircase`, `swoop` (out of the distance, the trail curling away and shrinking) and `fan` (a fanned deck); shades
  `pink`, `blue` and `gold`. A spec names one of each and can override any field.
- **Checks:** `engine/tools/army-check.js` (EOMD only, not in the kit; CI runs it): pure in time, back to front,
  no colour changes, no copy jumps more than 0.6 em a frame, letters settle in place.
- Sampler: `players/army-demo.html` (`tools/build_army_demo.py`), a pink army of letters over a blue army of
  numbers in every formation, with the font inlined (Fraunces, SIL OFL, overlaps removed, Latin only).

## 0.5.0 (2026-12-07)

GPU letter-by-letter type. Minor bump: a new file and an essay option. Essays built on 0.4.0 play unchanged (no
`type` option, no GPU letters).

- **`gl/type.js` (`DHS.gl.type`):** each letter (or word) is its own small rectangle on the GPU, cut from a letter
  sheet the browser draws at the screen's pixel density, and can move, scale, rotate, skew, fade, blur (a 28-tap
  disc) and be clipped to its line. Arrival styles: `fade`, `rise` (up from behind its line) and its opposite `descend`, `drop` (falls from
  above with a small settle) and its opposite `lift`, `blur`, `type`, `scatter`, `track`, and three that turn letters in depth with perspective: `spin` (spins on its
  upright axis, slows and locks flat; `turns`, default 2), `flip` (a desk flip calendar: each letter's page comes over the top from behind,
  blank side unseen, and slaps down, one after another with a beat for each space; `from: 'side'` makes it a quarter
  turn in from edge-on instead) and `swing`
  (hinged at its top edge, swings down and settles); `from: 'above' | 'below'`
  turns rise or drop round; `speed` scales a style's whole timing (0.5 = twice as slow); by
  letter, word or line, with a stagger; a pure function of time. Usable alone: `T.layout` places text itself
  (posters, title cards), `T.create(gl)` draws into a WebGL2 context you already use (a title inside a scene, in
  linear light for the lens). Joining and right-to-left scripts (Arabic, Hebrew, Devanagari, Thai, ...) arrive a word
  at a time so their letter shapes stay whole; colour emoji keep their colours.
- **Essays:** `essay.type` picks the kinds of text whose letters arrive on the GPU, e.g.
  `{ chapter: 'rise', headline: { arrive: 'blur', by: 'word' } }`; a beat can override it (`type: { ... }`, or
  `type: false`). The HTML words still do the layout, the patch, screen readers and the contrast and layout checks;
  their letters go invisible and the GPU draws each one where the browser put it, on a transparent canvas above.
  Without WebGL2, with `?type=0`, or under prefers-reduced-motion the words are plain HTML again.
- **Flicker:** a letter turning edge-on reads as a flicker, so a spinning letter is a faint ghost (9%) until it is
  down to 1.5 turns a second. `T.flicker(spec)` measures any arrival's worst flashes a second (every style, speed
  and turn count measured 1.5 at most; a full-brightness spin fails it), and `E.typeFlicker()` and `essay-qa.js`
  check each arrival an essay uses against the limit of 3.
- **Checks:** `E.typeCheck()` (every GPU word has ink inside its HTML box; under 2% of the ink lands outside the
  boxes) and `E.gpuType()`; `essay-qa.js` reports both.
- The demo essay uses it: chapter `rise`, headlines `blur` by word, the big number `drop`, the takeaway `track`.
  `players/type-demo.html` (`tools/build_type_demo.py`) loops every style, by letter, word or line, at normal, half or quarter speed.
- Fix: after a language switch the words layer now gets the screen size at once (data labels were misplaced until
  the window was resized).

## 0.4.0 (2026-12-01)

Fixes from ProofEr's review of the essay demo. Minor bump: the fixes add knobs and a scene method. Essays built on
0.3.0 still play; the bed is louder and brighter by default, and small type is bigger on laptops.

- **The drone bed plays on phone and laptop speakers.** 0.3.0 measured -36 LUFS overall but -54 LUFS above 400 Hz:
  nearly all of it was below what small speakers reproduce. The body is now an open chord from D4 up (D4 A4 D5 E5 A5,
  no third, no melody) with soft overtones (`partials`) and a breath of air around 1.8 kHz; D2 stays as an optional
  low layer (`low`, default 0.35) that adds weight on headphones without carrying the sound. Default target -28 LUFS;
  the true-peak limiter stays. Even: levels drift by at most about 1.5 dB, the slow change is in the overtones.
  Measured with ffmpeg: -28.0 LUFS, -30.3 above 300 Hz, -32.0 above 400 Hz, loudness range 1.5 LU, true peak
  -20.6 dBTP. New knobs: `partials`, `shift`, `low`.
- **Small-speaker check:** the bed reports `smallSpeakerLufs` (loudness above 300 Hz); `tools/render-bed.js` and
  `essay-qa.js` fail when it is more than 6 dB under the full band, and print both numbers.
- **Bigger small type on laptops and TVs:** on landscape screens 600 px or taller, labels, notes, source lines and
  the sources list have a floor tied to the screen's height (1920x1080: category labels 19 -> 26 px, sources list
  20 -> 28 px; 1366x768: 14 -> 18 px, 15 -> 20 px). Phone sizes don't change.
- **Text never covers data:** scenes report where their data is drawn at full size (`marks` in a scene cartridge,
  `DHS.gl.sceneMarks`), and `E.layoutCheck()` flags any text panel over a bar, dot or circle. Fixed what it found:
  the portrait data band now clears the bottom text (the tally's count panel covered its last rows of dots), the
  landscape band starts lower (three lines of top text met the tallest bar's value), and very wide screens (aspect
  1.9 and up: phones held sideways) get a side layout, data on the right and words in a left column. Tally takes
  `boxSide`.
- The controls stay hidden unless the pointer really moves (browsers send a mousemove when the page changes under a
  still pointer, which woke them in stills and on kiosks).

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
