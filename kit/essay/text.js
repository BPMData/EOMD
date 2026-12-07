/* EOMD kit: essay/text.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/src/essay/text.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
/* ESSAY TEXT: the words over the picture, in HTML (sharp at any size, selectable by screen readers through the
   player's live region, and still there without WebGL2). A beat's text is a list of blocks:
     { pos, kind, text }
   pos   center, chapter, quote (these three share the middle), lower-third, top-left, top-right, bottom-left,
         bottom-right. Several blocks of one beat at one position stack (a big number and its caption).
         sources: a list of { title, url, note }; titles are working links (http/https), with their site shown
   kind  body, headline, chapter, quote, source, number, note, takeaway (the closing statement), sources
   The text is shown exactly as written; only its timing comes from it.

   Timing (a pure function of t, so seeks and stills match playback):
     - a beat's blocks at one position arrive word by word when the beat arrives (each word fades in over 0.6 s,
       about 0.09 s apart, closer for long text so all are in by the end of the beat's dur; a number arrives whole);
     - they stay until a later beat puts text at the same position (then they fade out over 0.5 s while the new
       text fades in), or until the scene ends (they fade out in the first 40% of the next transition);
     - prefers-reduced-motion: each group fades in whole over 0.3 s, nothing moves.
   Behind each group is a soft dark patch (a dark rounded box with soft edges, no glow) so the words hold on any picture.
   Data labels from the scene (DHS.gl.sceneLabels: values, categories, the placeholder note) are drawn here too.

   Letters on the GPU (DHS.gl.type, when inlined): essay.type picks kinds of text whose letters arrive one by one,
   e.g. { chapter: 'rise', headline: { arrive: 'blur', by: 'word' }, takeaway: 'fade' } (a string is the arrival
   style; see gl/type.js for styles and knobs). A beat can override it: { dur, type: { headline: 'drop' } }, or
   type: false for plain words. The HTML still lays the words out (wrapping, patch, screen readers, the checks);
   its letters go invisible and the GPU draws each one exactly where the browser put it, on a transparent canvas
   above the words. Without WebGL2, with ?type=0 (opts.gpuType false) or under prefers-reduced-motion, the same
   words show as HTML.

   const X = DHS.essayText.create(root, timeline, essay, { reduced, host, gpuType });
   X.render(state);  X.resize(w, h);  X.boxes();  X.hideGlyphs(on);
   X.typeFlicker()  ->  [{ spec, perSecond, pass }]  each GPU arrival the essay uses: its worst flashes a second
   X.typeCheck()  ->  [{ key, text, words, inked, stray, pass }]  every GPU-drawn word has ink inside its HTML box
                     and almost none lands outside the boxes (letters drawn where the HTML put them)
   X.contrast()  ->  [{ key, text, kind, ratio, need, against, pass }]  WCAG contrast of each visible group against
                     the brightest and darkest picture pixels under it, with the patch composited in
   Restyle with CSS variables on the player root: --eo-ink, --eo-font, --eo-display, --eo-serif, --eo-patch. */
