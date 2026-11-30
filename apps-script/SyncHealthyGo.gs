/**
 * =====================================================================
 * SYNC SPREADSHEET → HEALTHY GO (Supabase)
 * Membaca sheet SLA, Complaint, dan Cost, merapikan datanya, lalu
 * mengirim ke Edge Function "sync-sheet".
 *
 * PERSIAPAN (sekali saja):
 * 1. Isi bagian CONFIG di bawah (ID spreadsheet & nama tab).
 * 2. Project Settings (ikon gerigi) → Time zone: (GMT+07:00) Jakarta.
 * 3. Project Settings → Script properties → tambah:
 *      SYNC_TOKEN = kata sandi panjang acak (SAMA dengan secret SYNC_TOKEN di Supabase)
 *      FN_URL     = https://ewifylbguovldvebgwzy.supabase.co/functions/v1/sync-sheet
 * 4. Jalankan fungsi "cekKonfigurasi" → izinkan akses → lihat hasilnya di Execution log.
 * 5. Jalankan fungsi "pasangJadwal" → sync otomatis setiap hari jam 01.00.
 * 6. Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone
 *    → salin URL Web app → isi sebagai secret APPS_SCRIPT_URL di Supabase.
 *    (Ini untuk tombol "Sinkronkan sekarang" di aplikasi Management.)
 * =====================================================================
 */
const CONFIG = {
  // Rentang yang disinkronkan tiap hari (sync "penuh" mengambil semua baris)
  HARI_SLA_COMPLAINT: 60,     // 60 hari terakhir
  BULAN_COST: 3,              // 3 bulan terakhir
  FORMAT_TANGGAL_TEKS: 'MDY', // kalau tanggal berupa teks: 'MDY' (10/5/2026 = 5 Okt) atau 'DMY'
  UKURAN_BATCH: 1500,

  SUMBER: {
    // SLA tidak disinkronkan lagi: performa diambil dari sheet Cost (mingguan per batch).
    Complaint: {
      spreadsheetId: 'ISI_ID_SPREADSHEET_COMPLAINT',
      sheet: 'ISI_NAMA_TAB_COMPLAINT',
      kolom: {
        batch: 'batch', tanggal: 'date', sesi: 'menu', branch: 'branch', nama_customer: 'nama customer',
        tipe: 'tipe complaint', keterangan: 'keterangan', nama_kurir: 'nama kurir', kode_warna: 'kode warna'
      },
      wajib: ['tanggal']
    },
    Cost: {
      spreadsheetId: 'ISI_ID_SPREADSHEET_COST',
      sheet: 'ISI_NAMA_TAB_COST',
      kolom: {
        bulan: 'Month', batch: 'Batch', nama: 'Nama', branch: 'Branch', kontrak: 'Kontrak', jabatan: 'Jabatan / Posisi',
        area: 'Area', total_weekly: 'Total Weekly', total_cost: 'Total Cost', total_box: 'Total Box', box_hg: 'Box HG',
        box_bk: 'Box BK', box_b2b: 'Box B2B', box_b2c: 'Box B2C', target: 'Target', kelebihan_box: 'Kelebihan Box',
        estafet: 'Estafet', jarak: 'Jarak', parkir: 'Parkir', gedung: 'Gedung', dll: 'Dll',
        box_gt: 'Box GT', late_delivery: 'Late delivery', max_time: 'Max Time', complaint: 'Complaint'
      },
      wajib: ['bulan', 'batch', 'nama']
    }
  }
};

// ---------------------------------------------------------------------
// MENU di spreadsheet (kalau script ini dibuka dari salah satu spreadsheet)
// ---------------------------------------------------------------------
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Healthy Go')
    .addItem('Sinkronkan sekarang', 'syncNormal')
    .addItem('Sinkronkan penuh (semua baris)', 'syncPenuh')
    .addToUi();
}

// ---------------------------------------------------------------------
// PINTU MASUK
// ---------------------------------------------------------------------
function syncNormal() { return syncSemua_('normal', null); }
function syncPenuh() { return syncSemua_('penuh', null); }

