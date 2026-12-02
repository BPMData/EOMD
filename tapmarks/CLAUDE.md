# tapmarks/: Tap Marks (mark the moments in a song by tapping keys)

Status, history and known limits: `tapmarks/STATUS.md`. How a person uses it: `tapmarks/README.md`.

## What's here
- `tapmarks.html`: the whole app, one offline file (no build step, nothing loads from the internet). Edit it in place.
- `manifest.webmanifest`, `sw.js`, `icon-192.png`, `icon-512.png`: only for installing it as an app from GitHub Pages
  (`https://bpmdata.github.io/EOMD/tapmarks/tapmarks.html`). The page adds the manifest and registers `sw.js` only
  when served over http/https, so a double-clicked copy never tries to load them.
- `tests/qa.js`: headless check on a made-up click track (timing fix, live key presses while playing, holds, undo,
  delete, drag, on/off switch, export/import, autosave). Run it after any change to `tapmarks.html`:
  `node tapmarks/tests/qa.js <outDir>` (needs Playwright; `CHROME_PATH=` points it at a Chrome or headless-shell
  binary when Playwright's own browser download is blocked, as it is in cloud sessions).

## Reading a `.tapmarks.json` (for a music video or any piece)
```json
{
  "format": "eomd-tapmarks", "version": 1,
  "audio": {"file":"song.mp3","duration":213.421,"sampleRate":48000},
  "timingFix": {"on":true,"reachMs":100,"lateByMs":0},
  "keys": [ {"key":"Space","label":"snowflake splash","note":"…","color":"#ffd500","count":42} ],
  "marks": [ {"key":"Space","t":12.345,"tap":12.381,"fix":"snapped","shiftMs":-36}, {"key":"H","t":40.2,"tap":40.2,"fix":"tapped","hold":1.25} ]
}
```
- `t` (seconds from the start of the decoded song) is the time to use. `tap` is when the key was pressed, as heard.
  `fix`: `snapped` (moved onto a clear hit in the music), `tapped` (as pressed, or moved by the "late by" setting;
  `shiftMs` says how far), `moved` (the client dragged or nudged it: their word, never adjust it).
- `hold`: present when the key was held 0.25 s or longer; the moment lasts that long.
- **Each key's `label` and `note` are the client's instructions for that key** (e.g. "reserve the really aggressive
  splash and shake effect for this key"). Read them before choosing what a key's marks trigger, and follow them like
  any brief text: word for word, never invented.
- Small timing corrections when you use the marks are fine, but say so, keep them obvious from the waveform, and never
  touch `moved` marks. If `timingFix.on` is false the client wants their taps exactly as pressed: don't snap them.
- An MP3's decoded start can differ from another decoder's by a few ms (encoder delay). If marks will drive a player
  that plays the MP3 through an `<audio>` element, spot-check one sharp hit.

## Rules
- Keep it one self-contained file: inline CSS/JS, system fonts, no CDN. If `FILES` in `sw.js` changes, bump `VERSION`.
- Keys are letters, digits and Space (marks); Enter, arrows, Home/End, Backspace/Delete, `,` `.` `-` `=`, Esc and
  Ctrl/Cmd+Z/Y are controls. A new control must not take a letter, digit or Space.
- Timing: taps are stamped with `event.timeStamp` mapped through `AudioContext.getOutputTimestamp()`, so `tap` is
  what was coming out of the speakers at the press. Keep that path; don't stamp from `currentTime` alone.
