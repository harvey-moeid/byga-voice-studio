# Voice Clone Dialogue Studio — PRD v1.3

Status: Tahap 1 dan 2 (benchmark) sudah dijalankan; PWA opsi B sudah ter-deploy; menunggu penilaian kualitas suara dan keputusan API broker
Platform: Android-first PWA
Prioritas: Kualitas suara dan kecepatan seimbang
Batas biaya: Gratis / free tier saja
Engine kandidat: VoxCPM2 + llama.cpp-omni (CPU)
Batas speaker: Maksimal 3 karakter

Perubahan dari v1.2: PWA (editor dialog, tempel naskah, tab Narasi, tampilan Android, deploy Pages) sudah ada sehingga bagian 2, 6, dan 10 diperbarui; output SRT/JSON dan CI otomatis dicatat; opsi B API broker kini dipakai sementara di PWA tetapi keputusan final tetap terbuka.

Perubahan dari v1.1: repositori sudah dibuat, bagian 8 dan 10 diperbarui dengan hasil benchmark aktual (bagian 12), dan opsi API broker dirinci ulang (bagian 6).

---

## 1. Tujuan Produk

Membangun studio voice cloning berbasis web yang memungkinkan pengguna:

- Membuat profil suara dari sampel suara milik sendiri atau yang penggunaannya telah diizinkan.
- Menulis dialog dengan maksimal tiga karakter.
- Menentukan karakter untuk setiap kalimat.
- Menghasilkan suara tiap karakter menggunakan profil suara yang sesuai.
- Menyambungkan seluruh hasil menjadi satu audio dialog.
- Mengunduh hasil WAV atau MP3 melalui penyimpanan privat.

Seluruh proses generasi berjalan melalui GitHub Actions CPU. Tidak menggunakan VPS, GPU berbayar, atau API TTS berbayar.

## 2. Ruang Lingkup v1

Fitur utama:

1. PWA responsif untuk Android. *(ada; navigasi bawah, mode terang/gelap, service worker)*
2. Pengelolaan maksimal tiga profil suara. *(ada, tab Suara)*
3. Upload dan validasi sampel audio.
4. Editor dialog dengan identitas speaker per baris, termasuk tempel naskah sekaligus. *(ada)*
5. Pengaturan jeda antarkalimat.
6. Generasi suara per giliran dialog.
7. Penyambungan audio menggunakan FFmpeg.
8. Riwayat render dan unduh hasil (MP3, WAV, SRT, JSON). *(ada, tab Riwayat)*
9. Status pekerjaan: queued, running, completed, failed.
10. Penghapusan profil dan hasil audio.
11. Mode Narasi: satu suara, teks panjang dipecah otomatis per kalimat menjadi baris render, dibagi menjadi Bagian (maks 20 baris per Bagian). *(ada; penggabungan antar Bagian belum)*

Di luar ruang lingkup v1:

- Percakapan AI yang membuat naskah otomatis.
- Real-time voice conversion.
- Training model suara dari awal.
- Fine-tuning atau LoRA.
- GPU dan layanan TTS berbayar.
- Multi-user publik.
- Auto-publishing ke TikTok atau platform lain.

## 3. Format Dialog

Contoh `input.json` (lokasi: `jobs/<job_id>/input.json` di repo storage privat):

```json
{
  "language": "id",
  "ref_seconds": 8,
  "timesteps": 10,
  "cfg": 2.0,
  "voices": {
    "ayah": "voices/ayah.wav",
    "ibu": "voices/ibu.mp4",
    "anak": "voices/anak.mp4"
  },
  "dialogue": [
    { "speaker": "ayah", "text": "Nak, hari ini mau main apa?", "pause_after_ms": 400 },
    { "speaker": "anak", "text": "Aku mau main mobil-mobilan!", "pause_after_ms": 300 },
    { "speaker": "ibu", "text": "Ayo, nanti ibu temani.", "pause_after_ms": 500 }
  ]
}
```

Aturan validasi yang diterapkan workflow:

- `voices`: 1–3 speaker; nama `[a-z0-9_-]{1,32}`; path sampel `voices/<nama>.(wav|mp3|m4a|mp4)`.
- `dialogue`: 1–20 baris; setiap baris punya `speaker` yang terdaftar di `voices`, `text` tidak kosong, `pause_after_ms` bilangan bulat 0–5000.
- `ref_seconds`: 3–20 (durasi maksimal sampel referensi yang dipakai; bawaan 20).
- `timesteps` (opsional): bilangan bulat 1–20. `cfg` (opsional): 0–5.
- `ref_texts` (opsional): objek `{ "<speaker>": "transkrip" }`. Kunci harus ada di `voices`; nilai string 1–300 karakter setelah spasi dirapikan. Karakter yang punya transkrip dikloning dengan mode prompt (`--prompt-wav` + `--prompt-text`); karakter tanpa transkrip memakai mode referensi biasa (`-r`). Transkrip harus sama persis dengan ucapan di sampel setelah dipotong `ref_seconds`.
- Sistem menolak referensi speaker yang belum memiliki profil suara.

## 4. Audit dan Kandidat Engine

Kandidat utama: VoxCPM2

- Repositori resmi: https://github.com/OpenBMB/VoxCPM
- Backend CPU: https://github.com/tc-mb/llama.cpp-omni (lisensi MIT)
- Model resmi: https://huggingface.co/openbmb/VoxCPM2 (Apache-2.0)

Alasan menjadi kandidat: Bahasa Indonesia tercantum dalam daftar bahasa resmi; mendukung voice cloning dari audio referensi; output native 48 kHz; tersedia jalur C++/GGUF untuk CPU.

Status keputusan: VoxCPM2 belum ditetapkan sebagai engine final. Hasil benchmark (bagian 12) menunjukkan RAM aman tetapi kecepatan belum memenuhi target; kualitas suara belum dinilai.

Persyaratan implementasi:

- Gunakan backend CPU secara eksplisit melalui `--cpu`.
- Pin commit backend yang sudah diaudit (saat ini `88bd37eb671f67cf8d747140ed100231756e0bc3`).
- Build backend tanpa `-march=native` (lihat bagian 12, temuan SIGILL).
- Gunakan model dengan provenance dan checksum yang dapat diverifikasi.
- **Model GGUF yang dipakai saat ini berasal dari pihak ketiga** (`DennisHuang648/VoxCPM2-GGUF`, SHA256 diverifikasi di workflow). Hanya untuk uji; jangan masuk produksi sebelum audit asal-usul dan kompatibilitas, atau diganti hasil konversi model resmi.

Angka performa GPU di dokumentasi backend tidak boleh dipakai sebagai proyeksi performa GitHub Actions CPU.

## 5. Strategi Generasi Dialog

VoxCPM2 tidak diasumsikan memiliki fitur native untuk percakapan tiga pembicara. Strategi v1:

1. Ambil satu baris dialog.
2. Cari profil suara speaker terkait.
3. Jalankan generasi dengan audio referensi speaker tersebut.
4. Simpan hasil sebagai segmen audio.
5. Ulangi untuk baris berikutnya (di implementasi paralel: tiap baris di runner terpisah).
6. Susun semua segmen berdasarkan urutan dialog.
7. Normalisasi volume (loudnorm) dan tambahkan jeda sesuai konfigurasi.
8. Gabungkan menjadi satu file WAV.
9. Buat versi MP3 (160 kbps), serta berkas SRT dan JSON.

Konsistensi identitas suara ketika berpindah karakter harus diuji, bukan diasumsikan (belum dinilai; lihat bagian 12). Rubrik penilaian ada di `PANDUAN-SUARA.md`.

## 6. Arsitektur

### Repositori

| Repo | Visibilitas | Isi |
|---|---|---|
| `harvey-moeid/byga-voice-studio` | Publik | Workflow GitHub Actions, PWA (`web/`), tes (`tests/`), dokumentasi |
| `harvey-moeid/byga-voice-storage` | Privat | `voices/` (sampel suara), `jobs/<job_id>/input.json`, hasil di `jobs/<job_id>/runs/<run_id>/` |

### Alur pemrosesan (saat ini)

```
PWA (opsi B, token di memori) atau dispatch manual (owner)
    -> prepare   : validasi input.json, buat daftar baris
    -> build     : build backend + unduh model (cache Actions)
    -> gen[0..n] : satu runner per baris (maks 6 paralel), segmen disimpan ke repo storage privat
    -> merge     : normalisasi, jeda, gabung, WAV + MP3 + SRT + JSON + metrics, simpan ke repo storage privat
```

Target akhir: Android PWA -> API broker -> workflow_dispatch -> hasil di storage privat -> PWA menampilkan status dan tautan unduh.

### Keputusan API broker (BELUM DIPUTUSKAN)

PWA statis tidak boleh menyimpan GitHub Personal Access Token di source code, file konfigurasi, LocalStorage, atau SessionStorage.

