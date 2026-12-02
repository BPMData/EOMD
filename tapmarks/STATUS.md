# Tap Marks: status

_Last updated: Dec 2, 2026 (first version)._

## What it is
Bryan's spec (Dec 2, his words): "a program that allows you to load in an mp3 or wav file and as it's playing hit
various keys to indicate important moments ... 'put a snowflake splash every time i hit the spacebar'"; "a program
with a full gui"; timing corrections for human input delay that are "minor and transparent for things that are
obvious looking at the waveform"; "pause and rewind or delete a mistaken press"; for keys, "you can type in what its
supposed to indicate, like 'we should reserve the really aggressive splash and shake effect for this key'"; "The
timing fix thing should also be something you can toggle off". Architecture left to Claude; built as a browser app
(one offline HTML, installable from Pages). It is the first part of his eventual automatic music video generator.

## Built (Dec 2)
- Open by drop or picker; decodes with Web Audio; plays through an `AudioBufferSourceNode`; speeds 1×, 0.75×, 0.5×
  (slower is lower in pitch).
- Whole-song strip (click/drag to jump) + zoomable waveform following the playhead + one row per key; each key row
  has a label, notes, a colour, a count, a tap button (for touch) and Delete key.
- Taps stamped from the key event's own time through `getOutputTimestamp()` (what the speakers were playing).
  Holds of 0.25 s or more are recorded.
- Timing fix: spectral-flux onsets, each placed to ~0.5 ms on the amplitude envelope; "clear" = 2× its half-second
  neighbourhood and 4% of the loudest hit. A tap snaps to the best clear hit within ± reach (default 100 ms); none →
  stays put. Raw press kept; on/off switch; reach and "my taps land late by" settings; median lateness shown.
- Pick, drag, nudge (`,` `.`), delete (Delete, right-click), Backspace takes back the last mark, undo/redo (200
  steps; typing in key boxes isn't undone), double-click hands a moved mark back to the timing fix.
- Export/copy/import JSON (format in `tapmarks/CLAUDE.md`); per-song autosave in localStorage (try/catch).

## Tested (cloud, headless Chrome 131, `tapmarks/tests/qa.js`: 22 of 22 pass)
- Click track: every click found within 0.0 ms of where it was made, no false hits; taps 30–90 ms off snap exactly;
  taps with nothing near stay put; reach 40 ms leaves a 60 ms-off tap alone; switch off → exactly as pressed.
- Real key presses while playing (aimed 40 ms late): stamps read 41–44 ms late, all snapped onto the clicks; a held
  key recorded 0.40 s; drag, double-click, Backspace, undo, notes, export/import and reopen-restore all work.
- Separate check: a 4-minute stereo 44.1 kHz track decoded in 0.4 s and analysed in 2.0 s; 27 of 28 jittered taps
  (−20 to +100 ms) landed within 3 ms of the kick, the last 3 ms off.

## Not tested yet (Bryan)
- Real speakers and a real keyboard: whether the stamps match what he hears, above all on Bluetooth headphones
  (the browser may under-report their delay; the "late by" setting covers it).
- Real songs: whether "clear hit" picks what he'd pick in dense mixes, and whether 100 ms is the right reach.
- Installing from Pages (needs the PR merged and Pages to publish).

## Ideas not built (not asked for)
- Snapping to a beat grid or tempo; reading marks into a gen cartridge; a loop-a-section mode.
