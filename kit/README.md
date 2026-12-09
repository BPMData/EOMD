# The EOMD kit

EOMD's engine parts, packaged for other projects. ProofEr copies a pinned version into `vendor/eomd-kit/` with its
sync script. Every file except `tools/essay-qa.js` (a Node + Playwright check) runs in a browser with no libraries.
Each one needs only the shared `DHS` namespace (`globalThis.DHS`), which it creates if it isn't there.

**Don't edit these copies.** Each JavaScript file is generated from an engine source named in its header. Change the
source in EOMD, then run `tools/build_kit.py`. CI fails if a copy and its source differ, or if `KIT.json` doesn't
match the files.

## What's in it

| File | What it does | Source in EOMD |
|---|---|---|
| `fx/lens.js` | `DHS.lens`: a WebGL2 finish over any 2D canvas. Glow, halation, streak, colour fringe, tone curve (none, ACES, AgX) and grade, vignette, grain, anti-banding dither. A pure function of the frame and `t`. Without WebGL2 it reports `ok: false` and the caller shows the plain canvas. | `engine/src/fx/lens.js` |
| `audio/dsp.js` | `DHS.dsp`: sample-by-sample synthesis and mixing on circular buffers (oscillators, filters, envelopes, reverb, delay), BS.1770 loudness, true peak, a true-peak limiter, and WAV-ready buses. `P.steps.*` are the same steps as generators; `P.runAsync` runs a generator in ~8 ms slices, so a page making sound on its main thread keeps drawing. | `engine/src/audio/dsp.js` |
| `essay/beats.js` | `DHS.beats`: the essay's time model. Scenes as lists of beats (`delay`, `dur`, `hold`), reading-time holds, eases, a fixed-step clock and a seeded random generator. Everything is a pure function of the playhead. | `engine/src/essay/beats.js` |
| `essay/track.js` | `DHS.essayTrack`: the words as per-language JSON tracks keyed by scene and beat; expands data-row sequences and the sources chapter; picks the language. | `engine/src/essay/track.js` |
| `essay/player.js` | `DHS.essay.start(essay)`: the player shell (start screen with sound or silently, a pause button that stays on screen, keys, swipe, progress bar with chapter gaps, `#scene-beat` links, language menu, help card, no-WebGL2 path) and the test hooks on `window.EOMD_ESSAY`. | `engine/src/essay/player.js` |
| `audio/bed.js` | `DHS.bed`: one quiet generative drone bed on the DSP, a seamless loop normalised to a loudness target and true-peak limited; the player's sound hook. | `engine/src/audio/bed.js` |
| `essay/text.js` | `DHS.essayText`: HTML words over the picture, at named positions with a soft dark patch, arriving word by word; data labels; the WCAG contrast check. | `engine/src/essay/text.js` |
| `gl/gl.js` | `DHS.gl`: plain WebGL2 helpers and the shared GLSL preamble (noise, distance fields, studio light). | `engine/src/gl/gl.js` |
| `gl/scenes.js` | Shader scenes: `field`, `bars`, `tally`, `areas`, `nested`, `plain`; each lays out again for portrait. | `engine/src/gl/scenes.js` |
| `gl/transitions.js` | Transitions: `cut`, `crossfade`, `dip`, `wipe`, `dissolve`, `push`. | `engine/src/gl/transitions.js` |
| `gl/host.js` | `DHS.gl.host`: draws scenes into buffers, runs the transition, then the lens on the GPU texture. | `engine/src/gl/host.js` |
| `gl/type.js` | `DHS.gl.type`: letters on the GPU, each its own rectangle from a sharp letter sheet; arrival styles (`fade`, `rise`, `descend`, `drop`, `lift`, `blur`, `type`, `scatter`, `track`, and in 3D `spin`, `flip`, `swing`) by letter, word or line, with `speed`; `T.flicker` checks the 3-flashes-a-second limit. Lays text out itself or takes the browser's positions from HTML; draws on its own transparent canvas or into your WebGL2 context. | `engine/src/gl/type.js` |
| `gl/army-presets.js` | The letter army's recipe as data: formations (`march`, `wave`, `staircase`, `swoop`, `fan`) and shades (`pink`, `blue`, `gold`). Load before `gl/army.js`. | `engine/src/gl/army-presets.js` |
| `gl/army.js` | `DHS.gl.army`: a crowd of letters in the style of the 1970 Phantom Tollbooth cartoon. Each letter trails a column of flat, darker copies along a path, outlined, the front one lightest with an inner line; they march and arrive along their trails. A pure function of time, one draw call. Takes `gl/type.js` runs, so load it after `gl/type.js`. | `engine/src/gl/army.js` |
| `gl/stills.js` | `DHS.gl.stills`: URL-loaded JPGs (relative or GitHub Pages CORS, never base64-inlined), mipmapped WebGL2 textures, and a 3D flying-camera card renderer (`gallery`, `corridor`, `orbit`) writing linear light into `gl/host.js` before the lens. | `engine/src/gl/stills.js` |
| `tools/essay-qa.js` | Node + Playwright (not for the page): stills of every beat and transition; flash, contrast, layout (overlaps, cut off), sound and speed report. | `engine/tools/essay-qa.js` |
| `tools/render-bed.js` | Node (not for the page): the drone bed to a WAV, to check its loudness with ffmpeg. | `engine/tools/render-bed.js` |

