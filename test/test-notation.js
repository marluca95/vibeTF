// JSC harness for the Trommelfont line builder.
//   jsc test/test-notation.js -- js/quantize-idioms.js js/notation.js
// Asserts on the exact characters (and font face) produced — never on pixels.
load(arguments[0]);
load(arguments[1]);

var pass = 0, fail = 0;
function eq(name, got, want) {
  var ok = JSON.stringify(got) === JSON.stringify(want);
  var pad = name; while (pad.length < 52) pad += ' ';
  print((ok ? '  ok  ' : ' FAIL ') + pad + ' => ' + JSON.stringify(got));
  if (ok) pass++; else { fail++; print('        wanted ' + JSON.stringify(want)); }
}

// ---- one beat: hands + positions inside the beat -> characters ----
// faces other than Regular are shown as [B:x] / [I:x]
function show(tokens) {
  return tokens.map(function (t) { return t.v === 'R' ? t.c : '[' + t.v + ':' + t.c + ']'; }).join('');
}
function beat(hands, positions, forms) {
  var entries = hands.split('').map(function (h, i) {
    return { pos: positions[i], item: { hand: h, form: forms ? forms[i] : 'plain' } };
  });
  return show(beatTokens(entries));
}

// THE GROUND TRUTH from the expert: four 16ths R L R L in one beat = "orof"
eq('four 16ths R L R L', beat('RLRL', [0, 0.25, 0.5, 0.75]), 'orof');
eq('four 16ths all left', beat('LLLL', [0, 0.25, 0.5, 0.75]), 'rrrf');
eq('four 16ths all right', beat('RRRR', [0, 0.25, 0.5, 0.75]), 'oool');
eq('two 8ths R L', beat('RL', [0, 0.5]), 'uf');
eq('two 8ths L R', beat('LR', [0, 0.5]), 'zl');
// mixed groups: the beam count follows the shorter of the two neighbours
eq('8th + two 16ths (R R L)', beat('RRL', [0, 0.5, 0.75]), 'uof');
// 16th followed by an 8th: one full beam + a 16th stub = the "half beam" glyph
eq('two 16ths + 8th (R L R)', beat('RLR', [0, 0.25, 0.5]), 'otl');
eq('16th 8th 16th (L R L)', beat('LRL', [0, 0.25, 0.75]), 'tuf');
eq('dotted 8th + 16th (R L)', beat('RL', [0, 0.75]), '>uf');
eq('eight 32nds R L..', beat('RLRLRLRL', [0, .125, .25, .375, .5, .625, .75, .875]), '\u00fcw\u00fcw\u00fcw\u00fcf');
eq('8th triplet R L R (3 under the middle)', beat('RLR', [0, 1 / 3, 2 / 3]), 'u\\zl');
// single notes
eq('quarter on the beat, left', beat('L', [0]), 'f00');
eq('quarter on the beat, right', beat('R', [0]), 'l00');
eq('lone off-beat 8th: 8th rest (Bold) + flag', beat('R', [0.5]), '0[B:\u00b0]0\u00f600');
eq('lone last 16th: dotted 8th rest + 16th flag', beat('L', [0.75]), '0[B:`]0s00');
eq('16th rest (Italic) then three 16ths', beat('LRL', [0.25, 0.5, 0.75]), '0[I:"]0rof');
eq('empty beat = quarter rest', show(beatTokens([])), '0"00');
// ornamented forms keep the same beam roles
// flag on top = Double (expert-confirmed), tick = Schlepp
eq('Double quarter L / R', [beat('L', [0], ['double']), beat('R', [0], ['double'])], ['500', '600']);
eq('Double inside 16ths', beat('RLRL', [0, 0.25, 0.5, 0.75], ['double', 'plain', 'plain', 'plain']), '9rof');
eq('Schlepp quarter L / R', [beat('L', [0], ['schlepp']), beat('R', [0], ['schlepp'])], ['v00', 'm00']);

// ---- whole pipeline: strokes -> quantize -> idioms -> line ----
var BPM = 92, quarterSec = 60 / BPM, u = quarterSec / 8; // u = one 32nd
var cfg = { bpm: BPM, numerator: 4, denominator: 4, measures: 1, gridDivision: 16, includeTriplets: false,
            rollFactor: 1.4, rollMinStrokes: 5, flamMaxGapMs: 55, templateTolerance: 0.45 };
function line(strokeList, measures) {
  var c = {}; for (var k in cfg) c[k] = cfg[k];
  c.measures = measures || 1;
  var strokes = strokeList.map(function (s) { return { channel: s[0], tRel: s[1] * u }; });
  var grid = buildGrid(c);
  var q = quantizeStrokes(strokes, grid, 0.5);
  var idioms = detectIdioms(strokes, c, quarterSec, []);
  return buildNotationScore(q, idioms, grid, c);
}
function faces(score) {
  return score.segments.map(function (s) { return s.v === 'R' ? s.text : '[' + s.v + ':' + s.text + ']'; }).join('');
}

