// site/impor-scholar.js: Google Scholar profile page saved by the admin -> drafts (owner 2026-12-29).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { idScholar, alamatProfil, bacaProfil, pecahTerbitan, jenisTerbitan, entriDari, drafEntri, namaMirip, pasangImporScholar, drafImpor } from '../../site/impor-scholar.js';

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

test('Buka profil: newest 100 first, no continuation pages; the site itself never requests Google Scholar', () => {
  assert.equal(alamatProfil('AbCdEfGhIjKl'), 'https://scholar.google.com/citations?user=AbCdEfGhIjKl&hl=en&sortby=pubdate&pagesize=100');
  const js = readFileSync(new URL('../../site/impor-scholar.js', import.meta.url), 'utf8');
  assert.doesNotMatch(js, /\bfetch\(|UPLOAD_URL|cstart/);
});

test('empty lecturer list: the panel says so and links to Kelola dosen', () => {
  const panel = dosen => {
    const el = { value: '' }, wadah = { innerHTML: '', querySelector: () => el };
    const kosong = { select: () => kosong, eq: () => kosong, order: () => kosong, limit: async () => ({ data: [], error: null }) };
    pasangImporScholar(wadah, { sb: { from: () => kosong }, saya: { id: 'a', nama: 'Admin', dtps: false }, dosen, ubah() {} });
    return wadah.innerHTML;
  };
  assert.match(panel([]), /Belum ada dosen yang bisa dipilih[\s\S]*kelola-dosen\.html/);
  assert.doesNotMatch(panel([{ id: 'b', nama: 'Budi' }]), /Belum ada dosen yang bisa dipilih/);
});

test('drafts shown to every admin: own and on-behalf ones, never a lecturer\'s own draft', () => {
  const k = (id, lapor, ...ps) => ({ id, dilaporkan_oleh: lapor, karya_penulis: ps.map(dosen_id => ({ dosen_id })) });
  const data = [k(1, 'adminA', 'd1'), k(2, 'adminB', 'd2'), k(3, 'd1', 'd1', 'adminA'), k(4, 'adminA', 'adminA'), k(5, 'adminB')];
  const ids = (...a) => drafImpor(data, ...a).map(x => x.id);
  assert.deepEqual(ids('adminA', ''), [1, 2, 4]); assert.deepEqual(ids('adminB', ''), [1, 2]);
  assert.deepEqual(ids('adminA', 'd2'), [2]); assert.deepEqual(drafImpor(null, 'x', ''), []);
});
