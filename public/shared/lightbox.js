/**
 * HGLightbox — pratinjau gambar layar penuh: zoom (tombol, scroll, cubit 2 jari, ketuk 2x), geser, tutup (✕ / Esc / klik latar).
 *   HGLightbox.buka(src, judul)
 *   HGLightbox.pasang(container, selector)  → klik <img> di dalam container membuka pratinjau
 */
window.HGLightbox = (() => {
  let el, img, cap, lvl, s = 1, x = 0, y = 0;
  const MIN = 1, MAX = 6;
  function css() {
    const st = document.createElement('style');
    st.textContent = `
.hglb{position:fixed;inset:0;z-index:9999;background:rgba(10,20,15,.92);display:none;touch-action:none;user-select:none}
.hglb.open{display:block}
.hglb-stage{position:absolute;inset:56px 0 64px;display:flex;align-items:center;justify-content:center;overflow:hidden}
.hglb-stage img{max-width:96vw;max-height:100%;object-fit:contain;transform-origin:center;transition:transform .12s ease-out;cursor:zoom-in;will-change:transform;border-radius:6px}
.hglb.zoomed .hglb-stage img{cursor:grab}.hglb.drag .hglb-stage img{transition:none;cursor:grabbing}
.hglb-top{position:absolute;top:0;left:0;right:0;height:56px;display:flex;align-items:center;gap:12px;padding:0 12px 0 18px;color:#fff;font:600 15px/1.3 system-ui,sans-serif}
.hglb-cap{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.hglb button{background:rgba(255,255,255,.14);color:#fff;border:0;border-radius:999px;width:42px;height:42px;font-size:20px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center}
.hglb button:hover{background:rgba(255,255,255,.26)}
.hglb button:focus-visible{outline:2px solid #fff;outline-offset:2px}
.hglb-bar{position:absolute;bottom:12px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:8px;background:rgba(0,0,0,.35);padding:6px;border-radius:999px}
.hglb-lvl{color:#fff;font:600 13px system-ui,sans-serif;min-width:48px;text-align:center}
.hglb-load{position:absolute;color:#fff;font:14px system-ui,sans-serif;opacity:.8}`;
    document.head.appendChild(st);
  }
  function buat() {
    css();
    el = document.createElement('div');
    el.className = 'hglb'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Pratinjau gambar');
    el.innerHTML = `<div class="hglb-top"><span class="hglb-cap"></span><button type="button" data-z="tutup" aria-label="Tutup">✕</button></div>
      <div class="hglb-stage"><span class="hglb-load">Memuat…</span><img alt=""></div>
      <div class="hglb-bar"><button type="button" data-z="-" aria-label="Perkecil">−</button><span class="hglb-lvl">100%</span><button type="button" data-z="+" aria-label="Perbesar">+</button><button type="button" data-z="0" aria-label="Ukuran awal" style="font-size:15px">⟲</button></div>`;
    document.body.appendChild(el);
    img = el.querySelector('img'); cap = el.querySelector('.hglb-cap'); lvl = el.querySelector('.hglb-lvl');
    const stage = el.querySelector('.hglb-stage'), load = el.querySelector('.hglb-load');
    img.onload = () => { load.hidden = true; }; img.onerror = () => { load.hidden = false; load.textContent = 'Gambar tidak bisa dimuat.'; };
    el.addEventListener('click', e => {
      const z = e.target.closest('[data-z]');
      if (z) { const k = z.dataset.z; if (k === 'tutup') tutup(); else if (k === '+') zoom(s * 1.5); else if (k === '-') zoom(s / 1.5); else zoom(1); return; }
      if (e.target === stage || e.target.classList.contains('hglb-top')) tutup();
    });
    document.addEventListener('keydown', e => {
      if (!el.classList.contains('open')) return;
      if (e.key === 'Escape') tutup(); else if (e.key === '+' || e.key === '=') zoom(s * 1.5); else if (e.key === '-') zoom(s / 1.5); else if (e.key === '0') zoom(1);
    });
    stage.addEventListener('wheel', e => { e.preventDefault(); zoom(s * (e.deltaY < 0 ? 1.2 : 1 / 1.2)); }, { passive: false });
    img.addEventListener('dblclick', () => zoom(s > 1 ? 1 : 2.5));
    // Geser (mouse/1 jari) & cubit (2 jari)
    const pts = new Map(); let awal = null, ketukTerakhir = 0;
    stage.addEventListener('pointerdown', e => {
      if (e.target !== img) return;
      stage.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (e.pointerType === 'touch' && pts.size === 1) { const t = Date.now(); if (t - ketukTerakhir < 300) { zoom(s > 1 ? 1 : 2.5); ketukTerakhir = 0; return; } ketukTerakhir = t; }
      awal = { s, x, y, pts: [...pts.values()].map(p => ({ ...p })) }; el.classList.add('drag');
    });
    stage.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId) || !awal) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      const now = [...pts.values()];
      if (now.length >= 2 && awal.pts.length >= 2) {
        const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
        s = Math.min(MAX, Math.max(MIN, awal.s * d(now[0], now[1]) / d(awal.pts[0], awal.pts[1])));
      } else if (s > 1) { x = awal.x + (now[0].x - awal.pts[0].x); y = awal.y + (now[0].y - awal.pts[0].y); }
      terap();
    });
    const lepas = e => { pts.delete(e.pointerId); awal = pts.size ? { s, x, y, pts: [...pts.values()].map(p => ({ ...p })) } : null; if (!pts.size) el.classList.remove('drag'); if (s <= 1) { x = y = 0; terap(); } };
    stage.addEventListener('pointerup', lepas); stage.addEventListener('pointercancel', lepas);
  }
  function batasGeser() {
    const r = img.getBoundingClientRect(), w = r.width / s, h = r.height / s;
    const mx = Math.max(0, (w * s - w) / 2 + 40), my = Math.max(0, (h * s - h) / 2 + 40);
    x = Math.min(mx, Math.max(-mx, x)); y = Math.min(my, Math.max(-my, y));
  }
  function terap() {
    if (s > 1) batasGeser();
    img.style.transform = `translate(${x}px,${y}px) scale(${s})`;
    lvl.textContent = Math.round(s * 100) + '%';
    el.classList.toggle('zoomed', s > 1);
  }
  function zoom(v) { s = Math.min(MAX, Math.max(MIN, v)); if (s === 1) x = y = 0; terap(); }
  let fokusSebelum = null;
  function buka(src, judul) {
    if (!el) buat();
    fokusSebelum = document.activeElement;
    s = 1; x = y = 0; terap();
    el.querySelector('.hglb-load').hidden = false; el.querySelector('.hglb-load').textContent = 'Memuat…';
    img.src = src; img.alt = judul || 'Gambar';
    cap.textContent = judul || '';
    el.classList.add('open'); document.body.style.overflow = 'hidden';
    el.querySelector('[data-z="tutup"]').focus();
  }
  function tutup() {
    if (!el) return;
    el.classList.remove('open'); document.body.style.overflow = ''; img.removeAttribute('src');
    if (fokusSebelum && fokusSebelum.focus) fokusSebelum.focus();
  }
  function pasang(container, selector = 'img') {
    if (!container || container.dataset.hglb) return;
    container.dataset.hglb = '1';
    container.addEventListener('click', e => {
      const im = e.target.closest(selector);
      if (!im || !container.contains(im) || im.style.opacity === '0.15') return;
      buka(im.dataset.full || im.currentSrc || im.src, im.dataset.judul || im.alt);
    });
    container.addEventListener('keydown', e => {
      const im = e.target.closest(selector);
      if (im && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); buka(im.dataset.full || im.currentSrc || im.src, im.dataset.judul || im.alt); }
    });
  }
  return { buka, tutup, pasang };
})();
