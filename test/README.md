# Test harnesses

Structured-output assertions over the real source files — the verification
pattern this project relies on (assert on channel / duration / beam-state /
exact character, never eyeball rendered SVG or font glyphs).

No build step and no Node required. They run under **JavaScriptCore** (`jsc`),
which ships with macOS, or under Node if you have it.

## Run with `jsc` (macOS, no install)

```sh
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc

# idiom detection (Ruf / 3erli / Schlepp+gebundener split, etc.)
"$JSC" test/test-detect.js -- js/quantize-idioms.js

# notation beam packaging + Trommelfont character selection
"$JSC" test/test-notation.js -- js/quantize-idioms.js js/notation.js
```

Each harness `load()`s the real source file (top-level function declarations
become global), builds synthetic input, and prints `ok` / `FAIL` per case with a
final pass/fail count.

- `test-detect.js` — feeds `detectIdioms` synthetic strokes built from a sticking
  string + inter-onset gaps (in 32nd-note units) and asserts on the idiom labels.
  Includes the two worked examples from the domain expert:
  `LR(flam)+llrrllr` → *Schlepp + gebundener 7er-Ruf rechts*, and
  `LR(flam)+RLLRRLLR` → *9er-Ruf*.
- `test-notation.js` — asserts the exact characters (and font face) of the
  notation line: per-beat beaming (`orof`, `uof`, `otl`, …), rests, ornamented
  forms, and whole lines produced from synthetic strokes through quantization
  and idiom detection.

## Syntax-check all files in load order

```sh
"$JSC" -e '
var files=["state.js","capture-session.js","quantize-idioms.js","orchestrator.js","render-timing.js","notation.js","playback.js","teaching.js","main.js"];
var all=""; for (var i=0;i<files.length;i++) all+=read("js/"+files[i])+"\n";
try{ new Function(all); print("SYNTAX OK"); }catch(e){ print("SYNTAX ERROR: "+e); }'
```
