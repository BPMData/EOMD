/* EOMD kit: essay/beats.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/src/essay/beats.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
/* BEATS: the time model of an essay. A scene is a list of beats; each beat has
     delay  seconds of quiet before it starts arriving
     dur    seconds it takes to arrive (its progress runs 0 -> 1, eased)
     hold   seconds it stays before the next beat (default: reading time from its words)
   Scenes are joined by transitions that take their own time (the outgoing scene stays at its last beat, the incoming
   one at its first beat's progress 0). Everything is a pure function of the playhead t (seconds from the start):
   seek, stills and an MP4 export replay exactly. No Math.random: use DHS.beats.rng(seed).

   const TL = DHS.beats.compile(essay, { transDur: (type) => 1.2 });
   const s = TL.at(t);    // { t, scene, beat, beatT, raw[], p[], trans, k(beat, t0, t1, ease) }
   const C = DHS.beats.clock();  C.advance(realDt);  C.t   // fixed 1/60 s steps; C.set(t) to seek

   Reading time (Q-Day's rule): hold = 2.6 s + 0.31 s a word, kept between 5.2 and 16 s, for a beat with words
   (a beat can change the limits with reading: { max: 40 }, as a page of sources does).
   The words themselves are never changed; only the timing comes from them.

   Standalone: needs only the DHS namespace. */
