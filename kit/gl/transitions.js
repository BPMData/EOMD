/* EOMD kit: gl/transitions.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/src/gl/transitions.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
/* TRANSITIONS: how one essay scene gives way to the next. Each is a shader
     vec3 trans(vec2 uv, float p)     uv 0..1 on screen, p 0..1 through the transition
   reading the outgoing picture with A(uv) and the incoming one with B(uv) (both linear light), plus R (pixels).
   Every one changes each part of the screen in one direction only, or (dip) down once and up once over 2 s, so none
   comes near the 3-flashes-a-second limit; the essay QA tool measures it anyway (engine/tools/essay-qa.js).
   Quiet ones first: a solemn essay mostly wants cut, crossfade and dip.

     cut        instant (no shader)
     crossfade  slow mix in linear light (no muddy dip in the middle)
     dip        fade to black, a breath of black, fade up
     wipe       a soft edge crossing the screen at a slight angle
     dissolve   cells change one by one, each once, in a seeded order
     push       the new scene slides in and moves the old one out, the old one dimming

   Under prefers-reduced-motion, wipe, dissolve and push become a crossfade (DHS.gl.reducedTransition).
   Standalone: needs only the DHS namespace. */
(function (G) {
  'use strict';
  const DHS = (G.DHS = G.DHS || {});
  const GL = (DHS.gl = DHS.gl || {});
  const SM = 'float sm(float a,float b,float x){return smoothstep(a,b,x);}float ease(float x){return x*x*(3.-2.*x);}\n';
  GL.transitions = {
    cut: { dur: 0, frag: 'vec3 trans(vec2 uv,float p){return p<1.?A(uv):B(uv);}' },
    crossfade: { dur: 2, frag: SM + 'vec3 trans(vec2 uv,float p){return mix(A(uv),B(uv),ease(p));}' },
    dip: {
      dur: 2,
      frag: SM + 'vec3 trans(vec2 uv,float p){return A(uv)*(1.-ease(sm(0.,.45,p)))+B(uv)*ease(sm(.55,1.,p));}',
    },
    wipe: {
      dur: 1.8,
      frag:
        SM +
        `vec3 trans(vec2 uv,float p){float a=R.x/R.y,x=uv.x*a+(uv.y-.5)*.18;float e=mix(-.25,a+.25,ease(p));
 float m=sm(e-.12,e+.12,x);return mix(B(uv),A(uv),m);}`,
    },
    dissolve: {
      dur: 2.2,
      frag:
        SM +
        `vec3 trans(vec2 uv,float p){vec2 c=floor(uv*R/max(8.,R.y/36.));float r=h21(c+uSeed)*.8;
 return mix(A(uv),B(uv),ease(sm(r,r+.2,p)));}`,
    },
    push: {
      dur: 1.6,
      frag:
        SM +
        `vec3 trans(vec2 uv,float p){float e=ease(ease(p));float x=uv.x+e;
 if(x<1.)return A(vec2(x,uv.y))*(1.-.6*e);return B(vec2(x-1.,uv.y));}`,
    },
  };
  GL.reducedTransition = (type) => (type === 'cut' || type === 'dip' ? type : 'crossfade');
})(globalThis);
