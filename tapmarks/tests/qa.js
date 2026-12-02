// TAP MARKS QA: loads tapmarks.html in headless Chromium with a made-up click track (clicks at known times over a
// quiet hum) and checks the timing fix, real key presses while playing, holds, undo, delete, dragging, the on/off
// switch, export/import and the per-song autosave. Writes a screenshot and report.json to outDir.
//   node tapmarks/tests/qa.js [outDir]
// Needs Playwright (npm i playwright). CHROME_PATH=/path/to/chrome uses that browser instead of Playwright's own.
// Exit code 1 if any check fails. Real speakers, real keyboards and real songs are still a person's job.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const SR = 48000;
const DUR = 12;
const CLICKS = [1.0, 1.5, 2.0, 2.5, 3.25, 4.0, 4.5, 5.0, 6.0, 7.0, 7.5, 8.0, 9.0, 10.0];
const QUIET = [10.4, 11.4]; // a stretch with no clear hit: taps here must stay where they were pressed

function clickTrack() {
  const n = SR * DUR;
  const x = new Float32Array(n);
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff) * 2 - 1;
  for (let i = 0; i < n; i++) {
    const t = i / SR;
    x[i] = 0.05 * Math.sin(2 * Math.PI * 110 * t) + 0.03 * Math.sin(2 * Math.PI * 165 * t) + 0.004 * rnd();
  }
  for (const c of CLICKS) {
    const s0 = Math.round(c * SR);
    for (let i = 0; i < SR * 0.08; i++) {
      const e = Math.exp(-i / (SR * 0.012));
      x[s0 + i] += 0.7 * e * (0.6 * rnd() + 0.4 * Math.sin((2 * Math.PI * 1800 * i) / SR));
    }
  }
  // 16-bit mono WAV
  const buf = Buffer.alloc(44 + n * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write('WAVEfmt ', 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(SR, 24);
  buf.writeUInt32LE(SR * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, x[i])) * 32767), 44 + i * 2);
  return buf;
}

