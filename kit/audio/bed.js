/* EOMD kit: audio/bed.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/src/audio/bed.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
/* BED: one quiet generative ambient drone (near silence) for an essay, made with EOMD's DSP (DHS.dsp) in the page.
   A seamless loop: every partial and every slow swell has a whole number of cycles in the loop, the air (filtered
   noise) and the room are processed circularly, so the loop point can't be heard. Normalised to a loudness target
   (BS.1770 integrated, LUFS) and true-peak limited (default ceiling -1.5 dBTP). Same seed and knobs, same samples.

   const out = DHS.dsp.drain(DHS.bed.steps(knobs));     // { L, R, sr, seconds, lufs, truePeakDb, gainDb }
   result.smallSpeakerLufs: loudness above 300 Hz (what a phone or laptop speaker plays); keep it within ~6 dB of lufs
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

  // The character (Bryan): "music that sounds the way the Memorial to the Murdered Jews of Europe in Berlin looks":
  // austere, grey, even, slowly shifting, no melody, nothing that swells into drama. So: a fixed open chord (fifths
  // and a ninth, no third), every tone held the whole time, levels and overtones drifting a little and against each
  // other so the total stays even. It is made for small speakers first: the body sits in about 250 Hz to 2 kHz.
  const DEFAULTS = {
    seed: 7,
    seconds: 30, // loop length
    sr: 48000,
    root: 62, // MIDI note of the lowest body tone (62 = D4, 294 Hz): where phone and laptop speakers play
    chord: [0, 7, 12, 14, 19], // semitones above the root: D4 A4 D5 E5 A5
    partials: [1, 0.32, 0.16, 0.07, 0.035], // levels of each tone's harmonics 1..5 (soft overtones, a grey tone)
    shift: 0.3, // how far tone levels and overtones drift (0 = still; small keeps it even)
    low: 0.35, // optional weight: the root two octaves down (D2) for headphones; never carries the sound; 0 = off
    air: 0.3, // breath of band-passed noise around 1-3 kHz (0 = none)
    brightness: 3600, // lowpass on the tones, Hz
    lufs: -28, // integrated loudness target: quiet, under the words, but audible on small speakers
    ceiling: -1.5, // true-peak ceiling, dBTP
    room: 0.3, // reverb send
    fade: 4, // seconds of fade in when sound starts
    measure: false, // true: also measure the exact true peak (slow; tools/render-bed.js sets it for the ffmpeg check)
  };

  // a sine from a table (fast, and the same in the page, the worker and Node)
  const TBL = 4096,
    SIN = new Float32Array(TBL + 1);
  for (let i = 0; i <= TBL; i++) SIN[i] = Math.sin((2 * Math.PI * i) / TBL);
  const sinT = (ph) => {
    const x = (ph - Math.floor(ph)) * TBL,
      i = x | 0;
    return SIN[i] + (SIN[i + 1] - SIN[i]) * (x - i);
  };

  // Small-speaker check: loudness of what a phone or laptop speaker can play (above 300 Hz, 4th-order highpass)
  // next to the full-band loudness. Within about 6 dB means the bed doesn't live only in the bass.
  function* smallSpeaker(bus, sr) {
    const P = DHS.dsp;
    const hp = yield* P.steps.circular(bus, () => {
      const a = P.rbjHighpass(300, 0.7071, sr),
        b = P.rbjHighpass(300, 0.7071, sr),
        c = P.rbjHighpass(300, 0.7071, sr),
        d = P.rbjHighpass(300, 0.7071, sr);
      return (l, r) => [b(a(l)), d(c(r))];
    });
    return yield* P.steps.lufs(hp, sr);
  }

  function* steps(knobs = {}) {
    const P = DHS.dsp,
      k = Object.assign({}, DEFAULTS, knobs);
    const sr = k.sr,
      N = Math.round(k.seconds * sr),
      L = N / sr,
      TAU = Math.PI * 2;
    const rnd = P.rng(k.seed);
    const bus = P.bus(N);
    // whole cycles in the loop, so nothing jumps at the loop point
    const cyc = (f) => Math.max(1, Math.round(f * L)) / L;
    const n = k.chord.length;
    for (let v = 0; v < n; v++) {
      const f = cyc(P.mtof(k.root + k.chord[v])),
        beat = (1 + v) / L, // a second copy this far above: a very slow grey beating, no vibrato
        ph = (rnd() + 1) * Math.PI,
        drift = ((v + 0.5) / n) * 2 * Math.PI, // phases spread round the circle: as one tone fades, another rises
        amp = 0.22 / (1 + v * 0.35),
        pan = ((v % 2 ? 1 : -1) * (0.15 + 0.1 * v)) / 1.5;
      const hs = k.partials.map((w, h) => ({ w, f: cyc(f * (h + 1)), ph: rnd() }));
      const buf = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const t = i / sr,
          u = t / L;
        // the change is mostly in the overtones (the grey shifts); levels drift by at most shift/2 (about 1.5 dB)
        const lv = 1 - k.shift * 0.25 * (1 - Math.cos(2 * Math.PI * u + drift));
        const tone = 1 + k.shift * Math.sin(2 * Math.PI * 2 * u + drift + ph);
        let x = 0.2 * sinT((f + beat) * t + ph); // faint, so the beating shimmers instead of swelling
        for (let h = 0; h < hs.length; h++) x += hs[h].w * (h ? tone : 1) * sinT(hs[h].f * t + hs[h].ph);
        buf[i] = x * amp * lv;
        if ((i & 32767) === 32767) yield;
      }
      P.write(bus, buf, 0, 1, pan);
    }
    // the optional low layer: weight on headphones, far below the body's level on small speakers
    if (k.low > 0) {
      const f = cyc(P.mtof(k.root - 24)),
        buf = new Float32Array(N);
      for (let i = 0; i < N; i++) {
        const t = i / sr;
        buf[i] = k.low * 0.22 * (sinT(f * t) + 0.25 * sinT(2 * f * t));
        if ((i & 32767) === 32767) yield;
      }
      P.write(bus, buf, 0, 1, 0);
    }
    // tone colour
    const body = yield* P.steps.circular(bus, () => {
      const a = P.svf(),
        b = P.svf();
      return (l, r) => [a(l, k.brightness, 0.5, sr), b(r, k.brightness, 0.5, sr)];
    });
    // air: noise band-passed round 1.8 kHz (circular, so its filter state is continuous across the loop)
    if (k.air > 0) {
      const air = P.bus(N);
      for (let i = 0; i < N; i++) {
        air.L[i] = rnd() * k.air * 0.25;
        air.R[i] = rnd() * k.air * 0.25;
      }
      yield;
      const f = yield* P.steps.circular(air, () => {
        const a = P.svf(),
          b = P.svf();
        return (l, r) => [a(l, 1800, 0.55, sr, 'bp'), b(r, 1800, 0.55, sr, 'bp')];
      });
      P.mixInto(body, f);
    }
    let out = body;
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
      smallSpeakerLufs: yield* smallSpeaker(out, sr),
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
