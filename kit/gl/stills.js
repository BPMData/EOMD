/* EOMD kit: gl/stills.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/src/gl/stills.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
/* STILLS: hosted public-domain JPGs and 3D flying-camera card scenes in plain WebGL2 (no three.js, no base64).
   Images load via URL (relative paths on the same host, or GitHub Pages URLs with crossOrigin="anonymous") so the
   HTML player stays small, decode ahead of playback, upload to WebGL2 with full mipmaps (LINEAR_MIPMAP_LINEAR +
   anisotropy when available) to prevent shimmer during camera fly-bys, and convert sRGB -> linear light for DHS.lens.

   Two ways to use it:
     1. In a motion essay: put `media: [{ id, src, aspect, caption, credit }]` (and optional `mediaBase`) on the
        essay, then use `scene: 'stills'` in `essay.scenes` with `data: { items: ['id1', ...], mode: 'gallery' }`.
     2. Standalone:
          const loaded = await DHS.gl.stills.load(items, { base });
          const tex = DHS.gl.stills.textures(gl, loaded);
          const R = DHS.gl.stills.create(gl, { linear: true });
          const scene = DHS.gl.stills.arrange(spec, t, p, aspect, motion, loaded.items);
          R.draw(scene, tex, { W, H, fb });

   Standalone: needs only the DHS namespace (DHS.gl.LIB optional; falls back cleanly when omitted). */
