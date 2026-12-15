'use strict';

// Dimuat di <head> sebelum render agar tema pilihan pengguna tidak berkedip saat halaman dibuka.
(function () {
  var t = null;
  try { t = localStorage.getItem('vds.theme'); } catch (_) { /* abaikan */ }
  if (t === 'light' || t === 'dark') document.documentElement.dataset.theme = t;
})();
