/**
 * =====================================================================
 * SYNC SPREADSHEET → HEALTHY GO (Supabase)
 * Menggabungkan data JABO + NASIONAL lalu mengirim ke Edge Function "sync-sheet".
 *
 *   Cost      = Integrated Systems › Cost (Jabo)  +  Data Dashboard Nasional › Data Dashboard
 *   Complaint = Integrated Systems › Complaint    +  Data Dashboard Nasional › raw_complaint
 *   SLA       = file Raw Batch bulanan › tab "sla" (Jabo "26MM_Raw Batch", Nasional "NASIONAL_26MM_Raw Batch")
 *               → mengisi Late delivery (jumlah Box Terlambat) & Max Time (rata-rata Time Delivery)
 *                 di setiap baris Cost (cocok berdasarkan wilayah + tahun + batch + nama).
 *
 * Aturan nasional: Branch = Area (kota); Total Cost = kolom "Real Cost";
 *   Dll = Dll + Packing + Ambil Barang.
 *
 * PERSIAPAN (sekali saja):
 * 1. Periksa CONFIG di bawah (ID spreadsheet, nama tab, ID folder Raw Batch).
 * 2. Project Settings → Time zone: (GMT+07:00) Jakarta.
 * 3. Project Settings → Script properties:
 *      SYNC_TOKEN = sama dengan secret SYNC_TOKEN di Supabase
 *      FN_URL     = https://ewifylbguovldvebgwzy.supabase.co/functions/v1/sync-sheet
 * 4. Jalankan "cekKonfigurasi" → izinkan akses → lihat Execution log.
 * 5. Jalankan "pasangJadwal" → sync otomatis setiap hari jam 01.00.
 *    Sync yang lebih lama dari ±4 menit otomatis dilanjutkan sendiri (trigger "lanjutkanSync").
 *    Cache SLA disimpan di folder Drive "HG SLA cache" — boleh dihapus, akan dibuat ulang.
 * 6. Deploy → Web app (Execute as: Me, Anyone) → URL-nya = secret APPS_SCRIPT_URL di Supabase.
 * Akun yang menjalankan script harus bisa membuka SEMUA spreadsheet & folder di CONFIG.
 * =====================================================================
 */
