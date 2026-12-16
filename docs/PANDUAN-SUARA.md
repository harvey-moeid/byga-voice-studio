# Panduan Kualitas Suara — Voice Dialogue Studio

Tanggal: 2026-12-15
Dokumen pasangan: [PRD.md](PRD.md), [HANDOFF.md](HANDOFF.md)

Panduan ini berisi aturan dan tips agar suara hasil render lebih baik. Setiap saran diberi label supaya jelas dasarnya:

- **[Terukur]**: berasal dari angka benchmark di repo ini (PRD bagian 12) atau dari cara kerja workflow.
- **[Praktik umum]**: kebiasaan baik pada voice cloning/TTS secara umum. Belum diuji di pipeline ini, jadi anggap sebagai titik awal, bukan jaminan.

Penilaian kualitas suara (pelafalan, kemiripan, identitas antarkarakter) belum dilakukan (PRD bagian 12, temuan 5). Karena itu panduan ini sengaja tidak menjanjikan hasil tertentu; bagian 7 memberi cara menilai dan membandingkan hasil sendiri.

## 1. Cara kerja singkat (penting untuk memahami aturan di bawah)

- Tiap baris dialog dibuat **terpisah**, di runner sendiri, dengan satu sampel suara referensi. Baris tidak "ingat" intonasi baris sebelumnya. [Terukur]
- Sampel referensi dikonversi ke mono dan **hanya detik pertama sepanjang `ref_seconds`** yang dipakai (`ffmpeg -t <ref_seconds>`). Bagian setelahnya dibuang. [Terukur]
- Setiap baris memakai seed tetap (`--seed 42`). Teks dan sampel yang sama diharapkan menghasilkan suara yang mirip dari render ke render. [Terukur]
- Setelah semua baris jadi, tiap segmen dinormalisasi volumenya (loudnorm, sekitar -16 LUFS), diberi jeda, lalu digabung menjadi WAV 48 kHz dan MP3 160 kbps. [Terukur]

## 2. Sampel suara

Kualitas hasil sangat bergantung pada sampel. Sampel yang buruk tidak bisa diperbaiki oleh pengaturan apa pun.

### Aturan

1. **Taruh bagian terbaik di awal berkas.** Karena hanya `ref_seconds` detik pertama yang dipakai, potong dulu berkas supaya detik pertama sudah berisi ucapan bersih. Hilangkan hening, musik pembuka, atau suara lain di awal. [Terukur]
2. **Satu pembicara saja.** Tidak ada suara orang lain, tawa, atau tepuk tangan di bagian yang terpakai. [Praktik umum]
3. **Tanpa musik latar dan efek.** Jangan pakai potongan video yang ada musik, jingle, atau efek suara. Berkas `.mp4` dibaca sebagai audio saja, jadi periksa dulu audionya. [Praktik umum]
4. **Ruangan tenang, tanpa gema.** Hindari kipas, AC, lalu lintas, dan ruangan kosong yang bergema. [Praktik umum]
5. **Jarak mikrofon stabil, tidak pecah (clipping).** Suara tidak boleh terlalu pelan atau terdengar "pecah" saat bagian keras. [Praktik umum]
6. **Ucapan alami dengan gaya yang diinginkan.** Gaya bicara sampel (tenang, ceria, cepat, lambat) cenderung terbawa ke hasil. Rekam dengan gaya yang mirip dengan karakter di dialog. [Praktik umum]
7. **Hindari berkas yang sudah dikompres berat atau diteruskan lewat aplikasi pesan berulang kali.** Pakai WAV atau rekaman asli bila ada. [Praktik umum]
8. **Bedakan sampel antarkarakter.** Satu sampel untuk satu karakter. Suara yang sangat mirip (misalnya dua orang dengan nada serupa) berisiko tertukar; ini harus diuji dengan didengarkan. [Praktik umum, perlu diuji]

### Durasi

