'use strict';

// ---------- wiring ----------
  btnRecord.addEventListener('click', startSession);
  btnStop.addEventListener('click', stopSessionEarly);
  btnPlay.addEventListener('click', playQuantized);
  btnAddExample.addEventListener('click', addLabeledExample);
  btnClearExamples.addEventListener('click', clearExamples);
  btnCopyExamples.addEventListener('click', copyExamplesJSON);
  btnApplyCalibration.addEventListener('click', applyCalibration);

  // Copy the notation line as RICH text (HTML): one line, in the 2006Trommelfont
  // family, with the Bold / Italic runs (rests, time signature) marked as such —
  // so a paste into Word lands as finished notation, not as Latin letters.
  // Uses a hidden contenteditable + execCommand so it also works over file://.
  function copyTrommelfontRich(score) {
    const holder = document.createElement('div');
    holder.setAttribute('contenteditable', 'true');
    holder.style.position = 'fixed';
    holder.style.left = '-9999px';
    holder.style.whiteSpace = 'nowrap';
    // Black notes on a plain background: without this the browser copies the
    // page's own light-on-dark colours along with the text.
    holder.style.color = '#000';
    holder.style.background = '#fff';
    holder.innerHTML = trommelfontHtml(score, '20pt', 'color:#000;background:transparent;');
    document.body.appendChild(holder);
    const range = document.createRange();
    range.selectNodeContents(holder);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (err) { ok = false; }
    sel.removeAllRanges();
    document.body.removeChild(holder);
    return ok;
  }

  const btnCopyTF = el('btnCopyTF');
  if (btnCopyTF) btnCopyTF.addEventListener('click', () => {
    if (!lastNotationScore) return;
    const ok = copyTrommelfontRich(lastNotationScore);
    if (!ok) { // last-resort plain-text copy
      const ta = el('tfString');
      ta.select();
      try { document.execCommand('copy'); } catch (err) { /* user can still select manually */ }
    }
    const prev = btnCopyTF.textContent;
    btnCopyTF.textContent = ok ? 'Copied (with font) \u2713' : 'Copied text only \u2713';
    setTimeout(() => { btnCopyTF.textContent = prev; }, 1400);
  });

  // Info tooltips open to the right by default; near the right edge of the
  // window they flip to open leftwards so they stay on screen.
  document.querySelectorAll('.info').forEach((node) => {
    const place = () => node.classList.toggle('flip', node.getBoundingClientRect().left + 320 > window.innerWidth);
    node.addEventListener('mouseenter', place);
    node.addEventListener('focus', place);
  });

  renderExamplesList();