const CONFIG = {
  HARI_COMPLAINT: 60,         // sync harian: complaint 60 hari terakhir
  BULAN_COST: 3,              // sync harian: cost 3 bulan terakhir
  FORMAT_TANGGAL_TEKS: 'MDY', // tanggal berupa teks: 'MDY' (2/5/2026 = 5 Feb) atau 'DMY'
  UKURAN_BATCH: 1500,

  SUMBER: {
    Complaint: [
      { wilayah: 'jabo', spreadsheetId: '17_RdZwGYIEUcPHG3pERtU-i-pHQDYW9oIZrnVIRrj90', sheet: 'Complaint',
        kolom: { batch: 'batch', tanggal: 'date', sesi: 'menu', branch: 'branch', nama_customer: 'nama customer',
                 tipe: 'tipe complaint', keterangan: 'keterangan', nama_kurir: 'nama kurir', kode_warna: 'kode warna' },
        wajib: ['tanggal'] },
      { wilayah: 'nasional', spreadsheetId: '1QVxkR2xV4L6e9zg9InRZDzZHUcPo7-dA1ANVLdeqRo8', sheet: 'raw_complaint',
        kolom: { batch: 'Batch', tanggal: 'fixed_date', sesi: 'Menu', branch: 'Branch', nama_customer: 'Customer Name',
                 tipe: 'Status', keterangan: 'Keterangan', nama_kurir: 'Kurir', kode_warna: 'Kode Warna' },
        wajib: ['tanggal'] }
    ],
    Cost: [
      { wilayah: 'jabo', spreadsheetId: '17_RdZwGYIEUcPHG3pERtU-i-pHQDYW9oIZrnVIRrj90', sheet: 'Cost',
        kolom: { bulan: 'Month', batch: 'Batch', nama: 'Nama', branch: 'Branch', kontrak: 'Kontrak', jabatan: 'Jabatan / Posisi',
                 area: 'Area', total_weekly: 'Total Weekly', total_cost: 'Total Cost', total_box: 'Total Box', box_hg: 'Box HG',
                 box_bk: 'Box BK', box_gt: 'Box GT', box_b2b: 'Box B2B', box_b2c: 'Box B2C', target: 'Target', kelebihan_box: 'Kelebihan Box',
                 estafet: 'Estafet', jarak: 'Jarak', parkir: 'Parkir', gedung: 'Gedung', dll: 'Dll',
                 late_delivery: 'Late delivery', max_time: 'Max Time', complaint: 'Complaint' },
        wajib: ['bulan', 'batch', 'nama'] },
      { wilayah: 'nasional', spreadsheetId: '1QVxkR2xV4L6e9zg9InRZDzZHUcPo7-dA1ANVLdeqRo8', sheet: 'Data Dashboard',
        branchDariArea: true,
        kolom: { bulan: 'Month', batch: 'Batch', nama: 'Nama', kontrak: 'Kontrak', jabatan: 'Jabatan / Posisi',
                 area: 'Area', total_weekly: 'Total Weekly', total_cost: 'Real Cost', total_box: 'Total Box', box_hg: 'Box HG',
                 box_bk: 'Box BK', box_b2b: 'Box B2B', box_b2c: 'Box B2C', target: 'Target', kelebihan_box: 'Kelebihan box',
                 estafet: 'Estafet', jarak: 'Jarak', parkir: 'Parkir', dll: 'Dll', packing: 'Packing', ambil_barang: 'Ambil Barang',
                 late_delivery: 'Late delivery', max_time: 'Max Time', complaint: 'Complaint' },
        wajib: ['bulan', 'batch', 'nama', 'area'] }
    ]
  },

  // SLA dari file Raw Batch bulanan (dicari otomatis di folder, file bulan baru ikut terbaca)
  SLA_RAW_BATCH: {
    aktif: true,
    sheet: 'sla',
    // Nama kolom distandarkan: semua variasi di file lama & baru dikenali (urutan = prioritas)
    kolom: {
      batch:     ['Batch'],
      nama:      ['Nama', 'Nama_Kurir', 'Kurir', 'Nama Kurir'],
      terlambat: ['Box Terlambat', 'sum Box Terlambat', 'sum sum Box Terlambat'],
      waktu:     ['max Time Delivery', 'max max Time Delivery', 'Time Delivery'],
      tanggal:   ['Date'],                         // opsional: format lama (per tanggal & sesi)
      mode:      ['Mode', 'Branch'],               // opsional: HG / BK / GT
      area:      ['Area']                          // opsional: nama nasional lama diawali kota
    },
    wajib: ['batch', 'nama', 'terlambat', 'waktu'],
    folder: [
      { wilayah: 'jabo',     id: '1tkjF0Xk58POxArJj3GZKyGy8HtbEwoTU', pola: /^(\d{2})(\d{2})_Raw Batch$/ },
      { wilayah: 'nasional', id: '15FW-0rftbvZt_pOoK3B3a-WDJSmadLq3', pola: /^NASIONAL_(\d{2})(\d{2})_Raw Batch$/ }
    ]
  }
};

// ---------------------------------------------------------------------
// MENU & PINTU MASUK
// ---------------------------------------------------------------------
function onOpen() {
  SpreadsheetApp.getUi().createMenu('Healthy Go')
    .addItem('Sinkronkan sekarang', 'syncNormal')
    .addItem('Sinkronkan penuh (semua baris)', 'syncPenuh')
    .addToUi();
}
function syncNormal() { return mulaiSync_('normal', null); }
function syncPenuh() { return mulaiSync_('penuh', null); }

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
    const props = PropertiesService.getScriptProperties();
    props.setProperty('ANTRIAN_MODE', b.mode === 'penuh' ? 'penuh' : 'normal');
    props.setProperty('ANTRIAN_OLEH', b.oleh || '');
    ScriptApp.newTrigger('jalankanAntrian').timeBased().after(1000).create();
    return out_({ ok: true });
  } catch (err) {
    return out_({ ok: false, error: String(err) });
  }
}
function jalankanAntrian() {
  hapusTrigger_('jalankanAntrian'); hapusTrigger_('jalankanAntrian_');
  const props = PropertiesService.getScriptProperties();
  mulaiSync_(props.getProperty('ANTRIAN_MODE') || 'normal', props.getProperty('ANTRIAN_OLEH') || null);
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
      Logger.log(`${nama}: ${r.rows.length} baris siap kirim (${r.info}), ${r.gagal} dilewati, rentang ${r.dari} s.d. ${r.sampai}.`);
      if (r.sla) Logger.log(`  SLA Raw Batch: ${r.sla}`);
      Logger.log('  Contoh: ' + JSON.stringify(r.rows[0] || null));
      const nas = r.rows.find(x => x._w === 'nasional'); if (nas) Logger.log('  Contoh nasional: ' + JSON.stringify(nas));
    } catch (err) { Logger.log(`${nama}: GAGAL — ${err.message}`); }
  });
}