/** Jadwal harian jam 01.00 (jalankan SEKALI). */
function pasangJadwal() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'syncNormal').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('syncNormal').timeBased().atHour(1).nearMinute(0).everyDays(1).inTimezone('Asia/Jakarta').create();
  Logger.log('Jadwal terpasang: setiap hari sekitar pukul 01.00 WIB.');
}

/** Dipanggil tombol "Sinkronkan sekarang" di Management (lewat Edge Function). */
function doPost(e) {
  try {
    const b = JSON.parse(e.postData.contents || '{}');
    const token = PropertiesService.getScriptProperties().getProperty('SYNC_TOKEN');
    if (!token || b.token !== token) return out_({ ok: false, error: 'Token salah.' });
    // Jalankan di latar belakang supaya permintaan langsung selesai
    const props = PropertiesService.getScriptProperties();
    props.setProperty('ANTRIAN_MODE', b.mode === 'penuh' ? 'penuh' : 'normal');
    props.setProperty('ANTRIAN_OLEH', b.oleh || '');
    ScriptApp.newTrigger('jalankanAntrian_').timeBased().after(1000).create();
    return out_({ ok: true });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}
function jalankanAntrian_() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'jalankanAntrian_').forEach(t => ScriptApp.deleteTrigger(t));
  const props = PropertiesService.getScriptProperties();
  syncSemua_(props.getProperty('ANTRIAN_MODE') || 'normal', props.getProperty('ANTRIAN_OLEH') || null);
}
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Uji: baca semua sumber TANPA mengirim. Hasilnya di Execution log. */
function cekKonfigurasi() {
  const props = PropertiesService.getScriptProperties();
  Logger.log('SYNC_TOKEN: ' + (props.getProperty('SYNC_TOKEN') ? 'terisi' : 'BELUM DIISI'));
  Logger.log('FN_URL: ' + (props.getProperty('FN_URL') || 'BELUM DIISI'));
  Logger.log('Time zone script: ' + Session.getScriptTimeZone());
  Object.keys(CONFIG.SUMBER).forEach(nama => {
    try {
      const r = baca_(nama, 'normal');
      Logger.log(`${nama}: ${r.rows.length} baris siap kirim, ${r.gagal} baris dilewati, rentang ${r.dari} s.d. ${r.sampai}. Contoh: ${JSON.stringify(r.rows[0] || null)}`);
    } catch (err) { Logger.log(`${nama}: GAGAL — ${err.message}`); }
  });
}

// ---------------------------------------------------------------------
// INTI
// ---------------------------------------------------------------------
function syncSemua_(mode, oleh) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) { Logger.log('Sync lain sedang berjalan.'); return; }
  try {
    Object.keys(CONFIG.SUMBER).forEach(nama => syncSatu_(nama, mode, oleh));
  } finally { lock.releaseLock(); }
}

function syncSatu_(nama, mode, oleh) {
  let syncId = null;
  try {
    const r = baca_(nama, mode);
    syncId = kirim_({ action: 'mulai', sumber: nama, dari: r.dari, sampai: r.sampai, mode, oleh }).sync_id;
    for (let i = 0; i < r.rows.length; i += CONFIG.UKURAN_BATCH) {
      kirim_({ action: 'batch', sync_id: syncId, sumber: nama, rows: r.rows.slice(i, i + CONFIG.UKURAN_BATCH), gagal: i === 0 ? r.gagal : 0 });
    }
    if (!r.rows.length) kirim_({ action: 'batch', sync_id: syncId, sumber: nama, rows: [], gagal: r.gagal });
    const s = kirim_({ action: 'selesai', sync_id: syncId, sumber: nama, dari: r.dari, sampai: r.sampai, total: r.rows.length });
    Logger.log(`${nama}: ${r.rows.length} baris terkirim, ${r.gagal} dilewati, ${s.dihapus || 0} baris lama dihapus.`);
  } catch (err) {
    Logger.log(`${nama}: GAGAL — ${err.message}`);
    if (syncId) try { kirim_({ action: 'gagal', sync_id: syncId, pesan: err.message }); } catch (_) { }
  }
}

