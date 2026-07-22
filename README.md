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
│   ├── notation.js         Trommelfont character tables + real notation rendering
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
| 0 | **Schleppruf** | A flam-shaped opener (opposite hands, tight gap) flowing into a trailing roll of an **even** 2–8 strokes. Labeled by total count (flam-main + tail = always odd: 3er/5er/7er/9er-Ruf, never even). **Critically**: the roll body (main note through the second-to-last tail stroke — everything except the flam's grace note and the final Abschlag) must be a clean, all-doubles Wirbel shape. Merely *containing* a double isn't enough. |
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

### Confirmed Trommelfont character mapping (Regular, `2006T___.TTF`)

Decoded through direct back-and-forth confirmation, cross-checked against known rudiment stickings extracted verbatim from the thesis (Einerstreich, Paradiddle, and Double Paradiddle all decode correctly under this rule) — not guessed, not read off a rendered image.

**Hand rule**: which physical side of a QWERTZ keyboard the key sits on — not a fixed row, not a fixed pair of keys.

| Duration | Left | Right |
|---|---|---|
| Whole | `h` | `j` |
| Half | `g` | `k` |
| Quarter | `f` | `l` |
| 8th, isolated | `a` | `ö` |
| 16th, isolated | `s` | `ä` |
| 32nd, isolated | `d` | `$` |
| 8th, connected (only one state) | `z` | `u` |
| 16th, connected — boundary (first/last in run) | `t` | `i` |
| 16th, connected — middle of run | `r` | `o` |
| 32nd, connected — boundary | `e` | `p` |
| 32nd, connected — middle | `w` | `ü` |
| 64th, connected (only one state confirmed) | `q` | `¨` |

Rests (hand-neutral — a silence isn't played by either hand):

| Value | Character |
|---|---|
| Quarter rest | `„` |
| 8th rest | `*` |
| 16th rest | `(` |

Other confirmed: `@` = a dotted quarter note (3/8) — exact mechanism (standalone glyph vs. a dot-modifier combined with a base note) not yet confirmed. `[`, `]`, `{`, `}` = dashed lines (tempo/dynamics markers, not note durations).

**"Connected" and beam states, explained**: this font doesn't have one character per duration — durations that can beam together (8th/16th/32nd/64th) have *separate characters per position within a beamed run*. "Full bar" = the beam connects onward to the next note of the same value; "half bar" = it doesn't. A run of same-duration notes decodes as: first/last = **boundary** state, anything strictly between = **middle** state, a lone note with no same-duration neighbor = **isolated**. This is computed fresh per measure in `notation.js` (`computeBeamStates`), chaining only strictly-adjacent identical-duration notes — mixed-duration beam groups (e.g. an eighth sharing a beam with two sixteenths) aren't handled yet.

### What's real vs. still hand-drawn

| Element | Status |
|---|---|
| Plain notes (all durations, both hands, correct beam state) | **Real Trommelfont character** |
| Rests (quarter/8th/16th) | **Real Trommelfont character** (character confirmed; automatic placement into the score not yet built — see Known limitations) |
| A roll-figure's Abschlag (closing note) | **Real Trommelfont character** for its actual hand + duration |
| Tremolo slashes / slur decoration around a roll figure | Hand-drawn SVG (the actual Wirbel/Ruf glyphs aren't decoded yet) |
| Flam/drag grace notes | Hand-drawn SVG diamond + slash (Schleppstreich/Doublé's real special noteheads aren't decoded yet) |
| Dotted notes beyond `@` | Hand-drawn approximation (small dot mark next to the base-duration real character) |

## Known limitations / next-session priorities

1. **"There are still some issues with the decoding"** — the user flagged this at the end of the last session without specifying what. **Ask them directly what's wrong before changing the character table** — don't guess and re-break something that was already confirmed correct.
2. Dedicated Wirbel/Ruf glyphs not decoded — currently hand-drawn tremolo + slur standing in for them.
3. Schleppstreich/Doublé special noteheads not decoded.
4. Beam grouping only chains identical-duration adjacent notes; mixed-duration beam groups aren't handled.
5. No automatic rest insertion into the score yet — a gap between two notes currently just extends the *previous* note's duration rather than being split into an explicit note+rest at a beat boundary. The rest *characters* are confirmed and ready; the beat-alignment algorithm to decide where to place them isn't built.
6. Dotted-note glyphs beyond `@` (dotted half, dotted eighth, etc.) aren't confirmed.
7. Quantization of ordinary plain notes still snaps each independently; a phrase-level pass penalizing mid-bar subdivision switches (straight vs. triplet) is a reasonable refinement.
8. Bataflafla, Dreierstreich, Mühlenrad have neither detection rules nor notation.

## Sources

- **Trommelfont** (2006 release, the actual font files used here): `http://www.trommelfont.ch/trommelfont/2006Trommelfont.zip` — donationware, free to use, no redistribution of modified versions. Font family names inside the files: `2006Trommelfont` (Regular/Bold/Italic/BoldItalic), `2006TrommelfontTempi`, `2006TrommelfontSpecial` (Toms/Toms Bold).
- **"Baslertrommel-Rudiments und ihre Anwendung am Drumset"**, Daniel Rogger, Diplomarbeit (Musikhochschule Basel, August 2004) — the source for the Zündstoffschrift structural rules (§8.4, "Regeln der Zündstoffschrift") and the labeled rudiment character sequences used to cross-check the hand-decoding rule. Available at multiple document-mirror sites; search the title.
- The original **Tipp-Tabelle für Trommelfont 2013** (a Word-typing reference table showing which keyboard key produces which glyph, across all font variants and modifier states) — supplied at the start of this project. Note: if you're extracting text from that PDF, its text layer is garbled by font-substitution; it's more useful rasterized to images and read visually, or better, cross-referenced against the actual font files in `fonts/`.