// four quarters R L R L: start bar, 4/4 (Italic "."), notes, end bar — no spaces
var s1 = line([['R', 0], ['L', 8], ['R', 16], ['L', 24]]);
eq('4 quarters', faces(s1), '\u00b0[I:.]0l000f000l000f000`');
eq('line contains no space', s1.plain.indexOf(' '), -1);

// 16ths in beat 1, then quarters; second (empty) bar gets rests and a barline
var s2 = line([['R', 0], ['L', 2], ['R', 4], ['L', 6], ['R', 8], ['L', 16], ['R', 24]], 2);
eq('16ths + quarters, 2 bars', faces(s2), "\u00b0[I:.]0orof0l000f000l000'00\"0000\"0000\"0000\"000`");

// flam (L grace, R main) on beat 1 -> Schlepp form of the right quarter
var s3 = line([['L', -0.15], ['R', 0], ['L', 8], ['R', 16], ['L', 24]]);
eq('flam -> Schlepp note', faces(s3), '\u00b0[I:.]0m000f000l000f000`');

// gebundener 5er-Ruf R R L L + Abschlag R, roll on beat 1, Abschlag on the "and"
var s4 = line([['R', 0], ['R', 1], ['L', 2], ['L', 3], ['R', 4], ['L', 8], ['R', 16], ['L', 24]]);
eq('gebundener 5er with nothing before it: rest, small glyph, Abschlag', faces(s4), '\u00b0[I:.]00[B:\u00b0]00K\u00f6000f000l000f000`');

// gebundener 9er: roll fills beat 1, Abschlag on beat 2
var s5 = line([['L', 0], ['L', 1], ['R', 2], ['R', 3], ['L', 4], ['L', 5], ['R', 6], ['R', 7], ['L', 8], ['R', 16], ['L', 24]]);
eq('gebundener 9er: takes no beat, hangs before its Abschlag', faces(s5), '\u00b0[I:.]00"0000Df000l000f000`');

// Double (expert rule): a stroke, then a 16th later a flam on the SAME hand.
// R on 1; L on the last 16th; flam r-L on beat 2  ->  one flagged L on beat 2.
var s6 = line([['R', 0], ['L', 6], ['R', 7.75], ['L', 8], ['R', 16], ['L', 24]]);
eq('stroke + same-hand flam a 16th later -> Double', faces(s6), '\u00b0[I:.]0l0005000l000f000`');
// right Double inside one beat: L on 1, R on the 3rd 16th, flam l-R on the 4th
var s7 = line([['L', 0], ['R', 4], ['L', 5.75], ['R', 6], ['L', 8], ['R', 16], ['L', 24]]);
eq('right Double closing a beat', faces(s7), '\u00b0[I:.]0<z60f000l000f000`');
// two plain same-hand 16ths WITHOUT a flam stay two notes
var s8 = line([['R', 0], ['L', 6], ['L', 8], ['R', 16], ['L', 24]]);
eq('same hand twice, no flam: two notes', faces(s8), '\u00b0[I:.]0>uf0f000l000f000`');
// a flam after a stroke of the OTHER hand stays a flam
var s9 = line([['R', 0], ['R', 6], ['R', 7.75], ['L', 8], ['R', 16], ['L', 24]]);
eq('other-hand stroke + flam: stays a flam', faces(s9).indexOf('v') >= 0 && faces(s9).indexOf('5') < 0, true);

// Auftakt 5er-Ruf (expert): flam + R R L L played before bar 1, Abschlag R on
// beat 1. Written before the first barline with the flam glyph; the Takt
// starts with the Abschlag and is not shortened by the Ruf.
var s10 = line([['L', -4.3], ['R', -4], ['R', -3], ['L', -2], ['L', -1], ['R', 0], ['L', 8], ['R', 16], ['L', 24]]);
eq('Auftakt 5er before the first barline', faces(s10), "[I:.]0J'0l000f000l000f000`");
// the same figure in the middle: hangs in front of its Abschlag, takes no time
var s11 = line([['R', 0], ['L', 8], ['L', 11.7], ['R', 12], ['R', 13], ['L', 14], ['L', 15], ['R', 16], ['L', 24]]);
eq('Auftakt 5er mid-line: in front of the Abschlag', faces(s11), '\u00b0[I:.]0l000f0000Jl000f000`');

