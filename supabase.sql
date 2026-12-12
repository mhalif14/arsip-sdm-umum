-- Jalankan SELURUH isi file ini di Supabase > SQL Editor > New query > Run

-- 1. Tabel dokumen
create table if not exists public.dokumen (
  id uuid primary key default gen_random_uuid(),
  bagian text not null check (bagian in ('SDM','Pengadaan')),
  judul text not null,
  nomor text,
  kategori text,
  tahun int,
  keterangan text,
  file_path text not null,
  file_name text not null,
  created_by uuid references auth.users(id) default auth.uid(),
  created_at timestamptz default now()
);
create index if not exists dokumen_bagian_idx on public.dokumen (bagian, created_at desc);

-- 2. Keamanan (RLS): hanya user yang sudah login
alter table public.dokumen enable row level security;
create policy "login boleh lihat"   on public.dokumen for select to authenticated using (true);
create policy "login boleh tambah"  on public.dokumen for insert to authenticated with check (true);
create policy "login boleh hapus"   on public.dokumen for delete to authenticated using (true);

-- 3. Bucket penyimpanan file (privat)
insert into storage.buckets (id, name, public, file_size_limit)
values ('arsip', 'arsip', false, 20971520)
on conflict (id) do nothing;

create policy "arsip lihat"  on storage.objects for select to authenticated using (bucket_id = 'arsip');
create policy "arsip upload" on storage.objects for insert to authenticated with check (bucket_id = 'arsip');
create policy "arsip hapus"  on storage.objects for delete to authenticated using (bucket_id = 'arsip');

-- 4. Hak akses tabel (wajib di Supabase versi baru)
grant usage on schema public to authenticated;
grant select, insert, delete on table public.dokumen to authenticated;

-- 5. Izin edit dokumen (untuk tombol Edit)
grant update on table public.dokumen to authenticated;
create policy "login boleh ubah" on public.dokumen for update to authenticated using (true) with check (true);
