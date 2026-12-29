// Impor publikasi dari profil Google Scholar (pemilik 2026-12-29): admin memilih dosen, mengisi ID Google Scholar-nya, klik
// Buka profil (halaman profil terbuka di peramban admin sendiri), menyimpan halaman itu, lalu memilih berkasnya di sini.
// Situs tidak mengambil sendiri: Google Scholar menolak permintaan dari Apps Script (HTTP 403, diuji di MSU 2026-12-29).
// Hasil = draf atas nama dosen itu (penulis = dosen, pelapor = admin); semua admin melihat, melengkapi, dan mengajukannya
// (pemilik 2026-12-29, patch-draf-impor-admin.sql). Saat diajukan, pelapor berpindah ke dosennya (karya.html simpanUbah).
// Fungsi murni di atas diuji tests/js/impor_scholar.test.mjs; panel (pasangImporScholar) di bawah.
import { rapiDoi, judulRapi, tsDari, cariJudul, pilihCocok, drafDari, drafDariBib, bacaBibtex, teksBatas } from './impor-karya.js';

export const MAKS_PROFIL = 100;   // karya per halaman profil; sisanya lewat Show more

// ID dari alamat profil (…/citations?user=ID) atau ID polos; '' bila bukan ID Google Scholar.
export function idScholar(teks) {
  const t = String(teks || '').trim();
  const id = /[?&]user=/.test(t) ? (t.match(/[?&]user=([\w-]+)/) || [])[1] || '' : t;
  return /^[\w-]{12}$/.test(id) ? id : '';
}

// Halaman profil: karya terbaru dulu, 100 per halaman.
export const alamatProfil = id => `https://scholar.google.com/citations?user=${id}&hl=en&sortby=pubdate&pagesize=${MAKS_PROFIL}`;

const NAMA_ENTITAS = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const teksDari = h => String(h || '').replace(/<[^>]*>/g, '')
  .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) => {
    if (e[0] !== '#') return NAMA_ENTITAS[e.toLowerCase()] ?? m;
    const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '';
  }).replace(/\s+/g, ' ').trim();

// Halaman profil yang disimpan dari peramban -> {nama, id, baris: [{judul, penulis, terbitan, tahun,
// sitasi, url}]}; null bila bukan halaman profil. Bentuk halaman diperiksa 2026-12-29.
export function bacaProfil(html) {
  const h = String(html || '');
  const nama = teksDari((h.match(/id="?gsc_prf_in"?[^>]*>([\s\S]*?)<\/div>/) || [])[1]);
  if (!nama) return null;
  const baris = [];
  for (const m of h.matchAll(/<tr[^>]*\bgsc_a_tr\b[^>]*>([\s\S]*?)<\/tr>/g)) {
    const t = m[1], a = (t.match(/<a\b[^>]*\bgsc_a_at\b[^>]*>[\s\S]*?<\/a>/) || [''])[0];
    const abu = [...t.matchAll(/<div[^>]*\bgs_gray\b[^>]*>([\s\S]*?)<\/div>/g)].map(x => x[1]);
    const judul = teksDari(a);
    if (!judul) continue;
    const kutip = (a.match(/citation_for_view=([\w-]+:[\w-]+)/) || [])[1] || '';
    baris.push({ judul, penulis: teksDari(abu[0]),
      // Tahun di ujung terbitan ditulis di span gs_oph; kolom tahun sudah tersendiri.
      terbitan: teksDari(String(abu[1] || '').replace(/<span[^>]*\bgs_oph\b[^>]*>[\s\S]*?<\/span>/g, '')),
      tahun: +(teksDari((t.match(/<td[^>]*\bgsc_a_y\b[^>]*>([\s\S]*?)<\/td>/) || [])[1]).match(/\d{4}/) || [0])[0] || null,
      sitasi: +(teksDari((t.match(/<a\b[^>]*\bgsc_a_ac\b[^>]*>([\s\S]*?)<\/a>/) || [])[1]).match(/^\d+/) || [0])[0],
      url: kutip ? `https://scholar.google.com/citations?view_op=view_citation&user=${kutip.split(':')[0]}&citation_for_view=${kutip}` : null });
  }
  return { nama, id: baris.map(b => (b.url || '').match(/user=([\w-]+)/)?.[1]).find(Boolean) || '', baris };
}

