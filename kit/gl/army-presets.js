/* EOMD kit: gl/army-presets.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/src/gl/army-presets.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
/* ARMY PRESETS: the recipe for the letter army (engine/src/gl/army.js), kept as data so a piece can name one and
   get the same look every time. Plain data only: no code runs here. Change a value, reload, and every piece that
   names the preset changes with it; copy a preset under a new name to keep the old look.

   Distances are in "em": one em is the letter's own size, so a recipe looks the same at any letter size. Angles
   are in degrees; 0 points right, 90 points down the screen (screen y goes down).

   FORMATIONS: where the echoes go behind each letter (the lead letter is at its own place in the line)
     echoes    how many copies trail behind each letter
     gap       em between one echo and the next, along the trail
     heading   which way the trail runs back from the letter (180 = straight left, 200 = left and a little up)
     bend      how much the trail turns per em (degrees); the far end curls round
     wave      a ripple that runs along the trail: amp (degrees of swing), len (em per ripple),
               speed (ripples a second that pass along it), phase (the next letter's ripple starts this far on)
     steps     a staircase: every (echoes per stair), rise (em up per stair), run (em along per stair)
     recede    how fast echoes shrink with distance (0 = all the same size; 0.05 = half size 20 em back)
     skew      lean per em back along the trail (a fanned deck of cards)
     bob       the march: amp (em up and down), rate (steps a second), phase (the next letter steps this much
               later, a fraction of a step), lag (seconds each echo is behind the one in front: the step ripples
               back along the trail)
     lean      how far a letter tips as it steps (degrees)
     jitter    a fixed hand-drawn wobble of each echo (em); the same every frame
     enter     the arrival: from (em back along its own trail the letter starts), dur (seconds), stagger (seconds
               between letters), ease (out3 | outBack), order (last: the last letter of each line arrives
               first, the front of a charge; first: the first letter first; a spec's order overrides it)

   SHADES: the colours (sRGB hex)
     lead      the front letter's fill (the lightest)
     ramp      the echoes' fills from front to back; each echo takes its place along the ramp
     curve     how the ramp is spread over the echoes (1 = evenly; 2 = stays light longer, darkens at the back)
     line      the outline colour, on every copy
     width     the outline's thickness (em)
     inline    the second, inner line on the lead letter: how far inside its edge (em); 0 = none */
(function (G) {
  'use strict';
  const DHS = (G.DHS = G.DHS || {});
  const GL = (DHS.gl = DHS.gl || {});
  const A = (GL.army = GL.army || {});

  A.FORMATIONS = {
    // a column on the move: echoes run back to the left, every letter steps up and down in turn
    march: {
      echoes: 24,
      gap: 0.075,
      heading: 194,
      bend: 0,
      recede: 0.025,
      bob: { amp: 0.06, rate: 1.1, phase: 0.18, lag: 0.035 },
      lean: 3,
      jitter: 0.004,
      enter: { from: 9, dur: 2.2, stagger: 0.12, ease: 'out3', order: 'last' },
    },
    // the trail swings like a ribbon, the ripple travelling back along it
    wave: {
      echoes: 28,
      gap: 0.07,
      heading: 190,
      bend: -1.5,
      wave: { amp: 16, len: 3.2, speed: 0.3, phase: 0.35 },
      recede: 0.03,
      bob: { amp: 0.035, rate: 0.8, phase: 0.22, lag: 0.05 },
      lean: 2,
      jitter: 0.004,
      enter: { from: 10, dur: 2.6, stagger: 0.1, ease: 'out3', order: 'last' },
    },
    // echoes climb back and up in stairs
    staircase: {
      echoes: 30,
      gap: 0.06,
      heading: 180,
      steps: { every: 3, rise: 0.07, run: 0.02 },
      recede: 0.015,
      bob: { amp: 0.04, rate: 0.9, phase: 0.25, lag: 0.03 },
      lean: 0,
      jitter: 0.003,
      enter: { from: 8, dur: 2.2, stagger: 0.14, ease: 'out3', order: 'last' },
    },
    // the army comes out of the distance: the trail curls up and away and shrinks as it goes
    swoop: {
      echoes: 36,
      gap: 0.09,
      heading: 200,
      bend: 7,
      recede: 0.11,
      bob: { amp: 0.03, rate: 0.7, phase: 0.2, lag: 0.04 },
      lean: 2,
      jitter: 0.004,
      enter: { from: 16, dur: 3.2, stagger: 0.16, ease: 'out3', order: 'last' },
    },
    // a fanned deck: echoes close together, leaning further over the further back they are
    fan: {
      echoes: 26,
      gap: 0.05,
      heading: 186,
      skew: 0.5,
      recede: 0.01,
      bob: { amp: 0.025, rate: 0.7, phase: 0.3, lag: 0.05 },
      lean: 0,
      jitter: 0.003,
      enter: { from: 7, dur: 2, stagger: 0.12, ease: 'outBack', order: 'last' },
    },
  };

  A.SHADES = {
    // the letters: pale pink-lilac in front, deepening to magenta behind, plum outlines
    pink: {
      lead: '#f6d6f1',
      ramp: ['#f0a6dc', '#e584c9', '#d466b3', '#bb4c99', '#9c3a80'],
      curve: 1.3,
      line: '#2a0d2c',
      width: 0.018,
      inline: 0.035,
    },
    // the numbers: pale sky in front, deepening to cobalt behind, navy outlines
    blue: {
      lead: '#c4d7fb',
      ramp: ['#9dbbf3', '#7ea1ea', '#6087dc', '#486ec8', '#3557ab'],
      curve: 1.3,
      line: '#0b1440',
      width: 0.018,
      inline: 0.035,
    },
    // a royal lead: cream in front, amber to rust behind
    gold: {
      lead: '#fbeec2',
      ramp: ['#f6d58a', '#eebb62', '#de9a45', '#c27a33', '#9c5a26'],
      curve: 1.3,
      line: '#2e1608',
      width: 0.018,
      inline: 0.035,
    },
  };
})(globalThis);
