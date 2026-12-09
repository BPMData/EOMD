/* EOMD kit: gl/army.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/src/gl/army.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
/* ARMY: letters and numbers that march like a crowd, the way the letter and number armies were drawn in the 1970
   cartoon of The Phantom Tollbooth. It isn't real 3D: each letter is stamped many times back along a path behind
   it, every copy (an "echo") a flatter, darker fill with the same dark outline, painted back to front, the front
   letter the lightest. A line of words becomes a column of troops.

   The look is a recipe, not frames: named formations (where the echoes go) and shades (the colours and outline)
   live as data in engine/src/gl/army-presets.js. Everything is a pure function of time, so a seek, a still and an
   MP4 frame all match playback.

     1. where the letters stand: runs from DHS.gl.type (T.layout(text, {...}) or T.fromElements(els, origin))
     2. where every echo is at time t:
          const troops = A.march(runs, spec, t)
          spec   { formation: 'march' | 'wave' | 'staircase' | 'swoop' | 'fan' | { ...a formation },
                   shade: 'pink' | 'blue' | 'gold' | { ...a shade },
                   speed: 1 (0.5 = all motion twice as slow), still: false (true: no stepping, the trail still
                   ripples unless wave is off; for reduced motion pass a fixed t instead),
                   enter: true (false: already in place at t = 0),
                   order: 'last' (the last letter of each line arrives first, the front of a charge) | 'first'
                   (the first letter first); overrides the formation's enter.order,
                   ...any formation field to override it (echoes, gap, heading, bend, wave, steps, recede, skew,
                   bob, lean, jitter, enter), colors: { ...any shade field to override it } }
          troops come back to front (draw them in that order; A.backToFront sorts two armies' troops together);
          each { run, j (letter), k (0 = the lead letter, 1.. = echoes back), z (depth: em back along the
                 trail), dx, dy (CSS px from the letter's place), s (scale), r (turn, radians), skew,
          fill, line ([r,g,b] 0..1 sRGB), inline (true on the lead), a (opacity) }
          A.recipe(spec)  ->  { f, shade }: the formation and shade after overrides
     3. drawing:
          const R = A.create(canvasOrGl, { linear, atlasSize, maxPx })   own transparent canvas, or a WebGL2
                                                         context you already draw with (then into your framebuffer)
          R.draw(troops, { W, H, dpr, alpha, fb, clear })   W, H in CSS px
          R.resize(W, H, dpr), R.clear(), R.pixels(), R.ok, R.sheet
   The letter sheet: each letter drawn once with its outline, on a black 2048 x 2048 canvas, three channels at
   once: red = the letter's fill, green = its outline, blue = the distance to the letter shrunk by the inset, whose
   edge is the lead letter's inner line (worked out once per letter; thin strokes get no line rather than dashes).
   The shader colours them, so one sheet serves every shade and every echo. A big letter is drawn into
   the sheet at most maxPx device pixels (default 480) tall and scaled up on screen; the sheet refills when full
   or when a web font finishes loading (R.sheet.onchange).
   Cost: letters x (echoes + 1) rectangles, one draw call; each copy is one texture read a pixel.
   Flashes: nothing here changes brightness over time; every copy keeps its colour, only the places move.
   Fonts: use one without overlapping contours. Most variable fonts have them, and the outline then shows lines
   inside the letters (fonts/Fraunces-SoftBlack-Latin.ttf has its overlaps removed).
   Standalone apart from runs: needs the DHS namespace; DHS.gl.LIB for linear light, when present. */
