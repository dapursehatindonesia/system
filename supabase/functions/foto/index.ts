// =====================================================================
// Edge Function: foto
// Menyimpan & menampilkan foto absen / reimburse di GOOGLE DRIVE lewat Drive API (langsung).
//
// Aksi (POST, wajib login):
//   unggah — { bucket, nama, mime, data(base64) } → simpan ke Drive, catat di foto_files → { path }
//   lihat  — { bucket, path } → cek hak lihat → { url: "data:image/jpeg;base64,..." }
//   unggah_lms — { divisi, nama, mime, data(base64) } → gambar gallery / PDF modul LMS (bisa dilihat lewat link) → { url }
//            Hanya pengelola konten LMS divisi itu (lms_kelola).
//            Foto lama yang masih di Supabase Storage → { legacy: true } (aplikasi memakai Storage)
// Cek koneksi (GET, buka alamat function di browser) → { ok, drive: "terhubung" }
//
// Secrets (Edge Functions → Secrets):
//   GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET — OAuth client dari Google Cloud
//   GDRIVE_REFRESH_TOKEN                   — refresh token akun Google penyimpan foto (scope drive.file)
//   HG_SECRET_KEY, HG_PUBLISHABLE_KEY      — (sudah ada) kalau key bawaan tidak tersedia
// Pengaturan: matikan "Verify JWT" (function ini memeriksa login sendiri).
//
// Struktur folder di Drive: Healthy Go - Foto / foto-absen / 2026-11 / <file>.jpg
// Foto PRIVAT. Scope drive.file: aplikasi hanya bisa mengakses file yang ia buat sendiri.
// =====================================================================
import { createClient } from 'npm:@supabase/supabase-js@2';
import { decodeBase64, encodeBase64 } from 'jsr:@std/encoding@1/base64';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
};
const URL_ = Deno.env.get('SUPABASE_URL')!;
const SECRET = Deno.env.get('HG_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const PUB = Deno.env.get('HG_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY') ?? Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? '';
const G_ID = Deno.env.get('GDRIVE_CLIENT_ID') ?? '';
const G_SECRET = Deno.env.get('GDRIVE_CLIENT_SECRET') ?? '';
const G_REFRESH = Deno.env.get('GDRIVE_REFRESH_TOKEN') ?? '';
const ROOT = 'Healthy Go - Foto';
const FOLDER_MIME = 'application/vnd.google-apps.folder';
const MAX: Record<string, number> = { 'foto-absen': 2 * 1024 * 1024, 'foto-reimburse': 3 * 1024 * 1024, 'lms-gallery': 5 * 1024 * 1024, 'lms-modul': 15 * 1024 * 1024 };
const MIME = ['image/jpeg', 'image/png', 'image/webp'];
const db = createClient(URL_, SECRET, { auth: { persistSession: false, autoRefreshToken: false } });

class Fail extends Error { constructor(public status: number, msg: string) { super(msg); } }
const json = (s: number, b: unknown) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
const tunggu = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Token Google & ID folder disimpan di memori selama instance function hidup → upload berikutnya lebih cepat.

// ---------------------------------------------------------------------
// Google Drive API
// ---------------------------------------------------------------------
let token = { value: '', exp: 0 };   // disimpan selama instance function hidup

async function aksesToken(): Promise<string> {
  if (token.value && Date.now() < token.exp - 60_000) return token.value;
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: G_ID, client_secret: G_SECRET, refresh_token: G_REFRESH, grant_type: 'refresh_token' }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) {
    throw new Fail(502, j.error === 'invalid_grant'
      ? 'Izin Google Drive kedaluwarsa atau dicabut. Buat refresh token baru lalu perbarui secret GDRIVE_REFRESH_TOKEN.'
      : 'Gagal login ke Google Drive: ' + (j.error_description || j.error || r.status));
  }
  token = { value: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
  return token.value;
}

