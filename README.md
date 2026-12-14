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
  `SHEETS_JSON` proyek Vercel. ID tidak masuk repo publik ini.
- Server cache 60 detik; tombol **Perbarui Data** mengambil data terbaru
  saat itu juga; halaman auto-refresh tiap 2 menit.
- Bila Sheet tidak terjangkau, dashboard memakai `data/snapshot.json`
  terakhir (fallback, tidak pernah kosong). Snapshot diperbarui manual
  sesekali: hasil baca live ditulis ulang ke `data/snapshot.json`,
  validasi `node scripts/refresh-snapshot.mjs`, deploy ulang menyertakan
  file itu (jangan commit ke GitHub).

## Service Account Khusus Dashboard

Dashboard bisa membaca Sheet lewat service account Google yang khusus
untuk dashboard ini, sebagai jalur bacanya sendiri. Sharing Sheet tidak
diubah: siapa yang sudah punya link tetap bisa membuka link itu seperti
sebelumnya. Kode sudah siap; begitu env var key terpasang di Vercel,
`/api/data` otomatis memakai Google Sheets API (scope
`spreadsheets.readonly` saja). Bila env var belum ada atau API gagal,
jalur baca yang sekarang tetap jalan sebagai fallback, dashboard tidak
mati.

Langkah memasangnya (sekali saja, sekitar 10 menit):

1. Buka [Google Cloud Console](https://console.cloud.google.com), buat
   atau pilih satu project untuk dashboard ini.
2. Aktifkan **Google Sheets API**: menu APIs & Services → Library →
   cari "Google Sheets API" → Enable.
3. Buat service account: APIs & Services → Credentials → Create
   Credentials → Service account. Beri nama, mis. `dashboard-ai-agent`.
   Tidak perlu memberi role project apa pun.
4. Buat key: buka service account itu → tab Keys → Add Key → Create new
   key → JSON. File key terunduh; simpan baik-baik, jangan dikirim lewat
   chat dan jangan masuk GitHub.
5. Catat email service account-nya (bentuknya
   `dashboard-ai-agent@<project>.iam.gserviceaccount.com`), lalu share
   folder Drive **EVAN - DIGITAL SALES** dan **FREYA - F&B SALES** ke
   email itu sebagai **Viewer**. Sharing yang sudah ada tidak diubah.
6. Pasang key sebagai environment variable di Vercel: proyek dashgelato
   → Settings → Environment Variables → nama
   `GOOGLE_SERVICE_ACCOUNT_JSON`, isi seluruh isi file key JSON (boleh
   apa adanya, boleh base64), environment Production. Lalu redeploy
   proyeknya supaya env var terbaca.
7. Verifikasi: buka dashboard, login, klik **Perbarui Data**. Angka lead
   dan label sinkronisasi terakhir harus tetap tampil seperti sebelumnya.
   Itu tandanya jalur service account sudah dipakai; sharing Sheet tetap
   apa adanya, tidak ada langkah lanjutan yang wajib.

Urutan aman: share folder ke email service account dulu, pasang env var,
redeploy, verifikasi dashboard tetap live. Selama key belum terpasang,
dashboard berjalan seperti sekarang.

## Keterbatasan

- Data live dari Google Sheets (cache server 60 detik); snapshot hanya
  fallback bila Sheet tidak terjangkau.
- Menu Instruksi menyimpan instruksi di perangkat (localStorage) saja.
  Penerusan instruksi ke AI S&M Agent dan AI F&B Agent tetap lewat
  Dashboard AI Agent di Muse.
- Promo yang Periode Berakhirnya sudah lewat otomatis tidak ditampilkan.
