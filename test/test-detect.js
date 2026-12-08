// JSC harness for detectIdioms. Run with:
//   jsc test-detect.js -- /abs/path/to/js/quantize-idioms.js
// Loads the real source (top-level function declarations become global) and
// asserts on structured idiom output. No DOM / browser needed.
var SRC = arguments[0];
load(SRC);

var BPM = 92;
var quarterSec = 60 / BPM;
var rollUnit = quarterSec / 8; // 32nd
var cfg = { bpm: BPM, rollFactor: 1.4, rollMinStrokes: 5, flamMaxGapMs: 55, templateTolerance: 0.45 };

function strokes(sticking, gapUnits, startAt) {
  if (startAt === undefined) startAt = 0.5;
  var out = [], t = startAt;
  for (var k = 0; k < sticking.length; k++) {
    out.push({ channel: sticking[k] === 'L' ? 'L' : 'R', tRel: t });
    if (k < gapUnits.length) t += gapUnits[k] * rollUnit;
  }
  return out;
}

function summarize(idioms) {
  var parts = [];
  idioms.templateMatches.forEach(function (g) { parts.push('taught:' + g.label); });
  idioms.rufGroups.forEach(function (g) { parts.push('Ruf:' + g.kind); });
  idioms.rollGroups.forEach(function (g) { parts.push('Wirbel(' + g.indices.length + ')'); });
  idioms.boundRufGroups.forEach(function (g) { parts.push(g.kind); });
  idioms.graceGroups.filter(function (g) { return g.kind === 'flam' || g.kind === 'drag'; }).forEach(function (g) { parts.push(g.kind); });
  return parts.join(', ') || '(none)';
}

var pass = 0, fail = 0;
function check(name, sticking, gaps, expect, forbid) {
  forbid = forbid || [];
  var idioms = detectIdioms(strokes(sticking, gaps), cfg, quarterSec, []);
  var summary = summarize(idioms);
  var ok = true, i;
  for (i = 0; i < expect.length; i++) if (summary.indexOf(expect[i]) < 0) ok = false;
  for (i = 0; i < forbid.length; i++) if (summary.indexOf(forbid[i]) >= 0) ok = false;
  var pad = name; while (pad.length < 38) pad += ' ';
  print((ok ? '  ok  ' : ' FAIL ') + pad + ' => ' + summary);
  if (ok) pass++; else { fail++; print('        expected all of ' + JSON.stringify(expect) + (forbid.length ? ' and none of ' + JSON.stringify(forbid) : '')); }
}

print('--- Ruf / 3er detection ---');
check('gebundener 5er-Ruf (LLRRL)', 'LLRRL', [1.1, 1.1, 1.1, 1.1], ['gebundener 5er-Ruf'], ['3er-Ruf']);
check('Schlepp 5er-Ruf (LRRLLR)', 'LRRLLR', [0.4, 1.1, 1.1, 1.1, 1.1], ['5er-Ruf'], ['3er-Ruf']);
check('Schlepp 7er-Ruf', 'LRRLLRRL', [0.4, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1], ['7er-Ruf'], ['3er-Ruf']);
check('flam + short tail (no 3er-Ruf!)', 'LRRR', [0.4, 1.1, 1.1], [], ['3er-Ruf']);
check('5er-Ruf, late Abschlag', 'LRRLLR', [0.4, 1.1, 1.1, 1.1, 2.0], ['5er-Ruf'], ['3er-Ruf', '3erli']);
check('gebundener 5er, late Abschlag', 'LLRRL', [1.1, 1.1, 1.1, 2.3], ['gebundener 5er-Ruf'], ['3erli']);
check('gebundener 7er, late Abschlag', 'RRLLRRL', [1.0, 1.2, 0.9, 1.3, 1.0, 2.4], ['gebundener 7er-Ruf'], ['3erli']);
check('Schlepp + geb. 5er, late Abschlag', 'LRLLRRL', [0.4, 1.1, 1.1, 1.1, 1.1, 2.2], ['Schlepp + gebundener 5er-Ruf'], []);
check('roll body, next note far away: no Ruf', 'LLRRL', [1.1, 1.1, 1.1, 4.0], [], ['5er-Ruf']);
check('3erli (RLL)', 'RLL', [1.1, 1.1], ['3erli'], ['Ruf']);

print('\n--- Schlepp+gebundener vs regular Ruf (user examples) ---');
// LR(flam) + llrrllr : flam main R is a SINGLE (next is L) -> Schlepp + gebundener 7er-Ruf rechts
check('LR + llrrllr', 'LRLLRRLLR', [0.4, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1],
      ['Schlepp + gebundener 7er-Ruf'], ['9er-Ruf', 'rechts', 'links']);
// LR(flam) + RLLRRLLR : flam main R is DOUBLED (next is R) -> one integrated 9er-Ruf
check('LR + RLLRRLLR', 'LRRLLRRLLR', [0.4, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1, 1.1],
      ['9er-Ruf'], ['Schlepp']);

print('\n--- Tagwachtstreiche ---');
// times in beats; helper builds strokes directly
function tw(name, list, expectLabels) {
  var st = list.map(function (x) { return { channel: x[0], tRel: x[1] * quarterSec }; });
  var got = detectIdioms(st, cfg, quarterSec, []).templateMatches.map(function (g) { return g.label + '@' + g.tagwacht.beat; });
  var ok = JSON.stringify(got) === JSON.stringify(expectLabels);
  print((ok ? '  ok  ' : ' FAIL ') + name + ' => ' + JSON.stringify(got));
  if (ok) pass++; else { fail++; print('        wanted ' + JSON.stringify(expectLabels)); }
}
function einfach(b, j) { j = j || 0; var s = 1 / 6; return [['R', b + j], ['L', b + s], ['L', b + s * 1.5], ['R', b + 2 * s + j], ['L', b + 3 * s], ['R', b + 4 * s - j], ['R', b + 4.5 * s], ['L', b + 5 * s + j]]; }
function doppelt(b, X, j) { j = j || 0; var Y = X === 'R' ? 'L' : 'R', s = 1 / 5; return [[X, b + j], [Y, b + s], [Y, b + s * 1.5], [X, b + 2 * s - j], [Y, b + 3 * s + j], [X, b + 4 * s], [X, b + 4.5 * s]]; }
tw('einfacher x2, then a quarter', einfach(0).concat(einfach(1)).concat([['R', 2]]), ['einfacher Tagwachtstreich@0', 'einfacher Tagwachtstreich@1']);
tw('einfacher, uneven', einfach(0, 0.03).concat([['R', 1]]), ['einfacher Tagwachtstreich@0']);
tw('doppelter cycle (R then L)', doppelt(0, 'R').concat(doppelt(1, 'L')).concat([['R', 2]]), ['doppelter Tagwachtstreich@0', 'doppelter Tagwachtstreich@1']);
tw('doppelter, uneven', doppelt(0, 'R', 0.03).concat(doppelt(1, 'L', -0.02)).concat([['R', 2]]), ['doppelter Tagwachtstreich@0', 'doppelter Tagwachtstreich@1']);
tw('plain 16ths are not a Tagwachtstreich', [['R', 0], ['L', 0.25], ['R', 0.5], ['L', 0.75], ['R', 1]], []);

print('');
print(pass + ' passed, ' + fail + ' failed');