(async () => {
  const outDir = process.argv[2] || 'tapmarks-qa';
  fs.mkdirSync(outDir, { recursive: true });
  const wav = clickTrack();
  fs.writeFileSync(path.join(outDir, 'clicks.wav'), wav);
  const b64 = wav.toString('base64');
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push({ name, ok: !!ok, detail });
    console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ': ' + detail : ''));
  };
  const b = await chromium.launch({
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--autoplay-policy=no-user-gesture-required'],
  });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const file = 'file://' + path.resolve(__dirname, '..', 'tapmarks.html');
  const load = async () => {
    await page.goto(file);
    await page.waitForFunction('window.TAPMARKS');
    await page.evaluate(async (b64) => {
      const bin = atob(b64);
      const u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      await window.TAPMARKS.load(u.buffer, 'clicks.wav');
    }, b64);
    await page.waitForFunction('window.TAPMARKS.ready()', null, { timeout: 60000 });
  };
  const T = (fn, arg) => page.evaluate(fn, arg);

  await load();

  // 1. clear hits found where the clicks are, and nowhere else
  const onsets = await T(() => window.TAPMARKS.clearOnsets().map((o) => o.t));
  const errs = CLICKS.map((c) => Math.min(...onsets.map((o) => Math.abs(o - c))) * 1000);
  check(
    'every click found as a clear hit, within 2 ms',
    Math.max(...errs) <= 2,
    'worst ' + Math.max(...errs).toFixed(1) + ' ms'
  );
  const extra = onsets.filter((o) => Math.min(...CLICKS.map((c) => Math.abs(o - c))) > 0.02);
  check('no clear hits where there are no clicks', extra.length === 0, extra.length + ' extra');

  // 2. taps a bit off snap to the click; taps with nothing near stay put
  const offs = [0.06, -0.03, 0.045, 0.09, -0.07];
  const taps = offs.map((o, i) => ({ key: 'Space', tap: CLICKS[i] + o, want: CLICKS[i] }));
  taps.push({ key: 'K', tap: QUIET[0], want: QUIET[0] }, { key: 'K', tap: QUIET[1], want: QUIET[1] });
  await T((taps) => taps.forEach((t) => window.TAPMARKS.tapAt(t.key, t.tap)), taps);
  let marks = await T(() => window.TAPMARKS.state.marks.map((m) => ({ ...m })));
  const snapErr = taps.map((t, i) => Math.abs(marks[i].t - t.want) * 1000);
  check(
    'late and early taps snap onto the click (within 2 ms)',
    snapErr.slice(0, 5).every((e) => e <= 2),
    snapErr.map((e) => e.toFixed(1)).join(', ')
  );
  check(
    'taps with no clear hit nearby stay where pressed',
    marks[5].fix === 'tapped' && snapErr[5] < 1 && snapErr[6] < 1
  );
  check(
    'the press time is kept',
    marks.every((m, i) => Math.abs(m.tap - taps[i].tap) < 0.0011)
  );

  // 3. timing fix off: exactly as pressed; back on: snapped again
  await T(() => window.TAPMARKS.setFix(false));
  marks = await T(() => window.TAPMARKS.state.marks.map((m) => ({ ...m })));
  check(
    'timing fix off uses every tap as pressed',
    marks.every((m) => m.t === m.tap && m.fix === 'tapped')
  );
  await T(() => window.TAPMARKS.setFix(true));
  marks = await T(() => window.TAPMARKS.state.marks.map((m) => ({ ...m })));
  check(
    'timing fix back on snaps them again',
    marks.slice(0, 5).every((m) => m.fix === 'snapped')
  );
  // a tap beyond the reach doesn't snap
  await T(() => window.TAPMARKS.setFix(true, 40));
  marks = await T(() => window.TAPMARKS.state.marks.map((m) => ({ ...m })));
  check(
    'a 60 ms-off tap does not snap when the reach is 40 ms',
    marks[0].fix === 'tapped' && marks[1].fix === 'snapped'
  );
  await T(() => window.TAPMARKS.setFix(true, 100));

  // 4. undo, redo, take back the last mark
  const n0 = marks.length;
  await T(() => window.TAPMARKS.deleteLast());
  let n = await T(() => window.TAPMARKS.state.marks.length);
  check('Backspace takes back the last mark', n === n0 - 1);
  await T(() => window.TAPMARKS.undo());
  n = await T(() => window.TAPMARKS.state.marks.length);
  check('undo brings it back', n === n0);

  // 5. real key presses while the song plays (headless timing, so loose limits)
  await T(() => window.TAPMARKS.state.marks.splice(0));
  await page.keyboard.press('Home');
  await page.keyboard.press('Enter');
  await page.waitForFunction('window.TAPMARKS.playing() && window.TAPMARKS.pos() > 0.05');
  const pressed = [];
  for (const c of CLICKS.slice(0, 8)) {
    // aim 40 ms after each click, like a person reacting a little late
    for (;;) {
      const p = await T(() => window.TAPMARKS.pos());
      if (p >= c + 0.04) break;
      await page.waitForTimeout(Math.max(0, Math.min(40, (c + 0.04 - p) * 1000 - 8)));
    }
    if (c === 4.0) {
      await page.keyboard.down('h');
      await page.waitForTimeout(400);
      await page.keyboard.up('h');
    } else await page.keyboard.press('Space');
    pressed.push(c);
  }
  await page.keyboard.press('Enter');
  const playedMarks = await T(() => window.TAPMARKS.state.marks.map((m) => ({ ...m })));
  check(
    'a mark for every key press while playing',
    playedMarks.length === pressed.length,
    playedMarks.length + ' of ' + pressed.length
  );
  const live = playedMarks.map((m) => ({
    key: m.key,
    raw: ((m.tap - nearest(m.tap)) * 1000).toFixed(0),
    err: ((m.t - nearest(m.t)) * 1000).toFixed(1),
    hold: m.hold,
  }));
  check(
    'live taps snapped onto the clicks (within 2 ms)',
    playedMarks.every((m) => Math.abs(m.t - nearest(m.t)) <= 0.002),
    JSON.stringify(live)
  );
  const held = playedMarks.find((m) => m.key === 'H');
  check(
    'holding a key records how long',
    held && held.hold > 0.3 && held.hold < 0.6,
    held ? 'held ' + held.hold + ' s' : 'no H mark'
  );
  const lanes = await T(() => window.TAPMARKS.state.lanes.map((l) => l.key));
  check('each key gets its own row', lanes.includes('Space') && lanes.includes('H'), lanes.join(','));

  // 6. drag a mark with the mouse, then double-click hands it back to the timing fix
  await page.keyboard.press('Home');
  const box = await page.locator('#view').boundingBox();
  const geo = await T(() => ({ li: window.TAPMARKS.state.lanes.findIndex((l) => l.key === 'Space') }));
  await page.screenshot({ path: path.join(outDir, 'tapmarks.png') });
  // find the mark's pixel by scanning: the lane row y and x from the hit test
  const y = box.y + 20 + 150 + geo.li * 30 + 15;
  let found = null;
  for (let x = box.x + 72; x < box.x + box.width; x += 2) {
    const id = await page.evaluate(
      ([x, y]) => {
        const ev = new PointerEvent('pointermove', { clientX: x, clientY: y, bubbles: true });
        document.getElementById('view').dispatchEvent(ev);
        return document.getElementById('view').style.cursor;
      },
      [x, y]
    );
    if (id === 'ew-resize') {
      found = x;
      break;
    }
  }
  check('a mark can be found under the mouse', found != null);
  if (found != null) {
    await page.mouse.move(found + 1, y);
    await page.mouse.down();
    const picked = await T(() => window.TAPMARKS.state.sel);
    const before = await T((id) => window.TAPMARKS.state.marks.find((x) => x.id === id).t, picked);
    await page.mouse.move(found + 21, y, { steps: 4 });
    await page.mouse.up();
    const after = await T((id) => {
      const m = window.TAPMARKS.state.marks.find((x) => x.id === id);
      return { t: m.t, moved: m.moved };
    }, picked);
    check('dragging moves the mark later', after.moved && after.t > before + 0.05, before + ' -> ' + after.t);
    await page.mouse.dblclick(found + 21, y);
    const back = await T((id) => window.TAPMARKS.state.marks.find((x) => x.id === id), picked);
    check('double-click hands it back to the timing fix', !back.moved && Math.abs(back.t - before) < 0.002, back.t);
  }

  // 7. notes per key, export, import
  await page.locator('.lane[data-key="H"] input[type=text]').fill('big splash and shake');
  await page
    .locator('.lane[data-key="H"] textarea')
    .fill('reserve the really aggressive splash and shake effect for this key');
  await page.keyboard.press('Escape');
  const text = await T(() => window.TAPMARKS.exportText());
  fs.writeFileSync(path.join(outDir, 'clicks.tapmarks.json'), text);
  const j = JSON.parse(text);
  check(
    'export is a Tap Marks file with the song, keys, notes and marks',
    j.format === 'eomd-tapmarks' &&
      j.audio.file === 'clicks.wav' &&
      j.keys.find((k) => k.key === 'H').note.startsWith('reserve') &&
      j.marks.length === playedMarks.length
  );
  check(
    'exported marks are in time order with t, tap and fix',
    j.marks.every((m, i) => (i === 0 || m.t >= j.marks[i - 1].t) && 't' in m && 'tap' in m && m.fix)
  );
  await T(() => window.TAPMARKS.state.marks.splice(0));
  await T((txt) => window.TAPMARKS.importText(txt), text);
  const re = await T(() => window.TAPMARKS.state.marks.length);
  check('import brings the marks back', re === j.marks.length);

  // 8. closing and reopening the page brings the marks back for the same song
  await page.waitForTimeout(700);
  await load();
  const kept = await T(() => ({
    n: window.TAPMARKS.state.marks.length,
    note: (window.TAPMARKS.state.lanes.find((l) => l.key === 'H') || {}).note,
  }));
  check(
    'marks and notes survive closing the page',
    kept.n === j.marks.length && kept.note && kept.note.startsWith('reserve'),
    JSON.stringify(kept)
  );

  check('no page errors', errors.length === 0, errors.join(' | '));
  await page.screenshot({ path: path.join(outDir, 'tapmarks-reopened.png') });
  await b.close();
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(results, null, 2));
  const bad = results.filter((r) => !r.ok);
  console.log(bad.length ? bad.length + ' check(s) failed' : 'all ' + results.length + ' checks passed');
  process.exit(bad.length ? 1 : 0);
})();

function nearest(t) {
  return CLICKS.reduce((a, c) => (Math.abs(c - t) < Math.abs(a - t) ? c : a), CLICKS[0]);
}