- `ref_seconds` boleh 3–20. Bawaan workflow 20, bawaan PWA 8. [Terukur]
- Uji sebelumnya memakai 8 detik (`dialog-02`). Kalau suara terasa kurang mirip, coba naikkan ke 10–15 dan bandingkan. Sampel yang lebih panjang tidak selalu lebih baik bila isinya kurang bersih. [Praktik umum]
- Satu variabel per uji: ubah `ref_seconds` saja, teks dan pengaturan lain sama.

### Format dan batas

- Format: `wav`, `mp3`, `m4a`, `mp4`. Maksimal 25 MB per berkas. Maksimal 3 profil suara. [Terukur]
- Nama profil: huruf, angka, `_`, atau `-`, maksimal 32 karakter.
- Pakai hanya suara milik sendiri atau yang sudah diizinkan pemiliknya.

## 3. Menulis teks dialog

### Aturan

1. **Tulis dalam Bahasa Indonesia baku sehari-hari.** Bahasa diatur `id`. Campuran bahasa asing yang banyak bisa membuat pelafalan tidak stabil. [Praktik umum]
2. **Satu baris = satu ucapan utuh.** Karena baris dibuat terpisah, setiap baris harus bisa berdiri sendiri. Hindari baris yang maknanya bergantung pada nada baris sebelumnya. [Terukur]
3. **Kalimat sedang, bukan ekstrem.**
   - Jangan terlalu pendek (satu atau dua kata): RTF dari kalimat sangat pendek menyesatkan dan stabilitas suaranya belum diuji (PRD bagian 12, temuan 3).
   - Jangan terlalu panjang: batas aplikasi 600 karakter per baris. Untuk ucapan panjang, pecah di akhir kalimat menjadi beberapa baris dengan karakter yang sama. Titik awal yang disarankan sekitar 100–350 karakter per baris (sekitar 10–15 detik audio, sesuai langkah di HANDOFF bagian 6). [Praktik umum]
4. **Tulis seperti diucapkan.**
   - Angka: tulis dengan huruf bila pelafalannya penting ("dua puluh lima", bukan "25"). Uji dulu bagaimana model membaca angka, singkatan, dan simbol sebelum dipakai di naskah panjang. [Praktik umum]
   - Singkatan dan simbol: tulis lengkap ("kilometer", "rupiah", "persen"). Hindari emoji, URL, dan huruf kapital semua. [Praktik umum]
   - Nama asing atau istilah sulit: tulis mendekati bunyinya bila hasilnya salah dilafalkan. [Praktik umum]
5. **Gunakan tanda baca untuk mengatur napas.** Koma untuk jeda pendek, titik untuk akhir kalimat, tanda tanya dan seru untuk intonasi. Jangan berlebihan ("!!!", "...???"). [Praktik umum]
6. **Hindari kata yang ejaannya ambigu** (mis. "apel" vs "apél", "serang"). Bila salah dibaca, ganti dengan sinonim yang jelas. [Praktik umum]

### Contoh

Kurang baik:

```
anak: Ya.
ayah: Oke, jam 07.30 kita OTW ke Rp 2.500.000 itu ya!!!
```

Lebih baik:

```
anak: Iya, Yah, aku sudah siap.
ayah: Baik, jam tujuh lewat tiga puluh menit kita berangkat ya.
```

### Transkrip sampel (mode kloning dengan transkrip, opsional)

Tiap karakter boleh diberi transkrip sampel (`ref_texts` di `input.json`, kolom "Transkrip sampel" di PWA).