## Using it

Inline the files into the page, as every EOMD player is a single offline HTML file. Load `audio/dsp.js` before any
code that uses `DHS.dsp`; `fx/lens.js` stands alone.

### A motion essay

Inline in this order: `essay/beats.js`, `essay/track.js`, `audio/dsp.js`, `audio/bed.js` (for sound),
`fx/lens.js`, `gl/gl.js`, `gl/transitions.js`, `gl/stills.js` (for hosted stills), `gl/scenes.js`, `gl/host.js`, `gl/type.js` (for letters on the
GPU), `essay/text.js`, `essay/player.js`. Put each language's words in the page as a track, then start:

```html
<script type="application/json" data-eo-track="en">{ "lang": "en", "title": "...", "text": { ... } }</script>
<script>DHS.essay.start(ESSAY, { root: document.body });</script>
```

The essay holds the structure, the data and the timing; the tracks hold every word:

```js
const ESSAY = {
  lang: 'en',                                                  // used when no track matches the viewer
  lens: { bloom: 0.12, streak: 0, vignette: 0.28 },            // or null for no lens
  sound: { bed: { lufs: -28 } },                               // or null: no sound, the start screen says "Begin"
  type: { chapter: 'rise', headline: { arrive: 'blur', by: 'word' } },  // kinds whose letters arrive on the GPU
  templates: {
    country: { steps: [
      { scene: 'bars', fields: ['population', 'murdered', 'survived'], data: { grow: 1 }, beats: [{ dur: 1.2 }, { dur: 3 }] },
      { scene: 'nested', fields: ['population', 'murdered'], transition: 'dissolve', beats: [{ dur: 3 }] },
    ] },
  },
  scenes: [
    { id: 'opening', chapter: 'opening', scene: 'field', transition: { type: 'dip', dur: 2 }, beats: [{ dur: 2.4 }] },
    { sequence: 'country', rows: ROWS, scale: 'all' },          // one short run of scenes per data row
    { id: 'sources', chapter: 'sources', type: 'sources', perPage: 3 },
    { id: 'takeaway', chapter: 'close', scene: 'field', beats: [{ dur: 2.4 }] },
  ],
};
```

```json
{ "lang": "en", "title": "...", "subtitle": "...",
  "chapters": { "opening": "Opening", "sources": "Sources" },
  "fields": { "population": "Population", "murdered": "Murdered", "survived": "Survived" },
  "text": {
    "opening":   { "1": [{ "pos": "chapter", "kind": "chapter", "text": "..." }] },
    "country":   { "chapter": "{name}" },
    "country#1": { "1": [{ "pos": "top-left", "kind": "headline", "text": "{name}" }], "note": "Source: ..." },
    "sources":   { "1": [{ "kind": "headline", "text": "Sources" }] },
    "takeaway":  { "1": [{ "pos": "center", "kind": "takeaway", "text": "..." }] } },
  "sources": [{ "title": "...", "url": "https://...", "note": "..." }],
  "ui": { "begin": "..." } }
```

