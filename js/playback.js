'use strict';

// ---------- playback ----------
  function playQuantized() {
    if (!lastQuantized.length) return;
    ensureAudio();
    const base = audioCtx.currentTime + 0.1;

    const graceIdxSet = new Set();
    lastIdioms.graceGroups.forEach((g) => g.graceIndices.forEach((gi) => graceIdxSet.add(gi)));
    const rufTailIdxSet = new Set();
    lastIdioms.rufGroups.forEach((g) => g.tailIndices.forEach((ti) => rufTailIdxSet.add(ti)));
    const rollIdxSet = new Set();
    lastIdioms.rollGroups.forEach((g) => g.indices.forEach((i) => rollIdxSet.add(i)));
    const boundRufIdxSet = new Set();
    lastIdioms.boundRufGroups.forEach((g) => g.indices.forEach((i) => boundRufIdxSet.add(i)));
    const templateIdxSet = new Set();
    lastIdioms.templateMatches.forEach((g) => g.indices.forEach((i) => templateIdxSet.add(i)));

    // Plain notes and every grace-group's main note play at their normal snapped
    // grid time. Roll-shaped figures (Wirbel, Ruf tails, gebundener Ruf, taught
    // matches) are all handled separately below, chained from a single anchor
    // point instead of each stroke being snapped to the grid independently.
    lastQuantized.forEach((q, idx) => {
      if (!graceIdxSet.has(idx) && !rufTailIdxSet.has(idx) && !rollIdxSet.has(idx) && !boundRufIdxSet.has(idx) && !templateIdxSet.has(idx)) {
        scheduleStrokeClick(base + q.snapped, q.channel, q.uncertain);
      }
    });

    // A taught match gets the same anchor-and-chain treatment as a standalone
    // Wirbel or gebundener Ruf, since it's the same underlying shape: a sequence
    // whose natural relative timing matters more than forcing each stroke onto
    // the grid.
    lastIdioms.templateMatches.forEach((g) => {
      const first = lastQuantized[g.indices[0]];
      scheduleStrokeClick(base + first.snapped, first.channel, first.uncertain);
      let anchorRaw = first.raw;
      let anchorScheduled = first.snapped;
      g.indices.slice(1).forEach((idx) => {
        const s = lastQuantized[idx];
        const gap = Math.max(0.005, s.raw - anchorRaw);
        const schedTime = anchorScheduled + gap;
        scheduleStrokeClick(base + schedTime, s.channel, s.uncertain);
        anchorRaw = s.raw;
        anchorScheduled = schedTime;
      });
    });

    // A standalone Wirbel anchors to its own first stroke's grid-snapped time,
    // then chains forward through the rest using the real gaps they were played
    // with — the same fix as below, just applied to a free-standing roll instead
    // of one attached to a Ruf.
    lastIdioms.rollGroups.forEach((g) => {
      const first = lastQuantized[g.indices[0]];
      scheduleStrokeClick(base + first.snapped, first.channel, first.uncertain);
      let anchorRaw = first.raw;
      let anchorScheduled = first.snapped;
      g.indices.slice(1).forEach((idx) => {
        const s = lastQuantized[idx];
        const gap = Math.max(0.005, s.raw - anchorRaw);
        const schedTime = anchorScheduled + gap;
        scheduleStrokeClick(base + schedTime, s.channel, s.uncertain);
        anchorRaw = s.raw;
        anchorScheduled = schedTime;
      });
    });

    // A gebundener Ruf gets the same treatment as a standalone Wirbel — anchor at
    // its own first stroke, then chain forward. Its "two main strokes" are simply
    // the run's own first and last members, so no separate main-note reference is
    // needed the way a Schleppruf's tail needs one.
    lastIdioms.boundRufGroups.forEach((g) => {
      const first = lastQuantized[g.indices[0]];
      scheduleStrokeClick(base + first.snapped, first.channel, first.uncertain);
      let anchorRaw = first.raw;
      let anchorScheduled = first.snapped;
      g.indices.slice(1).forEach((idx) => {
        const s = lastQuantized[idx];
        const gap = Math.max(0.005, s.raw - anchorRaw);
        const schedTime = anchorScheduled + gap;
        scheduleStrokeClick(base + schedTime, s.channel, s.uncertain);
        anchorRaw = s.raw;
        anchorScheduled = schedTime;
      });
    });

    // Grace notes were never meant to sit on the grid — a flam's single grace note
    // or a drag's two grace notes are scheduled at the real gaps they were played
    // with, chained backward from the main note's scheduled time, so multi-note
    // clusters (like a Schleppruf's drag) keep their shape instead of collapsing
    // onto the main note or onto each other.
    lastIdioms.graceGroups.forEach((g) => {
      const main = lastQuantized[g.mainIndex];
      let anchorRaw = main.raw;
      let anchorScheduled = main.snapped;
      const gracesDesc = g.graceIndices.slice().sort((a, b) => b - a);
      gracesDesc.forEach((gi) => {
        const grace = lastQuantized[gi];
        const gap = Math.max(0.005, anchorRaw - grace.raw);
        const schedTime = anchorScheduled - gap;
        scheduleStrokeClick(base + schedTime, grace.channel, grace.uncertain);
        anchorRaw = grace.raw;
        anchorScheduled = schedTime;
      });
    });

    // A Ruf's trailing roll shouldn't be forced onto the grid stroke-by-stroke
    // either — that was exactly the bug: the whole point of recognizing it as a
    // Ruf is to preserve its natural shape. It's chained forward from the main
    // note's scheduled time using the real gaps it was played with, same principle
    // as the grace-note chain above but running the other direction in time.
    lastIdioms.rufGroups.forEach((g) => {
      const main = lastQuantized[g.mainIndex];
      let anchorRaw = main.raw;
      let anchorScheduled = main.snapped;
      g.tailIndices.forEach((ti) => {
        const s = lastQuantized[ti];
        const gap = Math.max(0.005, s.raw - anchorRaw);
        const schedTime = anchorScheduled + gap;
        scheduleStrokeClick(base + schedTime, s.channel, s.uncertain);
        anchorRaw = s.raw;
        anchorScheduled = schedTime;
      });
    });
  }