// "Nature 521 (7553), 436-44" -> {nama, volume, number, pages}. Angka yang mirip tahun tanpa nomor tetap bagian nama.
export function pecahTerbitan(s) {
  const t = String(s || '').replace(/\s*…\s*$/, '').trim();
  const hal = t.match(/^(.*?),\s*((?:[A-Za-z]{0,3}\d[\w.]*)(?:\s*[-–]\s*[\w.]+)?)$/);
  let nama = hal ? hal[1].trim() : t;
  const pages = hal ? hal[2] : '';
  const v = nama.match(/^(.+?)\s+(\d{1,4})(?:\s*\(([^()]{1,20})\))?$/);
  if (v && (v[3] || !/^(19|20)\d\d$/.test(v[2]))) return { nama: v[1].trim(), volume: v[2], number: v[3] || '', pages };
  return { nama, volume: '', number: '', pages };
}

// Google Scholar tidak menyebut jenis karya: ditebak dari nama terbitan, dan admin/dosen memeriksanya di draf.
export function jenisTerbitan(terbitan) {
  const t = String(terbitan || '').toLowerCase();
  if (!t) return { bib: 'misc', ket: 'Tanpa nama terbitan.' };
  if (/\bpatent\b|\bpaten\b/.test(t)) return { bib: 'misc', ket: 'Paten: catat di tab Luaran & HKI.' };
  if (/arxiv|preprint|ssrn|research square|biorxiv|medrxiv|researchgate/.test(t)) return { bib: 'misc', ket: 'Pracetak (preprint).' };
  if (/\b(thesis|dissertation|tesis|skripsi|disertasi)\b/.test(t)) return { bib: 'misc', ket: 'Skripsi, tesis, atau disertasi.' };
  // Seri prosiding yang memakai nomor volume seperti jurnal.
  if (/conference|proceeding|prosiding|symposium|simposium|seminar|workshop|konferensi|congress|e3s web|matec web|lecture notes|\bconf\b/.test(t))
    return { bib: 'inproceedings', ket: '' };
  if (/\b(press|publisher|publishing|penerbit)\b/.test(t)) return { bib: 'book', ket: '' };
  return { bib: 'article', ket: '' };
}

// Nama profil dan nama dosen punya minimal satu kata (3 huruf atau lebih, bukan gelar) yang sama.
export function namaMirip(a, b) {
  const kata = s => new Set(String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .split(/[^\p{L}]+/u).filter(x => x.length > 2 && !['prof', 'ing', 'phd', 'msc', 'meng', 'ipm', 'ipu', 'asean', 'eng'].includes(x)));
  const x = kata(a);
  return [...kata(b)].some(k => x.has(k));
}

// Draf di panel admin: milik sendiri, atau diimpor admin lain untuk dosen (pelapor bukan penulis). Draf rekan yang mencantumkan
// admin ini sebagai penulis tidak ikut. idDosen kosong = semua dosen.
export const drafImpor = (data, idSaya, idDosen) => (data || []).filter(k => {
  const ps = (k.karya_penulis || []).map(p => p.dosen_id);
  return ps.length && (k.dilaporkan_oleh === idSaya || !ps.includes(k.dilaporkan_oleh)) && (!idDosen || ps.includes(idDosen));
});

// Baris profil -> entri berbentuk BibTeX, supaya memakai jalur impor yang sama (pilihCocok, drafDariBib).
export function entriDari(b) {
  const j = jenisTerbitan(b.terbitan);
  const p = /\bpaten/i.test(b.terbitan || '') ? { nama: b.terbitan, volume: '', number: '', pages: '' } : pecahTerbitan(b.terbitan);
  return { jenis: j.bib, ket: j.ket, title: b.judul, author: String(b.penulis || '').split(/\s*,\s*/).filter(Boolean).join(' and '),
    journal: p.nama, volume: p.volume, number: p.number, pages: p.pages, year: b.tahun ? String(b.tahun) : '',
    url: b.url, sitasi: b.sitasi };
}

// Draf satu entri: dari OpenAlex bila cocok (w), selain itu dari Google Scholar saja (tanpa DOI dan sitasi per tahun).
export function drafEntri(e, w, { dosen, hariIni }) {
  const bib = drafDariBib(e, { namaSaya: dosen.nama });
  if (!w) { if (e.url) bib.karya.url = e.url; return bib; }
  const d = drafDari(w, { orcid: dosen.orcid, hariIni });
  if (!d.penulis.dikenali) d.penulis = bib.penulis;
  return d;
}

// ---- Panel admin -----------------------------------------------------------------------------------------------------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
let DOSEN_PILIH = '';   // bertahan saat kembali dari formulir draf

