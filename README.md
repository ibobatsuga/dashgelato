# Dashboard AI Agent (Versi Mandiri)

Dashboard pemantau pipeline AI S&M Agent dan AI F&B Agent Horison Emerald
Timoho: lead, penawaran, follow-up, laporan harian, dan referensi
promo/harga/event. Tampilan Sovereign CRM tema terang, mobile-first.

## Struktur

- `public/` — halaman statis (login + dashboard), `index.html`, `style.css`, `app.js`, `logo.svg`.
- `api/` — serverless functions Vercel: `login.js`, `logout.js`, `me.js`,
  `data.js`, `_sheets.js` (pembaca Google Sheets live).
- `data/snapshot.json` — snapshot data lead/laporan/referensi. **Tidak masuk
  GitHub** (repo ini publik, isinya data kontak lead); hanya ikut payload
  deploy Vercel sebagai file server-side dan hanya disajikan ke user yang
  sudah login lewat `/api/data`.
- `scripts/refresh-snapshot.mjs` — validasi snapshot sebelum deploy ulang.

## Login dan Role

Enam akun: lima akses penuh dan satu akun member Horisoners. Password tidak
disimpan di kode/repo; server hanya memegang hash+salt lewat environment
variable `ACCOUNTS_JSON` di proyek Vercel, sesi cookie httpOnly bertanda
tangan `SESSION_SECRET`. Akun member melihat WhatsApp/Instagram tersensor
`****` di bagian akhir dan email tersensor nama akunnya (`****@gmail.com`),
disensor di server.

## Memperbarui Data

Data dibaca **live dari Google Sheets** AI S&M Agent dan AI F&B Agent
(folder Drive EVAN - DIGITAL SALES dan FREYA - F&B SALES) oleh
`/api/data` di server Vercel:

- Konfigurasi Sheet (ID + gid tab) hanya ada di environment variable
  `SHEETS_JSON` proyek Vercel. ID tidak boleh masuk repo publik ini:
  Sheet-nya link-readable, jadi ID di kode = kontak lead terbuka untuk
  siapa pun yang membaca repo.
- Server cache 60 detik; tombol **Perbarui Data** mengambil data terbaru
  saat itu juga; halaman auto-refresh tiap 2 menit.
- Bila Sheet tidak terjangkau, dashboard memakai `data/snapshot.json`
  terakhir (fallback, tidak pernah kosong). Snapshot diperbarui manual
  sesekali: hasil baca live ditulis ulang ke `data/snapshot.json`,
  validasi `node scripts/refresh-snapshot.mjs`, deploy ulang menyertakan
  file itu (jangan commit ke GitHub).
- Catatan keamanan: jalur live ini bergantung pada sharing link Sheet.
  Bila sharing diperketat, ganti ke service account Google (share Sheet
  ke email service account, simpan key hanya di env Vercel).

## Keterbatasan

- Data live dari Google Sheets (cache server 60 detik); snapshot hanya
  fallback bila Sheet tidak terjangkau.
- Menu Instruksi menyimpan instruksi di perangkat (localStorage) saja.
  Penerusan instruksi ke AI S&M Agent dan AI F&B Agent tetap lewat
  Dashboard AI Agent di Muse.
- Promo yang Periode Berakhirnya sudah lewat otomatis tidak ditampilkan.
