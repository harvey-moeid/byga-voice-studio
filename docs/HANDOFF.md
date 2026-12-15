# Handoff Pengerjaan — Voice Clone Dialogue Studio

Tanggal: 2026-12-15
Dokumen pasangan: [PRD.md](PRD.md)

## 1. Ringkasan satu paragraf

Pipeline render dialog multi-speaker (maks 3) berbasis VoxCPM2 di GitHub Actions CPU sudah berjalan end-to-end lewat dispatch manual: naskah dan sampel suara dibaca dari repo storage privat, tiap baris dibuat di runner terpisah, lalu digabung menjadi WAV/MP3 dan disimpan kembali ke storage privat. RAM aman, tetapi kecepatan (RTF ~10 per baris) belum memenuhi target (maks 5), dan kualitas suara belum dinilai. PWA (folder `web/`, token di memori) sudah ada dengan tab Render, Suara, dan Riwayat; tab Narasi ada di branch `feat/narasi` dan belum di-merge. Keputusan final API broker belum dicatat.

## 2. Repositori dan akses

| Repo | Visibilitas | Fungsi |
|---|---|---|
| `harvey-moeid/byga-voice-studio` | Publik | Workflow dan dokumentasi (repo ini) |
| `harvey-moeid/byga-voice-storage` | Privat | `voices/`, `jobs/<job_id>/input.json`, hasil render |

Secret yang dipakai workflow: `STORAGE_TOKEN` (di repo studio; dipakai untuk membaca/menulis repo storage). Jangan mencetaknya ke log.

Isi `voices/` saat ini: `ayah.wav`, `ibu.mp4`, `anak.mp4`. Sampel `.mp4` dibaca sebagai audio saja (`ffmpeg -vn`).

## 3. Workflow

Semua workflow: `workflow_dispatch` dengan input `job_id`, hanya berjalan jika pemicunya pemilik repo, `permissions: {}`.

| File | Fungsi | Catatan |
|---|---|---|
| `benchmark.yml` | Benchmark satu speaker (job `bench-01`) | Tahap 1 |
| `dialog.yml` | Dialog berurutan dalam satu runner | Baseline RTF ~10 |
| `tune.yml` | Bandingkan `timesteps`/`cfg` pada satu kalimat | Job `tune-01` |
| `dialog-parallel.yml` | Dialog paralel: prepare -> build (cache) -> gen (matrix per baris) -> merge | **Yang dipakai ke depan** |

Menjalankan: dispatch `dialog-parallel.yml` dengan `job_id` = nama folder di `jobs/` repo storage. Hasil muncul di `jobs/<job_id>/runs/<run_id>/` (`output.wav`, `output.mp3`, `metrics.txt`; segmen dan log CLI di `seg/`).

Job yang sudah ada di storage: `bench-01`, `dialog-01`, `dialog-02` (tiga speaker, sampel 8 dtk), `tune-01`.

## 4. Yang sudah selesai

- Build backend CPU, unduh dan verifikasi SHA256 model, pembuatan audio Bahasa Indonesia.
- Dialog 3 speaker dengan jeda, normalisasi volume, penggabungan, WAV + MP3.
- Penyimpanan hasil hanya di repo privat (tanpa artifact publik).
- Pipeline paralel per baris dengan cache backend dan model.
- Opsi `timesteps`, `cfg`, `ref_seconds` di `input.json`.
- Perbaikan SIGILL (build portabel).
- PWA opsi B (`web/`): editor dialog, tempel naskah, profil suara, riwayat, unduh MP3/WAV/SRT/JSON, deploy lewat `pages.yml`.
- Tab Narasi (branch `feat/narasi`, `web/narasi.js`): satu suara, teks panjang dipecah per kalimat menjadi baris render. Maks 600 karakter per baris (pilihan 150/250/350/500, bawaan 350) dan 20 baris per Bagian; teks yang lebih panjang dibagi jadi beberapa Bagian yang dirender satu per satu. Hasil antar Bagian belum digabung.

Angka lengkap: PRD bagian 12.

## 5. Belum selesai / keputusan terbuka

