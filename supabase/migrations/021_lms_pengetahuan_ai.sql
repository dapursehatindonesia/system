-- =====================================================================
-- 021 — PENGETAHUAN CHAT AI LMS (semua divisi)
-- Semua konten yang diisi di Backoffice → LMS otomatis menjadi bahan Chat AI:
--   • Cases & Case mingguan → teksnya langsung dipakai (status "siap")
--   • Modul (PDF / link Drive) & Gallery (gambar) → dibaca Gemini sekali,
--     hasil teksnya disimpan di sini (status "menunggu" → "siap" / "gagal").
--     Admin bisa membaca & mengoreksi hasilnya di Backoffice → LMS → Pengetahuan AI.
-- Jalankan SETELAH 020. Jalankan SEKALI saja.
-- =====================================================================
begin;

create table public.lms_ai_pengetahuan (
  id          uuid primary key default gen_random_uuid(),
  division_id text not null references public.lms_divisi(division_id) on delete cascade,
  role_kode   text,                                   -- null = semua role (mis. gallery)
  sumber      text not null check (sumber in ('modul', 'gallery', 'case_mingguan', 'case')),
  sumber_id   uuid not null,
  judul       text not null,
  isi         text,                                   -- teks yang dipakai Chat AI
  file_url    text,                                   -- file yang dibaca (modul/gallery)
  status      text not null default 'menunggu' check (status in ('menunggu', 'proses', 'siap', 'gagal')),
  pesan       text,                                   -- alasan gagal
  diedit      boolean not null default false,         -- teks sudah dikoreksi admin
  aktif       boolean not null default true,
  diproses_at timestamptz,
  updated_at  timestamptz not null default now(),
  unique (sumber, sumber_id)
);
create index on public.lms_ai_pengetahuan (division_id, status);
create trigger lms_ai_pengetahuan_stempel before update on public.lms_ai_pengetahuan
  for each row execute function public.lms_stempel();

alter table public.lms_ai_pengetahuan enable row level security;
-- Admin LMS divisi itu boleh melihat & mengoreksi teks. Tambah/hapus hanya lewat trigger.
create policy "baca: admin lms" on public.lms_ai_pengetahuan for select to authenticated
  using (public.lms_kelola(division_id));
create policy "koreksi: admin lms" on public.lms_ai_pengetahuan for update to authenticated
  using (public.lms_kelola(division_id)) with check (public.lms_kelola(division_id));
grant select, update on public.lms_ai_pengetahuan to authenticated;

-- ---------- Sinkron otomatis dari tabel konten ----------
create or replace function public.lms_ai_sinkron() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_sumber text := case tg_table_name when 'lms_modules' then 'modul' when 'lms_gallery' then 'gallery'
                                      when 'lms_weekly_cases' then 'case_mingguan' else 'case' end;
  v_judul text; v_isi text; v_file text; v_role text;
begin
  if tg_op = 'DELETE' then
    delete from lms_ai_pengetahuan where sumber = v_sumber and sumber_id = old.id;
    return old;
  end if;

  if v_sumber = 'modul' then
    v_judul := new.judul; v_file := new.url; v_role := new.role_kode;
  elsif v_sumber = 'gallery' then
    v_judul := concat_ws(' · ', new.kategori, new.judul, nullif(new.periode, ''), nullif(new.nama, ''));
    v_file := new.gambar; v_role := null;
  elsif v_sumber = 'case_mingguan' then
    v_judul := concat_ws(' · ', 'Case mingguan', nullif(new.minggu, ''), new.judul); v_role := new.role_kode;
    v_isi := concat_ws(E'\n', 'Situasi: ' || nullif(new.situasi, ''), 'Penjelasan: ' || nullif(new.penjelasan, ''), 'Solusi: ' || nullif(new.solusi, ''));
  else
    v_judul := concat_ws(' · ', nullif(new.kode, ''), new.judul); v_role := new.role_kode;
    v_isi := concat_ws(E'\n', 'Situasi: ' || nullif(new.situasi, ''), 'Penjelasan: ' || nullif(new.penjelasan, ''), 'Solusi: ' || nullif(new.solusi, ''));
  end if;

  if v_sumber in ('modul', 'gallery') then
    -- File baru / berubah → perlu dibaca ulang oleh AI
    insert into lms_ai_pengetahuan (division_id, role_kode, sumber, sumber_id, judul, file_url, status, aktif)
    values (new.division_id, v_role, v_sumber, new.id, v_judul, v_file, 'menunggu', new.aktif)
    on conflict (sumber, sumber_id) do update set
      division_id = excluded.division_id, role_kode = excluded.role_kode, judul = excluded.judul, aktif = excluded.aktif,
      file_url = excluded.file_url,
      status  = case when lms_ai_pengetahuan.file_url is distinct from excluded.file_url then 'menunggu' else lms_ai_pengetahuan.status end,
      diedit  = case when lms_ai_pengetahuan.file_url is distinct from excluded.file_url then false else lms_ai_pengetahuan.diedit end,
      pesan   = case when lms_ai_pengetahuan.file_url is distinct from excluded.file_url then null else lms_ai_pengetahuan.pesan end;
  else
    insert into lms_ai_pengetahuan (division_id, role_kode, sumber, sumber_id, judul, isi, status, aktif)
    values (new.division_id, v_role, v_sumber, new.id, v_judul, v_isi, 'siap', new.aktif)
    on conflict (sumber, sumber_id) do update set
      division_id = excluded.division_id, role_kode = excluded.role_kode, judul = excluded.judul,
      isi = excluded.isi, status = 'siap', diedit = false, aktif = excluded.aktif;
  end if;
  return new;
end $$;

do $$ declare t text; begin
  foreach t in array array['lms_modules', 'lms_gallery', 'lms_weekly_cases', 'lms_cases'] loop
    execute format('create trigger %I_ai after insert or update or delete on public.%I for each row execute function public.lms_ai_sinkron()', t, t);
  end loop;
end $$;

-- ---------- Isi awal dari konten yang sudah ada ----------
-- (update kosong memicu trigger di atas untuk setiap baris)
update public.lms_modules      set urutan = urutan;
update public.lms_gallery      set urutan = urutan;
update public.lms_weekly_cases set urutan = urutan;
update public.lms_cases        set urutan = urutan;

commit;
