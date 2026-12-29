// site/impor-scholar.js and Code.gs scholar_profil: one Google Scholar profile page per admin click (owner 2026-12-29).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { idScholar, bacaProfil, pecahTerbitan, jenisTerbitan, entriDari, drafEntri, namaMirip, pasangImporScholar } from '../../site/impor-scholar.js';

const baris = (judul, penulis, terbit, tahun, sitasi, k) => `<tr class="gsc_a_tr"><td class="gsc_a_t"><a href="/citations?view_op=view_citation&amp;hl=en&amp;user=AbCdEfGhIjKl&amp;citation_for_view=AbCdEfGhIjKl:${k}" class="gsc_a_at">${judul}</a><div class="gs_gray">${penulis}</div><div class="gs_gray">${terbit}<span class="gs_oph">${tahun ? ', ' + tahun : ''}</span></div></td><td class="gsc_a_c"><a href="x" class="gsc_a_ac gs_ibl">${sitasi}</a></td><td class="gsc_a_y"><span class="gsc_a_h gsc_a_hc gs_ibl">${tahun}</span></td></tr>`;
const HTML = `<div id="gsc_prf_in">Budi Contoh</div><table><tbody id="gsc_a_b">${
  baris('Banjir &amp; tanah: uji &#8220;A&#8221;', 'B Contoh, A Lain', 'Jurnal Contoh 12 (3), 45-56', '2025', '7', 'u5HHmVD_uO8C')}${
  baris('Makalah dua', 'A Lain, B Contoh, …', 'IOP Conference Series: Earth and Environmental Science 1089 (1), 012034', '2024', '', 'k2')}${
  baris('Tanpa tahun', 'B Contoh', '', '', '', 'k3')}</tbody></table>`;

test('profile ID from an address or as is', () => {
  assert.equal(idScholar('https://scholar.google.com/citations?hl=id&user=AbCdEfGhIjKl&view_op=list_works'), 'AbCdEfGhIjKl');
  assert.equal(idScholar(' Ab-dEf_hIjKl '), 'Ab-dEf_hIjKl');
  for (const x of ['', 'Budi Contoh', 'https://contoh.ac.id', 'https://scholar.google.com/citations?user=pendek']) assert.equal(idScholar(x), '');
});

test('profile page to rows; other pages give null', () => {
  const p = bacaProfil(HTML);
  assert.equal(p.nama, 'Budi Contoh'); assert.equal(p.id, 'AbCdEfGhIjKl'); assert.equal(p.baris.length, 3);
  assert.deepEqual(p.baris[0], { judul: 'Banjir & tanah: uji “A”', penulis: 'B Contoh, A Lain', terbitan: 'Jurnal Contoh 12 (3), 45-56',
    tahun: 2025, sitasi: 7, url: 'https://scholar.google.com/citations?view_op=view_citation&user=AbCdEfGhIjKl&citation_for_view=AbCdEfGhIjKl:u5HHmVD_uO8C' });
  assert.equal(p.baris[1].sitasi, 0); assert.equal(p.baris[2].tahun, null);
  assert.equal(bacaProfil('<html>Please show you are not a robot</html>'), null);
});

test('venue text split into name, volume, number, pages', () => {
  const f = s => Object.values(pecahTerbitan(s)).join('|');
  assert.equal(f('Nature 521 (7553), 436-44'), 'Nature|521|7553|436-44');
  assert.equal(f('E3S Web of Conferences 480, 03002'), 'E3S Web of Conferences|480||03002');
  assert.equal(f('International Conference on Machine Learning, 9213-9223'), 'International Conference on Machine Learning|||9213-9223');
  assert.equal(f('Prosiding Seminar Nasional 2020'), 'Prosiding Seminar Nasional 2020|||');
  assert.equal(f('Proceedings of the Conference on Natural Language …'), 'Proceedings of the Conference on Natural Language|||');
});

test('publication type is guessed; non-publications are not ticked', () => {
  assert.equal(jenisTerbitan('Jurnal Teknik 2 (1), 3').bib, 'article');
  assert.equal(jenisTerbitan('Prosiding Seminar Nasional').bib, 'inproceedings');
  for (const t of ['', 'US Patent 11,829,882', 'arXiv preprint arXiv:2301.00001', 'Tesis Magister Universitas Contoh'])
    assert.equal(jenisTerbitan(t).bib, 'misc', t);
});

