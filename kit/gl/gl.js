/* EOMD kit: gl/gl.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/src/gl/gl.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
/* GL: the small plain-WebGL2 toolkit under the essay picture (no three.js, no libraries).
     DHS.gl.context(canvas)            a WebGL2 context for stills and export (preserveDrawingBuffer), or null
     DHS.gl.program(gl, fs[, vs])      { p, u } with every uniform location, or null (the log goes to the console)
     DHS.gl.target(gl, w, h)           a render target { t, f, w, h }: half-float when the GPU can, so scenes keep
                                       their full range (highlights above 1 reach the lens's glow and tone curve)
     DHS.gl.tri(gl)                    binds a vertex array with one triangle over the screen; draw with
                                       gl.drawArrays(gl.TRIANGLES, 0, 3)
     DHS.gl.LIB                        the shared GLSL preamble for scenes and transitions (below)
   Scenes write linear light; the lens (or the plain presenter in the host) turns it into screen colour.

   GLSL preamble (DHS.gl.LIB):
     toLin, toSrgb, luma               colour space helpers
     h11, h21, h22, noise(vec2), fbm(vec2, octaves)          hash and value noise, all deterministic
     sdCircle, sdBox, sdRoundBox, sdCapsule, sdTorus, smin   distance-field shapes (2D, torus in 3D)
     aa(d, px)                         antialiased coverage of a distance field
     studio(n, base)                   a fake studio light on a surface normal: softbox key from upper left, a soft
                                       fill, a rim from behind, and a floor bounce. The "real object under studio
                                       light" look without image files.
   Standalone: needs only the DHS namespace. */
(function (G) {
  'use strict';
  const DHS = (G.DHS = G.DHS || {});
  const GL = (DHS.gl = DHS.gl || {});

  GL.VS = `#version 300 es
in vec2 a;out vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}`;

  GL.LIB = `
vec3 toLin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 toSrgb(vec3 c){c=max(c,0.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
float luma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 h22(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p,int oct){float s=0.,a=.5;for(int i=0;i<8;i++){if(i>=oct)break;s+=a*noise(p);p=p*2.03+vec2(17.1,9.7);a*=.5;}return s;}
float sdCircle(vec2 p,float r){return length(p)-r;}
float sdBox(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
float sdRoundBox(vec2 p,vec2 b,float r){return sdBox(p,b-r)-r;}
float sdCapsule(vec2 p,vec2 a,vec2 b,float r){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h)-r;}
float sdTorus(vec3 p,vec2 t){vec2 q=vec2(length(p.xz)-t.x,p.y);return length(q)-t.y;}
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float aa(float d,float px){return clamp(.5-d/px,0.,1.);}
vec3 studio(vec3 n,vec3 base){
 vec3 key=normalize(vec3(-.55,.65,.6)),fill=normalize(vec3(.7,.1,.7));
 float k=max(dot(n,key),0.),f=max(dot(n,fill),0.),rim=pow(1.-max(n.z,0.),3.),bounce=max(-n.y,0.)*.5+.5;
 vec3 r=reflect(vec3(0,0,-1),n);
 float box=smoothstep(.55,.95,dot(r,key));  /* the softbox seen in the surface */
 return base*(.06+.85*k+.18*f)*mix(.8,1.,bounce)+vec3(1.,.97,.92)*(box*.9+rim*.12);}
`;

  GL.context = (canvas) => {
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
    });
    if (!gl) return null;
    gl.half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('OES_texture_float_linear');
    return gl;
  };

  GL.program = (gl, fs, vs = GL.VS, label = 'gl') => {
    const p = gl.createProgram();
    for (const [ty, src] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, fs],
    ]) {
      const sh = gl.createShader(ty);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        console.error(label + ':', gl.getShaderInfoLog(sh));
        return null;
      }
      gl.attachShader(p, sh);
    }
    gl.bindAttribLocation(p, 0, 'a');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.error(label + ':', gl.getProgramInfoLog(p));
      return null;
    }
    const u = {},
      n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const inf = gl.getActiveUniform(p, i);
      u[inf.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(p, inf.name);
    }
    return { p, u };
  };

  GL.target = (gl, w, h) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    if (gl.half) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f, w, h, free: () => (gl.deleteTexture(t), gl.deleteFramebuffer(f)) };
  };

  GL.tri = (gl) => {
    if (!gl._tri) {
      gl._tri = gl.createVertexArray();
      gl.bindVertexArray(gl._tri);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    }
    gl.bindVertexArray(gl._tri);
  };

  // set a uniform from a JS value: number, [x,y], [x,y,z], [x,y,z,w], or a flat Float32Array for vec4 arrays
  GL.set = (gl, u, name, v) => {
    const l = u[name];
    if (l == null) return;
    if (typeof v === 'number') gl.uniform1f(l, v);
    else if (v instanceof Float32Array) gl.uniform4fv(l, v);
    else gl['uniform' + v.length + 'f'](l, ...v);
  };

  // WCAG relative luminance and contrast ratio, for checks (sRGB 0..255 or 0..1)
  GL.relLum = (r, g, b, max = 255) => {
    const f = (c) => ((c /= max) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  GL.contrast = (l1, l2) => (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
})(globalThis);