(function (G) {
  'use strict';
  const DHS = (G.DHS = G.DHS || {});
  const GL = (DHS.gl = DHS.gl || {});
  const S = (GL.stills = GL.stills || {});

  const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  const smooth = (x) => ((x = clamp01(x)), x * x * (3 - 2 * x));
  const easeOut3 = (x) => 1 - (1 - clamp01(x)) ** 3;
  const lerp = (a, b, t) => a + (b - a) * t;
  const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

  S.resolveUrl = (src, base = '') => {
    if (!src) return '';
    if (/^(https?:|data:|blob:|\/\/|\/)/i.test(src) || !base) return src;
    const b = base.endsWith('/') ? base : base + '/';
    return b + src.replace(/^\.\//, '');
  };

  // Load and decode images with crossOrigin='anonymous' (GitHub Pages sends Access-Control-Allow-Origin: *).
  // Never rejects: failed or offline entries return { ok: false } so scenes render matte fallback cards cleanly.
  S.load = (items = [], opts = {}) => {
    const base = opts.base || '';
    const timeout = opts.timeout != null ? opts.timeout : 15000;
    const doc = G.document;
    const norm = items.map((it, idx) =>
      typeof it === 'string'
        ? { id: String(idx), src: it, aspect: 16 / 9 }
        : Object.assign({ id: it.id != null ? String(it.id) : String(idx), aspect: 16 / 9 }, it)
    );
    if (!doc || typeof G.Image !== 'function') {
      const out = norm.map((it) => Object.assign({}, it, { url: S.resolveUrl(it.src, base), ok: false, img: null }));
      return Promise.resolve({ items: out, byId: Object.fromEntries(out.map((x) => [x.id, x])) });
    }
    const one = (it) =>
      new Promise((resolve) => {
        const url = S.resolveUrl(it.src, base);
        if (!url) return resolve(Object.assign({}, it, { url: '', img: null, ok: false, width: 0, height: 0 }));
        const img = new G.Image();
        if (opts.crossOrigin !== false && !/^(data:|blob:)/i.test(url)) img.crossOrigin = 'anonymous';
        let settled = false;
        const done = (ok, err) => {
          if (settled) return;
          settled = true;
          G.clearTimeout(timer);
          const w = ok ? img.naturalWidth || img.width || 0 : 0;
          const h = ok ? img.naturalHeight || img.height || 0 : 0;
          resolve(
            Object.assign({}, it, {
              url,
              img: ok && w > 0 && h > 0 ? img : null,
              ok: !!(ok && w > 0 && h > 0),
              width: w,
              height: h,
              aspect: w > 0 && h > 0 ? w / h : it.aspect || 16 / 9,
              error: err || null,
            })
          );
        };
        const timer = G.setTimeout(() => done(false, 'timeout'), timeout);
        img.onload = () => {
          if (typeof img.decode === 'function')
            img.decode().then(
              () => done(true),
              () => done(true)
            );
          else done(true);
        };
        img.onerror = () => done(false, 'load error');
        img.src = url;
      });
    return Promise.all(norm.map(one)).then((list) => ({
      items: list,
      byId: Object.fromEntries(list.map((x) => [x.id, x])),
    }));
  };

  // Upload decoded images into WebGL2 textures with full mipmaps + anisotropic filtering (anti-shimmer in 3D).
  S.textures = (gl, loaded) => {
    const ext =
      gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    const maxAniso = ext ? Math.min(4, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT) || 1) : 1;
    const map = new Map();
    const list = [];
    const items = Array.isArray(loaded) ? loaded : (loaded && loaded.items) || [];
    for (const it of items) {
      if (!it || !it.ok || !it.img) continue;
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, it.img);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      if (ext && maxAniso > 1) gl.texParameterf(gl.TEXTURE_2D, ext.TEXTURE_MAX_ANISOTROPY_EXT, maxAniso);
      gl.generateMipmap(gl.TEXTURE_2D);
      const entry = { id: it.id, tex: t, width: it.width, height: it.height, aspect: it.aspect };
      map.set(it.id, entry);
      list.push(entry);
    }
    gl.bindTexture(gl.TEXTURE_2D, null);
    return {
      map,
      list,
      get: (id) => map.get(String(id)) || null,
      free: () => list.forEach((e) => gl.deleteTexture(e.tex)),
    };
  };

  // ---- Pure 4x4 matrix math (column-major Float32Array for WebGL2) ----
  const mat4Mul = (a, b) => {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++)
      for (let r = 0; r < 4; r++)
        o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    return o;
  };
  const mat4Perspective = (fovY, aspect, near, far) => {
    const f = 1 / Math.tan(fovY * 0.5),
      nf = 1 / (near - far);
    return new Float32Array([
      f / Math.max(0.1, aspect),
      0,
      0,
      0,
      0,
      f,
      0,
      0,
      0,
      0,
      (far + near) * nf,
      -1,
      0,
      0,
      2 * far * near * nf,
      0,
    ]);
  };
  const norm3 = (v) => {
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const mat4LookAt = (eye, target, up = [0, 1, 0]) => {
    const z = norm3([eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]]);
    const x = norm3(cross(up, z));
    const y = cross(z, x);
    return new Float32Array([
      x[0],
      y[0],
      z[0],
      0,
      x[1],
      y[1],
      z[1],
      0,
      x[2],
      y[2],
      z[2],
      0,
      -(x[0] * eye[0] + x[1] * eye[1] + x[2] * eye[2]),
      -(y[0] * eye[0] + y[1] * eye[1] + y[2] * eye[2]),
      -(z[0] * eye[0] + z[1] * eye[1] + z[2] * eye[2]),
      1,
    ]);
  };
  const mat4Card = (pos, rot, w, h) => {
    const [cx, sx] = [Math.cos(rot[0]), Math.sin(rot[0])];
    const [cy, sy] = [Math.cos(rot[1]), Math.sin(rot[1])];
    const [cz, sz] = [Math.cos(rot[2]), Math.sin(rot[2])];
    // R = Ry * Rx * Rz scaled by (w, h, 1), translated to pos
    const m00 = (cy * cz + sy * sx * sz) * w,
      m01 = cx * sz * w,
      m02 = (-sy * cz + cy * sx * sz) * w;
    const m10 = (-cy * sz + sy * sx * cz) * h,
      m11 = cx * cz * h,
      m12 = (sy * sz + cy * sx * cz) * h;
    const m20 = sy * cx,
      m21 = -sx,
      m22 = cy * cx;
    return new Float32Array([m00, m01, m02, 0, m10, m11, m12, 0, m20, m21, m22, 0, pos[0], pos[1], pos[2], 1]);
  };

  // Screen-space projected AABB in EOMD screen units (y in -0.5..0.5, x in -aspect/2..aspect/2)
  const projectBounds = (vp, model, aspect) => {
    const mvp = mat4Mul(vp, model);
    let minX = Infinity,
      maxX = -Infinity,
      minY = Infinity,
      maxY = -Infinity;
    for (const [lx, ly] of [
      [-0.5, -0.5],
      [0.5, -0.5],
      [0.5, 0.5],
      [-0.5, 0.5],
    ]) {
      const cx = mvp[0] * lx + mvp[4] * ly + mvp[12];
      const cy = mvp[1] * lx + mvp[5] * ly + mvp[13];
      const cw = mvp[3] * lx + mvp[7] * ly + mvp[15];
      if (cw <= 1e-4) continue;
      const sx = (cx / cw) * 0.5 * aspect;
      const sy = (cy / cw) * 0.5;
      minX = Math.min(minX, sx);
      maxX = Math.max(maxX, sx);
      minY = Math.min(minY, sy);
      maxY = Math.max(maxY, sy);
    }
    if (!isFinite(minX)) return null;
    return { l: minX, r: maxX, t: maxY, b: minY };
  };

  const resolveItems = (data = {}, mediaList = []) => {
    const byId = new Map((mediaList || []).map((m) => [String(m.id), m]));
    const raw = data.items && data.items.length ? data.items : (mediaList || []).map((m) => m.id);
    return raw.map((entry, i) => {
      const obj = typeof entry === 'object' && entry !== null ? entry : { id: String(entry) };
      const id = String(obj.id != null ? obj.id : i);
      const found = byId.get(id);
      const aspect = obj.aspect || (found && found.aspect) || 16 / 9;
      return {
        id,
        aspect,
        caption: obj.caption || (found && found.caption) || '',
        credit: obj.credit || (found && found.credit) || '',
      };
    });
  };

  // Compute the active card index and smooth transition path from scene beats + beat progress array `p`.
  const focusTrajectory = (data, beats, p, n) => {
    if (!n) return { active: 0, prev: 0, mix: 1, arrive: 1 };
    const list = [];
    let last = 0;
    (beats || []).forEach((b, j) => {
      if (b.focus != null) last = Math.max(0, Math.min(n - 1, b.focus));
      list.push({ target: last, prog: (p && p[j]) || 0 });
    });
    if (!list.length) return { active: 0, prev: 0, mix: 1, arrive: 1 };
    let cur = 0;
    for (let j = 0; j < list.length; j++) if (list[j].prog > 0) cur = j;
    const prevIdx = cur > 0 ? list[cur - 1].target : list[0].target;
    const active = list[cur].target;
    const mix = smooth(list[cur].prog);
    const arrive = easeOut3(list[0].prog);
    return { active, prev: prevIdx, mix, arrive };
  };

  // Pure 3D scene arrangement: returns { camera, cards (sorted back-to-front), active, vp }.
  // Deterministic function of (spec, t, p, aspect, motion, mediaList) so seeks, stills and MP4 match playback.
  S.arrange = (spec = {}, t = 0, p = [], aspect = 16 / 9, motion = 1, mediaList = []) => {
    const data = spec.data || {};
    const items = resolveItems(data, mediaList);
    const n = items.length;
    const mode = data.mode || 'gallery';
    const fov = 0.74;
    const tanHalf = Math.tan(fov * 0.5);
    const portrait = aspect < 1;
    const side = aspect >= 1.9;
    const targetShiftX = side ? 0.38 : 0; // side layout (ultrawide): words occupy left column, picture sits right
    const targetShiftY = portrait ? -0.04 : 0.08; // nudge hero slightly below top-left / top-right headlines

    const traj = focusTrajectory(data, spec.beats, p, n);
    const drift = motion * (data.drift != null ? data.drift : 1);

    // Estimate nominal camera distance for this aspect so corridor Z-spacing clears passed plates
    const nomFitW = (1.05 * 1.78) / (Math.max(0.25, aspect) * (side ? 1.05 : 1.56) * tanHalf);
    const nomDist = Math.max(2.15, nomFitW, 1.05 / (1.16 * tanHalf));

    // 1. Place each card in 3D world space
    const world = items.map((it, i) => {
      const h = 1.05;
      const w = h * Math.max(0.5, Math.min(2.4, it.aspect));
      let pos, rot;
      if (mode === 'corridor') {
        const sgn = i % 2 === 0 ? -1 : 1;
        const zStep = Math.max(2.8, nomDist * 1.12);
        pos = [sgn * (portrait ? 0.65 : 1.1), Math.sin(i * 1.4) * 0.14, -i * zStep];
        rot = [0.02 * Math.sin(i), -sgn * 0.22, 0];
      } else if (mode === 'orbit') {
        const ang = (i / Math.max(1, n)) * Math.PI * 2 * 0.72 - Math.PI * 0.36;
        const rad = 2.6 + (n > 4 ? (n - 4) * 0.22 : 0);
        pos = [Math.sin(ang) * rad, Math.sin(i * 1.9) * 0.18, -Math.cos(ang) * rad + rad];
        rot = [0, -ang * 0.85, 0];
      } else {
        // gallery: gentle arc in X and staggered Z depth
        const span = 1.85;
        const mid = (n - 1) * 0.5;
        const dx = (i - mid) * span;
        const arcZ = -Math.abs(i - mid) * 0.55 - (i % 2) * 0.35;
        pos = [dx, Math.sin(i * 1.7) * 0.08, arcZ];
        rot = [0, -(i - mid) * 0.12, 0];
      }
      // Gentle living float (zeroed smoothly under prefers-reduced-motion)
      const bob = Math.sin(t * 0.55 + i * 1.9) * 0.022 * drift;
      const sway = Math.cos(t * 0.41 + i * 1.3) * 0.016 * drift;
      return {
        idx: i,
        id: it.id,
        aspect: it.aspect,
        caption: it.caption,
        credit: it.credit,
        w,
        h,
        pos: [pos[0], pos[1] + bob, pos[2]],
        rot: [rot[0], rot[1] + sway, rot[2]],
      };
    });

    // 2. Smooth 3D camera flying from previous focus card to active focus card
    const camFor = (cardIdx, zoomOut = 0) => {
      if (!world.length) return { eye: [0, 0, 3], target: [0, 0, 0] };
      const c = world[Math.max(0, Math.min(world.length - 1, cardIdx))];
      // Guarantee the card fits comfortably inside both width and height at this screen aspect
      const fitW = c.w / (Math.max(0.25, aspect) * (side ? 1.05 : 1.56) * tanHalf);
      const fitH = c.h / (1.16 * tanHalf);
      const dist = Math.max(2.15, fitW, fitH) + zoomOut * 0.9;
      const nx = Math.sin(c.rot[1]),
        nz = Math.cos(c.rot[1]);
      // Offset camera along the card's front normal so it frames squarely without edge clipping
      const eye = [c.pos[0] + nx * dist - targetShiftX * dist * 0.24, c.pos[1] + targetShiftY, c.pos[2] + nz * dist];
      const target = [c.pos[0] - targetShiftX * dist * 0.22, c.pos[1] + targetShiftY, c.pos[2]];
      return { eye, target };
    };

    const aCam = camFor(traj.prev, traj.prev === traj.active ? 1 - traj.arrive : 0);
    const bCam = camFor(traj.active, 0);
    const flyArc = Math.sin(traj.mix * Math.PI) * (traj.prev !== traj.active ? 0.45 * drift : 0);
    const swayX = Math.sin(t * 0.32) * 0.14 * drift;
    const swayY = Math.cos(t * 0.24) * 0.06 * drift;
    const eye = lerp3(aCam.eye, bCam.eye, traj.mix);
    eye[0] += swayX;
    eye[1] += swayY + flyArc * 0.18;
    eye[2] += flyArc;
    const target = lerp3(aCam.target, bCam.target, traj.mix);

    const view = mat4LookAt(eye, target);
    const proj = mat4Perspective(fov, aspect, 0.1, 40);
    const vp = mat4Mul(proj, view);

    const cards = world.map((c) => {
      const isPrev = c.idx === traj.prev ? 1 - traj.mix : 0;
      const isAct = c.idx === traj.active ? traj.mix : 0;
      const focus = clamp01(isPrev + isAct);
      // Push active card slightly closer along its normal so it presents cleanly over neighbors
      const lift = focus * 0.12;
      const pos = [c.pos[0] + Math.sin(c.rot[1]) * lift, c.pos[1], c.pos[2] + Math.cos(c.rot[1]) * lift];
      const model = mat4Card(pos, c.rot, c.w, c.h);
      const mvp = mat4Mul(vp, model);
      // View-space Z of card center (more negative = farther away)
      const viewZ = view[2] * pos[0] + view[6] * pos[1] + view[10] * pos[2] + view[14];
      // Solid opaque prints in front of the lens; fade smoothly only as the camera flies past a card
      const nearFade = smooth((-viewZ - 0.25) / 0.75);
      const passedFade = mode !== 'corridor' || c.idx >= traj.active ? 1 : c.idx < traj.prev ? 0 : 1 - traj.mix;
      const alpha = nearFade * passedFade * clamp01(0.25 + 0.75 * traj.arrive);
      const dim = lerp(0.38, 1.0, focus);
      return {
        idx: c.idx,
        id: c.id,
        aspect: c.aspect,
        w: c.w,
        h: c.h,
        pos,
        rot: c.rot,
        focus,
        alpha,
        dim,
        viewZ,
        mvp,
        bounds: projectBounds(vp, model, aspect),
      };
    });

    // Painter's order: farthest back first
    cards.sort((u, v) => u.viewZ - v.viewZ);

    // Report marks for the focused card (only if within a reasonable screen region, or fallback to GL.band)
    const activeCard = cards.find((c) => c.idx === traj.active);
    const marks = activeCard && activeCard.bounds ? [activeCard.bounds] : GL.band ? [GL.band(aspect)] : [];

    return { camera: { eye, target, fov }, cards, marks, active: traj.active, vp };
  };

  // ---- WebGL2 card renderer (renders into current framebuffer in linear light) ----
  const VS = `#version 300 es
in vec2 a;
uniform mat4 uMVP;
out vec2 vUv;
void main(){
  vUv = vec2(a.x * 0.5 + 0.5, 0.5 - a.y * 0.5);
  gl_Position = uMVP * vec4(a * 0.5, 0., 1.);
}`;

  const FS = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 o;