function kirim_(payload) {
  const props = PropertiesService.getScriptProperties();
  const res = UrlFetchApp.fetch(props.getProperty('FN_URL'), {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { 'x-sync-token': props.getProperty('SYNC_TOKEN') },
    payload: JSON.stringify(payload)
  });
  const body = JSON.parse(res.getContentText() || '{}');
  if (res.getResponseCode() >= 300) throw new Error(body.error || ('HTTP ' + res.getResponseCode()));
  return body;
}

/** Baca 1 sumber → { rows, gagal, dari, sampai } */
function baca_(nama, mode) {
  const cfg = CONFIG.SUMBER[nama];
  const ss = SpreadsheetApp.openById(cfg.spreadsheetId);
  const sh = ss.getSheetByName(cfg.sheet);
  if (!sh) throw new Error(`Tab "${cfg.sheet}" tidak ditemukan.`);
  const values = sh.getDataRange().getValues();
  const tz = Session.getScriptTimeZone();

  // Cari baris judul di 10 baris pertama
  const n = s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();
  let headRow = -1, idx = {};
  for (let r = 0; r < Math.min(10, values.length) && headRow < 0; r++) {
    const heads = values[r].map(n), map = {};
    Object.entries(cfg.kolom).forEach(([k, label]) => { const i = heads.indexOf(n(label)); if (i >= 0) map[k] = i; });
    if (cfg.wajib.every(k => k in map)) { headRow = r; idx = map; }
  }
  if (headRow < 0) throw new Error(`Judul kolom wajib (${cfg.wajib.map(k => cfg.kolom[k]).join(', ')}) tidak ditemukan di 10 baris pertama.`);

  // Rentang
  const today = new Date(), fmt = d => Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  let dari, sampai;
  if (mode === 'penuh') { dari = '2000-01-01'; sampai = '2100-12-31'; }
  else if (nama === 'Cost') { const d = new Date(today.getFullYear(), today.getMonth() - CONFIG.BULAN_COST + 1, 1); dari = fmt(d); sampai = fmt(new Date(today.getFullYear(), today.getMonth() + 1, 1)); }
  else { dari = fmt(new Date(today.getTime() - CONFIG.HARI_SLA_COMPLAINT * 864e5)); sampai = fmt(today); }

  const get = (row, k) => k in idx ? row[idx[k]] : '';
  const rows = [], kunciSlaCost = {}, hitungDup = {};
  let gagal = 0;
  for (let r = headRow + 1; r < values.length; r++) {
    const row = values[r];
    if (row.every(c => c === '' || c === null)) continue;
    let o;
    if (nama === 'SLA') {
      o = { batch: teks_(get(row, 'batch')), tanggal: tanggal_(get(row, 'tanggal'), tz), sesi: teks_(get(row, 'sesi')),
            mode: teks_(get(row, 'mode')).toUpperCase(), nama_kurir: teks_(get(row, 'nama_kurir')), max_time: jam_(get(row, 'max_time'), tz),
            qty_box: angka_(get(row, 'qty_box')), box_terlambat: angka_(get(row, 'box_terlambat')) };
      if (!o.tanggal || !o.nama_kurir || !o.sesi || !o.mode) { gagal++; continue; }
      if (o.tanggal < dari || o.tanggal > sampai) continue;
      const k = [o.tanggal, o.sesi, o.mode, n(o.nama_kurir)].join('|');
      if (k in kunciSlaCost) { rows[kunciSlaCost[k]] = o; continue; }   // baris dobel: pakai yang terakhir
      kunciSlaCost[k] = rows.length;
    } else if (nama === 'Complaint') {
      o = { batch: batch_(get(row, 'batch')), tanggal: tanggal_(get(row, 'tanggal'), tz), sesi: teks_(get(row, 'sesi')), branch: teks_(get(row, 'branch')),
            nama_customer: teks_(get(row, 'nama_customer')), tipe: teks_(get(row, 'tipe')), keterangan: teks_(get(row, 'keterangan')),
            nama_kurir: teks_(get(row, 'nama_kurir')), kode_warna: teks_(get(row, 'kode_warna')) };
      if (!o.tanggal) { gagal++; continue; }   // complaint tanpa nama kurir tetap disimpan
      if (o.tanggal < dari || o.tanggal > sampai) continue;
      // Sidik jari baris (complaint tidak punya ID). Baris identik diberi nomor urut.
      const dasar = [o.tanggal, o.sesi, o.branch, o.nama_customer, o.tipe, o.keterangan, n(o.nama_kurir)].join('|');
      hitungDup[dasar] = (hitungDup[dasar] || 0) + 1;
      o.kunci = md5_(dasar + '|' + hitungDup[dasar]);
    } else {
      o = { bulan: bulan_(get(row, 'bulan'), tz), batch: batch_(get(row, 'batch')), nama: teks_(get(row, 'nama')), branch: teks_(get(row, 'branch')),
            kontrak: teks_(get(row, 'kontrak')), jabatan: teks_(get(row, 'jabatan')), area: teks_(get(row, 'area')) };
      ['total_weekly', 'total_cost', 'total_box', 'box_hg', 'box_bk', 'box_gt', 'box_b2b', 'box_b2c', 'target', 'kelebihan_box', 'estafet', 'jarak', 'parkir', 'gedung', 'dll', 'late_delivery', 'complaint']
        .forEach(k => o[k] = angka_(get(row, k)));
      o.max_time = jam_(get(row, 'max_time'), tz);
      if (o.max_time === '00:00:00') o.max_time = null;   // 0:00:00 = tidak ada pengiriman
      if (!o.bulan || !o.batch || !o.nama) { gagal++; continue; }
      if (o.bulan < dari || o.bulan > sampai) continue;
      const k = [o.bulan, o.batch, n(o.nama), n(o.branch)].join('|');
      if (k in kunciSlaCost) { rows[kunciSlaCost[k]] = o; continue; }
      kunciSlaCost[k] = rows.length;
    }
    rows.push(o);
  }
  return { rows, gagal, dari, sampai };
}

