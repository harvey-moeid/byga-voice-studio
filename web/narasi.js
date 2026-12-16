'use strict';

// Mode Narasi: satu suara, teks panjang dipecah otomatis menjadi baris render.
// Memakai draft, voices, MAX_TEXT, saveDraft, renderSpeakers, renderLines, say, el, $ dari app.js
// (dimuat lebih dulu). Hasilnya masuk ke tab Render supaya masih bisa diedit sebelum dirender.
(function () {
  const MAX_LINES = 20;
  const NAME = 'narator';
  const CHARS_PER_SEC = 11; // perkiraan kasar dari uji render sebelumnya, bukan jaminan
  const KEY = 'vds.narration';
  const clean = (s) => s.replace(/\s+/g, ' ').trim();
  const pause = (v, def) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(5000, Math.max(0, n)) : def;
  };

  // Satu paragraf -> potongan <= limit karakter, dipecah di batas kalimat.
  function chunk(text, limit) {
    const out = [];
    let cur = '';
    const parts = text.match(/.+?[.!?…]+(?=\s|$)|.+$/g) || [text];
    for (let s of parts) {
      s = clean(s);
      if (!s) continue;
      while (s.length > limit) {
        let cut = s.lastIndexOf(' ', limit);
        if (cut < 1) cut = limit;
        if (cur) { out.push(cur); cur = ''; }
        out.push(s.slice(0, cut).trim());
        s = s.slice(cut).trim();
      }
      if (!s) continue;
      if (cur && cur.length + 1 + s.length > limit) { out.push(cur); cur = s; }
      else cur = cur ? cur + ' ' + s : s;
    }
    if (cur) out.push(cur);
    return out;
  }

  function plan() {
    const raw = $('narText').value.replace(/\r/g, '');
    const limit = Math.min(Number($('narChunk').value) || 350, MAX_TEXT);
    const para = pause($('narParaPause').value, 700);
    const sent = pause($('narSentPause').value, 150);
    const hasBlank = /\n\s*\n/.test(raw);
    const paras = (hasBlank ? raw.split(/\n\s*\n/) : raw.split('\n')).map(clean).filter(Boolean);
    const lines = [];
    paras.forEach((p) => {
      const cs = chunk(p, limit);
      cs.forEach((c, j) => lines.push({ speaker: NAME, text: c, pause: j === cs.length - 1 ? para : sent }));
    });
    return { lines, paras: paras.length, hasBlank, chars: lines.reduce((a, l) => a + l.text.length, 0) };
  }

  let planned = [];

  function refresh() {
    const p = plan();
    planned = p.lines;
    const parts = Math.max(1, Math.ceil(p.lines.length / MAX_LINES));
    const sel = $('narPart');
    const prev = Number(sel.value) || 1;
    sel.replaceChildren();
    for (let i = 1; i <= parts; i++) {
      const from = (i - 1) * MAX_LINES;
      const to = Math.min(i * MAX_LINES, p.lines.length);
      const chars = p.lines.slice(from, to).reduce((a, l) => a + l.text.length, 0);
      sel.append(el('option', { value: String(i), text: 'Bagian ' + i + ' dari ' + parts + ' (' + (to - from) + ' baris, perkiraan ' + Math.round(chars / CHARS_PER_SEC) + ' detik)' }));
    }
    sel.value = String(Math.min(prev, parts));
    $('narPartBox').hidden = parts < 2;
    $('narApply').disabled = !p.lines.length;
    let msg = 'Belum ada teks.';
    if (p.lines.length) {
      const longest = p.lines.reduce((a, l) => Math.max(a, l.text.length), 0);
      msg = p.chars + ' karakter, ' + p.paras + ' paragraf menjadi ' + p.lines.length + ' baris. Perkiraan audio ' + Math.round(p.chars / CHARS_PER_SEC) + ' detik (kasar), baris terpanjang sekitar ' + Math.round(longest / CHARS_PER_SEC) + ' detik.';
      if (parts > 1) msg += ' Lebih dari ' + MAX_LINES + ' baris, jadi dibagi ' + parts + ' bagian yang dirender satu per satu.';
      if (!p.hasBlank && p.paras > 1) msg += ' Tidak ada baris kosong, jadi tiap baris baru dianggap paragraf baru.';
    }
    $('narInfo').textContent = msg;
  }

  function fillVoices() {
    const sel = $('narVoice');
    const prev = sel.value;
    const cur = (draft.speakers.find((s) => s.name === NAME) || {}).voice;
    sel.replaceChildren(el('option', { value: '', text: '- pilih sampel -' }));
    voices.forEach((v) => sel.append(el('option', { value: v.path, text: v.name })));
    const want = [prev, cur].find((x) => x && voices.some((v) => v.path === x));
    sel.value = want || '';
  }

  function apply() {
    const voice = $('narVoice').value;
    if (!voices.some((v) => v.path === voice)) { say('Pilih sampel suara narator dulu.', 'err'); return; }
    refresh();
    if (!planned.length) { say('Tempel teks narasi dulu.', 'err'); return; }
    const parts = Math.ceil(planned.length / MAX_LINES);
    const part = Math.min(Math.max(1, Number($('narPart').value) || 1), parts);
    const slice = planned.slice((part - 1) * MAX_LINES, part * MAX_LINES);
    if (draft.lines.some((l) => l.text.trim()) && !confirm('Ganti seluruh dialog di tab Render dengan narasi ini?')) return;
    draft.speakers = [{ name: NAME, voice, refText: '' }];
    draft.lines = slice.map((l) => ({ speaker: l.speaker, text: l.text, pause: l.pause }));
    saveDraft();
    renderSpeakers();
    renderLines();
    document.querySelector('[data-tab="render"]').click();
    say('Narasi diterapkan: ' + slice.length + ' baris' + (parts > 1 ? ' (bagian ' + part + ' dari ' + parts + ')' : '') + '. Periksa lalu tekan Render dialog.');
  }

  function save() { try { localStorage.setItem(KEY, $('narText').value); } catch (_) { /* abaikan */ } }

  ['narText', 'narChunk', 'narParaPause', 'narSentPause'].forEach((id) => {
    ['input', 'change'].forEach((ev) => $(id).addEventListener(ev, () => { refresh(); if (id === 'narText') save(); }));
  });
  $('narApply').addEventListener('click', apply);
  document.querySelector('[data-tab="narration"]').addEventListener('click', () => { fillVoices(); refresh(); });
  try { $('narText').value = localStorage.getItem(KEY) || ''; } catch (_) { /* abaikan */ }
  refresh();
})();
