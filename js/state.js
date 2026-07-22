'use strict';

// ---------- state ----------
  let audioCtx = null;
  let schedulerTimer = null;
  let endTimer = null;
  let statusTimer = null;

  let sessionActive = false;
  let sessionStartAudioTime = 0;
  let recordStartTime = 0;
  let recordEndTime = 0;
  let beatIndex = 0;
  let nextBeatTime = 0;
  let numerator = 4;
  let beatUnitSec = 0.5;
  let totalCountInBeats = 0;
  let totalRecordBeats = 0;
  let totalBeats = 0;

  let rawLog = [];               // {channel, t}  t = absolute audioCtx time
  let lastAccepted = { L: -Infinity, R: -Infinity };
  let lastQuantized = [];
  let lastFiltered = [];
  let lastCfg = null;
  let lastIdioms = { rollGroups: [], graceGroups: [], rufGroups: [], boundRufGroups: [], templateMatches: [] };

  // A few examples seeded from patterns described directly rather than recorded —
  // reasonable assumed roll-speed timing (grace-to-main tight for the flam,
  // roughly even elsewhere), meant to be refined or supplemented once real
  // recorded-and-labeled takes are available to check them against.
  function makeSeedTemplate(label, channels, ioiUnits, seedBpm) {
    const quarterSec = 60 / seedBpm;
    const rollUnit = quarterSec / 8;
    const ioiMs = ioiUnits.map((u) => Math.round(u * rollUnit * 1000));
    return { label, bpm: seedBpm, strokeCount: channels.length, channels, ioiMs, ioiUnits };
  }

  const DEFAULT_SEED_EXAMPLES = [
    makeSeedTemplate('gebundener 5er-Ruf', 'LLRRL', [1.1, 1.1, 1.1, 1.1], 90),
    makeSeedTemplate('5er-Ruf', 'LRRLLR', [0.4, 1.1, 1.1, 1.1, 1.1], 90)
  ];

  let savedExamples = [];
  try {
    const stored = localStorage.getItem('trommel-examples-v1');
    savedExamples = stored ? JSON.parse(stored) : DEFAULT_SEED_EXAMPLES.slice();
  } catch (err) {
    savedExamples = DEFAULT_SEED_EXAMPLES.slice(); // localStorage unavailable or blocked — still start seeded, export/import still works
  }

  const SCHEDULE_AHEAD = 0.12;
  const SCHEDULER_INTERVAL_MS = 25;

  // ---------- dom refs ----------
  const el = (id) => document.getElementById(id);
  const btnRecord = el('btnRecord');
  const btnStop = el('btnStop');
  const btnPlay = el('btnPlay');
  const statusEl = el('status');
  const statsEl = el('stats');
  const padL = el('padL');
  const padR = el('padR');
  const vizSvg = el('viz');
  const notationSvg = el('notation');
  const rawTableBody = document.querySelector('#rawTable tbody');
  const btnAddExample = el('btnAddExample');
  const btnClearExamples = el('btnClearExamples');
  const btnCopyExamples = el('btnCopyExamples');
  const labelStatusEl = el('labelStatus');
  const examplesListEl = el('examplesList');
  const examplesExportEl = el('examplesExport');
  const calibrationEl = el('calibration');
  const btnApplyCalibration = el('btnApplyCalibration');

  const configInputs = ['bpm', 'numerator', 'denominator', 'griddiv', 'triplets', 'countin', 'measures', 'coalesce', 'tolerance', 'rollfactor', 'rollmin', 'flamgap', 'templatetol', 'timingoffset'].map(el);
