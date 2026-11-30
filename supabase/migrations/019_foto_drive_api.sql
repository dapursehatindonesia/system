-- =====================================================================
-- 019_foto_drive_api.sql
-- Foto disimpan lewat Google Drive API langsung (tanpa Apps Script).
--   - foto_folders: menyimpan ID folder Drive (Healthy Go - Foto / foto-absen / 2026-11)
--     supaya tidak perlu mencari folder di setiap upload, dan tidak terbuat folder kembar.
-- Jalankan SETELAH 001–018. Jalankan SEKALI saja.
-- =====================================================================
begin;

create table if not exists public.foto_folders (
  key        text primary key,          -- mis. "Healthy Go - Foto/foto-absen/2026-11"
  drive_id   text not null,
  created_at timestamptz not null default now()
);
alter table public.foto_folders enable row level security;   -- tanpa policy: hanya Edge Function (service role)

grant select, insert, update, delete on public.foto_files, public.foto_folders to service_role;

commit;
