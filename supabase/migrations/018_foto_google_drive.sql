-- =====================================================================
-- 018_foto_google_drive.sql
-- Foto absen & reimburse disimpan di GOOGLE DRIVE (lewat Apps Script), bukan Supabase Storage.
--   - foto_files: catatan setiap foto (path aplikasi → ID file di Drive). Hanya diisi Edge Function "foto".
--   - foto_ada(): foto dianggap ada kalau tercatat di foto_files (Drive) ATAU masih di Supabase Storage (foto lama).
--   - absen() & aturan pengajuan reimburse memakai foto_ada().
-- Format path tidak berubah: "<id user>/<nama file>.jpg", jadi data & aturan akses lama tetap berlaku.
-- Jalankan SETELAH 001–017. Jalankan SEKALI saja.
-- =====================================================================
begin;

create table public.foto_files (
  path       text primary key,
  bucket     text not null check (bucket in ('foto-absen', 'foto-reimburse')),
  owner_id   uuid not null references public.profiles(id) on delete cascade,
  drive_id   text not null,
  ukuran     int,
  created_at timestamptz not null default now()
);
create index foto_files_owner_idx on public.foto_files (owner_id, created_at);
alter table public.foto_files enable row level security;   -- tanpa policy: hanya Edge Function (service role)

create or replace function public.foto_ada(p_bucket text, p_path text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from foto_files where bucket = p_bucket and path = p_path)
      or exists (select 1 from storage.objects where bucket_id = p_bucket and name = p_path);
$$;
revoke execute on function public.foto_ada(text, text) from public, anon;
grant  execute on function public.foto_ada(text, text) to authenticated, service_role;

-- Pengajuan reimburse: foto wajib benar-benar sudah terunggah
drop policy if exists "ajukan: kurir" on public.dlv_reimburse;
create policy "ajukan: kurir" on public.dlv_reimburse for insert to authenticated
  with check (profile_id = auth.uid() and status = 'Waiting' and nominal is null and diproses_oleh is null
              and tanggal between public.hari_ini() - 14 and public.hari_ini()
              and exists (select 1 from public.profiles where id = auth.uid() and aktif and position_id = 'kurir')
              and (foto_path       is null or (foto_path       like auth.uid()::text || '/%' and public.foto_ada('foto-reimburse', foto_path)))
              and (foto_jarak_path is null or (foto_jarak_path like auth.uid()::text || '/%' and public.foto_ada('foto-reimburse', foto_jarak_path)))
              and (foto_box_path   is null or (foto_box_path   like auth.uid()::text || '/%' and public.foto_ada('foto-reimburse', foto_box_path))));

create or replace function public.absen(p_sesi text, p_lat double precision, p_lng double precision,
                                        p_akurasi double precision, p_foto text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid  uuid := auth.uid();
  v_p    profiles%rowtype;
  v_s    attendance_sessions%rowtype;
  v_hari date := public.hari_ini();
  v_jam  time := public.jam_sekarang();
  v_area uuid;
  v_t    record;
  v_id   uuid;
begin
  if v_uid is null then raise exception 'Belum login.'; end if;
  select * into v_p from profiles where id = v_uid;
  if not found or not v_p.aktif then raise exception 'Akun tidak aktif.'; end if;
  select * into v_s from attendance_sessions where sesi = p_sesi;
  if not found then raise exception 'Sesi % tidak dikenal.', p_sesi; end if;
  if (v_s.untuk = 'kurir') <> (v_p.position_id = 'kurir') then
    raise exception 'Sesi % tidak berlaku untuk jabatan Anda.', p_sesi; end if;

  -- Batas hari & jam hanya untuk sesi kurir
  if v_s.untuk = 'kurir' then
    if not (extract(isodow from v_hari)::int = any (v_s.hari)) then
      raise exception 'Tidak ada sesi % hari ini.', p_sesi; end if;
    if v_jam < v_s.jam_mulai or v_jam > v_s.jam_selesai then
      raise exception 'Absen % hanya bisa pukul % – %.', p_sesi, to_char(v_s.jam_mulai, 'HH24:MI'), to_char(v_s.jam_selesai, 'HH24:MI'); end if;
  end if;

  if exists (select 1 from attendance where profile_id = v_uid and tanggal = v_hari and sesi = p_sesi) then
    raise exception 'Anda sudah absen % hari ini.', p_sesi; end if;
  if p_sesi = 'Pulang' and not exists (select 1 from attendance where profile_id = v_uid and tanggal = v_hari and sesi = 'Masuk' and status = 'Hadir') then
    raise exception 'Absen masuk dulu sebelum absen pulang.'; end if;
  if p_lat is null or p_lng is null then raise exception 'Lokasi tidak terbaca.'; end if;
  if p_akurasi is not null and p_akurasi > 150 then
    raise exception 'Akurasi GPS terlalu rendah (±% m). Pindah ke tempat terbuka lalu coba lagi.', round(p_akurasi); end if;
  if p_foto is null or p_foto not like v_uid::text || '/%' or not public.foto_ada('foto-absen', p_foto) then
    raise exception 'Foto absen tidak ditemukan. Ambil foto ulang.'; end if;

  v_area := public.area_kurir(v_uid);
  select t.id, t.nama, t.radius_m,
         round(6371000 * 2 * asin(least(1.0, sqrt(
           power(sin(radians(t.lat - p_lat) / 2), 2) +
           cos(radians(p_lat)) * cos(radians(t.lat)) * power(sin(radians(t.lng - p_lng) / 2), 2)))))::int as jarak
    into v_t
    from attendance_points t
   where t.aktif
     and ((t.area_id is null and (t.division_id is null or t.division_id = v_p.division_id)) or t.area_id = v_area)
   order by 4 limit 1;
  if not found then raise exception 'Belum ada titik absensi untuk Anda. Hubungi admin.'; end if;
  if v_t.jarak > v_t.radius_m then
    raise exception 'Di luar radius: % m dari %. Maksimal % m.', v_t.jarak, v_t.nama, v_t.radius_m; end if;

  insert into attendance (profile_id, tanggal, sesi, status, jam, point_id, jarak_m, lat, lng, akurasi_m, foto_path, sumber)
  values (v_uid, v_hari, p_sesi, 'Hadir', v_jam, v_t.id, v_t.jarak, p_lat, p_lng, p_akurasi, p_foto, 'app')
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'jam', to_char(v_jam, 'HH24:MI'), 'titik', v_t.nama, 'jarak', v_t.jarak);
end $$;

commit;
