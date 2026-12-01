/* EOMD kit: audio/bed.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/src/audio/bed.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
/* BED: one quiet generative ambient drone (near silence) for an essay, made with EOMD's DSP (DHS.dsp) in the page.
   A seamless loop: every partial and every slow swell has a whole number of cycles in the loop, the air (filtered
   noise) and the room are processed circularly, so the loop point can't be heard. Normalised to a loudness target
   (BS.1770 integrated, LUFS) and true-peak limited (default ceiling -1.5 dBTP). Same seed and knobs, same samples.

   const out = DHS.dsp.drain(DHS.bed.steps(knobs));     // { L, R, sr, seconds, lufs, truePeakDb, gainDb }
   DHS.bed.renderAsync(knobs).then(...)                  // in a worker; or in ~8 ms slices on the main thread
   const sound = DHS.bed.sound(knobs);                   // the essay player's sound hook (DHS.essay.mount opts.sound)
     sound.prepare()            starts rendering now (the player calls it when it mounts)
     sound.start(audioContext)  when rendered, loops it with a slow fade in
     sound.update(t, playing)   fades out on pause, back in on play
     sound.setMuted(on)         the player's sound button
   Needs DHS.dsp (audio/dsp.js). Hits and effects are not here yet (kit TODO). */
(function (G) {
  'use strict';
  const DHS = (G.DHS = G.DHS || {});

  const DEFAULTS = {
    seed: 7,
    seconds: 30, // loop length
    sr: 48000,
    root: 38, // MIDI note of the lowest tone (38 = D2)
    chord: [0, 7, 12, 19], // semitones above the root
    lufs: -36, // integrated loudness target: near silence on laptop and phone speakers; the brief can change it
    ceiling: -1.5, // true-peak ceiling, dBTP
    air: 0.25, // filtered-noise level relative to the tones (0 = none)
    brightness: 700, // lowpass on the tones and air, Hz
    room: 0.35, // reverb send
    fade: 4, // seconds of fade in when sound starts
    measure: false, // true: also measure the exact true peak (slow; tools/render-bed.js sets it for the ffmpeg check)
  };

  function* steps(knobs = {}) {
    const P = DHS.dsp,
      k = Object.assign({}, DEFAULTS, knobs);
    const sr = k.sr,
      N = Math.round(k.seconds * sr),
      L = N / sr,
      TAU = Math.PI * 2;
    const rnd = P.rng(k.seed);
    const bus = P.bus(N);
    // tones: each a pair of sines a whole number of cycles apart over the loop (a slow beating), with a soft
    // second harmonic, swelling at 1 or 2 cycles a loop
    const cyc = (f) => Math.max(1, Math.round(f * L)) / L;
    for (let v = 0; v < k.chord.length; v++) {
      const f = cyc(P.mtof(k.root + k.chord[v])),
        f2 = f + (1 + v) / L,
        sw = 1 + (v % 2),
        ph = (rnd() + 1) * Math.PI,
        amp = 0.25 / (1 + v * 0.6),
        pan = v % 2 ? 0.35 : -0.35;
      const buf = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const t = i / sr;
        const s = Math.sin(TAU * f * t) + 0.7 * Math.sin(TAU * f2 * t + ph) + 0.12 * Math.sin(TAU * 2 * f * t);
        buf[i] = s * amp * (0.55 + 0.45 * Math.sin((TAU * sw * t) / L + ph));
        if ((i & 32767) === 32767) yield;
      }
      P.write(bus, buf, 0, 1, pan);
    }
    // air: noise, lowpassed (circular, so its filter state is continuous across the loop)
    if (k.air > 0) {
      const air = P.bus(N);
      for (let i = 0; i < N; i++) {
        air.L[i] = rnd() * k.air * 0.2;
        air.R[i] = rnd() * k.air * 0.2;
      }
      yield;
      const f = yield* P.steps.circular(air, () => {
        const a = P.svf(),
          b = P.svf();
        return (l, r) => [a(l, k.brightness * 0.6, 0.6, sr), b(r, k.brightness * 0.6, 0.6, sr)];
      });
      P.mixInto(bus, f);
    }
    // tone colour, then the room
    let out = yield* P.steps.circular(bus, () => {
      const a = P.svf(),
        b = P.svf();
      return (l, r) => [a(l, k.brightness, 0.5, sr), b(r, k.brightness, 0.5, sr)];
    });
    if (k.room > 0) {
      const wet = yield* P.steps.circular(out, P.reverb({ sr, size: 0.86, damp: 0.5, lp: k.brightness * 3 }));
      P.mixInto(out, wet, k.room * 2.5);
    }
    // loudness target, then the true-peak limiter. The tones are lowpassed, so the true peak sits within a few dB of
    // the sample peak: when the sample peak is more than 6 dB under the ceiling the limiter can't act, and its
    // (slow) oversampled pass is skipped.
    const measured = yield* P.steps.lufs(out, sr);
    const gainDb = k.lufs - measured,
      g = P.db(gainDb);
    let peak = 0;
    for (let i = 0; i < N; i++) {
      out.L[i] *= g;
      out.R[i] *= g;
      peak = Math.max(peak, Math.abs(out.L[i]), Math.abs(out.R[i]));
    }
    yield;
    let limited = false;
    if (P.todb(peak) > k.ceiling - 6) {
      out = (yield* P.steps.limit(out, sr, P.db(k.ceiling))).bus;
      limited = true;
    }
    return {
      L: out.L,
      R: out.R,
      sr,
      seconds: L,
      lufs: yield* P.steps.lufs(out, sr), // measured again after the gain (and the limiter, if it ran)
      samplePeakDb: P.todb(peak),
      truePeakDb: k.measure ? P.todb(P.truePeak(out)) : null,
      limited,
      gainDb,
    };
  }

  // In a page where the kit files are inlined, the bed renders in a background worker made from their own text, so
  // a busy or slow page (big screen, slow GPU, phone) can't starve it. Where workers are blocked, or the scripts
  // were loaded by src (dev pages), it renders on the main thread in ~8 ms slices.
  const SELF = G.document && G.document.currentScript ? G.document.currentScript.textContent : '';
  const inWorker = (knobs) =>
    new Promise((resolve, reject) => {
      const dsp = G.document && Array.from(G.document.scripts).find((x) => x.textContent.includes('(DHS.dsp = {})'));
      if (!SELF || !dsp || !G.Worker || !G.Blob || !G.URL) return reject(new Error('no worker sources'));
      const code =
        dsp.textContent +
        '\n' +
        SELF +
        '\nonmessage=(e)=>{const r=DHS.dsp.drain(DHS.bed.steps(e.data));postMessage(r,[r.L.buffer,r.R.buffer]);};';
      const url = G.URL.createObjectURL(new G.Blob([code], { type: 'text/javascript' }));
      let w;
      try {
        w = new G.Worker(url);
      } catch (err) {
        G.URL.revokeObjectURL(url);
        return reject(err);
      }
      const done = () => {
        w.terminate();
        G.URL.revokeObjectURL(url);
      };
      w.onmessage = (e) => {
        done();
        resolve(Object.assign(e.data, { via: 'worker' }));
      };
      w.onerror = (e) => {
        done();
        e.preventDefault && e.preventDefault();
        reject(new Error('worker failed'));
      };
      w.postMessage(knobs || {});
    });
  const renderAsync = (knobs) =>
    inWorker(knobs).catch(() =>
      DHS.dsp.runAsync(steps(knobs), { budgetMs: 8 }).then((r) => Object.assign(r, { via: 'main thread' }))
    );

  // The essay player's sound hook. Rendering takes a second or two of sliced work after "Begin with sound".
  function sound(knobs = {}) {
    const k = Object.assign({}, DEFAULTS, knobs);
    const S = { ctx: null, gain: null, src: null, muted: false, playing: false, status: 'idle', result: null };
    const level = () => (S.muted || !S.playing ? 0 : 1);
    const ramp = (secs) => {
      if (!S.gain) return;
      const now = S.ctx.currentTime;
      S.gain.gain.cancelScheduledValues(now);
      S.gain.gain.setValueAtTime(S.gain.gain.value, now);
      S.gain.gain.linearRampToValueAtTime(level(), now + secs);
    };
    // start rendering before anyone asks (the player calls this when it mounts): by the time the viewer has read
    // the start screen the bed is usually ready
    let job = null;
    S.prepare = () => {
      if (!job) {
        S.status = 'rendering';
        job = renderAsync(k);
      }
      return job;
    };
    S.start = (ctx) => {
      if (S.ctx) return;
      S.ctx = ctx;
      if (ctx.state === 'suspended') ctx.resume();
      return S.prepare().then(
        (r) => {
          S.result = r;
          const b = ctx.createBuffer(2, r.L.length, r.sr);
          b.copyToChannel(r.L, 0);
          b.copyToChannel(r.R, 1);
          S.gain = ctx.createGain();
          S.gain.gain.value = 0;
          S.gain.connect(ctx.destination);
          S.src = ctx.createBufferSource();
          S.src.buffer = b;
          S.src.loop = true;
          S.src.connect(S.gain);
          S.src.start();
          S.status = 'playing';
          ramp(k.fade);
        },
        (err) => {
          S.status = 'failed';
          console.warn('bed: no sound', err);
        }
      );
    };
    S.update = (t, playing) => {
      if (playing !== S.playing) {
        S.playing = playing;
        ramp(playing ? 1.5 : 0.6);
      }
    };
    S.setMuted = (m) => {
      S.muted = !!m;
      ramp(0.5);
    };
    return S;
  }

  DHS.bed = { DEFAULTS, steps, renderAsync, sound };
})(globalThis);
