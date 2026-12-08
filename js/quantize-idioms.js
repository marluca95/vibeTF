'use strict';

// ---------- quantization ----------
  function buildGrid(cfg) {
    const quarterSec = 60 / cfg.bpm;
    const beatUnit = quarterSec * 4 / cfg.denominator;
    const measureSec = cfg.numerator * beatUnit;
    const totalDur = cfg.measures * measureSec;
    const straightUnit = quarterSec * 4 / cfg.gridDivision;

    const points = [];
    for (let t = 0; t <= totalDur + 1e-9; t += straightUnit) points.push({ t, grid: 'straight' });
    if (cfg.includeTriplets) {
      const tripletUnit = quarterSec / 3;
      for (let t = 0; t <= totalDur + 1e-9; t += tripletUnit) points.push({ t, grid: 'triplet' });
    }
    points.sort((a, b) => a.t - b.t);
    const deduped = [];
    const EPS = 0.005;
    for (const p of points) {
      if (deduped.length && Math.abs(deduped[deduped.length - 1].t - p.t) < EPS) continue;
      deduped.push(p);
    }
    return { points: deduped, straightUnit, measureSec, totalDur, beatUnit };
  }

  function quantizeStrokes(strokes, grid, toleranceFraction) {
    const tolerance = grid.straightUnit * toleranceFraction;
    return strokes.map((s) => {
      let best = grid.points[0];
      let bestDist = Infinity;
      for (const p of grid.points) {
        const d = Math.abs(p.t - s.tRel);
        if (d < bestDist) { bestDist = d; best = p; }
      }
      return {
        channel: s.channel,
        raw: s.tRel,
        snapped: best.t,
        delta: s.tRel - best.t,
        uncertain: bestDist > tolerance,
        gridType: best.grid
      };
    });
  }

  // ---------- idiom detection ----------
  // Runs on raw (pre-quantization) timing, sorted across both channels, because the
  // signal that distinguishes a Wirbel, Ruf, drag, or flam from plain notes is
  // exactly the sub-grid timing that quantization would otherwise erase.
  function detectIdioms(strokesSorted, cfg, quarterSec, examples) {
    const n = strokesSorted.length;
    const rollUnit = quarterSec / 8; // 32nd-note duration
    const rollThreshold = rollUnit * cfg.rollFactor;
    // A real, physically-played Wirbel isn't perfectly even — one slightly slower
    // gap in the middle shouldn't be enough to fragment it into two runs that each
    // fall short of rollMinStrokes. So the run has to START at the strict
    // threshold, but is allowed to CONTINUE against a looser one once it's already
    // a few strokes in (hysteresis, same idea as a Schmitt trigger). The sustain
    // multiplier has to stay below 2× (a 16th note is exactly 2 rollUnits) or an
    // already-confirmed roll will happily continue right through a normal
    // 16th-note transition into whatever comes next — which is exactly what let a
    // gebundener Ruf bleed one extra stroke into a following Mühlenrad figure.
    // At the default rollFactor (1.4), 1.3 keeps the sustain bound at 1.82
    // rollUnits, comfortably under that 2.0 line.
    const rollSustainThreshold = rollThreshold * 1.3;
    const confirmLen = Math.min(3, cfg.rollMinStrokes);
    const graceGapSec = cfg.flamMaxGapMs / 1000;
    // A Ruf's trailing roll is short and fixed-length by definition (4 strokes for
    // a 5er-Ruf, 8 for a 9er-Ruf) — clearly roll-speed, but too short to
    // independently qualify as a standalone Wirbel. Longer than this is treated as
    // an ordinary roll with a fast pickup rather than a named call.
    const RUF_MAX_TAIL = 8;
    // A gebundener Ruf (bound call) is a short figure: 5, 7, or 9 strokes. Used
    // both by the flam-fronted "Schlepp + gebundener Ruf" split in pass 0 and by
    // the standalone gebundener-Ruf pass 1 below. Hoisted here so both can see it.
    const GEBUNDEN_MAX_LEN = 10;

    const consumed = new Array(n).fill(false);
    const rollGroups = [];
    const graceGroups = [];
    const rufGroups = [];
    const boundRufGroups = [];
    const templateMatches = [];

    function extendRoll(startIdx) {
      let j = startIdx;
      let confirmed = false;
      while (j + 1 < n && !consumed[j + 1]) {
        const gap = strokesSorted[j + 1].tRel - strokesSorted[j].tRel;
        const limit = confirmed ? rollSustainThreshold : rollThreshold;
        if (gap > limit) break;
        j++;
        if (!confirmed && (j - startIdx + 1) >= confirmLen) confirmed = true;
      }
      return j;
    }

    function maximalRun(startIdx, thresholdSec) {
      let j = startIdx;
      while (j + 1 < n && !consumed[j + 1] && (strokesSorted[j + 1].tRel - strokesSorted[j].tRel) <= thresholdSec) j++;
      return j;
    }

    // A gebundener Ruf is structurally a double-stroke roll bookended by main
    // strokes — it needs at least one genuine double-stroke segment somewhere in
    // it. A run that's purely alternating single strokes (no doubles at all) has
    // no such roll component and shouldn't be called a gebundener Ruf either,
    // even though it isn't a Wirbel. (Used for the 3erli case specifically, where
    // the figure is too short to ever be "all doubles" throughout — see
    // extendWirbelShape below for the stricter check a genuine Ruf needs.)
    function hasDoubleSegment(startIdx, endIdxInclusive) {
      let idx = startIdx;
      while (idx <= endIdxInclusive) {
        const ch = strokesSorted[idx].channel;
        let segEnd = idx;
        while (segEnd + 1 <= endIdxInclusive && strokesSorted[segEnd + 1].channel === ch) segEnd++;
        if (segEnd - idx + 1 >= 2) return true;
        idx = segEnd + 1;
      }
      return false;
    }

    // A genuine Ruf (Schleppruf or gebundener, 5+ strokes) is a clear Wirbel —
    // every segment a real double-stroke — bookended by whichever of a flam's
    // grace note and the closing Abschlag applies, neither of which has to be a
    // double itself. This checks that requirement on the span BETWEEN those
    // bookends: it must be a clean Wirbel from startIdx to limitIdx with nothing
    // left over, not just contain one double-stroke somewhere.
    function extendWirbelShape(startIdx, limitIdx) {
      let idx = startIdx;
      let acceptedEnd = startIdx - 1;
      while (idx <= limitIdx) {
        const ch = strokesSorted[idx].channel;
        let segEnd = idx;
        while (segEnd + 1 <= limitIdx && strokesSorted[segEnd + 1].channel === ch) segEnd++;
        if (segEnd - idx + 1 < 2) break;
        acceptedEnd = segEnd;
        idx = segEnd + 1;
      }
      return acceptedEnd;
    }

    // The closing Abschlag of a Ruf is an accent and is often played a little
    // late — enough to fall outside roll speed, which used to leave the roll body
    // as four orphaned fast strokes (then smeared over the grid as nonsense).
    // If [startIdx..endIdx] is a clean, even, all-doubles roll body and the next
    // free stroke is on the other hand and follows within a good 16th, that
    // stroke is the Abschlag. Returns the (possibly extended) end index.
    const abschlagMaxGap = rollUnit * 2.7;
    function withDetachedAbschlag(startIdx, endIdx) {
      const len = endIdx - startIdx + 1;
      if (len < 4 || len % 2 !== 0 || len > 16) return endIdx;
      if (extendWirbelShape(startIdx, endIdx) !== endIdx) return endIdx;
      const nxt = endIdx + 1;
      if (nxt >= n || consumed[nxt]) return endIdx;
      if (strokesSorted[nxt].channel === strokesSorted[endIdx].channel) return endIdx;
      if (strokesSorted[nxt].tRel - strokesSorted[endIdx].tRel > abschlagMaxGap) return endIdx;
      return nxt;
    }

    // Pass -1: check taught examples first, before any rule-based guess. A figure
    // you've actually labeled takes priority over everything below it — that's
    // the point of teaching it. Requires an exact stroke count and exact hand
    // pattern; timing is compared as tempo-normalized inter-onset intervals
    // (multiples of a 32nd note) with tolerance, so the same figure recorded at a
    // different tempo still matches. This is deliberately simple (no DTW, no
    // fuzzy length) — a reasonable first version to refine once real examples
    // show where it's too strict or too loose.
    if (examples && examples.length) {
      let i = 0;
      while (i < n) {
        if (consumed[i]) { i++; continue; }
        let matched = false;
        for (const ex of examples) {
          const len = ex.strokeCount;
          if (!len || len < 2 || i + len > n) continue;
          let feasible = true;
          for (let k = 0; k < len; k++) {
            if (consumed[i + k] || strokesSorted[i + k].channel !== ex.channels[k]) { feasible = false; break; }
          }
          if (!feasible) continue;
          let worst = 0;
          for (let k = 1; k < len; k++) {
            const gapUnits = (strokesSorted[i + k].tRel - strokesSorted[i + k - 1].tRel) / rollUnit;
            const templateUnits = ex.ioiUnits[k - 1];
            const rel = Math.abs(gapUnits - templateUnits) / Math.max(templateUnits, 0.3);
            if (rel > worst) worst = rel;
          }
          if (worst <= cfg.templateTolerance) {
            const indices = [];
            for (let k = 0; k < len; k++) { consumed[i + k] = true; indices.push(i + k); }
            templateMatches.push({ indices, label: ex.label });
            i += len;
            matched = true;
            break;
          }
        }
        if (!matched) i++;
      }
    }

    // Pass -0.5: Tagwachtstreiche (expert definition). One quarter beat each:
    //   einfacher  = X yy X Y xx Y   (8 strokes) — the four main strokes sit on
    //                slots 1,3,4,6 of a SEXTUPLET, the two Zweierli fill slots 2,5
    //   doppelter  = X yy X Y xx     (7 strokes) — main strokes on slots 1,3,4 of
    //                a QUINTUPLET, Zweierli on slots 2,5; the next beat mirrors it
    //                (Y xx Y X yy), so one cycle spans two beats
    // (capitals = main strokes, lowercase pairs = Zweierli, X/Y = the two hands).
    // The first eight strokes of both have the same sticking; what tells them
    // apart is whether the eighth stroke still belongs to this beat (einfacher,
    // at 5/6) or already is the next beat's first stroke (doppelter, at 1).
    // Found per beat from the stroke nearest the beat, by sticking + overall
    // span, so uneven spacing inside the figure does not matter. Runs before the
    // rule passes, which would otherwise shred it into Doublés, 3erli and flams.
    // Stored among templateMatches (with a `tagwacht` payload) so playback and
    // the timing view treat it like any other recognised multi-stroke figure.
    {
      const beatSec = quarterSec;
      const lastT = n ? strokesSorted[n - 1].tRel : 0;
      const pattern = (start, len) => {
        if (start + len > n) return false;
        const X = strokesSorted[start].channel;
        const want = [true, false, false, true, false, true, true, false]; // true = hand X
        for (let k = 0; k < len; k++) {
          if (consumed[start + k]) return false;
          if ((strokesSorted[start + k].channel === X) !== want[k]) return false;
        }
        return true;
      };
      for (let b = 0; b * beatSec <= lastT + beatSec * 0.2; b++) {
        const beatT = b * beatSec;
        let s = -1, best = beatSec * 0.17;
        for (let k = 0; k < n; k++) {
          const d = Math.abs(strokesSorted[k].tRel - beatT);
          if (!consumed[k] && d < best) { best = d; s = k; }
        }
        if (s < 0) continue;
        const t0 = strokesSorted[s].tRel;
        const rel = (k) => (strokesSorted[k].tRel - t0) / beatSec;
        let len = 0;
        if (pattern(s, 8) && rel(s + 7) < 0.92 && rel(s + 7) > 0.6) len = 8;
        else if (pattern(s, 7) && rel(s + 6) < 1.02 && rel(s + 6) > 0.6 && (s + 7 >= n || rel(s + 7) >= 0.92)) len = 7;
        if (!len) continue;
        const indices = [];
        for (let k = 0; k < len; k++) { consumed[s + k] = true; indices.push(s + k); }
        const X = strokesSorted[s].channel, Y = X === 'L' ? 'R' : 'L';
        const slots = [{ main: X }, { zw: Y }, { main: X }, { main: Y }, { zw: X }];
        if (len === 8) slots.push({ main: Y });
        templateMatches.push({
          indices,
          label: len === 8 ? 'einfacher Tagwachtstreich' : 'doppelter Tagwachtstreich',
          tagwacht: { beat: b, tuplet: len === 8 ? 6 : 5, slots }
        });
      }
    }

    // Pass 0: a flam-shaped pair (opposite hands, tight gap) that flows immediately
    // into a short trailing roll (4..RUF_MAX_TAIL more strokes) is a named Ruf call
    // — e.g. flam + 4 trailing strokes = a 5er-Ruf. This has to run before the
    // general roll pass below, or a fast-enough Ruf gets swallowed whole into one
    // undifferentiated Wirbel and the flam's grace note loses its identity. The
    // tail has to be an EVEN count of AT LEAST 4: a Ruf's final stroke (the
    // Abschlag) always counts toward its total, so flam-main (1) + an even tail is
    // always odd — 5er, 7er, 9er, never 4er or 6er. There is no 3er-Ruf: "Ruf"
    // names a call that is a clear Wirbel with two strokes per hand, which needs a
    // roll body of at least one full double PLUS the Abschlag (tail >= 4). A tail
    // of 2 — which used to be mislabeled "3er-Ruf" — is not a call; letting it
    // through also meant a genuine 5er-Ruf whose Abschlag detached (a slightly
    // wider final gap, natural for the closing accent) got grabbed as a bogus
    // "3er-Ruf" with its last stroke dropped. Critically, it's only a genuine Ruf
    // if the roll body — the main note through the second-to-last tail stroke,
    // i.e. everything except the flam's grace note and the final Abschlag — is a
    // clean, all-doubles Wirbel with nothing left over. A tail that merely
    // contains a double somewhere isn't enough.
    let i = 0;
    while (i < n - 1) {
      if (consumed[i] || consumed[i + 1]) { i++; continue; }
      const a = strokesSorted[i], b = strokesSorted[i + 1];
      const gapMs = (b.tRel - a.tRel) * 1000;
      if (a.channel !== b.channel && gapMs <= cfg.flamMaxGapMs) {
        let tailEnd = extendRoll(i + 1);
        // a late Abschlag still belongs to the Ruf (roll body starts at the main
        // stroke if it is doubled, one later if the flam sits on a single stroke)
        if (i + 2 <= tailEnd) {
          const bodyStart = strokesSorted[i + 2].channel === strokesSorted[i + 1].channel ? i + 1 : i + 2;
          tailEnd = withDetachedAbschlag(bodyStart, tailEnd);
        }
        const tailCount = tailEnd - (i + 1);
        // The deciding question: does the flam's main stroke (i+1) begin a
        // double — i.e. does its own hand repeat immediately at i+2? That
        // separates two genuinely different figures that a pure stroke count
        // would wrongly conflate.
        const mainDoubled = (i + 2 <= tailEnd) && strokesSorted[i + 2].channel === strokesSorted[i + 1].channel;

        if (mainDoubled && tailCount >= 4 && tailCount % 2 === 0 && tailCount <= RUF_MAX_TAIL) {
          // Regular Ruf: the flam flows straight into the roll — its main stroke
          // is the first stroke of the roll's first double, so main + tail is one
          // integrated all-doubles roll closed by the Abschlag. Count = main (1)
          // + tail, always odd: 5er / 7er / 9er-Ruf. e.g. flam + R,L,L,R,R,L,L,R =
          // a 9er-Ruf.
          const rollBodyEnd = tailEnd - 1; // everything up to, but not including, the Abschlag
          if (extendWirbelShape(i + 1, rollBodyEnd) === rollBodyEnd) {
            const tailIndices = [];
            for (let k = i + 2; k <= tailEnd; k++) { consumed[k] = true; tailIndices.push(k); }
            consumed[i] = true;
            consumed[i + 1] = true;
            const kind = (tailCount + 1) + 'er-Ruf';
            graceGroups.push({ graceIndices: [i], mainIndex: i + 1, kind });
            rufGroups.push({ mainIndex: i + 1, tailIndices, kind });
            i = tailEnd + 1;
            continue;
          }
        } else if (!mainDoubled && tailCount >= 5 && tailCount % 2 === 1 && tailCount <= GEBUNDEN_MAX_LEN) {
          // Schlepp + gebundener Ruf: the flam is a Schlepp ornament on a SINGLE
          // main stroke (its hand does not repeat), and an independent gebundener
          // Ruf follows, starting at i+2 — a clean all-doubles roll body closed by
          // its own Abschlag. This is NOT the same figure as a regular Ruf, even
          // when the raw stroke totals coincide (the sole difference: here the
          // Schlepp is not part of the roll). e.g. flam + L,L,R,R,L,L,R = Schlepp +
          // gebundener 7er-Ruf. The count names the gebundener Ruf itself (the
          // strokes after the Schlepp's main). No hand (rechts/links) suffix:
          // whether a gebundener Ruf is "handed" depends on its length, but for
          // notation "gebundener Ner-Ruf" is enough on its own.
          const bodyEnd = tailEnd - 1; // gebundener Ruf body: i+2 .. tailEnd-1
          if (extendWirbelShape(i + 2, bodyEnd) === bodyEnd) {
            const tailIndices = [];
            for (let k = i + 2; k <= tailEnd; k++) { consumed[k] = true; tailIndices.push(k); }
            consumed[i] = true;
            consumed[i + 1] = true;
            const kind = 'Schlepp + gebundener ' + tailCount + 'er-Ruf';
            graceGroups.push({ graceIndices: [i], mainIndex: i + 1, kind });
            rufGroups.push({ mainIndex: i + 1, tailIndices, kind });
            i = tailEnd + 1;
            continue;
          }
        }
      }
      i++;
    }

    // Pass 1: a "gebundener Ruf" (bound call) — a short roll, without a Schlepp
    // opener, that reads as a double-stroke roll bound between two main strokes
    // (the run's own first and last strokes). This is what distinguishes it from a
    // Schleppruf: no flam at the front, which pass 0 above already would have
    // claimed if there were one. The length range is a fixed 3-10, independent of
    // rollMinStrokes — tying it to rollMinStrokes (default 5) was a bug: it meant
    // a genuine 5-stroke gebundener Ruf failed the "< rollMinStrokes" check and
    // fell through to the general Wirbel pass instead of being recognized.
    // Distinguishing a short bound call from a short free-standing Wirbel by
    // timing alone is genuinely ambiguous in general — the working assumption
    // here is that a standalone Wirbel implies a longer, open-ended roll, so
    // anything in this range is read as a named bound call. A 3-stroke figure
    // specifically is a "3erli," not a "gebundener Ruf" — "Ruf" names a call
    // figure, and a 3erli is a basic drilled unit, not a call. A Ruf's own final
    // stroke (Abschlag) always counts toward its total, so the length has to be
    // odd — 3, 5, 7, 9, never 4, 6, 8, 10. Exactly 2 strokes on the same hand is
    // its own thing, a Doublé, handled separately below rather than folded in
    // here, since it isn't a call at all. For anything 5 or longer, it's only a
    // genuine Ruf if everything except the final Abschlag is a clean, all-doubles
    // Wirbel — not merely containing a double somewhere, the whole roll body.
    // (GEBUNDEN_MAX_LEN is declared near the top of detectIdioms.)
    i = 0;
    while (i < n) {
      if (consumed[i]) { i++; continue; }
      const end = withDetachedAbschlag(i, extendRoll(i));
      const runLen = end - i + 1;

      if (runLen === 2 && strokesSorted[i].channel === strokesSorted[end].channel) {
        consumed[i] = true;
        consumed[end] = true;
        boundRufGroups.push({ indices: [i, end], startRaw: strokesSorted[i].tRel, endRaw: strokesSorted[end].tRel, kind: 'Doublé' });
        i = end + 1;
        continue;
      }

      if (runLen === 3 && runLen <= GEBUNDEN_MAX_LEN && hasDoubleSegment(i, end)) {
        const indices = [];
        for (let k = i; k <= end; k++) { consumed[k] = true; indices.push(k); }
        boundRufGroups.push({ indices, startRaw: strokesSorted[i].tRel, endRaw: strokesSorted[end].tRel, kind: '3erli' });
        i = end + 1;
        continue;
      }

      if (runLen >= 5 && runLen <= GEBUNDEN_MAX_LEN && runLen % 2 === 1 && extendWirbelShape(i, end - 1) === end - 1) {
        const indices = [];
        for (let k = i; k <= end; k++) { consumed[k] = true; indices.push(k); }
        boundRufGroups.push({ indices, startRaw: strokesSorted[i].tRel, endRaw: strokesSorted[end].tRel, kind: 'gebundener ' + runLen + 'er-Ruf' });
        i = end + 1;
        continue;
      }

      // Longer than any single named figure — check whether it's a 3erli drilled
      // as a longer exercise (e.g. "Grundlage 3er": R,L,L,R,L,L,R,L,L,...) rather
      // than one continuous blob. A 3erli's shape is one hand playing a single
      // stroke, the other playing a double (either order). If the whole stretch
      // is a clean repeat of that 3-stroke unit, it gets split into one labeled
      // "3erli" per repetition instead of falling through to Wirbel below —
      // which matters, because a run built from single hits on one hand is
      // exactly what Wirbel must never accept, no matter how long or fast.
      const period = 3;
      if (runLen >= period * 2) {
        const unit = [strokesSorted[i].channel, strokesSorted[i + 1].channel, strokesSorted[i + 2].channel];
        const isThreerliShape = (unit[0] !== unit[1] && unit[1] === unit[2]) || (unit[0] === unit[1] && unit[1] !== unit[2]);
        if (isThreerliShape) {
          let repeats = 0;
          while ((repeats + 1) * period <= runLen) {
            const base = i + repeats * period;
            let ok = true;
            for (let k = 0; k < period; k++) {
              if (strokesSorted[base + k].channel !== unit[k]) { ok = false; break; }
            }
            if (!ok) break;
            repeats++;
          }
          if (repeats >= 2) {
            for (let r = 0; r < repeats; r++) {
              const base = i + r * period;
              const grpIndices = [base, base + 1, base + 2];
              grpIndices.forEach((idx) => { consumed[idx] = true; });
              boundRufGroups.push({ indices: grpIndices, startRaw: strokesSorted[base].tRel, endRaw: strokesSorted[base + period - 1].tRel, kind: '3erli' });
            }
            i = i + repeats * period;
            continue;
          }
        }
      }
      i++;
    }

    // Pass 2: sustained fast runs (either hand, alternating or not) -> Wirbel —
    // but ONLY where every hand segment in the run is a genuine double-stroke
    // (length 2+). This is a hard requirement, not a tunable one: a real Wirbel
    // is built from double-strokes on both hands throughout; a fast run where
    // one hand only ever contributes a single hit (like an unrecognized 3erli
    // fragment) must never be labeled Wirbel, however long or fast it runs.
    // extendWirbelShape stops right before the first segment that breaks this,
    // so a genuine Wirbel prefix still gets caught even if what follows doesn't
    // qualify — it just won't swallow the invalid tail.
    i = 0;
    while (i < n) {
      if (consumed[i]) { i++; continue; }
      const timingEnd = extendRoll(i);
      const end = extendWirbelShape(i, timingEnd);
      const runLen = end - i + 1;
      if (runLen >= cfg.rollMinStrokes) {
        const group = { indices: [], startRaw: strokesSorted[i].tRel, endRaw: strokesSorted[end].tRel };
        for (let k = i; k <= end; k++) { consumed[k] = true; group.indices.push(k); }
        rollGroups.push(group);
        i = end + 1;
      } else {
        i++;
      }
    }

    // Pass 3: longer grace clusters (2+ tight grace notes then a main note) -> drags
    // (Schlepp). Checked before single-grace flams, because otherwise a drag's tail
    // (grace-2 + main) matches the flam pattern on its own and leaves grace-1
    // orphaned as a stray "plain" note — which is exactly what mangled a
    // Schleppruf's playback before.
    i = 0;
    while (i < n) {
      if (consumed[i]) { i++; continue; }
      const end = maximalRun(i, graceGapSec);
      const runLen = end - i + 1;
      if (runLen >= 3) {
        const graceIndices = [];
        for (let k = i; k < end; k++) { consumed[k] = true; graceIndices.push(k); }
        consumed[end] = true;
        const graceCount = runLen - 1;
        graceGroups.push({ graceIndices, mainIndex: end, kind: graceCount === 2 ? 'drag' : ('grace×' + graceCount) });
        i = end + 1;
      } else {
        i++;
      }
    }

    // Pass 4: among what's left, a tight opposite-hand pair is a flam (grace + main).
    // A grace note deliberately never gets grid-quantized elsewhere — its timing is
    // "just before the main note," not a metrically independent value.
    i = 0;
    while (i < n - 1) {
      if (consumed[i] || consumed[i + 1]) { i++; continue; }
      const a = strokesSorted[i], b = strokesSorted[i + 1];
      const gapMs = (b.tRel - a.tRel) * 1000;
      if (a.channel !== b.channel && gapMs <= cfg.flamMaxGapMs) {
        graceGroups.push({ graceIndices: [i], mainIndex: i + 1, kind: 'flam' });
        consumed[i] = true;
        consumed[i + 1] = true;
        i += 2;
      } else {
        i++;
      }
    }

    return { rollGroups, graceGroups, rufGroups, boundRufGroups, templateMatches };
  }
