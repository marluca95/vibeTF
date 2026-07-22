'use strict';

// ---------- teaching: labeled examples ----------
  function setLabelStatus(msg) {
    labelStatusEl.textContent = msg;
  }

  function persistExamples() {
    try {
      localStorage.setItem('trommel-examples-v1', JSON.stringify(savedExamples));
    } catch (err) { /* storage unavailable — export/copy still works as a manual backup */ }
  }

  function addLabeledExample() {
    const from = parseInt(el('labelFrom').value, 10);
    const to = parseInt(el('labelTo').value, 10);
    const label = el('labelName').value.trim();

    if (!label) { setLabelStatus('Give it a name first.'); return; }
    if (!lastFiltered.length || !lastCfg) { setLabelStatus('Record something first.'); return; }
    if (!from || !to || from < 1 || to > lastFiltered.length || from > to) {
      setLabelStatus('Check the row numbers against the raw data table above.');
      return;
    }
    if (to - from + 1 < 2) { setLabelStatus('Needs at least 2 strokes to have any timing to match against.'); return; }

    const span = lastFiltered.slice(from - 1, to);
    const quarterSec = 60 / lastCfg.bpm;
    const rollUnit = quarterSec / 8;
    const channels = span.map((s) => s.channel).join('');
    const ioiMs = [];
    const ioiUnits = [];
    for (let k = 1; k < span.length; k++) {
      const gap = span[k].tRel - span[k - 1].tRel;
      ioiMs.push(Math.round(gap * 1000));
      ioiUnits.push(Math.round((gap / rollUnit) * 100) / 100);
    }

    savedExamples.push({ label, bpm: lastCfg.bpm, strokeCount: span.length, channels, ioiMs, ioiUnits });
    persistExamples();
    renderExamplesList();
    setLabelStatus('Added "' + label + '" (' + span.length + ' strokes, ' + channels + ').');
  }

  function removeExample(idx) {
    savedExamples.splice(idx, 1);
    persistExamples();
    renderExamplesList();
  }

  function renderExamplesList() {
    examplesListEl.innerHTML = '';
    savedExamples.forEach((ex, idx) => {
      const row = document.createElement('div');
      row.className = 'example-row';

      const labelSpan = document.createElement('span');
      labelSpan.className = 'ex-label';
      labelSpan.textContent = ex.label;

      const metaSpan = document.createElement('span');
      metaSpan.className = 'ex-meta';
      metaSpan.textContent = ex.strokeCount + ' strokes · ' + ex.channels + ' · ' + ex.bpm + ' bpm';

      const removeBtn = document.createElement('button');
      removeBtn.textContent = 'Remove';
      removeBtn.addEventListener('click', () => removeExample(idx));

      row.appendChild(labelSpan);
      row.appendChild(metaSpan);
      row.appendChild(removeBtn);
      examplesListEl.appendChild(row);
    });
    updateExamplesExport();
  }

  function updateExamplesExport() {
    examplesExportEl.value = JSON.stringify(savedExamples, null, 2);
  }

  function copyExamplesJSON() {
    examplesExportEl.select();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(examplesExportEl.value)
        .then(() => setLabelStatus('Copied to clipboard.'))
        .catch(() => setLabelStatus('Could not auto-copy — select the text above and copy manually.'));
    } else {
      setLabelStatus('Select the text above and copy manually.');
    }
  }

  function clearExamples() {
    if (!savedExamples.length) return;
    savedExamples = [];
    persistExamples();
    renderExamplesList();
    setLabelStatus('Cleared.');
  }
