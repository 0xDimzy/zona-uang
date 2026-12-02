/* =========================================================
   js/data.js — data contoh DETERMINISTIK untuk Lapak Kini.
   Semua nama, handle, nomor, dan isi postingan di file ini
   adalah FIKSI. Tidak ada data dari situs mana pun.
   Generator memakai PRNG ber-seed tetap, jadi isinya selalu
   sama setiap kali halaman dibuka.
   ========================================================= */
(function (global) {
  'use strict';

  /* ---------------- PRNG deterministik ---------------- */
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), 1 | t);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const rnd = mulberry32(20240917);
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const int = (min, max) => min + Math.floor(rnd() * (max - min + 1));
  const chance = (p) => rnd() < p;

  /* ---------------- Kategori ---------------- */
  const CATEGORIES = [
    { id: 'app-premium', label: 'App Premium', letter: 'AP', hue: 268 },
    { id: 'top-up', label: 'Top-up', letter: 'TU', hue: 32 },
    { id: 'desain', label: 'Desain', letter: 'DS', hue: 320 },
    { id: 'sosmed', label: 'Sosmed', letter: 'SM', hue: 200 },
    { id: 'jastip', label: 'Jastip', letter: 'JS', hue: 152 },
    { id: 'gaming', label: 'Gaming', letter: 'GM', hue: 12 },
    { id: 'jasa-rekber', label: 'Jasa & Rekber', letter: 'JR', hue: 44 }
  ];

  const CAT_BY_ID = {};
  CATEGORIES.forEach((c) => { CAT_BY_ID[c.id] = c; });

  /* ---------------- Layanan & brand populer (fiktif) ---------------- */
  const BRANDS = [
    { id: 'nusa-topup', name: 'Nusa Top-up', letter: 'N', hue: 32 },
    { id: 'kirim-cepat', name: 'Kirim Cepat', letter: 'K', hue: 200 },
    { id: 'grafik-studio', name: 'Grafik Studio', letter: 'G', hue: 320 },
    { id: 'lapak-digital', name: 'Lapak Digital', letter: 'L', hue: 268 },
    { id: 'game-hub', name: 'Game Hub', letter: 'H', hue: 12 },
    { id: 'jastip-nusantara', name: 'Jastip Nusantara', letter: 'J', hue: 152 },
    { id: 'rekber-amanah', name: 'Rekber Amanah', letter: 'R', hue: 44 },
    { id: 'konten-kita', name: 'Konten Kita', letter: 'D', hue: 190 }
  ];

  /* ---------------- Kosakata ---------------- */
  const STORE_A = ['Lapak', 'Kios', 'Warung', 'Studio', 'Jastip', 'Depot', 'Bursa', 'Rumah', 'Toko', 'Pondok', 'Kedai', 'Balai', 'Gubuk', 'Arena', 'Kanca'];
  const STORE_B = ['Nusa', 'Senja', 'Kopi', 'Digital', 'Kreatif', 'Malam', 'Cahaya', 'Rempah', 'Piksel', 'Awan', 'Gunung', 'Laut', 'Hujan', 'Bambu', 'Kertas', 'Bintang'];

  const CITIES = ['Jakarta', 'Bandung', 'Surabaya', 'Yogyakarta', 'Medan', 'Makassar', 'Semarang', 'Denpasar', 'Balikpapan', 'Malang', 'Solo', 'Palembang'];

  const CONTENT = {
    'app-premium': {
      tag: 'apppremium',
      titles: [
        'Bantuan aktivasi langganan aplikasi',
        'Setup akun aplikasi premium (akun sendiri)',
        'Bantuan pembayaran invoice langganan',
        'Konsultasi paket langganan tahunan',
        'Jasa pindah data antar aplikasi',
        'Pendampingan verifikasi akun aplikasi',
        'Bantuan pengaturan keluarga di aplikasi',
        'Jasa migrasi email dan kontak'
      ],
      details: [
        'Proses 1x24 jam, dibantu sampai berhasil',
        'Invoice resmi dari penyedia layanan',
        'Tanpa berbagi kata sandi, akun tetap milikmu',
        'Pembayaran lewat kanal resmi penyedia',
        'Garansi pendampingan 7 hari',
        'Bisa dicicil per bulan sesuai paket',
        'Termasuk panduan pemakaian singkat',
        'Harga menyesuaikan paket yang dipilih'
      ]
    },
    'top-up': {
      tag: 'topup',
      titles: [
        'Top-up saldo e-wallet',
        'Top-up diamond game favoritmu',
        'Top-up voucher game digital',
        'Top-up kuota dan paket data',
        'Top-up saldo dompet digital',
        'Top-up voucher streaming resmi',
        'Top-up saldo untuk langganan bulanan',
        'Top-up token listrik prabayar'
      ],
      details: [
        'Saldo masuk rata-rata 1-3 menit',
        'Proses lewat aplikasi resmi penyedia',
        'Nominal mulai dari 10rb',
        'Bisa nominal berapa saja di rentang ini',
        'Struk dan bukti transaksi dikirim setelah selesai',
        'Layanan aktif 07.00-23.00 WIB',
        'Antrian cepat, admin siaga',
        'Bisa pesan banyak untuk satu kali proses'
      ]
    },
    desain: {
      tag: 'desainer',
      titles: [
        'Jasa desain feed Instagram',
        'Desain logo plus panduan warna',
        'Maskot karakter untuk UMKM',
        'Banner promosi marketplace',
        'Desain kemasan produk rumahan',
        'Edit foto produk untuk katalog',
        'Desain sertifikat dan piagam',
        'Redesign menu kafe jadi cantik'
      ],
      details: [
        'Termasuk 3 revisi gratis',
        'File akhir AI, PDF, dan PNG transparan',
        'Proses 2 hari kerja setelah brief',
        'Konsep disesuaikan dengan brand kamu',
        'Sertakan moodboard sebelum mulai',
        'Bisa request warna dan tipografi',
        'Konsultasi singkat sebelum deal',
        'Harga per item, bukan per jam'
      ]
    },
    sosmed: {
      tag: 'sosmed',
      titles: [
        'Jasa kelola konten social media',
        'Edit video reels 30 detik',
        'Copywriting caption dan hashtag',
        'Jasa admin posting harian',
        'Riset konten kompetitor',
        'Jadwal konten satu bulan penuh',
        'Desain carousel edukasi',
        'Jasa moderasi komentar'
      ],
      details: [
        'Paket 12 konten per bulan',
        'Konsultasi rutin via DM',
        'Revisi 2 kali per konten',
        'Termasuk riset hashtag relevan',
        'Semua file editable dikirim setelah selesai',
        'Laporan performa tiap minggu',
        'Bisa mulai tanpa kontrak panjang',
        'Cocok untuk brand yang baru mulai'
      ]
    },
    jastip: {
      tag: 'jastip',
      titles: [
        'Jastip oleh-oleh luar kota',
        'Jastip tiket acara komunitas',
        'Jastip merchandise komunitas',
        'Jastip buku dari toko resmi',
        'Jastip perlengkapan hobi',
        'Titip beli barang toko langsung',
        'Jastip produk lokal langka',
        'Jastip peralatan sekolah'
      ],
      details: [
        'Titip poin, bayar sesuai nota asli',
        'Tutup order 3 hari sebelum berangkat',
        'Biaya jastip 10 persen dari harga barang',
        'Packing aman dan ada bukti foto',
        'Pengiriman dari kota asal ke seluruh Indonesia',
        'Bisa video call saat membeli',
        'Kelebihan uang selalu dikembalikan',
        'Barang dicek dulu sebelum dikirim'
      ]
    },
    gaming: {
      tag: 'gaming',
      titles: [
        'Jasa coaching game mobile',
        'Jasa mabar ranked bareng',
        'Jastip merchandise game',
        'Setup dan rekomendasi gear gaming',
        'Bikin turnamen kecil antar teman',
        'Jasa narator video gaming',
        'Custom intro video buat streamer',
        'Kelas singkat strategi permainan'
      ],
      details: [
        'Sesi 90 menit per pertemuan',
        'Coach berpengalaman dan sabar',
        'Slot malam jam 19.00-22.00',
        'Termasuk catatan evaluasi permainan',
        'Bisa satu lawan satu',
        'Peralatan lengkap di tempat',
        'Cocok untuk pemula',
        'Jadwal ditentukan bareng'
      ]
    },
    'jasa-rekber': {
      tag: 'rekber',
      titles: [
        'Jasa rekening bersama transaksi digital',
        'Jasa escrow jual beli barang',
        'Jasa cek reputasi penjual',
        'Pendampingan transaksi aman',
        'Jasa titip dana transaksi komunitas',
        'Jasa verifikasi akun penjual',
        'Pendampingan transaksi luar kota',
        'Jasa mediasi kalau ada sengketa'
      ],
      details: [
        'Fee 1,5 persen dari nilai transaksi',
        'Dana ditahan sampai barang diterima',
        'Syarat dan ketentuan ditulis jelas',
        'Admin siaga 08.00-22.00 WIB',
        'Laporan transaksi dikirim tiap hari',
        'Ada bukti serah terima digital',
        'Transaksi wajib disertai kesepakatan tertulis',
        'Bukan penyedia pinjaman, murni perantara'
      ]
    }
  };

  const PRICE_RANGE = {
    'app-premium': [15000, 250000],
    'top-up': [10000, 500000],
    desain: [25000, 750000],
    sosmed: [50000, 1200000],
    jastip: [15000, 400000],
    gaming: [20000, 300000],
    'jasa-rekber': [10000, 200000]
  };

  const IMG_LABEL = ['Contoh hasil', 'Detail produk', 'Proses order', 'Testimoni pembeli', 'Stok hari ini', 'Bukti pengiriman', 'Versi awal', 'Revisi akhir'];

  const BRIEF_JUAL = [
    'Stok dibuka sesuai jadwal, DM dulu biar rapi.',
    'Terima pesanan harian, sabar menunggu ya.',
    'Bisa request sesuai budget yang kamu pasang.',
    'Order via DM, rekber boleh dan disarankan.',
    'Respon cepat di jam kerja 09.00-21.00.',
    'Ada bonus kecil untuk pelanggan berulang.'
  ];
  const BRIEF_CARI = [
    'Budget sudah termasuk ongkir, mohon dibaca.',
    'Cari yang bisa rekber dan punya testimoni.',
    'Info via DM ya, nanti dibalas sore hari.',
    'Butuh yang bisa selesai minggu ini.',
    'Silakan quote post ini kalau ada yang cocok.'
  ];

  const TESTI_TEXT = [
    'Prosesnya cepat, adminnya ramah. Recommended.',
    'Sesuai deskripsi, dikerjakan sampai jadi.',
    'Komunikatif, revisi tidak dipersulit.',
    'Harga masuk akal untuk hasil yang rapi.',
    'Sudah repeat order dua kali, stabil.',
    'Dibantu sampai paham cara pakainya.',
    'Dikemas rapi, ada foto sebelum dikirim.',
    'Waktu selesai sesuai janji.'
  ];

  const BUYERS = ['@kak_nabila', '@dimas_m', '@yuniar_putri', '@andi_lokal', '@citra_ws', '@bayu_h', '@reni_k', '@fajar_aja', '@sinta_ni', '@galih_p'];

  /* ---------------- Util ---------------- */
  function slug(str) {
    return String(str).toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 18);
  }

  function displayNumber(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function fakeWhatsapp(i) {
    const tail = String(1000 + i * 7).padStart(4, '0');
    return {
      display: '0800-0000-' + tail,
      link: 'https://wa.me/628000' + String(10000 + i * 7)
    };
  }

  function fakeStatusUrl(handle, i) {
    return 'https://x.com/' + handle + '/status/' + (1800000000 + i) + String(100000 + ((i * 37) % 899999));
  }

  /* ---------------- Toko ---------------- */
  const STORES = [];

  // Akun resmi (bukan lapak, tidak ikut daftar toko)
  const OFFICIAL = {
    id: 's0',
    official: true,
    name: 'Lapak Kini',
    handle: 'lapakkini',
    cat: 'jastip',
    bio: 'Akun resmi direktori Lapak Kini. Info aturan, jadwal kurasi, dan pengumuman.',
    location: 'Jakarta',
    verified: true,
    siapOrder: false,
    isBaru: false,
    followers: 12840,
    following: 96,
    joined: '2023-04-11',
    hue: 32,
    wa: fakeWhatsapp(0),
    website: 'https://contoh.id/lapakkini',
    rating: 4.9
  };

  const catList = CATEGORIES.map((c) => c.id);

  for (let i = 0; i < 40; i++) {
    const idx = (i * 37) % 240;
    const a = STORE_A[idx % STORE_A.length];
    const b = STORE_B[Math.floor(idx / STORE_A.length)];
    const name = a + ' ' + b;
    let handle = slug(name);
    if (!handle) { handle = 'lapak' + i; }
    const cat = catList[(i * 3) % catList.length];
    const catLabel = CAT_BY_ID[cat].label;
    const city = CITIES[(i * 5) % CITIES.length];
    const wa = fakeWhatsapp(i + 1);

    STORES.push({
      id: 's' + (i + 1),
      official: false,
      name: name,
      handle: handle,
      cat: cat,
      catLabel: catLabel,
      bio: 'Lapak ' + catLabel.toLowerCase() + ' dari ' + city + '. Proses jelas, komunikasi terbuka, transaksi bisa lewat rekber.',
      location: city,
      verified: chance(0.55),
      siapOrder: chance(0.72),
      isBaru: chance(0.32),
      followers: int(120, 9800),
      following: int(30, 620),
      joined: '202' + int(1, 4) + '-0' + int(1, 9) + '-1' + int(0, 9),
      hue: CAT_BY_ID[cat].hue + int(-24, 24),
      wa: wa,
      website: 'https://contoh.id/lapak/' + handle,
      rating: 4 + Math.round(rnd() * 10) / 10
    });
  }

  /* ---------------- Postingan ---------------- */
  const POSTS = [];
  const STORE_HANDLES = STORES.map((s) => s.handle);

  function makeImages(cat, count, seed) {
    const out = [];
    for (let k = 0; k < count; k++) {
      out.push({
        h1: (CAT_BY_ID[cat].hue + seed * 23 + k * 57) % 360,
        h2: (CAT_BY_ID[cat].hue + seed * 23 + k * 57 + 42) % 360,
        label: IMG_LABEL[(seed + k * 3) % IMG_LABEL.length]
      });
    }
    return out;
  }

  function makeBody(cat, kind, title, detail, extra) {
    const c = CONTENT[cat];
    if (kind === 'cari') {
      return 'Cari ' + title.toLowerCase() + '. ' + detail + '. ' + pick(BRIEF_CARI) + ' #lapakkini #lapakbaru #' + c.tag;
    }
    return detail + '. ' + extra + '. ' + pick(BRIEF_JUAL) + ' #lapakkini #' + c.tag;
  }

  function makePost(i, store, opts) {
    const cat = store.cat;
    const c = CONTENT[cat];
    const kind = opts && opts.kind ? opts.kind : (chance(0.82) ? 'jual' : 'cari');
    const title = pick(c.titles);
    const detail = pick(c.details);
    const extra = pick(c.details.filter((d) => d !== detail)) || detail;
    const range = PRICE_RANGE[cat];
    const hasPrice = opts && 'price' in opts ? opts.price !== null : chance(0.76);
    const price = hasPrice
      ? (opts && typeof opts.price === 'number' ? opts.price : Math.round(int(range[0], range[1]) / 500) * 500)
      : null;
    const imgCount = chance(0.4) ? 0 : int(1, 4);
    const body = makeBody(cat, kind, title, detail, extra);
    const brand = pick(BRANDS);
    const minutesAgo = opts && typeof opts.minutesAgo === 'number' ? opts.minutesAgo : 0;

    return {
      id: 'p' + i,
      num: i,
      storeId: store.id,
      name: store.name,
      handle: store.handle,
      verified: store.verified,
      hue: store.hue,
      cat: cat,
      catLabel: CAT_BY_ID[cat].label,
      brand: brand.id,
      brandName: brand.name,
      kind: kind,
      title: title,
      body: body,
      price: price,
      images: makeImages(cat, imgCount, i),
      curated: chance(0.3),
      minutesAgo: minutesAgo,
      counts: {
        reply: int(0, 64),
        repost: int(0, 38),
        like: int(2, 640)
      },
      url: fakeStatusUrl(store.handle, i)
    };
  }

  // Distribusi waktu: 45 sangat baru, 120 beberapa jam, sisanya sampai 40 hari
  let counter = 1;
  for (let i = 0; i < 320; i++) {
    const store = STORES[(i * 13) % STORES.length];
    let minutesAgo;
    if (i < 45) {
      minutesAgo = int(1, 75);
    } else if (i < 165) {
      minutesAgo = int(76, 1440);
    } else {
      minutesAgo = int(1441, 57600);
    }
    POSTS.push(makePost(counter++, store, { minutesAgo: minutesAgo }));
  }

  // Dua postingan pengumuman dari akun resmi
  POSTS.push(makePost(counter++, OFFICIAL, {
    minutesAgo: 12,
    kind: 'jual',
    price: null
  }));
  POSTS.push(makePost(counter++, OFFICIAL, {
    minutesAgo: 260,
    kind: 'jual',
    price: null
  }));

  POSTS.sort((a, b) => a.minutesAgo - b.minutesAgo);

  /* ---------------- Pengujian / testimoni ---------------- */
  function testimonialsFor(handle) {
    const n = 2 + (handle.length % 3);
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push({
        id: handle + '-t' + i,
        text: TESTI_TEXT[(handle.length + i * 3) % TESTI_TEXT.length],
        by: BUYERS[(handle.length + i * 2) % BUYERS.length],
        at: (3 + ((handle.length + i * 5) % 27)) + ' hari lalu',
        stars: 5 - (i % 2)
      });
    }
    return out;
  }

  /* ---------------- Lookup ---------------- */
  const HANDLE_MAP = {};
  STORES.forEach((s) => { HANDLE_MAP[s.handle] = s; });
  HANDLE_MAP[OFFICIAL.handle] = OFFICIAL;

  function storeByHandle(handle) {
    if (!handle) { return null; }
    return HANDLE_MAP[String(handle).replace(/^@/, '').toLowerCase()] || null;
  }

  function postsByHandle(handle) {
    const h = String(handle || '').replace(/^@/, '').toLowerCase();
    return POSTS.filter((p) => p.handle === h);
  }

  function storePostCount(handle) {
    return postsByHandle(handle).length;
  }

  /* ---------------- Ekspor ---------------- */
  global.ZDATA = {
    categories: CATEGORIES,
    catById: CAT_BY_ID,
    brands: BRANDS,
    stores: STORES,
    official: OFFICIAL,
    allProfiles: STORES.concat([OFFICIAL]),
    posts: POSTS,
    handles: STORE_HANDLES,
    storeByHandle: storeByHandle,
    postsByHandle: postsByHandle,
    storePostCount: storePostCount,
    testimonialsFor: testimonialsFor,
    displayNumber: displayNumber
  };
})(window);
