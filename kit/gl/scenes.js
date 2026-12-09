/* EOMD kit: gl/scenes.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/src/gl/scenes.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
/* SCENES: shader scene cartridges for the essay picture. Each scene is one fragment shader over the whole screen
   that writes linear light, plus plain-JS layout so the words layer can put labels exactly where the shapes are
   (and still show them, with every number, when there is no WebGL2).

   A cartridge:
     frag     GLSL defining  vec3 scene(vec2 p)  with p in screen units: y from -0.5 (bottom) to 0.5 (top), x from
              -aspect/2 to aspect/2. It can use DHS.gl.LIB and these uniforms:
                R (pixels), T (seconds into the scene), uMotion (1, or 0.15 under prefers-reduced-motion),
                uP[8] (each beat's eased progress), uG (progress of the beat that grows the data: data.grow,
                default 0), uF (x: the index brought forward, y: how far), uD[16] (vec4 data from layout), uN
    layout(data, aspect) -> { d: Float32Array(64), n }     pure: the same data always gives the same shapes
    marks(data, L) -> [{ l, r, t, b } | { cx, cy, r }]   where the data is drawn at full size (no text may cover it)
    labels(data, L, v, aspect) -> [{ x, y, text, kind, align, alpha }]   in the same units as p

   Honest charts: bars start at zero and their height is linear in the value; areas are proportional to the value
   (radius goes with the square root). Each data scene shows data.note (e.g. "Made-up placeholder numbers") in its
   corner when the essay gives one.

   Scenes here: field (quiet backdrop for titles and quotes), bars, tally (one dot per unit), areas (circles),
   nested (part of a whole). Each one lays out again for portrait screens (aspect < 1): bars turn horizontal, dots
   and circles re-pack into a band across the middle, so the words can sit full width above and below.
   A missing value (null) draws nothing and its label says data.noData; it is never drawn as zero.
   Standalone: needs only the DHS namespace (DHS.gl.LIB at draw time). */
