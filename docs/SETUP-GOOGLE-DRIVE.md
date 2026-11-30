# Setup penyimpanan foto di Google Drive (Drive API)

Foto absen & reimburse disimpan di Google Drive akun penyimpan, dalam folder
`Healthy Go - Foto / foto-absen / 2026-11` dan `Healthy Go - Foto / foto-reimburse / 2026-11`.
Foto **privat** dan hanya bisa dibuka lewat aplikasi (izin lihat diperiksa per orang).

Dikerjakan **sekali saja**, ±20–30 menit.

---

## 0. Siapkan akun Google penyimpan foto

Pakai **akun Google khusus** (mis. `foto.healthygo@gmail.com`), bukan email kerja harian,
karena kapasitas Drive dipakai bersama Gmail & file lain di akun itu.
Kapasitas gratis 15 GB ≈ 4 bulan foto untuk 800–1.000 kurir. Tambah lewat Google One bila perlu.

Login ke akun ini di browser untuk semua langkah di bawah.

## 1. Buat project Google Cloud & aktifkan Drive API

1. Buka **console.cloud.google.com** → pilih project di kiri atas → **New project**
   → nama `Healthy Go Foto` → **Create**. Pastikan project ini yang terpilih.
2. Menu **APIs & Services → Library** → cari **Google Drive API** → **Enable**.

## 2. Atur layar izin (OAuth consent / Google Auth Platform)

1. Menu **APIs & Services → OAuth consent screen** (di tampilan baru bernama **Google Auth Platform**)
   → **Get started**.
2. Isi: App name `Healthy Go Foto`, User support email = akun ini, Audience **External**,
   Contact email = akun ini → setujui → **Create**.
3. Buka **Audience** → klik **Publish app** → konfirmasi, sampai status **In production**.

> ⚠️ **Wajib "In production".** Kalau masih "Testing", refresh token kedaluwarsa dalam
> 7 hari dan upload foto berhenti. Aplikasi tidak perlu diverifikasi Google, karena hanya
> memakai izin `drive.file` (hanya file yang dibuat aplikasi ini).

## 3. Buat OAuth client

1. Buka **Clients** (atau **APIs & Services → Credentials → Create credentials → OAuth client ID**).
2. Application type: **Web application**, nama bebas.
3. **Authorized redirect URIs** → **Add URI** → isi persis:
   `https://developers.google.com/oauthplayground`
4. **Create** → salin **Client ID** dan **Client secret** (simpan sementara di Notepad).

## 4. Ambil refresh token (lewat OAuth Playground)

1. Buka **developers.google.com/oauthplayground**.
2. Klik **ikon gerigi** (kanan atas) → centang **Use your own OAuth credentials**
   → tempel Client ID & Client secret → tutup.
3. Di kiri, kotak **Input your own scopes** → ketik:
   `https://www.googleapis.com/auth/drive.file` → **Authorize APIs**.
4. Login dengan **akun penyimpan foto**. Kalau muncul "Google hasn't verified this app"
   → **Advanced** → **Go to Healthy Go Foto (unsafe)** → **Continue / Allow**.
5. Kembali di Playground, **Step 2** → **Exchange authorization code for tokens**
   → salin **Refresh token** (diawali `1//`).

## 5. Pasang di Supabase

1. **Edge Functions → Secrets** → tambah 3 secret:
   - `GDRIVE_CLIENT_ID` = Client ID
   - `GDRIVE_CLIENT_SECRET` = Client secret
   - `GDRIVE_REFRESH_TOKEN` = Refresh token
   (Secret `FOTO_SCRIPT_URL` & `FOTO_TOKEN` dari versi Apps Script boleh dihapus.)
2. **SQL Editor** → jalankan `018_foto_google_drive.sql` (kalau belum) lalu `019_foto_drive_api.sql`.
3. **Edge Functions → foto** (buat baru kalau belum ada) → tempel isi
   `supabase/functions/foto/index.ts` → **Deploy** → **matikan "Verify JWT"**.

## 6. Tes

1. Buka di browser: `https://ewifylbguovldvebgwzy.supabase.co/functions/v1/foto`
   → harus tampil `{"ok":true,"layanan":"foto","drive":"terhubung"}`,
   dan di Google Drive akun penyimpan muncul folder **Healthy Go - Foto**.
2. Absen dari HP → cek folder `Healthy Go - Foto / foto-absen / <bulan>` berisi fotonya.
3. Management → Absensi → Rekap → klik **Foto** → foto tampil.

---

## Kalau ada masalah

| Pesan | Penyebab & solusi |
|---|---|
| `GDRIVE_... belum diatur` | Salah satu dari 3 secret belum diisi / salah nama. |
| `Izin Google Drive kedaluwarsa atau dicabut` | Layar izin masih "Testing", atau akses dicabut di akun Google (Keamanan → Koneksi pihak ketiga). Pastikan **In production**, lalu ulangi langkah 4 dan perbarui `GDRIVE_REFRESH_TOKEN`. |
| `Gagal login ke Google Drive: invalid_client` | Client ID / secret salah salin. |
| `redirect_uri_mismatch` (di Playground) | Redirect URI di langkah 3.3 belum persis `https://developers.google.com/oauthplayground`. |
| `Penyimpanan Google Drive penuh` | Kapasitas akun penyimpan habis: tambah kapasitas atau hapus foto lama. |

**Jangan** memindahkan, mengganti nama, atau menghapus folder `Healthy Go - Foto` dan isinya
dari Drive secara manual, karena aplikasi mencatat ID setiap folder & foto. Foto yang dihapus
manual tidak bisa dibuka lagi di aplikasi.