/** Panggil Drive API; ulang otomatis saat sibuk (429/5xx/batas kecepatan). */
async function drive(url: string, init: RequestInit = {}): Promise<Response> {
  let last = '';
  for (let i = 0; i < 4; i++) {
    const r = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: 'Bearer ' + await aksesToken() } });
    if (r.ok) return r;
    const t = (await r.text()).slice(0, 300);
    if (r.status === 404) throw new Fail(404, 'Foto tidak ditemukan di Google Drive (mungkin sudah dihapus).');
    if (r.status === 401) token.value = '';                                   // token basi: ambil baru
    const ulang = r.status === 401 || r.status === 429 || r.status >= 500 || (r.status === 403 && /rate|quota|limit/i.test(t));
    last = `${r.status} ${t}`;
    if (!ulang) break;
    await tunggu(500 * 2 ** i);
  }
  if (/storageQuotaExceeded/i.test(last)) throw new Fail(507, 'Penyimpanan Google Drive penuh. Hubungi admin.');
  throw new Fail(502, 'Google Drive gagal: ' + last);
}

/** ID folder bertingkat; dibuat kalau belum ada, dicatat di foto_folders (+ disimpan di memori instance). */
const folderCache = new Map<string, string>();
async function folderId(parts: string[]): Promise<string> {
  const key = parts.join('/');
  const ada = folderCache.get(key);
  if (ada) return ada;
  const { data } = await db.from('foto_folders').select('drive_id').eq('key', key).maybeSingle();
  if (data) { folderCache.set(key, data.drive_id); return data.drive_id; }
  const parent = parts.length > 1 ? await folderId(parts.slice(0, -1)) : 'root';
  const name = parts[parts.length - 1];
  const q = `name='${name.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}' and mimeType='${FOLDER_MIME}' and trashed=false and '${parent}' in parents`;
  const cari = await (await drive('https://www.googleapis.com/drive/v3/files?' + new URLSearchParams({ q, fields: 'files(id)', pageSize: '1', spaces: 'drive' }))).json();
  let id: string = cari.files?.[0]?.id;
  if (!id) {
    const buat = await (await drive('https://www.googleapis.com/drive/v3/files?fields=id', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parent] }),
    })).json();
    id = buat.id;
  }
  await db.from('foto_folders').upsert({ key, drive_id: id }, { onConflict: 'key', ignoreDuplicates: true });
  const { data: tetap } = await db.from('foto_folders').select('drive_id').eq('key', key).single();
  if (tetap && tetap.drive_id !== id) drive(`https://www.googleapis.com/drive/v3/files/${id}`, { method: 'DELETE' }).catch(() => {}); // folder kembar
  const hasil = tetap?.drive_id ?? id;
  folderCache.set(key, hasil);
  return hasil;
}

/** Folder LMS dibuka "siapa saja yang punya link" sekali saja; file di dalamnya ikut terbuka. */
const folderPublik = new Set<string>();
async function pastikanPublik(id: string) {
  if (folderPublik.has(id)) return;
  await drive(`https://www.googleapis.com/drive/v3/files/${id}/permissions?fields=id`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'reader', type: 'anyone' }),
  });
  folderPublik.add(id);
}
/** Jalankan di latar belakang setelah respons dikirim (tidak menahan pengguna). */
function latar(p: Promise<unknown>) {
  const tangkap = p.catch((e) => console.error('latar:', e));
  // deno-lint-ignore no-explicit-any
  const rt = (globalThis as any).EdgeRuntime;
  if (rt?.waitUntil) rt.waitUntil(tangkap);
}