test('patent numbers stay whole; profile name must resemble the lecturer', () => {
  assert.equal(entriDari({ judul: 'x', penulis: 'B Contoh', terbitan: 'US Patent 11,829,882', tahun: 2025 }).journal, 'US Patent 11,829,882');
  assert.equal(namaMirip('Budi S. Contoh', 'Dr. Eng. Budi Santoso, M.T.'), true);
  assert.equal(namaMirip('Prof. Siti Lain', 'Prof. Budi Santoso'), false);
});

test('draft is for the chosen lecturer, without DOI when OpenAlex has no match', () => {
  const [a, b] = bacaProfil(HTML).baris.map(entriDari), o = { dosen: { nama: 'Dr. Budi Contoh, M.T.', orcid: null }, hariIni: '2026-12-29' };
  const d = drafEntri(a, null, o);
  assert.equal(d.karya.status, 'draf'); assert.equal(d.karya.jenis, 'jurnal'); assert.equal(d.karya.doi, null);
  assert.equal(d.karya.volume, '12'); assert.equal(d.karya.nomor, '3'); assert.equal(d.karya.halaman, '45–56');
  assert.match(d.karya.url, /^https:\/\/scholar\.google\.com\//);
  assert.equal(d.penulis.peran, 'penulis_pertama'); assert.equal(drafEntri(b, null, o).penulis.peran, 'anggota');
  const w = { id: 'https://openalex.org/W1', doi: 'https://doi.org/10.1234/ABC', title: a.title, publication_year: 2025, type: 'article', counts_by_year: [] };
  const e = drafEntri(a, w, o);
  assert.equal(e.karya.doi, '10.1234/abc'); assert.equal(e.penulis.peran, 'penulis_pertama');
});

function gs(kode, isi) {
  const panggil = [];
  const c = { UrlFetchApp: { fetch: (u, o) => { panggil.push([u, o]); return { getResponseCode: () => kode, getContentText: () => isi }; } } };
  vm.createContext(c);
  vm.runInContext(readFileSync(new URL('../../apps-script/Code.gs', import.meta.url), 'utf8'), c);
  return { panggil, jalan: (peran, id) => c.scholarProfil_({ peran }, { id }) };
}

test('Code.gs: admin only, one permitted request, no retry when Google refuses', () => {
  const ok = gs(200, HTML), r = ok.jalan('admin', 'AbCdEfGhIjKl');
  assert.equal(r.ok, true); assert.equal(ok.panggil.length, 1);
  assert.match(ok.panggil[0][0], /^https:\/\/scholar\.google\.com\/citations\?user=AbCdEfGhIjKl&/);
  assert.doesNotMatch(ok.panggil[0][0], /cstart/);
  assert.equal(bacaProfil(r.html).baris.length, 3);
  assert.throws(() => ok.jalan('dosen', 'AbCdEfGhIjKl'), /khusus peran admin/);
  assert.throws(() => ok.jalan('admin', 'x&cstart=100'), /tidak sah/);
  assert.equal(ok.panggil.length, 1);
  for (const [k, isi] of [[429, ''], [403, ''], [200, 'unusual traffic']]) {
    const t = gs(k, isi);
    assert.throws(() => t.jalan('admin', 'AbCdEfGhIjKl'), /menolak/); assert.equal(t.panggil.length, 1);
  }
});

test('empty lecturer list: the panel says so and links to Kelola dosen', () => {
  const panel = dosen => {
    const el = { value: '' }, wadah = { innerHTML: '', querySelector: () => el };
    pasangImporScholar(wadah, { sb: null, saya: { id: 'a', nama: 'Admin', dtps: false }, dosen, ubah() {} });
    return wadah.innerHTML;
  };
  assert.match(panel([]), /Belum ada dosen yang bisa dipilih[\s\S]*kelola-dosen\.html/);
  assert.doesNotMatch(panel([{ id: 'b', nama: 'Budi' }]), /Belum ada dosen yang bisa dipilih/);
});
