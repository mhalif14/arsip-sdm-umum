# SDM & UMUM — Arsip Dokumen

Website arsip dokumen dengan dua kategori: **SDM** dan **Pengadaan**.
Fitur: login, unggah dokumen, cari (judul/nomor/keterangan/nama file), filter kategori & tahun, buka/unduh, hapus.
Stack: HTML/CSS/JS statis + Supabase (Auth, Database, Storage) + Vercel.

## 1. Siapkan Supabase
1. Buat project di https://supabase.com.
2. **SQL Editor** → tempel isi `supabase.sql` → Run (membuat tabel `dokumen`, bucket privat `dokumen`, dan kebijakan RLS).
3. **Authentication → Providers → Email**: matikan *Allow new users to sign up* agar hanya orang yang Anda daftarkan yang bisa masuk.
4. **Authentication → Users → Add user**: buat akun untuk tiap staf (email + kata sandi).
5. **Project Settings → API**: salin *Project URL* dan *anon public key* ke `config.js`.

## 2. Coba lokal
```bash
npx serve .
```

## 3. Deploy ke Vercel
```bash
npm i -g vercel
vercel        # ikuti petunjuk, framework: Other, tanpa build command
vercel --prod
```
Atau push folder ini ke GitHub lalu *Import Project* di vercel.com (Framework Preset: Other, kosongkan Build Command, Output Directory `.`).

## Catatan keamanan
- Semua pengguna yang login saat ini bisa melihat, menambah, dan menghapus semua dokumen. Jika perlu peran berbeda (mis. hanya admin yang boleh menghapus), ubah policy di `supabase.sql`.
- File disimpan di bucket privat; tautan buka/unduh berupa signed URL yang kedaluwarsa dalam 2 menit.
- Batas ukuran file mengikuti pengaturan Storage Supabase (default 50 MB di paket gratis).
