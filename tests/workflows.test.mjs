import { test } from 'node:test';
import assert from 'node:assert/strict';
import { read, list } from './helpers.mjs';

const FILES = list('.github/workflows', '.yml');
const src = Object.fromEntries(FILES.map((f) => [f, read('.github/workflows/' + f)]));

test('ada workflow yang diharapkan', () => {
  for (const f of ['pages.yml', 'dialog-parallel.yml', 'ci.yml']) assert.ok(FILES.includes(f), f + ' hilang');
});

test('setiap workflow mendeklarasikan permissions tingkat atas', () => {
  for (const [f, s] of Object.entries(src)) assert.match(s, /^permissions:/m, f + ' tanpa permissions');
});

test('tidak ada pull_request_target', () => {
  for (const [f, s] of Object.entries(src)) assert.ok(!/pull_request_target/.test(s), f + ' memakai pull_request_target');
});

test('workflow yang memakai secret hanya bisa dipicu manual oleh pemilik', () => {
  for (const [f, s] of Object.entries(src)) {
    if (!/\bsecrets\.(?!GITHUB_TOKEN)/.test(s)) continue;
    assert.match(s, /^on:\s*\n\s+workflow_dispatch:/m, f + ' memakai secret tapi pemicunya bukan hanya workflow_dispatch');
    assert.ok(s.includes('github.actor == github.repository_owner'), f + ' tanpa penjaga pemilik');
    assert.ok(s.includes('github.triggering_actor == github.repository_owner'), f + ' tanpa penjaga triggering_actor');
  }
});

test('setiap job punya timeout-minutes', () => {
  for (const [f, s] of Object.entries(src)) {
    const jobs = (s.match(/^\s+runs-on:/gm) || []).length;
    const timeouts = (s.match(/^\s+timeout-minutes:/gm) || []).length;
    assert.equal(timeouts, jobs, f + ': ' + jobs + ' job tetapi ' + timeouts + ' timeout-minutes');
  }
});

test('action pihak ketiga tidak memakai ref mengambang', () => {
  for (const [f, s] of Object.entries(src)) {
    for (const m of s.matchAll(/^\s*-?\s*uses:\s*([^\s#]+)/gm)) {
      assert.ok(!/@(main|master|latest|HEAD)$/i.test(m[1]), f + ': ' + m[1] + ' memakai ref mengambang');
      assert.ok(/@/.test(m[1]), f + ': ' + m[1] + ' tanpa versi');
    }
  }
});

test('pages.yml: regresi deploy-pages "Found 0 artifact(s)"', () => {
  const s = src['pages.yml'];
  assert.ok(!/^\s+actions:\s*read/m.test(s), 'jangan tambahkan "actions: read": run dengan izin itu gagal menemukan artifact');
  assert.match(s, /^\s+pages:\s*write/m);
  assert.match(s, /^\s+id-token:\s*write/m);
  assert.match(s, /path:\s*web\s*$/m);
});

test('dialog-parallel.yml: backend dan model di-pin', () => {
  const s = src['dialog-parallel.yml'];
  assert.match(s, /BACKEND_COMMIT:\s*[0-9a-f]{40}\b/);
  assert.match(s, /MODEL_REV:\s*[0-9a-f]{40}\b/, 'MODEL_REV harus hash commit 40 hex, bukan nama cabang seperti main');
  assert.match(s, /BASE_SHA:\s*[0-9a-f]{64}\b/);
  assert.match(s, /ACOUSTIC_SHA:\s*[0-9a-f]{64}\b/);
  assert.match(s, /^permissions:\s*\{\}/m, 'harus permissions: {}');
});

test('dialog-parallel.yml: mode kloning dengan transkrip memakai flag berpasangan dan fallback -r', () => {
  const s = src['dialog-parallel.yml'];
  assert.match(s, /CLONE=\(--prompt-wav ref\.wav --prompt-text "\$REF_TEXT"\)/, 'mode prompt harus memberi kedua flag bersama');
  assert.match(s, /CLONE=\(-r ref\.wav\)/, 'fallback -r hilang');
  assert.match(s, /"\$\{CLONE\[@\]\}"/, 'perintah CLI harus memakai array CLONE');
  const cmd = s.slice(s.indexOf('voxcpm2-cli" --cpu'), s.indexOf('"$VOX/models/$BASE_GGUF"'));
  assert.ok(!/\s-r\s/.test(cmd), '-r tidak boleh dipasang tetap di perintah: -r diabaikan bila prompt dipakai');
  assert.ok(!/--prompt-(wav|text)/.test(cmd), 'flag prompt hanya lewat array CLONE');
  assert.match(s, /\.ref_texts/, 'validasi ref_texts hilang');
});

test('ci.yml: hanya baca, tanpa secret', () => {
  const s = src['ci.yml'];
  assert.match(s, /^permissions:\s*\n\s+contents:\s*read\s*$/m);
  assert.ok(!/\bsecrets\.(?!GITHUB_TOKEN)/.test(s), 'CI tidak boleh memakai secret');
});

test('actionlint: satu-satunya pengabaian hanyalah kunci concurrency.queue', () => {
  const cfg = read('.github/actionlint.yaml');
  const patterns = [...cfg.matchAll(/^\s+-\s+'([^']+)'/gm)].map((m) => m[1]);
  assert.deepEqual(patterns, ['unexpected key "queue" for "concurrency" section.*'], 'jangan menambah pengabaian tanpa alasan tertulis');
  assert.ok(!/^\s+ignore:\s*$/m.test(cfg.replace(/paths:[\s\S]*?ignore:/, '')), 'hanya satu blok ignore yang diizinkan');
});