- **Tanpa transkrip:** mode referensi biasa (`-r`), seperti sebelumnya.
- **Dengan transkrip:** CLI memakai `--prompt-wav` dan `--prompt-text`. Kedua flag selalu dipasang bersama dan `-r` tidak dipakai, karena CLI mengabaikan `-r` bila keduanya ada. Kode backend dibaca pada commit yang dipin; keluarannya hanya bagian yang dihasilkan, tanpa audio prompt. [Terukur dari kode]
- **Kecocokan:** transkrip harus sama persis dengan ucapan di `ref_seconds` detik pertama sampel. Transkrip yang meleset dapat memperburuk hasil. Potong sampel di batas kalimat sebelum diunggah, lalu atur `ref_seconds` agar tidak memotong kalimat. [Praktik umum]
- **Tanda baca:** backend menyambung transkrip dan teks baris tanpa pemisah, jadi akhiri transkrip dengan tanda baca (titik, tanda tanya). [Terukur dari kode]
- **Mengganti sampel** di PWA mengosongkan transkrip karakter itu.
- **Kualitas belum dinilai.** Bandingkan dengan mode biasa: teks, seed, dan pengaturan sama, hanya transkrip yang berbeda. Metrik tiap baris mencatat `mode=prompt` atau `mode=ref`.

## 4. Pengaturan (timesteps, cfg, ref_seconds)

| Pengaturan | Rentang | Bawaan PWA | Catatan |
|---|---|---|---|
| `ref_seconds` | 3–20 | 8 | Lihat bagian 2 |
| `timesteps` | 1–20 | 10 | Lebih kecil = lebih cepat |
| `cfg` | 0–5 | 2.0 | Pengaruh ke kualitas belum dinilai |

Hasil uji kecepatan satu kalimat (`tune-01`, PRD bagian 12) [Terukur]:

| timesteps | cfg | RTF |
|---|---|---|
| 10 | 2.0 | 6,72 |
| 6 | 2.0 | 5,93 |
| 4 | 2.0 | 5,58 |
| 10 | 1.0 | 7,23 |
| 6 | 1.0 | 5,32 |

Bacaan yang aman dari data ini: menurunkan `timesteps` menghemat sekitar 20% waktu, sedangkan `cfg` tidak memberi penghematan yang konsisten. **Pengaruhnya ke kualitas suara belum didengarkan.** Panjang audio tiap variasi berbeda, jadi bandingkan angkanya dengan hati-hati.

Saran:

- Mulai dari bawaan (`timesteps` 10, `cfg` 2.0) sebagai acuan kualitas.
- Turunkan `timesteps` (mis. 6) hanya bila kecepatan penting dan setelah didengar hasilnya tidak berkurang.
- Ubah **satu pengaturan per uji**, dengan teks dan sampel yang sama.

## 5. Jeda dan penyambungan

Jeda diatur per baris (`pause_after_ms`, 0–5000 ms, bilangan bulat) dan ditambahkan setelah baris itu. Nilai di bawah adalah titik awal, bukan hasil uji [Praktik umum]:

| Situasi | Jeda disarankan |
|---|---|
| Lanjutan ucapan oleh karakter yang sama (baris hasil pecahan) | 100–200 ms |
| Pergantian pembicara dalam percakapan cepat | 250–400 ms |
| Pergantian pembicara biasa | 400–600 ms |
| Akhir adegan atau paragraf | 700–1000 ms |

Catatan:

- Tiap baris dinormalisasi volumenya sendiri-sendiri, jadi baris yang sangat pendek atau sangat berbeda bisa terdengar sedikit berbeda tingkat suaranya. [Terukur]
- Intonasi dimulai ulang di setiap baris, sehingga sambungan antarbaris dari karakter yang sama bisa terdengar sedikit terputus. Jeda 100–200 ms dan memecah di batas kalimat membantu menyamarkannya. [Praktik umum]

## 6. Sebelum menekan Render

Checklist:

- [ ] Sampel tiap karakter bersih, satu pembicara, tanpa musik, dan detik pertama sudah berisi ucapan.
- [ ] Tiap karakter memakai sampel yang berbeda.
- [ ] Teks ditulis seperti diucapkan (angka, singkatan, simbol).
- [ ] Tidak ada baris di atas 600 karakter atau terlalu pendek (1–2 kata).
- [ ] Jeda sudah diatur sesuai jenis pergantian.
- [ ] Uji dulu dengan dialog kecil (3–4 baris) sebelum dialog 20 baris. Setiap render memakai menit GitHub Actions dan menambah commit di repo storage privat.

