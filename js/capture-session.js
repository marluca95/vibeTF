'use strict';

// ---------- audio ----------
  function ensureAudio() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function scheduleClick(time, accent) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = accent ? 1400 : 900;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.35 : 0.2, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.05);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(time);
    osc.stop(time + 0.06);
  }

  function scheduleStrokeClick(time, channel, uncertain) {
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = channel === 'L' ? 520 : 780;
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(uncertain ? 0.22 : 0.3, time + 0.002);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.06);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(time);
    osc.stop(time + 0.07);
  }

  // ---------- config ----------
  function readConfig() {
    return {
      bpm: clamp(parseFloat(el('bpm').value) || 92, 30, 220),
      numerator: parseInt(el('numerator').value, 10),
      denominator: parseInt(el('denominator').value, 10),
      gridDivision: parseInt(el('griddiv').value, 10),
      includeTriplets: el('triplets').checked,
      countInBars: clamp(parseInt(el('countin').value, 10) || 0, 0, 8),
      measures: clamp(parseInt(el('measures').value, 10) || 4, 1, 32),
      coalesceMs: clamp(parseFloat(el('coalesce').value) || 12, 3, 80),
      tolerance: clamp(parseFloat(el('tolerance').value) || 0.3, 0.05, 0.6),
      rollFactor: clamp(parseFloat(el('rollfactor').value) || 1.4, 1.0, 3.0),
      rollMinStrokes: clamp(parseInt(el('rollmin').value, 10) || 5, 3, 30),
      flamMaxGapMs: clamp(parseFloat(el('flamgap').value) || 45, 10, 150),
      templateTolerance: clamp(parseFloat(el('templatetol').value) || 0.45, 0.1, 1.0),
      timingOffsetMs: clamp(parseFloat(el('timingoffset').value) || 0, -100, 100)
    };
  }

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  // ---------- key capture ----------
  const KEY_MAP = { KeyD: 'L', KeyF: 'L', KeyJ: 'R', KeyK: 'R' };

  window.addEventListener('keydown', (e) => {
    const activeTag = (document.activeElement && document.activeElement.tagName) || '';
    if (activeTag === 'INPUT' || activeTag === 'SELECT' || activeTag === 'TEXTAREA') return;
    const channel = KEY_MAP[e.code];
    if (!channel) return;
    if (e.repeat) return;
    if (!audioCtx) return; // audio not initialized yet — click Record first

    const t = audioCtx.currentTime;
    const coalesceSec = clamp(parseFloat(el('coalesce').value) || 12, 3, 80) / 1000;
    if (t - lastAccepted[channel] < coalesceSec) return; // bounce / accidental double, discard
    lastAccepted[channel] = t;

    flashPad(channel);
    if (sessionActive) rawLog.push({ channel, t });
  });

  function flashPad(channel) {
    const padEl = channel === 'L' ? padL : padR;
    padEl.classList.add('active');
    clearTimeout(padEl._t);
    padEl._t = setTimeout(() => padEl.classList.remove('active'), 90);
  }

  // ---------- session lifecycle ----------
  function startSession() {
    const cfg = readConfig();
    ensureAudio();

    rawLog = [];
    lastAccepted = { L: -Infinity, R: -Infinity };
    clearViz();
    statsEl.textContent = '';

    numerator = cfg.numerator;
    const quarterSec = 60 / cfg.bpm;
    beatUnitSec = quarterSec * 4 / cfg.denominator;
    totalCountInBeats = cfg.countInBars * cfg.numerator;
    totalRecordBeats = cfg.measures * cfg.numerator;
    totalBeats = totalCountInBeats + totalRecordBeats;

    const leadIn = 0.15;
    sessionStartAudioTime = audioCtx.currentTime + leadIn;
    recordStartTime = sessionStartAudioTime + totalCountInBeats * beatUnitSec;
    recordEndTime = recordStartTime + totalRecordBeats * beatUnitSec;

    beatIndex = 0;
    nextBeatTime = sessionStartAudioTime;
    sessionActive = true;

    schedulerTimer = setInterval(schedulerTick, SCHEDULER_INTERVAL_MS);
    const endDelayMs = Math.max(0, (recordEndTime - audioCtx.currentTime) * 1000) + 40;
    endTimer = setTimeout(endSession, endDelayMs);

    startStatusLoop();
    setButtons({ recording: true });
  }

  function schedulerTick() {
    while (beatIndex < totalBeats && nextBeatTime < audioCtx.currentTime + SCHEDULE_AHEAD) {
      scheduleClick(nextBeatTime, beatIndex % numerator === 0);
      beatIndex++;
      nextBeatTime += beatUnitSec;
    }
    if (beatIndex >= totalBeats && schedulerTimer) {
      clearInterval(schedulerTimer);
      schedulerTimer = null;
    }
  }

  function stopSessionEarly() {
    if (!sessionActive) return;
    clearTimeout(endTimer);
    recordEndTime = Math.max(recordStartTime, audioCtx.currentTime);
    endSession();
  }

  function endSession() {
    sessionActive = false;
    if (schedulerTimer) { clearInterval(schedulerTimer); schedulerTimer = null; }
    stopStatusLoop();
    setButtons({ recording: false });
    runQuantizationAndRender();
  }

  function setButtons({ recording }) {
    btnRecord.disabled = recording;
    btnStop.disabled = !recording;
    configInputs.forEach((i) => { i.disabled = recording; });
    if (!recording) btnPlay.disabled = lastQuantized.length === 0;
  }

  // ---------- status ----------
  function startStatusLoop() {
    statusTimer = setInterval(() => {
      const now = audioCtx.currentTime;
      if (now < recordStartTime) {
        const beatsIn = Math.max(0, now - sessionStartAudioTime) / beatUnitSec;
        const bar = Math.floor(beatsIn / numerator) + 1;
        const totalBars = Math.max(1, Math.ceil(totalCountInBeats / numerator));
        statusEl.textContent = 'Count-in — bar ' + Math.min(bar, totalBars) + ' / ' + totalBars;
      } else if (now < recordEndTime) {
        const beatsIn = (now - recordStartTime) / beatUnitSec;
        const bar = Math.floor(beatsIn / numerator) + 1;
        statusEl.textContent = 'Recording — bar ' + bar + ' / ' + (totalRecordBeats / numerator);
      } else {
        statusEl.textContent = 'Done';
      }
    }, 80);
  }

  function stopStatusLoop() {
    if (statusTimer) { clearInterval(statusTimer); statusTimer = null; }
    statusEl.textContent = 'Done';
  }
