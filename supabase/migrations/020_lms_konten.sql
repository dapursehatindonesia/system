-- =====================================================================
-- 020_lms_konten.sql
-- Konten LMS pindah dari file data.js ke database, PER DIVISI, dan dikelola di Backoffice → LMS.
--   lms_divisi       : divisi yang punya LMS (judul, aplikasi training, tanggal refreshment, Chat AI)
--   lms_roles        : role LMS per divisi (mis. kurir, korlap, packing; kitchen: cook, helper, ...)
--   lms_modules      : modul (link materi)
--   lms_weekly_cases : case mingguan
--   lms_cases        : studi kasus per role
--   lms_quiz         : kuis latihan
--   lms_refreshment  : soal refreshment (dinilai & disimpan)
--   lms_gallery      : gallery
-- Siapa boleh apa:
--   - Baca konten: semua yang login (konten training tidak rahasia)
--   - Ubah konten: admin pusat, atau pemegang akses Backoffice di divisinya sendiri
--   - Hasil refreshment & pertanyaan: peserta LMS divisi itu (sesuai matriks akses aplikasi training-nya)
-- Konten Delivery yang lama ikut dipindahkan (seed di bagian bawah).
-- Jalankan SETELAH 001–019. Jalankan SEKALI saja.
-- =====================================================================
begin;

create table public.lms_divisi (
  division_id         text primary key references public.divisions(id) on delete cascade,
  judul               text not null check (length(btrim(judul)) between 1 and 60),
  app_id              text references public.apps(id) on delete set null,
  refreshment_tanggal date,
  chat_ai             boolean not null default false,
  aktif               boolean not null default true,
  updated_at          timestamptz not null default now()
);

create table public.lms_roles (
  division_id text not null references public.lms_divisi(division_id) on delete cascade,
  kode        text not null check (kode ~ '^[a-z0-9_-]{2,30}$'),
  nama        text not null check (length(btrim(nama)) between 1 and 60),
  deskripsi   text check (length(deskripsi) <= 200),
  warna       text not null default '#08775c' check (warna ~ '^#[0-9a-fA-F]{6}$'),
  bg          text not null default '#e5f5ed' check (bg ~ '^#[0-9a-fA-F]{6}$'),
  jabatan     text[] not null default '{}',     -- jabatan yang otomatis memakai role ini
  urutan      int not null default 0,
  aktif       boolean not null default true,
  primary key (division_id, kode)
);

create table public.lms_modules (
  id uuid primary key default gen_random_uuid(),
  division_id text not null, role_kode text not null,
  judul text not null check (length(btrim(judul)) between 1 and 200),
  deskripsi text check (length(deskripsi) <= 1000),
  url text not null check (url ~ '^https?://'),
  urutan int not null default 0, aktif boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (division_id, role_kode) references public.lms_roles(division_id, kode) on update cascade on delete restrict
);

create table public.lms_weekly_cases (
  id uuid primary key default gen_random_uuid(),
  division_id text not null, role_kode text not null,
  minggu text check (length(minggu) <= 60),
  judul text not null check (length(btrim(judul)) between 1 and 200),
  situasi text, penjelasan text, solusi text,
  urutan int not null default 0, aktif boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (division_id, role_kode) references public.lms_roles(division_id, kode) on update cascade on delete restrict
);

create table public.lms_cases (
  id uuid primary key default gen_random_uuid(),
  division_id text not null, role_kode text not null,
  kode text check (length(kode) <= 30),                 -- mis. CASE 01
  judul text not null check (length(btrim(judul)) between 1 and 200),
  situasi text, penjelasan text, solusi text,
  urutan int not null default 0, aktif boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (division_id, role_kode) references public.lms_roles(division_id, kode) on update cascade on delete restrict
);

create table public.lms_quiz (
  id uuid primary key default gen_random_uuid(),
  division_id text not null, role_kode text not null,
  pertanyaan text not null check (length(btrim(pertanyaan)) between 1 and 1000),
  opsi text[] not null check (array_length(opsi, 1) between 2 and 8),
  jawaban int not null,                                 -- indeks opsi benar, mulai 0
  penjelasan text,
  urutan int not null default 0, aktif boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (jawaban >= 0 and jawaban < array_length(opsi, 1)),
  foreign key (division_id, role_kode) references public.lms_roles(division_id, kode) on update cascade on delete restrict
);

create table public.lms_refreshment (
  id uuid primary key default gen_random_uuid(),
  division_id text not null, role_kode text not null,
  pertanyaan text not null check (length(btrim(pertanyaan)) between 1 and 1000),
  opsi text[] not null check (array_length(opsi, 1) between 2 and 8),
  jawaban int not null,
  urutan int not null default 0, aktif boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check (jawaban >= 0 and jawaban < array_length(opsi, 1)),
  foreign key (division_id, role_kode) references public.lms_roles(division_id, kode) on update cascade on delete restrict
);

