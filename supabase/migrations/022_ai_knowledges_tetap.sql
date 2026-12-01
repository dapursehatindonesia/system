-- =====================================================================
-- 022 — AI KNOWLEDGES TETAP ADA SAAT KONTEN LMS DIHAPUS
-- • Modul / gallery / case dihapus → knowledge-nya TIDAK ikut hilang,
--   hanya ditandai "sumber dihapus" dan tetap dipakai Chat AI.
--   Hapus permanen dilakukan admin di Backoffice → LMS → AI Knowledges.
-- • Kolom "panjang" untuk daftar per halaman (tanpa mengambil seluruh teks).
-- Jalankan SETELAH 021. Jalankan SEKALI saja.
-- =====================================================================
begin;

alter table public.lms_ai_pengetahuan
  add column if not exists sumber_dihapus boolean not null default false,
  add column if not exists panjang int generated always as (coalesce(length(isi), 0)) stored;

-- Admin LMS boleh menghapus knowledge secara permanen
drop policy if exists "hapus: admin lms" on public.lms_ai_pengetahuan;
create policy "hapus: admin lms" on public.lms_ai_pengetahuan for delete to authenticated
  using (public.lms_kelola(division_id));
grant delete on public.lms_ai_pengetahuan to authenticated;

create or replace function public.lms_ai_sinkron() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_sumber text := case tg_table_name when 'lms_modules' then 'modul' when 'lms_gallery' then 'gallery'
                                      when 'lms_weekly_cases' then 'case_mingguan' else 'case' end;
  v_judul text; v_isi text; v_file text; v_role text;
begin
  if tg_op = 'DELETE' then
    -- Knowledge tetap disimpan & dipakai; hanya ditandai sumbernya sudah dihapus
    update lms_ai_pengetahuan set sumber_dihapus = true where sumber = v_sumber and sumber_id = old.id;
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
    insert into lms_ai_pengetahuan (division_id, role_kode, sumber, sumber_id, judul, file_url, status, aktif)
    values (new.division_id, v_role, v_sumber, new.id, v_judul, v_file, 'menunggu', new.aktif)
    on conflict (sumber, sumber_id) do update set
      division_id = excluded.division_id, role_kode = excluded.role_kode, judul = excluded.judul, aktif = excluded.aktif,
      file_url = excluded.file_url, sumber_dihapus = false,
      status  = case when lms_ai_pengetahuan.file_url is distinct from excluded.file_url then 'menunggu' else lms_ai_pengetahuan.status end,
      diedit  = case when lms_ai_pengetahuan.file_url is distinct from excluded.file_url then false else lms_ai_pengetahuan.diedit end,
      pesan   = case when lms_ai_pengetahuan.file_url is distinct from excluded.file_url then null else lms_ai_pengetahuan.pesan end;
  else
    insert into lms_ai_pengetahuan (division_id, role_kode, sumber, sumber_id, judul, isi, status, aktif)
    values (new.division_id, v_role, v_sumber, new.id, v_judul, v_isi, 'siap', new.aktif)
    on conflict (sumber, sumber_id) do update set
      division_id = excluded.division_id, role_kode = excluded.role_kode, judul = excluded.judul,
      isi = excluded.isi, status = 'siap', diedit = false, aktif = excluded.aktif, sumber_dihapus = false;
  end if;
  return new;
end $$;

commit;