Opsi:

- **A. Cloudflare Worker Free** sebagai perantara: token disimpan sebagai secret di Worker. Direkomendasikan di PRD v1.1.
- **B. PAT fine-grained dimasukkan manual per sesi, hanya di memori** (tanpa Worker): Resource owner akun sendiri; akses hanya repo studio; izin `Actions: Read and write`; masa berlaku sesingkat praktis; tombol logout menghapus token dari memori; token tidak pernah masuk log. Risiko tersisa: token bisa dicuri bila halaman terkena XSS atau perangkat terkompromi. Catatan: memantau status dan mengambil hasil dari repo privat memerlukan izin baca tambahan pada repo storage (izin `Contents: Read`), sehingga cakupan token lebih luas dari sekadar menjalankan workflow. **Status: dipakai sementara oleh PWA saat ini.**
- **C. Manual lewat GitHub** (tanpa PWA yang memanggil API).

Desain final integrasi PWA menunggu keputusan ini.

### Runner

`ubuntu-24.04`, CPU-only, runner publik standar GitHub (gratis untuk repo publik). Tipe CPU runner bervariasi (terlihat: Intel Xeon 6975P-C dan AMD EPYC 7763), sehingga build harus portabel.

## 7. Penyimpanan dan Keamanan

Ketentuan wajib:

- Sampel suara tidak boleh disimpan di repositori publik.
- Audio hasil render tidak boleh diunggah sebagai artifact publik (repo studio publik, jadi artifact juga publik). Hasil hanya ke repo storage privat.
- Token GitHub tidak boleh ditulis ke frontend.
- Workflow pemrosesan audio hanya boleh dijalankan oleh pemilik repo (`github.actor` dan `github.triggering_actor` sama dengan pemilik).
- Tidak menggunakan `pull_request_target` untuk pekerjaan yang memiliki akses secret.
- Workflow memakai `permissions: {}`; akses ke storage lewat secret `STORAGE_TOKEN`.
- Log tidak boleh mencetak token, audio, atau kredensial.
- File sementara dihapus setelah pekerjaan selesai.
- Profil suara hanya untuk suara milik pengguna atau yang telah memperoleh izin.
- CI (`ci.yml`) berjalan tanpa secret dan hanya `contents: read`; tes otomatis (`tests/`) memeriksa sintaks, aturan keamanan, struktur PWA, konsistensi konstanta, pemecah teks, dan aturan workflow, ditambah actionlint.

Status retensi: hasil disimpan sebagai commit di repo storage privat. Batas ukuran dan kuota untuk volume besar belum diuji.

## 8. Rencana dan Target Benchmark CPU

Tahap A — build dan smoke test: selesai. Tahap B — satu speaker: selesai. Tahap C — tiga speaker: sebagian selesai (teknis jalan; penilaian kualitas dan kestabilan identitas suara belum).

RTF = waktu generasi / durasi audio hasil.

| Parameter | Target |
|---|---|
| Peak RAM | Di bawah 14 GB |
| RTF ideal | Maksimal 3 |
| RTF toleransi evaluasi | Maksimal 5 |
| Audio output | Tidak corrupt |
| Bahasa | Pelafalan Bahasa Indonesia dapat dipahami |
| Speaker | Maksimal 3 identitas terjaga |

## 9. Kriteria Penerimaan

POC satu speaker lolos jika: build berhasil di runner CPU; model termuat tanpa OOM; audio Bahasa Indonesia dihasilkan; WAV dapat diputar; RAM dan waktu tercatat; proses dapat diulang. **Status: terpenuhi secara teknis** (bench-01); kejelasan pelafalan dan kemiripan suara belum dinilai.

POC tiga speaker lolos jika: tiga profil dapat dipakai; identitas suara tidak tertukar; urutan dialog benar; jeda dan penyambungan berfungsi; hasil dapat diunduh dari penyimpanan privat. **Status: sebagian** — tiga profil dipakai, urutan, jeda, dan penyambungan berfungsi, hasil tersimpan di storage privat; "identitas tidak tertukar" menunggu penilaian dengar.

Tidak ada klaim kualitas studio atau performa real-time sebelum pengujian subjektif dan pengukuran teknis selesai.

## 10. Tahapan Implementasi

