'use strict';

function runQuantizationAndRender() {
    const cfg = readConfig();
    const offsetSec = cfg.timingOffsetMs / 1000;
    // An Auftakt (pickup) is played BEFORE the first bar, i.e. during the end of
    // the count-in. Keep such strokes — but only if they run, without a break,
    // into a stroke on the first beat; loose taps during the count-in stay out.
    const quarterSecCfg = 60 / cfg.bpm;
    const pickupGap = (quarterSecCfg / 8) * cfg.rollFactor * 1.6; // roll speed, with slack for the Abschlag
    const sortedLog = rawLog.slice().sort((a, b) => a.t - b.t);
    let firstIdx = sortedLog.findIndex((s) => s.t >= recordStartTime - 0.02);
    let fromT = recordStartTime - 0.02;
    if (firstIdx > 0 && sortedLog[firstIdx].t <= recordStartTime + 0.12) {
      let k = firstIdx;
      while (k > 0 && sortedLog[k].t - sortedLog[k - 1].t <= pickupGap &&
             sortedLog[k - 1].t >= recordStartTime - quarterSecCfg * 1.5) k--;
      fromT = sortedLog[k].t;
    }
    const filtered = sortedLog
      .filter((s) => s.t >= fromT && s.t <= recordEndTime + 0.05)
      .map((s) => ({ channel: s.channel, tRel: (s.t - recordStartTime) + offsetSec }))
      .sort((a, b) => a.tRel - b.tRel);

    const grid = buildGrid(cfg);
    const quantized = quantizeStrokes(filtered, grid, cfg.tolerance);
    const quarterSec = 60 / cfg.bpm;
    const idioms = detectIdioms(filtered, cfg, quarterSec, savedExamples);
    lastQuantized = quantized;
    lastFiltered = filtered;
    lastCfg = cfg;
    lastIdioms = idioms;

    render(filtered, quantized, idioms, grid, cfg);
    renderRawTable(quantized, idioms);
    const notationScore = buildNotationScore(quantized, idioms, grid, cfg);
    lastNotationScore = notationScore;
    renderNotation(notationScore);
    const tfEl = el('tfString');
    if (tfEl) tfEl.value = buildTrommelfontString(notationScore);
    updateCalibrationSuggestion(quantized);

    const uncertainCount = quantized.filter((q) => q.uncertain).length;
    const flamCount = idioms.graceGroups.filter((g) => g.kind === 'flam').length;
    const dragCount = idioms.graceGroups.filter((g) => g.kind === 'drag').length;
    const rufCount = idioms.rufGroups.length;
    const threerliCount = idioms.boundRufGroups.filter((g) => g.kind === '3erli').length;
    const doubleCount = idioms.boundRufGroups.filter((g) => g.kind === 'Doublé').length;
    const gebundenerCount = idioms.boundRufGroups.length - threerliCount - doubleCount;
    const tagwachtCount = idioms.templateMatches.filter((g) => g.tagwacht).length;
    const taughtCount = idioms.templateMatches.length - tagwachtCount;
    const otherGrace = idioms.graceGroups.length - flamCount - dragCount - rufCount;
    statsEl.textContent = quantized.length + ' strokes — ' +
      taughtCount + ' taught match' + (taughtCount === 1 ? '' : 'es') + ', ' +
      (tagwachtCount ? tagwachtCount + ' Tagwachtstreich' + (tagwachtCount === 1 ? '' : 'e') + ', ' : '') +
      idioms.rollGroups.length + ' roll' + (idioms.rollGroups.length === 1 ? '' : 's') + ', ' +
      rufCount + ' flam-Ruf' + (rufCount === 1 ? '' : 'e') + ', ' +
      gebundenerCount + ' gebundene' + (gebundenerCount === 1 ? 'r' : '') + ' Ruf' + (gebundenerCount === 1 ? '' : 'e') + ', ' +
      threerliCount + ' 3erli' + (threerliCount === 1 ? '' : 's') + ', ' +
      doubleCount + ' Doublé' + (doubleCount === 1 ? '' : 's') + ', ' +
      flamCount + ' flam' + (flamCount === 1 ? '' : 's') + ', ' +
      dragCount + ' drag' + (dragCount === 1 ? '' : 's') +
      (otherGrace ? ', ' + otherGrace + ' other grace cluster' + (otherGrace === 1 ? '' : 's') : '') + ', ' +
      uncertainCount + ' uncertain';
    btnPlay.disabled = quantized.length === 0;
  }

  // ---------- calibration ----------
  // Measures whether taps are landing systematically early or late relative to
  // the grid — not the same as noisy/inconsistent timing, which tolerance is
  // meant to absorb. Only confident (non-uncertain) notes count, since an
  // uncertain note might genuinely belong to a different value, not just be
  // biased. Bias, once measured, gets corrected by shifting future captures
  // rather than by loosening tolerance, which would blur real mistakes too.
  let suggestedOffsetMs = null;

  function updateCalibrationSuggestion(quantized) {
    const confident = quantized.filter((q) => !q.uncertain);
    if (confident.length < 4) {
      calibrationEl.textContent = '';
      suggestedOffsetMs = null;
      btnApplyCalibration.disabled = true;
      return;
    }
    const meanDeltaMs = (confident.reduce((sum, q) => sum + q.delta, 0) / confident.length) * 1000;
    if (Math.abs(meanDeltaMs) < 5) {
      calibrationEl.textContent = 'Average timing bias: ' + Math.round(meanDeltaMs) + 'ms — close enough, no offset suggested.';
      suggestedOffsetMs = null;
      btnApplyCalibration.disabled = true;
      return;
    }
    suggestedOffsetMs = clamp(Math.round(-meanDeltaMs), -100, 100);
    const direction = meanDeltaMs < 0 ? 'early' : 'late';
    calibrationEl.textContent = 'Average timing bias: ' + Math.round(meanDeltaMs) + 'ms (you tend to land ' + direction + ')';
    btnApplyCalibration.disabled = false;
  }

  function applyCalibration() {
    if (suggestedOffsetMs === null) return;
    el('timingoffset').value = suggestedOffsetMs;
    calibrationEl.textContent = 'Applied ' + (suggestedOffsetMs > 0 ? '+' : '') + suggestedOffsetMs + 'ms offset — takes effect on your next recording.';
    btnApplyCalibration.disabled = true;
    suggestedOffsetMs = null;
  }
