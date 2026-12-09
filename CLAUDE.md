# CLAUDE.md

EOMD (Efficient Offline Motion Designer) makes motion-design pieces for clients: self-contained HTML players and MP4s
with synthesized music. The repo is maintained by Bryan Murphy; a client can be anyone, and is usually not technical.

Read the root `STATUS.md` index at the start of every session; read a piece's own `STATUS.md` (in its folder) when
working on that piece. Update them after substantive design, copy, audio, or build changes; skip for file moves,
trivial fixes, or pure Q&A.

## Rules for every piece
- **Never invent facts:** names, dates, programs, places, numbers. If it isn't in a brief, copy file or config, ask.
- **Copy is word for word:** text from the client's copy files appears exactly as written. Don't reword, shorten or
  "fix" it. Translations Claude drafted are marked **DRAFT** in the brief or the piece's `STATUS.md`.
- **Offline players vs. hosted stills:** kiosk/hallway players are single self-contained HTML files (fonts, data, and
  audio code inlined; nothing loaded from the internet). Web-hosted motion essays (`gl/stills.js`) may load credited
  public-domain JPGs via relative or HTTPS URLs (`essay.media` + `essay.mediaBase`, never base64-inlined into HTML)
  with quiet matte fallbacks if offline.
- **Motion is time-based:** frame rate never changes speed; `render` is a pure function of time where possible.
  Nothing flashes more than 3×/s. If it loops, the seam is mid-shot, never on a cut.
- **Player defaults:** fullscreen; controls hidden until mouse-move or tap, fading after 3 s; safe-area padding;
  prefers-reduced-motion respected; a Start sound button (browsers block autoplay audio); a main-thread fallback for
  audio (blob workers may be blocked).
- **Audio:** synthesized at 48 kHz. Loudness comes from the brief ("How it's watched", "Music and sound"); true peak
  ≤ −1.5 dBTP. Verify with ffmpeg `ebur128=peak=true:framelog=quiet`.
- **Legibility:** type sizes come from the viewing distance in the brief. Check WCAG contrast and report honestly.
  Languages come from the brief.
- **Client context:** once the interview shows who the client is, read their file in `brief/clients/` if there is one
  (Bryan: `brief/clients/bryan.md`).

## New pieces: interview first
Before any NEW piece (a new video, poster or player; not a change to an existing one), run `/new-piece`: interview
the client, then write `proj/<name>/brief.md` (`Budget: light | standard | deep`) and get it approved. A one-line
request is the start of the interview, not the brief. Details: `brief/INTERVIEW.md`.
- **Gates:** interview → brief approved → concepts → storyboard, stills and sound concept (with isolated fresh-eyes
  subagent review, `brief/CRAFT.md` §11) → build & QA. Once approved, `auto-piece` (`.claude/skills/auto-piece/SKILL.md`)
  runs the autonomous build and fresh-eyes visual/audio QA; `.agents/hooks/stage_gate.py` enforces gates across
  Antigravity, Claude Code, and Codex. The brief's status line carries `Stage:`.
- **Design comes before tools.** During design, stay out of the picture, sound and tool folders (`gen/`, `living/`,
  `engine/`, `academies-film/`, `players/`, `dist/`, `media/`, `audio/`, `score/`, `jukebox/`, `tools/`), other
  pieces' `proj/` folders and their `STATUS.md` files (the full list: `notes/context-plan.md`, "The restricted
  list"). They open with `/toolbox` at the gate: right after the brief is approved in efficient mode (ready-made
  parts); after the storyboard, stills and sound concept are approved in full creative mode (from scratch).
- **Earlier pieces are examples, not a menu.** Take mechanisms and lessons from them, never their look or music.
- **The client reads no jargon.** Everyday words in every question and everything they see.

## Process
Stages, each ending in a delivered file and a commit: 0 interview and approved brief · 1 sketches or stills
(and the sound concept) · 2 playable visuals · 3 music samples · 4 full player · 5 extras. Rough and early beats
polished and lost.

## Where to go
| Task | Go to |
|---|---|
| An infographic (a page that explains something with numbers) | **Not here:** it belongs in the sister repo [ProofEr](https://github.com/BPMData/ProofEr). Knife Country (Nov 2026) was built here by mistake and moved there |
| A new piece | `/new-piece`; `/toolbox` at its gate |
| A change to an existing piece | Its folder: `proj/cdrom/` (CS Lab Screensaver), `academies-film/` (Academies hallway film), `living/` (SSR, CS and Exploration living posters), `proj/pltw/` (PLTW promo). Each folder's `CLAUDE.md` loads by itself when you open a file there; its `STATUS.md` holds the history |
| Library or tool work | That folder: `gen/`, `audio/` + `score/`, `engine/`, `jukebox/`, `tools/` (each has a `CLAUDE.md`) |
| The kit (engine parts ProofEr copies in) | `kit/README.md`; built from engine sources by `tools/build_kit.py` (never edit `kit/` by hand); its `KIT.json` format is agreed with ProofEr (`TODO.md` §0) |
| How new pieces start | `brief/`: `INTERVIEW.md`, `TEMPLATE.md`, `CRAFT.md`, `STORYBOARD.md`, `example-academies.md`, `taste/house.md` (default taste), `clients/` |
| The public face | `README.md` (keep it true when tools or builds change), `CONTRIBUTING.md`, `LICENSE`, `index.html` (the Pages landing page; `.nojekyll` must stay) |
| CI | `.github/workflows/ci.yml`, `.github/workflows/eval.yml` (first-question eval); the stage-read hook is in `.claude/settings.json` |
| Why context is staged | `notes/context-plan.md`; repo-wide history: `notes/history.md` |

## Maintainer rules (for working on this repo)
- **Scripts Bryan runs are Thonny-friendly:** the Run button, no command-line arguments, every setting in a `SETTINGS`
  block at the top (`tools/CLAUDE.md`).
- **Formatting:** run `npx prettier --write` on changed files before committing (`npm ci` once; config in `.prettierrc`,
  skips in `.prettierignore`: markdown, build output, and the `gen/` sources `gen/build.py` parses). CI runs
  `prettier --check .`.
- **Edit in place, commit per stage:** change the source files directly (no patcher scripts), and commit at the end
  of each stage or delivered change with a message that says what changed.
- **Bryan works through GitHub:** when the person in the session is Bryan, push each delivered change to the
  session's branch and open a pull request for it (or update the open one), without waiting to be asked.
- **Open only the files the task needs.** Don't read `dist/` builds unless the task is debugging a build.
- **Verdicts are kept:** every client verdict ("approved", "looks cheesy") goes into the brief's Decisions log, in the
  client's words. A verdict that would hold for other pieces becomes or adjusts an item in `brief/taste/house.md`.
