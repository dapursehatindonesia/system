/**
 * HGMeCard — kartu akun di bawah sidebar (avatar, nama, jabatan · cakupan, Ganti password, Keluar).
 *   HGMeCard.pasang(elemen, profile, { sb, links: [{ href, label }] })
 *   links: { href, label, ikon: 'portal' | 'lms', title }
 * Kartu bisa tampil di sidebar hijau tua (default) maupun sidebar kuning (beri kelas .hgme-terang).
 */
window.HGMeCard = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IKON_KUNCI = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M17 6l3 3M14 9l2 2"/></svg>';
  const IKON_KELUAR = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M9 8l-4 4 4 4M5 12h11"/></svg>';
  let gaya = false;
  function css() {
    if (gaya) return; gaya = true;
    const st = document.createElement('style');
    st.textContent = `
.hgme{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.08);border-radius:14px;padding:10px;color:#fff}
.hgme-top{display:flex;align-items:center;gap:9px;min-width:0}
.hgme-av{flex:none;width:34px;height:34px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:13px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.22);color:#fff}
.hgme-id{min-width:0;flex:1}
.hgme-portal{flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;width:46px;height:42px;border-radius:10px;text-decoration:none;font-size:10.5px;font-weight:600;line-height:1;color:#e9f3ed;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);transition:background .15s}
.hgme-portal:hover{background:rgba(255,255,255,.15)}
.hgme-portal:focus-visible{outline:2px solid #f3cf1b;outline-offset:2px}
.hgme-links{display:flex;flex-direction:column;gap:2px;margin-bottom:8px}
.hgme-links a{color:#cfe4d7;text-decoration:none;font-size:13px;padding:7px 12px;border-radius:8px}
.hgme-links a:hover{background:rgba(255,255,255,.07)}
.hgme-nama{font-weight:700;font-size:14px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hgme-sub{font-size:12px;line-height:1.3;color:#a9c9b6;margin-top:1px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.hgme-acts{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin-top:10px}
.hgme-acts button,.hgme-acts a{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-width:0;height:34px;padding:0 8px;border-radius:9px;font-family:inherit;font-size:12.5px;font-weight:600;line-height:1;cursor:pointer;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-decoration:none;box-sizing:border-box;
  background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);color:#e9f3ed;transition:background .15s}
.hgme-acts button:hover,.hgme-acts a:hover{background:rgba(255,255,255,.15)}
.hgme-acts svg{flex:none}
.hgme-acts .hgme-out{color:#ffd9d4;border-color:rgba(242,135,123,.5);background:rgba(242,135,123,.1)}
.hgme-acts .hgme-out:hover{background:rgba(242,135,123,.22)}
.hgme-acts button:focus-visible,.hgme-acts a:focus-visible{outline:2px solid #f3cf1b;outline-offset:2px}
.hgme-terang .hgme{background:rgba(255,255,255,.45);border-color:rgba(0,0,0,.06);color:#2b2205}
.hgme-terang .hgme-av{background:rgba(255,255,255,.7);border-color:rgba(0,0,0,.08);color:#2b2205}
.hgme-terang .hgme-sub{color:#6b5a1e}
.hgme-terang .hgme-portal{background:rgba(255,255,255,.6);border-color:rgba(0,0,0,.06);color:#2b2205}
.hgme-terang .hgme-acts button,.hgme-terang .hgme-acts a{background:rgba(255,255,255,.6);border-color:rgba(0,0,0,.06);color:#2b2205}
.hgme-terang .hgme-acts .hgme-out{color:#9b2318;border-color:rgba(180,40,28,.35);background:rgba(253,231,228,.75)}
.hgme-modal{position:fixed;inset:0;z-index:9998;background:rgba(10,20,15,.55);display:none;align-items:center;justify-content:center;padding:16px}
.hgme-modal.open{display:flex}
.hgme-box{background:var(--card,#fff);color:var(--ink,#13241c);border-radius:16px;padding:22px;width:min(380px,100%);box-shadow:0 20px 50px rgba(0,0,0,.25)}
.hgme-box h2{margin:0 0 4px;font-size:18px}.hgme-box p{margin:0 0 14px;font-size:13px;color:var(--muted,#5d6e65)}
.hgme-box label{display:block;font-size:13px;font-weight:600;color:var(--muted,#5d6e65);margin:0 0 10px}
.hgme-box input{display:block;width:100%;box-sizing:border-box;margin-top:5px;height:40px;padding:0 12px;border-radius:10px;border:1px solid var(--line,#dde6df);background:var(--field,#fff);color:inherit;font:inherit;font-size:14px}
.hgme-msg{font-size:13px;min-height:18px;margin:4px 0 10px}.hgme-msg.bad{color:var(--bad,#b4281c)}.hgme-msg.ok{color:var(--ok,#167a43)}
.hgme-box .row2{display:flex;gap:8px;justify-content:flex-end}
.hgme-box .row2 button{height:38px;padding:0 16px;border-radius:10px;font-family:inherit;font-size:14px;font-weight:600;cursor:pointer;border:1px solid var(--line,#dde6df);background:transparent;color:inherit}
.hgme-box .row2 .pri{background:var(--hg,#074b34);border-color:var(--hg,#074b34);color:#fff}`;
    document.head.appendChild(st);
  }
  const IKON = {
    portal: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
    lms: '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z"/><path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/></svg>',
  };
  const inisial = nama => String(nama || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || '?';

  function modalPassword(sb) {
    let m = document.getElementById('hgmePw');
    if (!m) {
      m = document.createElement('div'); m.id = 'hgmePw'; m.className = 'hgme-modal';
      m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-labelledby', 'hgmePwT');
      m.innerHTML = `<form class="hgme-box" autocomplete="off"><h2 id="hgmePwT">Ganti password</h2><p>Minimal 8 karakter.</p>
        <label>Password baru<input type="password" id="hgmePw1" autocomplete="new-password" required minlength="8"></label>
        <label>Ulangi password baru<input type="password" id="hgmePw2" autocomplete="new-password" required minlength="8"></label>
        <div class="hgme-msg" id="hgmePwMsg" role="status"></div>
        <div class="row2"><button type="button" data-tutup>Batal</button><button type="submit" class="pri" id="hgmePwOk">Simpan</button></div></form>`;
      document.body.appendChild(m);
      const tutup = () => m.classList.remove('open');
      m.addEventListener('click', e => { if (e.target === m || e.target.closest('[data-tutup]')) tutup(); });
      document.addEventListener('keydown', e => { if (e.key === 'Escape' && m.classList.contains('open')) tutup(); });
      m.querySelector('form').onsubmit = async e => {
        e.preventDefault();
        const a = m.querySelector('#hgmePw1').value, b = m.querySelector('#hgmePw2').value, msg = m.querySelector('#hgmePwMsg'), ok = m.querySelector('#hgmePwOk');
        const tulis = (t, k) => { msg.textContent = t; msg.className = 'hgme-msg ' + (k || 'bad'); };
        if (a.length < 8) return tulis('Password minimal 8 karakter.');
        if (a !== b) return tulis('Kedua password tidak sama.');
        ok.disabled = true; ok.textContent = 'Menyimpan…';
        const { error } = await sb.auth.updateUser({ password: a });
        ok.disabled = false; ok.textContent = 'Simpan';
        if (error) return tulis('Gagal: ' + error.message);
        tulis('Password berhasil diganti.', 'ok'); setTimeout(tutup, 1200);
      };
    }
    m.querySelector('form').reset(); m.querySelector('#hgmePwMsg').textContent = '';
    m.classList.add('open'); m.querySelector('#hgmePw1').focus();
  }

  function pasang(el, p, opt = {}) {
    if (!el || !p) return;
    css();
    const jabatan = (p.positions && p.positions.nama) || p.position_id || '';
    const cakupan = p.positions && p.positions.cakupan === 'semua' ? 'Semua divisi' : ((p.divisions && p.divisions.nama) || '');
    const sub = [jabatan, cakupan].filter(Boolean).join(' · ');
    // Baris atas: avatar · nama + jabatan/divisi · tombol Portal. Baris bawah: Password | Keluar.
    // Tautan lain (mis. LMS) tampil sebagai link biasa di atas kartu.
    const links = opt.links || [], portal = links.find(l => l.ikon === 'portal'), lain = links.filter(l => l !== portal);
    el.innerHTML = `${lain.length ? `<nav class="hgme-links">${lain.map(l => `<a href="${esc(l.href)}">${esc(l.title || l.label)}</a>`).join('')}</nav>` : ''}
      <div class="hgme"><div class="hgme-top"><div class="hgme-av" aria-hidden="true">${esc(inisial(p.nama))}</div>
        <div class="hgme-id"><div class="hgme-nama" title="${esc(p.nama)}">${esc(p.nama)}</div><div class="hgme-sub" title="${esc(sub)}">${esc(sub)}</div></div>
        ${portal ? `<a class="hgme-portal" href="${esc(portal.href)}" title="${esc(portal.title || 'Kembali ke portal')}" aria-label="${esc(portal.title || 'Kembali ke portal')}">${IKON.portal}<span>${esc(portal.label || 'Portal')}</span></a>` : ''}</div>
        <div class="hgme-acts"><button type="button" class="hgme-pw" title="Ganti password">${IKON_KUNCI}<span>Password</span></button><button type="button" class="hgme-out">${IKON_KELUAR}<span>Keluar</span></button></div></div>`;
    el.querySelector('.hgme-pw').onclick = () => modalPassword(opt.sb || HGAuth.sb);
    el.querySelector('.hgme-out').onclick = () => (window.HGAuth ? HGAuth.logout() : location.assign('/'));
  }
  return { pasang };
})();
