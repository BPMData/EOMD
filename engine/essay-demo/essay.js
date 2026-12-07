/* DEMO ESSAY: placeholder content only. It shows what the kit's essay engine does; ProofEr owns real essays, their
   copy, figures and design. Every number here is MADE UP and labelled so on screen; no real figures belong here
   (they live in ProofEr's checked figures table). The words are in tracks/<lang>.json, not in this file. */
// Made-up rows: what a per-country data row looks like (part2 of row B is missing on purpose: drawn as no figure)
const ROWS = [
  { id: 'a', name: 'Placeholder country A', total: 1000, part1: 600, part2: 300 },
  { id: 'b', name: 'Placeholder country B', total: 400, part1: 120, part2: null },
];
// prettier-ignore
const ESSAY = {
  lang: 'en',
  lens: { bloom: 0.12, threshold: 0.85, streak: 0, fringe: 0.3, vignette: 0.28, grain: 0.015, tone: 'none' },
  sound: { bed: { seed: 7 } },
  // letters on the GPU (gl/type.js) for these kinds of text; everything else stays HTML words
  type: { chapter: 'rise', headline: { arrive: 'blur', by: 'word' }, number: 'drop', takeaway: { arrive: 'track', by: 'line' } }, // the default bed: -28 LUFS, body in 250 Hz-2 kHz so small speakers play it
  // a scene template: each data row becomes a short run of scenes (its words: track text "country#1", "country#2")
  templates: {
    country: {
      steps: [
        { scene: 'bars', fields: ['total', 'part1', 'part2'], data: { grow: 1 }, transition: { type: 'crossfade', dur: 2.2 },
          beats: [{ dur: 1.2 }, { dur: 3.2 }, { dur: 1.6, focus: 1 }] },
        { scene: 'nested', fields: ['total', 'part1'], data: { grow: 0 }, transition: { type: 'dissolve', dur: 2.2 },
          beats: [{ dur: 3 }] },
      ],
    },
  },
  scenes: [
    { id: 'opening', chapter: 'opening', scene: 'field', data: { tint: [0.9, 0.86, 0.8] }, transition: { type: 'dip', dur: 2 },
      beats: [{ dur: 2.4 }, { dur: 1.6 }] },
    { sequence: 'country', rows: ROWS, scale: 'all', transition: { type: 'crossfade', dur: 2.2 } },
    { id: 'tally', chapter: 'part1', scene: 'tally', transition: { type: 'wipe', dur: 1.8 },
      data: { count: 640, cols: 40, grow: 1, box: [0.4, 0.3, 0.94, 0.76] },
      beats: [{ dur: 1.2 }, { dur: 6, ease: 'linear' }] },
    { id: 'areas', chapter: 'part2', scene: 'areas', transition: { type: 'dissolve', dur: 2.4 },
      data: { values: [100, 400, 25] },
      beats: [{ dur: 2.6 }, { dur: 1.4 }] },
    { id: 'quote', chapter: 'part2', scene: 'field', data: { tint: [0.75, 0.8, 0.9], drift: 0.4 }, transition: { type: 'push', dur: 2 },
      beats: [{ dur: 2 }] },
    { id: 'sources', chapter: 'sources', type: 'sources', perPage: 3, data: { tint: [0.8, 0.8, 0.8], drift: 0.2 },
      transition: { type: 'dip', dur: 2 } },
    { id: 'takeaway', chapter: 'close', scene: 'field', data: { tint: [0.9, 0.86, 0.8], drift: 0.2 }, transition: { type: 'crossfade', dur: 2.4 },
      beats: [{ dur: 2.4 }] },
  ],
};
