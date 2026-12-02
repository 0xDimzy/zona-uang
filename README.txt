README — Lapak Kini
===================

Lapak Kini adalah direktori lapak berbasis postingan: feed jual/cari, filter,
toko, profil, favorit, akun, dan pesan langsung (DM) di dalam situs.

Aplikasi ini sekarang berjalan sebagai server:
- Frontend statis (HTML/CSS/JS) dilayani Express.
- Akun, sesi, favorit, lapak, toko, dan DM disimpan di PostgreSQL.
- TIDAK ADA data lapak contoh di dalam kode. Katalog dibaca dari database;
  jika tabelnya kosong, feed menampilkan keadaan kosong.
- Desain: editorial gading/tinta/hijau tua/bata. Bukan tema situs referensi.


1. ISI FOLDER
-------------
index.html                 Kerangka halaman, sheet, lightbox, navigasi
css/style.css              Tema editorial, komponen, layout responsif
js/config.js               Nama situs, paginasi, prefix localStorage
js/data.js                 Kategori + penampung katalog dari API
js/app.js                  State, router, render, event, API, DM
manifest.webmanifest       Manifest PWA
icons/                     Ikon SVG
server.js                  Express: auth, katalog, favorit, DM, static file
package.json               Dependency server (express, pg)
Dockerfile                 Image produksi Node 22
.dockerignore              File yang tidak ikut image
scripts/reset-db.js        Perintah untuk menghapus semua tabel


2. CARA MENJALANKAN
-------------------
Prasyarat: Node.js 22+ dan PostgreSQL (contoh: Supabase).

1. npm install
2. Set connection string database Supabase:
   DATABASE_URL="postgresql://postgres.[ref]:[password]@[host]:[port]/postgres?sslmode=require"
3. npm start
4. Buka http://localhost:8080

Cara mengambil connection string di Supabase:
1. Buka project Supabase, lalu Settings -> Database.
2. Di bagian Connection string, pilih tab URI.
3. Gunakan koneksi Pooler (Session pooler atau Transaction pooler) untuk server
   yang berjalan di Cloud Run/VPS, karena koneksi langsung bisa IPv6-only.
4. Salin URI lengkap, ganti [YOUR-PASSWORD] dengan password database, dan
   pastikan ada ?sslmode=require. Kalau password mengandung karakter khusus,
   URL-encode dulu (misalnya @ menjadi %40).
5. Tempel sebagai nilai DATABASE_URL.

Catatan Supabase:
- Server memakai SSL otomatis untuk host supabase atau URL dengan sslmode=require.
- Project gratis Supabase bisa pause setelah lama tidak dipakai. Buka dashboard
  Supabase untuk mengaktifkannya lagi kalau koneksi tiba-tiba gagal.
- Jangan memakai service_role key di frontend. Aplikasi ini hanya memakai
  connection string PostgreSQL di server.

Dengan Docker:
1. docker build -t lapak-kini .
2. docker run -p 8080:8080 -e DATABASE_URL="postgresql://..." lapak-kini

Tanpa DATABASE_URL, halaman dan landing tetap tampil, tetapi login, katalog,
dan DM akan menjawab 503.


3. RESET / BERSIHKAN DATA
-------------------------
Skema database memiliki versi. Saat versi naik, server menghapus tabel lama
sekali dan membuat tabel baru yang kosong.

Reset manual (menghapus akun, lapak, toko, favorit, sesi, dan DM):
   DATABASE_URL="postgresql://..." npm run reset

Di Docker:
   docker run --rm -e DATABASE_URL="postgresql://..." lapak-kini npm run reset

Setelah reset, jalankan server lagi. Tabel dibuat ulang dalam keadaan kosong.
Data lokal browser juga diabaikan karena prefix localStorage dinaikkan ke
"lapakkini.v2.".

PERINGATAN: reset tidak bisa dibatalkan. Backup dulu jika sudah ada data asli.


4. RUTE
-------
#/                     Landing page / halaman utama
#/beranda              Feed lapak
#/landing              Alias landing
#/profil               Pencarian profil
#/profil/handle        Profil akun
#/toko                 Daftar toko
#/toko/handle          Halaman toko
Alamat lain menampilkan halaman 404 dengan tautan kembali ke direktori.


5. FITUR
--------
- Landing di root, feed di #/beranda.
- Pencarian judul, isi, handle, nama toko, dan kategori.
- Filter kategori, tipe jual/cari, foto, terkurasi, favorit, brand, harga,
  dan urutan. Angka hasil mengikuti filter aktif.
- Kartu lapak: avatar, nama, handle, waktu, harga, media, badge, hitungan,
  simpan favorit, profil, dan DM.
