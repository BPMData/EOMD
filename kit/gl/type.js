/* EOMD kit: gl/type.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/src/gl/type.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
/* TYPE: letters drawn one by one on the GPU (The Last Boring Slide's way), for headlines, chapter cards, big numbers
   and title cards. Each letter (or word) is its own small rectangle, cut from a letter sheet the browser draws sharp
   at the screen's pixel density, and can move, scale, rotate, skew, fade, blur and be clipped on its own.

   Three steps, each usable alone:
     1. where the letters go (CSS pixels, y down):
          T.layout(text, { family, weight, style, size, x, y, width, align, lineHeight, letterSpacing })
                                         wraps and places text itself (posters, title cards, inside a scene)
          T.fromElements(els, origin)    the letters exactly where the browser put them in HTML (one element per
                                         word, origin = the rectangle the canvas covers); the essay words layer
                                         uses this, so HTML keeps the layout, wrapping, screen readers and checks
        Both give runs: [{ text, x, y, w, h, asc, size, font, dir, word, line, index, ink, joined }] and lines.
        Scripts whose letters join or run right to left (Arabic, Hebrew, Devanagari, Thai, ...) come as whole words:
        cutting them into letters would break their shapes.
     2. how they arrive (a pure function of time, so seeks, stills and MP4 frames match playback):
          T.arrive(runs, { arrive, by, stagger, dur, within }, t)  ->  per run { a, dx, dy, s, r, k, b, clip }
          arrive  fade | rise (up from behind its line) | descend (down from behind its line: rise's opposite) |
                  drop (falls from above, a small settle) | lift (springs up from below: drop's opposite) |
                  blur (into focus) | type (one at a time) | scatter (from loose positions) |
                  track (letter-spacing closes up) | spin (spins on its upright axis, slows, locks flat) |
                  flip (a desk flip calendar: a page hinged at its top edge comes over the top from behind,
                  blank side first, and slaps down showing its letter; a space is a beat of its own;
                  from: 'side' instead turns it a quarter turn in from edge-on) |
                  swing (hinged at its top edge, swings down and settles like a sign)
          by      letter | word | line      stagger: seconds between units     dur: seconds per unit
          within  seconds: every unit is in by then (the stagger shrinks to fit)
          speed   1 = as designed; 0.5 = everything twice as slow (dur, stagger and within together)
          from    'above' | 'below': turns rise or drop round (rise from above = descend, drop from below = lift);
                  flip: 'above' (default, the flip calendar) | 'side' (a quarter turn about the upright axis)
          turns   spin only: whole turns before it locks (default 2)
        The 3D styles turn letters in depth with perspective. A letter turning edge-on reads as a flicker, so a
        spinning letter stays faint until it is down to 1.5 turns a second (3 edge-ons a second, the flash limit);
        T.flicker(spec) measures the worst flicker per second of any style and setting.
        Nothing here flashes: every letter's opacity only rises while it arrives.
          T.flicker(spec)  ->  flashes per second at worst (one letter's visible area: opacity x how face-on it is)
     3. drawing them:
          const R = T.create(canvasOrGl, { linear })    a transparent overlay canvas (own WebGL2 context), or a
                                                        WebGL2 context you already draw with (then it draws into
                                                        your framebuffer: a title inside a scene)
          R.draw(runs, states, { W, H, dpr, alpha, fb, clear, ink })    W, H in CSS pixels; ink [r,g,b] 0..1 sRGB
                                                        for runs without their own; linear: true converts ink to
                                                        linear light (for the essay's scene buffers and the lens)
          R.resize(W, H, dpr), R.clear(), R.pixels(), R.ok, R.atlas
   The blur is a 28-tap disc; the letter sheet is a 2048 x 2048 canvas that refills itself when full or when a web
   font finishes loading (R.atlas.onchange). Colour emoji keep their colours.
   Standalone: needs only the DHS namespace (DHS.gl.LIB for linear ink, when present). */
