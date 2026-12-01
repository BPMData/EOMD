/* EOMD kit: essay/player.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/src/essay/player.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
/* ESSAY PLAYER: the shell around a motion essay (a sourced essay that plays like a film). It owns time, controls and
   links; the picture (DHS.gl.host) and the words (DHS.essayText) draw what it tells them. Needs DHS.beats; uses
   DHS.gl.host and DHS.essayText when they are inlined, and still plays the words without them (or without WebGL2).

   const E = DHS.essay.mount(essay, { root: document.body, sound: null });
   essay: { title, subtitle, lang, lens: knobs | null, scenes: [{ id, chapter, scene: 'bars', data: {...},
            transition: 'crossfade' | { type, dur }, beats: [{ dur, delay, hold, text: [{ pos, kind, text }] }] }] }

   Viewer controls:
     click, Space, Right arrow, Page Down, swipe left     next beat (finishes the current one first)
     right-click, Left arrow, Page Up, Backspace, swipe   back (runs back 2.4x faster than it came)
     A  play by itself / wait for clicks     K  pause     .  black screen     F  full screen     ?  help card
     Home / End    first / last beat;  #scene-beat links (e.g. #bars-2) open at that beat; the back button works.
   Controls are hidden until the mouse moves or the screen is tapped, and fade after 3 s.

   Sound (optional): opts.sound = { start(audioContext), update(t, playing) }. With it, the start screen offers
   "Begin with sound" and "Begin silently"; without it, just "Begin".

   Test hooks (stills, fresh-eyes review, MP4): E.seek(scene, beat, t), E.trans(scene, p), E.perf(scene), E.state(),
   E.textBoxes(), E.hideGlyphs(on). Also on window.EOMD_ESSAY. Add ?manual to the URL to start paused with no start
   screen (what the stills and MP4 tools use). */
