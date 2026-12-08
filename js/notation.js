'use strict';

// ---------- notation ----------
// Turns the captured strokes + detected idioms into ONE continuous line of real
// Trommelfont characters: the same line is shown on screen and copied to Word.
//
// Everything in the tables below was read off the actual 2006 font files in
// fonts/ (glyph outlines measured with fontTools, see reference/typing-table.md),
// NOT off the 2013 Tipp-Tabelle PDF — the 2013 key layout differs from the 2006
// fonts this project ships (e.g. the rest and Ruf keys moved).
//
// How the font works (all measured from the outlines):
//   - Every note glyph is 420 units wide and carries its own piece of the
//     reference line. Left-hand heads sit below the line, right-hand heads above.
//   - A SPACE has no line, so it tears a hole into the staff. The spacer is `0`
//     (a bare 140-unit piece of line). The output therefore contains no spaces.
//   - Beams are drawn from a note's stem to the RIGHT, towards the next glyph.
//     "full" beams reach the next stem, a "stub" stops short. The last note of a
//     beamed group has nothing to its right, so it is typed with the QUARTER
//     character (the expert's rule: four 16ths R L R L = `orof`).
//   - Rests are not all in the Regular face: quarter rest is Regular `"`, the 8th
//     rest is Bold `°`, the 16th rest is Italic `"`. They have zero width and are
//     centred on the cursor, so they are wrapped in `0` spacers.
//   - Bold / Italic are style-linked faces of the one family "2006Trommelfont",
//     so the Word copy carries them as bold / italic runs.

// role keys: quarter, f8/f16/f32 = single note with flag(s),
// b8/b16/b32 = n full beams to the next note,
// b16h/b32h/b64h = one beam level more than the next note (extra level is a stub)
const TF_NOTES = {
  plain: {
    L: { whole: 'h', half: 'g', quarter: 'f', f8: 'd', f16: 's', f32: 'a', b8: 'z', b16: 'r', b16h: 't', b32: 'w', b32h: 'e', b64h: 'q' },
    R: { whole: 'j', half: 'k', quarter: 'l', f8: 'ö', f16: 'ä', f32: '$', b8: 'u', b16: 'o', b16h: 'i', b32: 'ü', b32h: 'p', b64h: '¨' }
  },
  // Note with a small flag on top of the head = Doublé (confirmed by the expert):
  // it stands for a stroke followed a 16th later by a flam on the same hand —
  // all of it is contained in this one glyph.
  double: {
    L: { whole: '%', half: '\u00e7', quarter: '5', f8: ')', b8: '4', b16: '2', b16h: '3', b32h: '*' },
    R: { whole: '&', half: '/', quarter: '6', f8: '=', b8: '7', b16: '9', b16h: '8', b32h: '(' }
  },
  // Note with a short tick above the head — used for the Schlepp (flam).
  // ASSUMPTION (follows from the flag being the Doublé); confirm with the expert.
  schlepp: {
    L: { half: 'b', quarter: 'v', f8: 'C', f16: 'X', b8: 'c', b16: 'x', b16h: 'Y', b32: 'y' },
    R: { half: 'n', quarter: 'm', f8: ';', f16: ':', b8: ',', b16: '.', b16h: '_', b32: '\u00ad' }
  }
};
// When an ornamented form has no glyph for a role, use the nearest one it has.
const TF_ROLE_FALLBACK = { f16: 'f8', f32: 'f16', b32: 'b16', b32h: 'b16h', b64h: 'b32h', b16h: 'b16', b16: 'b8', b8: 'quarter', f8: 'quarter' };

function trommelfontNoteChar(form, hand, role) {
  const table = (TF_NOTES[form] || TF_NOTES.plain)[hand];
  if (!table) return '?';
  let r = role;
  for (let guard = 0; guard < 6 && r && table[r] == null; guard++) r = TF_ROLE_FALLBACK[r];
  if (r && table[r] != null) return table[r];
  return TF_NOTES.plain[hand][role] || '?';
}

