/* EOMD kit: gl/host.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/src/gl/host.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
/* HOST: the essay picture. Draws the current scene (or, during a transition, the outgoing and incoming scenes into
   two buffers and a transition shader between them) into a half-float buffer, then finishes it with the lens on the
   GPU texture (DHS.lens with a shared context: no 2D upload, full range kept) or a plain presenter.

   const H = DHS.gl.host(canvas, { essay, lens: knobs | null, reduced: () => bool });
   H.ok                         false without WebGL2 (the player then shows the words on a plain background)
   H.render(state)              state from DHS.beats timeline .at(t)
   H.resize(w, h)               drawing-buffer pixels
   H.lumaGrid(cols, rows)       mean relative luminance per screen cell of the last frame (flash checks)
   H.pixels()                   { w, h, data } of the last frame, RGBA bottom row first (contrast checks)
   H.setEssay(essay)            the same essay in another language (labels and notes change)
   H.transitionFor(type)        the transition actually used (prefers-reduced-motion swaps some for a crossfade)
   H.finish(), H.onfail
   Scene shaders are built on first use; one that won't build falls back to the plain scene (logged once).
   Needs DHS.gl (gl.js, scenes.js, transitions.js); DHS.lens is optional. */
(function (G) {
  'use strict';
  const DHS = (G.DHS = G.DHS || {});
  const GL = (DHS.gl = DHS.gl || {});

  const SCENE_HEAD = `#version 300 es
precision highp float;in vec2 v;out vec4 o;
uniform vec2 R;uniform float T,uMotion,uSeed,uG,uN;uniform float uP[8];uniform vec2 uF;uniform vec4 uD[16];
`;
  const SCENE_MAIN = `
void main(){vec2 p=(v-.5)*vec2(R.x/R.y,1.);o=vec4(max(scene(p),0.),1.);}`;
  const TRANS_HEAD = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D SA,SB;uniform vec2 R;uniform float uP,uSeed;
vec3 A(vec2 uv){return texture(SA,uv).rgb;}vec3 B(vec2 uv){return texture(SB,uv).rgb;}
`;
  const TRANS_MAIN = `
void main(){o=vec4(trans(v,uP),1.);}`;
  // no lens: linear light to the screen, with a one-shade dither so dark gradients don't band
  const PRESENT = `#version 300 es
precision highp float;in vec2 v;out vec4 o;uniform sampler2D S;uniform float uSeed;
`;

  GL.host = (canvas, opts = {}) => {
    let essay = opts.essay;
    const reduced = opts.reduced || (() => false);
    const H = { ok: false, onfail: null };
    H.render = H.resize = H.finish = () => {};
    H.lumaGrid = () => null;
    H.pixels = () => null;
    H.transitionFor = (type) => (reduced() ? GL.reducedTransition(type) : type);
    const gl = GL.context(canvas);
    if (!gl) return H;
    H.gl = gl;

    const progs = {},
      failed = {};
    const scenesUsed = new Set(essay.scenes.map((s) => s.scene || 'plain'));
    const sceneProg = (name) => {
      if (progs['s:' + name]) return progs['s:' + name];
      const def = GL.scenes[name];
      let pr = def ? GL.program(gl, SCENE_HEAD + GL.LIB + def.frag + SCENE_MAIN, GL.VS, 'scene ' + name) : null;
      if (!pr) {
        if (!failed[name]) console.warn('essay: scene "' + name + '" did not build; showing the plain scene');
        failed[name] = true;
        if (name !== 'plain') pr = sceneProg('plain');
      }
      return (progs['s:' + name] = pr);
    };
    const transProg = (type) => {
      const k = 't:' + type;
      if (progs[k] !== undefined) return progs[k];
      const def = GL.transitions[type] || GL.transitions.crossfade;
      return (progs[k] =
        GL.program(gl, TRANS_HEAD + GL.LIB + def.frag + TRANS_MAIN, GL.VS, 'transition ' + type) ||
        (type !== 'crossfade' ? transProg('crossfade') : null));
    };
    const present = GL.program(
      gl,
      PRESENT +
        GL.LIB +
        `void main(){vec3 c=toSrgb(texture(S,v).rgb);c+=(h21(gl_FragCoord.xy+uSeed)+h21(gl_FragCoord.xy+uSeed+17.)-1.)/255.;o=vec4(clamp(c,0.,1.),1.);}`,
      GL.VS,
      'present'
    );
    if (!present || !sceneProg('plain')) return H;
    // build every scene and transition the essay uses now, so the first cut doesn't stutter
    scenesUsed.forEach(sceneProg);
    essay.scenes.forEach((s) =>
      transProg(
        H.transitionFor(
          typeof s.transition === 'string' ? s.transition : (s.transition && s.transition.type) || 'crossfade'
        )
      )
    );

    const lens = opts.lens && DHS.lens ? DHS.lens.create(opts.lens, { gl }) : null;

    let W = 0,
      Hh = 0,
      bufs = [];
    const layouts = new Map();
    H.resize = (w, h) => {
      if (w === W && h === Hh) return;
      W = canvas.width = w;
      Hh = canvas.height = h;
      bufs.forEach((b) => b.free());
      bufs = [GL.target(gl, w, h), GL.target(gl, w, h), GL.target(gl, w, h)];
      layouts.clear();
    };
    const layoutOf = (i) => {
      const k = i + ':' + (W / Hh).toFixed(4);
      if (!layouts.has(k)) {
        const spec = essay.scenes[i],
          def = GL.scenes[spec.scene] || GL.scenes.plain;
        layouts.set(k, def.layout(spec.data || {}, W / Hh));
      }
      return layouts.get(k);
    };

    let mediaItems = [],
      texSet = null;
    const setMedia = (loaded) => {
      if (texSet && texSet.free) texSet.free();
      texSet = null;
      mediaItems = Array.isArray(loaded) ? loaded : (loaded && loaded.items) || [];
      if (GL.stills && mediaItems.length) texSet = GL.stills.textures(gl, mediaItems);
    };
    if (opts.media) setMedia(opts.media);

    // draw scene i with beat progress p (array) at scene time T into target out
    const drawScene = (i, p, T, out) => {
      const spec = essay.scenes[i],
        def = GL.scenes[spec.scene] || GL.scenes.plain,
        pr = sceneProg(spec.scene || 'plain'),
        L = layoutOf(i),
        vars = GL.sceneVars(spec, p),
        motion = reduced() ? 0.15 : 1,
        seed = (DHS.beats ? DHS.beats.hash(spec.id || i) : i) % 1000;
      gl.bindFramebuffer(gl.FRAMEBUFFER, out.f);
      gl.viewport(0, 0, W, Hh);
      gl.useProgram(pr.p);
      const u = pr.u,
        P8 = new Float32Array(8);
      p.slice(0, 8).forEach((x, j) => (P8[j] = x));
      GL.set(gl, u, 'R', [W, Hh]);
      GL.set(gl, u, 'T', T);
      GL.set(gl, u, 'uMotion', motion);
      GL.set(gl, u, 'uSeed', seed);
      GL.set(gl, u, 'uG', vars.g);
      GL.set(gl, u, 'uF', vars.f);
      GL.set(gl, u, 'uN', L.n || 0);
      if (u.uP != null) gl.uniform1fv(u.uP, P8);
      GL.set(gl, u, 'uD', L.d);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      if (def && typeof def.draw === 'function')
        def.draw(gl, {
          spec,
          layout: L,
          vars,
          p,
          T,
          W,
          Hh,
          aspect: W / Hh,
          motion,
          seed,
          media: mediaItems,
          textures: texSet,
          out,
        });
    };
    const ones = (i) => essay.scenes[i].beats.map(() => 1);
    const zeros = (i) => essay.scenes[i].beats.map(() => 0);
    const black = (out) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, out.f);
      gl.viewport(0, 0, W, Hh);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    };

    H.render = (s) => {
      if (!H.ok || !W) return;
      GL.tri(gl);
      gl.disable(gl.BLEND);
      const [A, B, C] = bufs;
      let out = C;
      const tr = s.trans;
      if (tr) {
        const type = H.transitionFor(tr.type),
          from = tr.from,
          to = tr.to;
        // the outgoing scene keeps moving (its own clock), shown at its last beat; the incoming one waits at beat 0
        if (from >= 0) drawScene(from, ones(from), tr.fromT, A);
        else black(A);
        drawScene(to, zeros(to), s.sceneT, B);
        const pr = transProg(type);
        gl.bindFramebuffer(gl.FRAMEBUFFER, C.f);
        gl.viewport(0, 0, W, Hh);
        gl.useProgram(pr.p);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, A.t);
        gl.uniform1i(pr.u.SA, 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, B.t);
        gl.uniform1i(pr.u.SB, 1);
        GL.set(gl, pr.u, 'R', [W, Hh]);
        GL.set(gl, pr.u, 'uP', tr.p);
        GL.set(gl, pr.u, 'uSeed', to * 7.31);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else drawScene(s.scene, s.p, s.sceneT, C);

      if (lens && lens.ok) lens.drawTexture(out.t, W, Hh, s.t);
      else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, W, Hh);
        gl.useProgram(present.p);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, out.t);
        gl.uniform1i(present.u.S, 0);
        GL.set(gl, present.u, 'uSeed', reduced() ? 0 : (Math.floor(s.t * 24) % 61) * 1.37);
        GL.tri(gl);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    };
    H.finish = () => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    };
    H.pixels = () => {
      if (!W) return null;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      const data = new Uint8Array(W * Hh * 4);
      gl.readPixels(0, 0, W, Hh, gl.RGBA, gl.UNSIGNED_BYTE, data);
      return { w: W, h: Hh, data };
    };
    H.lumaGrid = (cols = 16, rows = 9) => {
      const px = H.pixels();
      if (!px) return null;
      const sum = new Float64Array(cols * rows),
        cnt = new Float64Array(cols * rows),
        lut = new Float64Array(256);
      for (let i = 0; i < 256; i++) lut[i] = GL.relLum(i, 0, 0) / 0.2126;
      for (let y = 0; y < px.h; y++)
        for (let x = 0; x < px.w; x++) {
          const k = (y * px.w + x) * 4,
            c =
              Math.min(cols - 1, Math.floor((x / px.w) * cols)) +
              cols * Math.min(rows - 1, Math.floor(((px.h - 1 - y) / px.h) * rows));
          sum[c] += 0.2126 * lut[px.data[k]] + 0.7152 * lut[px.data[k + 1]] + 0.0722 * lut[px.data[k + 2]];
          cnt[c]++;
        }
      return Array.from(sum, (s, i) => s / Math.max(1, cnt[i]));
    };
    H.setMedia = (loaded) => {
      setMedia(loaded);
      layouts.clear();
    };
    // a new language: same scenes and data, new words (labels and notes); layouts are rebuilt
    H.setEssay = (e) => {
      essay = e;
      layouts.clear();
    };
    H.labels = (s, aspect) => (GL.sceneLabels ? GL.sceneLabels(essay.scenes[s.scene], s.p, aspect) : []);
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      H.ok = false;
      if (H.onfail) H.onfail();
    });
    H.ok = true;
    return H;
  };
})(globalThis);
