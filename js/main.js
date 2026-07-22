'use strict';

// ---------- wiring ----------
  btnRecord.addEventListener('click', startSession);
  btnStop.addEventListener('click', stopSessionEarly);
  btnPlay.addEventListener('click', playQuantized);
  btnAddExample.addEventListener('click', addLabeledExample);
  btnClearExamples.addEventListener('click', clearExamples);
  btnCopyExamples.addEventListener('click', copyExamplesJSON);
  btnApplyCalibration.addEventListener('click', applyCalibration);

  renderExamplesList();