(function (G) {
  'use strict';
  const DHS = (G.DHS = G.DHS || {});
  const GL = (DHS.gl = DHS.gl || {});
  const T = (GL.type = GL.type || {});
  const doc = G.document;

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const smooth = (x) => ((x = clamp01(x)), x * x * (3 - 2 * x));
  const out3 = (x) => 1 - (1 - clamp01(x)) ** 3;
  const hash = (n) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // ---- text units
  const SEG = G.Intl && G.Intl.Segmenter ? new G.Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
  T.graphemes = (s) => (SEG ? Array.from(SEG.segment(s), (x) => x.segment) : Array.from(s));
  // joining or right-to-left scripts: Hebrew, Arabic, Syriac, Thaana, N'Ko, Indic, Thai, Lao, Tibetan, Myanmar,
  // Khmer, Mongolian, Javanese, Arabic presentation forms
  const JOINED = /[֐-ࣿऀ-෿฀-໿ༀ-࿿က-႟ក-៿᠀-᢯ꦀ-꧟יִ-﷿ﹰ-﻿]/;
  T.joined = (s) => JOINED.test(s);
  const COLOR = /\p{Extended_Pictographic}/u;
  T.fontString = (o) => `${o.style || 'normal'} ${o.weight || 400} ${o.size}px ${o.family || 'system-ui, sans-serif'}`;

  const canvas2d = (w, h) => {
    if (doc) {
      const c = doc.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }
    return new G.OffscreenCanvas(w, h);
  };

  // ---- the letter sheet: each run's text drawn once, white on transparent, at device pixels
  T.atlas = (size = 2048) => {
    const cv = canvas2d(size, size),
      ctx = cv.getContext('2d');
    const A = { canvas: cv, size, gen: 0, dirty: true, map: new Map(), onchange: null };
    let x = 1,
      y = 1,
      rowH = 0,
      full = false;
    A.clear = () => {
      ctx.clearRect(0, 0, size, size);
      A.map.clear();
      x = y = 1;
      rowH = 0;
      full = false;
      A.gen++;
      A.dirty = true;
    };
    const waiting = new Set();
    // font: CSS font string at the run's CSS size; scale: device pixels per CSS pixel
    A.get = (text, font, size0, scale, dir) => {
      const px = Math.max(1, Math.round(size0 * scale * 4) / 4);
      const f = font.replace(/(\d+(\.\d+)?)px/, px + 'px');
      const key = f + '|' + (dir || 'ltr') + '|' + text;
      let g = A.map.get(key);
      if (g) return g;
      if (full) return null;
      if (doc && doc.fonts && doc.fonts.check && !doc.fonts.check(f, text) && !waiting.has(f)) {
        // a web font that hasn't loaded: draw with what's there now, redraw the sheet once it arrives
        waiting.add(f);
        doc.fonts.load(f, text).then(
          () => {
            waiting.delete(f);
            A.clear();
            if (A.onchange) A.onchange();
          },
          () => waiting.delete(f)
        );
      }
      ctx.font = f;
      ctx.direction = dir || 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      const m = ctx.measureText(text),
        adv = m.width;
      const asc = m.fontBoundingBoxAscent != null ? m.fontBoundingBoxAscent : px * 0.92,
        desc = m.fontBoundingBoxDescent != null ? m.fontBoundingBoxDescent : px * 0.24;
      // ink can reach past the advance box (italics, f, j): pad the cell to hold all of it
      const padL = Math.ceil(Math.max(0, m.actualBoundingBoxLeft || 0)) + 2,
        padR = Math.ceil(Math.max(0, (m.actualBoundingBoxRight || adv) - adv)) + 2,
        padT = Math.ceil(Math.max(0, (m.actualBoundingBoxAscent || asc) - asc)) + 2,
        padB = Math.ceil(Math.max(0, (m.actualBoundingBoxDescent || desc) - desc)) + 2;
      const w = Math.min(size - 2, Math.ceil(padL + adv + padR)),
        h = Math.min(size - 2, Math.ceil(padT + asc + desc + padB));
      if (x + w + 1 > size) {
        x = 1;
        y += rowH + 1;
        rowH = 0;
      }
      if (y + h + 1 > size) {
        full = true;
        return null;
      }
      ctx.fillStyle = '#fff';
      ctx.fillText(text, x + padL, y + padT + asc);
      g = {
        uv: [x / size, y / size, (x + w) / size, (y + h) / size],
        // the cell in CSS pixels, relative to the run's advance box (left, top of its line box)
        l: -padL / scale,
        t: -padT / scale,
        w: w / scale,
        h: h / scale,
        color: COLOR.test(text),
      };
      A.map.set(key, g);
      x += w + 1;
      rowH = Math.max(rowH, h);
      A.dirty = true;
      return g;
    };
    return A;
  };

  // ---- 1a. layout without HTML: greedy word wrap, letters placed from prefix widths (kerning kept)
  let mctx = null;
  T.layout = (text, o = {}) => {
    if (!mctx) mctx = canvas2d(8, 8).getContext('2d');
    const size = o.size || 48,
      font = T.fontString(Object.assign({}, o, { size })),
      ls = (o.letterSpacing || 0) * size,
      lh = (o.lineHeight || 1.15) * size,
      maxW = o.width || Infinity,
      dir = o.dir || 'ltr';
    mctx.font = font;
    mctx.direction = dir;
    const meas = (s) => mctx.measureText(s).width + ls * T.graphemes(s).length;
    const m0 = mctx.measureText('Hg'),
      asc = m0.fontBoundingBoxAscent != null ? m0.fontBoundingBoxAscent : size * 0.92,
      desc = m0.fontBoundingBoxDescent != null ? m0.fontBoundingBoxDescent : size * 0.24;
    const lines = [];
    String(text)
      .split('\n')
      .forEach((para) => {
        let cur = '';
        para.split(/(\s+)/).forEach((part) => {
          if (!part) return;
          const next = cur + part;
          if (cur.trim() && !/^\s+$/.test(part) && meas(next.trimEnd()) > maxW) {
            lines.push(cur.trimEnd());
            cur = part;
          } else cur = next;
        });
        lines.push(cur.trimEnd());
      });
    const runs = [],
      L = [];
    let word = 0,
      index = 0;
    const x0 = o.x || 0,
      y0 = o.y || 0;
    lines.forEach((line, li) => {
      const lw = meas(line),
        top = y0 + li * lh + (lh - (asc + desc)) / 2;
      const left =
        o.align === 'center'
          ? x0 + ((isFinite(maxW) ? maxW : 0) - lw) / 2
          : o.align === 'right'
            ? x0 + (isFinite(maxW) ? maxW : 0) - lw
            : x0;
      L.push({ l: left, t: y0 + li * lh, r: left + lw, b: y0 + (li + 1) * lh });
      let at = 0;
      line.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) return void (at += part.length);
        const joined = T.joined(part);
        const units = joined ? [part] : T.graphemes(part);
        let off = 0;
        units.forEach((u) => {
          const before = line.slice(0, at + off);
          const x = left + (before ? meas(before) : 0);
          const w = mctx.measureText(u).width;
          runs.push({
            text: u,
            x,
            y: top,
            w,
            h: asc + desc,
            asc,
            size,
            font,
            dir,
            word,
            line: li,
            index: index++,
            joined,
          });
          off += u.length;
        });
        at += part.length;
        word++;
      });
    });
    return { runs, lines: L };
  };

  // ---- 1b. layout from HTML: each element is one word; letters are where the browser drew them
  T.fromElements = (els, origin) => {
    const runs = [],
      lines = [];
    const ox = origin ? origin.left : 0,
      oy = origin ? origin.top : 0;
    let index = 0;
    els.forEach((el, word) => {
      const cs = G.getComputedStyle(el),
        size = parseFloat(cs.fontSize);
      const font = `${cs.fontStyle} ${cs.fontWeight} ${size}px ${cs.fontFamily}`;
      const ink = (cs.color.match(/[\d.]+/g) || [243, 240, 232]).slice(0, 3).map((v) => +v / 255);
      const dir = cs.direction;
      const walker = doc.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
      const range = doc.createRange();
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const s = n.data,
          joined = T.joined(s) || dir === 'rtl';
        const units = joined ? [s] : T.graphemes(s);
        let off = 0;
        units.forEach((u) => {
          range.setStart(n, off);
          range.setEnd(n, off + u.length);
          off += u.length;
          if (/^\s+$/.test(u)) return;
          const r = range.getClientRects()[0] || range.getBoundingClientRect();
          if (!r || (!r.width && !r.height)) return;
          // the line box's top is the font's ascent above the baseline; the sheet measures the same font
          runs.push({
            text: u,
            x: r.left - ox,
            y: r.top - oy,
            w: r.width,
            h: r.height,
            size,
            font,
            dir,
            word,
            line: 0,
            index: index++,
            ink,
            joined,
          });
        });
      }
    });
    // lines: runs whose tops sit within a third of a letter of each other
    runs.forEach((r) => {
      let L = lines.find((l) => Math.abs(l.t - r.y) < r.size * 0.33);
      if (!L) lines.push((L = { l: r.x, t: r.y, r: r.x + r.w, b: r.y + r.h }));
      L.l = Math.min(L.l, r.x);
      L.r = Math.max(L.r, r.x + r.w);
      L.t = Math.min(L.t, r.y);
      L.b = Math.max(L.b, r.y + r.h);
      r.line = lines.indexOf(L);
    });
    return { runs, lines };
  };

  // ---- 2. arrivals
  const STAGGER = { letter: 0.035, word: 0.085, line: 0.18 };
  const DUR = {
    fade: 0.6,
    rise: 0.75,
    descend: 0.75,
    drop: 0.7,
    lift: 0.7,
    blur: 0.9,
    type: 0.06,
    scatter: 1.1,
    track: 1.2,
    spin: 1.5,
    flip: 0.55,
    swing: 1.3,
  };
  T.STYLES = Object.keys(DUR);
  T.arrive = (runs, spec, t, lines) => {
    spec = typeof spec === 'string' ? { arrive: spec } : spec || {};
    const style = DUR[spec.arrive] ? spec.arrive : 'fade';
    let by = spec.by || (style === 'track' ? 'line' : 'letter');
    if (by === 'letter' && runs.some((r) => r.joined)) by = 'word';
    // flip and type letter by letter: each space between words takes a beat too (H E L L O, a pause, W O R L D)
    const gaps = ((style === 'flip' && spec.from !== 'side') || style === 'type') && by === 'letter';
    const unit = (r) => (by === 'line' ? r.line : by === 'word' ? r.word : r.index + (gaps ? r.word : 0));
    const n = runs.length ? Math.max(...runs.map(unit)) + 1 : 0;
    const dur = spec.dur || (style === 'flip' && spec.from === 'side' ? 0.8 : DUR[style]),
      speed = spec.speed > 0 ? spec.speed : 1;
    // which way the masked (rise, descend) and the sprung (drop, lift) styles move: 1 = up into place, -1 = down
    const up =
      style === 'descend' || style === 'drop' ? (spec.from === 'below' ? 1 : -1) : spec.from === 'above' ? -1 : 1;
    let stag =
      spec.stagger != null
        ? spec.stagger
        : style === 'type'
          ? 0.045
          : style === 'flip' && by === 'letter' && spec.from !== 'side'
            ? 0.08
            : STAGGER[by];
    if (spec.within != null && n > 1) stag = Math.min(stag, Math.max(0, spec.within - dur) / (n - 1));
    // line centres, for track
    const lc = {};
    if (style === 'track')
      runs.forEach((r) => {
        const c = lc[r.line] || (lc[r.line] = [Infinity, -Infinity]);
        c[0] = Math.min(c[0], r.x);
        c[1] = Math.max(c[1], r.x + r.w);
      });
    return runs.map((r) => {
      const p = (t * speed - unit(r) * stag) / dur,
        e = out3(p),
        q = 1 - e,
        S = { a: 0, dx: 0, dy: 0, s: 1, r: 0, k: 0, b: 0, clip: false, rx: 0, ry: 0, hinge: false, back: true };
      if (p <= 0) return S;
      switch (style) {
        case 'fade':
          S.a = smooth(p);
          break;
        case 'rise':
        case 'descend':
          S.dy = up * q * r.h * 1.05;
          S.k = -0.12 * q * up;
          S.a = clamp01(p * 4);
          S.clip = true;
          break;
        case 'drop':
        case 'lift': {
          // ease out with a small settle (back ease, 6% over)
          const c1 = 1.2,
            x = clamp01(p) - 1,
            eb = 1 + (c1 + 1) * x * x * x + c1 * x * x;
          S.dy = up * (1 - eb) * r.size * 0.75;
          S.a = clamp01(p * 3);
          break;
        }
        case 'blur':
          S.b = q * r.size * 0.4;
          S.s = 1 + 0.1 * q;
          S.a = smooth(p * 1.3);
          break;
        case 'type':
          S.a = clamp01(p);
          break;
        case 'scatter': {
          const h1 = hash(r.index + 0.5),
            h2 = hash(r.index * 1.7 + 3.1),
            h3 = hash(r.index * 2.3 + 7.7);
          const ang = h1 * Math.PI * 2,
            rad = r.size * (0.6 + 1.4 * h2);
          S.dx = Math.cos(ang) * rad * q;
          S.dy = Math.sin(ang) * rad * q;
          S.r = (h3 - 0.5) * 1.4 * q;
          S.s = 1 - 0.35 * q;
          S.b = q * r.size * 0.12;
          S.a = smooth(p * 1.6);
          break;
        }
        case 'track': {
          const c = lc[r.line],
            mid = (c[0] + c[1]) / 2;
          S.dx = (r.x + r.w / 2 - mid) * 0.32 * q;
          S.b = q * r.size * 0.08;
          S.a = smooth(p * 1.3);
          break;
        }
        case 'spin': {
          // turns slow as 3N(1-p)^2 * speed/dur a second; a ghost (9%: its flicker stays under the 10% that counts as a
          // flash) until that is 1.5 or less (p0), then full
          const N = spec.turns > 0 ? spec.turns : 2,
            p0 = Math.max(0, 1 - Math.sqrt(dur / (2 * N * speed)));
          S.ry = -2 * Math.PI * N * q;
          S.a = p < p0 ? 0.09 * smooth(p / p0) : 0.09 + 0.91 * smooth((p - p0) / Math.max(0.05, Math.min(0.3, 1 - p0)));
          break;
        }
        case 'flip': {
          if (spec.from === 'side') {
            // a quarter turn in from edge-on, about the upright axis, with a small settle
            const c1 = 1.2,
              x = clamp01(p) - 1,
              eb = 1 + (c1 + 1) * x * x * x + c1 * x * x;
            S.ry = -(Math.PI / 2) * (1 - eb);
            S.a = clamp01(p * 3);
            break;
          }
          // from above (the default): falls like a real page, slow over the top, faster and faster, a slap at 78%
          // of its time, then a small bounce back towards the viewer (the stack is behind it); its blank back is
          // never drawn
          const hit = 0.78,
            pc = clamp01(p);
          if (pc < hit) S.rx = -Math.PI * (1 - (pc / hit) ** 2);
          else {
            const u = (pc - hit) / (1 - hit);
            S.rx = -0.18 * Math.sin(Math.PI * u) * (1 - u);
          }
          S.hinge = true;
          S.back = false;
          S.a = 1;
          break;
        }
        case 'swing': {
          // starts laid flat towards the viewer, swings past upright and back, smaller each time, then rests
          const pc = clamp01(p);
          S.rx = -(Math.PI / 2) * (1 - pc) ** 2 * Math.cos(3 * Math.PI * pc);
          S.hinge = true;
          S.a = clamp01(p * 3.5);
          break;
        }
      }
      return S;
    });
  };
  // worst flashes per second of one letter arriving with this spec: its visible amount (opacity x how face-on it
  // is) sampled at 240 per second; a flash is a pair of opposite changes of 10% or more (WCAG 2.3.1's idea)
  T.flicker = (spec) => {
    const r = { text: 'A', x: 0, y: 0, w: 24, h: 48, size: 40, word: 0, line: 0, index: 0 };
    const fps = 240,
      v = [];
    for (let f = 0; f <= fps * 12; f++) {
      const S = T.arrive([r], spec, f / fps)[0];
      v.push(S.a * Math.abs(Math.cos(S.rx) * Math.cos(S.ry)));
    }
    // turning points that differ by at least 0.1 from the last one kept
    const ext = [0];
    let dir = 0;
    for (let i = 1; i < v.length; i++) {
      const last = v[ext[ext.length - 1]];
      if (dir >= 0 && v[i] > last) {
        if (dir > 0) ext[ext.length - 1] = i;
        else if (v[i] - last >= 0.1) ext.push(i), (dir = 1);
      } else if (dir <= 0 && v[i] < last) {
        if (dir < 0) ext[ext.length - 1] = i;
        else if (last - v[i] >= 0.1) ext.push(i), (dir = -1);
      } else if (dir > 0 && last - v[i] >= 0.1) ext.push(i), (dir = -1);
      else if (dir < 0 && v[i] - last >= 0.1) ext.push(i), (dir = 1);
    }
    // each change is half a flash; the most changes in any one second
    let worst = 0;
    for (let a = 0, b = 0; b < ext.length; b++) {
      while (ext[b] - ext[a] > fps) a++;
      worst = Math.max(worst, (b - a) / 2);
    }
    return worst;
  };
  // ---- 3. drawing
  const VS = `#version 300 es
layout(location=0) in vec2 c;
layout(location=1) in vec4 iCell;layout(location=2) in vec4 iUV;layout(location=3) in vec4 iXf;
layout(location=4) in vec4 iSt;layout(location=5) in vec4 iInk;layout(location=6) in vec4 iClip;
layout(location=7) in vec4 iR;
uniform vec2 uView;uniform float uDpr;
out vec2 vUV;flat out vec4 vRect,vSt,vInk,vClip;flat out float vHide;
void main(){
 float bl=iSt.z;vec2 hs=iCell.zw*.5+bl;
 vec2 l=(c*2.-1.)*hs;
 vUV=mix(iUV.xy,iUV.zw,l/iCell.zw+.5);
 vec2 q=l;q.x-=q.y*iSt.x;q*=iXf.z;
 /* a turn in depth (iR.y about the upright axis, iR.x about the level one) round a pivot iR.z px below the
    middle, seen from |iR.w| px away: w goes to the GPU so the letter's texture is drawn in true perspective.
    iR.w < 0: the letter's back is not drawn (facing away when cos(rx) cos(ry) < 0) */
 float w=1.,P=abs(iR.w);
 vHide=iR.w<0.&&cos(iR.x)*cos(iR.y)<0.?1.:0.;
 if(abs(iR.x)+abs(iR.y)>1e-5){
  vec3 p3=vec3(q.x,q.y-iR.z,0.);
  float cy=cos(iR.y),sy=sin(iR.y);p3=vec3(cy*p3.x+sy*p3.z,p3.y,-sy*p3.x+cy*p3.z);
  float cx=cos(iR.x),sx=sin(iR.x);p3=vec3(p3.x,cx*p3.y-sx*p3.z,sx*p3.y+cx*p3.z);
  w=max(.1,(P+p3.z)/P);q=p3.xy/w;q.y+=iR.z;}
 float cs=cos(iXf.w),sn=sin(iXf.w);q=vec2(cs*q.x-sn*q.y,sn*q.x+cs*q.y);
 vec2 ctr=iCell.xy+iXf.xy;
 /* at rest, put the cell on whole device pixels so letters are as sharp as the browser's */
 if(abs(iXf.x)+abs(iXf.y)<.01&&abs(iXf.z-1.)<1e-4&&abs(iXf.w)<1e-4&&abs(iSt.x)<1e-4&&bl<.01&&w==1.){
  vec2 tl=ctr-iCell.zw*.5;ctr+=floor(tl*uDpr+.5)/uDpr-tl;}
 vec2 pos=ctr+q;
 gl_Position=vec4((pos.x/uView.x*2.-1.)*w,(1.-pos.y/uView.y*2.)*w,0.,w);
 vRect=iUV;vSt=iSt;vInk=iInk;vClip=iClip;}`;
  const FS = `#version 300 es
precision highp float;
in vec2 vUV;flat in vec4 vRect,vSt,vInk,vClip;flat in float vHide;
uniform sampler2D uTex;uniform vec2 uView;uniform float uDpr,uAtlas,uLinear,uAlpha;out vec4 o;
vec3 toLin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec4 S(vec2 uv){if(uv.x<vRect.x||uv.y<vRect.y||uv.x>vRect.z||uv.y>vRect.w)return vec4(0);return texture(uTex,uv);}
void main(){
 vec4 s;float br=vSt.z*uDpr/uAtlas;
 if(vSt.z<.3)s=S(vUV);
 else{s=vec4(0);for(int i=0;i<28;i++){float r=sqrt((float(i)+.5)/28.),a=float(i)*2.39996;s+=S(vUV+vec2(cos(a),sin(a))*r*br);}s/=28.;}
 float al=vHide>.5?0.:vSt.y*uAlpha;
 vec2 P=vec2(gl_FragCoord.x/uDpr,uView.y-gl_FragCoord.y/uDpr); /* CSS px, y down */
 if(vSt.w>.5&&(P.x<vClip.x||P.x>vClip.z||P.y<vClip.y||P.y>vClip.w))al=0.;
 vec3 ink=uLinear>.5?toLin(vInk.rgb):vInk.rgb;
 o=(vInk.w>.5?s:vec4(ink*s.a,s.a))*al;}`;

  T.create = (target, opts = {}) => {
    const R = { ok: false, linear: !!opts.linear, atlas: T.atlas(opts.atlasSize || 2048) };
    R.draw = R.clear = R.resize = () => {};
    R.pixels = () => null;
    const own = !(G.WebGL2RenderingContext && target instanceof G.WebGL2RenderingContext);
    const gl = own
      ? target.getContext('webgl2', {
          alpha: true,
          premultipliedAlpha: true,
          antialias: false,
          depth: false,
          stencil: false,
          preserveDrawingBuffer: true,
        })
      : target;
    if (!gl) return R;
    R.gl = gl;
    const mk = (ty, src) => {
      const sh = gl.createShader(ty);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        console.error('type:', gl.getShaderInfoLog(sh));
        return null;
      }
      return sh;
    };
    const vs = mk(gl.VERTEX_SHADER, VS),
      fs = mk(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return R;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.error('type:', gl.getProgramInfoLog(prog));
      return R;
    }
    const U = {};
    ['uView', 'uDpr', 'uTex', 'uAtlas', 'uLinear', 'uAlpha'].forEach((k) => (U[k] = gl.getUniformLocation(prog, k)));
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const inst = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    const STRIDE = 28;
    for (let i = 0; i < 7; i++) {
      gl.enableVertexAttribArray(1 + i);
      gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, STRIDE * 4, i * 16);
      gl.vertexAttribDivisor(1 + i, 1);
    }
    gl.bindVertexArray(null);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    let data = new Float32Array(STRIDE * 64),
      W = 1,
      H = 1,
      DPR = 1;

    R.resize = (w, h, dpr = 1) => {
      W = Math.max(1, w);
      H = Math.max(1, h);
      DPR = dpr;
      if (own) {
        const cw = Math.max(1, Math.round(W * dpr)),
          ch = Math.max(1, Math.round(H * dpr));
        if (target.width !== cw) target.width = cw;
        if (target.height !== ch) target.height = ch;
      }
    };
    R.clear = () => {
      if (!own) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    };
    // runs and states as T.layout / T.fromElements and T.arrive give them; lines for clipping (rise)
    R.draw = (runs, states, v = {}) => {
      if (gl.isContextLost()) return;
      const w = v.W || W,
        h = v.H || H,
        dpr = v.dpr || DPR,
        ink0 = v.ink || [0.953, 0.941, 0.91];
      if (own && (v.W || v.dpr)) R.resize(w, h, dpr);
      if (own && v.clear !== false) R.clear();
      // gather glyphs; a full sheet is cleared and refilled once (the rest wait for the next frame)
      const glyph = (r) => R.atlas.get(r.text, r.font, r.size, dpr, r.dir);
      let gs = runs.map(glyph);
      if (gs.some((g) => !g)) {
        R.atlas.clear();
        gs = runs.map(glyph);
      }
      if (data.length < runs.length * STRIDE) data = new Float32Array(runs.length * STRIDE * 2);
      let n = 0;
      runs.forEach((r, i) => {
        const g = gs[i],
          s = states[i];
        if (!g || !s || s.a <= 0.001) return;
        const L = v.lines && v.lines[r.line],
          k = n * STRIDE;
        const cw = g.w,
          ch = g.h,
          cx = r.x + g.l + cw / 2,
          cy = r.y + g.t + ch / 2;
        const ink = r.ink || ink0;
        data.set(
          [
            cx,
            cy,
            cw,
            ch,
            g.uv[0],
            g.uv[1],
            g.uv[2],
            g.uv[3],
            s.dx,
            s.dy,
            s.s,
            s.r,
            s.k,
            s.a * (r.alpha != null ? r.alpha : 1),
            s.b,
            s.clip && L ? 1 : 0,
            ink[0],
            ink[1],
            ink[2],
            g.color ? 1 : 0,
            L ? L.l - r.size : 0,
            L ? L.t : 0,
            L ? L.r + r.size : 0,
            L ? L.b : 0,
            s.rx || 0,
            s.ry || 0,
            s.hinge ? -(g.t + ch / 2) : 0,
            // the distance the turn is seen from; negative: don't draw the letter's back (a page's blank side)
            r.size * 4 * (s.back === false ? -1 : 1),
          ],
          k
        );
        n++;
      });
      if (!n) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (R.atlas.dirty || R.atlas._gen !== R.atlas.gen) {
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, R.atlas.canvas);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        R.atlas.dirty = false;
        R.atlas._gen = R.atlas.gen;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, v.fb || null);
      gl.viewport(0, 0, Math.round(w * dpr), Math.round(h * dpr));
      gl.useProgram(prog);
      gl.uniform2f(U.uView, w, h);
      gl.uniform1f(U.uDpr, dpr);
      gl.uniform1f(U.uAtlas, R.atlas.size);
      gl.uniform1f(U.uLinear, R.linear ? 1 : 0);
      gl.uniform1f(U.uAlpha, v.alpha != null ? v.alpha : 1);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(U.uTex, 0);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, inst);
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, n * STRIDE), gl.DYNAMIC_DRAW);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    };
    // the overlay's pixels (own canvas only): { w, h, data } RGBA premultiplied, bottom row first
    R.pixels = () => {
      if (!own) return null;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const w = gl.drawingBufferWidth,
        h = gl.drawingBufferHeight,
        d = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d);
      return { w, h, data: d };
    };
    R.ok = true;
    return R;
  };
})(globalThis);