## 7. Menilai dan membandingkan hasil

Dengarkan `output.mp3` dengan earphone, lalu catat per aspek (skala 1–5 sudah cukup):

| Aspek | Pertanyaan |
|---|---|
| Pelafalan | Apakah semua kata terdengar benar dan jelas? |
| Kemiripan | Apakah suaranya mirip sampel? |
| Identitas | Apakah ayah, ibu, dan anak tetap terdengar berbeda dan tidak tertukar? |
| Kestabilan | Apakah suara satu karakter konsisten antarbaris? |
| Kewajaran | Apakah tempo dan intonasi wajar, tidak datar atau terlalu cepat? |
| Kebersihan | Adakah desis, gema, atau suara aneh (artefak)? |
| Sambungan | Apakah jeda dan perpindahan antarbaris enak didengar? |

Cara membandingkan:

1. Simpan satu naskah uji tetap (3–4 baris, tiap karakter bicara minimal sekali).
2. Ubah **satu hal** saja per render (sampel, `ref_seconds`, `timesteps`, atau `cfg`).
3. Catat skor dan perubahan yang dilakukan. Hasil tiap run ada di `jobs/<job_id>/runs/<run_id>/` di repo storage privat; tab Riwayat di PWA membukanya.
4. Bila sudah ada pemenang, jadikan itu bawaan baru dan catat di `HANDOFF.md`.

Hasil penilaian ini juga yang dibutuhkan untuk memutuskan engine (HANDOFF bagian 5, poin 1).

## 8. Masalah umum dan yang bisa dicoba

| Gejala | Yang bisa dicoba |
|---|---|
| Suara kurang mirip sampel | Ganti sampel yang lebih bersih; pastikan detik pertama berisi ucapan; naikkan `ref_seconds` (10–15) |
| Suara tertukar antarkarakter | Pakai sampel yang lebih berbeda; periksa tiap karakter memakai sampel yang benar di editor |
| Ada kata salah dilafalkan | Tulis ulang seperti diucapkan, ganti singkatan, atau tulis nama asing sesuai bunyinya |
| Terdengar datar atau kaku | Pakai sampel dengan gaya bicara yang lebih ekspresif; periksa tanda baca di teks |
| Ada desis, gema, atau suara latar | Masalah ada di sampel; rekam ulang di tempat tenang atau bersihkan audionya |
| Satu baris terdengar berbeda dari yang lain | Persingkat atau pecah barisnya; hindari baris 1–2 kata; periksa volume dan gaya sampel |
| Hasil terputus-putus antarbaris | Kecilkan jeda di sambungan, pecah di batas kalimat |
| Render gagal | Cek status di PWA dan link GitHub Actions. Satu baris gagal berarti tidak ada output gabungan (HANDOFF bagian 7) |

## 9. Batas teknis

| Item | Batas |
|---|---|
| Karakter | 1–3 |
| Baris dialog | 1–20 |
| Teks per baris (aplikasi) | 600 karakter |
| Jeda per baris | 0–5000 ms |
| Sampel suara | wav, mp3, m4a, mp4; maks 25 MB; maks 3 profil |
| `ref_seconds` | 3–20 |
| `timesteps` | 1–20 |
| `cfg` | 0–5 |
| Transkrip sampel (opsional) | 1–300 karakter per karakter |
| Keluaran | WAV 48 kHz dan MP3 160 kbps |

## 10. Hal yang masih terbuka

- Penilaian dengar untuk pelafalan, kemiripan, dan identitas tiga karakter belum ada. Saran bergelabel [Praktik umum] di atas perlu dikonfirmasi lewat uji di bagian 7.
- Pengaruh `timesteps` dan `cfg` terhadap kualitas belum didengarkan.
- Model GGUF yang dipakai berasal dari pihak ketiga dan hanya untuk uji (PRD bagian 4). Hasil kualitas bisa berubah bila model diganti.
