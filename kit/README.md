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
| `essay/player.js` | `DHS.essay.mount(essay)`: the player shell (start screen, keys, swipe, progress bar with chapter gaps, `#scene-beat` links, help card, no-WebGL2 path) and the test hooks on `window.EOMD_ESSAY`. | `engine/src/essay/player.js` |
| `essay/text.js` | `DHS.essayText`: HTML words over the picture, at named positions with a soft dark patch, arriving word by word; data labels; the WCAG contrast check. | `engine/src/essay/text.js` |
| `gl/gl.js` | `DHS.gl`: plain WebGL2 helpers and the shared GLSL preamble (noise, distance fields, studio light). | `engine/src/gl/gl.js` |
| `gl/scenes.js` | Shader scenes: `field`, `bars`, `tally`, `areas`, `plain`. | `engine/src/gl/scenes.js` |
| `gl/transitions.js` | Transitions: `cut`, `crossfade`, `dip`, `wipe`, `dissolve`, `push`. | `engine/src/gl/transitions.js` |
| `gl/host.js` | `DHS.gl.host`: draws scenes into buffers, runs the transition, then the lens on the GPU texture. | `engine/src/gl/host.js` |
| `tools/essay-qa.js` | Node + Playwright (not for the page): stills of every beat and transition, flash, contrast and speed report. | `engine/tools/essay-qa.js` |

## Using it

Inline the files into the page, as every EOMD player is a single offline HTML file. Load `audio/dsp.js` before any
code that uses `DHS.dsp`; `fx/lens.js` stands alone.

### A motion essay

Inline in this order: `essay/beats.js`, `fx/lens.js`, `gl/gl.js`, `gl/transitions.js`, `gl/scenes.js`,
`gl/host.js`, `essay/text.js`, `essay/player.js`. Then:

```js
DHS.essay.mount({
  title: 'Title', subtitle: 'One line under it', lang: 'en',
  lens: { bloom: 0.12, streak: 0, vignette: 0.28 },          // or null for no lens
  scenes: [
    { id: 'opening', chapter: 'Opening', scene: 'field', transition: { type: 'dip', dur: 2 },
      beats: [{ dur: 2.4, text: [{ pos: 'chapter', kind: 'chapter', text: 'Chapter title' }] }] },
    { id: 'bars', chapter: 'Part one', scene: 'bars', transition: 'crossfade',
      data: { values: [12, 30], labels: ['A', 'B'], max: 50, grow: 1, note: 'Source: ...' },
      beats: [
        { dur: 1.2, text: [{ pos: 'top-left', kind: 'headline', text: 'Headline' }] },
        { dur: 3.2, text: [{ pos: 'top-left', kind: 'body', text: 'The bars grow in this beat (data.grow: 1).' }] },
        { dur: 1.6, focus: 1 },                               // bring bar 1 forward
      ] },
  ],
});
```

- A beat: `dur` (seconds to arrive), `delay`, `hold` (default: reading time from its words), `ease`, `text`, and for
  data scenes `focus`. Text is shown exactly as written.
- Text positions: `center`, `chapter`, `quote` (these share the middle), `lower-third`, `top-left`, `top-right`,
  `bottom-left`, `bottom-right`. Kinds: `body`, `headline`, `chapter`, `quote`, `source`, `number`, `note`. Restyle
  with CSS variables on `.eo-root`: `--eo-ink`, `--eo-bg`, `--eo-font`, `--eo-display`, `--eo-serif`, `--eo-accent`.
- A new scene is a cartridge in `DHS.gl.scenes` (`frag`, `layout`, `labels`); a new transition is a shader in
  `DHS.gl.transitions`. The comments at the top of `gl/scenes.js` and `gl/transitions.js` give the contract.
- Before review: `node tools/essay-qa.js essay.html out/` writes the stills and a pass/fail report (flashes,
  WCAG contrast, page errors). EOMD's demo essay (`engine/essay-demo/`, built by `tools/build_essay_demo.py` into
  `players/essay-demo.html`) shows every part with placeholder words and made-up numbers.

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
