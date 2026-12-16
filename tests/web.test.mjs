import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read, exists, list, extractConst, extractFunction, loadFunction, num } from './helpers.mjs';

const JS = list('web', '.js');
const app = read('web/app.js');
const paste = read('web/paste.js');
const narasi = read('web/narasi.js');
const html = read('web/index.html');
const sw = read('web/sw.js');
const dialog = read('.github/workflows/dialog-parallel.yml');

// ---------- sintaks dan keamanan ----------
test('semua skrip web valid secara sintaks', () => {
  assert.ok(JS.length >= 7, 'skrip web hilang?');
  for (const f of JS) assert.doesNotThrow(() => new vm.Script(read('web/' + f), { filename: f }), f);
});

test('tidak ada API berbahaya (innerHTML, eval, document.write)', () => {
  const bad = /\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|eval\s*\(|new Function\s*\()/;
  for (const f of JS) {
    read('web/' + f).split('\n').forEach((ln, i) => {
      if (ln.trim().startsWith('//')) return;
      assert.ok(!bad.test(ln), f + ':' + (i + 1) + ' memakai API berbahaya: ' + ln.trim());
    });
  }
});

test('token tidak pernah ditulis ke storage browser', () => {
  for (const f of JS) {
    read('web/' + f).split('\n').forEach((ln, i) => {
      if (/(localStorage|sessionStorage|indexedDB|caches\.)/.test(ln)) {
        assert.ok(!/token/i.test(ln), f + ':' + (i + 1) + ' menyentuh storage dan kata token: ' + ln.trim());
      }
    });
  }
});

test('hanya api.github.com yang dipanggil dari halaman', () => {
  for (const f of JS) {
    if (f === 'sw.js') continue; // service worker hanya menangani same-origin (dicek di bawah)
    for (const m of read('web/' + f).matchAll(/\bfetch\(([^)]*)/g)) {
      assert.ok(/^\s*API\b/.test(m[1]), f + ': fetch ke tujuan selain API: ' + m[1]);
    }
  }
  assert.match(app, /const API = 'https:\/\/api\.github\.com'/);
});

test('service worker tidak menyentuh permintaan lintas origin', () => {
  assert.match(sw, /u\.origin !== self\.location\.origin\) return/);
});

test('index.html: CSP ketat, tanpa skrip atau handler inline', () => {
  const csp = /http-equiv='Content-Security-Policy' content="([^"]+)"/.exec(html);
  assert.ok(csp, 'CSP tidak ada');
  assert.match(csp[1], /default-src 'none'/);
  assert.match(csp[1], /connect-src https:\/\/api\.github\.com(;|$)/);
  assert.ok(!/unsafe-inline|unsafe-eval/.test(csp[1]), 'CSP melonggarkan inline/eval');
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html), 'ada <script> inline');
  assert.ok(!/\son[a-z]+\s*=/.test(html.replace(/<meta[^>]*>/g, '')), 'ada handler on* inline');
});

// ---------- integritas PWA ----------
function localRefs(src) {
  return [...src.matchAll(/\b(?:src|href)='([^']+)'/g)].map((m) => m[1]).filter((u) => !/^(https?:|data:|#|mailto:)/.test(u));
}

test('semua berkas yang dirujuk index.html ada', () => {
  for (const ref of localRefs(html)) assert.ok(exists('web/' + ref), 'tidak ada: web/' + ref);
});

