/* =========================================================
   js/config.js — konfigurasi situs Zona Uang
   Ubah nilai di sini tanpa menyentuh logika aplikasi.
   ========================================================= */
window.ZCONF = {
  siteName: 'Zona Uang',
  tagline: 'Direktori lapak',
  description: 'Lapak, jasa, dan jastip dari komunitas — dalam satu feed.',

  /* Nomor WhatsApp contoh (FIKSI, bukan nomor nyata). */
  whatsapp: {
    display: '0800-0000-0000',
    link: 'https://wa.me/6280000000000'
  },

  /* Paginasi feed — sengaja pendek agar tidak perlu scroll panjang */
  pageSize: 12,
  maxItems: 1000,

  /* Interval simulasi lapak baru (milidetik) */
  newBannerInterval: 22000,

  /* Basis URL DM */
  dmBaseUrl: 'https://x.com/messages/compose?recipient=',

  /* Handle demo untuk halaman profil kosong */
  demoHandle: 'zonauang',

  /* Prefix kunci localStorage */
  storagePrefix: 'zonauang.v1.'
};