| Tahap | Pekerjaan | Status |
|---|---|---|
| 0 | Audit model, backend, lisensi, sumber daya | Sebagian (model pihak ketiga belum diaudit) |
| 1 | Benchmark CPU satu speaker | Selesai (RTF 4,87) |
| 2 | Uji tiga speaker | Teknis selesai; kualitas belum dinilai; RTF ~10 |
| 2b | Optimasi kecepatan (tuning, paralel per baris) | Berjalan |
| 3 | Finalisasi arsitektur penyimpanan dan autentikasi | Menunggu keputusan broker (opsi B dipakai sementara) |
| 4 | PWA dan editor dialog | Sebagian besar selesai (editor, tempel naskah, Narasi, tampilan Android, Pages); uji di perangkat nyata dan penggabungan Bagian narasi belum |
| 5 | Workflow render otomatis dari PWA | Workflow ada; PWA memicu lewat opsi B; integrasi final menunggu keputusan broker |
| 6 | Integrasi, keamanan, pengujian akhir | Dimulai (CI tes + actionlint); pengujian akhir belum |

## 11. Gerbang Persetujuan

Tidak boleh dilakukan tanpa persetujuan terpisah dari pemilik:

- Membuat repositori atau fork repositori pihak ketiga.
- Membuat/mengubah file di GitHub, membuat commit atau pull request.
- Menambahkan secret atau token.
- Menjalankan workflow yang memakai sumber daya akun.
- Membuat Cloudflare Worker.
- Deployment aplikasi.

Keputusan akhir engine menunggu hasil benchmark CPU dan evaluasi kualitas suara Bahasa Indonesia.

## 12. Hasil Benchmark Aktual (per 2026-12-15)

Semua angka berasal dari run GitHub Actions; metrik mentah ada di repo storage privat (`jobs/<job_id>/runs/<run_id>/metrics.txt`).

| Uji | Run | Konfigurasi | RTF | Peak RAM |
|---|---|---|---|---|
| Satu speaker (bench-01) | 49460776445 | audio 5,76 dtk; build 125 dtk; unduh model 87 dtk | 4,87 | 5,5 GB |
| Dialog 3 speaker (dialog-01) | 49467792925 | sampel hingga 20 dtk | 10,03 | 7,9 GB |
| Dialog 3 speaker (dialog-02) | 49476425500 | `ref_seconds=8` | 10,15 | 5,5 GB |
| Dialog paralel (dialog-02) | 49485814150 | 3 runner paralel, build portabel | `rtf_cpu` 9,88; `rtf_wall` 8,75* | 5,5 GB per runner |

\* `rtf_wall` terbawa selisih waktu mulai antarrunner (~44 dtk); waktu generate baris terlama 27,3 dtk (estimasi paralel ideal ~3,4, belum termasuk overhead per runner dan belum diukur end-to-end).

Tuning (tune-01, run 49481839150, satu kalimat, 5 variasi):

| Variasi | timesteps | cfg | RTF |
|---|---|---|---|
| base | 10 | 2,0 | 6,72 |
| ts6 | 6 | 2,0 | 5,93 |
| ts4 | 4 | 2,0 | 5,58 |
| cfg1 | 10 | 1,0 | 7,23 |
| ts6cfg1 | 6 | 1,0 | 5,32 |

Temuan:

1. RAM aman dengan margin besar (maks 7,9 GB dari target < 14 GB).
2. RTF dialog ~10, dua kali batas toleransi (5). Menurunkan timesteps hanya menghemat sekitar 20%; belum ada kombinasi yang menembus 5. Panjang audio antarvariasi berbeda, jadi perbandingan RTF perlu hati-hati.
3. Log CLI: untuk baris 2,4 dtk, "Elapsed" 25,2 dari 27,0 dtk total, jadi pemuatan model hanya ~2 dtk. Biaya ada di generasi dan tampaknya tidak naik linear dengan panjang teks (dugaan: ada biaya tetap per pemanggilan, mungkin terkait panjang audio referensi). **Belum diuji**; RTF dari kalimat pendek bisa menyesatkan.
4. **SIGILL (exit 132)**: build dengan `-march=native` di satu runner gagal di runner bertipe CPU berbeda. Solusi: `-DGGML_NATIVE=OFF -DGGML_AVX2=ON -DGGML_FMA=ON -DGGML_F16C=ON -DGGML_AVX512=OFF`. Tidak ada penurunan kecepatan yang terukur.
5. Kualitas suara (pelafalan Bahasa Indonesia, kemiripan karakter, stabilitas identitas antarspeaker) **belum dinilai**; butuh didengar langsung dari `output.mp3`.

Keputusan engine tetap menunggu penilaian kualitas dan hasil uji kalimat panjang.