test('manifest valid dan ikonnya ada', () => {
  const m = JSON.parse(read('web/manifest.webmanifest'));
  assert.ok(m.name && m.start_url && Array.isArray(m.icons) && m.icons.length > 0);
  for (const i of m.icons) assert.ok(exists('web/' + i.src.replace(/^\.\//, '')), 'ikon manifest hilang: ' + i.src);
});

test('daftar cache service worker lengkap dan semua berkasnya ada', () => {
  const arr = (name) => [...new RegExp('const ' + name + ' = \\[([^\\]]*)\\]').exec(sw)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  const core = arr('CORE');
  const icons = arr('ICONS');
  for (const f of [...core, ...icons]) if (f !== './') assert.ok(exists('web/' + f), 'sw.js merujuk berkas yang tidak ada: ' + f);
  for (const s of [...html.matchAll(/<script src='([^']+)'/g)].map((m) => m[1])) {
    if (s !== 'sw.js') assert.ok(core.includes(s), s + ' dimuat index.html tapi tidak ada di CORE sw.js');
  }
  assert.ok(core.includes('style.css') && core.includes('index.html'));
});

test('urutan skrip: app.js dimuat sebelum lapisan yang membungkusnya', () => {
  const order = [...html.matchAll(/<script src='([^']+)'/g)].map((m) => m[1]);
  const at = (f) => order.indexOf(f);
  for (const f of ['paste.js', 'outputs.js', 'narasi.js', 'ui.js']) {
    assert.ok(at(f) > at('app.js') && at('app.js') >= 0, f + ' harus setelah app.js');
  }
  assert.ok(at('ui.js') > at('outputs.js'), 'ui.js harus setelah outputs.js (membungkus showResults)');
});

// ---------- konstanta harus sama di JS, HTML, dan workflow ----------
const wf = {
  text: num(dialog, /\.text \| type == "string" and length > 0 and length <= (\d+)/, 'batas teks workflow'),
  lines: num(dialog, /\.dialogue \| type == "array" and length >= 1 and length <= (\d+)/, 'batas baris workflow'),
  speakers: num(dialog, /\.voices \| type == "object" and length >= 1 and length <= (\d+)/, 'batas speaker workflow')
};

test('batas karakter per baris sama di app.js, workflow, dan teks bantuan', () => {
  const maxText = num(app, /const MAX_TEXT = (\d+)/, 'MAX_TEXT');
  assert.equal(maxText, wf.text, 'MAX_TEXT app.js beda dengan validasi workflow');
  assert.ok(html.includes(maxText + ' karakter'), 'teks bantuan index.html tidak menyebut ' + maxText + ' karakter');
});

test('batas jumlah baris sama di app.js, paste.js, narasi.js, dan workflow', () => {
  assert.equal(num(app, /draft\.lines\.length > (\d+)\) errs/, 'validasi baris'), wf.lines);
  assert.equal(num(app, /draft\.lines\.length >= (\d+)\) \{ say\('Maksimal/, 'tombol + Baris'), wf.lines);
  assert.equal(num(app, /lines: d\.lines\.slice\(0, (\d+)\)/, 'loadDraft baris'), wf.lines);
  assert.equal(num(paste, /const MAX_LINES = (\d+)/, 'paste MAX_LINES'), wf.lines);
  assert.equal(num(narasi, /const MAX_LINES = (\d+)/, 'narasi MAX_LINES'), wf.lines);
});

test('batas jumlah karakter (speaker) sama di app.js, paste.js, dan workflow', () => {
  assert.equal(num(app, /draft\.speakers\.length > (\d+)\) errs/, 'validasi speaker'), wf.speakers);
  assert.equal(num(app, /draft\.speakers\.length >= (\d+)\) \{ say/, 'tombol + Karakter'), wf.speakers);
  assert.equal(num(app, /speakers: d\.speakers\.slice\(0, (\d+)\)/, 'loadDraft speaker'), wf.speakers);
  assert.equal(num(paste, /const MAX_SPEAKERS = (\d+)/, 'paste MAX_SPEAKERS'), wf.speakers);
});

test('rentang pengaturan (jeda, ref, timesteps, cfg) konsisten di JS, HTML, dan workflow', () => {
  assert.ok(dialog.includes('. <= 5000'), 'workflow: batas jeda bukan 5000');
  assert.ok(app.includes('l.pause > 5000') && app.includes("max: 5000"), 'app.js: batas jeda bukan 5000');
  assert.ok(narasi.includes('Math.min(5000'), 'narasi.js: batas jeda bukan 5000');
  assert.ok(/id='narParaPause'[^>]*max='5000'/.test(html) && /id='narSentPause'[^>]*max='5000'/.test(html));
  assert.ok(/id='ref'[^>]*min='3' max='20'/.test(html) && app.includes('draft.ref < 3 || draft.ref > 20') && dialog.includes('^([3-9]|1[0-9]|20)$'));
  assert.ok(/id='ts'[^>]*min='1' max='20'/.test(html) && app.includes('draft.ts < 1 || draft.ts > 20') && dialog.includes('. >= 1 and . <= 20 and . == floor'));
  assert.ok(/id='cfg'[^>]*min='0' max='5'/.test(html) && app.includes('draft.cfg < 0 || draft.cfg > 5') && dialog.includes('. >= 0 and . <= 5'));
});

test('batas transkrip sampel sama di app.js dan workflow', () => {
  const max = num(app, /const MAX_REF_TEXT = (\d+)/, 'MAX_REF_TEXT');
  assert.equal(max, num(dialog, /length >= 1 and length <= (\d+)\)\)\)\)/, 'batas ref_texts workflow'));
  assert.ok(html.includes(max + ' karakter'), 'petunjuk index.html tidak menyebut batas transkrip');
});

test('buildInput(): ref_texts hanya memuat karakter bertranskrip, spasi dirapikan', () => {
  const ctx = vm.createContext({});
  vm.runInContext(extractConst(app, 'normText') + '\n' + extractFunction(app, 'buildInput'), ctx);
  ctx.draft = {
    ref: 8, ts: 10, cfg: 2,
    speakers: [{ name: 'ayah', voice: 'voices/ayah.wav', refText: '  Halo,\n apa   kabar?  ' }, { name: 'ibu', voice: 'voices/ibu.wav', refText: '   ' }],
    lines: [{ speaker: 'ayah', text: 'Halo.', pause: 400 }]
  };
  assert.deepEqual(plain(vm.runInContext('buildInput()', ctx).ref_texts), { ayah: 'Halo, apa kabar?' });
  ctx.draft.speakers[0].refText = '';
  assert.ok(!('ref_texts' in vm.runInContext('buildInput()', ctx)), 'tanpa transkrip, ref_texts tidak boleh ada');
});

test('pilihan panjang baris Narasi tidak melebihi MAX_TEXT dan bawaannya ada', () => {
  const maxText = num(app, /const MAX_TEXT = (\d+)/, 'MAX_TEXT');
  const sel = /<select id='narChunk'>([\s\S]*?)<\/select>/.exec(html);
  assert.ok(sel, 'select narChunk tidak ada');
  const opts = [...sel[1].matchAll(/<option value='(\d+)'( selected)?/g)];
  assert.ok(opts.length >= 2);
  for (const o of opts) assert.ok(Number(o[1]) <= maxText, 'opsi ' + o[1] + ' > MAX_TEXT');
  assert.equal(opts.filter((o) => o[2]).length, 1, 'harus ada tepat satu opsi bawaan');
  assert.equal(Number(opts.find((o) => o[2])[1]), num(narasi, /\$\('narChunk'\)\.value\) \|\| (\d+)/, 'bawaan narasi.js'), 'bawaan select beda dengan fallback narasi.js');
});

