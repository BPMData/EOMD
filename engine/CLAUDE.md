# engine/: the timeline (cut-based) starter engine

The stripped-down base the Academies film grew from: time-driven canvas scenes with cuts and choreography,
synthesized music and SFX, a kiosk player and a dev player. How to use it: `engine/README.md` (run its Node tools from
inside `engine/`, e.g. `node tools/build-player.js`).

- `engine/src/audio/dsp.js` is the DSP every player uses: a change to it follows the regression rule in
  `audio/CLAUDE.md`.
- Kit sources (copied into `kit/` for ProofEr): `src/fx/lens.js`, `src/audio/dsp.js`, `src/audio/bed.js`,
  `src/essay/*.js` (beats, text tracks, player shell, words layer), `src/gl/*.js` (WebGL2 toolkit, scenes, transitions, compositor, GPU type, letter army, hosted stills), `tools/essay-qa.js` and
  `tools/render-bed.js`.
  After changing any, run `tools/build_kit.py` and commit `kit/` too (CI fails on a stale copy). A release also bumps
  `kit/KIT.json`'s version and adds a `kit/CHANGELOG.md` section.
- **No three.js, no libraries:** everything is plain WebGL2 in the `DHS` namespace, single-offline-HTML friendly.
- The motion-essay engine: `src/essay/beats.js` keeps the whole essay a pure function of the playhead; scene shaders
  write linear light and lay out for portrait too; words live in per-language tracks, never in shaders;
  transitions change each part of the screen once. Check with `tools/essay-qa.js` at 1920 1080 and 390 844. The demo
  essay is `essay-demo/` (placeholder content only; real essays and their figures live in ProofEr); the GPU type
  sampler is `type-demo/`.
- Hosted stills (`src/gl/stills.js`): URL-loaded JPGs (relative or GitHub Pages CORS, never base64-inlined), mipmapped
  textures, and 3D flying-camera card scenes. Check with `node tools/stills-check.js`; sampler is `stills-demo/`.
- The letter army (`src/gl/army.js`, recipe data in `src/gl/army-presets.js`): new formations and shades are data, not
  code. Check with `node tools/army-check.js` (CI runs it); the sampler is `army-demo/`. Fonts for it need overlaps
  removed (`fonts/Fraunces-SoftBlack-Latin.ttf` is one).
- `engine/tools/html_to_mp4.py` is the original MP4 script; use `tools/html_to_mp4.py` instead.
- Don't open `engine/` for living-poster or jukebox work (only `dsp.js`, for DSP internals).
