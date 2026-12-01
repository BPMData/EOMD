/* DEMO ESSAY: placeholder content only. It shows what the kit's essay player can do; ProofEr owns real essays, their
   copy, figures and design. Every number here is MADE UP and labelled so on screen. No real figures belong here:
   those live in ProofEr's checked figures table. */
// prettier-ignore
const ESSAY = {
  title: 'Placeholder Motion Essay',
  subtitle: 'A demo of the EOMD kit. The words and numbers are placeholders, not facts.',
  lang: 'en',
  lens: { bloom: 0.12, threshold: 0.85, streak: 0, fringe: 0.3, vignette: 0.28, grain: 0.015, tone: 'none' },
  scenes: [
    {
      id: 'opening', chapter: 'Opening', scene: 'field', data: { tint: [0.9, 0.86, 0.8] },
      transition: { type: 'dip', dur: 2 },
      beats: [
        { dur: 2.4, text: [{ pos: 'chapter', kind: 'chapter', text: 'Placeholder chapter title' }] },
        { dur: 1.6, text: [{ pos: 'center', kind: 'body', text: 'This sentence stands in for the opening line of an essay. A real essay brings its own words, word for word.' }] },
      ],
    },
    {
      id: 'bars', chapter: 'Part one', scene: 'bars',
      data: { values: [12, 30, 21, 45, 8], labels: ['A', 'B', 'C', 'D', 'E'], max: 50, grow: 1, note: 'Made-up placeholder numbers' },
      transition: { type: 'crossfade', dur: 2.2 },
      beats: [
        { dur: 1.2, text: [{ pos: 'top-left', kind: 'headline', text: 'Five made-up values' }] },
        { dur: 3.2, text: [{ pos: 'top-left', kind: 'body', text: 'Each bar starts at zero and its height is exactly proportional to its value.' }] },
        { dur: 1.6, focus: 3, text: [{ pos: 'top-left', kind: 'body', text: 'One bar can be brought forward while the others step back.' }] },
      ],
    },
    {
      id: 'tally', chapter: 'Part one', scene: 'tally',
      data: { count: 640, cols: 40, grow: 1, box: [0.4, 0.3, 0.94, 0.76], note: 'Made-up placeholder count: one dot is one unit' },
      transition: { type: 'wipe', dur: 1.8 },
      beats: [
        { dur: 1.2, text: [{ pos: 'bottom-left', kind: 'number', text: '640' }, { pos: 'bottom-left', kind: 'body', text: 'A made-up count, one dot for each unit.' }] },
        { dur: 6, ease: 'linear', text: [{ pos: 'top-right', kind: 'body', text: 'The dots arrive slowly, at a steady pace, so the number has time to register.' }] },
      ],
    },
    {
      id: 'areas', chapter: 'Part two', scene: 'areas',
      data: { values: [100, 400, 25], labels: ['Placeholder X', 'Placeholder Y', 'Placeholder Z'], note: 'Made-up placeholder numbers' },
      transition: { type: 'dissolve', dur: 2.4 },
      beats: [
        { dur: 2.6, text: [{ pos: 'top-left', kind: 'headline', text: 'Areas, not widths' }] },
        { dur: 1.4, text: [{ pos: 'top-left', kind: 'body', text: 'A circle with four times the value has four times the area, so it is twice as wide, not four times.' }] },
      ],
    },
    {
      id: 'quote', chapter: 'Part two', scene: 'field', data: { tint: [0.75, 0.8, 0.9], drift: 0.4 },
      transition: { type: 'push', dur: 2 },
      beats: [
        { dur: 2, text: [{ pos: 'quote', kind: 'quote', text: '“A placeholder quotation sits here, set apart from the running text, with room around it.”' }, { pos: 'quote', kind: 'source', text: 'Placeholder source, placeholder date' }] },
      ],
    },
    {
      id: 'close', chapter: 'Close', scene: 'field', data: { tint: [0.9, 0.86, 0.8], drift: 0.2 },
      transition: 'cut',
      beats: [
        { dur: 1.2, text: [{ pos: 'center', kind: 'body', text: 'A hard cut ends the essay on a still frame.' }] },
        { dur: 1, text: [{ pos: 'bottom-left', kind: 'source', text: 'Sources: placeholder. A real essay lists every source here.' }] },
      ],
    },
  ],
};