async function simpanFile(name: string, mime: string, bytes: Uint8Array, parent: string): Promise<string> {
  const batas = 'hg' + crypto.randomUUID().replace(/-/g, '');
  const enc = new TextEncoder();
  const kepala = enc.encode(`--${batas}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify({ name, parents: [parent] })}\r\n--${batas}\r\nContent-Type: ${mime}\r\n\r\n`);
  const ekor = enc.encode(`\r\n--${batas}--`);
  const body = new Uint8Array(kepala.length + bytes.length + ekor.length);
  body.set(kepala, 0); body.set(bytes, kepala.length); body.set(ekor, kepala.length + bytes.length);
  const r = await drive('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
    method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${batas}` }, body,
  });
  return (await r.json()).id;
}

// ---------------------------------------------------------------------
// Aksi
// ---------------------------------------------------------------------
/** Cek login. getClaims memverifikasi token secara lokal (tanpa panggilan jaringan) bila project memakai JWT signing keys. */
async function pengguna(req: Request) {
  const t = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!t) throw new Fail(401, 'Silakan login terlebih dahulu.');
  let id = '';
  try {
    // deno-lint-ignore no-explicit-any
    const { data, error } = await (db.auth as any).getClaims(t);
    if (!error && data?.claims?.sub && data.claims.role === 'authenticated') id = data.claims.sub;
  } catch (_) { /* versi lama: pakai getUser */ }
  if (!id) {
    const { data: { user } } = await db.auth.getUser(t);
    if (!user) throw new Fail(401, 'Sesi tidak valid. Silakan login ulang.');
    id = user.id;
  }
  return { user: { id }, token: t };
}
const klienPengguna = (t: string) => createClient(URL_, PUB, { global: { headers: { Authorization: `Bearer ${t}` } }, auth: { persistSession: false, autoRefreshToken: false } });

/** Cek isi file benar-benar gambar (bukan hanya label mime). */
function benarGambar(b: Uint8Array, mime: string) {
  if (mime === 'image/jpeg') return b[0] === 0xff && b[1] === 0xd8;
  if (mime === 'image/png') return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (mime === 'image/webp') return String.fromCharCode(...b.slice(8, 12)) === 'WEBP';
  return false;
}

async function unggah(req: Request, b: Record<string, unknown>) {
  const bucket = String(b.bucket ?? ''), mime = String(b.mime ?? 'image/jpeg');
  const bulan = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7);   // bulan WIB
  // Login, status akun, dan folder tujuan dicek bersamaan
  const [{ user }, parent] = await Promise.all([pengguna(req), (bucket in MAX && bucket.startsWith('foto-')) ? folderId([ROOT, bucket, bulan]) : Promise.resolve('')]);
  const profP = db.from('profiles').select('aktif').eq('id', user.id).maybeSingle();
  if (!(bucket in MAX) || !bucket.startsWith('foto-')) throw new Fail(400, 'Jenis foto tidak dikenal.');
  if (!MIME.includes(mime)) throw new Fail(400, 'File harus berupa foto (JPG, PNG, atau WEBP).');
  let bytes: Uint8Array;
  try { bytes = decodeBase64(String(b.data ?? '')); } catch { throw new Fail(400, 'Data foto rusak. Ambil ulang fotonya.'); }
  if (!bytes.length || !benarGambar(bytes, mime)) throw new Fail(400, 'File bukan foto yang valid. Ambil ulang fotonya.');
  if (bytes.length > MAX[bucket]) throw new Fail(413, `Foto terlalu besar (maksimal ${MAX[bucket] / 1024 / 1024} MB).`);
  const { data: prof } = await profP;
  if (!prof?.aktif) throw new Fail(403, 'Akun tidak aktif.');

  const nama = String(b.nama ?? 'foto.jpg').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
  const path = `${user.id}/${nama}`;
  const id = await simpanFile(path.replace('/', '_'), mime, bytes, parent);

  const { error } = await db.from('foto_files').insert({ path, bucket, owner_id: user.id, drive_id: id, ukuran: bytes.length });
  if (error) {
    drive(`https://www.googleapis.com/drive/v3/files/${id}`, { method: 'DELETE' }).catch(() => {});
    throw new Fail(409, /duplicate/i.test(error.message) ? 'Nama foto sudah dipakai. Ambil ulang fotonya.' : error.message);
  }
  return { path };
}