uniform sampler2D uTex;
uniform float uHasTex, uDim, uAlpha, uFocus, uLinear, uAspect;
vec3 toLin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
void main(){
  // Screen-space AA on tilted 3D edges using pixel derivatives
  vec2 d = min(vUv, 1. - vUv);
  vec2 fw = max(fwidth(vUv), vec2(1e-4));
  float edge = clamp(min(d.x / fw.x, d.y / fw.y), 0., 1.);
  if (edge <= 0.) discard;

  // Thin archival frame border (aspect-corrected width)
  float bx = 0.014 / max(uAspect, 0.5), by = 0.014;
  float inFrame = smoothstep(bx - fw.x, bx + fw.x, d.x) * smoothstep(by - fw.y, by + fw.y, d.y);
  vec2 iuv = clamp((vUv - vec2(bx, by)) / max(vec2(1.) - 2. * vec2(bx, by), vec2(1e-3)), 0., 1.);

  vec3 frameCol = mix(vec3(0.055, 0.055, 0.06), vec3(0.14, 0.135, 0.125), uFocus);
  vec3 pic;
  if (uHasTex > 0.5) {
    vec3 s = texture(uTex, iuv).rgb;
    pic = uLinear > 0.5 ? toLin(s) : s;
    // Slight desaturation & dimming for out-of-focus background cards
    float l = dot(pic, vec3(0.2126, 0.7152, 0.0722));
    pic = mix(vec3(l), pic, mix(0.65, 1.0, uFocus));
    pic *= uDim;
  } else {
    // Graceful offline / unloaded card placeholder
    float checker = 0.5 + 0.5 * sin((vUv.x + vUv.y) * 40.0);
    pic = mix(vec3(0.03, 0.032, 0.038), vec3(0.05, 0.052, 0.06), checker) * uDim;
  }
  vec3 col = mix(frameCol * uDim, pic, inFrame);
  // Subtle edge vignette inside each card so bright sky borders don't clip hard
  float vig = 1.0 - 0.12 * dot(vUv - 0.5, vUv - 0.5);
  col *= vig;
  o = vec4(col, edge * uAlpha);
}`;

  S.create = (gl, opts = {}) => {
    const linear = opts.linear !== false;
    const R = { ok: false, draw() {}, dispose() {} };
    if (!gl) return R;

    const p = gl.createProgram();
    const compile = (ty, src) => {
      const sh = gl.createShader(ty);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        if (!gl.isContextLost()) console.error('stills:', gl.getShaderInfoLog(sh));
        return null;
      }
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, VS);
    const fs = compile(gl.FRAGMENT_SHADER, FS);
    if (!vs || !fs) return R;
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.error('stills:', gl.getProgramInfoLog(p));
      return R;
    }
    const u = {};
    const nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < nu; i++) {
      const inf = gl.getActiveUniform(p, i);
      u[inf.name] = gl.getUniformLocation(p, inf.name);
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    // 1x1 dummy texture so TEXTURE0 never holds the active FBO attachment (no feedback loop when uHasTex == 0)
    const dummyTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, dummyTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindTexture(gl.TEXTURE_2D, null);

    R.ok = true;
    R.draw = (arranged, texSet, drawOpts = {}) => {
      if (!arranged || !arranged.cards || !arranged.cards.length) return;
      if (drawOpts.fb !== undefined) gl.bindFramebuffer(gl.FRAMEBUFFER, drawOpts.fb);
      if (drawOpts.W && drawOpts.H) gl.viewport(0, 0, drawOpts.W, drawOpts.H);

      gl.useProgram(p);
      gl.bindVertexArray(vao);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform1f(u.uLinear, linear ? 1 : 0);
      gl.uniform1i(u.uTex, 0);

      for (const c of arranged.cards) {
        const entry = texSet && texSet.get ? texSet.get(c.id) : null;
        gl.uniformMatrix4fv(u.uMVP, false, c.mvp);
        gl.uniform1f(u.uDim, c.dim);
        gl.uniform1f(u.uAlpha, c.alpha);
        gl.uniform1f(u.uFocus, c.focus);
        gl.uniform1f(u.uAspect, c.aspect || 1.77);
        gl.activeTexture(gl.TEXTURE0);
        if (entry && entry.tex) {
          gl.bindTexture(gl.TEXTURE_2D, entry.tex);
          gl.uniform1f(u.uHasTex, 1);
        } else {
          gl.bindTexture(gl.TEXTURE_2D, dummyTex);
          gl.uniform1f(u.uHasTex, 0);
        }
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.disable(gl.BLEND);
      gl.bindVertexArray(null);
    };

    R.dispose = () => {
      gl.deleteTexture(dummyTex);
      gl.deleteBuffer(vbo);
      gl.deleteVertexArray(vao);
      gl.deleteProgram(p);
    };
    return R;
  };
})(globalThis);
