'use strict';

// ---------- rendering ----------
  const PX_PER_SEC = 220;
  const MARGIN_LEFT = 46;
  const MARGIN_RIGHT = 20;
  const LANE_TOP_Y = 60;
  const LANE_BOTTOM_Y = 140;
  const RULER_Y = 26;

  function clearViz() {
    vizSvg.innerHTML = '';
    rawTableBody.innerHTML = '';
  }

  function svgEl(tag, attrs) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const k in attrs) node.setAttribute(k, attrs[k]);
    return node;
  }

  const IDIOM_COLOR = '#9C86B4';
  const ROLL_LANE_Y = 100;

  function render(filtered, quantized, idioms, grid, cfg) {
    vizSvg.innerHTML = '';
    const width = Math.max(600, MARGIN_LEFT + MARGIN_RIGHT + grid.totalDur * PX_PER_SEC);
    const height = 200;
    vizSvg.setAttribute('width', width);
    vizSvg.setAttribute('height', height);
    vizSvg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);

    const xOf = (t) => MARGIN_LEFT + t * PX_PER_SEC;

    // grid ticks
    for (const p of grid.points) {
      if (p.grid !== 'straight') continue;
      const x = xOf(p.t);
      const isMeasure = Math.abs(p.t % grid.measureSec) < 1e-6 || Math.abs((p.t % grid.measureSec) - grid.measureSec) < 1e-6;
      const isBeat = Math.abs(p.t % grid.beatUnit) < 1e-6 || Math.abs((p.t % grid.beatUnit) - grid.beatUnit) < 1e-6;
      const tickTop = isMeasure ? 10 : (isBeat ? 20 : 32);
      const stroke = isMeasure ? '#8C8578' : (isBeat ? '#5A544A' : '#3A342B');
      vizSvg.appendChild(svgEl('line', { x1: x, y1: tickTop, x2: x, y2: LANE_BOTTOM_Y + 20, stroke, 'stroke-width': isMeasure ? 1 : 0.5 }));
      if (isMeasure) {
        const barNum = Math.round(p.t / grid.measureSec) + 1;
        const label = svgEl('text', { x: x + 3, y: RULER_Y - 12, fill: '#6E665A' });
        label.setAttribute('font-family', 'IBM Plex Mono, monospace');
        label.setAttribute('font-size', '10');
        label.textContent = 'bar ' + barNum;
        vizSvg.appendChild(label);
      }
    }

    // lane labels
    const laneL = svgEl('text', { x: 10, y: LANE_TOP_Y + 5, fill: '#C9974E' });
    laneL.setAttribute('font-family', 'IBM Plex Mono, monospace');
    laneL.setAttribute('font-size', '12');
    laneL.textContent = 'L';
    vizSvg.appendChild(laneL);

    const laneR = svgEl('text', { x: 10, y: LANE_BOTTOM_Y + 5, fill: '#6E96A8' });
    laneR.setAttribute('font-family', 'IBM Plex Mono, monospace');
    laneR.setAttribute('font-size', '12');
    laneR.textContent = 'R';
    vizSvg.appendChild(laneR);

    // Shared renderer for every roll-shaped figure (Wirbel, gebundener Ruf/3erli/
    // Doublé, a Schleppruf's tail, taught matches): a labeled streak spanning the
    // figure, PLUS a dot for every stroke placed in its own hand's lane (L on top,
    // R on bottom) and connected in sequence — so the streak still reads as one
    // figure at a glance, but which hand played which stroke is never ambiguous.
    function renderRollSpan(x1, x2, dots, labelText, identityColor) {
      vizSvg.appendChild(svgEl('line', { x1, y1: ROLL_LANE_Y, x2, y2: ROLL_LANE_Y, stroke: identityColor, 'stroke-width': 2.5, 'stroke-linecap': 'round' }));
      const label = svgEl('text', { x: (x1 + x2) / 2, y: ROLL_LANE_Y - 12, fill: identityColor, 'text-anchor': 'middle' });
      label.setAttribute('font-family', 'IBM Plex Mono, monospace');
      label.setAttribute('font-size', '11');
      label.textContent = labelText;
      vizSvg.appendChild(label);

      let prevX = null, prevY = null;
      for (const d of dots) {
        const y = d.channel === 'L' ? LANE_TOP_Y : LANE_BOTTOM_Y;
        if (prevX !== null) {
          vizSvg.appendChild(svgEl('line', { x1: prevX, y1: prevY, x2: d.x, y2: y, stroke: identityColor, 'stroke-width': 1, opacity: 0.5 }));
        }
        vizSvg.appendChild(svgEl('circle', { cx: d.x, cy: y, r: 4, fill: d.channel === 'L' ? '#C9974E' : '#6E96A8' }));
        prevX = d.x; prevY = y;
      }
    }

    // Wirbel spans
    for (const group of idioms.rollGroups) {
      const dots = group.indices.map((idx) => ({ x: xOf(filtered[idx].tRel), channel: filtered[idx].channel }));
      renderRollSpan(xOf(group.startRaw), xOf(group.endRaw), dots, 'Wirbel · ' + group.indices.length, IDIOM_COLOR);
    }

    // Grace clusters (flams, drags, and any larger grace runs): small diamonds at
    // each grace note's own raw time, on its own hand's lane, tied to the main
    // note's snapped dot. Each grace is drawn on ITS OWN channel — a flam's grace
    // note is the opposite hand from its main note, so it belongs on the other lane.
    const graceMainIdx = new Set(idioms.graceGroups.map((g) => g.mainIndex));
    const graceIdxAll = new Set();
    idioms.graceGroups.forEach((g) => g.graceIndices.forEach((gi) => graceIdxAll.add(gi)));

    for (const g of idioms.graceGroups) {
      const main = quantized[g.mainIndex];
      const xMain = xOf(main.snapped);
      const yMain = main.channel === 'L' ? LANE_TOP_Y : LANE_BOTTOM_Y;
      for (const gi of g.graceIndices) {
        const grace = filtered[gi];
        const yGrace = grace.channel === 'L' ? LANE_TOP_Y : LANE_BOTTOM_Y;
        const xGrace = xOf(grace.tRel);
        vizSvg.appendChild(svgEl('line', { x1: xGrace, y1: yGrace, x2: xMain, y2: yMain, stroke: IDIOM_COLOR, 'stroke-width': 1, opacity: 0.7 }));
        const d = 4;
        const pts = (xGrace - d) + ',' + yGrace + ' ' + xGrace + ',' + (yGrace - d) + ' ' + (xGrace + d) + ',' + yGrace + ' ' + xGrace + ',' + (yGrace + d);
        vizSvg.appendChild(svgEl('polygon', { points: pts, fill: IDIOM_COLOR }));
      }
    }

    // Ruf tails: the short trailing roll right after a Ruf's main note. The
    // leading flam part is already drawn by the grace cluster loop above, since a
    // Ruf's opener is stored there too.
    const rufTailIdxAll = new Set();
    idioms.rufGroups.forEach((g) => g.tailIndices.forEach((ti) => rufTailIdxAll.add(ti)));

    for (const g of idioms.rufGroups) {
      const main = quantized[g.mainIndex];
      const lastTail = filtered[g.tailIndices[g.tailIndices.length - 1]];
      const dots = g.tailIndices.map((ti) => ({ x: xOf(filtered[ti].tRel), channel: filtered[ti].channel }));
      renderRollSpan(xOf(main.snapped), xOf(lastTail.tRel), dots, g.kind, IDIOM_COLOR);
    }

    // Gebundener Ruf / 3erli / Doublé: a short bound figure with no flam opener.
    const boundRufIdxAll = new Set();
    idioms.boundRufGroups.forEach((g) => g.indices.forEach((i) => boundRufIdxAll.add(i)));

    for (const group of idioms.boundRufGroups) {
      const dots = group.indices.map((idx) => ({ x: xOf(filtered[idx].tRel), channel: filtered[idx].channel }));
      renderRollSpan(xOf(group.startRaw), xOf(group.endRaw), dots, group.kind, IDIOM_COLOR);
    }

    // Taught template matches: same treatment, in brass rather than the idiom
    // purple, and labeled with whatever you typed in when you saved the example
    // — this is a confirmed match, not a guess.
    const templateIdxAll = new Set();
    idioms.templateMatches.forEach((g) => g.indices.forEach((i) => templateIdxAll.add(i)));

    for (const group of idioms.templateMatches) {
      const first = filtered[group.indices[0]];
      const last = filtered[group.indices[group.indices.length - 1]];
      const dots = group.indices.map((idx) => ({ x: xOf(filtered[idx].tRel), channel: filtered[idx].channel }));
      renderRollSpan(xOf(first.tRel), xOf(last.tRel), dots, group.label, '#C9974E');
    }

    // Plain notes + grace-group main notes. Roll-consumed strokes, grace notes,
    // Ruf tails, gebundener-Ruf strokes, and taught template matches already have
    // their own markers above, so they're skipped here.
    const rollConsumed = new Set();
    idioms.rollGroups.forEach((g) => g.indices.forEach((i) => rollConsumed.add(i)));

    for (let idx = 0; idx < quantized.length; idx++) {
      if (rollConsumed.has(idx) || graceIdxAll.has(idx) || rufTailIdxAll.has(idx) || boundRufIdxAll.has(idx) || templateIdxAll.has(idx)) continue;
      const q = quantized[idx];
      const y = q.channel === 'L' ? LANE_TOP_Y : LANE_BOTTOM_Y;
      const xRaw = xOf(q.raw);
      const xSnap = xOf(q.snapped);
      const color = q.uncertain ? '#C4634A' : (q.channel === 'L' ? '#C9974E' : '#6E96A8');

      if (Math.abs(xRaw - xSnap) > 1.5) {
        vizSvg.appendChild(svgEl('line', { x1: xRaw, y1: y, x2: xSnap, y2: y, stroke: color, 'stroke-width': 0.75, opacity: 0.5 }));
      }
      vizSvg.appendChild(svgEl('circle', { cx: xRaw, cy: y, r: 3.5, fill: 'none', stroke: '#9C9284', 'stroke-width': 1 }));
      if (q.uncertain) {
        vizSvg.appendChild(svgEl('circle', { cx: xSnap, cy: y, r: 9, fill: color, opacity: 0.18 }));
      }
      vizSvg.appendChild(svgEl('circle', { cx: xSnap, cy: y, r: 5, fill: graceMainIdx.has(idx) ? IDIOM_COLOR : color }));
    }
  }

  function renderRawTable(quantized, idioms) {
    rawTableBody.innerHTML = '';
    const roleByIndex = new Array(quantized.length).fill('plain');
    idioms.rollGroups.forEach((g, gi) => g.indices.forEach((i) => { roleByIndex[i] = 'roll ' + (gi + 1); }));
    idioms.graceGroups.forEach((g) => {
      g.graceIndices.forEach((gi) => { roleByIndex[gi] = g.kind + '-grace'; });
      roleByIndex[g.mainIndex] = g.kind + '-main';
    });
    idioms.rufGroups.forEach((g) => {
      g.tailIndices.forEach((ti) => { roleByIndex[ti] = g.kind + '-tail'; });
    });
    idioms.boundRufGroups.forEach((g) => {
      g.indices.forEach((i) => { roleByIndex[i] = g.kind; });
    });
    idioms.templateMatches.forEach((g) => {
      g.indices.forEach((i) => { roleByIndex[i] = 'taught: ' + g.label; });
    });

    quantized.forEach((q, i) => {
      const tr = document.createElement('tr');
      const cells = [
        i + 1,
        q.channel,
        Math.round(q.raw * 1000),
        Math.round(q.snapped * 1000),
        Math.round(q.delta * 1000),
        q.gridType,
        roleByIndex[i],
        q.uncertain ? 'uncertain' : ''
      ];
      cells.forEach((val, ci) => {
        const td = document.createElement('td');
        td.textContent = val;
        if (ci === 7 && q.uncertain) td.classList.add('uncertain');
        tr.appendChild(td);
      });
      rawTableBody.appendChild(tr);
    });
  }
