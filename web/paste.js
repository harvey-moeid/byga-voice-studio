'use strict';

// Tempel naskah sekaligus ("nama: teks" per baris).
// Memakai draft, voices, MAX_TEXT, saveDraft, renderSpeakers, renderLines, say, showErr
// dari app.js, jadi berkas ini harus dimuat setelah app.js.
(function () {
  const LINE_RE = /^\s*([A-Za-z0-9_-]{1,32})\s*:\s*(.*)$/;
  const MAX_LINES = 20;
  const MAX_SPEAKERS = 3;
  const CHUNK = 350;
  const PAUSE_END = 400;
  const PAUSE_INNER = 150;
  const clean = (s) => s.replace(/\s+/g, ' ').trim();

  // Teks > MAX_TEXT dipecah per kalimat menjadi potongan <= CHUNK karakter.
  function splitText(text) {
    if (text.length <= MAX_TEXT) return [text];
    const out = [];
    let cur = '';
    const parts = text.match(/.+?[.!?…]+(?=\s|$)|.+$/g) || [text];
    for (let s of parts) {
      s = clean(s);
      while (s.length > CHUNK) {
        let cut = s.lastIndexOf(' ', CHUNK);
        if (cut < 1) cut = CHUNK;
        if (cur) { out.push(cur); cur = ''; }
        out.push(s.slice(0, cut).trim());
        s = s.slice(cut).trim();
      }
      if (!s) continue;
      if (cur && cur.length + 1 + s.length > CHUNK) { out.push(cur); cur = s; }
      else cur = cur ? cur + ' ' + s : s;
    }
    if (cur) out.push(cur);
    return out;
  }

  function parse(raw) {
    const items = [];
    const errors = [];
    raw.split(/\r?\n/).forEach((ln, i) => {
      if (!ln.trim()) return;
      const m = LINE_RE.exec(ln);
      if (m) items.push({ speaker: m[1].toLowerCase(), text: m[2] });
      else if (items.length) items[items.length - 1].text += ' ' + ln;
      else errors.push('Naskah baris ' + (i + 1) + ': mulai dengan "nama: teks".');
    });
    const lines = [];
    const names = [];
    let split = 0;
    items.forEach((it, i) => {
      const text = clean(it.text);
      if (!text) { errors.push('Ucapan ke-' + (i + 1) + ' (' + it.speaker + '): teks kosong.'); return; }
      if (!names.includes(it.speaker)) names.push(it.speaker);
      const chunks = splitText(text);
      if (chunks.length > 1) split += 1;
      chunks.forEach((c, j) => lines.push({ speaker: it.speaker, text: c, pause: j === chunks.length - 1 ? PAUSE_END : PAUSE_INNER }));
    });
    return { lines, names, errors, split };
  }

  function guessVoice(name) {
    const v = voices.find((x) => x.name.replace(/\.[^.]+$/, '') === name);
    return v ? v.path : '';
  }

  function apply(replace) {
    const box = document.getElementById('pasteText');
    if (!box.value.trim()) { say('Tempel naskah dulu.', 'err'); return; }
    const r = parse(box.value);
    const errs = r.errors.slice();
    const oldSpeakers = draft.speakers.filter((s) => s.name);
    const speakers = replace ? [] : oldSpeakers.map((s) => ({ name: s.name, voice: s.voice, refText: s.refText || '' }));
    const keep = replace ? [] : draft.lines.filter((l) => l.text.trim());
    r.names.forEach((n) => {
      if (speakers.some((s) => s.name === n)) return;
      const old = oldSpeakers.find((s) => s.name === n);
      const voice = (old && old.voice) || guessVoice(n);
      speakers.push({ name: n, voice, refText: old && old.voice === voice ? (old.refText || '') : '' });
    });
    if (speakers.length > MAX_SPEAKERS) errs.push('Karakter lebih dari ' + MAX_SPEAKERS + ': ' + speakers.map((s) => s.name).join(', ') + '.');
    if (keep.length + r.lines.length > MAX_LINES) {
      errs.push('Dialog jadi ' + (keep.length + r.lines.length) + ' baris (maks ' + MAX_LINES + '). Perpendek naskah atau pakai "Ganti dialog".');
    }
    if (errs.length) { say(errs.join('\n'), 'err'); return; }
    if (replace && draft.lines.some((l) => l.text.trim()) && !confirm('Ganti seluruh dialog saat ini dengan naskah ini?')) return;
    draft.speakers = speakers;
    draft.lines = keep.concat(r.lines);
    saveDraft();
    renderSpeakers();
    renderLines();
    box.value = '';
    const nov = speakers.filter((s) => !s.voice).map((s) => s.name);
    let msg = 'Naskah diterapkan: ' + r.lines.length + ' baris dari ' + r.names.length + ' karakter.';
    if (r.split) msg += ' ' + r.split + ' ucapan panjang dipecah per kalimat.';
    if (nov.length) msg += ' Pilih sampel suara untuk: ' + nov.join(', ') + '.';
    say(msg, nov.length ? 'err' : '');
  }

  document.getElementById('pasteReplace').addEventListener('click', () => apply(true));
  document.getElementById('pasteAppend').addEventListener('click', () => apply(false));
})();
