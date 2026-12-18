import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { read, extractConst, extractFunction, num } from './helpers.mjs';

const app = read('web/app.js');
const html = read('web/index.html');

test('transkrip sampel: berkas pendamping memakai nama dasar sampel dengan akhiran .txt', () => {
  const ctx = vm.createContext({});
  vm.runInContext(extractFunction(app, 'txtPath') + '\n' + extractFunction(app, 'baseName'), ctx);
  assert.equal(vm.runInContext("txtPath('voices/ayah.wav')", ctx), 'voices/ayah.txt');
  assert.equal(vm.runInContext("txtPath('voices/ibu.mp4')", ctx), 'voices/ibu.txt');
  assert.equal(vm.runInContext("txtPath('voices/muid.m4a')", ctx), 'voices/muid.txt');
  assert.equal(vm.runInContext("baseName('ayah.wav')", ctx), 'ayah');
  assert.equal(vm.runInContext("baseName('a-b_1.mp3')", ctx), 'a-b_1');
});

test('transkrip sampel: berkas .txt tidak dihitung sebagai profil suara', () => {
  const ctx = vm.createContext({});
  vm.runInContext(extractConst(app, 'FILE_RE') + '\n' + extractConst(app, 'TXT_RE'), ctx);
  assert.equal(vm.runInContext("FILE_RE.test('ayah.txt')", ctx), false);
  assert.equal(vm.runInContext("FILE_RE.test('ayah.wav')", ctx), true);
  assert.equal(vm.runInContext("TXT_RE.test('ayah.txt')", ctx), true);
  assert.equal(vm.runInContext("TXT_RE.test('ayah.wav')", ctx), false);
});

test('transkrip sampel: kolom unggah di tab Suara punya batas yang sama dengan MAX_REF_TEXT', () => {
  const max = num(app, /const MAX_REF_TEXT = (\d+)/, 'MAX_REF_TEXT');
  const m = /<textarea id='voiceText'[^>]*maxlength='(\d+)'/.exec(html);
  assert.ok(m, 'textarea voiceText tidak ada di index.html');
  assert.equal(Number(m[1]), max);
});

test('transkrip sampel: cache transkrip dikosongkan saat keluar', () => {
  const logout = extractFunction(app, 'logout');
  assert.ok(logout.includes('transcriptCache.clear()'), 'logout() harus mengosongkan transcriptCache');
});