// ---------------------------------------------------------------------
// PERAPI DATA
// ---------------------------------------------------------------------
/** Batch angka disamakan jadi 2 digit: 4 / "4" / "04" → "04". Teks lain (mis. Payroll) apa adanya. */
function batch_(v) { const s = teks_(v); return /^\d+$/.test(s) ? ('0' + Number(s)).slice(-Math.max(2, String(Number(s)).length)) : s; }
function teks_(v) { return String(v === null || v === undefined ? '' : v).trim().replace(/\s+/g, ' '); }
function angka_(v) {
  if (typeof v === 'number') return v;
  const s = String(v || '').trim(); if (!s) return 0;
  const n = Number(s.replace(/[^0-9\-]/g, ''));      // "500,000" / "Rp 500.000" → 500000
  return isFinite(n) ? n : 0;
}
function tanggal_(v, tz) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, tz, 'yyyy-MM-dd');
  const s = teks_(v); if (!s) return null;
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${('0' + m[2]).slice(-2)}-${('0' + m[3]).slice(-2)}`;
  m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})/);
  if (m) { const [a, b] = CONFIG.FORMAT_TANGGAL_TEKS === 'DMY' ? [m[2], m[1]] : [m[1], m[2]]; return `${m[3]}-${('0' + a).slice(-2)}-${('0' + b).slice(-2)}`; }
  return null;
}
function jam_(v, tz) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, tz, 'HH:mm:ss');   // "12/30/1899 16:50:59" → 16:50:59
  const m = teks_(v).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  return m ? `${('0' + m[1]).slice(-2)}:${m[2]}:${m[3] || '00'}` : null;
}
function bulan_(v, tz) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, tz, 'yyyy-MM') + '-01';
  const s = teks_(v);
  const m = s.match(/^(\d{2})(\d{2})$/);                // 2601 → 2026-01-01
  if (m && +m[2] >= 1 && +m[2] <= 12) return `20${m[1]}-${m[2]}-01`;
  const t = tanggal_(s, tz); return t ? t.slice(0, 7) + '-01' : null;
}
function md5_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}