// Ruf glyphs (Regular). The glyph is the roll's first note (tremolo slashes on
// the stem) with the stroke count and a slur reaching over to the Abschlag,
// which is typed as the next ordinary note.
//   beam  = normal-size, 8th beam towards the Abschlag (same beat)
//   plain = normal-size, no beam (closes a beat / longer values)
//   small = small note with its own flag, drawn before the cursor
//   flam  = the small form with a flam tick on the head (only the right 5er has one)
// The value of the roll note matches the count: 5er = 8th, 7er = dotted 8th,
// 9er = quarter, 11er = 16th + quarter, 13er = dotted quarter, 17er = half.
// AUFTAKT RUF (expert): a Ruf opened by a flam is an Auftakt-Ruf. It does not
// count towards the value of any Takt — the Takt starts with its Abschlag — so
// it never gets a slot of its own: the small glyph hangs directly in front of
// the Abschlag, and at the very start of the line it stands before the first
// barline. The flam belongs to the figure and is written with it.
// GEBUNDENER RUF (expert): does not count either — it is squeezed in before its
// Abschlag wherever there is room (e.g. between a dotted 8th and the following
// 16th, or between two 8ths). Inside a beamed group it uses TF_RUF_IN_BEAM.
const TF_RUF = {
  L: { 5: { beam: 'Z', plain: 'T', small: 'G' }, 7: { beam: 'R', small: 'F' }, 9: { plain: 'E', small: 'D' }, 11: { small: 'S' }, 13: { plain: 'W', small: 'A' }, 17: { plain: 'Q' } },
  R: { 5: { beam: 'U', plain: 'I', small: 'K', flam: 'J' }, 7: { beam: 'O', small: 'L' }, 9: { plain: 'P', small: 'é' }, 11: { small: 'à' }, 13: { plain: 'è', small: '£' }, 17: { plain: '!' } }
};
// Italic face: the same small Ruf glyphs with an 8th BEAM running underneath
// their whole width. They are for a Ruf that sits inside a beamed group — the
// beam of the surrounding notes passes straight through, the Ruf adds no value.
const TF_RUF_IN_BEAM = { L: { 5: 'r', 7: 'e', 9: 't' }, R: { 5: 'o', 7: 'p', 9: 'i' } };
const TF_RUF_COUNTS = [5, 7, 9, 11, 13, 17];

function trommelfontRufChar(hand, count, want) {
  const entry = TF_RUF[hand] && TF_RUF[hand][count];
  if (!entry) return null;
  const order = want === 'beam' ? ['beam', 'plain', 'small'] : want === 'flam' ? ['flam', 'small', 'plain', 'beam'] : want === 'small' ? ['small', 'plain', 'beam'] : ['plain', 'small', 'beam'];
  for (const k of order) if (entry[k]) return entry[k];
  return null;
}

function nearestRufCount(n) {
  let best = TF_RUF_COUNTS[0];
  for (const c of TF_RUF_COUNTS) if (Math.abs(c - n) < Math.abs(best - n)) best = c;
  return best;
}

// Everything that is not a note. v = font face: 'R' regular, 'B' bold, 'I' italic, 'BI' bold-italic.
const TF_SYM = {
  line: '0',                 // bare piece of reference line (140 units) — the spacer
  barline: "'",
  startBar: '°',
  endBar: '`',
  dot: { L: '<', R: '>' },   // zero-width, typed BEFORE the note it belongs to
  triplet: '\\',             // zero-width "3" under the group
  zweierli: { L: '+', R: '?' }, // two small grace notes (below / above the line)
  // the same keys in the Bold face: the Zweierli with ONE beam running
  // underneath, for a Zweierli that follows a beamed 8th (Italic has it with two)
  zweierliInBeam8: { L: { c: '+', v: 'B' }, R: { c: '?', v: 'B' } },
  tupletNumber: { 3: { c: 'i', v: 'BI' }, 5: { c: 'o', v: 'BI' }, 6: { c: 'e', v: 'BI' } }, // Bold-Italic, zero-width, under the group
  restQuarter: { c: '"', v: 'R' },
  restEighth: { c: '°', v: 'B' },
  restEighthDotted: { c: '`', v: 'B' },
  restSixteenth: { c: '"', v: 'I' },
  restSixteenthDotted: { c: '@', v: 'I' },
  restThirtysecond: { c: '°', v: 'I' },
  timeSig: { '4/4': '.', '3/4': ',', '2/4': 'm', '1/4': 'n', '6/8': 'x', '3/8': 'v', '2/8': 'b', '5/8': 'c', '7/8': 'y', '9/8': '<', '12/8': '>' } // Italic
};

const NOTATION_EPS = 1e-4;

