# EOMD: Efficient Offline Motion Designer

[![CI](https://github.com/BPMData/EOMD/actions/workflows/ci.yml/badge.svg)](https://github.com/BPMData/EOMD/actions/workflows/ci.yml)

Motion graphics and music that live in a single HTML file. The picture is drawn live on a canvas by JavaScript, and
the music is synthesized by JavaScript too (live in the browser, or rendered once and tucked inside the file): no video
editor, no stock footage, no After Effects, no internet once it's built. Open the file and it plays. When you want a
video, one tool turns it into an MP4.

**Play them in your browser right now:** https://bpmdata.github.io/EOMD/

### Featured: PLTW Computer Science Essentials (60 s)

**[▶ Watch it with sound](https://bpmdata.github.io/EOMD/players/pltw-cse.html)** (press START)

[![Six frames from the PLTW Computer Science Essentials promo: PLTW made of dots, SCIENCE flying down a tunnel, VEXcode VR above a road with a wireframe self-driving car, MIT App Inventor and Python spelled out in maze tiles, and the course title made of dots](media/pltw-cse-preview.jpg)](https://bpmdata.github.io/EOMD/players/pltw-cse.html)

Every word is made out of the picture itself: thousands of 3D dots fly into **PLTW**, words made of dots fly down a
tunnel and burst past the camera, a self-driving car scans the road with lidar while dots drop from the sky to spell
**VEXcode VR** and **VEXcode EXP**, and a maze of tiles flips itself to spell **MIT App Inventor** and **Python**.
The soundtrack was composed in code for this video, with every hit timed to the picture. See
[how it works](#how-the-pltw-video-works) below.

It started as screens for a high school (hallway loops, classroom posters, a retro computer-lab screensaver), but
nothing here is classroom-only. Make whatever you want. Animate your tax returns.

## How it's meant to be used

**Clone the whole repo to your drive and work with an AI coding assistant.** Antigravity, Claude Code, Codex, Cursor,
or any other assistant: point it at this folder and describe what you want.

```bash
git clone https://github.com/BPMData/EOMD.git
```

The repo is set up for a staged design-first workflow:
- **`CLAUDE.md` and `AGENTS.md`** hold the house rules and routing; each folder has its own `CLAUDE.md` with its files
  and how to build. Ask your assistant to "read `CLAUDE.md` and `STATUS.md` first" if it doesn't load them automatically.
- **New pieces start with `/new-piece` (`brief/INTERVIEW.md`):** short plain-English rounds that check existing
  `proj/<name>/` and `brief/clients/` files first, ask for your writing voice early, keep jokes/asides as side notes
  until you make them main, skip production deadlines, and set `Mode` (`efficient` vs. `full creative`) plus `Budget`
  (`light | standard | deep`).
- **Fresh-eyes review & autonomous QA (`/auto-piece`):** in full creative mode, storyboard stills and choice panels go
  through an **isolated fresh-eyes reviewer subagent** (`brief/CRAFT.md` §11) before you see them; once approved,
  `/toolbox` opens and `/auto-piece` builds `players/<name>.html`, checks 48 kHz audio (`ebur128` / spectrograms), and
  runs a final fresh-eyes visual/audio review (`proj/<name>/qa/review.md`). Programmatic hooks
  (`.agents/hooks/stage_gate.py`) enforce stage gates and receipts across Antigravity, Claude Code, and Codex.
- **`STATUS.md`** is the working state: what's finished, what's untested, what's next.
- **Pieces are small JSON "cartridges"** (see below), so asking an AI for a new piece costs a short JSON file instead of
  a new 600-line program, and the math (noise, 3D, physics, the music arranger) never has to be rewritten.

## Try it now (no build needed)

**`players/`** has finished, ready-to-play builds. Double-click any of them (Chrome, Edge, Firefox or Safari); press
Start sound for the music. Move the mouse to see the controls.

| File | What it is |
|---|---|
| `players/jukebox.html` | Every music cartridge: lounge, film scores, study loops, chip music. Endless, and the same seed always plays the same music |
| `players/cdrom-player.html` | CS Lab Screensaver: five retro computer worlds (DOS prompt, ASCII world, a maze, a contour desk with an airship, a starfield), chip music, trilingual coding-tip cards, a session timer |
| `players/cdrom-ambient.html` | The same screensaver without the tip cards |
| `players/living-player.html` | Living poster: vines grow across the screen and write words in cursive, with a reading-room soundtrack and timer |
| `players/living-player-cs.html` | Living poster with trilingual (EN/ES/PT) computer-science tip cards |
| `players/living-player-ex.html` | Living poster with trilingual cards for a 9th-grade Exploration Seminar |
| `players/pltw-cse.html` | The PLTW Computer Science Essentials promo above (60 s, with music) |
| `players/cse-loop.html` | Computer Science Essentials hallway loop (48 s, with music): MakeCode-style blocks snap together and become an app, a self-driving car, Python, a self-watering micro:bit plant and a drone. Built by `proj/cse-loop/build.py` |
| `players/danbury-academies-clock.html` | The Academies film below with a wall clock and a session timer, for a classroom screen |
| `players/sanctioned-corporate-calm.html` | Sanctioned Corporate Calm: a 20-minute seamless study loop built from the Academies film's tunes, with a wall clock and a session timer |
| `players/gen-player.html` | The generative library below as one self-contained file (USB-stick ready) |
| `players/essay-demo.html` | The motion-essay engine in the kit (for ProofEr): shader scenes (bars from zero, a dot tally, proportional and nested areas) built from data rows, quiet transitions, words over the picture from per-language tracks (English, draft Spanish), a quiet drone, a sources chapter with links. Lays out for phones held upright too. Placeholder words and made-up numbers, labelled so. Built by `tools/build_essay_demo.py` |
| `players/type-demo.html` | Letters drawn one by one on the GPU (the kit's `gl/type.js`): twelve ways for text to arrive (fade, rise, descend, drop, lift, blur, type, scatter, track, and three in 3D: spin, flip, swing), by letter, word or line, on a loop, at normal, half or quarter speed. Placeholder words. Built by `tools/build_type_demo.py` |
| `players/army-demo.html` | The letter army (the kit's `gl/army.js`): letters and numbers marching in columns of outlined copies, the way the 1970 cartoon of The Phantom Tollbooth drew its armies. Five formations (march, wave, staircase, swoop, fan), pink, gold and blue shades, fewer or more copies. Built by `tools/build_army_demo.py` |

- **Generative motion library:** double-click **`gen/player.html`**. Press **G** for the gallery of ready-made
  cartridges (Truchet tiles, 3D dot meshes, dot swarms that fly into words, flow fields, Julia sets, tunnels,
  reaction-diffusion, kinetic type, Dust Type ...), **K** for the knobs. Drag sliders until it looks right, press **COPY JSON**, save it as
  `gen/carts/<your-piece>.json`: that's a new piece. `gen/README.md` has the full walkthrough (including kinetic-type
  music videos from a Whisper transcript), `gen/API.md` is the one-page reference for AIs.
- **A finished film:** `academies-film/danbury-academies-player.html`, a 60-second seamless hallway loop with its own
  synthesized soundtrack, all in one file.

## Build your own

Builds land in `dist/` (not in git); `players/` holds published copies of them. The build scripts (in `tools/`) are plain Python with every setting at the top,
so they run from Thonny or any editor's Run button, or from a terminal (`python3 tools/build.py`); `dist/` is always at the repo root.

| You want | Run | Then open |
|---|---|---|
| The **jukebox** (every music cartridge, endless and seeded) | `tools/build.py` with `TARGETS = ['jukebox']` | `dist/jukebox.html` |
| A **living poster** (vines that grow and write words) | `tools/build.py` with `TARGETS = ['living']`, pick `LIVING_VARIANT` and `LIVING_SCORE` | `dist/living-player*.html` |
| The **CD-ROM screensaver** (five retro computer worlds, chip music) | `tools/build_cdrom.py` (and `tools/cdrom_ambient.py` for the version without tip cards) | `dist/cdrom-player.html` |
| The **Academies film and the Sanctioned Corporate Calm study loop, with a wall clock + timer** | `tools/build_academies_clock.py` (re-run after any change to either master in `academies-film/`) | `dist/danbury-academies-clock.html`, `dist/sanctioned-corporate-calm.html` |
| A **self-contained gen player** to put on a USB stick | `python3 gen/build.py` | `gen/dist/gen-player.html` |
| **One gen cartridge as its own HTML and/or an MP4 with its music** | run `tools/gen_export.py` (pick cartridge + folder) | the folder you picked |
| The **motion essay demo** (the kit's essay engine) | `tools/build_kit.py`, then `tools/build_essay_demo.py` | `dist/essay-demo.html` |
| The **GPU type sampler** (the kit's letter-by-letter type) | `tools/build_kit.py`, then `tools/build_type_demo.py` | `dist/type-demo.html` |
| The **letter army sampler** (the kit's crowd of letters) | `tools/build_kit.py`, then `tools/build_army_demo.py` | `dist/army-demo.html` |

The first build downloads the open-source fonts (SIL OFL, from Google Fonts' GitHub) and caches them; after that,
everything is offline. `tools/build.py` needs `pip install fonttools brotli`.

### Music
Each piece of music is a **score cartridge**: a ~2 KB `score/*.json` that the arranger turns into an endless (or
looping) stream. `score/FORMAT.md` explains every field. To make one: copy a score, change it, run
`tools/calibrate.py` (sets the loudness and writes an MP3 preview), listen, then rebuild the jukebox.
`tools/midi.py` exports any score to a multitrack MIDI file.

## Make an MP4

**gen cartridges:** run **`tools/gen_export.py`**: pick a cartridge, pick a folder, press MAKE MP4 (or MAKE HTML for a
standalone player, or MAKE BOTH). The cartridge's music is laid in exactly in sync.

**Any other player:** run **`tools/html_to_mp4.py`** (a small window: pick a player `.html`, pick where to save, press RENDER).

- **Films** (like the Academies loop) render frame-exact, with the music synthesized offline in sync.
- **Everything else** (living posters, the screensaver) is stepped one frame at a time, so
  nothing drops, at any length. Their music is recorded from a second, real-time play of the page, so it isn't locked to
  the picture (fine for most things; it means a 10-minute clip takes about 10 minutes for the music plus the frames).
- **URL options** pick what plays: `vseed=7` for a living poster, `noboot` to skip the screensaver's boot screen. For the screensaver: `ch=airship` locks to one era (`ascii`, `dos`, `stars`, `desk` or `airship` = Their Finest Duds, `maze`), `start=airship` starts there and then rotates, and `airship` (= `start=desk` + `go`) starts on the airship and begins the music at once when the browser allows it (same-site link click, or an iframe with `allow="autoplay"`); otherwise the boot screen shows and its click starts the sound. `go` alone does the same from the first era.
- Size presets: 1080p landscape, 1080×1920 portrait, 4K, 720p.

It needs **ffmpeg** (macOS: `brew install ffmpeg`; the tool finds it, or press BROWSE) and **Playwright** with Chromium:

```bash
pip install playwright
```
```bash
python -m playwright install chromium
```

## Requirements

- Python 3 (Thonny works; the GUI tools use Tk, which ships with Python)
- A modern browser to play the players (Chrome, Edge, Firefox, Safari)
- Node.js for the audio tools (`tools/regress.py`, `tools/midi.py`, `tools/porter.py`, `tools/render_piece.py`) and `gen/tests/smoke.js`
- ffmpeg + Playwright for MP4 export; `fonttools` + `brotli` for `tools/build.py`

## How the PLTW video works

The whole thing is a 55-line JSON cartridge (`gen/carts/pltw-cse.json`) driving reusable layers, plus a score written in
JavaScript (`proj/pltw/music.js`). A few of the ideas, if you're curious:

- **Text becomes points.** To make a word out of dots, the word is drawn once on a hidden canvas, and the code reads back
  which pixels are lit and spreads N points evenly over them (`GEN.core.textPoints` in `gen/core.js`). Any formation
  (a starfield, a sphere, a knot, a floor, a word) is just a list of N positions, so morphing is "move point *i* from
  its old spot to its new spot".
- **3D on a 2D canvas.** Each point is rotated around the camera, then divided by its distance (perspective:
  `screen = center + x × focal / z`). Far dots get smaller and fade, which is all it takes to look 3D
  (`gen/m3d.js`, `gen/layers/swarm.js`).
- **Motion is a pure function of time.** Every frame is computed from the clock alone (position = f(t)), never from
  the previous frame. That's why the video can be rendered one exact frame at a time, and why skipping ahead is free.
- **The car's lidar** is a rotating angle: any floor dot whose direction from the car is just behind the beam lights up.
- **The music is math too.** Every sound (kick drum, bass, chiptune lead, the blips as dots fly into place) is built
  from oscillators, noise and filters, sample by sample, then mixed, measured for loudness (−16 LUFS) and limited,
  all in plain JavaScript (`engine/src/audio/dsp.js`). Its timeline (`CUES`) is the video's timeline.

It was designed and built with an AI coding assistant (Claude Code) working inside this repo, which is the point of
the project: the reusable parts are already here, so a new piece is mostly a short cartridge and good ideas.

## Where things are

| Folder | What's in it |
|---|---|
| `players/` | Finished, ready-to-play builds |
| `gen/` | The generative motion library: layers, cartridges (`gen/carts/`), its own build and smoke test |
| `score/` | Music cartridges (`*.json`) and `FORMAT.md`, which explains every field |
| `audio/` | The music engine: instruments, the arranger and one file per arranger style |
| `tools/` | The Python scripts you run (builds, MP4 export, music tools) |
| `brief/` | How a new piece starts: the client interview, brief and storyboard templates, craft guide, house taste, client profiles, and the Academies brief as the example |
| `.agents/`, `.claude/`, `.codex/` | Skills (`new-piece`, `auto-piece`, `toolbox`), `fresh-eyes-reviewer` subagent, and cross-harness stage-gate hooks |
| `proj/<piece>/` | One piece's brief, copy and sources (`cdrom`, `pltw`, `cs`, `ex`, `ssr`, `academies`) |
| `living/`, `jukebox/` | The living-poster engine and the jukebox page |
| `engine/` | The starter timeline engine the Academies film grew from; `engine/src/audio/dsp.js` is the DSP everything uses |
| `kit/` | Engine parts packaged for other projects (the lens, the DSP, the motion-essay engine), versioned, with sha256s in `kit/KIT.json`; built by `tools/build_kit.py`, never edited by hand |
| `academies-film/` | The finished Academies hallway film |
| `fonts/` | Downloaded open-source fonts and their licenses |

## Contributing

New gen cartridges (the easiest first pull request: one JSON file), music scores, new layers and fixes are all welcome,
and so is work written with an AI assistant. See **[CONTRIBUTING.md](CONTRIBUTING.md)** for how to test and submit.

## License

Copyright (C) 2026 Bryan Patrick Murphy. The code is licensed under the
[GNU Affero General Public License v3.0](LICENSE) (AGPLv3): you may use, change and share it, but if you share a
changed version, or run one as a website or online service, you must share its source code under AGPLv3 too. (Until
Oct 26, 2026 it was MIT; copies taken before then keep that license.)

Pieces you make with this (their words, data, pictures and music) are yours to license however you like; the code
inside stays AGPLv3.

Fonts keep their own SIL Open Font License (`fonts/OFL-*.txt`, `gen/fonts/OFL-Montserrat.txt`,
`academies-film/source/fonts/OFL.txt`, `engine/fonts/OFL.txt`). Names and logos of schools, programs and products in
the example pieces (the Academies of Danbury High School in `academies-film/` and `proj/academies/`, PLTW and the
tools shown in `proj/pltw/` and `proj/cse-loop/`) belong to their owners; they're here as examples and aren't covered
by the AGPLv3.