(function (G) {
  'use strict';
  const DHS = (G.DHS = G.DHS || {});
  const doc = G.document;

  const SLOT = { center: 'middle', chapter: 'middle', quote: 'middle' };
  const PATCH = {
    sources: 0.6,
    takeaway: 0.45,
    body: 0.55,
    headline: 0.5,
    chapter: 0.42,
    quote: 0.5,
    source: 0.55,
    number: 0.45,
    note: 0.55,
    label: 0.68,
  };
  const CSS = `
.eo-text{position:absolute;inset:0;z-index:0;pointer-events:none;color:var(--eo-ink,#f3f0e8);--m:max(5vw,env(safe-area-inset-left));--mt:max(8vh,calc(env(safe-area-inset-top) + 66px));--mb:calc(max(8vh,env(safe-area-inset-bottom)) + 44px)}
.eo-pos{position:absolute;display:grid}
.eo-pos>.eo-g{grid-area:1/1;position:relative;padding:.9em 1.3em}
.eo-g>.eo-patch{position:absolute;inset:0;z-index:-1;border-radius:1.4em;background:rgba(0,0,0,var(--a));box-shadow:0 0 2.6em 1.2em rgba(0,0,0,var(--a))}
.eo-pos{z-index:0;isolation:isolate}
.eo-p-middle{left:50%;top:50%;transform:translate(-50%,-50%);width:min(30em,84vw);text-align:center}
.eo-g.eo-gp-quote{text-align:left}
.eo-p-lower-third{left:var(--m);right:var(--m);bottom:var(--mb);max-width:40em}
.eo-p-top-left{left:var(--m);top:var(--mt);width:min(28em,52vw)}
.eo-p-top-right{right:var(--m);top:var(--mt);width:min(28em,52vw)}
.eo-p-bottom-left{left:var(--m);bottom:var(--mb);width:min(28em,52vw)}
.eo-p-bottom-right{right:var(--m);bottom:var(--mb);width:min(28em,52vw);text-align:right}
.eo-b{margin:0}.eo-b+.eo-b{margin-top:.5em}
.eo-k-body{font-size:var(--eo-body,clamp(18px,1.1vw + 1.1vmin,34px));line-height:1.42;font-weight:400}
.eo-k-headline{font-family:var(--eo-display,inherit);font-size:clamp(26px,2vw + 2vmin,60px);line-height:1.12;font-weight:600;letter-spacing:-.01em}
.eo-k-chapter{font-family:var(--eo-display,inherit);font-size:clamp(30px,2.6vw + 2.4vmin,76px);line-height:1.1;font-weight:500;letter-spacing:.01em}
.eo-k-quote{font-family:var(--eo-serif,Georgia,"Times New Roman",serif);font-style:italic;font-size:clamp(22px,1.5vw + 1.5vmin,44px);line-height:1.35}
.eo-k-source{font-size:clamp(14px,.6vw + .8vmin,20px);line-height:1.4;opacity:.92}
.eo-k-number{font-family:var(--eo-display,inherit);font-size:clamp(44px,5vw + 4vmin,150px);line-height:1;font-weight:600;font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.eo-w{display:inline-block;will-change:opacity}
.eo-hide .eo-w,.eo-hide .eo-lb{color:transparent!important}
.eo-type{position:absolute;left:0;top:0;width:100%;height:100%;pointer-events:none;z-index:2}
.eo-gpu-on .eo-gpu .eo-w{-webkit-text-fill-color:transparent}
.eo-hide .eo-type{visibility:hidden}
.eo-lb{position:absolute;left:0;top:0;white-space:nowrap;font-size:clamp(13px,.5vw + .9vmin,22px);font-variant-numeric:tabular-nums;padding:.25em .6em;
 border-radius:.8em;
 background:rgba(0,0,0,${PATCH.label});box-shadow:0 0 .9em .4em rgba(0,0,0,${PATCH.label})}
.eo-lb.eo-k-value{font-weight:600;font-size:clamp(15px,.7vw + 1vmin,26px)}
.eo-lb.eo-k-note{font-size:clamp(12px,.4vw + .8vmin,17px);opacity:.95}
.eo-text a{pointer-events:auto;color:inherit;text-decoration:underline;text-decoration-thickness:1px;text-underline-offset:.18em}
.eo-text a:focus-visible{outline:2px solid var(--eo-accent,#e9e4d8);outline-offset:3px;border-radius:2px}
.eo-p-sources{left:var(--m);top:var(--mt);bottom:var(--mb);width:min(44em,90vw);align-content:start}
.eo-src{margin:.4em 0 0;padding-left:1.3em;font-size:clamp(15px,.55vw + .9vmin,22px);line-height:1.38}
.eo-src li{margin:0 0 .75em}
.eo-src-title{font-weight:600}
.eo-src-site{font-size:.86em}
.eo-src-note{display:block;margin-top:.15em}
.eo-k-takeaway{font-family:var(--eo-display,inherit);font-size:clamp(26px,2.2vw + 2.2vmin,64px);line-height:1.2;font-weight:500}
/* landscape screens 600 px tall or more (laptops at arm's length, TVs; not phones held sideways): labels, notes,
   source lines and the sources list get a floor tied to the screen's height, so they read at 1366x768 and 1920x1080
   (about 2.4% of the height for a label). Phone sizes don't change. */
@media (orientation:landscape) and (min-height:600px){
 .eo-lb{font-size:max(clamp(16px,.5vw + .9vmin,22px),2.4vh)}
 .eo-lb.eo-k-value{font-size:max(clamp(18px,.7vw + 1vmin,26px),2.8vh)}
 .eo-lb.eo-k-note{font-size:max(clamp(14px,.4vw + .8vmin,17px),2vh)}
 .eo-k-source{font-size:max(clamp(16px,.6vw + .8vmin,20px),2.1vh)}
 .eo-src{font-size:max(clamp(17px,.55vw + .9vmin,22px),2.6vh)}}
/* very wide screens (phones held sideways, ultrawide monitors; aspect 1.9 and up): the data takes the right 55%
   (DHS.gl.band), so corner text stacks in a left column */
@media (orientation:landscape) and (min-aspect-ratio:19/10){
 .eo-p-top-left,.eo-p-top-right,.eo-p-bottom-left,.eo-p-bottom-right,.eo-p-lower-third{left:var(--m);right:auto;width:min(28em,40vw);text-align:left}
 .eo-pos>.eo-g{padding:.6em 1em}}
/* portrait phones and tablets: corner positions go full width (the data band sits between them) */
@media (orientation:portrait){.eo-text{--m:max(6vw,env(safe-area-inset-left));--mt:max(6vh,calc(env(safe-area-inset-top) + 66px));--mb:calc(max(4vh,env(safe-area-inset-bottom)) + 92px)}
 .eo-p-top-left,.eo-p-top-right,.eo-p-bottom-left,.eo-p-bottom-right{width:auto;left:var(--m);right:var(--m);text-align:left}
 .eo-p-middle{width:88vw}.eo-pos>.eo-g{padding:.7em 1em}}
`;

  const el = (tag, cls, parent) => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (parent) parent.appendChild(e);
    return e;
  };
  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const smooth = (x) => ((x = clamp01(x)), x * x * (3 - 2 * x));

  function create(root, TL, essay, opts = {}) {
    const reduced = opts.reduced || (() => false),
      host = opts.host;
    if (!doc.getElementById('eo-text-css')) {
      const st = el('style', '', doc.head);
      st.id = 'eo-text-css';
      st.textContent = CSS;
    }
    const layer = el('div', 'eo-text', root);
    let W = 1,
      H = 1;

    // letters on the GPU: a transparent canvas above the words, when the essay asks for it and WebGL2 is there
    const TY = DHS.gl && DHS.gl.type;
    const styleFor = (kind, beat) => {
      if (!TY || beat.type === false) return null;
      const o = beat.type && beat.type[kind] !== undefined ? beat.type[kind] : essay.type ? essay.type[kind] : null;
      return o ? (typeof o === 'string' ? { arrive: o } : o) : null;
    };
    const wantGpu =
      TY &&
      opts.gpuType !== false &&
      (essay.scenes || []).some((sc) =>
        (sc.beats || []).some((b) => (b.text || []).some((x) => x && !x.items && styleFor(x.kind || 'body', b)))
      );
    let typeR = null,
      lgen = 1,
      gpuWas = false;
    if (wantGpu) {
      const cv = el('canvas', 'eo-type', layer);
      cv.setAttribute('aria-hidden', 'true');
      typeR = TY.create(cv);
      if (!typeR.ok) {
        cv.remove();
        typeR = null;
      } else {
        typeR.atlas.onchange = () => lgen++;
        if (doc.fonts && doc.fonts.addEventListener) doc.fonts.addEventListener('loadingdone', () => lgen++);
      }
    }

    // build every scene's groups once
    const scenes = essay.scenes.map((spec, i) => {
      const S = TL.scenes[i],
        box = el('div', '', layer);
      box.style.display = 'none';
      const posEls = {},
        groups = [];
      (spec.beats || []).forEach((b, j) => {
        const byPos = {};
        (b.text || []).forEach((x) => {
          const blk = typeof x === 'string' ? { text: x } : x;
          const pos = blk.pos || 'lower-third';
          (byPos[pos] = byPos[pos] || []).push(blk);
        });
        Object.keys(byPos).forEach((pos) => {
          // center, chapter and quote share the middle of the screen: a later one there replaces an earlier one
          const slot = SLOT[pos] || pos;
          if (!posEls[slot]) posEls[slot] = el('div', 'eo-pos eo-p-' + slot, box);
          const g = el('div', 'eo-g eo-gp-' + pos, posEls[slot]),
            patch = el('div', 'eo-patch', g);
          const kind0 = byPos[pos][0].kind || 'body';
          const alpha = Math.max(...byPos[pos].map((x) => PATCH[x.kind || 'body'] || 0.5));
          patch.style.setProperty('--a', String(alpha));
          const words = [],
            blocks = [];
          // exact text: words become spans, the whitespace between them is kept as it was
          const addWords = (parent, str, kind, gpu) => {
            const bw = [];
            String(str == null ? '' : str)
              .split(/(\s+)/)
              .forEach((part) => {
                if (!part) return;
                if (/^\s+$/.test(part)) return parent.appendChild(doc.createTextNode(part));
                const w = el('span', 'eo-w', parent);
                w.textContent = part;
                words.push({ el: w, whole: kind === 'number', last: '' });
                bw.push(w);
              });
            blocks.push({
              kind,
              text: String(str),
              words: bw,
              gpu: gpu || null,
              first: words.length - bw.length,
              p: parent,
            });
          };
          byPos[pos].forEach((blk) => {
            const kind = blk.kind || 'body';
            if (blk.items) {
              // a sources list: each title is a working link (http and https only), its site, and a short note
              const ol = el('ol', 'eo-b eo-src', g);
              blk.items.forEach((it) => {
                const li = el('li', '', ol),
                  ok = /^https?:\/\//i.test(it.url || '');
                const t = el(ok ? 'a' : 'span', 'eo-src-title', li);
                if (ok) {
                  t.href = it.url;
                  t.target = '_blank';
                  t.rel = 'noopener noreferrer';
                }
                addWords(t, it.title, 'source-title');
                if (ok) {
                  li.appendChild(doc.createTextNode(' '));
                  addWords(
                    el('span', 'eo-src-site', li),
                    new URL(it.url).hostname.replace(/^www\./, ''),
                    'source-site'
                  );
                }
                if (it.note) addWords(el('span', 'eo-src-note', li), it.note, 'source-note');
              });
              return;
            }
            const gpu = typeR ? styleFor(kind, b) : null;
            addWords(el('p', 'eo-b eo-k-' + kind + (gpu ? ' eo-gpu' : ''), g), blk.text, kind, gpu);
          });
          // the sources list is read by screen readers where it is (links); other words come from the live region
          if (!byPos[pos].some((b) => b.items)) g.setAttribute('aria-hidden', 'true');
          groups.push({
            pos: slot,
            beat: j,
            g,
            patch,
            words,
            blocks,
            alpha,
            kind: kind0,
            text: byPos[pos].map((x) => x.text).join(' '),
            start: S.beats[j].arrive,
            reveal: Math.max(1.2, S.beats[j].dur),
            out: null,
            last: '',
          });
        });
      });
      // when each group leaves: the next group at the same position, or the next scene's transition
      const nextS = TL.scenes[i + 1];
      groups.forEach((gr, k) => {
        const later = groups.slice(k + 1).find((x) => x.pos === gr.pos && x.beat > gr.beat);
        if (later) gr.out = [later.start, later.start + 0.5];
        else if (nextS)
          gr.out =
            nextS.trans.dur > 0
              ? [nextS.start, nextS.start + 0.4 * nextS.trans.dur]
              : [nextS.start - 1e-6, nextS.start];
        else gr.out = null; // the last scene's words stay to the end
      });
      return { box, groups, labels: [], lbBox: el('div', '', box) };
    });

    const setOp = (o, e, v) => {
      const s = v.toFixed(3);
      if (o.last !== s) {
        e.style.opacity = s;
        o.last = s;
      }
    };
    const groupOp = (gr, t) => {
      const red = reduced();
      if (t < gr.start) return 0;
      const inn = red ? clamp01((t - gr.start) / 0.3) : 1;
      return gr.out ? inn * (1 - smooth((t - gr.out[0]) / Math.max(1e-6, gr.out[1] - gr.out[0]))) : inn;
    };
    // GPU letters of this frame: runs and their states, gathered by drawScene, drawn once by render
    let frameRuns = [],
      frameStates = [],
      frameLines = [];
    const gpuOn = () => !!typeR && !reduced();
    const drawGpu = (gr, b, t, op, stag) => {
      if (b.mgen !== lgen) {
        // measure where the browser put each letter (once per layout: resize, language, fonts)
        const m = TY.fromElements(b.words, layer.getBoundingClientRect());
        b.runs = m.runs;
        b.lines = m.lines;
        b.mgen = lgen;
      }
      const st = TY.arrive(
        b.runs,
        Object.assign({ within: Math.max(0.8, gr.reveal - b.first * stag) }, b.gpu),
        t - gr.start - b.first * stag
      );
      const base = frameLines.length,
        sum = b.words.map(() => [0, 0]);
      frameLines.push(...b.lines);
      b.runs.forEach((r, k) => {
        frameRuns.push(Object.assign({}, r, { line: base + r.line, alpha: op }));
        frameStates.push(st[k]);
        sum[r.word][0] += st[k].a;
        sum[r.word][1]++;
      });
      // the invisible HTML words carry the letters' opacity, so the contrast check sees what is drawn
      b.words.forEach((w, k) => {
        const v = (sum[k][1] ? sum[k][0] / sum[k][1] : 1).toFixed(3);
        if (w.style.opacity !== v) w.style.opacity = v;
      });
    };
    const drawScene = (i, t, s, labelFade, p) => {
      const sc = scenes[i],
        red = reduced(),
        gpu = gpuOn();
      sc.box.style.display = '';
      sc.groups.forEach((gr) => {
        const op = groupOp(gr, t);
        setOp(gr, gr.g, op);
        gr.g.style.visibility = op > 0 ? 'visible' : 'hidden';
        const n = gr.words.length,
          // every word is in by the time the beat has arrived (a long sources list reveals faster)
          stag = red ? 0 : Math.min(0.09, Math.max(0, gr.reveal - 0.6) / Math.max(1, n - 1));
        const gb = gpu ? gr.blocks.filter((b) => b.gpu) : [];
        const skip = new Set();
        gb.forEach((b) => {
          b.words.forEach((w) => skip.add(w));
          b.shownAlpha = op;
          if (op > 0) drawGpu(gr, b, t, op, stag);
        });
        gr.words.forEach((w, k) => {
          if (skip.has(w.el)) return;
          setOp(w, w.el, red ? 1 : clamp01((t - gr.start - (w.whole ? 0 : k * stag)) / 0.6));
        });
      });
      // data labels
      const spec = essay.scenes[i];
      const L = DHS.gl && DHS.gl.sceneLabels ? DHS.gl.sceneLabels(spec, p, W / H) : [];
      while (sc.labels.length < L.length)
        sc.labels.push({ el: el('div', 'eo-lb', sc.lbBox), last: '', txt: null, pos: '' });
      sc.labels.forEach((lb, k) => {
        const d = L[k];
        if (!d) return (lb.el.style.display = 'none');
        lb.el.style.display = '';
        if (lb.txt !== d.text) lb.el.textContent = lb.txt = d.text;
        lb.el.className = 'eo-lb eo-k-' + d.kind;
        const x = (d.x / (W / H) + 0.5) * W,
          y = (0.5 - d.y) * H,
          ax = d.align === 'right' ? '-100%' : d.align === 'left' ? '0' : '-50%';
        const pos = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(${ax},-50%)`;
        if (lb.pos !== pos) lb.el.style.transform = lb.pos = pos;
        lb.data = d;
        setOp(lb, lb.el, d.alpha * labelFade);
      });
    };
    let shown = new Set();
    const X = {
      render(s) {
        frameRuns = [];
        frameStates = [];
        frameLines = [];
        const gpu = gpuOn();
        if (typeR && gpu !== gpuWas) {
          layer.classList.toggle('eo-gpu-on', gpu);
          // back to HTML words: their opacity is set by the word-by-word path again
          if (!gpu) scenes.forEach((sc) => sc.groups.forEach((gr) => gr.words.forEach((w) => (w.last = ''))));
        }
        gpuWas = gpu;
        const now = new Set([s.scene]);
        if (s.trans && s.trans.from >= 0) now.add(s.trans.from);
        shown.forEach((i) => !now.has(i) && (scenes[i].box.style.display = 'none'));
        shown = now;
        if (s.trans && s.trans.from >= 0) {
          const f = s.trans.from;
          drawScene(
            f,
            s.t,
            s,
            1 - smooth(s.trans.p / 0.4),
            TL.scenes[f].beats.map(() => 1)
          );
        }
        drawScene(s.scene, s.t, s, s.trans ? smooth((s.trans.p - 0.6) / 0.4) : 1, s.p);
        if (typeR) {
          if (frameRuns.length) typeR.draw(frameRuns, frameStates, { lines: frameLines });
          else typeR.clear();
        }
      },
      resize(w, h) {
        W = Math.max(1, w);
        H = Math.max(1, h);
        if (typeR) {
          typeR.resize(W, H, Math.min(2, G.devicePixelRatio || 1));
          lgen++;
        }
      },
      // the worst flicker per second of each GPU arrival this essay uses (DHS.gl.type.flicker; 3 at most)
      typeFlicker() {
        if (!TY) return [];
        const seen = new Map();
        scenes.forEach((sc) =>
          sc.groups.forEach((gr) =>
            gr.blocks.forEach((b) => {
              if (b.gpu) seen.set(JSON.stringify(b.gpu), b.gpu);
            })
          )
        );
        return [...seen.values()].map((spec) => {
          const perSecond = TY.flicker(spec);
          return { spec, perSecond, pass: perSecond <= 3 };
        });
      },
      // is the GPU drawing letters now? (false: no WebGL2, ?type=0, reduced motion, or the essay asks for none)
      gpuType: () => gpuOn(),
      // every GPU-drawn word of the current frame has ink inside its HTML box, and little ink falls outside them
      typeCheck() {
        if (!gpuOn()) return [];
        const px = typeR.pixels();
        if (!px) return [];
        const rootR = layer.getBoundingClientRect(),
          sx = px.w / rootR.width,
          sy = px.h / rootR.height;
        const out = [],
          mask = new Uint8Array(px.w * px.h);
        const ink = (x, y) => px.data[((px.h - 1 - y) * px.w + x) * 4 + 3] > 64;
        // ink pixels inside one word's box (and mark the box as a place where ink belongs)
        const inked = (r) => {
          let n = 0;
          const x0 = Math.max(0, Math.floor((r.left - rootR.left) * sx)),
            x1 = Math.min(px.w, Math.ceil((r.right - rootR.left) * sx)),
            y0 = Math.max(0, Math.floor((r.top - rootR.top) * sy)),
            y1 = Math.min(px.h, Math.ceil((r.bottom - rootR.top) * sy));
          for (let y = y0; y < y1; y++)
            for (let x = x0; x < x1; x++) {
              mask[y * px.w + x] = 1;
              if (ink(x, y)) n++;
            }
          return n;
        };
        shown.forEach((i) =>
          scenes[i].groups.forEach((gr) =>
            gr.blocks
              .filter((b) => b.gpu && b.runs && (b.shownAlpha || 0) > 0.5)
              .forEach((b, n) => {
                const size = b.runs.length ? b.runs[0].size : 16,
                  m = size * 0.3;
                const counts = b.words.map((w) => {
                  const r = w.getBoundingClientRect();
                  return inked({
                    left: r.left - m,
                    right: r.right + m,
                    top: r.top - m * 0.5,
                    bottom: r.bottom + m * 0.5,
                  });
                });
                const hit = counts.filter((c) => c > 0).length;
                out.push({
                  key: i + ':' + gr.beat + ':' + gr.pos + ':' + n,
                  text: b.text,
                  words: counts.length,
                  inked: hit,
                  pass: hit === counts.length,
                });
              })
          )
        );
        // ink outside every word box: letters drawn away from where the HTML put them
        let total = 0,
          outside = 0;
        for (let y = 0; y < px.h; y++)
          for (let x = 0; x < px.w; x++)
            if (ink(x, y)) {
              total++;
              if (!mask[y * px.w + x]) outside++;
            }
        const stray = total ? outside / total : 0;
        out.forEach((o) => {
          o.stray = +stray.toFixed(4);
          o.pass = o.pass && stray < 0.02;
        });
        return out;
      },
      hideGlyphs(on) {
        layer.classList.toggle('eo-hide', !!on);
      },
      // free the GPU letters' WebGL context (the player rebuilds the words layer for a new language)
      destroy() {
        if (!typeR) return;
        const ext = typeR.gl.getExtension('WEBGL_lose_context');
        if (ext) ext.loseContext();
        typeR = null;
      },
      // visible groups and labels with their screen rectangles (CSS pixels)
      boxes() {
        const out = [];
        shown.forEach((i) => {
          scenes[i].groups.forEach((gr) => {
            if (+gr.last > 0.5) {
              const pr = gr.patch.getBoundingClientRect();
              // one entry per paragraph: a big number and its small caption need different ratios
              gr.blocks.forEach((b, n) => {
                if (!b.words.length) return;
                const wr = b.words.map((w) => w.getBoundingClientRect());
                out.push({
                  key: i + ':' + gr.beat + ':' + gr.pos + ':' + n,
                  text: b.text,
                  kind: b.kind,
                  rect: b.words[0].parentNode.getBoundingClientRect(),
                  patch: pr,
                  alpha: gr.alpha * +gr.last,
                  words: wr,
                  el: b.words[0],
                });
              });
            }
          });
          scenes[i].labels.forEach((lb, k) => {
            if (lb.el.style.display !== 'none' && +lb.last > 0.5) {
              const r = lb.el.getBoundingClientRect();
              out.push({
                key: i + ':label:' + k,
                text: lb.txt,
                kind: lb.data.kind,
                rect: r,
                patch: r,
                alpha: PATCH.label * +lb.last,
                words: [r],
                el: lb.el,
              });
            }
          });
        });
        return out;
      },
      // problems a viewer would see: words or labels on top of each other, cut off at the screen's edge, or text
      // panels covering the scene's data marks (DHS.gl.sceneMarks)
      layoutCheck() {
        const rootR = layer.getBoundingClientRect(),
          out = [];
        const items = [];
        shown.forEach((i) => {
          scenes[i].groups.forEach((gr) => {
            if (+gr.last > 0.5)
              items.push({
                key: i + ':' + gr.beat + ':' + gr.pos,
                text: gr.text,
                r: gr.g.getBoundingClientRect(),
                scene: i,
              });
          });
          scenes[i].labels.forEach((lb, k) => {
            if (lb.el.style.display !== 'none' && +lb.last > 0.5)
              items.push({ key: i + ':label:' + k, text: lb.txt, r: lb.el.getBoundingClientRect(), label: true });
          });
        });
        // text panels over the scene's data marks (bars, dots, circles): none may be hidden
        const W0 = rootR.width,
          H0 = rootR.height,
          asp = W0 / H0;
        shown.forEach((i) => {
          const marks = DHS.gl && DHS.gl.sceneMarks ? DHS.gl.sceneMarks(essay.scenes[i], asp) : [];
          const px = (x) => rootR.left + (x / asp + 0.5) * W0,
            py = (y) => rootR.top + (0.5 - y) * H0;
          items
            .filter((it) => !it.label && it.scene === i)
            .forEach((it) => {
              const r = { left: it.r.left + 6, right: it.r.right - 6, top: it.r.top + 6, bottom: it.r.bottom - 6 };
              const hit = marks.some((m) => {
                if (m.cx != null) {
                  // circle against rectangle: the rectangle's nearest point to the centre
                  const cx = px(m.cx),
                    cy = py(m.cy),
                    rr = m.r * H0;
                  const nx = Math.max(r.left, Math.min(cx, r.right)),
                    ny = Math.max(r.top, Math.min(cy, r.bottom));
                  return (nx - cx) ** 2 + (ny - cy) ** 2 < rr * rr;
                }
                return r.left < px(m.r) && px(m.l) < r.right && r.top < py(m.b) && py(m.t) < r.bottom;
              });
              if (hit) out.push({ problem: 'covers data', a: it.text });
            });
        });
        // groups have padding round their words: shrink them a little so touching patches aren't counted
        const pad = (r, p) => ({ left: r.left + p, right: r.right - p, top: r.top + p, bottom: r.bottom - p });
        items.forEach((a, n) => {
          const r = a.r;
          if (
            r.left < rootR.left - 1 ||
            r.top < rootR.top - 1 ||
            r.right > rootR.right + 1 ||
            r.bottom > rootR.bottom + 1
          )
            out.push({ problem: 'off screen', a: a.text });
          items.slice(n + 1).forEach((b) => {
            const A = pad(a.r, a.label ? 2 : 10),
              Bb = pad(b.r, b.label ? 2 : 10);
            if (A.left < Bb.right && Bb.left < A.right && A.top < Bb.bottom && Bb.top < A.bottom)
              out.push({ problem: 'overlap', a: a.text, b: b.text });
          });
        });
        return out;
      },
      contrast() {
        const px = host && host.ok ? host.pixels() : null;
        const rootR = layer.getBoundingClientRect();
        const sx = px ? px.w / rootR.width : 1,
          sy = px ? px.h / rootR.height : 1;
        const lum = DHS.gl.relLum,
          con = DHS.gl.contrast;
        // with no picture (no WebGL2), the fallback background's lightest colour
        const fallback = [0x1b, 0x1c, 0x22];
        return X.boxes().map((b) => {
          const cs = G.getComputedStyle(b.el),
            ink = cs.color.match(/[\d.]+/g).map(Number);
          // the text's own opacity (fades, dimmed labels, a lighter source line), up to the layer
          let op = 1;
          for (let e = b.el; e && e !== layer; e = e.parentElement) op *= +G.getComputedStyle(e).opacity;
          const size = parseFloat(cs.fontSize),
            bold = +cs.fontWeight >= 600;
          const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
          let worst = Infinity,
            against = '',
            lo = Infinity,
            hi = -Infinity;
          const samples = [];
          b.words.forEach((r) => {
            const step = Math.max(1, Math.floor(Math.min(r.width, r.height) / 6));
            for (let y = r.top; y <= r.bottom; y += step)
              for (let x = r.left; x <= r.right; x += step) {
                // inside the patch box the patch is solid (its soft edge lies outside, past the words)
                const inside = x >= b.patch.left && x <= b.patch.right && y >= b.patch.top && y <= b.patch.bottom;
                const a = inside ? b.alpha : 0;
                let c = fallback;
                if (px) {
                  const X0 = Math.min(px.w - 1, Math.max(0, Math.round((x - rootR.left) * sx))),
                    Y0 = Math.min(px.h - 1, Math.max(0, Math.round((y - rootR.top) * sy)));
                  const k = ((px.h - 1 - Y0) * px.w + X0) * 4;
                  c = [px.data[k], px.data[k + 1], px.data[k + 2]];
                }
                const bg = c.map((v) => v * (1 - a));
                const l = lum(bg[0], bg[1], bg[2]);
                lo = Math.min(lo, l);
                hi = Math.max(hi, l);
                samples.push([bg, l]);
              }
          });
          samples.forEach(([bg, l]) => {
            // text drawn at opacity op over this pixel (CSS blends in sRGB)
            const t = ink.slice(0, 3).map((v, i) => v * op + bg[i] * (1 - op));
            const r = con(lum(t[0], t[1], t[2]), l);
            if (r < worst) {
              worst = r;
              against = l >= (lo + hi) / 2 ? 'brightest' : 'darkest';
            }
          });
          return {
            key: b.key,
            text: b.text,
            kind: b.kind,
            ratio: worst,
            need,
            against,
            opacity: +op.toFixed(3),
            pass: worst >= need,
          };
        });
      },
    };
    return X;
  }

  DHS.essayText = { create, PATCH };
})(globalThis);
