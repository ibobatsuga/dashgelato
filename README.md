# Dashboard AI Agent (Versi Mandiri)

Dashboard pemantau pipeline AI S&M Agent dan AI F&B Agent Horison Emerald
Timoho: lead, penawaran, follow-up, laporan harian, dan referensi
promo/harga/event. Tampilan Sovereign CRM tema terang, mobile-first.

## Struktur

- `public/` — halaman statis (login + dashboard), `index.html`, `style.css`, `app.js`, `logo.svg`.
- `api/` — serverless functions Vercel: `login.js`, `logout.js`, `me.js`, `data.js`.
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

Data dibaca dari Google Sheets AI S&M Agent dan AI F&B Agent. Versi mandiri
ini tidak terhubung langsung ke Google Sheets, jadi refresh bersifat manual:

1. Minta Muse membaca ulang kedua folder Sheet dan menulis
   `data/snapshot.json` baru (skema: `updatedAt`, `leads`, `reports`,
   `reference`), atau ekspor Sheet dan susun JSON dengan skema yang sama.
2. Jalankan `node scripts/refresh-snapshot.mjs` untuk memvalidasi.
3. Deploy ulang ke Vercel (payload menyertakan `data/snapshot.json`;
   jangan commit file itu ke GitHub).

## Keterbatasan

- Refresh data manual seperti di atas; tidak ada refresh otomatis harian.
- Menu Instruksi menyimpan instruksi di perangkat (localStorage) saja.
  Penerusan instruksi ke AI S&M Agent dan AI F&B Agent tetap lewat
  Dashboard AI Agent di Muse.
- Promo yang Periode Berakhirnya sudah lewat otomatis tidak ditampilkan.