/** Gambar gallery LMS: disimpan di Drive lalu dibuka untuk siapa saja yang punya link (materi training, bukan data pribadi). */
async function unggahLms(req: Request, b: Record<string, unknown>) {
  const divisi = String(b.divisi ?? '').toUpperCase(), mime = String(b.mime ?? 'image/jpeg');
  if (!/^[A-Z0-9_-]{1,20}$/.test(divisi)) throw new Fail(400, 'Divisi tidak valid.');
  if (!PUB) throw new Fail(500, 'Publishable key belum diatur. Tambahkan secret HG_PUBLISHABLE_KEY.');
  const pdf = mime === 'application/pdf';
  // Login + folder tujuan bersamaan, lalu hak kelola LMS
  const [{ token: t }, parent] = await Promise.all([pengguna(req), folderId([ROOT, pdf ? 'lms-modul' : 'lms-gallery', divisi])]);
  const bolehP = klienPengguna(t).rpc('lms_kelola', { p_div: divisi });
  const publikP = pastikanPublik(parent).catch(() => null);
  if (!pdf && !MIME.includes(mime)) throw new Fail(400, 'File harus berupa gambar (JPG, PNG, WEBP) atau PDF.');
  let bytes: Uint8Array;
  try { bytes = decodeBase64(String(b.data ?? '')); } catch { throw new Fail(400, 'Data file rusak.'); }
  const benar = pdf ? (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) : benarGambar(bytes, mime);
  if (!bytes.length || !benar) throw new Fail(400, pdf ? 'File bukan PDF yang valid.' : 'File bukan gambar yang valid.');
  if (bytes.length > MAX[pdf ? 'lms-modul' : 'lms-gallery']) throw new Fail(413, pdf ? 'PDF terlalu besar (maksimal 15 MB). Kompres atau pecah per bab.' : 'Gambar terlalu besar (maksimal 5 MB).');
  const { data: boleh } = await bolehP;
  if (boleh !== true) throw new Fail(403, 'Anda tidak punya akses mengelola LMS divisi ini.');
  const nama = String(b.nama ?? (pdf ? 'modul.pdf' : 'gambar.jpg')).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
  const folderOk = await publikP;
  const id = await simpanFile(`${Date.now()}_${nama}`, mime, bytes, parent);
  const izinFile = drive(`https://www.googleapis.com/drive/v3/files/${id}/permissions?fields=id`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role: 'reader', type: 'anyone' }),
  });
  // Folder sudah publik → file ikut terbuka; izin per file cukup di latar belakang sebagai cadangan
  if (folderOk === null) await izinFile; else latar(izinFile);
  return { url: pdf ? `https://drive.google.com/file/d/${id}/view` : `https://drive.google.com/thumbnail?id=${id}&sz=w1600` };
}

async function lihat(req: Request, b: Record<string, unknown>) {
  const { user, token: t } = await pengguna(req);
  const bucket = String(b.bucket ?? ''), path = String(b.path ?? '');
  if (!(bucket in MAX) || !/^[0-9a-f-]{36}\/[A-Za-z0-9._-]+$/.test(path)) throw new Fail(400, 'Alamat foto tidak valid.');
  const folder = path.split('/')[0];
  if (folder !== user.id && !PUB) throw new Fail(500, 'Publishable key belum diatur. Tambahkan secret HG_PUBLISHABLE_KEY.');
  // Hak lihat (aturan sama dengan database) & lokasi file dicek bersamaan
  const [cek, { data: row }] = await Promise.all([
    folder === user.id ? Promise.resolve({ data: true }) : klienPengguna(t).rpc('foto_boleh', { p_bucket: bucket, p_folder: folder }),
    db.from('foto_files').select('drive_id').eq('path', path).eq('bucket', bucket).maybeSingle(),
  ]);
  if (cek.data !== true) throw new Fail(403, 'Anda tidak punya akses ke foto ini.');
  if (!row) return { legacy: true };
  const r = await drive(`https://www.googleapis.com/drive/v3/files/${row.drive_id}?alt=media`);
  const mime = (r.headers.get('content-type') ?? 'image/jpeg').split(';')[0];
  return { url: `data:${mime};base64,${encodeBase64(new Uint8Array(await r.arrayBuffer()))}` };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  try {
    if (!SECRET) throw new Fail(500, 'Secret key belum diatur (HG_SECRET_KEY).');
    if (!G_ID || !G_SECRET || !G_REFRESH) throw new Fail(500, 'GDRIVE_CLIENT_ID, GDRIVE_CLIENT_SECRET, atau GDRIVE_REFRESH_TOKEN belum diatur di Secrets Edge Function.');
    if (req.method === 'GET') {   // cek koneksi: buka alamat function di browser
      await folderId([ROOT]);
      return json(200, { ok: true, layanan: 'foto', drive: 'terhubung' });
    }
    if (req.method !== 'POST') throw new Fail(405, 'Metode tidak diizinkan.');
    const body = await req.json().catch(() => ({}));
    if (body.action === 'unggah') return json(200, await unggah(req, body));
    if (body.action === 'lihat') return json(200, await lihat(req, body));
    if (body.action === 'unggah_lms') return json(200, await unggahLms(req, body));
    throw new Fail(400, 'Aksi tidak dikenal.');
  } catch (e) {
    return json(e instanceof Fail ? e.status : 500, { ok: false, error: e instanceof Error ? e.message : String(e) });
  }
});