function tok(c, v) { return { c, v: v || 'R' }; }

// Collapses the idiom groups into a flat, time-ordered list of things to write:
//   { time, hand, form }                       an ordinary / ornamented note
//   { time, hand, ruf: {count, small}, label } the first note of a roll
// plus optional `pre` (a Zweierli before the note). Grace strokes never get a
// slot of their own — they only change how their main note is written.
function buildNotationItems(quantized, idioms, sixteenthSec) {
  const n = quantized.length;
  const used = new Array(n).fill(false);
  const items = [];
  const notes = [];
  const at = (i) => quantized[i].snapped;
  const hand = (i) => quantized[i].channel;
  const mark = (idxs) => idxs.forEach((i) => { used[i] = true; });

  function addRuf(firstIdx, lastIdx, strokeCount, label, small, auftakt, bound) {
    let count = strokeCount;
    if (TF_RUF_COUNTS.indexOf(count) < 0) {
      count = nearestRufCount(strokeCount);
      notes.push(label + ': ' + strokeCount + ' strokes, written with the ' + count + 'er glyph (no glyph for ' + strokeCount + ')');
    }
    let rufTime = at(firstIdx);
    const abTime = at(lastIdx);
    // If the roll start snapped onto (or after) its own Abschlag, it has no
    // room of its own: hang the small Ruf glyph directly in front of the Abschlag.
    // An Auftakt-Ruf (flam-fronted) and a gebundener Ruf never take time of their own.
    const attached = !!auftakt || !!bound || rufTime >= abTime - NOTATION_EPS;
    const ruf = { count, small: !!small || attached, hand: hand(firstIdx), flam: !!auftakt };
    if (auftakt && !(TF_RUF[ruf.hand][count] && TF_RUF[ruf.hand][count].flam)) {
      notes.push(label + ' (' + (ruf.hand === 'L' ? 'left' : 'right') + '): the font has no Auftakt glyph with a flam for this one, written without');
    }
    if (attached) {
      items.push({ time: abTime, hand: hand(lastIdx), form: 'plain', attachedRuf: ruf, label });
    } else {
      items.push({ time: rufTime, hand: hand(firstIdx), ruf, label });
      items.push({ time: abTime, hand: hand(lastIdx), form: 'plain' });
    }
  }

  const rufByMain = new Map();
  idioms.rufGroups.forEach((rg) => rufByMain.set(rg.mainIndex, rg));

  idioms.graceGroups.forEach((g) => {
    const rg = rufByMain.get(g.mainIndex);
    if (rg) {
      const tail = rg.tailIndices;
      const last = tail[tail.length - 1];
      mark([...g.graceIndices, g.mainIndex, ...tail]);
      if (/gebunden/.test(rg.kind)) {
        // Schlepp on a single stroke, then an independent gebundener Ruf.
        items.push({ time: at(g.mainIndex), hand: hand(g.mainIndex), form: 'schlepp' });
        addRuf(tail[0], last, tail.length, rg.kind, false, false, true);
      } else {
        // Regular Ruf opened by a Schlepp: main + tail is the roll.
        addRuf(g.mainIndex, last, tail.length + 1, rg.kind, true, true);
      }
      return;
    }
    mark([...g.graceIndices, g.mainIndex]);
    if (g.graceIndices.length === 1) {
      items.push({ time: at(g.mainIndex), hand: hand(g.mainIndex), form: 'schlepp' });
    } else {
      items.push({ time: at(g.mainIndex), hand: hand(g.mainIndex), form: 'plain', pre: TF_SYM.zweierli[hand(g.graceIndices[0])] });
    }
  });

  idioms.rollGroups.forEach((g) => {
    mark(g.indices);
    addRuf(g.indices[0], g.indices[g.indices.length - 1], g.indices.length, 'Wirbel', false);
  });

  idioms.boundRufGroups.forEach((g) => {
    const idx = g.indices;
    const last = idx[idx.length - 1];
    mark(idx);
    if (g.kind === 'Doublé') {
      items.push({ time: at(last), hand: hand(last), form: 'double' });
    } else if (g.kind === '3erli') {
      items.push({ time: at(last), hand: hand(last), form: 'plain', pre: TF_SYM.zweierli[hand(idx[0])] });
    } else {
      addRuf(idx[0], last, idx.length, g.kind, false, false, true); // gebundener Ner-Ruf
    }
  });

  idioms.templateMatches.forEach((g) => {
    const idx = g.indices;
    if (g.tagwacht) {
      mark(idx);
      items.push({ time: at(idx[0]), hand: hand(idx[0]), tagwacht: g.tagwacht, label: g.label });
      return;
    }
    const m = /(\d+)er/.exec(g.label || '');
    if (m && idx.length >= 2) {
      mark(idx);
      const count = parseInt(m[1], 10);
      // one stroke more than the count, opened by an opposite-hand pair = flam-fronted
      const flamFront = idx.length === count + 1 && hand(idx[0]) !== hand(idx[1]) && !/gebunden/.test(g.label);
      if (flamFront) addRuf(idx[1], idx[idx.length - 1], count, g.label, true, true);
      else addRuf(idx[0], idx[idx.length - 1], count, g.label, false, false, /gebunden/.test(g.label));
    }
    // any other taught label: its strokes are written as ordinary notes below
  });

  for (let i = 0; i < n; i++) {
    if (!used[i]) items.push({ time: at(i), hand: hand(i), form: 'plain' });
  }

  items.forEach((it, k) => { it.order = k; });
  items.sort((a, b) => (a.time - b.time) || (a.order - b.order));

  // Forgiving clean-up: two notes that were snapped onto the SAME grid point are
  // never two rhythmic values (that is what used to come out as absurd 64ths).
  // Opposite hands = a flam that was played a little too wide to be detected;
  // same hand = a double trigger. Either way one note remains.
  {
    const simple = (it) => !it.ruf && !it.tagwacht;
    const bare = (it) => simple(it) && !it.attachedRuf && !it.pre && it.form === 'plain';
    for (let k = 0; k + 1 < items.length;) {
      const a = items[k], b = items[k + 1];
      if (simple(a) && simple(b) && Math.abs(b.time - a.time) < NOTATION_EPS) {
        if (a.hand !== b.hand && bare(a) && bare(b)) { b.form = 'schlepp'; items.splice(k, 1); }
        else if (bare(a)) items.splice(k, 1);
        else if (bare(b)) items.splice(k + 1, 1);
        else k++;
      } else k++;
    }
  }

  // Doublé (expert rule): a stroke, and a 16th later a FLAM on the same hand
  // (e.g. R, then l-R = a right Doublé). The whole pattern is written as ONE
  // flagged note at the flam's position — the earlier stroke and the grace
  // disappear into that glyph.
  if (sixteenthSec) {
    const isPlain = (it) => !it.ruf && !it.tagwacht && !it.attachedRuf && !it.pre && it.form === 'plain';
    const isFlam = (it) => !it.ruf && !it.attachedRuf && !it.pre && it.form === 'schlepp';
    const merged = [];
    for (let k = 0; k < items.length; k++) {
      const a = items[k], b = items[k + 1];
      if (b && isPlain(a) && isFlam(b) && a.hand === b.hand &&
          b.time - a.time <= sixteenthSec * 1.05) { // also when both snapped onto the same grid point
        b.form = 'double';
        merged.push(b);
        k++;
      } else {
        merged.push(a);
      }
    }
    return { items: merged, notes };
  }
  return { items, notes };
}