1. **Penilaian kualitas suara** (butuh pendengaran manusia): pelafalan, kemiripan karakter, apakah identitas tiga speaker tidak tertukar. Berkas: `output.mp3` di run `dialog-02` dan MP3 variasi di `jobs/tune-01/runs/49481839150/`. Tanpa ini engine tidak bisa diputuskan.
2. **Keputusan API broker**: Cloudflare Worker (opsi A) vs PAT per sesi di memori (opsi B) vs manual (opsi C). Rincian dan risiko di PRD bagian 6. Blokir untuk tahap 3-4.
3. **Audit model pihak ketiga** (`DennisHuang648/VoxCPM2-GGUF`) atau ganti ke konversi dari model resmi `openbmb/VoxCPM2` sebelum produksi.
4. **Kecepatan**: RTF belum memenuhi target. Dugaan biaya tetap per pemanggilan perlu diuji (lihat langkah berikut).
5. Retensi dan kuota penyimpanan hasil sebagai commit di repo privat belum diuji untuk volume besar.
6. Penggabungan hasil antar Bagian narasi (saat ini audio tiap Bagian terpisah; butuh perubahan workflow atau langkah gabung terpisah).
7. Bawaan panjang baris Narasi (350 karakter, sekitar 30 dtk audio) belum diuji; perkiraan 11 karakter per detik masih kasar.

## 6. Langkah berikutnya yang disarankan (berurutan)

1. Buat `jobs/dialog-03/input.json` dengan kalimat panjang (~10–15 dtk audio per baris) dan jalankan `dialog-parallel.yml`; bandingkan RTF dengan kalimat pendek. Lewat PWA: tab Narasi, teks yang sama, panjang per baris 150 lalu 350, lalu bandingkan `metrics.txt` kedua run.
2. Uji `timesteps: 6` dan `ref_seconds: 4–5` di input dialog (variabel dikontrol: teks sama, satu per run).
3. Dengarkan hasilnya dan putuskan kompromi kecepatan-kualitas.
4. Ukur waktu end-to-end satu run penuh (dari dispatch sampai `merge` selesai), bukan hanya waktu generate. Metrik `rtf_wall` saat ini terbawa selisih waktu mulai runner.
5. Naikkan `max-parallel` (sekarang 6) bila dialog mendekati 20 baris.
6. Setelah keputusan broker: rancang PWA dan alur status job (queued/running/completed/failed).

## 7. Hal yang mudah salah (pelajaran)

- **Jangan build dengan `-march=native`** di job terpisah dari job yang menjalankannya: runner bisa bertipe CPU berbeda -> exit code 132. Workflow sekarang memakai baseline AVX2/FMA/F16C. Menaikkan versi cache (`...-v2`) diperlukan setiap opsi build berubah.
- **`workflow_dispatch` hanya bisa dijalankan setelah file workflow ada di branch default** (`main`). Menguji dari branch fitur menghasilkan 404.
- **Artifact Actions di repo publik bersifat publik.** Jangan pernah mengunggah audio atau sampel suara sebagai artifact; pakai repo storage privat.
- **Unggah paralel ke repo storage** lewat Contents API bisa bentrok (409); `gen` sudah memakai retry dengan jeda acak.
- Unduh file biner dari storage dengan `curl` dan header `Accept: application/vnd.github.raw+json`; `gh api` gagal pada biner.
- `merge` hanya berjalan bila semua `gen` sukses; satu baris gagal berarti tidak ada output.
- Metrik RTF dari kalimat sangat pendek menyesatkan (lihat PRD bagian 12, temuan 3).
- Cache Actions: model ~3 GB; batas cache repo 10 GB. Cache lama dibuang otomatis; jangan menambah variasi model tanpa memeriksa kuota.
- Menunggu run panjang lewat tool `wait_for_workflow` bisa kena timeout proxy; cek status dengan `get_workflow_runs` / `get_workflow_jobs`.

## 8. Ketentuan yang harus dipatuhi

Gerbang persetujuan PRD bagian 11 tetap berlaku (membuat repo, secret, Worker, deployment, menjalankan workflow berbiaya sumber daya, dst. memerlukan persetujuan pemilik). Gunakan hanya suara milik sendiri atau yang sudah berizin.
