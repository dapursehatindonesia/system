/**
 * HGMeCard — kartu akun di bawah sidebar (avatar, nama, jabatan · cakupan, Ganti password, Keluar).
 *   HGMeCard.pasang(elemen, profile, { sb, links: [{ href, label }] })
 * Kartu bisa tampil di sidebar hijau tua (default) maupun sidebar kuning (beri kelas .hgme-terang).
 */
window.HGMeCard = (() => {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const IKON_KUNCI = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m10.7 12.3 9.3-9.3M17 6l3 3M14 9l2 2"/></svg>';
  const IKON_KELUAR = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M9 8l-4 4 4 4M5 12h11"/></svg>';
  let gaya = false;
  function css() {
    if (gaya) return; gaya = true;
    const st = document.createElement('style');
    st.textContent = `
.hgme-links{display:flex;flex-direction:column;gap:2px;margin-bottom:10px}
.hgme-links a{color:#cfe4d7;text-decoration:none;font-size:13px;padding:7px 12px;border-radius:8px}
.hgme-links a:hover{background:rgba(255,255,255,.07)}
.hgme{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.08);border-radius:16px;padding:14px 12px;color:#fff}
.hgme-top{display:flex;align-items:center;gap:12px;min-width:0}
.hgme-av{flex:none;width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:15px;background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.22);color:#fff;letter-spacing:.02em}
.hgme-id{min-width:0}
.hgme-nama{font-weight:700;font-size:15px;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.hgme-sub{font-size:12.5px;color:#a9c9b6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:2px}
.hgme-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:12px}
.hgme-acts button{flex:1 1 auto;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:38px;padding:0 9px;border-radius:10px;font-family:inherit;font-size:12.5px;font-weight:600;line-height:1;cursor:pointer;white-space:nowrap;
  background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);color:#e9f3ed;transition:background .15s,border-color .15s}
.hgme-acts button:hover{background:rgba(255,255,255,.15)}
.hgme-acts button svg{flex:none}
.hgme-acts .hgme-out{padding:0 11px}
.hgme-acts .hgme-out{color:#ffd9d4;border-color:rgba(242,135,123,.55);background:rgba(242,135,123,.12)}
.hgme-acts .hgme-out:hover{background:rgba(242,135,123,.24)}
.hgme-acts button:focus-visible{outline:2px solid #f3cf1b;outline-offset:2px}
.hgme-terang .hgme{background:rgba(255,255,255,.45);border-color:rgba(0,0,0,.06);color:#2b2205}
.hgme-terang .hgme-av{background:rgba(255,255,255,.7);border-color:rgba(0,0,0,.08);color:#2b2205}
.hgme-terang .hgme-sub{color:#6b5a1e}
.hgme-terang .hgme-acts button{background:rgba(255,255,255,.6);border-color:rgba(0,0,0,.06);color:#2b2205}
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
    el.innerHTML = `${(opt.links || []).length ? `<nav class="hgme-links" aria-label="Tautan akun">${opt.links.map(l => `<a href="${esc(l.href)}">${esc(l.label)}</a>`).join('')}</nav>` : ''}
      <div class="hgme"><div class="hgme-top"><div class="hgme-av" aria-hidden="true">${esc(inisial(p.nama))}</div>
        <div class="hgme-id"><div class="hgme-nama" title="${esc(p.nama)}">${esc(p.nama)}</div><div class="hgme-sub" title="${esc(sub)}">${esc(sub)}</div></div></div>
        <div class="hgme-acts"><button type="button" class="hgme-pw">${IKON_KUNCI}<span>Ganti password</span></button><button type="button" class="hgme-out">${IKON_KELUAR}<span>Keluar</span></button></div></div>`;
    el.querySelector('.hgme-pw').onclick = () => modalPassword(opt.sb || HGAuth.sb);
    el.querySelector('.hgme-out').onclick = () => (window.HGAuth ? HGAuth.logout() : location.assign('/'));
  }
  return { pasang };
})();