// ---- note values ----
// Every beat is written so that its note and rest values ADD UP to one quarter,
// and every builder below reports the sum it wrote (`tokens.sum`, in quarters).
// buildNotationScore checks each beat and names any that does not add up under
// the line; the test harness asserts it for every onset pattern on the grid.
// Whoever changes how something is written must keep this true.
const LEVEL_VALUE = [1, 0.5, 0.25, 0.125, 0.0625]; // quarter, 8th, 16th, 32nd, 64th

// written = the value as it stands on paper (a triplet 8th is written as an 8th)
function writtenLevel(written) {
  if (written >= 0.9) return 0;
  if (written >= 0.45) return 1;
  if (written >= 0.2) return 2;
  if (written >= 0.1) return 3;
  return 4;
}
function isDottedWritten(written) {
  return Math.abs(written - 0.75) < 0.02 || Math.abs(written - 0.375) < 0.02 || Math.abs(written - 0.1875) < 0.01;
}

// Rests for exactly `amount` of a beat (largest first). scale = 2/3 in a triplet.
function restTokens(amount, scale) {
  const steps = [
    [1, TF_SYM.restQuarter], [0.75, TF_SYM.restEighthDotted], [0.5, TF_SYM.restEighth],
    [0.375, TF_SYM.restSixteenthDotted], [0.25, TF_SYM.restSixteenth], [0.125, TF_SYM.restThirtysecond]
  ];
  const out = [];
  let left = amount / scale, written = 0;
  for (const [v, r] of steps) {
    while (left >= v - 0.02) {
      out.push(tok(TF_SYM.line), tok(r.c, r.v), tok(TF_SYM.line));
      left -= v; written += v;
    }
  }
  out.sum = written * scale;
  return out;
}

