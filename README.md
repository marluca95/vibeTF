# Trommel Rhythm Capture

A tool for capturing traditional Swiss (Basel) drumming rhythms by tapping them on a keyboard, automatically recognizing named rudiments (Wirbel, Schleppruf, gebundener Ruf, 3erli, Doublé, drag, flam), and rendering the result as real Zündstoffschrift notation using the actual Trommelfont.

This document is the project memory: the rules, decisions, and open questions that accumulated over the build, pulled out of the tool's in-app footer into something actually readable. If you're picking this up fresh (including as an AI coding agent), read this whole file before touching the code.

## What this is, in one paragraph

Basel drumming (Baslertrommeln) is notated in **Zündstoffschrift**, a specialized single-line percussion notation system used by the STV/STPV (Schweizerischer Tambouren- und Pfeiferverband). Traditionally it's typeset in Word using **Trommelfont**, a custom TrueType font where ordinary keyboard characters map to drum-notation glyphs. This project captures a drummer's actual keystrokes (mapped to two hands via a keyboard), quantizes them to a tempo grid, recognizes the named rudiments hiding in the timing, and renders the result using the real font — reproducing genuine Zündstoffschrift rather than generic Western rhythm notation.

## Project structure

```
trommel-rhythm-capture/
├── index.html              entry point — links CSS, loads JS in dependency order
├── css/
│   ├── fonts.css           @font-face declarations, real TTF files (not base64)
│   └── styles.css          everything else (layout, colors, controls)
├── fonts/                  the actual 2006 Trommelfont TTF files (7 variants)
├── reference/              original source materials (Tipp-Tabelle PDF, font zip)
├── js/
│   ├── state.js            shared state, DOM refs, seeded taught examples
│   ├── capture-session.js  audio/metronome, keyboard capture, session lifecycle
│   ├── quantize-idioms.js  grid quantization + all rudiment-detection passes
│   ├── orchestrator.js     ties capture → quantize → idioms → render together
│   ├── render-timing.js    the raw-timing analysis visualization (SVG)
│   ├── notation.js         Trommelfont character tables + the single notation line (screen and Word copy)
│   ├── playback.js         audible playback of the quantized/recognized result
│   ├── teaching.js         "teach a figure" — labeled example templates
│   └── main.js             event listener wiring
└── README.md               this file
```

**No build step.** These are classic (non-module) scripts loaded via `<script src>` tags in dependency order; they share one top-level scope, the same way the original single-file prototype's one big IIFE did. Open `index.html` directly, or serve the folder with any static server.

## How capture works

- **Hand mapping**: `D`/`F` = left hand, `J`/`K` = right hand. Two keys per hand (not one) so a fast roll isn't capped by a single key's debounce/repeat rate — this is the same "trilling" trick used in rhythm games. Order within a hand doesn't matter.
- **Coalesce window**: a short debounce (default 5–12ms, tune to taste) absorbs accidental double-fires on one hand without discarding genuine fast cross-hand pairs (which only compare a channel against its *own* last stroke).
- **Metronome**: a precise Web Audio scheduler (not `setTimeout`) runs count-in and recording at a fixed tempo/meter. Recording start/end are computed once, analytically, from the scheduled count-in length — not from whenever the browser updates UI state.
- **Quantization**: each stroke snaps to the nearest grid point (straight or triplet), with a tolerance window (fraction of the smallest grid unit). Outside tolerance, a note is flagged `uncertain` rather than silently snapped.
- **Timing offset / calibration**: a signed ms offset shifts every captured stroke before anything else touches it, correcting a *systematic* lead or lag. A "measured bias" suggestion (average delta across confident notes) offers a one-click fix. This is deliberately separate from tolerance, which would blur real timing mistakes along with a personal bias.

## Idiom (rudiment) detection

Runs as a sequence of passes over raw, pre-quantization timing (the sub-grid timing that quantization would erase is exactly the signal that distinguishes these figures), in strict priority order:

| Pass | Figure | Rule |
|---|---|---|
| −1 | **Taught example** | Checked first, before any rule-based guess. Exact stroke count + exact hand pattern + tempo-normalized timing (inter-onset intervals as multiples of a 32nd note) within tolerance. No fuzzy length matching yet — one extra/missing stroke won't match. |
| −0.5 | **Tagwachtstreich** | Per quarter beat, from the stroke nearest the beat: sticking `X yy X Y xx Y` (8 strokes, eighth stroke still inside the beat) = einfacher; `X yy X Y xx` (7 strokes, the next stroke is the following beat) = doppelter. Sticking + overall span only, so spacing inside the figure may be uneven. Stored among `templateMatches` with a `tagwacht` payload. |
| 0 | **Flam-fronted Ruf** (regular Ruf **or** Schlepp + gebundener Ruf) | A flam-shaped opener (opposite hands, tight gap) flowing into a trailing roll. **The flam's main stroke decides which of two different figures this is** — a distinction a raw stroke count would wrongly conflate: (a) **main doubled** — its own hand repeats on the very next stroke — the flam flows into one *integrated* all-doubles roll and it's a **regular Ner-Ruf** (main + tail, always odd: **5er / 7er / 9er**). e.g. flam + `R,L,L,R,R,L,L,R` = a 9er-Ruf. (b) **main single** — its hand does *not* repeat — the flam is a **Schlepp** ornament on a lone stroke, and an independent **gebundener Ner-Ruf** follows from the next stroke. e.g. flam + `L,L,R,R,L,L,R` = **Schlepp + gebundener 7er-Ruf**. (The one difference from a regular Ruf: here the Schlepp is *not* part of the roll.) No rechts/links suffix: whether a gebundener Ruf is genuinely "handed" depends on length — a 5er-gebunden alternates and covers both hands, a 7er-gebunden is handed (rechts vs. links are two rudiments) — but for writing it up, `gebundener Ner-Ruf` is enough. Either way the roll body (everything except grace and Abschlag) must be a clean, all-doubles Wirbel — merely *containing* a double isn't enough. **There is no 3er-Ruf**: a Ruf is a clear Wirbel with two strokes per hand, so it needs a roll body of at least one full double *plus* the Abschlag (tail ≥ 4). Allowing a tail of 2 previously produced a bogus "3er-Ruf" and also stole the first four strokes of a genuine 5er-Ruf whose Abschlag detached. |
| 1 | **Gebundener Ruf / 3erli** | Any other short roll-speed run of 3–10 strokes that isn't flam-fronted. Exactly 3 strokes = "3erli" (a basic drilled unit, *not* a Ruf — needs just one double-stroke segment somewhere). 5/7/9 strokes = gebundener Ruf, needing the same strict all-doubles roll body as a Schleppruf, exempting only the final Abschlag. Longer runs get one more chance: a clean repeat of a 3-stroke unit (one hand single, other double) splits into multiple "3erli" instead of one blob (handles drilled exercises like "Grundlage 3er": R,L,L,R,L,L,...). This length range is fixed and deliberately independent of the Wirbel minimum below — tying them together was a real bug that made genuine 5-stroke Rufe fall through unrecognized. |
| 2 | **Wirbel** | Sustained fast runs — but **only** where every hand segment is a genuine double-stroke, all the way through. This is a hard rule, not tunable: a run with any single-hand hit must never be called Wirbel, regardless of speed/length. Continues through occasional timing wobble via hysteresis (stricter bound to start, looser to continue) — but the looser bound is capped below a 16th note's natural spacing on purpose, or a confirmed roll would bleed through a normal-speed transition into whatever follows. |
| 3 | **Drag** | 2+ tight grace notes before a main note (checked before flam, or a drag's leading grace gets orphaned by a pairwise flam match on its tail). |
| 4 | **Flam** | Single tight opposite-hand pair. A grace note is never grid-quantized — its timing is "just before the main note," not a metrically independent value. |
| — | **Doublé** | Exactly 2 strokes, same hand, roll-speed, isolated. Its own thing, not a call — not held to the odd-count rule. |

**Not yet handled**: Bataflafla, Dreierstreich, Mühlenrad — neither detection rules nor notation.

**Playback**: every roll-shaped figure (taught match, Wirbel, gebundener Ruf, 3erli, Doublé, Schleppruf tail) is chained forward from one grid-anchored point using the *real* gaps it was played with — never snapping each internal stroke to the grid independently, which would collapse a fast roll into simultaneous clicks. Grace notes chain *backward* from their main note the same way.

## Notation rendering

### Structural rules (from a 2004 diploma thesis, "Regeln der Zündstoffschrift" — see Sources)

1. **Single reference line**, not a 5-line staff. Right hand notated *above* the line, left hand *below* it.
2. **Grace-note rolls and Rufe never count toward the note value** — only the Abschlag's (closing stroke's) own duration sets the rhythm.
3. **"Gebunden" (bound) = a slur into the Abschlag.** Doubled grace notes *with* a slur are compressed/rushed toward the closing stroke. *Without* a slur, they're spaced evenly and played "open." This is the real distinction — not stroke count, which was an earlier, wrong guess.
4. Schleppstreich and Doublé apparently get **distinct special noteheads** rather than a generic slashed grace note. A Doublé's soft/piano stroke isn't notated as a separate note at all.