// Gebundener Ruf (expert): takes no value, is squeezed in before its Abschlag.
// between two 8ths: R on 1, L L R R rushed, Abschlag L on the "and"
var s12 = line([['R', 0], ['L', 1.6], ['L', 2.2], ['R', 2.8], ['R', 3.4], ['L', 4], ['R', 8], ['L', 16], ['R', 24]]);
eq('gebundener 5er between two 8ths', faces(s12), '\u00b0[I:.]0u[I:r]f0l000f000l000`');
// between a dotted 8th and the following 16th
var s13 = line([['R', 0], ['L', 3.6], ['L', 4.2], ['R', 4.8], ['R', 5.4], ['L', 6], ['R', 8], ['L', 16], ['R', 24]]);
eq('gebundener 5er between dotted 8th and 16th', faces(s13), '\u00b0[I:.]0>u[I:r]f0l000f000l000`');

// Forgiving: a flam played too wide to be detected (70 ms) still lands on one
// grid point -> written as a flam, never as 64ths
var s14 = line([['L', -0.86], ['R', 0], ['L', 8], ['R', 16], ['L', 24]]);
eq('wide flam -> flam, not 64ths', faces(s14), '\u00b0[I:.]0m000f000l000f000`');
// Forgiving: gebundener 5er between two 8ths with a late Abschlag and uneven roll
var s15 = line([['R', 0], ['L', 1.6], ['L', 2.1], ['R', 2.6], ['R', 3.0], ['L', 4.95], ['R', 8], ['L', 16], ['R', 24]]);
eq('sloppy gebundener 5er still one Ruf', faces(s15), '\u00b0[I:.]0u[I:r]f0l000f000l000`');

// Tagwachtstreiche (expert). Times in 32nds: one beat = 8.
function tEinfach(b) { var s = 8 / 6; return [['R', b], ['L', b + s], ['L', b + 1.5 * s], ['R', b + 2 * s], ['L', b + 3 * s], ['R', b + 4 * s], ['R', b + 4.5 * s], ['L', b + 5 * s]]; }
function tDoppelt(b, X) { var Y = X === 'R' ? 'L' : 'R', s = 8 / 5; return [[X, b], [Y, b + s], [Y, b + 1.5 * s], [X, b + 2 * s], [Y, b + 3 * s], [X, b + 4 * s], [X, b + 4.5 * s]]; }
// einfacher: R ll R L rr L as a sextuplet with correct values: 8th 16th 8th 16th
// (a main stroke followed by a Zweierli is an 8th), 6 under the group
var s16 = line(tEinfach(0).concat([['R', 8], ['L', 16], ['R', 24]]));
eq('einfacher Tagwachtstreich', faces(s16), '\u00b0[I:.]0u[B:+]i[BI:e]z[B:?]f0l000f000l000`');
// doppelter: R ll R L (rr) | L rr L R (ll) as two quintuplets, 8th 16th 8th; the closing
// Zweierli of each beat leads into the next beat
var s17 = line(tDoppelt(0, 'R').concat(tDoppelt(8, 'L')).concat([['R', 16], ['L', 24]]));
eq('doppelter Tagwachtstreich, one cycle', faces(s17), '\u00b0[I:.]0u[B:+][BI:o]if?0z[B:?][BI:o]tl+0l000f000`');

// ---- NOTE VALUES: every beat must add up to exactly one quarter ----
// Exhaustive: every possible set of onsets inside a beat, on each grid.
function valueSweep(name, grid) {
  var bad = [], n = grid.length, total = 0;
  for (var mask = 0; mask < (1 << n); mask++) {
    var entries = [];
    for (var b = 0; b < n; b++) if (mask & (1 << b)) entries.push({ pos: grid[b], item: { hand: entries.length % 2 ? 'L' : 'R', form: 'plain' } });
    var t = beatTokens(entries);
    total++;
    if (!(Math.abs(t.sum - 1) < 0.001)) bad.push(entries.map(function (e) { return Math.round(e.pos * 1000) / 1000; }).join(',') + ' => ' + show(t) + ' = ' + t.sum);
  }
  eq(name + ': all ' + total + ' patterns add up', bad.slice(0, 6), []);
}
valueSweep('16th grid', [0, 0.25, 0.5, 0.75]);
valueSweep('triplet grid', [0, 1 / 3, 2 / 3]);
valueSweep('32nd grid', [0, .125, .25, .375, .5, .625, .75, .875]);
// and every whole line built above must have reported no bad beat
var allScores = [s1, s2, s3, s4, s5, s6, s7, s8, s9, s10, s11, s12, s13, s14, s15, s16, s17];
eq('no line reports a beat that does not add up',
   allScores.map(function (sc) { return sc.notes.filter(function (x) { return /add up/.test(x); }); }).filter(function (a) { return a.length; }), []);

print('');
print(pass + ' passed, ' + fail + ' failed');
