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
