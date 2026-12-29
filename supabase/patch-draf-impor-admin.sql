-- =====================================================================
--  Draf hasil impor terbuka bagi semua admin (pemilik 2026-12-29)
--
--  Draf yang diimpor admin untuk dosen lain (Karya > Impor Google Scholar) bisa dilihat, diubah, diajukan, dan dihapus oleh
--  semua admin, bukan hanya admin yang mengimpornya.
--    draf_wakil(k uuid) -> true bila karya itu draf yang pelapornya BUKAN salah satu penulisnya.
--  Draf yang dibuat dosen untuk karyanya sendiri tetap hanya terlihat oleh pelapor dan penulisnya.
--  Aman dijalankan ulang.
-- =====================================================================

create or replace function public.draf_wakil(k uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.karya x where x.id = k and x.status = 'draf'
      and exists (select 1 from public.karya_penulis p where p.karya_id = x.id)
      and not exists (select 1 from public.karya_penulis p where p.karya_id = x.id and p.dosen_id = x.dilaporkan_oleh))
$$;
revoke all on function public.draf_wakil(uuid) from public, anon;
grant execute on function public.draf_wakil(uuid) to authenticated, service_role;

alter policy karya_admin on public.karya
  using ((select public.is_admin()) and (status <> 'draf' or dilaporkan_oleh = (select public.me()) or public.draf_wakil(id)));

create or replace function public.ajukan_karya(k uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  r public.karya;
begin
  select * into r from public.karya where id = k;
  if not found then raise exception 'Karya tidak ditemukan.'; end if;
  if r.status <> 'draf' then raise exception 'Hanya draf yang bisa diajukan.'; end if;
  if not (r.dilaporkan_oleh = public.me() or public.penulis_karya(k) or (public.is_admin() and public.draf_wakil(k))) then
    raise exception 'Hanya penulis karya ini yang bisa mengajukannya.';
  end if;
  if r.tingkat is null then raise exception 'Lengkapi tingkat karya sebelum diajukan.'; end if;
  update public.karya set status = 'diajukan', catatan = null where id = k;
end $$;
