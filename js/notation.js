'use strict';

// ---------- notation ----------
  // Converts the same captured strokes and idiom groups used everywhere else in
  // this tool into notated events with real durations, then draws them as
  // standard rhythm notation instead of a raw-timing analysis.

  // Standard durations in quarter-note units, with their flag count and whether
  // they're dotted. Matched by nearest ratio (log distance), so a duration
  // roughly halfway between two values still picks a definite side rather than
  // averaging into something meaningless.
  const NOTATION_DURATIONS = [
    { beats: 4, flags: 0, dotted: false },
    { beats: 3, flags: 0, dotted: true },
    { beats: 2, flags: 0, dotted: false },
    { beats: 1.5, flags: 0, dotted: true },
    { beats: 1, flags: 0, dotted: false },
    { beats: 0.75, flags: 1, dotted: true },
    { beats: 0.5, flags: 1, dotted: false },
    { beats: 0.375, flags: 2, dotted: true },
    { beats: 0.25, flags: 2, dotted: false },
    { beats: 0.1875, flags: 3, dotted: true },
    { beats: 0.125, flags: 3, dotted: false }
  ];

  function snapDuration(beats) {
    let best = NOTATION_DURATIONS[NOTATION_DURATIONS.length - 1];
    let bestDist = Infinity;
    for (const d of NOTATION_DURATIONS) {
      const dist = Math.abs(Math.log(Math.max(beats, 0.01) / d.beats));
      if (dist < bestDist) { bestDist = dist; best = d; }
    }
    return best;
  }

  // Real Trommelfont characters (2006 Regular), confirmed one at a time against
  // known rudiment stickings and direct testing rather than inferred. Hand
  // follows which side of a QWERTZ keyboard the key physically sits on — that
  // rule decoded three independent known rhythms (Einerstreich, Paradiddle,
  // Double Paradiddle) correctly, so it's trustworthy, not a guess. Whole/half/
  // quarter don't beam, so they have no boundary/middle variants. 8th has only
  // one connected state (no separate boundary/middle was found). 64th has only
  // one connected state and no confirmed isolated form — 64ths are rare enough
  // in this repertoire that this is a known, acceptable gap for now.
  const TF_NOTE_CHARS = {
    L: {
      whole: 'h', half: 'g', quarter: 'f',
      eighth: { isolated: 'a', boundary: 'z', middle: 'z' },
      sixteenth: { isolated: 's', boundary: 't', middle: 'r' },
      thirtysecond: { isolated: 'd', boundary: 'e', middle: 'w' },
      sixtyfourth: { isolated: 'q', boundary: 'q', middle: 'q' }
    },
    R: {
      whole: 'j', half: 'k', quarter: 'l',
      eighth: { isolated: '\u00f6', boundary: 'u', middle: 'u' },
      sixteenth: { isolated: '\u00e4', boundary: 'i', middle: 'o' },
      thirtysecond: { isolated: '$', boundary: 'p', middle: '\u00fc' },
      sixtyfourth: { isolated: '\u00a8', boundary: '\u00a8', middle: '\u00a8' }
    }
  };
  // Rests are hand-neutral — a silence isn't "played by" either hand. Only
  // quarter/8th/16th are confirmed; longer or finer rests aren't used yet since
  // automatic rest placement (deciding where a gap should split at beat
  // boundaries into a specific rest value) isn't built yet either — right now a
  // gap just extends the previous note's duration, same as before.
  const TF_RESTS = { quarter: '\u201e', eighth: '*', sixteenth: '(' };

  const DURATION_KEY_BY_BEATS = {
    4: 'whole', 2: 'half', 1: 'quarter', 0.5: 'eighth', 0.25: 'sixteenth', 0.125: 'thirtysecond', 0.0625: 'sixtyfourth'
  };

  function trommelfontChar(channel, durationKey, state) {
    const table = TF_NOTE_CHARS[channel];
    if (!table) return null;
    const entry = table[durationKey];
    if (entry == null) return null;
    if (typeof entry === 'string') return entry;
    return entry[state] || entry.isolated;
  }

  // Beam grouping: consecutive events in a measure with the SAME duration key
  // chain into a run, and the font needs to know each note's position in that
  // run (isolated / boundary / middle) to pick the right character — this is
  // what "full bar" vs "half bar" turned out to mean. This only chains
  // strictly-adjacent same-duration notes within one measure; it doesn't yet
  // handle mixed-duration beam groups (e.g. an eighth plus two sixteenths
  // sharing one beam), which real engraving allows but this doesn't yet.
  function computeBeamStates(measureEvents) {
    const n = measureEvents.length;
    const keys = measureEvents.map((e) => DURATION_KEY_BY_BEATS[e.dur.beats] || null);
    const states = new Array(n).fill('isolated');
    let i = 0;
    while (i < n) {
      if (!keys[i]) { i++; continue; }
      let j = i;
      while (j + 1 < n && keys[j + 1] === keys[i]) j++;
      if (j > i) {
        for (let k = i; k <= j; k++) states[k] = (k === i || k === j) ? 'boundary' : 'middle';
      }
      i = j + 1;
    }
    return { keys, states };
  }

  // Every idiom group scattered across rollGroups / graceGroups / rufGroups /
  // boundRufGroups / templateMatches gets merged here into one flat list of
  // notatable "units" in time order — a plain note, a flam/drag grace cluster,
  // or a roll-shaped figure (which itself may carry a leading grace, for a
  // Schleppruf). Each unit's notated onset is its main stroke's snapped grid
  // time; grace notes never get their own separate notated duration, matching
  // how a real flam or drag is written — the ornament doesn't take up its own
  // beat, it sits just before the note it's attached to.
  function buildNotationUnits(quantized, idioms) {
    const n = quantized.length;
    const unitOfIndex = new Array(n).fill(null);
    const units = [];

    function addUnit(unit) {
      const idx = units.length;
      units.push(unit);
      unit.allIndices.forEach((i) => { unitOfIndex[i] = idx; });
    }

    const rufByMain = new Map();
    idioms.rufGroups.forEach((rg) => rufByMain.set(rg.mainIndex, rg));

    idioms.graceGroups.forEach((g) => {
      if (rufByMain.has(g.mainIndex)) {
        const rg = rufByMain.get(g.mainIndex);
        addUnit({
          type: 'rollFigure',
          kind: g.kind,
          graceIndices: g.graceIndices.slice(),
          onsetIndex: g.mainIndex,
          allIndices: [...g.graceIndices, g.mainIndex, ...rg.tailIndices]
        });
      } else {
        addUnit({
          type: 'graceCluster',
          kind: g.kind,
          graceIndices: g.graceIndices.slice(),
          onsetIndex: g.mainIndex,
          allIndices: [...g.graceIndices, g.mainIndex]
        });
      }
    });

    idioms.rollGroups.forEach((g) => {
      addUnit({ type: 'rollFigure', kind: 'Wirbel', graceIndices: [], onsetIndex: g.indices[0], allIndices: g.indices.slice() });
    });
    idioms.boundRufGroups.forEach((g) => {
      addUnit({ type: 'rollFigure', kind: g.kind, graceIndices: [], onsetIndex: g.indices[0], allIndices: g.indices.slice() });
    });
    idioms.templateMatches.forEach((g) => {
      addUnit({ type: 'rollFigure', kind: g.label, graceIndices: [], onsetIndex: g.indices[0], allIndices: g.indices.slice() });
    });

    for (let i = 0; i < n; i++) {
      if (unitOfIndex[i] === null) {
        addUnit({ type: 'note', kind: null, graceIndices: [], onsetIndex: i, allIndices: [i] });
      }
    }

    units.sort((a, b) => quantized[a.onsetIndex].snapped - quantized[b.onsetIndex].snapped);
    return units;
  }

  // Lays units out into measures using the session's own known tempo and meter
  // — not inferred from the notes, since the metronome that recorded them
  // already defines exactly where each barline falls. A unit spanning a
  // barline (rare, but possible for a long roll near the end of a measure)
  // isn't specially handled in this first version; it's assigned whole to the
  // measure its onset falls in.
  function buildNotationScore(quantized, idioms, grid, cfg) {
    const units = buildNotationUnits(quantized, idioms);
    const quarterSec = 60 / cfg.bpm;
    const measureSec = grid.measureSec;

    const events = units.map((u, idx) => {
      const onsetTime = quantized[u.onsetIndex].snapped;
      const nextOnsetTime = idx + 1 < units.length ? quantized[units[idx + 1].onsetIndex].snapped : grid.totalDur;
      const durSec = Math.max(0.02, nextOnsetTime - onsetTime);
      const dur = snapDuration(durSec / quarterSec);
      const measureIndex = Math.min(cfg.measures - 1, Math.max(0, Math.floor(onsetTime / measureSec)));
      const beatWithinMeasure = (onsetTime - measureIndex * measureSec) / quarterSec;
      return { unit: u, dur, measureIndex, beatWithinMeasure };
    });

    const measures = [];
    for (let m = 0; m < cfg.measures; m++) measures.push([]);
    events.forEach((e) => { measures[e.measureIndex].push(e); });
    return { measures, numerator: cfg.numerator };
  }

  const NOTATION_STAFF_Y = 60; // single reference line — right hand above it, left hand below
  const NOTATION_NOTE_OFFSET = 16;
  const NOTATION_PX_PER_BEAT = 46;
  const NOTATION_MEASURE_GAP = 26;
  const NOTATION_INK = '#F1EAD9';

  function renderNotationMainNote(quantized, idx, x, durationKey, state, dotted) {
    const q = quantized[idx];
    const isR = q.channel === 'R';
    const ch = trommelfontChar(q.channel, durationKey, state);
    const text = svgEl('text', { x, y: NOTATION_STAFF_Y, 'text-anchor': 'middle', fill: NOTATION_INK });
    text.setAttribute('font-family', 'TrommelfontRegular');
    text.setAttribute('font-size', '34');
    text.setAttribute('dominant-baseline', isR ? 'text-after-edge' : 'hanging');
    text.textContent = ch || '?';
    notationSvg.appendChild(text);
    if (dotted) {
      const dotY = isR ? NOTATION_STAFF_Y - 8 : NOTATION_STAFF_Y + 8;
      notationSvg.appendChild(svgEl('circle', { cx: x + 10, cy: dotY, r: 1.6, fill: NOTATION_INK }));
    }
  }

  function renderNotationGraceNotes(quantized, graceIndices, mainX) {
    graceIndices.forEach((gi, k) => {
      const q = quantized[gi];
      const stemUp = q.channel === 'R';
      const y = stemUp ? NOTATION_STAFF_Y - NOTATION_NOTE_OFFSET : NOTATION_STAFF_Y + NOTATION_NOTE_OFFSET;
      const gx = mainX - 13 + k * 6;
      const yTip = stemUp ? y - 13 : y + 13;
      notationSvg.appendChild(svgEl('circle', { cx: gx, cy: y, r: 2.6, fill: 'none', stroke: NOTATION_INK, 'stroke-width': 1.2 }));
      notationSvg.appendChild(svgEl('line', { x1: gx, y1: y, x2: gx, y2: yTip, stroke: NOTATION_INK, 'stroke-width': 1 }));
      const midY = (y + yTip) / 2;
      notationSvg.appendChild(svgEl('line', { x1: gx - 4, y1: midY + 3, x2: gx + 4, y2: midY - 3, stroke: NOTATION_INK, 'stroke-width': 1.2 }));
    });
  }

  // A roll-shaped figure sits on the reference line itself (it isn't one
  // hand's material specifically). The real distinguishing mark, per the
  // Zündstoffschrift rules, isn't length — it's a slur: doubled grace notes
  // WITH a slur to the Abschlag are compressed/rushed toward it ("gebunden");
  // without one, they're spaced evenly and played open. A free-standing
  // Wirbel is the open case; every other roll-shaped figure here (gebundener
  // Ruf, 3erli, Doublé, a Schleppruf's tail) is the bound case and gets the
  // slur. The Abschlag itself — the run's own last stroke — now uses the real
  // font character for its actual hand and duration, since "Abschläge
  // bestimmen entsprechend ihrem Notenwert den Rhythmus" (the rules say the
  // closing stroke's own note value is what carries the rhythm). Tremolo
  // slashes and the slur are still hand-drawn decoration around it, since the
  // dedicated roll/Ruf glyphs themselves aren't decoded yet.
  function renderNotationRollFigure(quantized, u, x, dur) {
    const abschlagIdx = u.allIndices[u.allIndices.length - 1];
    const q = quantized[abschlagIdx];
    const isR = q.channel === 'R';
    const y = NOTATION_STAFF_Y;

    if (u.graceIndices.length) renderNotationGraceNotes(quantized, u.graceIndices, x);

    const baseBeats = dur.dotted ? dur.beats / 1.5 : dur.beats;
    const durationKey = DURATION_KEY_BY_BEATS[baseBeats] || 'quarter';
    const ch = trommelfontChar(q.channel, durationKey, 'isolated');
    const text = svgEl('text', { x, y, 'text-anchor': 'middle', fill: NOTATION_INK });
    text.setAttribute('font-family', 'TrommelfontRegular');
    text.setAttribute('font-size', '34');
    text.setAttribute('dominant-baseline', isR ? 'text-after-edge' : 'hanging');
    text.textContent = ch || '?';
    notationSvg.appendChild(text);
    if (dur.dotted) {
      const dotY = isR ? y - 8 : y + 8;
      notationSvg.appendChild(svgEl('circle', { cx: x + 10, cy: dotY, r: 1.6, fill: NOTATION_INK }));
    }

    const slashBaseY = isR ? y - 34 : y + 34;
    const slashDir = isR ? -1 : 1;
    for (let s = 0; s < 3; s++) {
      const sy = slashBaseY + slashDir * s * 5;
      notationSvg.appendChild(svgEl('line', { x1: x - 5, y1: sy + 4, x2: x + 5, y2: sy - 4, stroke: NOTATION_INK, 'stroke-width': 1.4 }));
    }

    if (u.kind !== 'Wirbel') {
      const slurY = isR ? y - 6 : y + 6;
      const slurMidY = isR ? y - 16 : y + 16;
      notationSvg.appendChild(svgEl('path', {
        d: 'M ' + (x - 17) + ' ' + slurY + ' Q ' + (x - 6) + ' ' + slurMidY + ' ' + (x + 3) + ' ' + slurY,
        stroke: NOTATION_INK, 'stroke-width': 1.2, fill: 'none'
      }));
    }

    const labelY = slashBaseY + slashDir * 3 * 5 + (isR ? -8 : 8);
    const label = svgEl('text', { x, y: labelY, fill: '#9C86B4', 'text-anchor': 'middle' });
    label.setAttribute('font-family', 'IBM Plex Mono, monospace');
    label.setAttribute('font-size', '10');
    label.textContent = u.kind;
    notationSvg.appendChild(label);
  }

  function renderNotation(quantized, score) {
    notationSvg.innerHTML = '';
    const measureWidth = score.numerator * NOTATION_PX_PER_BEAT + NOTATION_MEASURE_GAP;
    const totalWidth = Math.max(400, 50 + score.measures.length * measureWidth + 20);
    const height = 150;
    notationSvg.setAttribute('width', totalWidth);
    notationSvg.setAttribute('height', height);
    notationSvg.setAttribute('viewBox', '0 0 ' + totalWidth + ' ' + height);

    notationSvg.appendChild(svgEl('line', { x1: 40, y1: NOTATION_STAFF_Y, x2: totalWidth - 10, y2: NOTATION_STAFF_Y, stroke: '#5A544A', 'stroke-width': 1 }));

    let x = 50;
    score.measures.forEach((events, mIdx) => {
      notationSvg.appendChild(svgEl('line', { x1: x, y1: NOTATION_STAFF_Y - 44, x2: x, y2: NOTATION_STAFF_Y + 44, stroke: '#8C8578', 'stroke-width': 1 }));
      const label = svgEl('text', { x: x + 3, y: NOTATION_STAFF_Y - 48, fill: '#6E665A' });
      label.setAttribute('font-family', 'IBM Plex Mono, monospace');
      label.setAttribute('font-size', '10');
      label.textContent = 'bar ' + (mIdx + 1);
      notationSvg.appendChild(label);

      const beam = computeBeamStates(events);
      events.forEach((e, i) => {
        const ex = x + e.beatWithinMeasure * NOTATION_PX_PER_BEAT;
        if (e.unit.type === 'rollFigure') {
          renderNotationRollFigure(quantized, e.unit, ex, e.dur);
        } else {
          if (e.unit.type === 'graceCluster') renderNotationGraceNotes(quantized, e.unit.graceIndices, ex);
          renderNotationMainNote(quantized, e.unit.onsetIndex, ex, beam.keys[i] || 'quarter', beam.states[i], e.dur.dotted);
        }
      });

      x += measureWidth;
    });
    notationSvg.appendChild(svgEl('line', { x1: x, y1: NOTATION_STAFF_Y - 44, x2: x, y2: NOTATION_STAFF_Y + 44, stroke: '#8C8578', 'stroke-width': 1.5 }));
  }
