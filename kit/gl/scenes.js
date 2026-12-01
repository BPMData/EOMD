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
    labels(data, L, v, aspect) -> [{ x, y, text, kind, align, alpha }]   in the same units as p

   Honest charts: bars start at zero and their height is linear in the value; areas are proportional to the value
   (radius goes with the square root). Each data scene shows data.note (e.g. "Made-up placeholder numbers") in its
   corner when the essay gives one.

   Scenes here: field (quiet backdrop for titles and quotes), bars, tally (one dot per unit), areas (circles).
   Standalone: needs only the DHS namespace (DHS.gl.LIB at draw time). */
(function (G) {
  'use strict';
  const DHS = (G.DHS = G.DHS || {});
  const GL = (DHS.gl = DHS.gl || {});
  const S = (GL.scenes = GL.scenes || {});
  const fmt = (data, v) => (data.format ? data.format(v) : String(v));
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

  // bars from zero; data: { values, labels, max (top of the scale; default the largest value), grow, note, format }
  S.bars = {
    frag:
      STAG +
      `vec4 bar(vec2 p,int i,out vec3 n){vec4 b=uD[1+i];float base=uD[0].x,H=uD[0].y,hw=uD[0].z;
 float g=stag(uG,float(i),uN),h=H*b.y*g;n=vec3(0,0,1);if(h<=0.)return vec4(0);
 vec2 cc=vec2(b.x,base+h*.5);float r=min(.006,h*.5);float d=sdRoundBox(p-cc,vec2(hw,h*.5),r);
 n=bevelN(d,.012);return vec4(d,g,h,0);}
vec3 scene(vec2 p){vec3 c=backdrop(p,vec3(1.,.95,.88));float base=uD[0].x,px=1.4/R.y;
 float w=uD[0].w;c+=vec3(.16)*aa(abs(p.y-base)-.5/R.y,px)*step(abs(p.x),w)*clamp(uP[0]*3.+uG*3.,0.,1.);
 for(int i=0;i<8;i++){if(float(i)>=uN)break;
  bool foc=int(uF.x+.5)==i;float dim=uF.x<0.?1.:foc?1.+.25*uF.y:1.-.6*uF.y;
  vec3 base3=mix(vec3(.30,.29,.27),vec3(.55,.42,.28),foc?uF.y:0.)*dim;
  vec3 n;vec4 b=bar(p,i,n);
  if(b.z>0.){float cov=aa(b.x,px);c=mix(c,studio(n,base3)*mix(.8,1.,dim),cov);}
  vec3 n2;vec4 m=bar(vec2(p.x,2.*base-p.y),i,n2);
  if(m.z>0.&&p.y<base){float f=exp(-(base-p.y)*14.)*.10;c+=studio(n2,base3)*aa(m.x,px*2.)*f*dim;}}
 return c;}`,
    layout(data, aspect) {
      const v = data.values || [],
        n = Math.min(8, v.length),
        max = data.max || Math.max(...v.slice(0, n), 1e-9);
      const W = Math.min(aspect * 0.78, 1.5),
        slot = W / Math.max(1, n),
        base = -0.3,
        H = 0.44;
      const d = new Float32Array(64);
      d.set([base, H, slot * 0.27, W / 2 + slot * 0.1], 0);
      const xs = [];
      for (let i = 0; i < n; i++) {
        const x = -W / 2 + slot * (i + 0.5);
        xs.push(x);
        d.set([x, Math.max(0, v[i]) / max, 0, 0], 4 * (1 + i));
      }
      return { d, n, xs, base, H, max };
    },
    labels(data, L, v, aspect) {
      const out = [];
      L.xs.forEach((x, i) => {
        const g = stag(v.g, i, L.n),
          h = (L.H * Math.max(0, data.values[i])) / L.max;
        const dim = v.f[0] < 0 ? 1 : v.f[0] === i ? 1 : 1 - 0.45 * v.f[1];
        out.push({
          x,
          y: L.base + h * g + 0.035,
          text: fmt(data, data.values[i]),
          kind: 'value',
          align: 'center',
          alpha: Math.min(1, Math.max(0, (g - 0.85) / 0.15)) * dim,
        });
        if (data.labels && data.labels[i] != null)
          out.push({
            x,
            y: L.base - 0.045,
            text: data.labels[i],
            kind: 'category',
            align: 'center',
            alpha: Math.min(1, v.g * 4) * dim,
          });
      });
      return out.concat(note(data, aspect));
    },
  };

  // one dot per unit, filling row by row at a steady pace; data: { count, cols, grow, note, box }
  // box: [left, top, right, bottom] as fractions of the screen, to leave room for words (default: the middle)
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
        cols = Math.max(1, data.cols || Math.ceil(Math.sqrt(N * aspect))),
        rows = Math.max(1, Math.ceil(N / cols));
      const bx = data.box || [0.15, 0.22, 0.85, 0.74];
      const L0 = (bx[0] - 0.5) * aspect,
        R0 = (bx[2] - 0.5) * aspect,
        T0 = 0.5 - bx[1],
        B0 = 0.5 - bx[3];
      const s = Math.min((R0 - L0) / cols, (T0 - B0) / rows);
      const d = new Float32Array(64);
      d.set([N, cols, s, 0], 0);
      d.set([(L0 + R0 - cols * s) / 2, (T0 + B0 + rows * s) / 2, rows, 0], 4);
      return { d, n: N };
    },
    labels: (data, L, v, aspect) => note(data, aspect),
  };

  // circles with area proportional to value, side by side on one line; data: { values, labels, grow, note, format }
  S.areas = {
    frag:
      STAG +
      `vec3 scene(vec2 p){vec3 c=backdrop(p,vec3(.9,.92,1.));float px=1.4/R.y,base=uD[0].x;
 for(int i=0;i<6;i++){if(float(i)>=uN)break;vec4 b=uD[1+i];
  float g=stag(uG,float(i),uN),r=b.z*sqrt(g);if(r<=0.)continue;
  float d=sdCircle(p-vec2(b.x,base+b.z),r);
  vec3 n=bevelN(d,.01);c=mix(c,studio(n,vec3(.26,.28,.31)),aa(d,px));}
 return c;}`,
    layout(data, aspect) {
      const v = (data.values || []).slice(0, 6),
        n = v.length,
        vmax = Math.max(...v, 1e-9),
        gap = 0.07;
      let R = 0.22;
      let rs = v.map((x) => R * Math.sqrt(Math.max(0, x) / vmax));
      const total = rs.reduce((a, r) => a + 2 * r, 0) + gap * (n - 1),
        fit = aspect * 0.82;
      if (total > fit) rs = rs.map((r) => (r * (fit - gap * (n - 1))) / (total - gap * (n - 1)));
      const width = rs.reduce((a, r) => a + 2 * r, 0) + gap * (n - 1);
      const base = -0.24,
        d = new Float32Array(64),
        xs = [];
      d.set([base, 0, 0, 0], 0);
      let x = -width / 2;
      rs.forEach((r, i) => {
        xs.push(x + r);
        d.set([x + r, 0, r, 0], 4 * (1 + i));
        x += 2 * r + gap;
      });
      return { d, n, xs, rs, base };
    },
    labels(data, L, v, aspect) {
      const out = [];
      L.xs.forEach((x, i) => {
        const g = stag(v.g, i, L.n);
        const name = data.labels && data.labels[i] != null ? data.labels[i] + ': ' : '';
        out.push({
          x,
          y: L.base - 0.05,
          text: name + fmt(data, data.values[i]),
          kind: 'category',
          align: 'center',
          alpha: Math.min(1, Math.max(0, (g - 0.6) / 0.4)),
        });
      });
      return out.concat(note(data, aspect));
    },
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
  // labels for a scene spec at this beat state (no GL needed)
  GL.sceneLabels = (spec, p, aspect) => {
    const def = S[spec.scene] || S.plain,
      data = spec.data || {};
    return def.labels(data, def.layout(data, aspect), GL.sceneVars(spec, p), aspect);
  };
})(globalThis);