(function (G) {
  'use strict';
  const DHS = (G.DHS = G.DHS || {});
  const doc = G.document;

  const CSS = `
.eo-root{position:fixed;inset:0;background:var(--eo-bg,#050506);color:var(--eo-ink,#f3f0e8);overflow:hidden;
 font-family:var(--eo-font,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif);-webkit-tap-highlight-color:transparent;
 user-select:none;-webkit-user-select:none;touch-action:none}
.eo-root.eo-nogl{background:var(--eo-fallback-bg,radial-gradient(120% 90% at 50% 40%,#1b1c22 0%,#08080a 70%))}
.eo-gl{position:absolute;inset:0;width:100%;height:100%;display:block}
.eo-black{position:absolute;inset:0;background:#000;opacity:0;pointer-events:none;transition:opacity .6s}
.eo-black.on{opacity:1}
.eo-ui{position:absolute;left:0;right:0;bottom:0;padding:0 max(16px,env(safe-area-inset-right)) max(14px,env(safe-area-inset-bottom)) max(16px,env(safe-area-inset-left));
 opacity:1;transition:opacity .5s;background:linear-gradient(transparent,rgba(0,0,0,.55));padding-top:40px}
.eo-root:not(.eo-on) .eo-ui{display:none}
.eo-idle .eo-ui{opacity:0;pointer-events:none}.eo-idle{cursor:none}
.eo-bar{display:flex;gap:6px;height:18px;align-items:center;cursor:pointer}
.eo-seg{position:relative;height:4px;background:rgba(255,255,255,.22);border-radius:2px;overflow:hidden}
.eo-seg i{position:absolute;inset:0;right:auto;background:var(--eo-accent,#e9e4d8);width:0}
.eo-row{display:flex;align-items:center;gap:10px;margin-top:6px;font-size:14px}
.eo-row button,.eo-start button,.eo-help button{font:inherit;color:inherit;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.28);
 border-radius:6px;padding:7px 12px;cursor:pointer;min-height:36px}
.eo-row button:hover,.eo-start button:hover{background:rgba(255,255,255,.18)}
.eo-row button:focus-visible,.eo-start button:focus-visible,.eo-help button:focus-visible{outline:2px solid var(--eo-accent,#e9e4d8);outline-offset:2px}
.eo-where{flex:1;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.eo-start,.eo-help{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;flex-direction:column;
 text-align:center;padding:max(24px,env(safe-area-inset-top)) 24px max(24px,env(safe-area-inset-bottom));background:rgba(5,5,6,.82)}
.eo-start h1{font-family:var(--eo-display,inherit);font-weight:500;font-size:clamp(28px,5vw,64px);margin:0 0 .3em;max-width:20ch;line-height:1.1}
.eo-start p{margin:0 0 1.6em;opacity:.8;max-width:46ch;font-size:clamp(15px,1.6vw,20px);line-height:1.45}
.eo-start .eo-go{display:flex;gap:12px;flex-wrap:wrap;justify-content:center}
.eo-start button{font-size:18px;padding:12px 22px}
.eo-start small{margin-top:1.6em;opacity:.6;font-size:13px}
.eo-help[hidden],.eo-start[hidden],.eo-note[hidden]{display:none}
.eo-help .eo-card{background:#111114;border:1px solid rgba(255,255,255,.2);border-radius:10px;padding:22px 26px;text-align:left;max-width:520px;font-size:15px;line-height:1.5}
.eo-help h2{margin:0 0 .6em;font-size:18px;font-weight:600}
.eo-help dl{display:grid;grid-template-columns:auto 1fr;gap:4px 16px;margin:0 0 1em}
.eo-help dt{font-weight:600;white-space:nowrap}.eo-help dd{margin:0;opacity:.85}
.eo-note{position:absolute;top:max(14px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);max-width:min(560px,90vw);
 background:rgba(0,0,0,.7);border:1px solid rgba(255,255,255,.25);border-radius:8px;padding:10px 14px;font-size:14px;line-height:1.4;text-align:center}
.eo-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
@media (prefers-reduced-motion: reduce){.eo-ui,.eo-black{transition:none}}
`;

  const el = (tag, cls, parent, html) => {
    const e = doc.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    if (parent) parent.appendChild(e);
    return e;
  };
  const esc = (s) =>
    String(s == null ? '' : s).replace(
      /[&<>"]/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]
    );

  // A plain words layer for when DHS.essayText isn't inlined: each beat's text, no positions or fades.
  function plainText(root, TL, essay) {
    const box = el('div', '', root);
    box.style.cssText =
      'position:absolute;left:8vw;right:8vw;bottom:18vh;font-size:clamp(18px,2.2vw,30px);line-height:1.4';
    let last = '';
    return {
      render(s) {
        const sc = essay.scenes[s.scene],
          b = sc.beats && sc.beats[Math.max(0, s.beat)];
        const html =
          b && !s.trans
            ? (b.text || []).map((x) => '<p>' + esc(typeof x === 'string' ? x : x.text) + '</p>').join('')
            : '';
        if (html !== last) box.innerHTML = last = html;
      },
      boxes: () => [],
      hideGlyphs() {},
    };
  }

  // series: one array of cell luminances (0..1) per frame at `fps`. A change is a swing of at least 0.1 from the last
  // turning point with the darker side under 0.8; a flash is a pair of opposing changes (WCAG 2.3.1).
  // Returns the most flashes in any one second in any cell, and the biggest frame-to-frame step.
  function flashCount(series, fps = 60) {
    let maxPerSecond = 0,
      maxStep = 0;
    const cells = series.length ? series[0].length : 0;
    for (let c = 0; c < cells; c++) {
      const changes = [];
      let ext = series[0][c],
        dir = 0;
      for (let f = 1; f < series.length; f++) {
        const v = series[f][c];
        maxStep = Math.max(maxStep, Math.abs(v - series[f - 1][c]));
        if ((dir > 0 && v > ext) || (dir < 0 && v < ext))
          ext = v; // still moving the same way
        else if (Math.abs(v - ext) >= 0.1 && Math.min(v, ext) < 0.8) {
          changes.push(f);
          dir = v > ext ? 1 : -1;
          ext = v;
        }
      }
      for (let a = 0; a < changes.length; a++) {
        let b = a;
        while (b + 1 < changes.length && changes[b + 1] - changes[a] < fps) b++;
        maxPerSecond = Math.max(maxPerSecond, Math.floor((b - a + 1) / 2));
      }
    }
    return { maxPerSecond, maxStep };
  }

  function mount(essay, opts = {}) {
    const B = DHS.beats;
    const root = el('div', 'eo-root', opts.root || doc.body);
    if (essay.lang) root.lang = essay.lang;
    if (!doc.getElementById('eo-css')) el('style', '', doc.head, CSS).id = 'eo-css';
    const params = new URLSearchParams(G.location ? G.location.search : '');
    const manual = params.has('manual');
    const reducedMQ = G.matchMedia ? G.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    const reduced = () => reducedMQ.matches || params.get('reduced') === '1';

    // ---- picture
    const canvas = el('canvas', 'eo-gl', root);
    canvas.setAttribute('aria-hidden', 'true');
    const lensKnobs = DHS.lens ? DHS.lens.fromQuery(G.location ? G.location.search : '', essay.lens || null) : null;
    const host =
      DHS.gl && DHS.gl.host && params.get('gl') !== '0'
        ? DHS.gl.host(canvas, { essay, lens: lensKnobs, reduced })
        : null;
    const transDur = (type) =>
      DHS.gl && DHS.gl.transitions && DHS.gl.transitions[type] ? DHS.gl.transitions[type].dur : 1;
    const TL = B.compile(essay, { transDur });

    // ---- words
    const textRoot = el('div', 'eo-textroot', root);
    textRoot.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    textRoot.setAttribute('aria-hidden', 'true');
    const text = DHS.essayText
      ? DHS.essayText.create(textRoot, TL, essay, { reduced, host })
      : plainText(textRoot, TL, essay);
    const live = el('div', 'eo-sr', root); // screen readers hear each beat's words once
    live.setAttribute('aria-live', 'polite');

    const black = el('div', 'eo-black', root);
    const note = el(
      'div',
      'eo-note',
      root,
      "This screen can't draw the moving pictures. The words and numbers still play."
    );
    note.setAttribute('role', 'status');
    const nogl = () => {
      root.classList.add('eo-nogl');
      canvas.style.display = 'none';
      note.hidden = false;
    };
    note.hidden = true;
    if (!host || !host.ok) nogl();
    if (host) host.onfail = nogl;

    // ---- controls
    const ui = el('div', 'eo-ui', root);
    const bar = el('div', 'eo-bar', ui);
    bar.setAttribute('role', 'slider');
    bar.setAttribute('aria-label', 'Progress');
    bar.tabIndex = -1;
    const segs = TL.chapters.map((c) => {
      const s = el('div', 'eo-seg', bar);
      s.style.flex = String(Math.max(0.001, c.end - c.start));
      s.title = c.name;
      return { c, fill: el('i', '', s) };
    });
    const row = el('div', 'eo-row', ui);
    const bBack = el('button', '', row, '&#8592;');
    bBack.setAttribute('aria-label', 'Back');
    const bPlay = el('button', '', row, 'Pause');
    const bNext = el('button', '', row, '&#8594;');
    bNext.setAttribute('aria-label', 'Next');
    const where = el('div', 'eo-where', row);
    const bAuto = el('button', '', row);
    const bHelp = el('button', '', row, '?');
    bHelp.setAttribute('aria-label', 'Keys and help');
    const bFull = el('button', '', row, 'Full screen');

    const help = el('div', 'eo-help', root);
    help.hidden = true;
    help.innerHTML = `<div class="eo-card" role="dialog" aria-label="Keys"><h2>Keys</h2><dl>
<dt>Click, Space, &#8594;</dt><dd>Next</dd><dt>Right-click, &#8592;</dt><dd>Back</dd><dt>Swipe</dt><dd>Next or back</dd>
<dt>A</dt><dd>Play by itself, or wait for clicks</dd><dt>K</dt><dd>Pause</dd><dt>.</dt><dd>Black screen</dd>
<dt>F</dt><dd>Full screen</dd><dt>Home, End</dt><dd>First or last part</dd><dt>?</dt><dd>This card</dd></dl>
<button type="button">Close</button></div>`;

    const start = el('div', 'eo-start', root);
    start.innerHTML =
      `<h1>${esc(essay.title || '')}</h1>` +
      (essay.subtitle ? `<p>${esc(essay.subtitle)}</p>` : '') +
      `<div class="eo-go">${opts.sound ? '<button type="button" data-s="1">Begin with sound</button><button type="button" data-s="0">Begin silently</button>' : '<button type="button" data-s="0">Begin</button>'}</div>` +
      `<small>Press ? for keys</small>`;
    if (manual) {
      start.hidden = true;
      root.classList.add('eo-on', 'eo-idle'); // stills: no controls until the mouse moves
    }

    // ---- state
    const clock = B.clock(60);
    const st = {
      started: manual,
      playing: !manual,
      auto: essay.autoplay !== false,
      rate: 1,
      stopAt: null,
      target: null,
      lastKey: '',
      dirty: true,
      audio: null,
    };
    const setAuto = (a) => {
      st.auto = a;
      bAuto.textContent = a ? 'Plays by itself' : 'Waits for clicks';
      bAuto.setAttribute('aria-pressed', String(a));
    };
    setAuto(st.auto);
    const setPlaying = (p) => {
      st.playing = p;
      bPlay.textContent = p ? 'Pause' : 'Play';
    };

    const S = () => TL.at(clock.t, { reduced: reduced() });
    const fi = () => TL.flatIndex(clock.t);
    const keyOf = (s) => TL.scenes[s.scene].id + '-' + (Math.max(0, s.beat) + 1);

    // jump straight to a time (seeks, links, long backs)
    const jump = (t) => {
      clock.set(t);
      st.target = null;
      st.rate = 1;
      st.dirty = true;
    };
    // where "next" plays to: finish the current beat; else play the next one in (its scene's transition first)
    const next = (user = true) => {
      const s = S(),
        F = TL.flat,
        k = fi(),
        cur = F[k].B;
      st.target = null;
      st.rate = 1;
      if (clock.t < cur.shown - 1e-3) jump(cur.shown);
      else if (k + 1 < F.length) {
        const n = F[k + 1];
        jump(n.beat === 0 ? TL.scenes[n.scene].start : n.B.start);
        st.stopAt = st.auto ? null : n.B.shown;
      } else jump(TL.total);
      st.nav = user;
      setPlaying(true);
      void s;
    };
    // back: run back at 2.4x to the previous beat, fully shown (jump if that would take more than 3 s)
    const back = () => {
      const F = TL.flat,
        k = Math.max(0, fi() - 1);
      const to = F[k].B.shown;
      if (to >= clock.t) return jump(to);
      st.nav = true;
      if ((clock.t - to) / 2.4 > 3 || reduced()) jump(to);
      else {
        st.target = to;
        st.rate = -2.4;
      }
      st.stopAt = st.auto ? null : to;
      setPlaying(true);
    };
    const goBeat = (i, j, where = 'shown') => {
      jump(TL.timeOf(i, j, where));
      st.stopAt = null;
    };
    const fromHash = () => {
      const m = /^#(.+)-(\d+)$/.exec((G.location && G.location.hash) || '');
      if (!m) return false;
      const i = TL.sceneIndex(decodeURIComponent(m[1]));
      if (i < 0) return false;
      goBeat(i, +m[2] - 1);
      return true;
    };

    // ---- the frame
    let lastKey = '',
      lastLive = '';
    const draw = () => {
      const s = S();
      if (host && host.ok) host.render(s);
      text.render(s);
      // progress, place, link
      segs.forEach(
        ({ c, fill }) =>
          (fill.style.width = (100 * B.clamp01((s.t - c.start) / Math.max(1e-6, c.end - c.start))).toFixed(2) + '%')
      );
      bar.setAttribute('aria-valuenow', String(Math.round((100 * s.t) / TL.total)));
      const key = keyOf(s);
      if (key !== lastKey && st.started) {
        lastKey = key;
        const sc = TL.scenes[s.scene];
        where.textContent =
          (sc.chapter ? sc.chapter + ' · ' : '') + 'part ' + (s.scene + 1) + ' of ' + TL.scenes.length;
        if (G.history && G.location && !manual) {
          const url = '#' + encodeURIComponent(sc.id) + '-' + (Math.max(0, s.beat) + 1);
          if (G.location.hash !== url) G.history[st.nav ? 'pushState' : 'replaceState'](null, '', url);
        }
        st.nav = false;
        const b = essay.scenes[s.scene].beats && essay.scenes[s.scene].beats[Math.max(0, s.beat)];
        const said = b ? (b.text || []).map((x) => (typeof x === 'string' ? x : x.text)).join(' ') : '';
        if (said && said !== lastLive) live.textContent = lastLive = said;
      }
      if (opts.sound && st.audio) opts.sound.update(s.t, st.playing);
    };

    let prev = 0;
    const frame = (now) => {
      G.requestAnimationFrame(frame);
      const dt = prev ? (now - prev) / 1000 : 0;
      prev = now;
      if (st.started && st.playing) {
        const before = clock.t;
        clock.advance(dt, st.rate);
        if (st.target != null && clock.t <= st.target) {
          clock.set(st.target);
          st.target = null;
          st.rate = 1;
          if (!st.auto) setPlaying(false);
        }
        if (st.stopAt != null && clock.t >= st.stopAt && st.rate > 0) {
          clock.set(st.stopAt);
          st.stopAt = null;
          setPlaying(false);
        }
        // waiting for clicks: stop when the current beat is fully shown
        if (!st.auto && st.rate > 0 && st.stopAt == null) {
          const cur = TL.flat[fi()].B;
          if (before < cur.shown && clock.t >= cur.shown) {
            clock.set(cur.shown);
            setPlaying(false);
          }
        }
        if (clock.t >= TL.total) {
          clock.set(TL.total);
          setPlaying(false);
          bPlay.textContent = 'Play again';
        }
        if (clock.t !== before) st.dirty = true;
      }
      if (st.dirty) {
        st.dirty = false;
        draw();
      }
    };

    // ---- resize (pixel density capped at 2, picture capped at 2560 x 1600)
    const resize = () => {
      const r = root.getBoundingClientRect();
      let d = Math.min(2, G.devicePixelRatio || 1);
      d = Math.min(d, 2560 / Math.max(1, r.width), 1600 / Math.max(1, r.height), d);
      if (host && host.ok)
        host.resize(Math.max(2, Math.round(r.width * d)), Math.max(2, Math.round(r.height * d)), r.width, r.height);
      if (text.resize) text.resize(r.width, r.height);
      st.dirty = true;
    };
    G.addEventListener('resize', resize);

    // ---- input
    let idleT = 0;
    const wake = () => {
      root.classList.remove('eo-idle');
      G.clearTimeout(idleT);
      idleT = G.setTimeout(() => {
        if (help.hidden && st.started) root.classList.add('eo-idle');
      }, 3000);
    };
    root.addEventListener('mousemove', wake);
    const inUI = (e) => e.target.closest && e.target.closest('.eo-ui,.eo-help,.eo-start');
    root.addEventListener('click', (e) => {
      if (!st.started || inUI(e) || e.pointerType === 'touch') return;
      next();
    });
    root.addEventListener('contextmenu', (e) => {
      if (!st.started || inUI(e)) return;
      e.preventDefault();
      back();
    });
    let tx = null,
      ty = 0;
    root.addEventListener('touchstart', (e) => {
      tx = e.touches[0].clientX;
      ty = e.touches[0].clientY;
    });
    root.addEventListener('touchend', (e) => {
      if (tx == null || !st.started) return;
      const t = e.changedTouches[0],
        dx = t.clientX - tx,
        dy = t.clientY - ty;
      tx = null;
      if (inUI(e)) return;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) dx < 0 ? next() : back();
      else wake(); // a tap shows the controls
    });
    const toggleHelp = (on = help.hidden) => {
      help.hidden = !on;
      if (on) help.querySelector('button').focus();
      wake();
    };
    const fullscreen = () => {
      if (doc.fullscreenElement) doc.exitFullscreen();
      else if (root.requestFullscreen) root.requestFullscreen().catch(() => {});
    };
    G.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (!st.started) return;
      const k = e.key;
      if (!help.hidden && (k === 'Escape' || k === '?')) return toggleHelp(false);
      if (e.target.tagName === 'BUTTON' && (k === ' ' || k === 'Enter')) return;
      const act = {
        ' ': next,
        ArrowRight: next,
        PageDown: next,
        Enter: next,
        ArrowLeft: back,
        PageUp: back,
        Backspace: back,
        a: () => setAuto(!st.auto),
        A: () => setAuto(!st.auto),
        k: () => setPlaying(!st.playing),
        K: () => setPlaying(!st.playing),
        '.': () => black.classList.toggle('on'),
        f: fullscreen,
        F: fullscreen,
        '?': () => toggleHelp(),
        h: () => toggleHelp(),
        Home: () => goBeat(0, 0),
        End: () => goBeat(TL.scenes.length - 1, 1e9),
      }[k];
      if (act) {
        e.preventDefault();
        act();
        wake();
      }
    });
    bBack.onclick = () => back();
    bNext.onclick = () => next();
    bPlay.onclick = () => {
      if (clock.t >= TL.total) jump(0);
      setPlaying(!st.playing);
    };
    bAuto.onclick = () => setAuto(!st.auto);
    bHelp.onclick = () => toggleHelp();
    bFull.onclick = fullscreen;
    help.querySelector('button').onclick = () => toggleHelp(false);
    bar.addEventListener('click', (e) => {
      const r = bar.getBoundingClientRect(),
        x = (e.clientX - r.left) / r.width;
      // the segments have gaps, so find the chapter under the pointer and the fraction inside it
      let t = x * TL.total;
      for (const { c } of segs) {
        const sr = segs.find((q) => q.c === c).fill.parentNode.getBoundingClientRect();
        if (e.clientX >= sr.left - 3 && e.clientX <= sr.right + 3)
          t = c.start + B.clamp01((e.clientX - sr.left) / sr.width) * (c.end - c.start);
      }
      const k = TL.flatIndex(t);
      st.nav = true;
      goBeat(TL.flat[k].scene, TL.flat[k].beat, 'shown');
    });
    G.addEventListener('popstate', () => fromHash());
    G.addEventListener('hashchange', () => fromHash());

    const begin = (withSound) => {
      start.hidden = true;
      st.started = true;
      root.classList.add('eo-on');
      if (withSound && opts.sound) {
        try {
          const AC = G.AudioContext || G.webkitAudioContext;
          st.audio = new AC({ sampleRate: 48000 });
          opts.sound.start(st.audio);
        } catch (err) {
          console.warn('essay: no sound', err);
        }
      }
      if (!fromHash()) jump(0);
      setPlaying(true);
      if (!note.hidden) G.setTimeout(() => (note.hidden = true), 8000); // said once; then out of the words' way
      fullscreen();
      wake();
    };
    start.querySelectorAll('button').forEach((b) => (b.onclick = () => begin(b.dataset.s === '1')));

    // ---- test hooks: repeatable stills of any beat or any point in a transition
    const E = {
      TL,
      host,
      // scene: index or id; beat: index (-1 = the start of its transition); t: seconds after the beat starts,
      // or 'shown' (fully in) / 'end' (the last frame of its hold)
      seek(scene, beat = 0, t = 'shown') {
        const i = TL.sceneIndex(scene),
          Sc = TL.scenes[i];
        if (beat < 0) jump(Sc.start);
        else {
          const b = Sc.beats[Math.min(beat, Sc.beats.length - 1)];
          jump(t === 'shown' ? b.shown : t === 'end' ? b.end - 1e-3 : b.start + t);
        }
        setPlaying(false);
        draw();
        return E.state();
      },
      // the transition into scene `scene` at progress p (0..1)
      trans(scene, p) {
        const Sc = TL.scenes[TL.sceneIndex(scene)];
        jump(Sc.start + B.clamp01(p) * Sc.trans.dur * 0.99999);
        setPlaying(false);
        draw();
        return E.state();
      },
      at(t) {
        jump(t);
        setPlaying(false);
        draw();
        return E.state();
      },
      // ms per frame for a scene (GPU finished each frame), drawn n times at its last beat
      perf(scene, n = 60) {
        if (!host || !host.ok) return null;
        E.seek(scene, 1e9, 'shown');
        const s = S();
        const t0 = G.performance.now();
        for (let f = 0; f < n; f++) {
          host.render(Object.assign({}, s, { sceneT: s.sceneT + f / 60, t: s.t + f / 60 }));
          host.finish(); // wait for the GPU each frame (reads one pixel: finish alone may not wait)
        }
        return (G.performance.now() - t0) / n;
      },
      // the 3-flashes-a-second rule (WCAG 2.3.1) for the transition into `scene`: the picture is stepped at 60 fps
      // from 0.5 s before to 0.5 s after; in each cell of a 16 x 9 grid, a change is a swing in relative luminance
      // of at least 0.1 with the darker side under 0.8, and a flash is two opposing changes
      flashCheck(scene, cols = 16, rows = 9) {
        if (!host || !host.ok) return null;
        const Sc = TL.scenes[TL.sceneIndex(scene)],
          t0 = Math.max(0, Sc.start - 0.5),
          t1 = Math.min(TL.total, Sc.body + 0.5),
          n = Math.round((t1 - t0) * 60);
        const series = [];
        for (let f = 0; f <= n; f++) {
          host.render(TL.at(t0 + f / 60, { reduced: reduced() }));
          series.push(host.lumaGrid(cols, rows));
        }
        const { maxPerSecond, maxStep } = flashCount(series);
        draw();
        return { maxPerSecond, maxStep, frames: series.length, pass: maxPerSecond <= 3 };
      },
      state() {
        const s = S();
        return {
          t: s.t,
          total: TL.total,
          scene: s.scene,
          id: s.id,
          beat: s.beat,
          trans: s.trans,
          gl: !!(host && host.ok),
          reduced: reduced(),
        };
      },
      textBoxes: () => text.boxes(),
      contrast: () => (text.contrast ? text.contrast() : []),
      hideGlyphs: (on) => {
        text.hideGlyphs(on);
      },
      next,
      back,
      begin,
      setAuto,
    };
    G.EOMD_ESSAY = E;

    resize();
    if (manual) {
      setPlaying(false);
      draw();
    }
    G.requestAnimationFrame(frame);
    return E;
  }

  DHS.essay = { mount, flashCount };
})(globalThis);