(function (G) {
  'use strict';
  const DHS = (G.DHS = G.DHS || {});
  const GL = (DHS.gl = DHS.gl || {});
  const A = (GL.army = GL.army || {});
  const doc = G.document;
  A.FORMATIONS = A.FORMATIONS || {};
  A.SHADES = A.SHADES || {};

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const EASE = {
    out3: (x) => 1 - (1 - clamp01(x)) ** 3,
    // eases out with a small overshoot (8%) and settle
    outBack: (x) => {
      const c1 = 1.3,
        y = clamp01(x) - 1;
      return 1 + (c1 + 1) * y * y * y + c1 * y * y;
    },
    linear: clamp01,
  };
  const hash = (n) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const rad = (d) => (d * Math.PI) / 180;
  const hex = (h) => {
    if (Array.isArray(h)) return h.slice(0, 3);
    let s = String(h).replace('#', '');
    if (s.length === 3) s = s.replace(/./g, '$&$&');
    const n = parseInt(s, 16);
    return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  };
  const mixc = (a, b, u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u];

  // ---- the recipe: a named formation and shade, with any fields the spec overrides
  const FKEYS = [
    'echoes',
    'gap',
    'heading',
    'bend',
    'wave',
    'steps',
    'recede',
    'skew',
    'bob',
    'lean',
    'jitter',
    'enter',
  ];
  A.recipe = (spec = {}) => {
    const fName = typeof spec.formation === 'string' ? spec.formation : null;
    const f = Object.assign(
      { echoes: 24, gap: 0.075, heading: 194, bend: 0, recede: 0, skew: 0, lean: 0, jitter: 0 },
      fName ? A.FORMATIONS[fName] || A.FORMATIONS.march : spec.formation || A.FORMATIONS.march
    );
    FKEYS.forEach((k) => {
      // enter: true / false only turns the arrival on or off (see A.march); an object replaces it
      if (spec[k] !== undefined && !(k === 'enter' && typeof spec[k] === 'boolean')) f[k] = spec[k];
    });
    const sName = typeof spec.shade === 'string' ? spec.shade : null;
    const s0 = Object.assign(
      { lead: '#f6d6f1', ramp: ['#e584c9', '#9c3a80'], curve: 1, line: '#2a0d2c', width: 0.03, inline: 0 },
      sName ? A.SHADES[sName] || A.SHADES.pink : spec.shade || A.SHADES.pink,
      spec.colors || {}
    );
    const shade = {
      lead: hex(s0.lead),
      ramp: (s0.ramp.length ? s0.ramp : [s0.lead]).map(hex),
      curve: s0.curve > 0 ? s0.curve : 1,
      line: hex(s0.line),
      width: Math.max(0, +s0.width || 0),
      inline: Math.max(0, +s0.inline || 0),
    };
    f.echoes = Math.max(0, Math.round(f.echoes));
    f.gap = Math.max(0.005, f.gap);
    return { f, shade };
  };
  // an echo's fill: k = 1 (just behind the lead) .. n (the back of the trail)
  const rampAt = (shade, k, n) => {
    const R = shade.ramp;
    if (R.length === 1 || n <= 1) return R[0].slice();
    const u = ((k - 1) / (n - 1)) ** shade.curve * (R.length - 1),
      i = Math.min(R.length - 2, Math.floor(u));
    return mixc(R[i], R[i + 1], u - i);
  };

  // ---- 2. the march: every echo of every letter at time t, back to front
  A.march = (runs, spec = {}, t = 0) => {
    const { f, shade } = A.recipe(spec);
    const speed = spec.speed > 0 ? spec.speed : 1,
      tt = t * speed;
    const N = f.echoes,
      gap = f.gap,
      h = Math.min(0.05, gap / 2),
      head = rad(f.heading),
      bend = rad(f.bend || 0),
      W = f.wave && f.wave.amp ? f.wave : null,
      St = f.steps && f.steps.every > 0 ? f.steps : null,
      B = f.bob && f.bob.amp && !spec.still ? f.bob : null,
      E = f.enter && spec.enter !== false ? f.enter : null,
      ease = E ? EASE[E.ease] || EASE.out3 : null;
    const fills = [shade.lead];
    for (let k = 1; k <= N; k++) fills.push(rampAt(shade, k, N));
    // the order letters arrive in, counted within each line: 'last' (default) brings the last letter in first,
    // like the front of a charge; 'first' starts with the first letter
    const first = (spec.order || (E && E.order) || 'last') === 'first',
      lineOf = (r) => (r.line !== undefined ? r.line : 0),
      wait = runs.map((r, j) => {
        let n = 0;
        runs.forEach((o, i) => {
          if (lineOf(o) === lineOf(r) && (first ? i < j : i > j)) n++;
        });
        return n;
      });
    const out = [];
    runs.forEach((run, j) => {
      const em = run.size || 48;
      // how far back along its own trail the letter still is (em): from E.from down to 0 as it arrives
      const u = E ? E.from * (1 - ease((tt - wait[j] * (E.stagger || 0)) / Math.max(0.01, E.dur))) : 0;
      // the trail: walk it in small steps from the letter's place, turning as the heading bends and ripples;
      // perspective (recede) shortens the steps as well as shrinking the echoes, so the far end converges
      const sMax = Math.max(0, u) + N * gap + h;
      const n = Math.ceil(sMax / h) + 1,
        px = new Float32Array(n + 1),
        py = new Float32Array(n + 1);
      const theta = (s) =>
        head +
        bend * s +
        (W ? rad(W.amp) * Math.sin(2 * Math.PI * (s / (W.len || 3) - (W.speed || 0) * tt + (W.phase || 0) * j)) : 0);
      for (let i = 0; i < n; i++) {
        const s = (i + 0.5) * h,
          th = theta(s),
          p = 1 / (1 + (f.recede || 0) * s);
        px[i + 1] = px[i] + Math.cos(th) * h * p;
        py[i + 1] = py[i] + Math.sin(th) * h * p;
      }
      const at = (s) => {
        // before the letter's place (an overshoot): straight on along the heading
        if (s <= 0) return [-Math.cos(head) * -s, -Math.sin(head) * -s];
        const x = s / h,
          i = Math.min(n - 1, Math.floor(x)),
          q = Math.min(1, x - i);
        let ax = px[i] + (px[i + 1] - px[i]) * q,
          ay = py[i] + (py[i + 1] - py[i]) * q;
        return [ax, ay];
      };
      const stepAt = (k) => {
        if (!B) return [0, 0];
        // a step: up and down once (a hop with a hard landing), and a tip one way then the other
        const x = (B.rate || 1) * (tt - k * (B.lag || 0)) - (B.phase || 0) * j;
        return [-(B.amp || 0) * Math.abs(Math.sin(Math.PI * x)), rad(f.lean || 0) * Math.sin(Math.PI * x)];
      };
      for (let k = 0; k <= N; k++) {
        const s = u + k * gap,
          [ox0, oy0] = at(s),
          [hop, tip] = stepAt(k),
          sd = Math.max(0, s),
          // a staircase: up a stair every few echoes (counted by echo, so the stairs travel with the letter and
          // never jump), on along the heading a little at each stair
          stair = St ? Math.floor(k / St.every) : 0,
          ox = ox0 + (St ? Math.cos(head) * (St.run || 0) * stair : 0),
          oy = oy0 - (St ? (St.rise || 0) * stair : 0),
          sc = 1 / (1 + (f.recede || 0) * sd),
          jx = k && f.jitter ? (hash(j * 131 + k * 7.13) - 0.5) * 2 * f.jitter : 0,
          jy = k && f.jitter ? (hash(j * 71 + k * 3.71 + 9) - 0.5) * 2 * f.jitter : 0;
        out.push({
          run,
          j,
          k,
          z: s,
          dx: (ox + jx) * em,
          dy: (oy + hop * sc + jy) * em,
          s: sc,
          r: tip,
          skew: Math.max(-1.5, Math.min(1.5, (f.skew || 0) * sd)),
          fill: fills[k],
          line: shade.line,
          width: shade.width,
          inset: shade.inline,
          inline: k === 0 && shade.inline > 0,
          a: 1,
        });
      }
    });
    return out.sort(A.backToFront);
  };
  // back to front by depth (how far back along its trail a copy is), so a letter still arriving from the distance
  // goes behind the ones already in; at the same depth the letter further along the line goes behind (its trail
  // runs back under the letter before it). To draw two armies together, concat their troops and sort with this.
  A.backToFront = (a, b) => b.z - a.z || b.j - a.j;
  A.count = (runs, spec) => runs.length * (A.recipe(spec).f.echoes + 1);

  // ---- the letter sheet: fill, outline and inner-line stroke in three channels of one black canvas
  const canvas2d = (w, h) => {
    if (doc) {
      const c = doc.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    }
    return new G.OffscreenCanvas(w, h);
  };
  // distances on a pixel grid (Felzenszwalb and Huttenlocher's exact squared distance transform): for every pixel,
  // the distance to the nearest pixel where on() is true
  const edt = (w, h, on) => {
    const INF = 1e20,
      d = new Float64Array(w * h),
      n = Math.max(w, h),
      f = new Float64Array(n),
      z = new Float64Array(n + 1),
      v = new Int32Array(n),
      o = new Float64Array(n);
    for (let i = 0; i < w * h; i++) d[i] = on(i) ? 0 : INF;
    const pass = (len, get, set) => {
      for (let q = 0; q < len; q++) f[q] = get(q);
      let k = 0;
      v[0] = 0;
      z[0] = -INF;
      z[1] = INF;
      for (let q = 1; q < len; q++) {
        let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
        while (s <= z[k]) {
          k--;
          s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
        }
        k++;
        v[k] = q;
        z[k] = s;
        z[k + 1] = INF;
      }
      k = 0;
      for (let q = 0; q < len; q++) {
        while (z[k + 1] < q) k++;
        o[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
      }
      for (let q = 0; q < len; q++) set(q, o[q]);
    };
    for (let x = 0; x < w; x++)
      pass(
        h,
        (q) => d[q * w + x],
        (q, val) => (d[q * w + x] = val)
      );
    for (let y = 0; y < h; y++)
      pass(
        w,
        (q) => d[y * w + q],
        (q, val) => (d[y * w + q] = val)
      );
    for (let i = 0; i < w * h; i++) d[i] = Math.sqrt(d[i]);
    return d;
  };
  // the lead letter's inner line, in the blue channel: the edge of the letter shrunk by the inset, with any part
  // too thin to hold a line smoothed away (an opening of radius INNER_R em), so thin strokes get no broken dashes.
  // Blue = the distance to that shrunk shape over 2 INNER_R (0 inside it): the line is where blue is one half.
  const INNER_R = 0.035;
  const innerLine = (ctx, x, y, w, h, insetPx, lw, r) => {
    const img = ctx.getImageData(x, y, w, h),
      p = img.data;
    // the inset is measured from the middle of the outline, so the line sits inset + half the outline inside
    const dOut = edt(w, h, (i) => p[i * 4] < 128); // inside the letter: distance to its edge
    const core = edt(w, h, (i) => dOut[i] >= insetPx + lw / 2 + r); // distance to the letter shrunk by inset + r
    for (let i = 0; i < w * h; i++) p[i * 4 + 2] = Math.min(255, Math.round((core[i] / (2 * r)) * 255));
    ctx.putImageData(img, x, y);
  };
  A.sheet = (size = 2048, maxPx = 480) => {
    const cv = canvas2d(size, size),
      ctx = cv.getContext('2d', { willReadFrequently: true });
    const S = { canvas: cv, size, gen: 0, dirty: true, map: new Map(), onchange: null };
    const GAP = 6; // between cells, so the sheet's smaller mip levels don't mix neighbours
    let x = GAP,
      y = GAP,
      rowH = 0,
      full = false;
    S.clear = () => {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, size, size);
      S.map.clear();
      x = y = GAP;
      rowH = 0;
      full = false;
      S.gen++;
      S.dirty = true;
    };
    S.clear();
    const waiting = new Set();
    // font: CSS font string; size0: CSS px; scale: device px per CSS px; width, inset: em
    S.get = (text, font, size0, scale, width, inset) => {
      const px = Math.max(1, Math.round(Math.min(size0 * scale, maxPx) * 4) / 4),
        k = px / size0; // sheet px per CSS px
      const f = font.replace(/(\d+(\.\d+)?)px/, px + 'px');
      const key = f + '|' + width + '|' + inset + '|' + text;
      let g = S.map.get(key);
      if (g) return g;
      if (full) return null;
      if (doc && doc.fonts && doc.fonts.check && !doc.fonts.check(f, text) && !waiting.has(f)) {
        waiting.add(f);
        doc.fonts.load(f, text).then(
          () => {
            waiting.delete(f);
            S.clear();
            if (S.onchange) S.onchange();
          },
          () => waiting.delete(f)
        );
      }
      ctx.font = f;
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      const m = ctx.measureText(text),
        adv = m.width;
      const asc = m.fontBoundingBoxAscent != null ? m.fontBoundingBoxAscent : px * 0.92,
        desc = m.fontBoundingBoxDescent != null ? m.fontBoundingBoxDescent : px * 0.24;
      const lw = width * px,
        extra = Math.ceil(lw / 2) + 2;
      const padL = Math.ceil(Math.max(0, m.actualBoundingBoxLeft || 0)) + extra,
        padR = Math.ceil(Math.max(0, (m.actualBoundingBoxRight || adv) - adv)) + extra,
        padT = Math.ceil(Math.max(0, (m.actualBoundingBoxAscent || asc) - asc)) + extra,
        padB = Math.ceil(Math.max(0, (m.actualBoundingBoxDescent || desc) - desc)) + extra;
      const w = Math.min(size - 2 * GAP, Math.ceil(padL + adv + padR)),
        hh = Math.min(size - 2 * GAP, Math.ceil(padT + asc + desc + padB));
      if (x + w + GAP > size) {
        x = GAP;
        y += rowH + GAP;
        rowH = 0;
      }
      if (y + hh + GAP > size) {
        full = true;
        return null;
      }
      const bx = x + padL,
        by = y + padT + asc;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, hh);
      ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineJoin = 'round';
      ctx.fillStyle = '#f00';
      ctx.fillText(text, bx, by);
      if (lw > 0) {
        ctx.strokeStyle = '#0f0';
        ctx.lineWidth = lw;
        ctx.strokeText(text, bx, by);
      }
      ctx.restore();
      if (inset > 0) innerLine(ctx, x, y, w, hh, inset * px, lw, INNER_R * px);
      g = {
        uv: [x / size, y / size, (x + w) / size, (y + hh) / size],
        // the cell in CSS px, relative to the run's advance box (left, top of its line box)
        l: -padL / k,
        t: -padT / k,
        w: w / k,
        h: hh / k,
        // the inner line's half width, in the blue channel's units (see innerLine)
        lineHW: inset > 0 ? Math.max(0.5, lw * 0.3) / 2 / (2 * INNER_R * px) : 0,
      };
      S.map.set(key, g);
      x += w + GAP;
      rowH = Math.max(rowH, hh);
      S.dirty = true;
      return g;
    };
    return S;
  };

  // ---- 3. drawing
  const VS = `#version 300 es
layout(location=0) in vec2 c;
layout(location=1) in vec4 iCell;layout(location=2) in vec4 iUV;layout(location=3) in vec4 iXf;
layout(location=4) in vec4 iSk;layout(location=5) in vec4 iFill;layout(location=6) in vec4 iLine;
uniform vec2 uView;
out vec2 vUV;flat out vec4 vRect,vFill,vLine;flat out float vA,vIn,vHW;
void main(){
 vec2 l=(c*2.-1.)*iCell.zw*.5;
 vUV=mix(iUV.xy,iUV.zw,c);
 /* lean (skew) about the cell's middle, then scale, then the step's tip, about the middle too */
 vec2 q=l;q.x-=q.y*iSk.x;q*=iXf.z;
 float cs=cos(iXf.w),sn=sin(iXf.w);q=vec2(cs*q.x-sn*q.y,sn*q.x+cs*q.y);
 vec2 pos=iCell.xy+iXf.xy+q;
 gl_Position=vec4(pos.x/uView.x*2.-1.,1.-pos.y/uView.y*2.,0.,1.);
 vRect=iUV;vFill=iFill;vLine=iLine;vA=iSk.y;vIn=iSk.z;vHW=iSk.w;}`;
  const FS = `#version 300 es
precision highp float;
in vec2 vUV;flat in vec4 vRect,vFill,vLine;flat in float vA,vIn,vHW;
uniform sampler2D uTex;uniform float uLinear,uAlpha;out vec4 o;
vec3 toLin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
void main(){
 vec3 s=texture(uTex,clamp(vUV,vRect.xy,vRect.zw)).rgb;
 float f=s.r,ln=s.g;
 /* the inner line: where blue (the distance to the shrunk letter) is one half, vHW either side, antialiased */
 float aa=max(fwidth(s.b),1e-4);
 float il=vIn>.5?(1.-smoothstep(vHW,vHW+aa,abs(s.b-.5)))*f*(1.-ln):0.;
 vec3 fill=mix(vFill.rgb,vLine.rgb,il),line=vLine.rgb;
 if(uLinear>.5){fill=toLin(fill);line=toLin(line);}
 float a=ln+f*(1.-ln);
 o=vec4(line*ln+fill*f*(1.-ln),a)*vA*uAlpha;}`;

  A.create = (target, opts = {}) => {
    const R = { ok: false, linear: !!opts.linear, sheet: A.sheet(opts.atlasSize || 2048, opts.maxPx || 480) };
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
        console.error('army:', gl.getShaderInfoLog(sh));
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
      if (!gl.isContextLost()) console.error('army:', gl.getProgramInfoLog(prog));
      return R;
    }
    const U = {};
    ['uView', 'uTex', 'uLinear', 'uAlpha'].forEach((k) => (U[k] = gl.getUniformLocation(prog, k)));
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const inst = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, inst);
    const STRIDE = 24;
    for (let i = 0; i < 6; i++) {
      gl.enableVertexAttribArray(1 + i);
      gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, STRIDE * 4, i * 16);
      gl.vertexAttribDivisor(1 + i, 1);
    }
    gl.bindVertexArray(null);
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    let data = new Float32Array(STRIDE * 256),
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
    R.draw = (troops, v = {}) => {
      if (gl.isContextLost()) return;
      const w = v.W || W,
        h = v.H || H,
        dpr = v.dpr || DPR;
      if (own && (v.W || v.dpr)) R.resize(w, h, dpr);
      if (own && v.clear !== false) R.clear();
      // one sheet cell per letter, shared by all its echoes; a full sheet is cleared and refilled once
      const cache = new Map();
      const glyph = (tr) => {
        const r = tr.run,
          key = r.font + '|' + r.size + '|' + r.text + '|' + tr.width + '|' + (tr.inline ? tr.inset : 0);
        if (cache.has(key)) return cache.get(key);
        const g = R.sheet.get(r.text, r.font, r.size, dpr, tr.width, tr.inline ? tr.inset : 0);
        cache.set(key, g);
        return g;
      };
      let gs = troops.map(glyph);
      if (gs.some((g) => !g)) {
        R.sheet.clear();
        cache.clear();
        gs = troops.map(glyph);
      }
      if (data.length < troops.length * STRIDE) data = new Float32Array(troops.length * STRIDE * 2);
      let n = 0;
      troops.forEach((tr, i) => {
        const g = gs[i],
          r = tr.run;
        if (!g || tr.a <= 0.001) return;
        data.set(
          [
            r.x + g.l + g.w / 2,
            r.y + g.t + g.h / 2,
            g.w,
            g.h,
            g.uv[0],
            g.uv[1],
            g.uv[2],
            g.uv[3],
            tr.dx,
            tr.dy,
            tr.s,
            tr.r,
            tr.skew,
            tr.a,
            tr.inline ? 1 : 0,
            g.lineHW || 0,
            tr.fill[0],
            tr.fill[1],
            tr.fill[2],
            1,
            tr.line[0],
            tr.line[1],
            tr.line[2],
            1,
          ],
          n * STRIDE
        );
        n++;
      });
      if (!n) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (R.sheet.dirty || R.sheet._gen !== R.sheet.gen) {
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, R.sheet.canvas);
        gl.generateMipmap(gl.TEXTURE_2D);
        R.sheet.dirty = false;
        R.sheet._gen = R.sheet.gen;
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, v.fb || null);
      gl.viewport(0, 0, Math.round(w * dpr), Math.round(h * dpr));
      gl.useProgram(prog);
      gl.uniform2f(U.uView, w, h);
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
    // the canvas's pixels (own canvas only): { w, h, data } RGBA premultiplied, bottom row first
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
