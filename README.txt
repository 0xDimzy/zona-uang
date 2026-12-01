README — Zona Uang (situs statis direktori lapak)
====================================================

Zona Uang adalah tiruan antarmuka direktori/feed lapak bergaya "marketplace dari
postingan". Gaya visualnya dibuat sendiri dengan tema "stiker kertas": kertas
bertitik, garis tinta tebal, bayangan keras tanpa blur, dan blok warna
pink/kuning/biru/orange/ungu. Tidak menyalin nama, logo, atau isi situs mana pun.
Konsep dan daftar fitur mengikuti permintaan pengguna dengan data fiktif.

Situs ini murni statis: tanpa build step, tanpa npm, tanpa server, tanpa
dependency eksternal, dan memakai path relatif. Semua data disimpan di
localStorage perangkat.


1. ISI FOLDER
-------------
index.html                 Kerangka halaman (header, main, sheet, lightbox, nav)
css/style.css              Seluruh tema, komponen, animasi, dan layout responsif
js/config.js               Konfigurasi: nama situs, tagline, WhatsApp contoh,
                           jumlah item per halaman, interval banner, base URL DM
js/data.js                 Data contoh + generator deterministik (40 toko, 322 post)
js/app.js                  State, router hash, render per halaman, dan semua event
manifest.webmanifest       Manifest PWA (start_url "./", display standalone)
icons/icon.svg             Ikon aplikasi (SVG)
icons/icon-maskable.svg    Ikon maskable untuk Android (SVG)


2. CARA MENJALANKAN
-------------------
- Buka index.html langsung di browser (klik dua kali). Semua fitur jalan dari
  file:// karena tidak ada fetch/modul ES.
