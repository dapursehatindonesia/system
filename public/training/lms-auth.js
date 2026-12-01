// ==========================================================
// LMS SEMUA DIVISI + LOGIN BERSAMA
// Alamat: /training/?d=<kode divisi>   (mis. ?d=DLV, ?d=KTN)
// 1. Tentukan divisi: dari ?d=, kalau tidak ada dari divisi akun.
// 2. Pastikan user boleh membuka aplikasi training divisi itu (kalau tidak → portal).
// 3. Ambil konten (role, modul, cases, quiz, refreshment, gallery) dari database
//    — dikelola di Backoffice → LMS — lalu muat script.js dan ui.js.
// 4. Isi nama & role otomatis dari akun, kunci supaya tidak bisa diganti.
// ==========================================================
(async function () {
  const { sb } = HGAuth;
  const tampilPesan = msg => {
    document.body.insertAdjacentHTML('afterbegin', `<div style="max-width:560px;margin:60px auto;padding:24px;font-family:system-ui,sans-serif;background:#fff;border:1px solid #dfe8e2;border-radius:16px;text-align:center"><p style="margin:0 0 14px">${msg}</p><a href="/?portal=1" style="color:#074b34;font-weight:700">← Kembali ke portal</a></div>`);
    const app = document.querySelector('.layout, main, .sidebar'); if (app) document.querySelectorAll('.sidebar, header.topbar, main, footer, #chatAiFab').forEach(el => el.style.display = 'none');
  };
  const q = async p => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };

  // ---------- 1. Login & divisi ----------
  const { data: { session } } = await sb.auth.getSession();
  if (!session) { location.replace('/?next=' + encodeURIComponent(location.pathname + location.search + location.hash)); return; }
  const prof = await HGAuth.profile(session.user.id);
  const dParam = (new URLSearchParams(location.search).get('d') || '').replace(/[^A-Za-z0-9_-]/g, '').toUpperCase();
  const daftar = await q(sb.from('lms_divisi').select('*').eq('aktif', true));
  const div = daftar.find(x => x.division_id === dParam) || daftar.find(x => x.division_id === (prof && prof.division_id)) || (daftar.length === 1 ? daftar[0] : null);
  if (!div) return tampilPesan(dParam ? `LMS untuk divisi ${dParam} belum diaktifkan.` : 'Pilih LMS divisi dari portal.');
  if (!div.app_id) return tampilPesan(`LMS ${div.judul} belum dihubungkan ke aplikasi. Atur di Backoffice → LMS → Divisi.`);

  // ---------- 2. Hak akses ----------
  const me = await HGAuth.guard(div.app_id);
  const p = me.profile;
  window.HG_ME = p;
  window.LMS_DIVISI = div.division_id;
  window.LMS_INFO = div;
  if (dParam !== div.division_id) history.replaceState(null, '', '/training/?d=' + div.division_id + location.hash);

  // ---------- 3. Konten dari database ----------
  const D = div.division_id, aktif = t => q(sb.from(t).select('*').eq('division_id', D).eq('aktif', true).order('urutan').order('created_at'));
  const [rl, md, wc, cs, qz, rf, gl] = await Promise.all([
    q(sb.from('lms_roles').select('*').eq('division_id', D).eq('aktif', true).order('urutan')),
    aktif('lms_modules'), aktif('lms_weekly_cases'), aktif('lms_cases'), aktif('lms_quiz'), aktif('lms_refreshment'), aktif('lms_gallery')
  ]);
  if (!rl.length) return tampilPesan(`Konten LMS ${div.judul} belum diisi. Tambahkan role dan materinya di Backoffice → LMS.`);
  const grup = (rows, f) => rows.reduce((o, r) => ((o[r.role_kode] = o[r.role_kode] || []).push(f(r)), o), {});
  // Bentuk data sama dengan data.js lama, supaya script.js tidak perlu diubah
  window.roles = Object.fromEntries(rl.map(r => [r.kode, { name: r.nama, desc: r.deskripsi || '', color: r.warna, bg: r.bg }]));
  window.modules = md.map(m => ({ id: m.id, role: m.role_kode, title: m.judul, description: m.deskripsi || '', url: m.url }));
  window.weeklyCases = wc.map(c => ({ id: c.id, active: true, week: c.minggu || '', role: c.role_kode, title: c.judul, situation: c.situasi || '', explanation: c.penjelasan || '', solution: c.solusi || '' }));
  window.cases = grup(cs, c => [c.kode || '', c.judul, c.situasi || '', c.penjelasan || '', c.solusi || '']);
  window.quizzes = grup(qz, x => [x.pertanyaan, x.opsi, x.jawaban, x.penjelasan || '']);
  window.refreshment = { date: div.refreshment_tanggal || new Date().toISOString().slice(0, 10), questions: grup(rf, x => ({ question: x.pertanyaan, options: x.opsi, answer: x.jawaban })) };
  window.galleryItems = gl.map(g => ({ id: g.id, category: g.kategori, title: g.judul, period: g.periode || '', name: g.nama || '', subtitle: g.subjudul || '', image: g.gambar }));

  // Teks divisi di halaman
  document.querySelectorAll('[data-lms="judul"]').forEach(el => el.textContent = div.judul);
  document.querySelectorAll('[data-lms="dept"]').forEach(el => el.textContent = 'Dept ' + div.judul);
  document.title = div.judul + ' Learning Management System · Healthy Go';
  if (!div.chat_ai) { const fab = document.getElementById('chatAiFab'); if (fab) fab.style.display = 'none'; }

  const load = src => new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = src; s.onload = ok; s.onerror = () => fail(new Error('Gagal memuat ' + src));
    document.body.appendChild(s);
  });
  await load('script.js?v=20261201');
  await load('ui.js?v=20261201');

  // ---------- 4. Nama & role otomatis ----------
  const roleKey = (rl.find(r => (r.jabatan || []).includes(p.position_id)) || rl.find(r => r.kode === p.position_id) || {}).kode;
  const fill = (nameId, roleId) => {
    const n = document.getElementById(nameId), r = document.getElementById(roleId);
    if (n) { n.value = p.nama; n.readOnly = true; n.title = 'Diambil dari akun Anda'; }
    if (r && roleKey && [...r.options].some(o => o.value === roleKey)) {
      r.value = roleKey; r.disabled = true; r.title = 'Diambil dari jabatan Anda';
      r.dispatchEvent(new Event('change'));
    }
  };
  fill('refreshmentName', 'refreshmentRole');
  fill('qnaName', 'qnaRole');

  // Tombol kembali di bagian bawah menu samping (kurir → aplikasi Kurir, lainnya → portal)
  const kurir = p.position_id === 'kurir' && D === 'DLV';
  const back = document.createElement('a');
  back.href = kurir ? '/delivery/kurir/' : '/?portal=1';
  back.textContent = '← ' + (kurir ? 'Kembali ke aplikasi Kurir' : 'Kembali ke portal');
  back.style.cssText = 'display:block;margin-top:12px;color:#f3cf1b;font-weight:700;font-size:13px;text-decoration:none';
  const foot = document.querySelector('.sidefoot');
  if (foot) foot.appendChild(back); else document.body.appendChild(back);
})().catch(e => {
  document.body.insertAdjacentHTML('afterbegin', '<p style="padding:16px;font-family:sans-serif;color:#b4281c">Gagal memuat Training: ' + String(e.message || e) + '</p>');
});