// ---------- perilaku pemecah teks ----------
const SAMPLE = [
  'Pagi itu kota masih sepi. Matahari baru naik di balik gedung-gedung tua! Di sudut jalan, sebuah warung kecil mulai membuka pintunya.',
  'Apakah kamu pernah menunggu sesuatu yang tidak kunjung datang? Aku pernah… dan rasanya lama sekali, seperti jam yang berhenti berdetak di ruang tamu rumah nenek.',
  'Seorang penjual kopi berjalan pelan sambil menyapa setiap orang yang ia temui di jalan, lalu menuangkan kopi panas ke gelas-gelas kecil tanpa terburu-buru sedikit pun.'
].join(' ');
const squash = (s) => s.replace(/\s+/g, ' ').trim();
// Array dari sandbox vm berasal dari realm lain; normalkan sebelum deepEqual.
const plain = (a) => JSON.parse(JSON.stringify(a));

test('narasi.js chunk(): panjang, urutan, dan isi terjaga', () => {
  const chunk = loadFunction(narasi, 'chunk', extractConst(narasi, 'clean'));
  for (const limit of [150, 250, 350, 500]) {
    const out = chunk(SAMPLE, limit);
    assert.ok(out.length >= 1);
    for (const c of out) {
      assert.ok(c.length > 0 && c.length <= limit, 'potongan ' + c.length + ' > ' + limit);
      assert.equal(c, c.trim());
    }
    assert.equal(out.join(' '), squash(SAMPLE), 'isi berubah untuk limit ' + limit);
  }
});

test('narasi.js chunk(): memecah di akhir kalimat bila kalimatnya muat', () => {
  const chunk = loadFunction(narasi, 'chunk', extractConst(narasi, 'clean'));
  const out = chunk(SAMPLE, 250);
  assert.ok(out.length > 1);
  for (const c of out.slice(0, -1)) assert.match(c, /[.!?…]$/, 'potongan tidak berakhir di batas kalimat: ' + c);
});

test('narasi.js chunk(): kata tanpa spasi lebih panjang dari limit dipotong keras', () => {
  const chunk = loadFunction(narasi, 'chunk', extractConst(narasi, 'clean'));
  const word = 'a'.repeat(700);
  const out = chunk(word, 300);
  assert.ok(out.every((c) => c.length <= 300 && c.length > 0));
  assert.equal(out.join(''), word);
  assert.deepEqual(plain(chunk('', 300)), []);
  assert.deepEqual(plain(chunk('   ', 300)), []);
});

test('paste.js splitText(): teks pendek utuh, teks panjang dipecah <= CHUNK', () => {
  const prelude = [
    'const MAX_TEXT = ' + num(app, /const MAX_TEXT = (\d+)/, 'MAX_TEXT') + ';',
    extractConst(paste, 'CHUNK'),
    extractConst(paste, 'clean')
  ].join('\n');
  const splitText = loadFunction(paste, 'splitText', prelude);
  const chunkLimit = num(paste, /const CHUNK = (\d+)/, 'CHUNK');
  assert.deepEqual(plain(splitText('Halo, apa kabar?')), ['Halo, apa kabar?']);
  const long = (SAMPLE + ' ').repeat(2).trim();
  assert.ok(long.length > 600);
  const out = splitText(long);
  assert.ok(out.length > 1);
  for (const c of out) assert.ok(c.length > 0 && c.length <= chunkLimit, 'potongan ' + c.length + ' > ' + chunkLimit);
  assert.equal(out.join(' '), squash(long));
});

test('paste.js: pemecah tidak menghasilkan potongan yang melebihi MAX_TEXT', () => {
  const chunkLimit = num(paste, /const CHUNK = (\d+)/, 'CHUNK');
  assert.ok(chunkLimit <= num(app, /const MAX_TEXT = (\d+)/, 'MAX_TEXT'));
});
