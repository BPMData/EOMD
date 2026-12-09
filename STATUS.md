# STATUS.md: the index (read at session start; keep it short)

> **Visitors:** this is the project's working log, kept for the people and AI assistants working on it. For what
> EOMD is and how to use it, start with [README.md](README.md).

_Last updated: Dec 9, 2026 (kit v0.8.0: hosted stills `engine/src/gl/stills.js` + `stills` scene: URL-loaded JPGs with GitHub Pages CORS and no base64 bloat, mipmapped WebGL2 textures, 3D flying-camera `gallery`/`corridor`/`orbit` flights, local HTTP server in `essay-qa.js` and `tools/html_to_mp4.py`, demo `players/stills-demo.html`, check `engine/tools/stills-check.js`; kit v0.7.0: the letter army charges, last letter first by default, `order` parameter (Bryan's call); kit v0.6.0: the letter army, `engine/src/gl/army.js`: crowd scenes of outlined letters and numbers trailing columns of copies, after the 1970 Phantom Tollbooth cartoon; five formations and three shades saved as data in `engine/src/gl/army-presets.js`; sampler `players/army-demo.html`; check `engine/tools/army-check.js`. Dec 7: kit v0.5.0: GPU letter-by-letter type, `engine/src/gl/type.js`: twelve arrival styles (three in 3D: spin, flip, swing) by letter, word or line, with a speed knob and a flicker check; essays opt in per kind of text with `essay.type`, HTML still does the layout and the checks; sampler `players/type-demo.html`; fix: words layer sized at once after a language switch. Dec 1: kit v0.4.0, ProofEr's review fixes: drone audible on small speakers at −28 LUFS, bigger laptop type, text never over data; kit v0.3.0, ProofEr's addendum: portrait layouts, pause button, per-language text tracks, data-row sequences, drone bed, sources chapter; kit v0.2.0: the motion-essay engine for ProofEr: beat model + fixed-step clock, essay player shell, test hooks + `engine/tools/essay-qa.js`, plain-WebGL2 scene host + compositor with the lens on a GPU texture, 4 scenes, 6 transitions, HTML text with a WCAG check; demo at `players/essay-demo.html`. Nov 28: kit v0.1.0: `kit/` + `tools/build_kit.py` for ProofEr; both repos are AGPLv3, so no licence obstacle; video-essay plan in `TODO.md`; lens upgraded: 6-level glow, halation, AgX/ACES, grade, dither; engine audio fallback renders in slices and works when the worker is blocked. Nov 27: optional WebGL2 lens finish, ideas taken from the Q-Day player; before that Nov 21: CD-ROM link options `?start=`, `?go`, `?airship`; before that Nov 4: fresh-eyes review added to the design stages; Academies film: clock + timer version). Each piece's history, limits and open questions live in its
folder's `STATUS.md`; repo-wide history in `notes/history.md`._

## Pieces
| Piece | State | Next | Status file |
|---|---|---|---|
| CS Lab Screensaver ("CD-ROM") | Stage 4 on Bryan's Mac; extras through 9h built; Nov 21 link options (`?airship`) | Check the 9h builds; stage 5 extras; add the easter-egg link on the homepage | `proj/cdrom/STATUS.md` |
| Academies hallway film | Done; Bryan rendered the MP4 (Oct 20). Clock + timer versions published Nov 4: the film (`players/danbury-academies-clock.html`) and the Sanctioned Corporate Calm study loop (`players/sanctioned-corporate-calm.html`) | Watch the clock + timer version on a classroom screen; hero size and chip icons | `academies-film/STATUS.md` |
| Living posters (SSR, CS, Exploration) | Done | Parked items (5-min timer, random vine entry); rebuild CS + SSR | `living/STATUS.md` |
| CSE hallway loop (new, full creative) | Done; published Oct 25 (`players/cse-loop.html`) | ES/PT check; real-TV check | `proj/cse-loop/STATUS.md` |
| PLTW CSE promo | r2 published ("cheesy as hell, but exactly what I asked for") | The PLTW test below | `proj/pltw/STATUS.md` |
| Engine lens finish (`engine/src/fx/lens.js`) | Built Nov 27, upgraded Nov 28; in the engine's dev, kiosk, stills and MP4 paths; off by default | Not yet seen on a real TV; not yet inlined in CD-ROM, living or gen |
| Video essays (Q-Day / Last Boring Slide level) | Kit v0.8.0 (Dec 9): hosted stills (`engine/src/gl/stills.js`, `stills` scene, demo `players/stills-demo.html`, check `engine/tools/stills-check.js`), URL-loaded JPGs without base64 bloat. Kit v0.7.0 (Dec 9): the letter army's arrival order is a parameter, last letter first by default. Kit v0.6.0 (Dec 9): the letter army (`engine/src/gl/army.js`, sampler `players/army-demo.html`), not yet used in an essay. Kit v0.5.0 (Dec 7): GPU letter-by-letter type (`engine/src/gl/type.js`, sampler `players/type-demo.html`; the demo essay's chapter, headlines, number and takeaway use it). Kit v0.4.0 (Dec 1; v0.3.0 + ProofEr's review fixes): the essay engine (`engine/src/essay/`, `engine/src/gl/`, `engine/src/audio/bed.js`) with ProofEr's addendum for holocaust-by-country (portrait, text tracks, data-row sequences, drone bed, sources). Demo `players/essay-demo.html` (placeholder words, made-up numbers, EN + DRAFT ES track). EOMD builds the engine; ProofEr hosts motion essays (TODO §0) | Bryan tries the new bed on phone and laptop speakers; Bryan looks at the type sampler, letter army sampler, and stills demo; ProofEr syncs 0.8.0; next here (`TODO.md` top): sound hits, essay MP4. Not yet seen on a real GPU, phone or TV (tested in SwiftShader) |
| gen library (incl. Dust Type) | Working; `tools/gen_export.py` | Check Dust Type knobs | `gen/STATUS.md` |
| Jukebox | 15 cartridges | Redesign its look | `jukebox/STATUS.md` |

## Across the repo
- **CI** runs the gen build + smoke test and the audio regression CHECK (Node 22) on every push; the stage-read audit
  (warnings only) and the first-question eval (only with an `ANTHROPIC_API_KEY` secret) are new.
- **Formatting (Nov 27):** the repo is formatted with Prettier 3.3.3 (`npx prettier --write`); CI runs `prettier --check .`.
  Markdown, build output and the `gen/` sources that `gen/build.py` parses are skipped (`.prettierignore`).
- **Regression baseline:** settled for Node 22; the Mac's Node 26 doesn't match it (`tools/STATUS.md`).
- **New pieces:** interview → brief → concepts → storyboard → build; tools open at the gate via `/toolbox`
  (`notes/context-plan.md`). Taste defaults: `brief/taste/house.md`.
- **Peeking audit (step 9):** 0 of 1 new pieces so far (Knife Country doesn't count: it was an infographic, built here by mistake and moved to ProofEr; CSE hallway loop: no restricted reads before its gate; the one Bash hit was a search of its own log, and the checker no longer counts that). Decision rule: peeks in 2 of the next 3 new pieces (or once
  in a way that shaped a design) → make the stage hook blocking. Record each piece's count here.

## Next
1. **The interview worked (Oct 25).** The CSE hallway loop went interview → brief → concepts → storyboard → build in
   full creative mode on the same subject as the PLTW promo; Bryan: "much better than the original PLTW video". Keep
   `/new-piece` as the way in. Lessons are in `proj/cse-loop/brief.md` (Decisions log).
2. **Context check (plan step 8):** first-question eval PASS (repo share at the first question 7.7k tokens, was ~31k;
   $0.08, was $0.28): `notes/context-check.md`.
3. **First-question eval:** add an `ANTHROPIC_API_KEY` repo secret to run it in CI, or run `tools/eval_new_piece.py`
   locally (Bryan's call).
4. Choice panels: used for the CSE loop's concepts and three rounds of sound (16-s samples inlined); they worked.
5. **Fresh-eyes review (new, Nov 4):** a reviewer agent that sees only the brief and the images checks galleries,
   stills, music samples (from ffmpeg measurements and spectrograms) and the full player for mistakes (not taste) before the client sees them (`brief/CRAFT.md` §11). Untried.