// A Tagwachtstreich beat, written with correct note values: the tuplet has 6
// (einfacher) or 5 (doppelter) slots of a 16th each. A main stroke followed by a
// Zweierli holds its own slot AND the Zweierli's, so it is an 8TH; a main
// stroke followed directly by another is a 16TH. Einfacher = 8th 16th 8th 16th
// (2+1+2+1 = 6), doppelter = 8th 16th 8th (2+1+2 = 5). The Zweierli sit inside
// the 8th's beam (beam-through glyph) and add no value. Beaming then follows
// the ordinary rule, the tuplet number goes under the middle. A Zweierli that
// ENDS the beat (doppelter) leads into the next beat's first stroke, so it is
// written after the group as a plain Zweierli.
function tagwachtTokens(tw) {
  const out = [];
  const slots = tw.slots.slice();
  let trailing = null;
  if (slots.length && slots[slots.length - 1].zw) trailing = slots.pop();
  // beam level of each main stroke: 1 = 8th (a Zweierli follows), 2 = 16th
  const mains = [];
  slots.forEach((sl, i) => { if (sl.main) mains.push({ i, hand: sl.main, level: (slots[i + 1] && slots[i + 1].zw) ? 1 : 2 }); });
  if (trailing && mains.length) mains[mains.length - 1].level = 1;
  const num = TF_SYM.tupletNumber[tw.tuplet];
  const numberAt = Math.floor(mains.length / 2); // under the middle main stroke
  mains.forEach((m, k) => {
    if (num && k === numberAt) out.push(tok(num.c, num.v));
    let role;
    if (k === mains.length - 1) role = 'quarter'; // closes the group
    else {
      const a = m.level, b = mains[k + 1].level;
      role = a <= b ? (a === 1 ? 'b8' : 'b16') : 'b16h';
    }
    out.push(tok(trommelfontNoteChar('plain', m.hand, role)));
    const next = slots[m.i + 1];
    if (next && next.zw) { const z = TF_SYM.zweierliInBeam8[next.zw]; out.push(tok(z.c, z.v)); }
  });
  if (trailing) out.push(tok(TF_SYM.zweierli[trailing.zw]));
  // value check: an 8th covers two tuplet slots, a 16th one
  out.sum = mains.reduce((t, m) => t + (m.level === 1 ? 2 : 1), 0) / tw.tuplet;
  return out;
}

