/**
 * Foto absen & reimburse — disimpan di Google Drive lewat Edge Function "foto".
 *   HGFoto.unggah(bucket, nama, blob) → path   (bucket: 'foto-absen' | 'foto-reimburse')
 *   HGFoto.url(bucket, path)          → alamat gambar untuk <img>, atau null
 * Foto lama yang masih di Supabase Storage tetap bisa dibuka.
 */
window.HGFoto = (() => {
  const cache = new Map();
  const keBase64 = blob => new Promise((ok, gagal) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result).split(',')[1]);
    r.onerror = () => gagal(new Error('Foto tidak bisa dibaca.'));
    r.readAsDataURL(blob);
  });
  async function panggil(body) {
    const { data, error } = await HGAuth.sb.functions.invoke('foto', { body });
    if (error) {
      let m = error.message;
      try { const j = await error.context.json(); if (j && j.error) m = j.error; } catch (_) { }
      if (/Failed to send|fetch/i.test(m)) m = 'Koneksi terputus saat mengirim foto. Periksa sinyal lalu coba lagi.';
      throw new Error(m);
    }
    if (data && data.error) throw new Error(data.error);
    return data;
  }
  async function unggah(bucket, nama, blob) {
    if (!blob) throw new Error('Foto belum diambil.');
    const r = await panggil({ action: 'unggah', bucket, nama, mime: blob.type || 'image/jpeg', data: await keBase64(blob) });
    return r.path;
  }
  const jalan = new Map();   // permintaan yang sedang berjalan (klik dobel tidak memanggil 2x)
  function url(bucket, path) {
    if (!path) return Promise.resolve(null);
    if (cache.has(path)) return Promise.resolve(cache.get(path));
    if (!jalan.has(path)) jalan.set(path, ambil(bucket, path).finally(() => jalan.delete(path)));
    return jalan.get(path);
  }
  async function ambil(bucket, path) {
    const r = await panggil({ action: 'lihat', bucket, path });
    let u = r.url || null;
    if (r.legacy) {   // foto lama di Supabase Storage
      const { data } = await HGAuth.sb.storage.from(bucket).createSignedUrl(path, 600);
      u = data ? data.signedUrl : null;
    }
    if (u && !r.legacy) cache.set(path, u);
    return u;
  }
  return { unggah, url };
})();
