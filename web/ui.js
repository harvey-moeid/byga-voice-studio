'use strict';

// Lapisan tampilan PWA untuk Android. Tidak mengubah logika aplikasi: hanya membungkus fungsi global
// dari app.js (dimuat lebih dulu) untuk skeleton, empty state, error state, tema, pasang aplikasi,
// pembaruan service worker, dan notifikasi lokal.
// Memakai $, el, say, showErr, loadHistory, refreshVoices, renderVoices, showResults dari app.js.
(function () {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = document.documentElement;
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* abaikan */ } }
  };

  // ---------- empty, error, skeleton ----------
  const ICON = {
    empty: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><path d='M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z'/></svg>",
    error: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'><circle cx='12' cy='12' r='9'/><path d='M12 8v5M12 16.5v.01'/></svg>"
  };
  function icon(kind) {
    const d = new DOMParser().parseFromString(ICON[kind], 'image/svg+xml');
    return document.importNode(d.documentElement, true);
  }
  function showState(box, kind, title, text, label, action) {
    const kids = [icon(kind), el('h3', { text: title }), el('p', { text })];
    if (label) kids.push(el('button', { type: 'button', class: 'tonal', text: label, onclick: action }));
    box.replaceChildren(el('div', { class: 'state ' + kind }, ...kids));
    box.hidden = false;
  }
  function skeleton(box, n) {
    box.replaceChildren(...Array.from({ length: n }, () => el('div', { class: 'skel' })));
    box.hidden = false;
  }
  function stopSkeleton(box) {
    box.hidden = true;
    box.replaceChildren();
  }

  // Riwayat job
  const origHistory = loadHistory;
  loadHistory = async function () {
    const skel = $('historySkel');
    const state = $('historyState');
    const list = $('historyList');
    state.hidden = true;
    list.hidden = true;
    skeleton(skel, 4);
    try {
      await origHistory();
      if (!list.querySelector('span')) {
        list.replaceChildren();
        showState(state, 'empty', 'Belum ada job', 'Hasil render akan muncul di sini setelah Anda membuat dialog atau narasi.');
      } else {
        list.hidden = false;
      }
    } catch (e) {
      showState(state, 'error', 'Gagal memuat riwayat', e.message, 'Coba lagi', () => loadHistory());
    } finally {
      stopSkeleton(skel);
    }
  };

  // Profil suara
  const origRefresh = refreshVoices;
  refreshVoices = async function () {
    const skel = $('voicesSkel');
    const state = $('voicesState');
    state.hidden = true;
    skeleton(skel, 3);
    try {
      await origRefresh();
    } catch (e) {
      showState(state, 'error', 'Gagal memuat sampel suara', e.message, 'Coba lagi', () => refreshVoices().then(renderVoices).catch(showErr));
      throw e;
    } finally {
      stopSkeleton(skel);
    }
  };
  const origRenderVoices = renderVoices;
  renderVoices = function () {
    origRenderVoices();
    const list = $('voiceList');
    const state = $('voicesState');
    if (!list.querySelector('span')) {
      list.replaceChildren();
      list.hidden = true;
      showState(state, 'empty', 'Belum ada sampel suara', 'Unggah sampel di bawah untuk membuat profil suara pertama Anda.');
    } else {
      list.hidden = false;
      state.hidden = true;
    }
  };

  // Setelah hasil muncul, gulir ke kartu hasil (di Riwayat hasil ada di bawah daftar).
  const origShow = showResults;
  showResults = async function (jobId, runId) {
    await origShow(jobId, runId);
    const r = $('results');
    if (r.children.length) r.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  // Tombol "Hapus" dibuat oleh app.js tanpa kelas khusus; beri tanda agar bisa diberi gaya bahaya.
  new MutationObserver(() => {
    document.querySelectorAll('button:not(.danger)').forEach((b) => {
      if (b.textContent.trim() === 'Hapus') b.classList.add('danger');
    });
  }).observe(document.body, { childList: true, subtree: true });

  // ---------- toast (#msg): pesan biasa hilang sendiri, pesan galat menunggu diketuk ----------
  const msg = $('msg');
  let msgTimer = null;
  new MutationObserver(() => {
    clearTimeout(msgTimer);
    if (msg.textContent.trim() && !msg.classList.contains('err')) {
      msgTimer = setTimeout(() => { msg.textContent = ''; }, 6000);
    }
  }).observe(msg, { childList: true, characterData: true, subtree: true });
  msg.addEventListener('click', () => { msg.textContent = ''; });

  // ---------- tema ----------
  const metas = Array.from(document.querySelectorAll("meta[name='theme-color']"));
  metas.forEach((m) => { m.dataset.orig = m.content; });
  function syncThemeColor() {
    const t = root.dataset.theme;
    metas.forEach((m) => { m.content = t ? (t === 'dark' ? '#0B1220' : '#F8FAFC') : m.dataset.orig; });
  }
  syncThemeColor();
  $('themeBtn').addEventListener('click', () => {
    const dark = root.dataset.theme ? root.dataset.theme === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    const next = dark ? 'light' : 'dark';
    root.dataset.theme = next;
    store.set('vds.theme', next);
    syncThemeColor();
  });

  // ---------- logo: sembunyikan bila berkas ikon belum diunggah ----------
  document.querySelectorAll('img.logo, img.hero-logo').forEach((img) => {
    const hide = () => { img.hidden = true; };
    img.addEventListener('error', hide);
    if (img.complete && img.naturalWidth === 0) hide();
  });

  // ---------- offline ----------
  function net() { $('offline').hidden = navigator.onLine; }
  window.addEventListener('online', net);
  window.addEventListener('offline', net);
  net();

  // ---------- pasang ke layar utama ----------
  let deferred = null;
  const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const showInstall = (on) => document.querySelectorAll('.js-install').forEach((b) => { b.hidden = !on; });
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    if (!standalone()) showInstall(true);
  });
  document.querySelectorAll('.js-install').forEach((b) => b.addEventListener('click', async () => {
    if (!deferred) return;
    deferred.prompt();
    try { await deferred.userChoice; } catch (_) { /* abaikan */ }
    deferred = null;
    showInstall(false);
  }));
  window.addEventListener('appinstalled', () => {
    deferred = null;
    showInstall(false);
    say('Aplikasi terpasang di layar utama.');
  });

  // ---------- notifikasi lokal saat render selesai ----------
  // Ini notifikasi lokal dari halaman yang masih hidup, bukan Web Push: aplikasi ini tanpa server,
  // jadi tidak ada yang bisa mengirim push saat aplikasi tertutup sepenuhnya.
  const bell = $('notifBtn');
  const canNotify = 'Notification' in window && 'serviceWorker' in navigator;
  function bellOn() {
    const on = canNotify && Notification.permission === 'granted' && store.get('vds.notify') === '1';
    bell.setAttribute('aria-pressed', String(on));
    bell.setAttribute('aria-label', on ? 'Matikan notifikasi selesai render' : 'Aktifkan notifikasi selesai render');
    return on;
  }
  if (canNotify) {
    bell.hidden = false;
    bellOn();
    bell.addEventListener('click', async () => {
      if (Notification.permission === 'denied') { say('Notifikasi diblokir. Aktifkan lewat pengaturan situs di Chrome.', 'err'); return; }
      if (bellOn()) { store.set('vds.notify', '0'); bellOn(); say('Notifikasi dimatikan.'); return; }
      const p = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
      if (p === 'granted') {
        store.set('vds.notify', '1');
        bellOn();
        say('Notifikasi aktif. Anda diberi tahu saat render selesai, selama aplikasi masih berjalan di latar belakang.');
      } else {
        bellOn();
      }
    });
  }
  async function notifyDone(kind) {
    if (!bellOn() || !document.hidden) return;
    try {
      const reg = await navigator.serviceWorker.ready;
      await reg.showNotification(kind === 'completed' ? 'Render selesai' : 'Render gagal', {
        body: $('status').textContent.slice(0, 140),
        icon: 'icons/icon-192.png',
        tag: 'vds-job'
      });
    } catch (_) { /* abaikan */ }
  }
  let prev = '';
  new MutationObserver(() => {
    const c = $('status').className;
    let cur = '';
    if (c.includes('completed')) cur = 'completed';
    else if (c.includes('failed')) cur = 'failed';
    else if (c.includes('queued') || c.includes('running')) cur = 'busy';
    if ((cur === 'completed' || cur === 'failed') && prev === 'busy') notifyDone(cur);
    prev = cur;
  }).observe($('status'), { attributes: true, attributeFilter: ['class'] });

  // ---------- pembaruan service worker ----------
  // Versi baru menunggu persetujuan pengguna karena memuat ulang menghapus token dari memori.
  let waiting = null;
  let updating = false;
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then((reg) => {
      const offer = (w) => { waiting = w; $('updateBar').hidden = false; };
      if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const w = reg.installing;
        if (!w) return;
        w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w);
        });
      });
      setInterval(() => reg.update().catch(() => { /* abaikan */ }), 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) reg.update().catch(() => { /* abaikan */ });
      });
    }).catch(() => { /* abaikan */ });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (updating) location.reload(); });
  }
  $('updateBtn').addEventListener('click', () => {
    if (!waiting) return;
    updating = true;
    waiting.postMessage({ type: 'SKIP_WAITING' });
  });
  $('updateLater').addEventListener('click', () => { $('updateBar').hidden = true; });
})();