- Muat lebih banyak: 12 item per halaman, batas 1000.
- Swipe Deck dengan pointer events.
- Toko: daftar toko, halaman toko, lapak/postingan/testimoni, kontak.
- Profil: pencarian handle, skeleton, statistik, tab hashtag.
- Akun: klaim handle, masuk, keluar. PIN di-hash di server.
- Favorit: tersimpan di akun dan disinkronkan ke database.
- DM: tombol DM membuka percakapan di dalam situs, bukan ke X. Pesan
  memerlukan login dan tersimpan di tabel messages.
- Header sticky, bottom nav, safe-area, target sentuh, reduced motion.
- Data lapak yang tampil berasal dari database, bukan generator di browser.


6. DATABASE & AKUN
------------------
Tabel:
- meta       versi skema
- users      id, handle unik, name, pin_hash (scrypt), created_at
- sessions   token_hash, user_id, expires_at, created_at
- favorites  user_id, post_id, created_at
- stores     handle, name, bio, location, cat, verified, siap_order, is_baru,
             website, wa_link, hue, followers, following, created_at
- posts      id, handle, kind, cat, title, body, price, brand, images,
             curated, url, reply_count, repost_count, like_count, created_at
- messages   id, from_handle, to_handle, body, created_at

Alur login:
1. Klaim Handle mengirim POST /api/auth/register.
2. Masuk mengirim POST /api/auth/login.
3. Server membuat token sesi, menyimpan hash-nya, dan mengirim cookie
   lk_session (HttpOnly, SameSite=Lax, 30 hari, Secure di HTTPS).
4. Frontend memanggil GET /api/auth/me saat dibuka.
5. Favorit lokal yang sudah ada digabung ke akun lewat /api/favorites/bulk.

Endpoint:
GET    /api/health
GET    /api/catalog
POST   /api/auth/register   { handle, pin, name? }
POST   /api/auth/login      { handle, pin }
POST   /api/auth/logout
GET    /api/auth/me
GET    /api/favorites
POST   /api/favorites       { postId }
DELETE /api/favorites/:postId
POST   /api/favorites/bulk  { postIds: [] }
GET    /api/messages/:handle
POST   /api/messages        { to, body }

Catatan keamanan:
- PIN di-hash scrypt + salt acak, bukan teks biasa.
- Cookie sesi HttpOnly.
- DM hanya bisa dibaca pengirim dan penerima yang login.
- Belum ada rate limit, verifikasi email, atau reset PIN. Untuk produksi,
  tambahkan rate limit dan pemulihan akun.
- Jangan menaruh DATABASE_URL di js/config.js atau file frontend.


7. MENGISI DATA LAPAK
---------------------
Katalog dibaca dari tabel stores dan posts. Setelah reset, isi dengan data
asli (lewat admin/SQL/API internal). Contoh bentuk data:

INSERT INTO stores (handle, name, bio, location, cat, hue)
VALUES ('namatoko', 'Nama Toko', 'Deskripsi singkat.', 'Jakarta', 'desain', 20);

INSERT INTO posts (id, handle, kind, cat, title, body, price)
VALUES ('post-1', 'namatoko', 'jual', 'desain', 'Judul lapak',
        'Isi lapak...', 50000);

Nilai kind: 'jual' atau 'cari'. Nilai cat: app-premium, top-up, desain,
sosmed, jastip, gaming, jasa-rekber. Kolom images berisi JSON array:
[{"h1":20,"h2":60,"label":"Foto produk"}].

Kalau memakai API resmi, buat endpoint server yang menulis ke tabel ini,
bukan memanggil API langsung dari browser dengan token rahasia.


8. MEMBUNGKUS KE APLIKASI ANDROID
--------------------------------
Login, katalog, dan DM memerlukan server. Untuk Android, arahkan WebView ke
alamat server (https), bukan file:// lokal.

A. Capacitor
   1. npm install @capacitor/cli @capacitor/core
   2. npx cap init "Lapak Kini" id.contoh.lapakkini --web-dir=www
   3. Salin file frontend ke www/.
   4. Atur server.url ke alamat deploy agar cookie dan API bekerja.
   5. npx cap add android && npx cap sync android
   6. Build APK/AAB dari Android Studio.
   7. Gunakan PNG 1024x1024 dari icons/icon.svg untuk ikon raster.

B. WebView murni
   1. Muat alamat server di WebView, bukan file lokal.
   2. Aktifkan JavaScript, DOM storage, dan cookie.
   3. Buka tautan eksternal lewat Intent.
   4. Tangani tombol back dengan webView.canGoBack().


9. CATATAN TEKNIS
-----------------
- Target sentuh minimal 44px, safe-area inset, layout desktop maksimal 480px
  untuk aplikasi dan 1180px untuk landing.
- Tidak bergantung pada hover.
- Tidak memakai window.open untuk fitur utama.
- Prefers-reduced-motion dihormati.
- localStorage hanya untuk filter, favorit lokal, dan cache sesi; prefix
  "lapakkini.v2.". Akun dan data utama ada di PostgreSQL.
- File yang dihasilkan tidak boleh diedit langsung; ubah sumbernya.