### Trommelfont character mapping (2006 fonts) — re-decoded 2026-12

**Source of truth: `js/notation.js`** (`TF_NOTES`, `TF_RUF`, `TF_SYM`) and the
full table in `reference/typing-table.md`. The mapping was read off the **actual
2006 font files in `fonts/`** — beam lengths and head positions measured from the
glyph outlines with fontTools, shapes checked on enlarged renders.

> **The 2013 Tipp-Tabelle PDF in `reference/` does not match these fonts.** Its
> key layout is for the 2013 release (e.g. it shows the quarter rest on `„`, the
> 8th rest on `*`, the 16th rest on `(`, a 15er on `Q`). In the 2006 fonts those
> keys draw other things. Use the PDF to understand *what kinds* of symbols
> exist, never to look up a key.

How the font works:

- Every note glyph is 420 units wide and carries its own piece of the reference
  line; left-hand heads sit below it, right-hand heads above.
- **A space has no line** and tears a hole in the staff. The spacer is `0` (a
  bare 140-unit piece of line). `'` is the barline, `°` / `` ` `` open and close.
- **Beams run from a stem to the right**, towards the next glyph. So a beamed
  group is typed with beam glyphs for every note except the last, which gets the
  **quarter character** (nothing to its right) — the expert's `orof`.
  The number of beams between two notes is that of the *longer* one; a shorter
  note in front of a longer one uses the "half beam" glyph (`t`/`i`, `e`/`p`:
  one beam more than its neighbour, as a stub). 8th + two 16ths R R L = `uof`;
  two 16ths + 8th R L R = `otl`.
- **Rests are spread over three faces**: quarter = Regular `"`, 8th = Bold `°`,
  dotted 8th = Bold `` ` ``, 16th = Italic `"`, 32nd = Italic `°`. They are
  zero-width, centred on the cursor, so they are typed between `0` spacers.
  Time signatures are Italic (`.` = 4/4, `,` = 3/4, `m` = 2/4 …).
- Bold and Italic are style-linked faces of the single family `2006Trommelfont`,
  so in Word they are simply bold / italic runs.
- Two ornamented note sets exist next to the plain one. Notes with a **small
  flag on top of the head** (number row) are the **Doublé** — confirmed by the
  expert: the glyph stands for a stroke followed a 16th later by a flam on the
  same hand; the whole pattern is written as that one note. Notes with a
  **tick above the head** (bottom letter row) are used for the Schlepp (flam);
  that half is still an assumption.
- **Rufe**: one glyph = the roll's first note (slashes on the stem) + count +
  slur to the Abschlag, which is typed as the next ordinary note. Counts in
  Regular: 5, 7, 9, 11, 13, 17. Each count comes in up to three forms: beamed
  towards the Abschlag, normal size without beam, and a small flagged form.
  **Auftakt-Ruf (expert):** a Ruf opened by a flam is an Auftakt-Ruf. It does
  not count towards the value of any Takt — the Takt starts with its Abschlag.
  It is written with the small glyph directly in front of the Abschlag and
  takes no time of its own; at the very start it stands before the first
  barline. The flam is part of the figure: the right Auftakt-5er with flam is
  `J`. No other count/hand has a flam variant in Regular (reported under the
  line when used). **Gebundene Rufe (expert)** do not count either: they fit
  into any longer stretch before their Abschlag (between a dotted 8th and the
  following 16th, between two 8ths). Strokes played during the end of the count-in are kept when
  they run without a break into the first beat, so a pickup can be recorded.

### The notation line (screen = Word)

`buildNotationScore` produces one continuous line as runs of `{text, face}`.
The page shows exactly that line in the real font, and **Copy line for Word**
puts the same runs on the clipboard as rich text. No spaces, no line breaks.

