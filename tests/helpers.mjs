// Pembantu tes: membaca berkas repo dan mengambil fungsi murni dari skrip browser
// (skrip itu bukan modul dan terbungkus IIFE, jadi tidak bisa di-import langsung).
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const read = (p) => readFileSync(join(ROOT, p), 'utf8');
export const exists = (p) => existsSync(join(ROOT, p));
export const list = (dir, ext) => readdirSync(join(ROOT, dir)).filter((f) => f.endsWith(ext));

// Ambil teks sebuah deklarasi `function nama(...) { ... }` dengan menghitung kurung kurawal.
export function extractFunction(src, name) {
  const start = src.indexOf('function ' + name + '(');
  if (start < 0) throw new Error('fungsi ' + name + ' tidak ditemukan');
  const open = src.indexOf('{', start);
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === '{') depth++;
    else if (src[i] === '}' && --depth === 0) return src.slice(start, i + 1);
  }
  throw new Error('kurung kurawal fungsi ' + name + ' tidak seimbang');
}

// Ambil satu baris `const nama = ...;` apa adanya.
export function extractConst(src, name) {
  const m = new RegExp('^\\s*(const ' + name + ' = [^\\n]*;)', 'm').exec(src);
  if (!m) throw new Error('const ' + name + ' tidak ditemukan');
  return m[1];
}

// Jalankan fungsi hasil ekstraksi di sandbox vm dan kembalikan fungsinya.
export function loadFunction(src, name, prelude) {
  return vm.runInNewContext((prelude || '') + '\n' + extractFunction(src, name) + '\n;' + name + ';');
}

export function num(src, re, label) {
  const m = re.exec(src);
  if (!m) throw new Error('pola tidak ditemukan: ' + label);
  return Number(m[1]);
}
