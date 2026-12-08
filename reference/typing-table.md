# Trommelfont 2006 — typing table (decoded from the font files)

Which key draws what **in the 2006 fonts shipped in `fonts/`**. Read off the
glyph outlines (fontTools: advance widths, beam rectangles, head position
relative to the line) and enlarged renders — December 2026.

**The 2013 Tipp-Tabelle PDF next to this file has a different key layout** and
must not be used to look up keys for these fonts.

Status: ✅ measured / unambiguous · ❓ shape is certain, *meaning* needs the expert.

## Regular (`2006T___.TTF`)

### Plain notes ✅

| | whole | half | quarter | 8th flag | 16th flag | 32nd flag |
|---|---|---|---|---|---|---|
| left (below line) | `h` | `g` | `f` | `d` | `s` | `a` |
| right (above line) | `j` | `k` | `l` | `ö` | `ä` | `$` |

Beamed forms — beams run from the stem to the right, to the next glyph:

| | 1 beam | 2 beams | 1 beam + stub | 3 beams | 2 beams + stub | 3 beams + stub |
|---|---|---|---|---|---|---|
| left | `z` | `r` | `t` | `w` | `e` | `q` |
| right | `u` | `o` | `i` | `ü` | `p` | `¨` |

The last note of a group is typed with the **quarter** character. Examples:
`orof` (4×16th R L R L), `uf` (2×8th), `uof` (8th + 2×16th), `otl` (2×16th + 8th).

### Notes with a small flag on top of the head ✅ = Doublé

Confirmed by the expert: one glyph = a stroke followed a 16th later by a flam on
the same hand (R, then l-R = right Doublé). The earlier stroke and the grace are
not written separately.

| | whole | half | quarter | 8th flag | 1 beam | 2 beams | 1 beam + stub | 2 beams + stub |
|---|---|---|---|---|---|---|---|---|
| left | `%` | `ç` | `5` | `)` | `4` | `2` | `3` | `*` |
| right | `&` | `/` | `6` | `=` | `7` | `9` | `8` | `(` |

### Notes with a tick above the head ❓ (used as: Schlepp / flam)

| | half | quarter | 8th flag | 16th flag | 1 beam | 2 beams | 1 beam + stub | 3 beams |
|---|---|---|---|---|---|---|---|---|
| left | `b` | `v` | `C` | `X` | `c` | `x` | `Y` | `y` |
| right | `n` | `m` | `;` | `:` | `,` | `.` | `_` | soft hyphen (U+00AD) |

**Question for the expert:** is the tick form the Schlepp?

### Rufe ✅ shapes, ❓ naming

Glyph = first note of the roll (slashes on the stem) + count + slur towards the
Abschlag. Note value matches the count (5 = 8th, 7 = dotted 8th, 9 = quarter,
11 = 16th + quarter, 13 = dotted quarter, 17 = half).

| count | left: normal, beamed | left: normal | left: small, flagged | right: normal, beamed | right: normal | right: small, flagged |
|---|---|---|---|---|---|---|
| 5 | `Z` | `T` | `G` | `U` | `I` | `K` · **`J` = with flam tick: the Auftakt-5er rechts** |
| 7 | `R` | — | `F` | `O` | — | `L` |
| 9 | — | `E` | `D` | — | `P` | `é` |
| 11 | — | — | `S` | — | — | `à` |
| 13 | — | `W` | `A` | — | `è` | `£` |
| 17 | — | `Q` | — | — | `!` | — |

Expert: a flam-fronted Ruf is an **Auftakt-Ruf** — written with the small form
in front of its Abschlag, not counted in any Takt. Only `J` carries the flam.
**Question for the expert:** how is the *left* Auftakt-5er with flam typed, and
how is a gebundener Ruf written differently? There is no 15er here.

### Grace groups, rests, marks ✅

| key | draws |
|---|---|
| `+` / `?` | Zweierli (two small beamed grace notes) below / above the line |
| `V` / `M` | the same with a slur |
| `"` | quarter rest (zero width, centred on the cursor) |
| `@` | dotted quarter rest (zero width) |
| `#` / `¬` | block rest with dot, hanging below / sitting on the line |
| `<` / `>` | dot for a left / right note (zero width, type before the note) |
| `\` | triplet "3" under the line (zero width) |
| `0` | piece of reference line, 140 units — **the spacer** (a space has no line) |
| `1` / `≥` | spacer that also continues one / two beams |
| `'` (also `±`) | barline |
| `H` (also `¥`) | barline stroke only, zero width |
| `°` / `` ` `` | opening / closing double bar |
| `§` / `^` | repeat start / repeat end |
| `|` / `¢` | double accent mark below-ish / above (zero width) |
| `[` `]` `{` `}` `~` `¦` | dashed lines above the staff (tempo / dynamics) |
| `B` `N` `c`… | see tick table above |

## Bold (`2006TB__.TTF`)

All notes and Rufe again **with an accent (^)**; Ruf counts shift (e.g. `ü` 15er,
`¨` / `A` / `£` 17er). Different from Regular:

| key | draws |
|---|---|
| `°` | **8th rest** (zero width) |
| `` ` `` | **dotted 8th rest** (zero width) |
| `"` / `@` | block rest sitting on / hanging from the line (half / whole) |
| `+` / `?` | Zweierli with one beam continuing underneath |
| `#` / `¢` | single small grace flag (zero width) |

## Italic (`2006TI__.TTF`)

| key | draws |
|---|---|
| `"` | **16th rest** (zero width) |
| `°` | **32nd rest** (zero width) |
| `@`, `` ` `` | dotted 16th rest |
| `.` `,` `m` `n` | time signatures 4/4, 3/4, 2/4, 1/4 |
| `b` `v` `c` `x` `y` `<` `>` `\` | 2/8, 3/8, 5/8, 6/8, 7/8, 9/8, 12/8, 15/16 |
| `C` `_` `)` `=` `7`-row | 4/8, 6/4, 14/16, 9/16, 5/16, 7/16 |
| `a`–`ö`, `$` | dynamics (pp, mp, ff, f, mf, p …) |
| `Q`–`!` | small slashed ("gestrichene") notes — not decoded |
| `r` `e` `t` / `o` `p` `i` | small Ruf 5 / 7 / 9, left / right, **with an 8th beam running underneath** — for a gebundener Ruf inside a beamed group ✅ |
| `4` / `7` | normal-size 5er left / right with two beams; `5` / `6` the same with a tick, no beam |
| `q` `w` `ü` `¨`, `A`–`£` | further Ruf variants — not decoded |

Also Italic: `+` / `?` = Zweierli below / above the line **with two beams running
underneath** (Bold `+` / `?`: one beam) — for a Zweierli inside a beamed group.

## Bold-Italic (`2006TBI_.TTF`) — partly

| key | draws |
|---|---|
| `t` `i` `r` `o` `e` `p` `w` `ü` `q` | tuplet numbers 2, 3, 4, 5, 6, 7, 8, 9, 10 under the line (zero width) |
| `T` `I` `R` `O` `E` `P` `W` `è` `Q` `!` | the same numbers with a bracket (2, 3, 4, 5, 6, 7, 8, 9, 10, 11) |
| `Z` / `U` | single small grace note below / above the line with a beam underneath |

## Not looked at yet

The rest of Bold-Italic, Tempi, and the two Special/Toms faces.
