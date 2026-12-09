// engine/tools/army-check.js: checks the letter army (engine/src/gl/army.js) and every preset in
// engine/src/gl/army-presets.js, with no browser. Run from the repo root: node engine/tools/army-check.js
// (CI runs it). Prints one line per formation and shade, and exits 1 on any problem.
//   pure       the same time gives the same troops (so seeks, stills and MP4 frames match playback)
//   count      letters x (echoes + 1) copies, drawn back to front
//   colours    no copy changes colour over time (nothing can flash; only places move)
//   jumps      no copy moves more than 0.6 em between two frames at 60 a second (no pops or teleports)
//   settles    after the arrival every lead letter is within a step's height of its place
//   order      the last letter of a line arrives first by default; order 'first' brings the first letter first
//   shades     every colour is a valid hex, the lead is lighter than the back of the ramp
'use strict';
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
require(path.join(ROOT, 'engine/src/gl/army-presets.js'));
require(path.join(ROOT, 'engine/src/gl/army.js'));
const A = globalThis.DHS.gl.army;

// five letters in a row, 100 px each, as DHS.gl.type's T.layout gives them (only these fields are read)
const runs = 'words'
  .split('')
  .map((text, i) => ({ text, x: 100 + i * 70, y: 100, w: 60, h: 120, size: 100, index: i }));
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const problems = [];
const bad = (m) => problems.push(m);

Object.keys(A.SHADES).forEach((name) => {
  const { shade } = A.recipe({ shade: name });
  const all = [shade.lead, shade.line, ...shade.ramp];
  if (all.some((c) => c.some((v) => !(v >= 0 && v <= 1)))) bad(`shade ${name}: a colour is not a valid hex`);
  if (lum(shade.lead) <= lum(shade.ramp[shade.ramp.length - 1]))
    bad(`shade ${name}: lead is not lighter than the back`);
  console.log(`shade ${name}: ok`);
});

Object.keys(A.FORMATIONS).forEach((name) => {
  const spec = { formation: name, shade: 'pink' };
  const { f } = A.recipe(spec);
  const key = (tr) => tr.j + ':' + tr.k;
  const enterEnd = f.enter ? f.enter.dur + f.enter.stagger * runs.length : 0;
  let worstJump = 0,
    colourChanged = false;
  let prev = null;
  for (let fr = 0; fr <= 60 * (enterEnd + 4); fr++) {
    const t = fr / 60,
      tr = A.march(runs, spec, t);
    if (fr % 37 === 0) {
      const again = A.march(runs, spec, t);
      if (
        JSON.stringify(again.map((x) => [x.dx, x.dy, x.s, x.r])) !==
        JSON.stringify(tr.map((x) => [x.dx, x.dy, x.s, x.r]))
      )
        bad(`${name}: not pure at t=${t.toFixed(2)}`);
    }
    if (tr.length !== runs.length * (f.echoes + 1))
      bad(`${name}: ${tr.length} copies, expected ${runs.length * (f.echoes + 1)}`);
    for (let i = 1; i < tr.length; i++)
      if (A.backToFront(tr[i - 1], tr[i]) > 0) {
        bad(`${name}: not back to front at t=${t.toFixed(2)}`);
        break;
      }
    const m = new Map(tr.map((x) => [key(x), x]));
    if (prev)
      prev.forEach((p, k) => {
        const c = m.get(k);
        const d = Math.hypot(c.dx - p.dx, c.dy - p.dy) / 100;
        worstJump = Math.max(worstJump, d);
        if (c.fill.some((v, i) => v !== p.fill[i])) colourChanged = true;
      });
    prev = m;
    if (Math.abs(t - (enterEnd + 1)) < 1e-9) {
      const leads = tr.filter((x) => x.k === 0);
      const amp = (f.bob && f.bob.amp) || 0;
      leads.forEach((l) => {
        if (Math.abs(l.dx) > 1 || Math.abs(l.dy) > amp * 100 + 1)
          bad(`${name}: letter ${l.j} not in place after arriving`);
      });
    }
  }
  if (worstJump > 0.6) bad(`${name}: a copy jumps ${worstJump.toFixed(2)} em in one frame`);
  if (colourChanged) bad(`${name}: a copy changes colour over time`);
  console.log(`formation ${name}: ${f.echoes} echoes, worst move ${worstJump.toFixed(3)} em a frame`);
});

// arrival order: by default the last letter of a line arrives first (the front of a charge); order 'first' reverses
// it; the order is counted within each line. Measured as how far each lead letter still has to go, mid-arrival.
const still = (rs, spec) => {
  const { f } = A.recipe(spec);
  return A.march(rs, Object.assign({ still: true }, spec), f.enter.dur * 0.25)
    .filter((x) => x.k === 0)
    .sort((a, b) => a.j - b.j)
    .map((l) => Math.hypot(l.dx, l.dy));
};
// early (a quarter of the way), before any easing overshoot carries a letter past its place
const falling = (d) => d.every((v, i) => !i || v < d[i - 1] - 0.5);
Object.keys(A.FORMATIONS).forEach((name) => {
  if (!A.FORMATIONS[name].enter) return;
  if (!falling(still(runs, { formation: name }))) bad(`${name}: the last letter does not arrive first`);
  if (!falling(still(runs, { formation: name, order: 'first' }).reverse()))
    bad(`${name}: order 'first' does not bring the first letter first`);
});
{
  const twoLines = runs.map((r, i) => Object.assign({}, r, { line: i < 3 ? 0 : 1 }));
  const d = still(twoLines, { formation: 'march' });
  if (!falling(d.slice(0, 3)) || !falling(d.slice(3)) || Math.abs(d[2] - d[4]) > 0.5)
    bad('arrival order is not counted within each line');
}
console.log('arrival order: ok (last letter first by default, first letter first on order: "first", per line)');

if (problems.length) {
  console.log('\nProblems:\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log('\nAll good.');