create table public.lms_gallery (
  id uuid primary key default gen_random_uuid(),
  division_id text not null references public.lms_divisi(division_id) on delete cascade,
  kategori text not null check (length(btrim(kategori)) between 1 and 60),
  judul text not null check (length(btrim(judul)) between 1 and 200),
  periode text, nama text, subjudul text,
  gambar text not null check (gambar ~ '^(https?://|/)'),
  urutan int not null default 0, aktif boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create index on public.lms_modules (division_id, urutan);
create index on public.lms_weekly_cases (division_id, urutan);
create index on public.lms_cases (division_id, role_kode, urutan);
create index on public.lms_quiz (division_id, role_kode, urutan);
create index on public.lms_refreshment (division_id, role_kode, urutan);
create index on public.lms_gallery (division_id, urutan);

-- Stempel waktu ubah
create or replace function public.lms_stempel() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
do $$ declare t text; begin
  foreach t in array array['lms_divisi','lms_modules','lms_weekly_cases','lms_cases','lms_quiz','lms_refreshment','lms_gallery'] loop
    execute format('create trigger %I_stempel before update on public.%I for each row execute function public.lms_stempel()', t, t);
  end loop;
end $$;

-- ---------- Hak akses ----------
-- Boleh mengubah konten LMS divisi ini?
create or replace function public.lms_kelola(p_div text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.admin_pusat() or exists (
    select 1 from profiles where id = auth.uid() and aktif and division_id = p_div
       and public.boleh_akses(auth.uid(), 'backoffice'));
$$;
-- Peserta LMS divisi ini? (punya akses ke aplikasi training divisi tsb.)
create or replace function public.lms_peserta(p_div text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.lms_kelola(p_div) or exists (
    select 1 from lms_divisi d where d.division_id = p_div and d.aktif and d.app_id is not null
       and public.boleh_akses(auth.uid(), d.app_id));
$$;
-- Peserta LMS divisi mana pun?
create or replace function public.lms_peserta_mana() returns boolean
language sql stable security definer set search_path = public as $$
  select public.admin_pusat() or exists (
    select 1 from lms_divisi d where d.aktif and d.app_id is not null and public.boleh_akses(auth.uid(), d.app_id));
$$;
revoke execute on function public.lms_kelola(text), public.lms_peserta(text), public.lms_peserta_mana() from public, anon;
grant  execute on function public.lms_kelola(text), public.lms_peserta(text), public.lms_peserta_mana() to authenticated, service_role;

do $$ declare t text; begin
  foreach t in array array['lms_divisi','lms_roles','lms_modules','lms_weekly_cases','lms_cases','lms_quiz','lms_refreshment','lms_gallery'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "baca: login" on public.%I for select to authenticated using (true)', t);
    execute format('create policy "kelola: admin lms" on public.%I for all to authenticated using (public.lms_kelola(division_id)) with check (public.lms_kelola(division_id))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
-- Mengaktifkan LMS untuk divisi baru hanya oleh admin pusat
drop policy "kelola: admin lms" on public.lms_divisi;
create policy "tambah/hapus: admin pusat" on public.lms_divisi for all to authenticated
  using (public.admin_pusat()) with check (public.admin_pusat());
create policy "ubah: admin lms" on public.lms_divisi for update to authenticated
  using (public.lms_kelola(division_id)) with check (public.lms_kelola(division_id));

-- ---------- Hasil refreshment & pertanyaan: per divisi ----------
alter table public.refreshment_results add column if not exists division_id text references public.divisions(id);
alter table public.questions           add column if not exists division_id text references public.divisions(id);
update public.refreshment_results set division_id = 'DLV' where division_id is null;
update public.questions           set division_id = 'DLV' where division_id is null;
create index if not exists questions_divisi_idx on public.questions (division_id, created_at desc);

drop policy if exists "kirim hasil: diri sendiri" on public.refreshment_results;
create policy "kirim hasil: diri sendiri" on public.refreshment_results for insert to authenticated
  with check (profile_id = auth.uid() and division_id is not null and public.lms_peserta(division_id));

drop policy if exists "kirim pertanyaan: diri sendiri" on public.questions;
create policy "kirim pertanyaan: diri sendiri" on public.questions for insert to authenticated
  with check (profile_id = auth.uid() and division_id is not null and public.lms_peserta(division_id));
drop policy if exists "baca pertanyaan: pengguna training" on public.questions;
create policy "baca pertanyaan: pengguna training" on public.questions for select to authenticated
  using (public.lms_peserta(coalesce(division_id, 'DLV')));
drop policy if exists "baca jawaban: pengguna training" on public.answers;
create policy "baca jawaban: pengguna training" on public.answers for select to authenticated
  using ((select public.lms_peserta_mana()));

-- ---------- Seed: konten Delivery dari data.js lama ----------
-- URL aplikasi boleh berisi ?d=KODE (LMS semua divisi memakai /training/?d=...)
alter table public.apps drop constraint if exists apps_url_check;
alter table public.apps add constraint apps_url_check check (url ~ '^/[a-z0-9/_-]*(\?[A-Za-z0-9=&_-]*)?$');

insert into public.lms_divisi (division_id, judul, app_id, chat_ai) values ('DLV', 'Delivery', 'dlv-train', true);
update public.apps set url = '/training/?d=DLV' where id = 'dlv-train';

insert into public.lms_roles (division_id, kode, nama, deskripsi, warna, bg, jabatan, urutan) values
  ('DLV', 'korlap', 'KORLAP', 'Control • Monitor • Action', '#c64039', '#fbe9e8', array['korlap']::text[], 0),
  ('DLV', 'kurir', 'KURIR', 'Tepat • Cepat • Aman • Sopan • Lapor', '#08775c', '#e5f5ed', array['kurir']::text[], 10),
  ('DLV', 'packing', 'TIM PACKING', 'Check • Scan • Pack • Verify • Handover', '#2b6fb6', '#e7f0ff', array['packing']::text[], 20),
  ('DLV', 'all', 'ALL', 'Deliver the Healthiness', '#6d28d9', '#ede9fe', array[]::text[], 30);

insert into public.lms_modules (division_id, role_kode, judul, deskripsi, url, urutan) values
  ('DLV', 'korlap', 'Modul Korlap: Control, Monitor, & Action', 'Materi training untuk KORLAP.', 'https://drive.google.com/file/d/17aQHbSqbH1TWKSXLS7bvEzdiVfQa7O9S/view?usp=sharing', 0),
  ('DLV', 'kurir', 'Modul Kurir: Zero Complaint, The Power of Excellent Service', 'Materi training untuk KURIR.', 'https://drive.google.com/file/d/1LSeSQc1ymrRFBX2TTutmr29K6XlW_V9t/view?usp=sharing', 10),
  ('DLV', 'packing', 'Modul Packing: From Kitchen to Customer', 'Materi training untuk Tim PACKING & BACKUP.', 'https://drive.google.com/file/d/1yzu0bjDkiG43hxFNfC7QTSgQqasjyJpf/view?usp=sharing', 20),
  ('DLV', 'all', 'Standard Photo Report', 'Standar Foto Serah Terima ke Customer.', 'https://drive.google.com/file/d/11lHOy3fEIaYvclzhskRABzaqKUkEbj0L/view?usp=sharing', 30);

insert into public.lms_weekly_cases (division_id, role_kode, minggu, judul, situasi, penjelasan, solusi, aktif, urutan) values
  ('DLV', 'kurir', '5–11 Oktober 2026', 'Box Disemutin', 'Banyak komplain terkait box disemutin.', 'Kebersihan dan kehigenisan box merupakan hal yang harus dijaga.', 'Kurir perlu cek kondisi tas sebelum berangkat. Kurir perlu cek kondisi peletakan box di tempat customer, pastikan aman dari semut atau serangga lainnya. Berikan dobel plastik jika box berpotensi bersemut.', true, 0),
  ('DLV', 'kurir', '6 Oktober 2026', 'Salah Alamat', 'Kurir mengirim box ke alamat yang belum sesuai, sempat dikirim ulang ke alamat sesuai tapi melebihi jam pengantaran.', 'Kurir WAJIB teliti dalam membaca label alamat di box.', 'Ketika terjadi salah alamat, kurir wajib menginfokan ke customer, sampaikan permintaan maaf ke customer. Jangan lupa, info ke korlap. Langsung antar box ke alamat yang sesuai.', true, 10),
  ('DLV', 'kurir', '9 Oktober 2026', 'Free Item Tidak Terkirim', 'Ada customer yang tidak menerima free item padahal seharusnya dikirimkan free item.', 'Free item wajib diterima customer yang sesuai karena ini bentuk kompensasi dari healthy go.', 'Korlap, tim packing, dan kurir harus cek manifest terkait customer mana saja yang mendapat free item. Jika tidak ada bisa koordinasi dengan CS sesegera mungkin.', true, 20);

insert into public.lms_cases (division_id, role_kode, kode, judul, situasi, penjelasan, solusi, urutan) values
  ('DLV', 'korlap', 'CASE 01', 'Kurir terlambat berangkat', 'Kurir seharusnya berangkat pukul 09.00, tetapi pukul 09.20 belum berangkat.', 'Korlap perlu memastikan fakta dan penyebab sebelum mengambil tindakan.', 'CEK → TANYA → PUTUSKAN → TINDAK → FOLLOW UP. Pastikan delivery kembali berjalan dan hasilnya dipantau.', 0),
  ('DLV', 'korlap', 'CASE 02', 'Kendaraan bermasalah', 'Kurir membawa 40 box tetapi kendaraan mengalami masalah di perjalanan.', 'Kendaraan bermasalah dapat mengganggu keselamatan, produk, customer, dan operasional.', 'STOP → SECURE → REPORT → SOLVE → FOLLOW UP. Amankan box, laporkan, koordinasikan backup, lalu pastikan delivery selesai.', 10),
  ('DLV', 'korlap', 'CASE 03', 'Customer complaint', 'Customer mengeluhkan makanan terlambat.', 'Complaint perlu ditangani dengan melihat fakta delivery dan penyebab keterlambatan.', 'Identifikasi penyebab → ambil tindakan → update pihak terkait → pastikan penyelesaian → evaluasi agar tidak berulang.', 20),
  ('DLV', 'korlap', 'CASE 04', 'Kurir hadir tetapi belum READY', 'Kurir sudah hadir, tetapi HP belum siap dan kendaraan belum dicek.', 'Hadir belum tentu berarti siap delivery.', 'Lakukan readiness check: PERSON + VEHICLE + EQUIPMENT + APPEARANCE. Jika belum siap, selesaikan gap sebelum deployment.', 30),
  ('DLV', 'korlap', 'CASE 05', 'Manpower kurang', 'Satu kurir tidak hadir sehingga jumlah manpower kurang untuk area delivery.', 'Kekurangan manpower perlu diketahui sebelum operasional berjalan.', 'Cek attendance → hitung kebutuhan → REDISTRIBUSI atau BACKUP → pastikan area tetap ter-cover.', 40),
  ('DLV', 'korlap', 'CASE 06', 'Delivery tidak update', 'Status delivery belum diperbarui dan Korlap belum menerima informasi.', 'Jangan menunggu masalah menjadi besar.', 'Cek status → tanyakan pihak terkait → tentukan tindakan → follow up sampai status jelas.', 50),
  ('DLV', 'korlap', 'CASE 07', 'Customer sulit dihubungi', 'Kurir sudah sampai area tujuan tetapi customer sulit dihubungi.', 'Ini merupakan early warning yang perlu dipantau sebelum berdampak ke delivery.', 'Follow-up sesuai SOP, pastikan status diketahui, dan eskalasi ke Korlap/PIC bila membutuhkan bantuan.', 60),
  ('DLV', 'korlap', 'CASE 08', 'Teguran karena pelanggaran berulang', 'Kurir kembali melakukan pelanggaran setelah sebelumnya diberi arahan.', 'Tindakan disiplin perlu berbasis fakta dan mengikuti ketentuan perusahaan.', 'VERIFIKASI → KLARIFIKASI → COACHING → DOKUMENTASI → FOLLOW UP. Pelanggaran berulang dapat dieskalasikan sesuai ketentuan perusahaan.', 70),
  ('DLV', 'korlap', 'CASE 09', 'Hasil monitoring menunjukkan area bermasalah', 'Satu area menunjukkan keterlambatan dan complaint yang berulang.', 'Data harian dapat digunakan untuk menemukan pola masalah.', 'Review data → identifikasi pola → tentukan action plan → coaching bila diperlukan → monitor hasil perbaikan.', 80),
  ('DLV', 'korlap', 'CASE 10', 'Operasional selesai tetapi belum direview', 'Semua kurir sudah pulang, tetapi tidak ada review kendala dan action plan.', 'Sesi belum selesai ketika kurir pulang.', 'Cek delivery, complaint, box bermasalah, keterlambatan, kendaraan, kejadian khusus, masalah berulang, lalu tentukan action plan berikutnya.', 90),
  ('DLV', 'kurir', 'CASE 01', 'Customer sulit dihubungi', 'Kurir tiba di lokasi tetapi customer belum dapat dihubungi.', 'Jangan langsung meninggalkan lokasi tanpa mengikuti alur penanganan.', 'Tetap sopan → follow-up sesuai SOP → cek status → lapor Korlap/PIC bila membutuhkan bantuan atau eskalasi.', 0),
  ('DLV', 'kurir', 'CASE 02', 'Kendaraan bermasalah', 'Kendaraan bermasalah saat membawa pesanan.', 'Keselamatan dan keamanan box harus dijaga terlebih dahulu.', 'Amankan box → laporkan kondisi → minta/ikuti arahan backup → lanjutkan delivery → pastikan status selesai.', 10),
  ('DLV', 'kurir', 'CASE 03', 'Delivery terlambat', 'Delivery melewati waktu target.', 'Keterlambatan perlu ditangani, bukan dibiarkan tanpa informasi.', 'Cek penyebab → lakukan tindakan → update status → laporkan kendala yang memengaruhi delivery.', 20),
  ('DLV', 'kurir', 'CASE 04', 'Seragam dan identitas belum sesuai', 'Sebelum berangkat, seragam atau identitas belum sesuai standar.', 'Kesiapan person adalah bagian dari READY.', 'Lengkapi seragam dan identitas sesuai standar sebelum berangkat.', 30),
  ('DLV', 'kurir', 'CASE 05', 'BBM tidak cukup', 'Kendaraan aman, tetapi BBM tidak cukup untuk menyelesaikan delivery.', 'Kesiapan kendaraan harus diperiksa sebelum deployment.', 'Pastikan BBM cukup sebelum berangkat dan koordinasikan bila kondisi tersebut sudah mengganggu rencana delivery.', 40),
  ('DLV', 'kurir', 'CASE 06', 'HP dan baterai tidak siap', 'HP aktif tetapi baterai rendah dan perlengkapan pendukung belum siap.', 'Equipment merupakan bagian dari kesiapan delivery.', 'Pastikan HP, baterai, e-money, delivery box/tas, dan perlengkapan pendukung siap sebelum berangkat.', 50),
  ('DLV', 'kurir', 'CASE 07', 'Jumlah box tidak sesuai penugasan', 'Kurir menerima jumlah box yang tidak sesuai dengan informasi penugasan.', 'Kurir perlu memahami apa yang dibawa sebelum berangkat.', 'Cek jumlah dan penugasan → tanyakan bila ada ketidaksesuaian → laporkan/koordinasikan sebelum melanjutkan.', 60),
  ('DLV', 'kurir', 'CASE 08', 'Alamat atau tujuan belum jelas', 'Kurir belum memahami alamat tujuan dan prioritas delivery.', 'Penugasan harus jelas: area, jumlah, customer, tujuan, dan prioritas.', 'Pastikan informasi tujuan dan prioritas jelas sebelum berangkat.', 70),
  ('DLV', 'kurir', 'CASE 09', 'Customer menyampaikan complaint', 'Customer mengeluhkan kondisi atau keterlambatan delivery.', 'Customer complaint harus ditangani dengan komunikasi yang baik dan berbasis fakta.', 'Dengarkan → tetap sopan dan jangan berdebat → cek fakta/status → ikuti SOP → lapor bila perlu eskalasi.', 80),
  ('DLV', 'kurir', 'CASE 10', 'Setelah delivery selesai', 'Delivery sudah selesai, tetapi ada kejadian khusus selama perjalanan.', 'Tugas tidak berhenti pada “sudah berangkat” atau sekadar sampai tujuan.', 'Pastikan status delivery ter-update → laporkan kendala/kejadian khusus → rapikan perlengkapan → sampaikan informasi penting untuk sesi berikutnya.', 90),
  ('DLV', 'packing', 'CASE 01', 'Label tidak sesuai', 'Saat pengecekan, label box tidak sesuai dengan order.', 'Label adalah salah satu kontrol utama sebelum box diteruskan.', 'JANGAN DITERUSKAN. Pisahkan box dan kembalikan ke proses terkait sesuai prosedur.', 0),
  ('DLV', 'packing', 'CASE 02', 'Jumlah box selisih', 'Manifest 100 box, tetapi box aktual yang diterima hanya 98.', 'Selisih jumlah harus ditahan dan dicek sebelum handover.', 'STOP → CHECK → REPORT. Cek manifest dan hasil scan, lalu informasikan PIC.', 10),
  ('DLV', 'packing', 'CASE 03', 'Box belum di-scan', 'Box sudah lengkap tetapi belum di-scan.', 'Box belum dapat dianggap siap hanya karena kondisinya lengkap.', 'BELUM READY → lakukan pengecekan dan scan. Prinsipnya 1 BOX = 1 SCAN = 1 CONTROL.', 20),
  ('DLV', 'packing', 'CASE 04', 'Box rusak atau terbuka', 'Box diterima dalam kondisi rusak, terbuka, atau bocor.', 'Kondisi box harus sesuai sebelum masuk proses berikutnya.', 'Pisahkan box → lakukan perbaikan/penggantian sesuai alur → pastikan kondisi aman sebelum diteruskan.', 30),
  ('DLV', 'packing', 'CASE 05', 'Sesi tidak sesuai', 'Box masuk ke area packing tetapi ternyata untuk sesi yang berbeda.', 'Sesi merupakan bagian dari CHECK 4 HAL.', 'Tahan box dan jangan diteruskan sebelum ketidaksesuaian sesi ditangani sesuai prosedur.', 40),
  ('DLV', 'packing', 'CASE 06', 'Perlengkapan packing belum lengkap', 'Box sudah ter-scan tetapi plastik atau perlengkapan yang dibutuhkan belum tersedia.', 'Scan bukan akhir proses; box masih harus melalui packing.', 'Lengkapi plastik, alat makan atau kabel ties bila diperlukan, lalu pastikan final condition sesuai.', 50),
  ('DLV', 'packing', 'CASE 07', 'Manifest belum dicek', 'Jumlah box terlihat sesuai, tetapi manifest belum dibandingkan dengan box aktual dan hasil scan.', 'Manifest check membantu memastikan jumlah yang seharusnya, aktual, dan tercatat selaras.', 'PRINT → CHECKLIST → CONFIRM. Jika ada selisih → STOP → CHECK → REPORT.', 60),
  ('DLV', 'packing', 'CASE 08', 'Box ditaruh sembarangan', 'Box sudah siap tetapi diletakkan sembarangan sehingga berisiko rusak.', 'Handling yang benar menjaga kualitas dan keamanan box.', 'Jaga box tetap aman, jangan melempar atau menumpuk sembarangan, dan hindari paparan panas berlebihan.', 70),
  ('DLV', 'packing', 'CASE 09', 'APD tidak lengkap', 'Staff packing bekerja tanpa masker atau hairnet.', 'APD adalah bagian dari keamanan dan higienitas proses.', 'Lengkapi APD wajib: masker dan hairnet, lalu lanjutkan pekerjaan sesuai standar.', 80),
  ('DLV', 'packing', 'CASE 10', 'Box belum siap saat handover', 'Kurir datang, tetapi final check belum selesai.', 'Handover hanya dilakukan saat box sudah READY.', 'Jangan serahkan dulu. Selesaikan CHECK → SCAN → PACK → VERIFY, cek manifest, lalu HANDOVER ketika seluruh kondisi OK.', 90);

insert into public.lms_quiz (division_id, role_kode, pertanyaan, opsi, jawaban, penjelasan, urutan) values
  ('DLV', 'korlap', 'Kurir belum berangkat 20 menit setelah jadwal. Langkah pertama Korlap?', array['Langsung menegur', 'Cek fakta kondisi aktual', 'Menunggu complaint', 'Membiarkan']::text[], 1, 'Problem solving dimulai dengan CEK: pastikan fakta masalah.', 0),
  ('DLV', 'korlap', 'Urutan problem solving Korlap yang sesuai?', array['Tanya → Cek → Pulang', 'Cek → Tanya → Putuskan → Tindak → Follow Up', 'Tindak → Cek → Abaikan', 'Lapor → Pulang → Follow Up']::text[], 1, 'Gunakan pola CEK → TANYA → PUTUSKAN → TINDAK → FOLLOW UP.', 10),
  ('DLV', 'korlap', 'Sebelum operasional, Korlap perlu memastikan apa?', array['Hanya jumlah kurir', 'Attendance dan kecukupan manpower', 'Hanya complaint', 'Hanya kendaraan']::text[], 1, 'Kontrol pre-operation dimulai dari attendance dan manpower.', 20),
  ('DLV', 'korlap', 'Kurir hadir tetapi HP dan kendaraan belum siap. Statusnya?', array['READY', 'Belum READY', 'Selesai', 'Tidak perlu dicek']::text[], 1, 'READY mencakup PERSON + VEHICLE + EQUIPMENT + APPEARANCE.', 30),
  ('DLV', 'korlap', 'Saat monitoring, Korlap seharusnya?', array['Menunggu laporan masalah', 'Aktif memonitor kondisi lapangan', 'Hanya melihat akhir bulan', 'Hanya menangani complaint']::text[], 1, 'Korlap aktif memonitor attendance, readiness, productivity, timing, area, quality, complaint, dan issue.', 40),
  ('DLV', 'korlap', 'Sinyal “delivery tidak update” sebaiknya diperlakukan sebagai?', array['Early warning', 'Masalah yang boleh diabaikan', 'Hasil akhir', 'Bukan tanggung jawab Korlap']::text[], 0, 'Early warning perlu ditindaklanjuti sebelum dampaknya membesar.', 50),
  ('DLV', 'korlap', 'Dalam coaching kurir, fokus utama sebaiknya?', array['Label pribadi', 'Fakta, penyebab, solusi, komitmen, follow-up', 'Menunggu masalah berulang', 'Menghindari pembicaraan']::text[], 1, 'Coaching diarahkan pada fakta dan tindakan perbaikan, bukan label pribadi.', 60),
  ('DLV', 'korlap', 'Urutan penanganan kondisi darurat yang sesuai materi?', array['Report → Stop → Pulang', 'STOP → SECURE → REPORT → SOLVE → FOLLOW UP', 'Solve → Ignore → Follow Up', 'Follow Up → Stop']::text[], 1, 'Alur darurat dimulai dari keselamatan dan pengamanan kondisi.', 70),
  ('DLV', 'korlap', 'Jika pelanggaran berulang terjadi, langkah setelah coaching dan dokumentasi adalah?', array['Tidak perlu apa-apa', 'Follow up dan eskalasi sesuai ketentuan bila berulang', 'Langsung pulang', 'Hapus catatan']::text[], 1, 'Pelanggaran berulang dapat dieskalasikan sesuai ketentuan perusahaan setelah proses berbasis fakta.', 80),
  ('DLV', 'korlap', 'Apa tujuan review post-operation?', array['Sekadar menutup shift', 'Review, belajar, dan membuat action plan', 'Menghapus semua kendala', 'Menunggu complaint berikutnya']::text[], 1, 'POST-OPERATION = REVIEW → LEARN → IMPROVE dan menetapkan action plan berikutnya.', 90),
  ('DLV', 'kurir', 'Sebelum delivery, hadir saja sudah cukup?', array['Ya', 'Tidak, harus READY', 'Hanya jika ramai', 'Tidak perlu dicek']::text[], 1, 'Modul menegaskan: hadir belum tentu READY.', 0),
  ('DLV', 'kurir', 'Mana yang termasuk kesiapan kendaraan?', array['BBM cukup dan kendaraan aman', 'Hanya warna kendaraan', 'Hanya nomor kendaraan', 'Tidak perlu dicek']::text[], 0, 'Vehicle readiness mencakup kendaraan aman dan BBM cukup.', 10),
  ('DLV', 'kurir', 'Apa yang harus dipahami sebelum berangkat?', array['Hanya jumlah box', 'Apa yang dibawa, ke mana, berapa jumlahnya, dan prioritas', 'Hanya nama Korlap', 'Hanya jam pulang']::text[], 1, 'Kurir perlu memahami area, jumlah, customer/tujuan, dan prioritas.', 20),
  ('DLV', 'kurir', 'Standar delivery “TEPAT” berarti memastikan?', array['Orang, alamat, jumlah, dan pesanan sesuai', 'Datang tanpa komunikasi', 'Selalu paling cepat', 'Mengabaikan jumlah']::text[], 0, 'TEPAT mencakup orang, alamat, jumlah, dan pesanan.', 30),
  ('DLV', 'kurir', 'Jika terjadi kendala yang memengaruhi delivery, tindakan yang sesuai?', array['Diam', 'Lapor', 'Menunggu sampai besok', 'Mengabaikan']::text[], 1, 'LAPOR berarti segera melaporkan kendala yang memengaruhi delivery.', 40),
  ('DLV', 'kurir', 'Saat kendaraan bermasalah, prioritas awal?', array['Mengejar waktu tanpa berhenti', 'Amankan box dan kondisi, lalu laporkan', 'Meninggalkan box', 'Mengabaikan masalah']::text[], 1, 'Contoh tindakan: amankan box → laporkan → ikuti arahan backup → lanjutkan delivery.', 50),
  ('DLV', 'kurir', 'Saat customer complaint, kurir sebaiknya?', array['Berdebat', 'Tetap sopan, dengarkan, dan cek fakta/status', 'Langsung pergi', 'Menyalahkan customer']::text[], 1, 'Customer complaint ditangani dengan komunikasi sopan dan pengecekan fakta.', 60),
  ('DLV', 'kurir', 'Jika alamat/tujuan belum jelas sebelum berangkat?', array['Tetap berangkat tanpa bertanya', 'Pastikan informasi tujuan jelas', 'Abaikan', 'Tunggu complaint']::text[], 1, 'Penugasan harus dipahami sebelum delivery.', 70),
  ('DLV', 'kurir', 'Setelah delivery selesai, yang perlu dilakukan?', array['Tidak perlu update', 'Pastikan status ter-update dan laporkan kejadian khusus', 'Langsung pulang tanpa informasi', 'Hapus data']::text[], 1, 'Setelah delivery, status harus jelas dan kendala/kejadian khusus dilaporkan.', 80),
  ('DLV', 'kurir', 'Urutan prinsip delivery yang digunakan dalam materi adalah?', array['Cepat, diam, selesai', 'TEPAT • CEPAT • AMAN • SOPAN • LAPOR', 'Aman saja', 'Sopan saja']::text[], 1, 'Lima standar delivery: TEPAT, CEPAT, AMAN, SOPAN, LAPOR.', 90),
  ('DLV', 'packing', 'Prinsip scan untuk box adalah?', array['1 box = 1 scan', '1 box = 2 scan', 'Scan jika sempat', 'Tidak perlu scan']::text[], 0, 'Rule utama: 1 BOX = 1 SCAN = 1 CONTROL.', 0),
  ('DLV', 'packing', 'Saat menerima box, empat hal yang dicek adalah?', array['Jumlah, kondisi box, label/kode, sesi', 'Harga, warna, ukuran, nama', 'Hanya label', 'Hanya jumlah']::text[], 0, 'CHECK 4 HAL: jumlah, kondisi box, label/kode, dan sesi.', 10),
  ('DLV', 'packing', 'Jika label box tidak sesuai, tindakan yang tepat?', array['Tetap handover', 'Jangan diteruskan', 'Abaikan', 'Serahkan ke customer']::text[], 1, 'Label salah harus ditahan dan ditangani sesuai prosedur.', 20),
  ('DLV', 'packing', 'Manifest 100, aktual 98. Apa tindakan?', array['Langsung handover', 'STOP → CHECK → REPORT', 'Tambah angka di manifest', 'Abaikan']::text[], 1, 'Selisih jumlah harus dihentikan, dicek, dan dilaporkan.', 30),
  ('DLV', 'packing', 'Setelah scan, apakah box langsung READY?', array['Ya', 'Tidak, masih harus masuk proses packing', 'Tidak perlu dicek', 'Hanya jika kurir datang']::text[], 1, 'Setelah scan, box wajib masuk proses packing.', 40),
  ('DLV', 'packing', 'Yang termasuk final condition box adalah?', array['Tertutup, aman, bebas benda asing', 'Terbuka agar mudah dicek', 'Dilempar ke area kurir', 'Tidak perlu dicek']::text[], 0, 'Final condition harus tertutup, aman, dan bebas benda asing.', 50),
  ('DLV', 'packing', 'Sebelum handover, salah satu checklist wajib adalah?', array['Jumlah box sesuai', 'Mengabaikan manifest', 'Tidak perlu scan', 'Tidak perlu cek label']::text[], 0, 'Final check mencakup jumlah, scan, label/kode, sesi, kondisi, perlengkapan, dan manifest.', 60),
  ('DLV', 'packing', 'Jika box rusak, prinsip penanganannya?', array['Abaikan', 'Pisahkan lalu perbaiki/ganti sesuai alur', 'Langsung handover', 'Sembunyikan']::text[], 1, 'Box rusak dipisahkan dan ditangani sesuai prosedur.', 70),
  ('DLV', 'packing', 'APD wajib pada proses packing yang disebut dalam materi?', array['Masker dan hairnet', 'Topi bebas', 'Tidak ada', 'Sarung tangan saja']::text[], 0, 'Materi menyebut masker dan hairnet sebagai APD wajib.', 80),
  ('DLV', 'packing', 'Handover dilakukan ketika?', array['Box baru diterima', 'Box READY dan sudah terverifikasi', 'Sebelum scan', 'Sebelum final check']::text[], 1, 'READY → HANDOVER → DELIVERY. Serahkan hanya box yang sudah lengkap dan terverifikasi.', 90);

insert into public.lms_refreshment (division_id, role_kode, pertanyaan, opsi, jawaban, urutan) values
  ('DLV', 'korlap', 'Kurir belum berangkat 20 menit setelah jadwal. Langkah pertama Korlap?', array['Langsung menegur', 'Cek fakta kondisi aktual', 'Menunggu complaint', 'Membiarkan']::text[], 1, 0),
  ('DLV', 'korlap', 'Urutan problem solving Korlap yang sesuai?', array['Tanya → Cek → Pulang', 'Cek → Tanya → Putuskan → Tindak → Follow Up', 'Tindak → Cek → Abaikan', 'Lapor → Pulang → Follow Up']::text[], 1, 10),
  ('DLV', 'korlap', 'Sebelum operasional, Korlap perlu memastikan apa?', array['Hanya jumlah kurir', 'Attendance dan kecukupan manpower', 'Hanya complaint', 'Hanya kendaraan']::text[], 1, 20),
  ('DLV', 'korlap', 'Kurir hadir tetapi HP dan kendaraan belum siap. Statusnya?', array['READY', 'Belum READY', 'Selesai', 'Tidak perlu dicek']::text[], 1, 30),
  ('DLV', 'korlap', 'Saat monitoring, Korlap seharusnya?', array['Menunggu laporan masalah', 'Aktif memonitor kondisi lapangan', 'Hanya melihat akhir bulan', 'Hanya menangani complaint']::text[], 1, 40),
  ('DLV', 'korlap', 'Sinyal “delivery tidak update” sebaiknya diperlakukan sebagai?', array['Early warning', 'Masalah yang boleh diabaikan', 'Hasil akhir', 'Bukan tanggung jawab Korlap']::text[], 0, 50),
  ('DLV', 'korlap', 'Dalam coaching kurir, fokus utama sebaiknya?', array['Label pribadi', 'Fakta, penyebab, solusi, komitmen, follow-up', 'Menunggu masalah berulang', 'Menghindari pembicaraan']::text[], 1, 60),
  ('DLV', 'korlap', 'Urutan penanganan kondisi darurat yang sesuai materi?', array['Report → Stop → Pulang', 'STOP → SECURE → REPORT → SOLVE → FOLLOW UP', 'Solve → Ignore → Follow Up', 'Follow Up → Stop']::text[], 1, 70),
  ('DLV', 'korlap', 'Jika pelanggaran berulang terjadi, langkah setelah coaching dan dokumentasi adalah?', array['Tidak perlu apa-apa', 'Follow up dan eskalasi sesuai ketentuan bila berulang', 'Langsung pulang', 'Hapus catatan']::text[], 1, 80),
  ('DLV', 'korlap', 'Apa tujuan review post-operation?', array['Sekadar menutup shift', 'Review, belajar, dan membuat action plan', 'Menghapus semua kendala', 'Menunggu complaint berikutnya']::text[], 1, 90),
  ('DLV', 'kurir', 'Sebelum delivery, hadir saja sudah cukup?', array['Ya', 'Tidak, harus READY', 'Hanya jika ramai', 'Tidak perlu dicek']::text[], 1, 0),
  ('DLV', 'kurir', 'Mana yang termasuk kesiapan kendaraan?', array['BBM cukup dan kendaraan aman', 'Hanya warna kendaraan', 'Hanya nomor kendaraan', 'Tidak perlu dicek']::text[], 0, 10),
  ('DLV', 'kurir', 'Apa yang harus dipahami sebelum berangkat?', array['Hanya jumlah box', 'Apa yang dibawa, ke mana, berapa jumlahnya, dan prioritas', 'Hanya nama Korlap', 'Hanya jam pulang']::text[], 1, 20),
  ('DLV', 'kurir', 'Standar delivery “TEPAT” berarti memastikan?', array['Orang, alamat, jumlah, dan pesanan sesuai', 'Datang tanpa komunikasi', 'Selalu paling cepat', 'Mengabaikan jumlah']::text[], 0, 30),
  ('DLV', 'kurir', 'Jika terjadi kendala yang memengaruhi delivery, tindakan yang sesuai?', array['Diam', 'Lapor', 'Menunggu sampai besok', 'Mengabaikan']::text[], 1, 40),
  ('DLV', 'kurir', 'Saat kendaraan bermasalah, prioritas awal?', array['Mengejar waktu tanpa berhenti', 'Amankan box dan kondisi, lalu laporkan', 'Meninggalkan box', 'Mengabaikan masalah']::text[], 1, 50),
  ('DLV', 'kurir', 'Saat customer complaint, kurir sebaiknya?', array['Berdebat', 'Tetap sopan, dengarkan, dan cek fakta/status', 'Langsung pergi', 'Menyalahkan customer']::text[], 1, 60),
  ('DLV', 'kurir', 'Jika alamat/tujuan belum jelas sebelum berangkat?', array['Tetap berangkat tanpa bertanya', 'Pastikan informasi tujuan jelas', 'Abaikan', 'Tunggu complaint']::text[], 1, 70),
  ('DLV', 'kurir', 'Setelah delivery selesai, yang perlu dilakukan?', array['Tidak perlu update', 'Pastikan status ter-update dan laporkan kejadian khusus', 'Langsung pulang tanpa informasi', 'Hapus data']::text[], 1, 80),
  ('DLV', 'kurir', 'Urutan prinsip delivery yang digunakan dalam materi adalah?', array['Cepat, diam, selesai', 'TEPAT • CEPAT • AMAN • SOPAN • LAPOR', 'Aman saja', 'Sopan saja']::text[], 1, 90),
  ('DLV', 'packing', 'Prinsip scan untuk box adalah?', array['1 box = 1 scan', '1 box = 2 scan', 'Scan jika sempat', 'Tidak perlu scan']::text[], 0, 0),
  ('DLV', 'packing', 'Saat menerima box, empat hal yang dicek adalah?', array['Jumlah, kondisi box, label/kode, sesi', 'Harga, warna, ukuran, nama', 'Hanya label', 'Hanya jumlah']::text[], 0, 10),
  ('DLV', 'packing', 'Jika label box tidak sesuai, tindakan yang tepat?', array['Tetap handover', 'Jangan diteruskan', 'Abaikan', 'Serahkan ke customer']::text[], 1, 20),
  ('DLV', 'packing', 'Manifest 100, aktual 98. Apa tindakan?', array['Langsung handover', 'STOP → CHECK → REPORT', 'Tambah angka di manifest', 'Abaikan']::text[], 1, 30),
  ('DLV', 'packing', 'Setelah scan, apakah box langsung READY?', array['Ya', 'Tidak, masih harus masuk proses packing', 'Tidak perlu dicek', 'Hanya jika kurir datang']::text[], 1, 40),
  ('DLV', 'packing', 'Yang termasuk final condition box adalah?', array['Tertutup, aman, bebas benda asing', 'Terbuka agar mudah dicek', 'Dilempar ke area kurir', 'Tidak perlu dicek']::text[], 0, 50),
  ('DLV', 'packing', 'Sebelum handover, salah satu checklist wajib adalah?', array['Jumlah box sesuai', 'Mengabaikan manifest', 'Tidak perlu scan', 'Tidak perlu cek label']::text[], 0, 60),
  ('DLV', 'packing', 'Jika box rusak, prinsip penanganannya?', array['Abaikan', 'Pisahkan lalu perbaiki/ganti sesuai alur', 'Langsung handover', 'Sembunyikan']::text[], 1, 70),
  ('DLV', 'packing', 'APD wajib pada proses packing yang disebut dalam materi?', array['Masker dan hairnet', 'Topi bebas', 'Tidak ada', 'Sarung tangan saja']::text[], 0, 80),
  ('DLV', 'packing', 'Handover dilakukan ketika?', array['Box baru diterima', 'Box READY dan sudah terverifikasi', 'Sebelum scan', 'Sebelum final check']::text[], 1, 90);

insert into public.lms_gallery (division_id, kategori, judul, periode, nama, subjudul, gambar, urutan) values
  ('DLV', 'Courier Standard', 'Atribut Kurir', 'Courier Standard', 'Healthy Go', 'Standar pakaian dan penampilan kurir', '/training/std-pakaian.png', 0),
  ('DLV', 'Courier Standard', 'Tas Kurir', 'Courier Standard', 'Healthy Go', 'Tas kurir dalam kondisi bersih & box tertata rapi', '/training/std-tas.png', 10),
  ('DLV', 'Courier Standard', 'Identitas Kurir', 'Courier Standard', 'Healthy Go', 'KTP & SIM dibawa saat bekerja', '/training/identitas-kurir.png', 20),
  ('DLV', 'Courier Standard', 'Courier Mentality', 'Courier Standard', 'Healthy Go', 'Sikap positif, tanggung jawab, dan memberikan yang terbaik.', '/training/Mentality-Kurir.png', 30),
  ('DLV', 'Courier Standard', 'Integrity Awareness', 'Courier Standard', 'Healthy Go', 'Integritas Nomor Satu.', '/training/integrity-awareness.png', 40),
  ('DLV', 'Top Kurir of the Month', 'Top Kurir of the Month', 'Oktober 2026', 'Nama Kurir', 'Kurir Area', '/training/logo_hg_hijau_cut.png', 50),
  ('DLV', 'Best Delivery Moment', 'Training Kurir', 'September 2026', 'Jabodetabek', 'Training kurir untuk meningkatkan kompetensi & standar pelayanan kurir', '/training/training-kurir.png', 60);

update public.lms_divisi set refreshment_tanggal = '2026-10-01' where division_id = 'DLV';

commit;
