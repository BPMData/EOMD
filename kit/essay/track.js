/* EOMD kit: essay/track.js. Copyright (C) 2026 Bryan Patrick Murphy. SPDX-License-Identifier: AGPL-3.0-only
   Copied from engine/src/essay/track.js (https://github.com/BPMData/EOMD) by tools/build_kit.py: change the source in EOMD, not this copy. */
/* TRACK: an essay's on-screen words as a separate track, one JSON per language, never baked into the picture.
   The essay file holds the structure (scenes, scene templates, data rows, timing); a track holds the words, keyed
   by scene id and beat number. Reading-time holds are computed from the active track's words, so each language
   gets its own pacing. Copy is shown exactly as written; numbers come from the data, formatted for the language.

   A track:
   {
     "lang": "en", "draft": false,              draft: a translation nobody has checked yet (shown in the console)
     "title": "...", "subtitle": "...",
     "ui": { "begin": "Begin", ... },            player buttons and notes (DHS.essayTrack.UI has every key)
     "chapters": { "opening": "Opening" },      chapter names by chapter id
     "fields": { "population": "Population" }, data field names, used as chart labels
     "text": {
       "opening": { "1": [{ "pos": "chapter", "kind": "chapter", "text": "..." }], "2": [ ... ] },
       "bars": { "1": [ ... ], "labels": ["A", "B"], "note": "Source: ..." },
       "country#1": { "1": [{ "pos": "top-left", "kind": "headline", "text": "{name}" }], "note": "..." },
       "sources": { "1": [{ "kind": "headline", "text": "Sources" }] }
     },
     "sources": [{ "title": "...", "url": "https://...", "note": "..." }]
   }
   "country#1" is step 1 of the scene template "country": {field} in its text is filled from each data row.

   Scene entries in the essay that this expands:
     { sequence: 'country', rows: [row, ...], scale: 'row' | 'all', transition }
         one short run of scenes per row from essay.templates.country.steps: [{ scene, fields, data, beats,
         transition }]. A step's chart values are row[field] for its fields (a missing field stays missing, never
         zero); scale 'all' puts every row on one scale (comparable bars across countries).
     { id: 'sources', type: 'sources', perPage: 3 }
         the sources chapter: the track's sources, perPage to a beat, as a list with working links.

   DHS.essayTrack.resolve(essay, track) -> { essay (plain scenes with text), ui, warnings }
   DHS.essayTrack.fromPage(document) -> { lang: track } from <script type="application/json" data-eo-track="en">
   DHS.essayTrack.load(document) -> Promise of the same, fetching data-src for empty tags (when served over http)
   DHS.essayTrack.pick(tracks, wanted, fallback) -> the language to use
   Standalone: needs only the DHS namespace. */