// One quarter beat -> tokens. `entries` = [{ pos (0..1 inside the beat), item }],
// sorted. This is where the beaming rule lives.
function beatTokens(entries) {
  const out = [];
  let sum = 0;
  const finish = () => { out.sum = sum; return out; };
  if (!entries.length) {
    out.push(tok(TF_SYM.line), tok(TF_SYM.restQuarter.c, TF_SYM.restQuarter.v), tok(TF_SYM.line), tok(TF_SYM.line));
    sum = 1;
    return finish();
  }
  const tw = entries.find((e) => e.item.tagwacht);
  if (tw) return tagwachtTokens(tw.item.tagwacht);

  const k = entries.length;
  const pos = entries.map((e) => e.pos);
  // triplet beat: some onset sits on a third that is not also a 16th
  const triplet = pos.some((p) => p > NOTATION_EPS && Math.abs(p * 3 - Math.round(p * 3)) < 0.01 && Math.abs(p * 4 - Math.round(p * 4)) > 0.01);
  const scale = triplet ? 2 / 3 : 1;
  const pushAll = (toks) => { toks.forEach((t) => out.push(t)); sum += toks.sum || 0; };

  if (pos[0] > NOTATION_EPS) pushAll(restTokens(pos[0], scale));

  const gaps = pos.map((p, i) => (i + 1 < k ? pos[i + 1] : 1) - p);
  const written = gaps.map((g) => g / scale);
  const levels = entries.map((e, i) => (e.item.ruf ? 1 : writtenLevel(written[i])));
  const dotted = written.map((w, i) => !entries[i].item.ruf && levels[i] > 0 && isDottedWritten(w));
  const valueOf = (i) => LEVEL_VALUE[levels[i]] * (dotted[i] ? 1.5 : 1) * scale;
  // A quarter cannot sit in a beam (e.g. triplet quarter + 8th), and a lone note
  // has nothing to beam with: those beats are written note by note with flags.
  // The same goes for a beat in which a note inside the group would need a
  // stretch no single note can express (5/32, 7/32): beamed, it could not be
  // filled up with a rest, and the values would no longer add up.
  const beamed = k >= 2 && !levels.some((l, i) => l === 0 && !entries[i].item.ruf) &&
    !entries.some((e, i) => i < k - 1 && !e.item.ruf && gaps[i] - valueOf(i) > 0.02);
  let tripletMarked = false;

  entries.forEach((e, i) => {
    const it = e.item;
    const isLast = i === k - 1;
    if (triplet && !tripletMarked && (i === 1 || k === 1)) { out.push(tok(TF_SYM.triplet)); tripletMarked = true; }

    if (it.ruf) {
      // a roll written in its own time (Wirbel): it fills exactly its stretch
      const want = !isLast ? 'beam' : (it.ruf.small || (k === 1 && pos[0] > NOTATION_EPS) ? 'small' : 'plain');
      const c = trommelfontRufChar(it.ruf.hand, it.ruf.count, want);
      // the small forms are drawn before the cursor: give them a piece of line to sit on
      if (c && TF_RUF[it.ruf.hand][it.ruf.count].small === c) out.push(tok(TF_SYM.line));
      out.push(tok(c || '?'));
      sum += gaps[i];
      return;
    }

    if (it.attachedRuf) { // no value of its own
      const ar = it.attachedRuf;
      const inBeam = beamed && i > 0 && !ar.flam && TF_RUF_IN_BEAM[ar.hand] && TF_RUF_IN_BEAM[ar.hand][ar.count];
      if (inBeam) {
        // between two beamed notes: the Italic glyph lets the beam run through
        out.push(tok(inBeam, 'I'));
      } else {
        out.push(tok(TF_SYM.line));
        out.push(tok(trommelfontRufChar(ar.hand, ar.count, ar.flam ? 'flam' : 'small') || '?'));
      }
    }
    if (it.pre) out.push(tok(it.pre)); // Zweierli: no value of its own

    let role;
    if (!beamed) {
      role = levels[i] === 0 ? 'quarter' : levels[i] === 1 ? 'f8' : levels[i] === 2 ? 'f16' : 'f32';
    } else if (isLast) {
      role = 'quarter'; // the closer of a beamed group; its value is read from the beam
    } else {
      const a = levels[i], b = levels[i + 1];
      if (a <= b) role = a === 1 ? 'b8' : a === 2 ? 'b16' : a === 3 ? 'b32' : 'b64h';
      else role = a === 2 ? 'b16h' : a === 3 ? 'b32h' : 'b64h';
    }
    if (dotted[i]) out.push(tok(TF_SYM.dot[it.hand]));
    out.push(tok(trommelfontNoteChar(it.form || 'plain', it.hand, role)));
    sum += valueOf(i);

    // a stretch no single note can express (e.g. 5/32): fill it up with rests
    const rem = gaps[i] - valueOf(i);
    if (rem > 0.02 && (!beamed || isLast)) pushAll(restTokens(rem, scale));
  });

  // a lone note is much narrower than a full beamed beat — pad it a little
  if (k === 1 && !entries[0].item.ruf) { out.push(tok(TF_SYM.line)); out.push(tok(TF_SYM.line)); }
  return finish();
}

function mergeTokens(tokens) {
  const segs = [];
  tokens.forEach((t) => {
    const last = segs[segs.length - 1];
    if (last && last.v === t.v) last.text += t.c;
    else segs.push({ text: t.c, v: t.v });
  });
  return segs;
}

