/* EOMD kit: tools/essay-qa.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/tools/essay-qa.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
// ESSAY QA: stills and checks for an essay player (the kit's DHS.essay), for fresh-eyes review (brief/CRAFT.md §11)
// and before an MP4. Uses the player's test hooks (?manual, window.EOMD_ESSAY: seek, trans, perf, flashCheck, contrast).
//   node tools/essay-qa.js <player.html> <outDir> [W H] [query, e.g. lang=es]
// Run it at a landscape and a portrait size (e.g. 1920 1080 and 390 844): scenes and words lay out differently.
// Writes to outDir:
//   s<scene>-<id>-b<beat>-shown.png / -end.png   every beat, fully arrived and at the end of its hold
//   s<scene>-<id>-trans-25.png / 50 / 75         every transition at 0.25, 0.5, 0.75
//   report.md + report.json                      flash check per transition (3-per-second rule), WCAG contrast of
//                                                every text block against the brightest and darkest picture under it
//                                                (sampled through the beat), words or labels overlapping or cut off
//                                                (same samples), GPU letters drawn where the HTML put them
//                                                (E.typeCheck) and their flicker (E.typeFlicker), the sound bed starting from "Begin with sound",
//                                                ms per frame per scene, page errors
// Exit code 1 if anything fails (a page error, a flash, contrast under AA).
const { chromium } = require('playwright');
const http = require('http');
const path = require('path');
const fs = require('fs');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};

const findServeRoot = (filePath) => {
  let dir = path.dirname(filePath);
  while (true) {
    if (fs.existsSync(path.join(dir, '.git'))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) return path.dirname(filePath);
    dir = parent;
  }
};

const startServer = (root) =>
  new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const target = path.resolve(root, '.' + urlPath);
      if (target !== root && !target.startsWith(root + path.sep)) {
        res.writeHead(403);
        return res.end();
      }
      fs.readFile(target, (err, data) => {
        if (err) {
          res.writeHead(404);
          return res.end();
        }
        const ext = path.extname(target).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
        res.end(data);
      });
    });
    server.listen(0, '127.0.0.1', () => resolve(server));
  });

(async () => {
  const [, , file, outDir, W = '1280', H = '720', extra = ''] = process.argv;
  const q = (base) => base + (extra ? (base.includes('?') ? '&' : '?') + extra : '');
  if (!file || !outDir) {
    console.log('usage: node tools/essay-qa.js <player.html> <outDir> [W H]');
    process.exit(2);
  }
  fs.mkdirSync(outDir, { recursive: true });
  const absFile = path.resolve(file);
  const serveRoot = findServeRoot(absFile);
  const server = await startServer(serveRoot);
  const baseUrl =
    `http://127.0.0.1:${server.address().port}/` +
    path.relative(serveRoot, absFile).split(path.sep).map(encodeURIComponent).join('/');
  const b = await chromium.launch({
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const errors = [];
  const open = async (query, opts = {}) => {
    const p = await b.newPage({
      viewport: { width: +W, height: +H },
      reducedMotion: opts.reduced ? 'reduce' : 'no-preference',
    });
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await p.goto(baseUrl + query);
    await p.waitForFunction('window.EOMD_ESSAY', null, { timeout: 30000 });
    await p.evaluate(() => window.EOMD_ESSAY.ready || null);
    return p;
  };
  const p = await open(q('?manual'));
  const info = await p.evaluate(() => {
    const E = window.EOMD_ESSAY;
    return {
      gl: !!(E.host && E.host.ok),
      scenes: E.TL.scenes.map((S) => ({
        id: S.id,
        trans: S.trans,
        beats: S.beats.map((B) => ({ start: B.start, shown: B.shown, end: B.end, hold: B.hold })),
      })),
      total: E.TL.total,
      lang: E.lang,
      langs: E.langs,
    };
  });
  const report = {
    file,
    size: [+W, +H],
    query: extra,
    lang: info.lang,
    langs: info.langs,
    layout: [],
    gl: info.gl,
    total: info.total,
    stills: [],
    flashes: [],
    contrast: [],
    type: [],
    perf: [],
    errors,
  };
  report.typeFlicker = await p.evaluate(() => (window.EOMD_ESSAY.typeFlicker ? window.EOMD_ESSAY.typeFlicker() : []));
  const name = (i, rest) => `s${String(i + 1).padStart(2, '0')}-${info.scenes[i].id}-${rest}.png`;

  for (let i = 0; i < info.scenes.length; i++) {
    const S = info.scenes[i];
    if (S.trans.dur > 0)
      for (const q of [0.25, 0.5, 0.75]) {
        await p.evaluate(([i, q]) => window.EOMD_ESSAY.trans(i, q), [i, q]);
        const f = name(i, 'trans-' + Math.round(q * 100));
        await p.screenshot({ path: path.join(outDir, f) });
        report.stills.push(f);
      }
    for (let j = 0; j < S.beats.length; j++) {
      for (const w of ['shown', 'end']) {
        await p.evaluate(([i, j, w]) => window.EOMD_ESSAY.seek(i, j, w), [i, j, w]);
        const f = name(i, `b${j + 1}-${w}`);
        await p.screenshot({ path: path.join(outDir, f) });
        report.stills.push(f);
        // GPU letters: once every unit has arrived, each word has ink in its HTML box and little lands outside
        if (w === 'shown') {
          const tc = await p.evaluate(() => (window.EOMD_ESSAY.typeCheck ? window.EOMD_ESSAY.typeCheck() : []));
          tc.forEach((r) => report.type.push(Object.assign({ scene: S.id, beat: j + 1 }, r)));
        }
      }
      // contrast: sample through the beat (arrival done .. end of hold), keep the worst
      const c = await p.evaluate(
        ([i, j, B]) => {
          const E = window.EOMD_ESSAY;
          if (!E.contrast) return null;
          const worst = {},
            lay = {};
          for (let k = 0; k <= 4; k++) {
            E.at(B.shown + ((B.end - 1e-3 - B.shown) * k) / 4);
            for (const r of E.contrast()) {
              if (!worst[r.key] || r.ratio < worst[r.key].ratio) worst[r.key] = r;
            }
            for (const x of E.layoutCheck ? E.layoutCheck() : []) lay[x.problem + x.a + (x.b || '')] = x;
          }
          return { contrast: Object.values(worst), layout: Object.values(lay) };
        },
        [i, j, S.beats[j]]
      );
      if (c) {
        c.contrast.forEach((r) => report.contrast.push(Object.assign({ scene: S.id, beat: j + 1 }, r)));
        c.layout.forEach((r) => report.layout.push(Object.assign({ scene: S.id, beat: j + 1 }, r)));
      }
    }
    if (info.gl)
      report.perf.push({ scene: S.id, msPerFrame: await p.evaluate((i) => window.EOMD_ESSAY.perf(i, 5), i) });
  }
  // flash check: each transition stepped at 60 fps (the picture only; the text layer is checked by its own rules)
  if (info.gl) {
    const small = await open(q('?manual'));
    await small.setViewportSize({ width: 320, height: 180 });
    for (let i = 0; i < info.scenes.length; i++) {
      if (!info.scenes[i].trans.dur) continue;
      const r = await small.evaluate((i) => window.EOMD_ESSAY.flashCheck && window.EOMD_ESSAY.flashCheck(i), i);
      if (r) report.flashes.push(Object.assign({ scene: info.scenes[i].id, type: info.scenes[i].trans.type }, r));
    }
    // reduced motion: the transitions the viewer actually gets
    const red = await open(q('?manual'), { reduced: true });
    report.reducedMotion = await red.evaluate(() =>
      window.EOMD_ESSAY.TL.scenes.map((S) =>
        window.EOMD_ESSAY.host.transitionFor ? window.EOMD_ESSAY.host.transitionFor(S.trans.type) : S.trans.type
      )
    );
  }
  // sound: press "Begin with sound" like a viewer, wait for the bed to render and start
  const sp = await open(q(''));
  if (await sp.evaluate(() => !!window.EOMD_ESSAY.sound)) {
    const t0 = Date.now();
    await sp.click('.eo-start button[data-s="1"]');
    await sp
      .waitForFunction(() => ['playing', 'failed'].includes(window.EOMD_ESSAY.state().sound), null, { timeout: 120000 })
      .catch(() => {});
    report.sound = await sp.evaluate(() => {
      const S = window.EOMD_ESSAY.sound,
        r = S.result;
      return {
        status: S.status,
        lufs: r ? +r.lufs.toFixed(2) : null,
        samplePeakDb: r ? +r.samplePeakDb.toFixed(2) : null,
        via: r ? r.via : null,
        smallSpeakerLufs: r && r.smallSpeakerLufs != null ? +r.smallSpeakerLufs.toFixed(2) : null,
        seconds: r ? r.seconds : null,
      };
    });
    report.sound.readySeconds = +((Date.now() - t0) / 1000).toFixed(1);
  }
  await b.close();
  server.close();

  const bad = [];
  if (errors.length) bad.push(errors.length + ' page error(s)');
  report.layout.forEach((x) =>
    bad.push(
      `layout: ${x.scene} beat ${x.beat}: ${x.problem} "${String(x.a).slice(0, 30)}"${x.b ? ` / "${String(x.b).slice(0, 30)}"` : ''}`
    )
  );
  if (report.sound && report.sound.status !== 'playing') bad.push('sound: ' + report.sound.status);
  // small speakers: what a phone or laptop plays (above 300 Hz) must be within 6 dB of the full band
  if (report.sound && report.sound.smallSpeakerLufs != null) {
    report.sound.smallSpeakerGapDb = +(report.sound.lufs - report.sound.smallSpeakerLufs).toFixed(1);
    if (report.sound.smallSpeakerGapDb > 6)
      bad.push(
        `sound: ${report.sound.smallSpeakerGapDb} dB quieter above 300 Hz (phone and laptop speakers lose it; keep within 6 dB)`
      );
  }
  report.typeFlicker
    .filter((x) => !x.pass)
    .forEach((x) => bad.push(`type flicker: ${JSON.stringify(x.spec)} ${x.perSecond} per second (3 at most)`));
  report.type
    .filter((x) => !x.pass)
    .forEach((x) =>
      bad.push(
        `type: ${x.scene} beat ${x.beat} "${String(x.text).slice(0, 30)}": ${x.inked}/${x.words} words drawn, ${(x.stray * 100).toFixed(1)}% of ink outside the words`
      )
    );
  report.flashes.filter((f) => !f.pass).forEach((f) => bad.push(`flash: ${f.scene} (${f.type}) ${f.maxPerSecond}/s`));
  report.contrast
    .filter((c) => !c.pass)
    .forEach((c) =>
      bad.push(`contrast: ${c.scene} beat ${c.beat} "${c.text}" ${c.ratio.toFixed(2)}:1 (needs ${c.need}:1)`)
    );
  report.pass = !bad.length;
  fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2));
  const md = [
    `# Essay QA: ${path.basename(file)}`,
    ``,
    `${report.pass ? 'PASS' : 'FAIL'} · ${W}x${H} · ${info.lang}${info.langs && info.langs.length > 1 ? ' (tracks: ' + info.langs.join(', ') + ')' : ''} · WebGL2 ${info.gl ? 'yes' : 'no (fallback)'} · ${info.total.toFixed(1)} s · ${report.stills.length} stills`,
    ...bad.map((x) => '- ' + x),
    ``,
    `## Flashes (at most 3 a second; WCAG 2.3.1, picture luminance in a 16x9 grid)`,
    ...report.flashes.map(
      (f) =>
        `- ${f.scene} (${f.type}): ${f.maxPerSecond} per second, biggest step ${f.maxStep.toFixed(3)} ${f.pass ? 'ok' : 'FAIL'}`
    ),
    ``,
    `## Contrast (worst frame of each beat; AA: 4.5:1, large text 3:1)`,
    ...report.contrast.map(
      (c) =>
        `- ${c.scene} b${c.beat} ${c.kind} "${c.text.slice(0, 40)}": ${c.ratio.toFixed(2)}:1 against the ${c.against} pixel ${c.pass ? 'ok' : 'FAIL'}`
    ),
    ``,
    `## Layout (words and labels overlapping or cut off, sampled through every beat)`,
    ...(report.layout.length
      ? report.layout.map(
          (x) =>
            `- ${x.scene} b${x.beat}: ${x.problem} "${String(x.a).slice(0, 40)}"${x.b ? ` / "${String(x.b).slice(0, 40)}"` : ''}`
        )
      : ['- none']),
    ``,
    `## GPU letters (drawn where the HTML put them: every word inked, under 2% of ink outside the words)`,
    ...(report.type.length
      ? report.type.map(
          (x) =>
            `- ${x.scene} b${x.beat} "${String(x.text).slice(0, 40)}": ${x.inked}/${x.words} words, ${(x.stray * 100).toFixed(1)}% outside ${x.pass ? 'ok' : 'FAIL'}`
        )
      : ['- none (the essay draws no letters on the GPU, or no WebGL2)']),
    ...report.typeFlicker.map(
      (x) => `- arrival ${JSON.stringify(x.spec)}: ${x.perSecond} flashes a second at worst ${x.pass ? 'ok' : 'FAIL'}`
    ),
    ``,
    `## Sound`,
    report.sound
      ? `- ${report.sound.status}: ${report.sound.lufs} LUFS, ${report.sound.smallSpeakerLufs} LUFS above 300 Hz (small speakers, ${report.sound.smallSpeakerGapDb} dB under; within 6 dB passes), sample peak ${report.sound.samplePeakDb} dBFS, ${report.sound.seconds} s loop, ready ${report.sound.readySeconds} s after Begin, rendered in ${report.sound.via} (true peak: tools/render-bed.js + ffmpeg)`
      : '- no sound in this essay',
    ``,
    `## Speed (ms a frame on this machine's GPU; SwiftShader in CI is far slower than a real one)`,
    ...report.perf.map((x) => `- ${x.scene}: ${x.msPerFrame == null ? '-' : x.msPerFrame.toFixed(1)}`),
    ``,
    `Reduced motion transitions: ${(report.reducedMotion || []).join(', ')}`,
  ].join('\n');
  fs.writeFileSync(path.join(outDir, 'report.md'), md + '\n');
  console.log(md);
  process.exit(report.pass ? 0 : 1);
})();