(function (G) {
  'use strict';
  const DHS = (G.DHS = G.DHS || {});

  const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
  const clamp01 = (x) => clamp(x, 0, 1);

  // Ease curves, all f(0) = 0 and f(1) = 1
  const EASE = {
    linear: (x) => x,
    in: (x) => x * x * x,
    out: (x) => 1 - (1 - x) ** 3,
    inOut: (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
    sine: (x) => 0.5 - 0.5 * Math.cos(Math.PI * x),
    slow: (x) => 1 - (1 - x) ** 5, // long, gentle settle: the default for a solemn essay
  };
  const ease = (e) => (typeof e === 'function' ? e : EASE[e] || EASE.slow);

  // ---- reading time
  const READING = { base: 2.6, perWord: 0.31, min: 5.2, max: 16 };
  const countWords = (s) => (String(s || '').match(/\S+/g) || []).length;
  // words in a beat: text blocks, plus the titles and notes of a sources list
  const blockWords = (x) =>
    typeof x === 'string'
      ? countWords(x)
      : countWords(x.text) + (x.items || []).reduce((n, it) => n + countWords(it.title) + countWords(it.note), 0);
  const beatWords = (b) => (b.text || []).reduce((n, x) => n + blockWords(x), 0);
  const readingHold = (n, r = READING) => (n > 0 ? clamp(r.base + r.perWord * n, r.min, r.max) : 0);

  // ---- seeded random (mulberry32) and a string hash (FNV-1a) to make seeds from names
  const hash = (...parts) => {
    let h = 2166136261;
    const s = parts.join('\u0001');
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  };
  const rng = (seed) => {
    let a = (typeof seed === 'number' ? seed : hash(seed)) >>> 0;
    const r = () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.range = (lo, hi) => lo + (hi - lo) * r();
    r.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * r());
    r.pick = (arr) => arr[Math.floor(r() * arr.length)];
    return r;
  };

  // ---- the timeline
  // essay: { scenes: [{ id, chapter, transition: 'crossfade' | { type, dur }, beats: [{ dur, delay, hold, text }] }] }
  // opts.transDur(type): a transition's default length (the essay player passes the transition library's)
  function compile(essay, opts = {}) {
    const transDur = opts.transDur || (() => 1);
    const reading = Object.assign({}, READING, opts.reading || {});
    const scenes = [];
    let t = 0;
    essay.scenes.forEach((sc, i) => {
      const tr = typeof sc.transition === 'string' ? { type: sc.transition } : Object.assign({}, sc.transition || {});
      tr.type = tr.type || (i ? 'crossfade' : 'dip');
      tr.dur = tr.type === 'cut' ? 0 : tr.dur != null ? tr.dur : transDur(tr.type);
      const S = { index: i, id: sc.id || 's' + (i + 1), chapter: sc.chapter || '', start: t, trans: tr, beats: [] };
      t += tr.dur;
      S.body = t;
      (sc.beats && sc.beats.length ? sc.beats : [{}]).forEach((b, j) => {
        const words = beatWords(b);
        const B = {
          index: j,
          delay: b.delay != null ? b.delay : 0,
          dur: b.dur != null ? b.dur : 1.6,
          hold:
            b.hold != null
              ? b.hold
              : Math.max(
                  readingHold(words, b.reading ? Object.assign({}, reading, b.reading) : reading),
                  j === 0 && !words ? 1.5 : 0
                ),
          ease: ease(b.ease),
          words,
          start: t,
        };
        B.arrive = B.start + B.delay;
        B.shown = B.arrive + B.dur;
        B.end = B.shown + B.hold;
        t = B.end;
        S.beats.push(B);
      });
      S.end = t;
      scenes.push(S);
    });
    const total = t;

    // the chapters, in order, with their time spans (for the progress bar)
    const chapters = [];
    scenes.forEach((S) => {
      const last = chapters[chapters.length - 1];
      if (last && last.name === S.chapter) last.end = S.end;
      else chapters.push({ name: S.chapter, start: S.start, end: S.end, scene: S.index });
    });

    const sceneAt = (t) => {
      let lo = 0,
        hi = scenes.length - 1;
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        if (scenes[m].start <= t) lo = m;
        else hi = m - 1;
      }
      return lo;
    };

    // reduced motion: arrivals take at most `quick` seconds (same timeline length, so links and seeks still match)
    function at(t, o = {}) {
      t = clamp(t, 0, total);
      const i = sceneAt(t),
        S = scenes[i];
      const quick = o.reduced ? 0.35 : Infinity;
      let beat = -1;
      const raw = S.beats.map((B, j) => {
        if (t >= B.arrive) beat = j;
        return clamp01((t - B.arrive) / Math.max(1e-6, Math.min(B.dur, quick)));
      });
      if (t < S.body) beat = -1;
      else if (beat < 0) beat = 0;
      const p = raw.map((r, j) => S.beats[j].ease(r));
      const trans =
        t < S.body && S.trans.dur > 0
          ? {
              type: S.trans.type,
              from: i - 1,
              to: i,
              p: clamp01((t - S.start) / S.trans.dur),
              dur: S.trans.dur,
              fromT: i ? t - scenes[i - 1].body : 0,
            }
          : null;
      const B = beat >= 0 ? S.beats[beat] : null;
      return {
        t,
        total,
        scene: i,
        id: S.id,
        chapter: S.chapter,
        beat,
        beatT: B ? t - B.start : 0,
        sceneT: t - S.body,
        raw,
        p,
        trans,
        // progress of a move inside a beat: k(beat, 0.2, 0.8, 'out') runs 0 -> 1 while the beat goes 20% -> 80%
        k: (j, t0 = 0, t1 = 1, e = 'inOut') => ease(e)(clamp01(((raw[j] || 0) - t0) / Math.max(1e-6, t1 - t0))),
      };
    }

    // time of a beat's moments: 'start', 'arrive', 'shown' (fully in, hold begins), 'end'
    const timeOf = (i, j = 0, where = 'shown') => {
      const S = scenes[clamp(i, 0, scenes.length - 1)];
      if (j < 0) return S.start;
      return S.beats[clamp(j, 0, S.beats.length - 1)][where];
    };
    // flat list of beats in order: [{ scene, beat }], for next/back
    const flat = [];
    scenes.forEach((S) => S.beats.forEach((B) => flat.push({ scene: S.index, beat: B.index, B })));
    const flatIndex = (t) => {
      let k = 0;
      for (let n = 0; n < flat.length; n++) if (flat[n].B.start <= t + 1e-9) k = n;
      return k;
    };
    const sceneIndex = (idOrIndex) =>
      typeof idOrIndex === 'number'
        ? clamp(idOrIndex, 0, scenes.length - 1)
        : scenes.findIndex((S) => S.id === idOrIndex);

    return { scenes, chapters, total, at, timeOf, flat, flatIndex, sceneIndex, sceneAt };
  }

  // Fixed-step clock: real time goes in, whole 1/fps steps come out, so frame rate never changes what is shown
  // at a given t, and an export stepping at 1/60 s sees exactly the frames a viewer saw.
  function clock(fps = 60) {
    let base = 0,
      n = 0,
      acc = 0;
    return {
      fps,
      get t() {
        return base + n / fps;
      },
      // a seek lands exactly on t; steps continue from there in whole 1/fps steps
      set(t) {
        base = t;
        n = 0;
        acc = 0;
      },
      // dt in seconds of real time (capped, so a sleeping tab doesn't jump); rate: 1 forward, -2.4 rewinding
      advance(dt, rate = 1) {
        acc += Math.min(Math.max(dt, 0), 0.25) * rate;
        const k = acc >= 0 ? Math.floor(acc * fps + 1e-9) : Math.ceil(acc * fps - 1e-9);
        n += k;
        acc -= k / fps;
        return k;
      },
      step(k = 1) {
        n += k;
      },
    };
  }

  DHS.beats = { EASE, READING, countWords, beatWords, readingHold, hash, rng, compile, clock, clamp, clamp01 };
})(globalThis);
