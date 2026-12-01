/* EOMD kit: tools/render-bed.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/tools/render-bed.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
// Render the essay drone bed (src/audio/bed.js) to a WAV, to check it with ffmpeg (CLAUDE.md: ebur128, true peak).
//   node tools/render-bed.js out.wav [knobs as JSON, e.g. '{"lufs":-36,"seed":7}']
//   ffmpeg -nostats -i out.wav -filter_complex ebur128=peak=true:framelog=quiet -f null -
//   ffmpeg -nostats -i out.wav -af highpass=f=300:p=2,highpass=f=300:p=2,ebur128=framelog=quiet -f null -
// It also prints the small-speaker check: loudness above 300 Hz within 6 dB of the full band (exit code 1 if not).
const fs = require('fs');
// works from engine/tools (sources in ../src/audio) and from the kit's tools/ (copies in ../audio)
const path = require('path');
const dir = fs.existsSync(path.join(__dirname, '../src/audio/bed.js')) ? '../src/audio/' : '../audio/';
require(dir + 'dsp.js');
require(dir + 'bed.js');
const [, , out = 'bed.wav', json = '{}'] = process.argv;
const t0 = Date.now();
const r = DHS.dsp.drain(DHS.bed.steps(Object.assign({ measure: true }, JSON.parse(json))));
const n = r.L.length,
  buf = Buffer.alloc(44 + n * 8);
buf.write('RIFF', 0);
buf.writeUInt32LE(36 + n * 8, 4);
buf.write('WAVEfmt ', 8);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(3, 20); // float
buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(r.sr, 24);
buf.writeUInt32LE(r.sr * 8, 28);
buf.writeUInt16LE(8, 32);
buf.writeUInt16LE(32, 34);
buf.write('data', 36);
buf.writeUInt32LE(n * 8, 40);
for (let i = 0; i < n; i++) {
  buf.writeFloatLE(r.L[i], 44 + i * 8);
  buf.writeFloatLE(r.R[i], 48 + i * 8);
}
fs.writeFileSync(out, buf);
console.log(
  `${out}: ${r.seconds.toFixed(1)} s loop, ${r.lufs.toFixed(2)} LUFS (DSP), true peak ${r.truePeakDb.toFixed(2)} dBTP, gain ${r.gainDb.toFixed(1)} dB, ${Date.now() - t0} ms`
);
const gap = r.lufs - r.smallSpeakerLufs;
console.log(
  `small speakers: ${r.smallSpeakerLufs.toFixed(2)} LUFS above 300 Hz, ${gap.toFixed(1)} dB under the full band: ` +
    (gap <= 6 ? 'ok' : 'FAIL (more than 6 dB: the bed lives in the bass, so phone and laptop speakers lose it)')
);
process.exitCode = gap <= 6 ? 0 : 1;