// ---------------------------------------------------------------------
// INTI
// ---------------------------------------------------------------------
// Apps Script dibatasi 6 menit per eksekusi. Sync dibagi 3 langkah (Complaint → SLA → Cost);
// kalau waktu hampir habis, posisi disimpan lalu dilanjutkan otomatis 1 menit kemudian.
const BATAS_MS = 4 * 60 * 1000;
const LANGKAH = ['Complaint', 'SLA', 'Cost'];

function mulaiSync_(mode, oleh) {
  hapusTrigger_('lanjutkanSync');
  PropertiesService.getScriptProperties().setProperty('SYNC_STATE', JSON.stringify({ mode, oleh, langkah: 0, ke: 1 }));
  jalankanSync_();
}
/** Dipanggil otomatis oleh trigger untuk melanjutkan sync yang belum selesai. */
function lanjutkanSync() { hapusTrigger_('lanjutkanSync'); jalankanSync_(); }

function jalankanSync_() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) { Logger.log('Sync lain sedang berjalan.'); return; }
  const props = PropertiesService.getScriptProperties(), t0 = Date.now();
  try {
    const st = JSON.parse(props.getProperty('SYNC_STATE') || 'null');
    if (!st) { Logger.log('Tidak ada sync yang perlu dilanjutkan.'); return; }
    while (st.langkah < LANGKAH.length) {
      const nama = LANGKAH[st.langkah];
      // Cost butuh waktu ±2 menit: mulai di eksekusi baru kalau sisa waktu tidak cukup
      if (nama === 'Cost' && Date.now() - t0 > 90 * 1000) return jeda_(st, 'Cost dikirim di eksekusi berikutnya');
      if (nama === 'SLA') {
        if (!CONFIG.SLA_RAW_BATCH.aktif) { st.langkah++; continue; }
        const { dari, sampai } = rentang_('Cost', st.mode, Session.getScriptTimeZone());
        const r = siapkanSla_(st.mode, dari, sampai, Session.getScriptTimeZone(), t0 + BATAS_MS);
        if (!r.selesai) return jeda_(st, `SLA: ${r.baru} file baru diproses, ${r.sisa} file lagi`);
        Logger.log(`SLA siap: ${r.file} file (${r.baru} diproses ulang, sisanya dari cache).`);
      } else syncSatu_(nama, st.mode, st.oleh);
      st.langkah++;
      props.setProperty('SYNC_STATE', JSON.stringify(st));
    }
    props.deleteProperty('SYNC_STATE');
    Logger.log(`Sync ${st.mode} SELESAI${st.ke > 1 ? ` (dalam ${st.ke} eksekusi)` : ''}.`);
  } finally { lock.releaseLock(); }
}
function jeda_(st, pesan) {
  st.ke = (st.ke || 1) + 1;
  PropertiesService.getScriptProperties().setProperty('SYNC_STATE', JSON.stringify(st));
  ScriptApp.newTrigger('lanjutkanSync').timeBased().after(60 * 1000).create();
  Logger.log(`${pesan}. Dilanjutkan otomatis ±1 menit lagi (eksekusi ke-${st.ke}) — tidak perlu menjalankan apa pun.`);
}
function hapusTrigger_(fn) {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === fn).forEach(t => ScriptApp.deleteTrigger(t));
}