// Lays the items out into measures and quarter beats using the session's own
// tempo and meter (the metronome already fixed where every barline falls) and
// returns the finished line:
//   segments  [{ text, v }]  runs of one font face (R / B / I)
//   plain     the same characters as one string
//   notes     things worth telling the user (approximations made)
function buildNotationScore(quantized, idioms, grid, cfg) {
  const quarterSec = 60 / cfg.bpm;
  const built = buildNotationItems(quantized, idioms, quarterSec / 4);
  const beatsPerMeasure = Math.max(1, Math.round(grid.measureSec / quarterSec));
  const totalBeats = beatsPerMeasure * cfg.measures;

  const beats = [];
  for (let b = 0; b < totalBeats; b++) beats.push([]);
  built.items.forEach((it) => {
    const x = it.tagwacht ? it.tagwacht.beat : it.time / quarterSec;
    let b = Math.floor(x + NOTATION_EPS);
    let pos = Math.round((x - b) * 96) / 96;
    if (b < 0) { b = 0; pos = 0; }
    if (b >= totalBeats) { b = totalBeats - 1; pos = 0.9375; }
    beats[b].push({ pos, item: it });
  });

  // An Auftakt-Ruf whose Abschlag is the very first note stands BEFORE the first
  // barline: time signature, Ruf, barline, and the Takt begins with the Abschlag.
  let pickup = null;
  const firstEntry = beats[0][0];
  if (firstEntry && firstEntry.pos <= NOTATION_EPS && firstEntry.item.attachedRuf && firstEntry.item.attachedRuf.flam) {
    pickup = firstEntry.item.attachedRuf;
    firstEntry.item = Object.assign({}, firstEntry.item, { attachedRuf: null });
  }

  const tokens = [];
  const sig = TF_SYM.timeSig[cfg.numerator + '/' + cfg.denominator];
  if (pickup) {
    if (sig) tokens.push(tok(sig, 'I'));
    tokens.push(tok(TF_SYM.line));
    tokens.push(tok(trommelfontRufChar(pickup.hand, pickup.count, 'flam') || '?'));
    tokens.push(tok(TF_SYM.barline));
  } else {
    tokens.push(tok(TF_SYM.startBar));
    if (sig) tokens.push(tok(sig, 'I'));
  }
  tokens.push(tok(TF_SYM.line));
  for (let m = 0; m < cfg.measures; m++) {
    if (m > 0) { tokens.push(tok(TF_SYM.barline)); tokens.push(tok(TF_SYM.line)); }
    for (let b = 0; b < beatsPerMeasure; b++) {
      const bt = beatTokens(beats[m * beatsPerMeasure + b]);
      bt.forEach((t) => tokens.push(t));
      tokens.push(tok(TF_SYM.line));
      // note-value check: every beat must add up to one quarter
      if (Math.abs(bt.sum - 1) > 0.02) {
        built.notes.push('Bar ' + (m + 1) + ', beat ' + (b + 1) + ': the written values add up to ' + (Math.round(bt.sum * 1000) / 1000) + ' of a quarter \u2014 check this beat');
      }
    }
  }
  tokens.push(tok(TF_SYM.endBar));

  const segments = mergeTokens(tokens);
  return { segments, plain: segments.map((s) => s.text).join(''), notes: built.notes };
}

function buildTrommelfontString(score) { return score.plain; }

function escapeHtml(s) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// The line as HTML runs. Bold / Italic are real faces of the same family, so
// plain font-weight / font-style select them — on screen (css/fonts.css maps
// the family "2006Trommelfont" to the bundled files) and in Word (installed font).
function trommelfontHtml(score, fontSizeCss, extraCss) {
  const runs = score.segments.map((s) => {
    const style = s.v === 'B' ? 'font-weight:bold;' : s.v === 'I' ? 'font-style:italic;' : s.v === 'BI' ? 'font-weight:bold;font-style:italic;' : '';
    return '<span style="font-family:\'2006Trommelfont\';' + style + (extraCss || '') + '">' + escapeHtml(s.text) + '</span>';
  }).join('');
  return '<span style="font-family:\'2006Trommelfont\';font-size:' + (fontSizeCss || '20pt') + ';white-space:nowrap;' + (extraCss || '') + '">' + runs + '</span>';
}

function renderNotation(score) {
  const host = el('notationLine');
  if (host) host.innerHTML = trommelfontHtml(score, '72px');
  const notesEl = el('notationNotes');
  if (notesEl) notesEl.textContent = score.notes.join(' · ');
}
