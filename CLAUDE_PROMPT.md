Paste everything below this line as your first message to Claude Code in this project.

---

You're picking up an existing project: a browser tool that captures traditional Swiss Basel drumming rhythms via keyboard input, recognizes named rudiments in the timing, and renders the result as real Zündstoffschrift notation using the actual Trommelfont. It's a working prototype built over a long iterative session with a domain expert (a real Tambour/drummer), not a spec written up front — the rules encoded in the code came from back-and-forth correction, not documentation that existed beforehand.

**Read `README.md` in full before touching any code.** It's the memory of that whole session: the notation rules, the confirmed Trommelfont character-to-meaning mapping, the rudiment-detection logic and why each rule exists, and a "known limitations" list of exactly what's real vs. still a placeholder. Skipping it means re-deriving things that were already hard-won, or worse, silently reverting a fix.

## The most important thing to internalize

Almost every rule in this codebase exists because an earlier guess was wrong and got corrected by someone who actually knows this notation system. The pattern that worked was: **propose something concrete, test it against verifiable data where possible (synthetic test harnesses in Node, cross-checking against known rudiment names), and when something is genuinely uncertain, say so explicitly and ask — rather than presenting a guess with confidence.** A few specific failures worth knowing about so you don't repeat them:

- Early on, the notation was built as generic Western rhythm notation with rules loosely inspired by descriptions, and it visibly wasn't Zündstoffschrift at all — dressing up a guess in confident language didn't make it correct.
- A "gebundener Ruf" example was misread from a repeating drilled exercise by chunking it at the wrong boundary (`RLLRR` instead of the correct `LLRRL`) — this wasn't caught until the user stated a general rule ("it is only a Ruf when it is a clear Wirbel with two strokes per hand") that the wrong reading contradicted.
- Bounding-box analysis of the font's glyph geometry was tried as a way to determine hand assignment (right hand above a reference line, left below) automatically. It came back inconclusive — every glyph sits flush at baseline, meaning hand isn't encoded as simple vertical offset in the glyph data. Rendering characters and eyeballing stem direction was tried next and was explicitly rejected as unreliable by the user, correctly — an LLM describing pixels it can't actually verify is exactly the failure mode to avoid. What actually worked was decoding character sequences as *text* (comparing known rudiment sticking patterns like the Paradiddle against the literal characters used for them), which is exact and verifiable rather than a visual judgment call.

**If you're an LLM-based agent**: you likely cannot reliably read fine pixel-level detail from rendered font previews or screenshots either. Prefer programmatic verification (character/string comparison against known-correct sequences, Node test harnesses that assert on structured output) over visual inspection when deciding whether a notation change is correct. When something can only be confirmed visually and you're not confident, say that plainly and ask, the same way this session's transcript shows working — don't produce a plausible-sounding guess.

## Current state, briefly

- Capture, quantization, and rudiment detection (Wirbel, Schleppruf, gebundener Ruf, 3erli, Doublé, drag, flam) are solid and tested — see README's "Idiom detection" table.
- Plain notes and rests render as the **real Trommelfont TTF characters** (not redrawn shapes), correctly chosen by hand, duration, and beam position within a run. This was verified with a Node test harness (feed synthetic capture data through the pipeline, assert the exact characters produced match the confirmed table) — that harness pattern is worth reusing for any future character-table changes.
- Roll figures (Wirbel, Rufe, etc.) still render with a **hand-drawn placeholder** (tremolo slashes + slur) around a real note character for the Abschlag — the dedicated roll/Ruf glyphs in the font aren't decoded yet.
- **The user's exact last words before ending the session**: "very good start. there are still some issues with the decoding." No specifics were given. **Your first substantive task should be asking what those issues are** — don't guess which part of the character table might be wrong and start changing things speculatively.

## How the character decoding process actually worked (reuse this)

The user does not want to type out and annotate every character individually — that request was made explicitly and should be respected. What worked instead:

1. Extract known-labeled rudiment examples (verbatim Trommelfont character sequences with their real names, e.g. from the diploma thesis referenced in the README) as ground truth.
2. Decode candidate rules against those (e.g. "hand = keyboard side") and check whether they reproduce the *known* sticking pattern of a *named* rudiment exactly.
3. For anything that can't be cross-checked this way, ask the user a small, specific, easy-to-answer question — a handful of characters at a time, described in plain terms ("what duration is this, and does it connect to a full or half bar") rather than requiring them to use unfamiliar terminology.
4. When the user's answer is genuinely ambiguous (e.g. a comma-separated list that could map to characters more than one way), say so and ask for clarification rather than picking an interpretation and moving on.

## Practical notes

- No build step — classic scripts loaded via `<script src>` in dependency order in `index.html`, sharing one top-level scope. If you split or reorganize files further, verify the reordering doesn't break variable references across files (a useful check used throughout: concatenate the JS files in load order and run `node --check` on the result).
- The actual font files are in `fonts/`. If you need to inspect real glyph shapes or extract character mappings programmatically, Python's `fontTools` library was used throughout this session (`pip install fonttools`) — it can read the character-to-glyph cmap, extract glyph outlines/bounding boxes, and cross-reference against what's already confirmed in the README's table.
- When testing whether new logic produces correct output, prefer writing a small Node script that imports/evals the relevant function and asserts on structured output (channel, duration key, beam state, exact character) over trying to visually inspect rendered SVG — this project's history shows the former catches real bugs and the latter doesn't reliably work at all for this kind of verification.