(function (G) {
  'use strict';
  const DHS = (G.DHS = G.DHS || {});

  const UI = {
    begin: 'Begin',
    withSound: 'Begin with sound',
    silently: 'Begin silently',
    pause: 'Pause',
    play: 'Play',
    playAgain: 'Play again',
    next: 'Next',
    back: 'Back',
    keys: 'Keys',
    close: 'Close',
    fullscreen: 'Full screen',
    soundOn: 'Sound on',
    soundOff: 'Sound off',
    soundLoading: 'Preparing sound…',
    auto: 'Plays by itself',
    waits: 'Waits for clicks',
    part: 'part {n} of {total}',
    pressKeys: 'Press ? for keys',
    language: 'Language',
    progress: 'Progress',
    noGL: "This screen can't draw the moving pictures. The words and numbers still play.",
    noData: 'no figure',
    help: [
      ['Space, K', 'Pause or play'],
      ['Click, →', 'Next'],
      ['Right-click, ←', 'Back'],
      ['Swipe', 'Next or back'],
      ['A', 'Play by itself, or wait for clicks'],
      ['M', 'Sound on or off'],
      ['.', 'Black screen'],
      ['F', 'Full screen'],
      ['Home, End', 'First or last part'],
      ['?', 'This card'],
    ],
  };

  const isNum = (v) => typeof v === 'number' && isFinite(v);
  const nf = (lang) => (G.Intl ? new G.Intl.NumberFormat(lang || undefined) : { format: String });

  // {field} -> the row's value (numbers formatted for the language); unknown fields stay visible and are reported
  const fill = (str, row, fmt, warn, noData = '\u2014') =>
    String(str).replace(/\{([A-Za-z0-9_]+)\}/g, (m, k) => {
      if (!row || !(k in row)) {
        if (warn) warn(`no field "${k}" for "${str}"`);
        return m;
      }
      const v = row[k];
      return v == null ? noData : isNum(v) ? fmt.format(v) : String(v);
    });
  const fillBlocks = (blocks, row, fmt, noData, warn) =>
    (blocks || []).map((b) => {
      const o = Object.assign({}, typeof b === 'string' ? { text: b } : b);
      if (o.text != null && row) o.text = fill(o.text, row, fmt, warn, noData);
      return o;
    });

  function resolve(essay, track = {}, opts = {}) {
    const warnings = [];
    const warn = (m) => warnings.push(m);
    const lang = track.lang || essay.lang || 'en';
    const fmt = nf(lang);
    const ui = Object.assign({}, UI, track.ui || {});
    const T = track.text || {};
    const used = new Set();
    const entry = (key) => {
      used.add(key);
      return T[key] || {};
    };
    const beatText = (e, j, row) => fillBlocks(e[String(j + 1)], row, fmt, ui.noData, warn);
    const fieldName = (f) => (track.fields && track.fields[f] != null ? track.fields[f] : f);
    const chapterName = (id) => (track.chapters && track.chapters[id] != null ? track.chapters[id] : id || '');
    const scenes = [];

    const dataFor = (base, e) =>
      Object.assign({}, base || {}, {
        locale: lang,
        noData: ui.noData,
        labels: e.labels || (base && base.labels),
        note: e.note != null ? e.note : base && base.note,
      });

    (essay.scenes || []).forEach((sc) => {
      if (sc.sequence) {
        const tpl = (essay.templates || {})[sc.sequence];
        if (!tpl) return warn(`no template "${sc.sequence}"`);
        const rows = sc.rows || (sc.row ? [sc.row] : []);
        rows.forEach((row, r) => {
          tpl.steps.forEach((step, k) => {
            const key = sc.sequence + '#' + (k + 1),
              e = entry(key);
            const fields = step.fields || [];
            const values = fields.map((f) => (isNum(row[f]) ? row[f] : null));
            let max = step.data && step.data.max;
            if (sc.scale === 'all')
              max = Math.max(...rows.flatMap((x) => fields.map((f) => (isNum(x[f]) ? x[f] : 0))), 1e-9);
            const data = Object.assign(dataFor(step.data, e), { values, labels: fields.map(fieldName), max });
            if (step.scene === 'tally' && step.count) data.count = row[step.count];
            if (e.note != null) data.note = fill(e.note, row, fmt, warn, ui.noData);
            scenes.push({
              id: (row.id || 'row' + (r + 1)) + '-' + (k + 1),
              chapter: row.id || sc.sequence,
              chapterName: fill((T[sc.sequence] && T[sc.sequence].chapter) || '{name}', row, fmt),
              scene: step.scene,
              transition: k === 0 ? sc.transition || step.transition : step.transition,
              data,
              row,
              beats: (step.beats || [{}]).map((b, j) => Object.assign({}, b, { text: beatText(e, j, row) })),
            });
          });
        });
        used.add(sc.sequence);
        return;
      }
      if (sc.type === 'sources') {
        const e = entry(sc.id),
          items = (track.sources || []).slice(),
          per = Math.max(1, sc.perPage || 3),
          pages = Math.max(1, Math.ceil(items.length / per));
        const beats = [];
        for (let p = 0; p < pages; p++) {
          const head = fillBlocks(e[String(p + 1)], null, fmt, ui.noData, warn).map((b) =>
            Object.assign(b, { pos: 'sources' })
          );
          beats.push(
            Object.assign({ dur: 1.2, reading: { max: 40 } }, (sc.beats || [])[p] || {}, {
              text: head.concat([{ pos: 'sources', kind: 'sources', items: items.slice(p * per, p * per + per) }]),
            })
          );
        }
        scenes.push(Object.assign({}, sc, { scene: sc.scene || 'field', chapterName: chapterName(sc.chapter), beats }));
        return;
      }
      const e = entry(sc.id);
      scenes.push(
        Object.assign({}, sc, {
          chapterName: chapterName(sc.chapter),
          data: sc.data ? dataFor(sc.data, e) : sc.data,
          // words from the track; words written in the essay itself still work (older essays)
          beats: (sc.beats || [{}]).map((b, j) =>
            Object.assign({}, b, { text: e[String(j + 1)] ? beatText(e, j) : b.text || [] })
          ),
        })
      );
    });
    Object.keys(T).forEach(
      (k) => !used.has(k) && warn(`track "${lang}" has text for "${k}", which is not in the essay`)
    );
    if (track.draft) warn(`track "${lang}" is a DRAFT translation`);
    return {
      essay: Object.assign({}, essay, {
        scenes,
        lang,
        title: track.title || essay.title,
        subtitle: track.subtitle || essay.subtitle,
      }),
      ui,
      warnings,
    };
  }

  const fromPage = (doc = G.document) => {
    const out = {};
    if (!doc) return out;
    doc.querySelectorAll('script[type="application/json"][data-eo-track]').forEach((s) => {
      const txt = s.textContent.trim();
      if (txt) out[s.dataset.eoTrack] = JSON.parse(txt);
    });
    return out;
  };
  const load = async (doc = G.document) => {
    const out = fromPage(doc);
    const jobs = [];
    doc.querySelectorAll('script[type="application/json"][data-eo-track][data-src]').forEach((s) => {
      if (out[s.dataset.eoTrack]) return;
      jobs.push(
        G.fetch(s.dataset.src)
          .then((r) => r.json())
          .then((j) => (out[s.dataset.eoTrack] = j))
          .catch((err) => console.warn('essay: track ' + s.dataset.eoTrack + ' did not load', err))
      );
    });
    await Promise.all(jobs);
    return out;
  };
  // ?lang=xx, then the browser's languages, then the essay's own, then the first track
  const pick = (tracks, wanted, fallback) => {
    const langs = Object.keys(tracks || {});
    if (!langs.length) return fallback || 'en';
    const prefs = [wanted].concat((G.navigator && G.navigator.languages) || []).filter(Boolean);
    for (const p of prefs) {
      const hit =
        langs.find((l) => l.toLowerCase() === p.toLowerCase()) ||
        langs.find((l) => l.split('-')[0] === p.split('-')[0].toLowerCase());
      if (hit) return hit;
    }
    return langs.includes(fallback) ? fallback : langs[0];
  };

  DHS.essayTrack = { UI, resolve, fill, fromPage, load, pick };
})(globalThis);