- A beat: `dur` (seconds to arrive), `delay`, `hold` (default: reading time from the active language's words),
  `ease`, and for data scenes `focus`. Its words are the track's `text[sceneId][beatNumber]`, shown exactly as
  written; `{field}` in a template step's words is filled from the row (numbers formatted for the language).
- A row's missing value (`null`) is drawn as nothing and labelled with `ui.noData`, never as zero. `scale: 'all'`
  puts every row on one scale.
- Text positions: `center`, `chapter`, `quote` (these share the middle), `lower-third`, `top-left`, `top-right`,
  `bottom-left`, `bottom-right` (full width on portrait screens; a left column on very wide ones, aspect 1.9 and up). Kinds: `body`, `headline`, `chapter`, `quote`,
  `source`, `number`, `note`, `takeaway`. Restyle with CSS variables on `.eo-root`: `--eo-ink`, `--eo-bg`,
  `--eo-font`, `--eo-display`, `--eo-serif`, `--eo-accent`.
- **Letters on the GPU** (`gl/type.js` inlined): `essay.type` maps a kind to an arrival, a style name or
  `{ arrive, by: 'letter' | 'word' | 'line', stagger, dur }`; a beat overrides it with `type: { kind: ... }` or
  `type: false`. The HTML still lays out the words (and keeps the patch, screen readers and every check); the GPU
  draws each letter where the browser put it. `?type=0`, no WebGL2 or prefers-reduced-motion give plain HTML words.
- `?lang=es` picks a track; with several tracks a language menu appears. A track marked `"draft": true` shows as
  "(draft)" in the menu and is reported in the console.
- A new scene is a cartridge in `DHS.gl.scenes` (`frag`, `layout(data, aspect)`, `labels`, `marks`); lay it out for
  every shape (`DHS.gl.band(aspect)` is the shared data area: landscape, portrait, side) and report its data with
  `marks` so the check can see text covering it. A new transition is a shader in
  `DHS.gl.transitions`. The comments at the top of `gl/scenes.js` and `gl/transitions.js` give the contract.
- Before review, at both shapes: `node tools/essay-qa.js essay.html out-wide/ 1920 1080` and
  `node tools/essay-qa.js essay.html out-phone/ 390 844` (add `lang=es` as a fifth argument for another track).
  Each writes the stills and a pass/fail report: flashes, WCAG contrast, overlaps and cut-off words, the sound bed
  starting and its small-speaker check, text covering data marks, GPU letters drawn where the HTML put them, page
  errors. The bed's loudness:
  `node tools/render-bed.js bed.wav` (prints the full-band and above-300-Hz loudness; within 6 dB passes), then
  `ffmpeg -nostats -i bed.wav -filter_complex ebur128=peak=true:framelog=quiet -f null -`.
- EOMD's demo essay (`engine/essay-demo/`, built by `tools/build_essay_demo.py` into `players/essay-demo.html`) shows
  every part with placeholder words and made-up numbers, in English and a draft Spanish track.

### Hosted stills in 3D (`gl/stills.js`)

For Q-Day-style pieces with public-domain JPGs, **never base64-inline raster images into HTML** (it bloats single-file
builds into tens of megabytes). Host optimized JPGs alongside the player (`../media/<piece>/`) or on a CORS-enabled
static host like GitHub Pages (`https://<user>.github.io/...`, loaded with `crossOrigin = 'anonymous'`), and credit
every image in the essay's `sources` chapter:

```js
const ESSAY = {
  lang: 'en',
  mediaBase: '../media/<piece>/',            // relative path on Pages, or full https://... URL (?mediaBase= overrides)
  media: [
    { id: 'plate1', src: '01.jpg', aspect: 16 / 9 },
    { id: 'plate2', src: '02.jpg', aspect: 4 / 5 },
  ],
  scenes: [
    {
      id: 'gallery',
      chapter: 'gallery',
      scene: 'stills',                       // requires gl/stills.js loaded before gl/scenes.js
      data: {
        mode: 'gallery',                     // 'gallery' | 'corridor' | 'orbit'
        items: ['plate1', 'plate2'],
        note: 'Credit / archive note',
      },
      beats: [
        { dur: 1.6, focus: 0 },              // camera flies smoothly to item 0
        { dur: 2.0, focus: 1 },              // camera flies smoothly to item 1
      ],
    },
  ],
};
```

- `DHS.essay.start()` preloads `essay.media` before mounting and exposes `window.EOMD_ESSAY.ready`. Missing or offline
  JPGs never fail playback—they render quiet matte placeholder cards instead.
- Textures upload with `LINEAR_MIPMAP_LINEAR` mipmaps + anisotropic filtering and convert from sRGB to linear light
  before entering `DHS.lens`.
- `tools/essay-qa.js` and `tools/html_to_mp4.py` serve local players over an ephemeral `127.0.0.1` HTTP server instead
  of `file://` so relative JPGs upload into WebGL2 cleanly during QA and MP4 capture.
- Demo: `engine/stills-demo/`, built by `tools/build_stills_demo.py` into `players/stills-demo.html`; pure math/framing
  check: `node engine/tools/stills-check.js`.

### GPU type on its own

```js
const T = DHS.gl.type;
const R = T.create(canvas);                                     // a transparent overlay canvas (its own WebGL2)
const { runs, lines } = T.layout('A title card', { size: 72, weight: 600, x: 80, y: 200, width: 900 });
function frame(t) {
  R.draw(runs, T.arrive(runs, { arrive: 'rise', by: 'letter' }, t), { W: innerWidth, H: innerHeight, dpr: devicePixelRatio, lines });
}
```

Inside a scene: `T.create(gl, { linear: true })` with your context, then `R.draw(..., { fb: target.f, W, H, dpr,
clear: false })` draws into your buffer in linear light, so the lens finishes it. The sampler
(`engine/type-demo/`, built by `tools/build_type_demo.py` into `players/type-demo.html`) loops every style.

### The letter army

```js
const A = DHS.gl.army;                                          // after gl/type.js and gl/army-presets.js
const R = A.create(canvas);                                     // its own transparent canvas, or A.create(gl, { linear: true })
const { runs } = DHS.gl.type.layout('words', { size: 160, weight: 800, x: 600, y: 200 });
const spec = { formation: 'wave', shade: 'pink' };           // order: 'first' to bring the first letter in first              // override any field: { echoes: 18, colors: { line: '#000' } }
function frame(t) {
  R.draw(A.march(runs, spec, t), { W: innerWidth, H: innerHeight, dpr: devicePixelRatio });
}
```

`A.march` returns the copies already sorted back to front; to draw two armies in one call, join their arrays and sort
with `A.backToFront`. Use a font without overlapping contours (most variable fonts have them; their outline then shows
lines inside the letters). The sampler (`engine/army-demo/`, built by `tools/build_army_demo.py` into
`players/army-demo.html`) shows every formation.

### The lens and the DSP

```js
// Lens over a 2D canvas: knobs from DHS.lens.DEFAULTS; null when it's off or can't start
const L = DHS.lens.attach(canvas, { bloom: 0.25, tone: 'none' });
function frame(t) {
  drawScene(ctx, t);
  if (L && L.ok) L.draw(canvas, t);
}
// Lens on a GPU texture in your own WebGL2 context (linear light, no upload)
const L2 = DHS.lens.create({ bloom: 0.2 }, { gl });
L2.drawTexture(texture, width, height, t);

// Sound made on the main thread without freezing the page: write the render as a generator of P.steps
const P = DHS.dsp;
const song = function* () {
  const bus = P.bus(48000 * 10);
  /* ...write notes into bus... */
  return yield* P.steps.circular(bus, P.reverb({ sr: 48000 }));
};
P.runAsync(song(), { budgetMs: 8 }).then((out) => play(out));
```

The full knob list is `DHS.lens.DEFAULTS`, with a comment on every knob at the top of `fx/lens.js`. The engine's own
README (`engine/README.md`, "Lens") lists what to watch for: glow on white type, vignette against footer contrast,
and the tone curves shifting brand colours.

## Versions

`KIT.json` lists every file with its sha256, the version and the licence. Versions follow semver:

- **patch:** fixes;
- **minor:** new files or knobs;
- **major:** anything that breaks a piece built on an older kit.

`CHANGELOG.md` has a section for every version.

## Licence

Copyright (C) 2026 Bryan Patrick Murphy. GNU Affero General Public License v3.0 (`AGPL-3.0-only`), the same as EOMD
and ProofEr. See EOMD's `LICENSE`.