function syncSatu_(nama, mode, oleh) {
  let syncId = null;
  try {
    const r = baca_(nama, mode);
    r.rows.forEach(o => delete o._w);
    syncId = kirim_({ action: 'mulai', sumber: nama, dari: r.dari, sampai: r.sampai, mode, oleh }).sync_id;
    for (let i = 0; i < r.rows.length; i += CONFIG.UKURAN_BATCH) {
      kirim_({ action: 'batch', sync_id: syncId, sumber: nama, rows: r.rows.slice(i, i + CONFIG.UKURAN_BATCH), gagal: i === 0 ? r.gagal : 0 });
    }
    if (!r.rows.length) kirim_({ action: 'batch', sync_id: syncId, sumber: nama, rows: [], gagal: r.gagal });
    const s = kirim_({ action: 'selesai', sync_id: syncId, sumber: nama, dari: r.dari, sampai: r.sampai, total: r.rows.length });
    Logger.log(`${nama}: ${r.rows.length} baris terkirim (${r.info}), ${r.gagal} dilewati, ${s.dihapus || 0} baris lama dihapus.${r.sla ? ' SLA: ' + r.sla : ''}`);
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

const n_ = s => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();

/** Rentang tanggal yang disinkronkan untuk satu sumber. */
function rentang_(nama, mode, tz) {
  const today = new Date(), fmt = d => Utilities.formatDate(d, tz, 'yyyy-MM-dd');
  if (mode === 'penuh') return { dari: '2000-01-01', sampai: '2100-12-31' };
  if (nama === 'Cost') return { dari: fmt(new Date(today.getFullYear(), today.getMonth() - CONFIG.BULAN_COST + 1, 1)), sampai: fmt(new Date(today.getFullYear(), today.getMonth() + 1, 1)) };
  return { dari: fmt(new Date(today.getTime() - CONFIG.HARI_COMPLAINT * 864e5)), sampai: fmt(today) };
}

/** Baca semua bagian (jabo + nasional) satu sumber → { rows, gagal, dari, sampai, info, sla } */
function baca_(nama, mode) {
  const tz = Session.getScriptTimeZone(), { dari, sampai } = rentang_(nama, mode, tz);
  const rows = [], kunci = {}, hitungDup = {}, per = {};
  let gagal = 0;
  CONFIG.SUMBER[nama].forEach(bag => {
    const r = bacaBagian_(nama, bag, tz, dari, sampai);
    gagal += r.gagal; per[bag.wilayah] = r.rows.length;
    r.rows.forEach(o => {
      if (nama === 'Complaint') {
        // Sidik jari baris (complaint tidak punya ID). Wilayah selain jabo ikut dalam sidik jari.
        const dasar = (bag.wilayah === 'jabo' ? '' : bag.wilayah + '|') + [o.tanggal, o.sesi, o.branch, o.nama_customer, o.tipe, o.keterangan, n_(o.nama_kurir)].join('|');
        hitungDup[dasar] = (hitungDup[dasar] || 0) + 1;
        o.kunci = md5_(dasar + '|' + hitungDup[dasar]);
        rows.push(o);
      } else {
        const k = [o.bulan, o.batch, n_(o.nama), n_(o.branch)].join('|');
        if (k in kunci) { rows[kunci[k]] = o; return; }   // baris dobel: pakai yang terakhir
        kunci[k] = rows.length; rows.push(o);
      }
    });
  });
  let sla = '';
  if (nama === 'Cost' && CONFIG.SLA_RAW_BATCH.aktif) sla = isiSla_(rows, mode, dari, sampai, tz);
  return { rows, gagal, dari, sampai, sla, info: Object.entries(per).map(([w, c]) => w + ' ' + c).join(', ') };
}

function bacaBagian_(nama, bag, tz, dari, sampai) {
  const sh = SpreadsheetApp.openById(bag.spreadsheetId).getSheetByName(bag.sheet);
  if (!sh) throw new Error(`[${bag.wilayah}] Tab "${bag.sheet}" tidak ditemukan.`);
  const values = sh.getDataRange().getValues();
  let headRow = -1, idx = {};
  for (let r = 0; r < Math.min(10, values.length) && headRow < 0; r++) {
    const heads = values[r].map(n_), map = {};
    Object.entries(bag.kolom).forEach(([k, label]) => { const i = heads.indexOf(n_(label)); if (i >= 0) map[k] = i; });
    if (bag.wajib.every(k => k in map)) { headRow = r; idx = map; }
  }
  if (headRow < 0) throw new Error(`[${bag.wilayah}] Judul kolom wajib (${bag.wajib.map(k => bag.kolom[k]).join(', ')}) tidak ditemukan di tab "${bag.sheet}".`);
  const get = (row, k) => k in idx ? row[idx[k]] : '';
  const rows = []; let gagal = 0;
  for (let r = headRow + 1; r < values.length; r++) {
    const row = values[r];
    if (row.every(c => c === '' || c === null)) continue;
    let o;
    if (nama === 'Complaint') {
      o = { batch: batch_(get(row, 'batch')), tanggal: tanggal_(get(row, 'tanggal'), tz), sesi: teks_(get(row, 'sesi')), branch: teks_(get(row, 'branch')),
            nama_customer: teks_(get(row, 'nama_customer')), tipe: teks_(get(row, 'tipe')), keterangan: teks_(get(row, 'keterangan')),
            nama_kurir: teks_(get(row, 'nama_kurir')), kode_warna: teks_(get(row, 'kode_warna')) };
      if (!o.tanggal) { gagal++; continue; }
      if (o.tanggal < dari || o.tanggal > sampai) continue;
    } else {
      o = { bulan: bulan_(get(row, 'bulan'), tz), batch: batch_(get(row, 'batch')), nama: teks_(get(row, 'nama')), branch: teks_(get(row, 'branch')),
            kontrak: teks_(get(row, 'kontrak')), jabatan: teks_(get(row, 'jabatan')), area: teks_(get(row, 'area')) };
      if (bag.branchDariArea || !o.branch) o.branch = o.branch || o.area;
      ['total_weekly', 'total_cost', 'total_box', 'box_hg', 'box_bk', 'box_gt', 'box_b2b', 'box_b2c', 'target', 'kelebihan_box', 'estafet', 'jarak', 'parkir', 'gedung', 'dll', 'late_delivery', 'complaint']
        .forEach(k => o[k] = angka_(get(row, k)));
      o.dll += angka_(get(row, 'packing')) + angka_(get(row, 'ambil_barang'));
      o.max_time = jam_(get(row, 'max_time'), tz);
      if (o.max_time === '00:00:00') o.max_time = null;   // 0:00:00 = tidak ada pengiriman
      if (!o.bulan || !o.batch || !o.nama) { gagal++; continue; }
      if (o.bulan < dari || o.bulan > sampai) continue;
    }
    o._w = bag.wilayah;
    rows.push(o);
  }
  return { rows, gagal };
}

/**
 * SLA dari tab "sla" file Raw Batch bulanan.
 * Hasil setiap file disimpan sebagai cache (folder Drive "HG SLA cache"), jadi file yang
 * tidak berubah tidak dibaca ulang. Late = jumlah Box Terlambat; Max Time = rata-rata jam selesai.
 */
function daftarSla_(mode, dari, sampai, tz) {
  const C = CONFIG.SLA_RAW_BATCH, out = [];
  const bulanMin = mode === 'penuh' ? '0000-00' : Utilities.formatDate(new Date(new Date(dari).getFullYear(), new Date(dari).getMonth() - 1, 1), tz, 'yyyy-MM');
  const bulanMax = sampai.slice(0, 7);
  C.folder.forEach(f => {
    const it = DriveApp.getFolderById(f.id).getFilesByType(MimeType.GOOGLE_SHEETS);
    while (it.hasNext()) {
      const fl = it.next(), m = fl.getName().match(f.pola);
      if (!m) continue;
      const bln = '20' + m[1] + '-' + m[2];
      if (bln < bulanMin || bln > bulanMax) continue;
      out.push({ fl, wilayah: f.wilayah, yy: m[1], bln });
    }
  });
  return out.sort((x, y) => x.bln < y.bln ? 1 : -1);   // bulan terbaru dulu
}

function folderCache_() {
  const it = DriveApp.getFoldersByName('HG SLA cache');
  return it.hasNext() ? it.next() : DriveApp.createFolder('HG SLA cache');
}
function bacaCache_(folder, id, versi) {
  const it = folder.getFilesByName(id + '.json');
  if (!it.hasNext()) return null;
  try { const c = JSON.parse(it.next().getBlob().getDataAsString()); return c.v === versi ? c : null; } catch (_) { return null; }
}
function tulisCache_(folder, id, isi) {
  const it = folder.getFilesByName(id + '.json'), json = JSON.stringify(isi);
  if (it.hasNext()) it.next().setContent(json); else folder.createFile(id + '.json', json, MimeType.PLAIN_TEXT);
}

/** Pastikan semua file Raw Batch sudah punya cache terbaru. Berhenti kalau melewati batasWaktu. */
function siapkanSla_(mode, dari, sampai, tz, batasWaktu) {
  const daftar = daftarSla_(mode, dari, sampai, tz), folder = folderCache_(), hasil = [];
  let baru = 0;
  for (let i = 0; i < daftar.length; i++) {
    const d = daftar[i], versi = d.fl.getLastUpdated().getTime() + ':' + CACHE_VERSI;
    let c = bacaCache_(folder, d.fl.getId(), versi);
    if (!c) {
      if (Date.now() > batasWaktu) return { selesai: false, baru, sisa: daftar.length - i };
      c = Object.assign({ v: versi, nama: d.fl.getName(), wilayah: d.wilayah, yy: d.yy }, slaSatuFile_(d.fl));
      tulisCache_(folder, d.fl.getId(), c);
      baru++;
    }
    if (c.dilewati) Logger.log(`SLA: "${c.nama}" dilewati — ${c.dilewati}`);
    hasil.push(c);
  }
  return { selesai: true, baru, file: hasil.length, hasil };
}
const CACHE_VERSI = 2;   // naikkan kalau cara hitung SLA diubah → semua file dibaca ulang

/** Baca satu file Raw Batch → { peta: { "batch|nama": [late, [detik,...]] } } atau { dilewati } */
function slaSatuFile_(fl) {
  const C = CONFIG.SLA_RAW_BATCH;
  const sh = SpreadsheetApp.openById(fl.getId()).getSheets().find(s => n_(s.getName()) === n_(C.sheet));
  if (!sh || sh.getLastRow() < 2) return { dilewati: `tab "${C.sheet}" tidak ada / kosong.` };
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getDisplayValues()[0].map(n_), ix = {};
  Object.entries(C.kolom).forEach(([k, alias]) => { ix[k] = -1; for (const a of alias) { const i = head.indexOf(n_(a)); if (i >= 0) { ix[k] = i; break; } } });
  const kurang = C.wajib.filter(k => ix[k] < 0);
  if (kurang.length) return { dilewati: `kolom ${kurang.join(', ')} tidak ditemukan (judul baris 1: ${head.filter(Boolean).slice(0, 8).join(' | ') || 'kosong/error'}).` };
  const lebar = Math.max(...Object.values(ix)) + 1, tmp = {};
  sh.getRange(2, 1, sh.getLastRow() - 1, lebar).getDisplayValues().forEach(r => {
    const b = batch_(r[ix.batch]);
    let nama = teks_(r[ix.nama]);
    const area = ix.area >= 0 ? teks_(r[ix.area]) : '';
    // Format nasional lama: "BaliBagus Sanjaya" → "Bagus Sanjaya"
    if (area && nama.length > area.length && nama.toLowerCase().startsWith(area.toLowerCase())) nama = nama.slice(area.length).trim();
    const nm = n_(nama);
    if (!b || !nm || /^#/.test(b)) return;
    const k = b + '|' + nm, p = tmp[k] || (tmp[k] = { late: 0, t: [], hari: {} });
    p.late += angka_(r[ix.terlambat]);
    const s = detik_(r[ix.waktu]); if (!(s > 0)) return;
    if (ix.tanggal >= 0 && teks_(r[ix.tanggal])) {
      // Format lama: per tanggal + sesi + mode → ambil jam paling akhir per hari
      const d = teks_(r[ix.tanggal]); p.hari[d] = Math.max(p.hari[d] || 0, s);
    } else p.t.push(s);
  });
  const peta = {};
  Object.entries(tmp).forEach(([k, p]) => { peta[k] = [p.late, p.t.concat(Object.values(p.hari)).map(Math.round)]; });
  return { peta };
}

/** Isi Late delivery & Max Time setiap baris Cost. Baris yang tidak ada di Raw Batch tetap memakai nilai sheet Cost. */
function isiSla_(rows, mode, dari, sampai, tz) {
  const r = siapkanSla_(mode, dari, sampai, tz, Infinity), peta = {};
  r.hasil.forEach(c => {
    if (!c.peta) return;
    Object.entries(c.peta).forEach(([k, [late, t]]) => {
      const key = [c.wilayah, c.yy, k].join('|'), p = peta[key] || (peta[key] = { late: 0, t: [] });
      p.late += late; p.t = p.t.concat(t);
    });
  });
  let cocok = 0;
  rows.forEach(o => {
    const p = peta[[o._w, o.bulan.slice(2, 4), o.batch, n_(o.nama)].join('|')];
    if (!p) return;
    cocok++;
    o.late_delivery = p.late;
    o.max_time = p.t.length ? hms_(p.t.reduce((a, x) => a + x, 0) / p.t.length) : null;
  });
  return `${r.file} file dibaca, ${cocok} baris cost terisi dari Raw Batch`;
}

// ---------------------------------------------------------------------
// PERAPI DATA
// ---------------------------------------------------------------------
function teks_(v) { return String(v === null || v === undefined ? '' : v).trim().replace(/\s+/g, ' '); }
/** Batch angka disamakan jadi 2 digit: 4 / "4" / "04" → "04". Teks lain (mis. Payroll) apa adanya. */
function batch_(v) { const s = teks_(v); return /^\d+$/.test(s) ? ('0' + Number(s)).slice(-Math.max(2, String(Number(s)).length)) : s; }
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
  const BLN = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, mei: 5, jun: 6, jul: 7, aug: 8, agu: 8, agt: 8, sep: 9, oct: 10, okt: 10, nov: 11, dec: 12, des: 12 };
  m = s.match(/^(\d{1,2})[\s\-]([A-Za-z]{3})[A-Za-z]*[\s\-](\d{4})$/);   // 02-Feb-2026
  if (m && BLN[m[2].toLowerCase()]) return `${m[3]}-${('0' + BLN[m[2].toLowerCase()]).slice(-2)}-${('0' + m[1]).slice(-2)}`;
  return null;
}
function detik_(v) {
  const t = teks_(v), m = t.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?/i); if (!m) return 0;
  let h = +m[1]; if (m[4]) { const pm = m[4].toUpperCase() === 'PM'; if (pm && h < 12) h += 12; if (!pm && h === 12) h = 0; }
  return h * 3600 + (+m[2]) * 60 + (+(m[3] || 0));
}
function hms_(s) { s = Math.round(s); return [Math.floor(s / 3600), Math.floor(s % 3600 / 60), s % 60].map(x => ('0' + x).slice(-2)).join(':'); }
function jam_(v, tz) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, tz, 'HH:mm:ss');
  const m = teks_(v).match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  return m ? `${('0' + m[1]).slice(-2)}:${m[2]}:${m[3] || '00'}` : null;
}
/** Bulan → yyyy-mm-01. Menerima: 2601 · "01. Jan-26" · "10. October 2026" · tanggal. */
function bulan_(v, tz) {
  if (v instanceof Date && !isNaN(v)) return Utilities.formatDate(v, tz, 'yyyy-MM') + '-01';
  const s = teks_(v);
  let m = s.match(/^(\d{2})(\d{2})$/);
  if (m && +m[2] >= 1 && +m[2] <= 12) return `20${m[1]}-${m[2]}-01`;
  m = s.match(/^(\d{1,2})\.\s*[A-Za-z]+[\s\-](\d{2}|\d{4})$/);
  if (m && +m[1] >= 1 && +m[1] <= 12) return `${m[2].length === 2 ? '20' + m[2] : m[2]}-${('0' + m[1]).slice(-2)}-01`;
  const t = tanggal_(s, tz); return t ? t.slice(0, 7) + '-01' : null;
}
function md5_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8)
    .map(b => ('0' + (b & 0xff).toString(16)).slice(-2)).join('');
}