export function pasangImporScholar(wadah, { sb, saya, dosen, ubah }) {
  const hariIni = new Date().toISOString().slice(0, 10), awal = tsDari(hariIni) - 3;
  const pilihan = dosen.some(d => d.id === saya.id) || !saya.dtps ? dosen : [{ id: saya.id, nama: saya.nama }, ...dosen];
  if (!pilihan.some(d => d.id === DOSEN_PILIH)) DOSEN_PILIH = '';
  wadah.innerHTML = `<div class="panel"><h2>Impor Google Scholar</h2>
    <p class="hint">Membaca daftar karya dari halaman profil Google Scholar seorang dosen yang Anda simpan sendiri. Tidak ada yang
    berjalan otomatis. Hasilnya disimpan sebagai <b>draf</b> atas nama dosen itu, dan belum dihitung sampai dilengkapi dan
    diajukan. Semua admin melihat dan bisa mengubah draf itu.</p>
    <div class="grid">
      <div class="fld"><label for="gs_dosen">Dosen <span class="req">*</span></label>
        <select id="gs_dosen"><option value="">— pilih dosen —</option>${pilihan.map(d =>
          `<option value="${esc(d.id)}" ${d.id === DOSEN_PILIH ? 'selected' : ''}>${esc(d.nama)}</option>`).join('')}</select>
        ${pilihan.length ? '' : `<div class="sub" id="gs_tanpa_dosen"><b>Belum ada dosen yang bisa dipilih.</b> Tambahkan dosennya di
          <a href="kelola-dosen.html">Kelola dosen</a> (peran Dosen, status Aktif), lalu muat ulang halaman ini.</div>`}</div>
      <div class="fld"><label for="gs_id">ID atau alamat profil Google Scholar <span class="req">*</span></label>
        <input id="gs_id" type="text" autocomplete="off" placeholder="https://scholar.google.com/citations?user=…">
        <div class="sub">ID = 12 huruf/angka sesudah <code>user=</code> pada alamat profil.</div></div>
      <div class="fld"><label for="gs_tahun">Centang terbitan sejak tahun</label>
        <input id="gs_tahun" type="number" min="1980" max="2100" value="${awal}">
        <div class="sub">Bawaan: tahun awal TS-2. Yang lebih lama tetap tampil dan bisa dicentang.</div></div>
    </div>
    <ol class="hint" style="margin-top:14px">
      <li>Klik <b>Buka profil</b>. Halaman dengan ${MAKS_PROFIL} karya terbaru terbuka di tab baru; klik <b>Show more</b> di bawah daftarnya
        hanya bila perlu yang lebih lama.</li>
      <li>Di tab itu tekan <b>Ctrl+S</b>, pilih jenis <b>Webpage, Complete</b> (Halaman web, lengkap), lalu simpan.</li>
      <li>Kembali ke sini dan pilih berkas <code>.html</code>-nya. Ekspor BibTeX (<code>.bib</code>) dari dosennya juga bisa.</li></ol>
    <div class="aksi"><button type="button" class="btn" id="gs_buka">Buka profil</button></div>
    <div class="fld" style="margin-top:14px"><label for="gs_berkas">Berkas halaman profil</label>
      <input type="file" id="gs_berkas" accept=".html,.htm,.bib,.bibtex,.txt"></div>
    <p><span class="msg" id="gs_msg" role="status"></span></p>
    <div id="gs_hasil"></div></div>
    <div class="panel"><h2 id="gs_jdraf">Draf hasil impor</h2><div id="gs_draf" class="kosong">Memuat…</div></div>`;
  const $ = id => wadah.querySelector('#' + id);
  const tulis = (t, cls = '') => { const m = $('gs_msg'); m.className = 'msg' + (cls ? ' ' + cls : ''); m.textContent = t; };
  let calon = [], PROFIL = '', D = null, ADA = null, sibuk = false, batas = null;

  const kunci = ya => { sibuk = ya; ['gs_buka', 'gs_dosen', 'gs_berkas', 'gs_simpan'].forEach(i => { if ($(i)) $(i).disabled = ya; }); };
  const kerja = f => async (...a) => {
    if (sibuk) return;
    kunci(true);
    try { await f(...a); } catch (e) { tulis('Gagal: ' + (e.message || e), 'err'); } finally { if ($('gs_buka')) kunci(false); }
  };

  async function muatDosen() {
    const id = $('gs_dosen').value;
    if (!id) throw new Error('pilih dosennya dulu.');
    const { data, error } = await sb.from('dosen').select('id,nama,orcid').eq('id', id).single();
    if (error) throw error;
    return data;
  }
  // Karya yang sudah ada di situs (yang terlihat admin), menurut DOI dan judul.
  async function karyaAda(idDosen) {
    const { data, error } = await sb.from('karya').select('id,doi,judul,karya_penulis(dosen_id)').eq('kategori', 'publikasi').limit(5000);
    if (error) throw error;
    const info = k => ({ id: k.id, milik: (k.karya_penulis || []).some(p => p.dosen_id === idDosen) });
    return { doi: new Map(data.filter(k => k.doi).map(k => [rapiDoi(k.doi), info(k)])),
             judul: new Map(data.filter(k => k.judul).map(k => [judulRapi(k.judul), info(k)])) };
  }
  const tandaiAda = (c, ada) => Object.assign(c, { boleh: false, pilih: false, klaim: ada.milik ? null : ada.id,
    ket: ada.milik ? 'Sudah ada atas nama dosen ini.' : 'Sudah ada di situs, tetapi dosen ini belum tercatat sebagai penulis.' });
  // DOI dan sitasi per tahun satu entri dari OpenAlex; dilewati bila batas harian habis.
  async function lengkapi(c) {
    if (c.dicari || batas) return;
    let w = null;
    try { w = pilihCocok(c.e, await cariJudul(c.e.title)); c.dicari = true; await new Promise(r => setTimeout(r, 150)); }
    catch (e) { if (e.batas) batas = e; }
    const doi = w?.doi ? rapiDoi(w.doi) : '';
    const ada = w && ((doi && ADA.doi.get(doi)) || ADA.judul.get(judulRapi(w.title)));
    if (ada) return tandaiAda(c, ada);
    if (doi && calon.some(x => x !== c && x.boleh && x.d.karya.doi === doi))
      return Object.assign(c, { boleh: false, pilih: false, ket: 'Sama dengan entri lain di daftar ini (DOI sama).' });
    if (w) { c.d = drafEntri(c.e, w, { dosen: D, hariIni }); c.ket = 'DOI dan sitasi per tahun ditemukan di OpenAlex.'; }
    else if (c.dicari) c.ket = 'Tidak ditemukan di OpenAlex; dibuat dari data Google Scholar, tanpa DOI.';
  }

  async function olah(entri, asal, beda = '') {
    ADA = await karyaAda(D.id);
    batas = null; calon = [];
    const sejak = +$('gs_tahun').value || awal, dilihat = new Set();
    for (const e of entri) {
      const k = judulRapi(e.title);
      if (!k || dilihat.has(k)) continue;
      dilihat.add(k);
      const c = { e, d: drafEntri(e, null, { dosen: D, hariIni }), boleh: true, pilih: false, ket: e.ket || '', klaim: null };
      calon.push(c);
      const ada = ADA.judul.get(k);
      if (ada) { tandaiAda(c, ada); continue; }
      if (!c.d.karya.tahun) { c.boleh = false; c.ket = 'Tanpa tahun di Google Scholar; isi manual di tab Publikasi.'; continue; }
      c.pilih = c.d.centang && c.d.karya.tahun >= sejak;
      if (!c.pilih && !c.ket) c.ket = 'Lebih lama dari tahun yang dicentang.';
    }
    const cari = calon.filter(c => c.pilih);
    for (const [i, c] of cari.entries()) { if (batas) break; tulis(`Mencari DOI di OpenAlex ${i + 1}/${cari.length}…`); await lengkapi(c); }
    gambar();
    tulis(`${beda}${asal} ${calon.filter(c => c.boleh).length} dari ${calon.length} karya belum ada di situs; ${calon.filter(c => c.pilih).length} dicentang.`
      + (batas ? ' ' + teksBatas(batas) + ' Sisanya dibuat dari data Google Scholar.' : ''), batas || beda ? 'err' : 'ok');
  }

  const dariHtml = async html => {
    const p = bacaProfil(html);
    if (!p) throw new Error('isi ini bukan halaman profil Google Scholar.');
    PROFIL = p.nama;
    if (!p.baris.length) throw new Error(`profil "${p.nama}" tidak memuat karya.`);
    const diisi = idScholar($('gs_id').value);
    if (diisi && p.id && diisi !== p.id) throw new Error(`berkas ini profil "${p.nama}" (ID ${p.id}), bukan ID yang diisi (${diisi}).`);
    await olah(p.baris.map(entriDari), `Profil "${p.nama}" untuk ${D.nama}. Pastikan orangnya sama.`,
      namaMirip(p.nama, D.nama) ? '' : 'PERIKSA: nama profil tidak mirip nama dosen yang dipilih. ');
  };

  $('gs_buka').onclick = () => {
    if (!$('gs_dosen').value) return tulis('Pilih dosennya dulu.', 'err');
    const id = idScholar($('gs_id').value);
    if (!id) return tulis('ID Google Scholar tidak dikenali. Tempel alamat profilnya, yang memuat user=….', 'err');
    window.open(alamatProfil(id), '_blank', 'noopener');
    tulis('Profil dibuka di tab baru. Simpan halamannya (Ctrl+S), lalu pilih berkasnya di atas.');
  };

  $('gs_berkas').onchange = kerja(async () => {
    const f = $('gs_berkas').files[0];
    if (!f) return;
    const teks = await f.text();
    $('gs_berkas').value = '';
    calon = []; gambar();
    D = await muatDosen();
    if (/\bgsc_prf_in\b/.test(teks)) return dariHtml(teks);
    const xs = bacaBibtex(teks).filter(e => judulRapi(e.title));
    if (!xs.length) throw new Error('berkas ini bukan halaman profil Google Scholar atau BibTeX.');
    PROFIL = '';
    await olah(xs, `Berkas BibTeX untuk ${D.nama}.`);
  });

  function gambar() {
    const box = $('gs_hasil');
    if (!calon.length) { box.innerHTML = ''; return; }
    box.innerHTML = `<div class="gulir"><table class="rin"><thead><tr><th></th><th>Judul</th><th>Tahun</th><th>Terbitan</th>
      <th title="Jumlah seluruh sitasi di Google Scholar; tidak disimpan">Sitasi</th><th>Keterangan</th></tr></thead><tbody>${calon.map((c, i) => `<tr>
        <td><input type="checkbox" data-gs="${i}" aria-label="Pilih karya" ${c.boleh ? '' : 'disabled'} ${c.pilih ? 'checked' : ''}></td>
        <td>${esc(c.d.karya.judul)}</td><td>${esc(c.d.karya.tahun || '')}</td><td>${esc(c.d.karya.nama_terbitan || '')}</td>
        <td>${esc(c.e.sitasi ?? '')}</td><td>${esc(c.ket)}${c.klaim
          ? ` <button type="button" class="btn ghost sm" data-gs-klaim="${i}">Tambahkan ${esc(D.nama)} sebagai penulis</button>` : ''}</td>
      </tr>`).join('')}</tbody></table></div>
      <p><button type="button" class="btn sm" id="gs_simpan">Jadikan draf</button></p>`;
    box.querySelectorAll('[data-gs]').forEach(x => { x.onchange = () => { calon[+x.dataset.gs].pilih = x.checked; }; });
    box.querySelectorAll('[data-gs-klaim]').forEach(b => { b.onclick = kerja(async () => {
      const c = calon[+b.dataset.gsKlaim];
      const { error } = await sb.from('karya_penulis').insert({ karya_id: c.klaim, dosen_id: D.id,
        peran: c.d.penulis.peran, korespondensi: false, ditambahkan_sendiri: false });
      if (error) throw error;
      Object.assign(c, { klaim: null, ket: `${D.nama} ditambahkan sebagai penulis (${c.d.penulis.peran === 'penulis_pertama' ? 'penulis pertama' : 'anggota'}).` });
      gambar(); tulis('Penulis ditambahkan.', 'ok');
    }); });
    $('gs_simpan').onclick = kerja(simpan);
  }

  async function simpan() {
    let pilih = calon.filter(c => c.boleh && c.pilih);
    if (!pilih.length) throw new Error('belum ada yang dicentang.');
    if (PROFIL && !namaMirip(PROFIL, D.nama) && !confirm(`Profil "${PROFIL}" tidak mirip nama ${D.nama}. Tetap simpan atas nama ${D.nama}?`)) return tulis('Dibatalkan.');
    for (const [i, c] of pilih.entries()) if (!c.dicari && !batas) { tulis(`Mencari DOI ${i + 1}/${pilih.length}…`); await lengkapi(c); }
    pilih = pilih.filter(c => c.boleh);
    let jadi = 0;
    const galat = [];
    for (const c of pilih) {
      tulis(`Menyimpan draf ${jadi + 1}/${pilih.length}…`);
      const { data: k, error } = await sb.from('karya').insert({ ...c.d.karya, dilaporkan_oleh: saya.id }).select('id').single();
      if (error) {
        c.ket = error.code === '23505' ? 'DOI ini sudah tercatat, mungkin di draf pribadi seorang dosen.' : 'Gagal: ' + error.message;
        galat.push(c); continue;
      }
      const { error: eP } = await sb.from('karya_penulis').insert({ karya_id: k.id, dosen_id: D.id,
        peran: c.d.penulis.peran, korespondensi: c.d.penulis.korespondensi, ditambahkan_sendiri: false });
      if (eP) { await sb.from('karya').delete().eq('id', k.id); c.ket = 'Gagal: ' + eP.message; galat.push(c); continue; }
      let ket = 'Tersimpan sebagai draf.';
      if (c.d.sitasi.length) {
        const { error: eS } = await sb.from('karya_sitasi').insert(c.d.sitasi.map(r => ({ karya_id: k.id, ...r })));
        if (eS) ket += ' Sitasi per tahun gagal disimpan: ' + eS.message;
      }
      jadi++; Object.assign(c, { boleh: false, pilih: false, ket });
    }
    gambar();
    tulis(`${jadi} draf tersimpan atas nama ${D.nama}.` + (galat.length ? ` ${galat.length} gagal; lihat kolom Keterangan.` : ''), galat.length ? 'err' : 'ok');
    await muatDraf();
  }

  // Draf impor semua admin (pelapor bukan penulis karyanya; aturan akses: patch-draf-impor-admin.sql), ditambah draf sendiri.
  // Tanpa dosen terpilih: semua dosen.
  async function muatDraf() {
    const box = $('gs_draf'), id = $('gs_dosen').value;
    const { data, error } = await sb.from('karya').select('id,judul,tahun,nama_terbitan,dilaporkan_oleh,karya_penulis(dosen_id)')
      .eq('status', 'draf').order('tahun', { ascending: false }).limit(1000);
    const xs = drafImpor(data, saya.id, id);
    const lain = [...new Set(xs.map(k => k.dilaporkan_oleh))].filter(x => x !== saya.id);
    const { data: ds } = lain.length ? await sb.from('dosen').select('id,nama').in('id', lain) : { data: [] };
    if (!box.isConnected || id !== $('gs_dosen').value) return;
    const nama = new Map([...pilihan, ...(ds || [])].map(d => [d.id, d.nama]));
    $('gs_jdraf').textContent = 'Draf hasil impor' + (xs.length ? ` (${xs.length})` : '');
    if (error || !xs.length) { box.className = 'kosong'; box.textContent = error?.message || (id ? 'Belum ada draf untuk dosen ini.' : 'Belum ada draf.'); return; }
    box.className = '';
    const oleh = k => k.dilaporkan_oleh === saya.id ? 'Anda' : nama.get(k.dilaporkan_oleh) || 'admin lain';
    box.innerHTML = `<p class="hint">Semua admin melihat daftar ini dan bisa melengkapi, mengajukan, atau menghapus drafnya.${
      id ? '' : ' Pilih dosen di atas untuk menyaring.'}</p>` + xs.map(k => `<div class="karya"><b>${esc(k.judul)}</b>
      <span>${esc(k.tahun)} · ${esc(k.nama_terbitan || 'tanpa nama terbitan')}</span>
      <span>Dosen: ${esc((k.karya_penulis || []).map(p => nama.get(p.dosen_id) || 'dosen nonaktif').join(', '))} · Diimpor oleh ${esc(oleh(k))}</span>
      <div class="aksi"><button type="button" class="btn sm" data-gs-ubah="${esc(k.id)}">Lengkapi &amp; ajukan</button>
      <button type="button" class="btn danger sm" data-gs-hapus="${esc(k.id)}">Hapus</button></div></div>`).join('');
    box.querySelectorAll('[data-gs-ubah]').forEach(b => { b.onclick = () => ubah(b.dataset.gsUbah); });
    box.querySelectorAll('[data-gs-hapus]').forEach(b => { b.onclick = async () => {
      const k = xs.find(x => x.id === b.dataset.gsHapus);
      if (!confirm(`Hapus draf "${k.judul}" (diimpor oleh ${oleh(k)})?`)) return;
      const { error: e } = await sb.from('karya').delete().eq('id', k.id);
      if (e) alert('Gagal menghapus: ' + e.message);
      muatDraf();
    }; });
  }

  $('gs_dosen').onchange = () => { DOSEN_PILIH = $('gs_dosen').value; $('gs_id').value = ''; calon = []; gambar(); tulis(''); muatDraf(); };
  muatDraf();
}
