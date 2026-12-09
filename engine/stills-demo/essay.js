/* STILLS DEMO: shows hosted JPGs (loaded via URL, never base64-inlined) in 3D flying-camera scenes.
   In production on GitHub Pages, mediaBase points to relative assets or your github.io URL (crossOrigin="anonymous").
   Override at runtime with ?mediaBase=https://... to test cross-origin GitHub Pages loading. */
// prettier-ignore
const ESSAY = {
  lang: 'en',
  mediaBase: '../media/stills-demo/',
  media: [
    { id: 'plate1', src: '01.jpg', aspect: 16 / 9 },
    { id: 'plate2', src: '02.jpg', aspect: 4 / 3 },
    { id: 'plate3', src: '03.jpg', aspect: 3 / 2 },
    { id: 'plate4', src: '04.jpg', aspect: 4 / 5 },
  ],
  lens: { bloom: 0.08, threshold: 0.88, streak: 0, fringe: 0.25, vignette: 0.28, grain: 0.015, tone: 'none' },
  sound: { bed: { seed: 11 } },
  type: { chapter: 'rise', headline: { arrive: 'blur', by: 'word' }, takeaway: { arrive: 'track', by: 'line' } },
  scenes: [
    { id: 'opening', chapter: 'opening', scene: 'field', data: { tint: [0.9, 0.86, 0.8] }, transition: { type: 'dip', dur: 1.8 },
      beats: [{ dur: 2.2 }] },
    { id: 'gallery', chapter: 'gallery', scene: 'stills', transition: { type: 'crossfade', dur: 2 },
      data: { mode: 'gallery', items: ['plate1', 'plate2', 'plate3', 'plate4'], note: 'Demo plates, loaded via URL' },
      beats: [
        { dur: 1.6, focus: 0 },
        { dur: 2.0, focus: 1 },
        { dur: 2.0, focus: 2 },
        { dur: 2.0, focus: 3 },
      ] },
    { id: 'corridor', chapter: 'corridor', scene: 'stills', transition: { type: 'push', dur: 1.8 },
      data: { mode: 'corridor', items: ['plate1', 'plate3', 'plate2', 'plate4'], note: 'Corridor flight mode' },
      beats: [
        { dur: 1.8, focus: 0 },
        { dur: 2.0, focus: 1 },
        { dur: 2.0, focus: 2 },
      ] },
    { id: 'sources', chapter: 'sources', type: 'sources', perPage: 3, data: { tint: [0.8, 0.8, 0.8], drift: 0.2 },
      transition: { type: 'dip', dur: 1.8 } },
    { id: 'takeaway', chapter: 'close', scene: 'field', data: { tint: [0.9, 0.86, 0.8], drift: 0.2 }, transition: { type: 'crossfade', dur: 2 },
      beats: [{ dur: 2.2 }] },
  ],
};