(function (G) {
  'use strict';
  const DHS = (G.DHS = G.DHS || {});
  const GL = (DHS.gl = DHS.gl || {});
  const S = (GL.scenes = GL.scenes || {});
  // numbers in the essay's language (data.locale, set from the text track); a missing value shows data.noData
  const fmt = (data, v) =>
    v == null || !isFinite(v)
      ? data.noData || '\u2014'
      : data.format
        ? data.format(v)
        : G.Intl
          ? new G.Intl.NumberFormat(data.locale || undefined).format(v)
          : String(v);
  const note = (data, aspect) =>
    data.note ? [{ x: aspect / 2 - 0.04, y: -0.4, text: data.note, kind: 'note', align: 'right', alpha: 1 }] : [];
  const ease = (x) => 1 - (1 - Math.min(1, Math.max(0, x))) ** 3;
  // stagger: item i of n starts at i/(n-1) * spread of the grow beat; GLSL twin is stag() below
  const stag = (g, i, n, spread = 0.35) => ease((g - (n > 1 ? (i / (n - 1)) * spread : 0)) / (1 - spread));
  const STAG = `float stag(float g,float i,float n){float sp=.35;float s=n>1.?i/(n-1.)*sp:0.;float x=clamp((g-s)/(1.-sp),0.,1.);return 1.-pow(1.-x,3.);}
float bevel(float d,float w){return clamp(-d/w,0.,1.);}
vec3 bevelN(float d,float w){vec2 g=vec2(dFdx(d),dFdy(d));float l=length(g);g=l>0.?g/l:vec2(0);float t=bevel(d,w);return normalize(vec3(g*(1.-t)*1.4,.35+t));}
vec3 backdrop(vec2 p,vec3 tint){vec2 q=p-vec2(-.15,.22);float pool=exp(-dot(q,q)*2.6);
 return vec3(.006,.006,.007)+tint*(.022*pool+.006*(.5-p.y));}
`;

  // quiet backdrop: slow haze and a few motes drifting up; data: { tint: [r,g,b], drift }
  S.field = {
    frag:
      STAG +
      `vec3 scene(vec2 p){vec3 tint=uD[0].xyz;float drift=uD[0].w;
 float t=T*uMotion*drift;
 vec3 c=backdrop(p,tint);
 float h=fbm(p*1.4+vec2(t*.03,-t*.012),5);
 c+=tint*.03*smoothstep(.35,.9,h)*(1.-smoothstep(-.1,.6,abs(p.y+.05)));
 for(int L=0;L<2;L++){float sc=6.+float(L)*5.;vec2 g=p*sc+vec2(0.,-t*(.25+.15*float(L)));vec2 id=floor(g);vec2 r=h22(id+float(L)*31.);
  if(r.x>.84){vec2 c2=id+.2+.6*h22(id+7.);float d=length(g-c2)/sc;c+=tint*.22*(.4+.6*r.y)*exp(-d*d*2.6e4/(1.+float(L)));}}
 return c;}`,
    layout: (data) => {
      const d = new Float32Array(64),
        t = data.tint || [0.9, 0.87, 0.82];
      d.set([t[0], t[1], t[2], data.drift != null ? data.drift : 1], 0);
      return { d, n: 0 };
    },
    labels: () => [],
  };

  // Where the data goes, in screen units, leaving room for the words (DHS.essayText puts them to match):
  //   landscape: the middle-lower band; words sit in the corners above it
  //   portrait (aspect < 1): a band across the middle; words go full width above and below it
  //   side (aspect >= 1.9: phones held sideways, ultrawide screens): the right 55%; words stack in a left column
  // essay-qa checks that no text panel covers the data (DHS.gl.sceneMarks).
  const band = (aspect) =>
    aspect < 1
      ? { l: -aspect * 0.43, r: aspect * 0.43, t: 0.17, b: -0.1, portrait: true }
      : aspect >= 1.9
        ? { l: -aspect / 2 + aspect * 0.47, r: aspect / 2 - aspect * 0.04, t: 0.34, b: -0.28, side: true }
        : { l: -Math.min(aspect * 0.39, 0.75), r: Math.min(aspect * 0.39, 0.75), t: 0.14, b: -0.3 };
  GL.band = band;
  const frac = (v, max) => (v == null || !isFinite(v) ? 0 : Math.max(0, v) / max);
  const finite = (v) => v.filter((x) => x != null && isFinite(x));

  // bars from zero, height (or length) linear in the value. data: { values, labels, max (top of the scale; default
  // the largest value), grow, note, orient: 'auto' (vertical in landscape, horizontal in portrait) | 'vertical' |
  // 'horizontal', noData (shown for a missing value: no bar is drawn) }
  S.bars = {
    frag:
      STAG +
      `bool HZ;
vec4 bar(vec2 q,int i,out vec3 n){vec4 b=uD[2+i];float base=uD[0].x,H=uD[0].y,hw=uD[0].z;
 float g=stag(uG,float(i),uN),h=H*b.y*g;n=vec3(0,0,1);if(h<=0.)return vec4(0);
 vec2 cc=vec2(b.x,base+h*.5);float r=min(.006,h*.5);float d=sdRoundBox(q-cc,vec2(hw,h*.5),r);
 n=bevelN(d,.012);return vec4(d,g,h,0);}
vec3 scene(vec2 p){vec3 c=backdrop(p,vec3(1.,.95,.88));HZ=uD[0].w>.5;float base=uD[0].x,px=1.4/R.y;
 vec2 q=HZ?vec2(-p.y,p.x):p; /* chart space: x across the bars, y along them */
 c+=vec3(.16)*aa(abs(q.y-base)-.5/R.y,px)*step(uD[1].x,q.x)*step(q.x,uD[1].y)*clamp(uP[0]*3.+uG*3.,0.,1.);
 for(int i=0;i<8;i++){if(float(i)>=uN)break;
  bool foc=int(uF.x+.5)==i;float dim=uF.x<0.?1.:foc?1.+.25*uF.y:1.-.6*uF.y;
  vec3 base3=mix(vec3(.30,.29,.27),vec3(.55,.42,.28),foc?uF.y:0.)*dim;
  vec3 n;vec4 b=bar(q,i,n);
  if(b.z>0.){float cov=aa(b.x,px);c=mix(c,studio(n,base3)*mix(.8,1.,dim),cov);}
  if(!HZ&&q.y<base){vec3 n2;vec4 m=bar(vec2(q.x,2.*base-q.y),i,n2);
   if(m.z>0.){float f=exp(-(base-q.y)*14.)*.10;c+=studio(n2,base3)*aa(m.x,px*2.)*f*dim;}}}
 return c;}`,
    layout(data, aspect) {
      const v = (data.values || []).slice(0, 8),
        n = v.length,
        max = data.max || Math.max(...finite(v), 1e-9),
        B = band(aspect);
      const horiz = data.orient === 'horizontal' || (data.orient !== 'vertical' && B.portrait);
      const d = new Float32Array(64),
        pos = [];
      let base, H, hw;
      if (horiz) {
        // rows from the top of the band down; chart-space x is -screen y
        const slot = (B.t - B.b) / Math.max(1, n);
        hw = Math.min(slot * 0.2, 0.03);
        base = B.l;
        H = (B.r - B.l) * 0.7;
        for (let i = 0; i < n; i++) pos.push(-(B.t - slot * (i + 0.62)));
        d.set([-B.t, -B.b, 0, 0], 4);
      } else {
        const W = B.r - B.l,
          slot = W / Math.max(1, n);
        hw = slot * 0.27;
        base = B.b;
        H = (B.t - B.b) * 0.88;
        for (let i = 0; i < n; i++) pos.push(B.l + slot * (i + 0.5));
        d.set([B.l - slot * 0.1, B.r + slot * 0.1, 0, 0], 4);
      }
      d.set([base, H, hw, horiz ? 1 : 0], 0);
      pos.forEach((x, i) => d.set([x, frac(v[i], max), 0, 0], 4 * (2 + i)));
      return { d, n, pos, base, H, hw, max, horiz };
    },
    // every bar at full size (text must not cover where a bar will be, not just where it is now)
    marks(data, L) {
      return L.pos.map((x, i) => {
        const h = L.H * frac(data.values[i], L.max);
        return L.horiz
          ? { l: L.base, r: L.base + h, t: -x + L.hw, b: -x - L.hw }
          : { l: x - L.hw, r: x + L.hw, t: L.base + h, b: L.base };
      });
    },
    labels(data, L, v, aspect) {
      const out = [];
      L.pos.forEach((x, i) => {
        const g = stag(v.g, i, L.n),
          h = L.H * frac(data.values[i], L.max) * g;
        const dim = v.f[0] < 0 ? 1 : v.f[0] === i ? 1 : 1 - 0.25 * v.f[1]; // dimmed labels stay above AA
        const missing = data.values[i] == null;
        const va = (missing ? Math.min(1, v.g * 4) : Math.min(1, Math.max(0, (g - 0.85) / 0.15))) * dim,
          ca = Math.min(1, v.g * 4) * dim;
        const name = data.labels && data.labels[i] != null ? data.labels[i] : null;
        if (L.horiz) {
          const y = -x;
          out.push({
            x: L.base + h + 0.018,
            y,
            text: fmt(data, data.values[i]),
            kind: 'value',
            align: 'left',
            alpha: va,
          });
          if (name != null)
            out.push({ x: L.base, y: y + L.hw + 0.026, text: name, kind: 'category', align: 'left', alpha: ca });
        } else {
          out.push({
            x,
            y: L.base + h + 0.035,
            text: fmt(data, data.values[i]),
            kind: 'value',
            align: 'center',
            alpha: va,
          });
          if (name != null)
            out.push({ x, y: L.base - 0.045, text: name, kind: 'category', align: 'center', alpha: ca });
        }
      });
      return out.concat(note(data, aspect));
    },
  };

  // one dot per unit, filling row by row at a steady pace. data: { count, cols, grow, note, box, boxPortrait }
  // box / boxPortrait / boxSide: [left, top, right, bottom] as fractions of the screen for each layout (default: the
  // data band). cols: columns in the landscape layout (otherwise chosen so the dots fill the box).
  S.tally = {
    frag:
      STAG +
      `vec3 scene(vec2 p){vec3 c=backdrop(p,vec3(.95,.92,.86));float N=uD[0].x,cols=uD[0].y,s=uD[0].z,rows=uD[1].z;
 vec2 q=(p-uD[1].xy)/s;q.y=-q.y;vec2 id=floor(q);
 if(id.x>=0.&&id.x<cols&&id.y>=0.&&id.y<rows){float idx=id.y*cols+id.x;
  if(idx<N){vec2 l=fract(q)-.5;float r=.3,d=length(l)-r,px=1.4/(R.y*s);
   float lit=clamp((uG*N-idx)/2.,0.,1.);
   vec3 n=vec3(l/r,0.);n.z=sqrt(max(0.,1.-dot(n.xy,n.xy)));n.y=-n.y;
   vec3 dot3=studio(n,vec3(.42,.40,.36))*lit+vec3(.018)*(1.-lit);
   c=mix(c,dot3,aa(d,px));}}
 return c;}`,
    layout(data, aspect) {
      const N = Math.max(0, Math.floor(data.count || 0)),
        B = band(aspect);
      const bx = (B.portrait ? data.boxPortrait : B.side ? data.boxSide : data.box) || [
        B.l / aspect + 0.5,
        0.5 - B.t,
        B.r / aspect + 0.5,
        0.5 - B.b,
      ];
      const L0 = (bx[0] - 0.5) * aspect,
        R0 = (bx[2] - 0.5) * aspect,
        T0 = 0.5 - bx[1],
        B0 = 0.5 - bx[3];
      const cols = Math.max(
          1,
          !B.portrait && !B.side && data.cols ? data.cols : Math.round(Math.sqrt((N * (R0 - L0)) / (T0 - B0)))
        ),
        rows = Math.max(1, Math.ceil(N / cols));
      const s = Math.min((R0 - L0) / cols, (T0 - B0) / rows);
      const d = new Float32Array(64);
      const x0 = (L0 + R0 - cols * s) / 2,
        y0 = (T0 + B0 + rows * s) / 2;
      d.set([N, cols, s, 0], 0);
      d.set([x0, y0, rows, 0], 4);
      return { d, n: N, x0, y0, cols, rows, s, N };
    },
    // the dots: full rows, and the last (partly filled) row
    marks(data, L) {
      const full = Math.floor(L.N / L.cols),
        rest = L.N - full * L.cols,
        out = [];
      if (full) out.push({ l: L.x0, r: L.x0 + L.cols * L.s, t: L.y0, b: L.y0 - full * L.s });
      if (rest) out.push({ l: L.x0, r: L.x0 + rest * L.s, t: L.y0 - full * L.s, b: L.y0 - (full + 1) * L.s });
      return out;
    },
    labels: (data, L, v, aspect) => note(data, aspect),
  };

  // circles with area proportional to the value: side by side in landscape, a column in portrait (labels beside).
  // data: { values, labels, grow, note, noData }
  S.areas = {
    frag:
      STAG +
      `vec3 scene(vec2 p){vec3 c=backdrop(p,vec3(.9,.92,1.));float px=1.4/R.y;
 for(int i=0;i<6;i++){if(float(i)>=uN)break;vec4 b=uD[1+i];
  float g=stag(uG,float(i),uN),r=b.z*sqrt(g);if(r<=0.)continue;
  float d=sdCircle(p-b.xy,r);
  vec3 n=bevelN(d,.01);c=mix(c,studio(n,vec3(.26,.28,.31)),aa(d,px));}
 return c;}`,
    layout(data, aspect) {
      const v = (data.values || []).slice(0, 6),
        n = v.length,
        vmax = Math.max(...finite(v), 1e-9),
        B = band(aspect),
        gap = 0.05;
      const d = new Float32Array(64),
        xs = [],
        ys = [];
      let rs = v.map((x) => 0.22 * Math.sqrt(frac(x, vmax)));
      // one scale for all circles, so areas stay proportional to each other
      const fit = (along, avail, cross) => {
        const used = rs.reduce((a, r) => a + 2 * r, 0) + gap * (n - 1);
        let k = 1;
        if (used > avail) k = Math.min(k, (avail - gap * (n - 1)) / Math.max(1e-9, used - gap * (n - 1)));
        const big = Math.max(...rs, 1e-9);
        if (2 * big * k > cross) k = Math.min(k, cross / (2 * big));
        rs = rs.map((r) => r * k);
      };
      if (B.portrait) {
        fit('y', B.t - B.b, (B.r - B.l) * 0.5);
        const big = Math.max(...rs, 0);
        let y = B.t;
        rs.forEach((r, i) => {
          xs.push(B.l + big);
          ys.push(y - Math.max(r, 0.012));
          y -= 2 * Math.max(r, 0.012) + gap;
          d.set([xs[i], ys[i], r, 0], 4 * (1 + i));
        });
      } else {
        fit('x', (B.r - B.l) * 1.05, B.t - B.b);
        const width = rs.reduce((a, r) => a + 2 * r, 0) + gap * (n - 1);
        let x = (B.l + B.r) / 2 - width / 2;
        rs.forEach((r, i) => {
          xs.push(x + r);
          ys.push(B.b + 0.06 + r);
          d.set([x + r, B.b + 0.06 + r, r, 0], 4 * (1 + i));
          x += 2 * r + gap;
        });
      }
      return { d, n, xs, ys, rs, B };
    },
    marks: (data, L) => L.xs.map((x, i) => ({ cx: x, cy: L.ys[i], r: L.rs[i] })).filter((m) => m.r > 0),
    labels(data, L, v, aspect) {
      const out = [];
      L.xs.forEach((x, i) => {
        const g = stag(v.g, i, L.n);
        const name = data.labels && data.labels[i] != null ? data.labels[i] + ': ' : '';
        const a = data.values[i] == null ? Math.min(1, v.g * 4) : Math.min(1, Math.max(0, (g - 0.6) / 0.4));
        const text = name + fmt(data, data.values[i]);
        if (L.B.portrait)
          out.push({
            x: L.B.l + 2 * Math.max(...L.rs, 0) + 0.025,
            y: L.ys[i],
            text,
            kind: 'category',
            align: 'left',
            alpha: a,
          });
        else out.push({ x, y: L.B.b + 0.01, text, kind: 'category', align: 'center', alpha: a });
      });
      return out.concat(note(data, aspect));
    },
  };

  // part of a whole: circles on one baseline, one inside the next, each with area proportional to its value (the
  // largest at the back). For a whole and one or two of its parts. data: { values, labels, grow, note, noData }
  S.nested = {
    frag:
      STAG +
      `vec3 scene(vec2 p){vec3 c=backdrop(p,vec3(.92,.9,.88));float px=1.4/R.y,base=uD[0].x;
 for(int i=0;i<3;i++){if(float(i)>=uN)break;vec4 b=uD[1+i];
  float g=stag(uG,float(i),uN),r=b.z*sqrt(g);if(r<=0.)continue;
  float d=sdCircle(p-vec2(b.x,base+r),r);
  vec3 tone=i==0?vec3(.16,.16,.17):i==1?vec3(.42,.36,.30):vec3(.30,.32,.36);
  c=mix(c,studio(bevelN(d,.008),tone),aa(d,px));
  c+=vec3(.25)*aa(abs(d)-.6/R.y,px)*step(.5,float(i));}
 return c;}`,
    layout(data, aspect) {
      const v = (data.values || []).slice(0, 3),
        n = v.length,
        B = band(aspect),
        vmax = Math.max(...finite(v), 1e-9);
      // sizes in drawing order: biggest first, so each smaller circle sits in front
      const order = v.map((x, i) => i).sort((a, b) => frac(v[b], vmax) - frac(v[a], vmax));
      const R = Math.min((B.t - B.b) / 2, (B.r - B.l) / 2) * 0.95,
        cx = (B.l + B.r) / 2, // the middle of the data band (off-centre in the side layout)
        d = new Float32Array(64);
      d.set([B.b, 0, 0, 0], 0);
      const rs = v.map((x) => R * Math.sqrt(frac(x, vmax)));
      order.forEach((i, k) => d.set([cx, 0, rs[i], 0], 4 * (1 + k)));
      // GLSL draws in order; values reordered, so keep the map for labels
      return { d, n, rs, order, base: B.b, cx };
    },
    marks: (data, L) => L.rs.filter((r) => r > 0).map((r) => ({ cx: L.cx, cy: L.base + r, r })),
    labels(data, L, v, aspect) {
      const out = [];
      L.order.forEach((i, k) => {
        const g = stag(v.g, k, L.n),
          r = L.rs[i] * Math.sqrt(g);
        const name = data.labels && data.labels[i] != null ? data.labels[i] + ': ' : '';
        const a = data.values[i] == null ? Math.min(1, v.g * 4) : Math.min(1, Math.max(0, (g - 0.6) / 0.4));
        out.push({
          x: L.cx,
          y: data.values[i] == null ? L.base - 0.05 - 0.04 * k : L.base + 2 * r - 0.035,
          text: name + fmt(data, data.values[i]),
          kind: 'category',
          align: 'center',
          alpha: a,
        });
      });
      return out.concat(note(data, aspect));
    },
  };

  // flying-camera gallery of hosted JPGs (requires gl/stills.js; falls back to backdrop + matte frames if offline)
  S.stills = {
    frag: STAG + 'vec3 scene(vec2 p){return backdrop(p,uD[0].xyz);}',
    layout(data) {
      const d = new Float32Array(64),
        t = (data && data.tint) || [0.9, 0.87, 0.82];
      d.set([t[0], t[1], t[2], 0], 0);
      return { d, n: 0 };
    },
    draw(gl, ctx) {
      if (!GL.stills) return;
      if (!gl._stillsRenderer) gl._stillsRenderer = GL.stills.create(gl, { linear: true });
      if (!gl._stillsRenderer.ok) return;
      const arranged = GL.stills.arrange(ctx.spec, ctx.T, ctx.p, ctx.aspect, ctx.motion, ctx.media);
      gl._stillsRenderer.draw(arranged, ctx.textures, { fb: ctx.out.f, W: ctx.W, H: ctx.Hh });
    },
    labels: (data, L, v, a) => note(data, a),
  };

  // shown when a scene's shader won't build (or its name is unknown): a dark backdrop, labels still drawn
  S.plain = {
    frag: STAG + 'vec3 scene(vec2 p){return backdrop(p,vec3(1.));}',
    layout: () => ({ d: new Float32Array(64), n: 0 }),
    labels: (data, L, v, a) => note(data, a),
  };

  // the values every scene reads from the beat state: g = the grow beat's progress, f = [index forward, progress]
  GL.sceneVars = (spec, p) => {
    const data = spec.data || {};
    let f = [-1, 0];
    (spec.beats || []).forEach((b, j) => {
      if (b.focus != null && (p[j] || 0) > 0) f = [b.focus, p[j]];
    });
    return { g: p[data.grow || 0] || 0, f };
  };
  // where a scene draws its data, at full size, in screen units: rectangles { l, r, t, b } or circles { cx, cy, r }.
  // Text panels must not cover these (essay-qa checks it): in a sourced essay each mark can stand for people.
  GL.sceneMarks = (spec, aspect) => {
    const def = S[spec.scene] || S.plain,
      data = spec.data || {};
    return def.marks ? def.marks(data, def.layout(data, aspect)) : [];
  };
  // labels for a scene spec at this beat state (no GL needed)
  GL.sceneLabels = (spec, p, aspect) => {
    const def = S[spec.scene] || S.plain,
      data = spec.data || {};
    return def.labels(data, def.layout(data, aspect), GL.sceneVars(spec, p), aspect);
  };
})(globalThis);