Per quarter beat (`beatTokens`): empty beat → quarter rest; a late first note →
the matching rest in front; one note → quarter (on the beat) or flagged note;
several → a beamed group closed by the quarter character. Dots (`<` left,
`>` right) and the triplet `3` (`\`) are zero-width and typed before their note.

**Note values are checked.** Every beat must add up to one quarter (a tuplet
to its slots). `beatTokens` / `tagwachtTokens` report the sum they wrote; the
app names any beat that does not add up under the line, and the harness sweeps
every possible onset pattern on the 16th, triplet and 32nd grids. Consequences:
leading gaps get exact rests (e.g. 3/16 = dotted 8th rest), a triplet quarter +
8th is written unbeamed, and a beat that would need an inexpressible value
inside a beam (5/32, 7/32) is written note by note with rests. Keep this true
when adding figures.

How the detected figures are written:

| Figure | Written as |
|---|---|
| flam | Schlepp (tick) form of the main note |
| drag (2+ graces) | Zweierli (`+` below / `?` above the line) + main note |
| 3erli | Zweierli + last stroke (approximation) |
| Doublé — a stroke, then a 16th later a flam on the same hand (R, l-R = right Doublé) | one flagged note at the flam's position; the earlier stroke and the grace are not written |
| flam-fronted Ner-Ruf = Auftakt-Ruf | small Ruf glyph (with flam where the font has one) hung in front of the Abschlag, no time of its own |
| gebundener Ner-Ruf | takes no value: small Ruf glyph squeezed in before its Abschlag. Inside a beamed group the Italic glyph with the beam running underneath (`r` `e` `t` left 5/7/9, `o` `p` `i` right) |
| Schlepp + gebundener Ruf | Schlepp note, Ruf glyph, Abschlag |
| einfacher Tagwachtstreich (`R ll R L rr L` in one beat, or mirrored) | sextuplet with correct values: a main stroke followed by a Zweierli is an **8th**, one followed directly by a main stroke a **16th** → 8th 16th 8th 16th (2+1+2+1 = 6). Zweierli inside the 8th's beam with the Bold beam-through glyph (`+` / `?`); Bold-Italic `e` = 6 underneath. R-start: `u[B:+]i[BI:e]z[B:?]f` |
| doppelter Tagwachtstreich (`R ll R L rr` then `L rr L R ll`) | two quintuplets, 8th 16th 8th each (2+1+2 = 5), Bold-Italic `o` = 5; the Zweierli closing a beat is written as a plain Zweierli leading into the next beat |
| Wirbel | Ruf glyph of its stroke count (nearest available count, reported under the line) |

## Known limitations / open questions

1. **To confirm with the expert** (each is one table entry in `notation.js`):
   tick-above-head = Schlepp (flag = Doublé is confirmed); how the left
   Auftakt-5er with flam is typed; how "gebunden" differs in writing; how a 3erli is really written.
2. Dotted 8th + 16th: the closing 16th cannot show its second-beam stub (the
   closer is a quarter glyph). No glyph for this was found in Regular.
3. Empty beats are written as quarter rests one by one (no half / whole rests),
   and a note is never held longer than its beat.
4. No 15er glyph and no count-less Wirbel glyph in 2006 Regular; a Wirbel uses
   the nearest count. The Italic face has slashed ("gestrichene") notes that
   could serve — not decoded yet.
5. Meters are laid out in quarter beats; x/8 meters are not grouped in threes.
6. Forgiveness built in: a Ruf's Abschlag may come late (up to a good 16th
   after the roll body) and still belongs to the Ruf; notes snapped onto the
   same grid point are merged (opposite hands = a wide flam, same hand = one
   note) instead of being written as 64ths. Bataflafla, Dreierstreich,
   Mühlenrad: no detection, no notation.
7. Quantization snaps each plain note independently (no phrase-level pass).
8. `font-lab.html` predates this decoding; its notes may be stale.

## Sources

- **Trommelfont** (2006 release, the actual font files used here): `http://www.trommelfont.ch/trommelfont/2006Trommelfont.zip` — donationware, free to use, no redistribution of modified versions. Font family names inside the files: `2006Trommelfont` (Regular/Bold/Italic/BoldItalic), `2006TrommelfontTempi`, `2006TrommelfontSpecial` (Toms/Toms Bold).
- **"Baslertrommel-Rudiments und ihre Anwendung am Drumset"**, Daniel Rogger, Diplomarbeit (Musikhochschule Basel, August 2004) — the source for the Zündstoffschrift structural rules (§8.4, "Regeln der Zündstoffschrift") and the labeled rudiment character sequences used to cross-check the hand-decoding rule. Available at multiple document-mirror sites; search the title.
- The original **Tipp-Tabelle für Trommelfont 2013** (a Word-typing reference table showing which keyboard key produces which glyph, across all font variants and modifier states) — supplied at the start of this project. Note: if you're extracting text from that PDF, its text layer is garbled by font-substitution; it's more useful rasterized to images and read visually, or better, cross-referenced against the actual font files in `fonts/`.
