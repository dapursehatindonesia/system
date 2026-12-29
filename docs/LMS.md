# LMS semua divisi

Satu aplikasi LMS untuk semua divisi di **`/training/?d=KODE`** (mis. `?d=DLV`, `?d=KTN`).
Kontennya dibaca dari database dan dikelola di **Backoffice → LMS**. Alamat lama
`/delivery/training/` otomatis dialihkan ke `/training/?d=DLV`.

## Menambah LMS untuk divisi baru (mis. Kitchen, Warehouse)

1. **Backoffice → Master data → Divisi**: pastikan divisinya ada (mis. `KTN` Kitchen).
   Tambahkan juga jabatan divisi itu (mis. Cook, Helper).
2. **Backoffice → LMS → Divisi** → **Aktifkan LMS** di baris divisi tersebut.
   Pilih *Buat aplikasi "Training" baru* supaya kartunya muncul di portal.
3. **Backoffice → Matriks akses**: centang aplikasi Training divisi itu untuk jabatan yang boleh belajar.
4. **LMS → Role**: buat role (mis. `cook`, `helper`) dan centang jabatan yang otomatis memakai role itu.
5. Isi **Modul, Gallery, Case mingguan, Cases, Quiz, Refreshment**.

## Catatan

- **Urutan**: angka kecil tampil lebih dulu. **Status Nonaktif** = disembunyikan tanpa dihapus.
- **Salin**: membuat konten baru dari konten yang sudah ada (mis. menyalin soal ke role lain).
- **Refreshment**: setiap ganti soal, ganti juga *Tanggal periode refreshment* di tab Divisi,
  supaya hasil peserta tercatat per periode.
- **Gallery**: gambar bisa diupload langsung (disimpan di Google Drive perusahaan dan bisa
  dilihat semua peserta lewat link), atau isi link gambar.
- **Role tidak bisa dihapus** selama masih dipakai konten; nonaktifkan saja, atau pindahkan kontennya dulu.
- **Chat AI** saat ini hanya berisi materi Delivery; biarkan disembunyikan untuk divisi lain.
- Pengelola: admin pusat (semua divisi) atau pemegang akses Backoffice di divisinya sendiri.

## Chat AI & AI Knowledges (semua divisi) — migration 021, 022

AI Knowledges (bahan Chat AI) diambil dari tabel `lms_ai_pengetahuan`. Tabel ini diisi otomatis oleh trigger dari konten LMS:

| Konten di Backoffice | Masuk ke pengetahuan AI |
|---|---|
| Cases, Case mingguan | Teks situasi/penjelasan/solusi langsung dipakai (status **siap**) |
| Modul (PDF / link Drive / Google Slides/Docs) | Status **menunggu** → dibaca Gemini sekali → **siap** / **gagal** |
| Gallery (gambar) | Sama seperti modul: teks di gambar + penjelasannya |

- Setelah modul/gallery disimpan, Backoffice langsung memanggil `training-ai` `{ action: "ekstrak" }` sampai antrean habis.
- Backoffice → LMS → **AI Knowledges** (per halaman, 20 baris): lihat status, koreksi teks hasil baca, baca ulang file, isi manual, hapus permanen.
- **Migration 022**: konten LMS yang dihapus TIDAK menghapus knowledge-nya. Knowledge ditandai "Sumber dihapus", tetap dipakai Chat AI, dan bisa dinonaktifkan atau dihapus permanen di AI Knowledges.
- Modul panjang dipecah per bagian `## Halaman N — topik`; Chat AI hanya mengirim bagian yang relevan ke Gemini.
- Konten nonaktif tidak dipakai. Mengganti file/link membuat statusnya menunggu lagi (koreksi lama dihapus).
- Delivery tetap memakai materi bawaan di kode `training-ai` sebagai tambahan.
- Chat AI tampil kalau **Chat AI = Tampilkan** di tab Divisi. Role mengikuti tab Role divisi itu.
- Link Drive harus dibagikan "Siapa saja yang memiliki link". PDF yang di-upload lewat form modul otomatis begitu (maks. 15 MB).
- Secret opsional: `GEMINI_MODEL`, `GEMINI_MODEL_EKSTRAK`, `SITE_URL` (untuk gambar gallery berupa path lokal).

### Jadwal menu harian
- Upload foto/PDF jadwal menu ke **Gallery** (mis. kategori "Jadwal Menu"). Pastikan tanggal, sesi, dan menu tertulis di gambar.
- Saat dibaca, AI menulis satu bagian per tanggal: `## Menu Rabu, 2 Desember 2026` lalu `Lunch: …`, `Dinner: …`.
- Chat AI tahu tanggal hari ini (WIB). "menu hari ini / besok / kemarin / Senin / tanggal 5 / 3 Des / 03/12" diterjemahkan ke tanggal.
- Pertanyaan menu hanya dijawab dari jadwal yang memuat tanggal itu. Kalau tidak ada: "Daftar menu untuk <tanggal> belum diupload." (tanpa memakai kuota Gemini).
- Gambar jadwal yang sudah terbaca sebelum fitur ini: tekan **Baca ulang** di AI Knowledges supaya formatnya per tanggal.

## Import CSV (Quiz, Refreshment, Cases, Case mingguan)
Backoffice → LMS → tab terkait → **Import CSV** (tombol *Unduh contoh* memberi format yang benar).
- Quiz/Refreshment: `Role, Pertanyaan, Opsi A … Opsi H (min. 2), Jawaban (A/B/… / 1/2/… / teks pilihan), Penjelasan (quiz), Urutan, Aktif`.
- Cases: `Role, Kode, Judul, Situasi, Penjelasan, Solusi, Urutan, Aktif`. Case mingguan: `Role, Minggu, Judul, Situasi, Penjelasan, Solusi, Urutan, Aktif`.
- Role = kode atau nama role; kosong → role dari filter. Pemisah koma, titik koma (Excel Indonesia), atau tab dikenali otomatis.
- Pratinjau sebelum simpan: baris salah ditampilkan dengan nomor barisnya. Soal/judul yang sudah ada untuk role yang sama dilewati, jadi upload ulang aman.
- Refreshment & Case mingguan: opsi menonaktifkan konten lama role yang ada di file.
