<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/logo-gelap.png">
    <img src="docs/logo-terang.png" alt="Voice Studio by moeidwae" width="600">
  </picture>
</p>

# byga-voice-studio

Voice Clone Dialogue Studio. Tahap saat ini: optimasi kecepatan render dialog multi-speaker VoxCPM2 di GitHub Actions CPU (`.github/workflows/dialog-parallel.yml`).

Antarmuka: PWA statis di folder `web/` (tab Render, Narasi, Suara, Riwayat), di-deploy manual lewat `.github/workflows/pages.yml`.

Dokumentasi:

- [docs/PRD.md](docs/PRD.md) — kebutuhan produk dan hasil benchmark aktual
- [docs/HANDOFF.md](docs/HANDOFF.md) — status pengerjaan, langkah berikutnya, dan hal yang mudah salah

Gunakan hanya suara milik sendiri atau yang sudah berizin.

## Pengujian

CI (`.github/workflows/ci.yml`) berjalan di setiap PR dan push ke `main`, tanpa secret dan tanpa menjalankan render atau deploy.

- `node --test tests/*.test.mjs` (Node 20+, tanpa dependensi): sintaks skrip web, larangan `innerHTML`/`eval`, token tidak masuk storage, CSP, kelengkapan cache service worker dan berkas yang dirujuk, konsistensi batas (600 karakter, 20 baris, 3 karakter, jeda, ref, timesteps, cfg) antara JS, HTML, dan workflow, perilaku pemecah teks, serta aturan workflow (permissions, penjaga pemilik, timeout, pin versi, regresi `actions: read` pada `pages.yml`).
- `actionlint` (v1.7.7, termasuk shellcheck pada blok `run:`). Kunci `concurrency.queue` di-ignore lewat `.github/actionlint.yaml` karena belum dikenal actionlint 1.7.x.

Jalankan lokal sebelum membuka PR: `node --test tests/*.test.mjs`.
