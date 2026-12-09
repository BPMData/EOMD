// engine/tools/stills-check.js: checks DHS.gl.stills (engine/src/gl/stills.js) with no browser.
// Run from the repo root: node engine/tools/stills-check.js
//   resolveUrl  relative paths join mediaBase cleanly; absolute https:// and data: URLs stay untouched
//   pure        same (spec, t, p, aspect, motion) always produces the exact same 3D arrangement
//   order       cards are sorted back-to-front by viewZ
//   smooth      60 fps camera flight never jumps or flips between frames
//   aspect      wide (16:9), portrait (9:16), and ultrawide (21:9) all keep the focused card inside the viewport
'use strict';
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
require(path.join(ROOT, 'engine/src/gl/gl.js'));
require(path.join(ROOT, 'engine/src/gl/stills.js'));
const S = globalThis.DHS.gl.stills;

const problems = [];
const bad = (m) => problems.push(m);

// 1. URL resolution
const urlTests = [
  ['01.jpg', 'https://bpmdata.github.io/EOMD/media/qday', 'https://bpmdata.github.io/EOMD/media/qday/01.jpg'],
  ['./01.jpg', '../media/stills-demo/', '../media/stills-demo/01.jpg'],
  ['https://example.org/a.jpg', '../media/', 'https://example.org/a.jpg'],
  ['data:image/jpeg;base64,xx', 'https://example.org/', 'data:image/jpeg;base64,xx'],
];
for (const [src, base, want] of urlTests) {
  const got = S.resolveUrl(src, base);
  if (got !== want) bad(`resolveUrl(${src}, ${base}) -> ${got}, expected ${want}`);
}

const media = [
  { id: 'a', src: 'a.jpg', aspect: 16 / 9 },
  { id: 'b', src: 'b.jpg', aspect: 4 / 3 },
  { id: 'c', src: 'c.jpg', aspect: 3 / 2 },
  { id: 'd', src: 'd.jpg', aspect: 4 / 5 },
];
const spec = {
  data: { mode: 'gallery', items: ['a', 'b', 'c', 'd'] },
  beats: [{ focus: 0 }, { focus: 1 }, { focus: 2 }, { focus: 3 }],
};

// 2. Pure, sorted, smooth across modes & aspects
for (const mode of ['gallery', 'corridor', 'orbit']) {
  const sp = Object.assign({}, spec, { data: Object.assign({}, spec.data, { mode }) });
  for (const aspect of [16 / 9, 390 / 844, 21 / 9]) {
    let prevEye = null;
    for (let fr = 0; fr <= 240; fr++) {
      const t = fr / 60;
      const bIdx = Math.min(3, Math.floor(t));
      const p = [0, 1, 2, 3].map((j) => (j < bIdx ? 1 : j === bIdx ? t - bIdx : 0));
      const a = S.arrange(sp, t, p, aspect, 1, media);
      if (fr % 59 === 0) {
        const b = S.arrange(sp, t, p, aspect, 1, media);
        if (JSON.stringify(a.camera) !== JSON.stringify(b.camera))
          bad(`${mode} (${aspect.toFixed(2)}): not pure at t=${t.toFixed(2)}`);
      }
      if (a.cards.length !== 4) bad(`${mode}: expected 4 cards, got ${a.cards.length}`);
      for (let i = 1; i < a.cards.length; i++) {
        if (a.cards[i - 1].viewZ > a.cards[i].viewZ + 1e-6) {
          bad(`${mode}: cards not sorted back-to-front at t=${t.toFixed(2)}`);
          break;
        }
      }
      if (prevEye) {
        const step = Math.hypot(
          a.camera.eye[0] - prevEye[0],
          a.camera.eye[1] - prevEye[1],
          a.camera.eye[2] - prevEye[2]
        );
        if (step > 0.35) bad(`${mode} (${aspect.toFixed(2)}): camera jumped ${step.toFixed(3)} in one frame`);
      }
      prevEye = a.camera.eye;

      // Focused card settled in viewport at end of beat
      if (fr % 60 === 59) {
        const focusCard = a.cards.find((c) => c.idx === a.active);
        const bd = focusCard && focusCard.bounds;
        if (!bd || bd.l < -aspect / 2 - 0.02 || bd.r > aspect / 2 + 0.02 || bd.b < -0.52 || bd.t > 0.52)
          bad(`${mode} (${aspect.toFixed(2)}): focused card ${a.active} clipped bounds ${JSON.stringify(bd)}`);
      }
    }
  }
}

// 3. Reduced motion reduces drift amplitude
const mFull = S.arrange(spec, 1.3, [1, 0, 0, 0], 16 / 9, 1, media);
const mRest = S.arrange(spec, 1.3, [1, 0, 0, 0], 16 / 9, 0.15, media);
const mZero = S.arrange(spec, 1.3, [1, 0, 0, 0], 16 / 9, 0, media);
if (Math.abs(mRest.camera.eye[0] - mZero.camera.eye[0]) >= Math.abs(mFull.camera.eye[0] - mZero.camera.eye[0]))
  bad('reduced motion did not dampen camera drift');

if (problems.length) {
  console.error('stills-check FAILED:\n' + problems.map((x) => '  - ' + x).join('\n'));
  process.exit(1);
}
console.log('stills-check: ok (resolveUrl, purity, back-to-front, 60fps smoothness, aspect fit, reduced motion)');