- Untuk mencoba di ponsel: taruh folder ini di web server statis apa pun
  (GitHub Pages, Netlify, Cloudflare Pages, atau fitur preview aplikasi ini),
  lalu buka alamatnya. Hash routing (#/...) bekerja tanpa konfigurasi server.
- Tidak ada perintah instalasi yang perlu dijalankan.


3. RUTE
-------
#/                     Beranda (feed lapak)
#/landing              Halaman landing / penjelasan produk
#/profil               Pencarian profil
#/profil/handle        Profil akun
#/toko                 Daftar toko (40 lapak)
#/toko/handle          Halaman toko
Alamat lain akan menampilkan halaman "Halaman tidak ditemukan" dengan tautan
kembali ke beranda.


4. FITUR
--------
- Splash "Memuat…" singkat, lalu feed tampil.
- Header tetap (sticky) dengan logo, nama situs, tombol info, segarkan feed,
  dan Masuk. Tidak ada bar pencarian melayang yang muncul saat scroll.
- Kolom pencarian "Cari apa hari ini? …" dengan tombol hapus. Saat diketik
  muncul panel "Menampilkan N hasil" dan tombol "Reset Filter". Pencarian
  mencocokkan judul, isi, @handle, nama toko, dan kategori.
- Chip kategori dengan jumlah dinamis: Semua, App Premium, Top-up, Desain,
  Sosmed, Jastip, Gaming, Jasa & Rekber. Angka ikut berubah mengikuti pencarian
  dan filter aktif.
- Baris tipe: segmented Semua | Jual | Cari, ditambah tombol hati untuk
  menampilkan favorit. Foto dan Terkurasi ada di sheet Filter.
- Tombol Filter berada di kanan kolom pencarian (badge jumlah filter aktif).
- Header feed: titik hijau "N lapak · Baru saja" dan toggle Timeline / Swipe.
- Banner "Ada N lapak baru masuk · Lihat" muncul berkala (simulasi dari data
  lokal, tidak ada jaringan) dan tampil inline di atas daftar, bukan menutupi
  kartu. Menekan "Lihat" menambahkan lapak itu ke atas feed.
- Kartu postingan: avatar, nama, @handle, waktu relatif, pill harga Rp, isi teks
  dengan hashtag ungu dan @mention biru, media 1–4 gambar dengan tombol
  "Perbesar" (lightbox layar penuh, tutup dengan X atau Esc), badge kategori,
  hitungan balasan/repost/suka, serta tombol Simpan (hati), Profil, DM, dan X ↗.
- "Muat lebih banyak (N / total)": 12 item per halaman supaya daftar awal
  tidak terlalu panjang, batas 1000.
- Header tetap (sticky) dan tidak ada bar pencarian melayang, supaya kartu
  tidak tertutup lapisan menu saat halaman di-scroll.
- Navigasi bawah mengambang: Beranda, Profil, Toko, dan tombol Daftar (berubah
  menjadi Akun setelah masuk). Item aktif memakai latar pink.
- Swipe Deck: satu kartu besar dengan keterangan "Geser kiri lewati · kanan buka
  (i/N)" dan tombol "Lewati (N) →". Mendukung sentuhan dan mouse (pointer events).
- Sheet Filter: Kategori, Layanan & Brand populer (grid kartu berbadge huruf),
  Tipe & Kurasi, Rentang Harga (termasuk input Harga Min/Maks), Urutkan, dan
  footer lengket "Reset" + "Tampilkan N Lapak".
- Sheet login: tab Masuk / Klaim Handle, prefix @ pada handle, PIN minimal 4
  digit, "Lupa PIN?", tombol "Masuk Sekarang →" dan "Klaim & Daftar Lapak →",
  serta tombol Akun X / Google yang dinonaktifkan dengan keterangan
  "segera hadir".
- Tab Profil: pencarian handle + tombol Cek, skeleton loading, kartu profil
  (banner, avatar, bio, lokasi, statistik), tab "Tweet Terbaru N", "#zonauang",
  "#zonajajan", lalu daftar postingan.
- Tab Toko: kartu toko (avatar, verifikasi, badge Siap Order/Baru, chip kategori,
  jumlah lapak, bio, chip WhatsApp & website, tombol Profil / Salin handle / DM /
  Lihat Toko).
- Halaman toko: breadcrumb, Salin Link, badge, DM & WhatsApp, tab Lapak /
  Postingan / Testimoni, toolbar Segarkan dan chip Semua / #zonauang / #zonajajan.
- Footer: keterangan "alat independen untuk edukasi, tidak berafiliasi dengan X"
  dan peringatan keamanan transaksi (rekening bersama/escrow, waspada penipuan).
- Halaman landing (#/landing): hero dengan ilustrasi ponsel, marquee diagonal,
  bagian masalah, grid fitur, showcase, langkah pemakaian, harga, tentang,
  FAQ accordion, CTA akhir, dan footer berstripe. Dibuka lewat tombol "i" di
  header atau tautan "Tentang Zona Uang" di footer. Semua teksnya deskriptif,
  bukan klaim produk nyata.
- Tombol Semua / Jual / Cari menampilkan jumlah dan langsung menyorot pilihan
  yang aktif; Filter di header menghitung juga Favorit; harga min/maks yang
  dikosongkan tidak lagi menyisakan filter tak terlihat.


5. DATA YANG MASIH TIRUAN
-------------------------
Semua yang ada di js/data.js adalah contoh:
- 322 postingan dan 40 toko dibuat oleh generator ber-seed tetap (selalu sama).
- Nama toko, nama orang, handle, bio, lokasi, jumlah pengikut, testimoni, dan
  isi postingan seluruhnya fiktif.
- Nomor WhatsApp memakai format 0800-0000-xxxx yang tidak nyata.
- Website memakai domain contoh.id yang tidak nyata.
- URL postingan dibentuk dari handle dan ID angka fiktif
  (https://x.com/<handle>/status/<id>) sehingga tidak menuju postingan nyata.
- Statistik hitungan balasan/repost/suka adalah angka acak yang deterministik.
- "Lapak baru", waktu relatif, dan banner pembaruan adalah simulasi lokal.
- Login hanya demo lokal: PIN disimpan sebagai teks di localStorage, tanpa
  hashing, tanpa server, tanpa verifikasi ke X. Jangan dipakai untuk keperluan
  sungguhan.
- Gambar postingan bukan foto; media dirender sebagai gradasi CSS dengan label.
- Ikon aplikasi berupa SVG. Untuk Android sebaiknya buat PNG 192x192 dan
  512x512 dari icons/icon.svg.


6. MENGHUBUNGKAN DATA ASLI
--------------------------
Data asli memerlukan integrasi API resmi (misalnya X API dengan app dan token
milikmu sendiri, atau backend/BFF milikmu). Langkah umum:
1. Buat sumber data di server: endpoint yang mengembalikan daftar postingan dan
   toko dalam bentuk JSON.
2. Ubah js/data.js: ganti `posts` dan `stores` menjadi hasil pemanggilan
   `fetch()`, lalu buat ZDATA tetap tersedia sebelum js/app.js berjalan
   (misalnya loader async yang memanggil render setelah data siap).
3. Sesuaikan pemetaan field agar sama dengan objek yang dipakai app.js:
   post   → id, name, handle, verified, hue, cat, catLabel, brand, brandName,
            kind ('jual'|'cari'), title, body, price, images[{h1,h2,label}],
            curated, minutesAgo, counts{reply,repost,like}, url
   toko   → id, name, handle, cat, catLabel, bio, location, verified, siapOrder,
            isBaru, followers, following, joined, hue, wa{display,link},
            website, rating
4. Ganti `url` dengan tautan postingan yang sebenarnya, dan `dmBaseUrl` di
   js/config.js dengan alamat DM yang benar.
5. Simpan token/secret di server, jangan pernah di js/data.js atau js/config.js
   karena keduanya diunduh oleh browser.
6. Batas rate API, cache, dan paginasi sebaiknya ditangani di server, bukan di
   browser.
Selama langkah di atas belum dikerjakan, halaman tetap berjalan penuh dengan
data contoh.


7. MEMBUNGKUS KE APLIKASI ANDROID
---------------------------------
Ada dua cara umum. Keduanya memakai folder ini apa adanya; tidak ada build web.

A. Capacitor (disarankan)
   1. Di komputer: npm install @capacitor/cli @capacitor/core && npx cap init
      "Zona Uang" id.contoh.zonauang --web-dir=www
   2. Salin index.html, css/, js/, icons/, dan manifest.webmanifest ke folder www/
      (webDir yang dipilih pada langkah 1).
   3. npx cap add android
   4. npx cap sync android
   5. Buka folder android/ di Android Studio, lalu Build > Build APK/Bundle.
   6. Ikon & splash: pakai @capacitor/assets dengan PNG 1024x1024 yang dibuat
      dari icons/icon.svg agar Android punya ikon raster.
   7. Navigasi hash (#/...) aman di WebView. Tautan target="_blank" tetap
      dibuka di browser luar bila kamu memakai plugin browser, atau diabaikan
      WebView default.

B. Android Studio WebView murni
   1. Buat proyek "Empty Views Activity" di Android Studio.
   2. Salin folder ini ke app/src/main/assets/www/.
   3. Di MainActivity, muat "file:///android_asset/www/index.html" dengan
      WebSettings: setJavaScriptEnabled(true), setDomStorageEnabled(true)
      (wajib untuk localStorage), dan setAllowFileAccess(true).
   4. Tambahkan WebViewClient agar tautan eksternal (x.com, wa.me) dibuka lewat
      Intent ke browser/WhatsApp, bukan di dalam WebView.
   5. Tangani tombol back: bila webView.canGoBack() maka goBack(), selain itu
      keluar aplikasi.
   6. Izin INTERNET hanya perlu bila nanti kamu menyambungkan API.

Catatan Android: WebView memakai localStorage per aplikasi. Bila pengguna
menghapus data aplikasi, favorit, filter, dan sesi demo akan ikut terhapus.
Tidak ada Haptic API di WebView; efek haptic tidak dipakai di proyek ini.


8. CATATAN TEKNIS
-----------------
- Target sentuh minimal 44px, safe-area inset dipakai untuk iPhone, dan layout
  desktop dibatasi kolom maksimal 480px di tengah.
- Tidak bergantung pada hover: semua aksi punya tombol nyata.
- Tidak ada window.open untuk fitur utama; tautan luar memakai <a target="_blank"
  rel="noopener">.
- Prefers-reduced-motion dihormati.
- Semua kunci localStorage berawalan "zonauang.v1." dan bisa dihapus lewat
  pengaturan situs di browser.
