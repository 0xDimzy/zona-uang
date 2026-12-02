/* =========================================================
   js/config.js — konfigurasi situs Lapak Kini
   Ubah nilai di sini tanpa menyentuh logika aplikasi.
   ========================================================= */
window.ZCONF = {
  siteName: 'Lapak Kini',
  tagline: 'Direktori lapak harian',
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
  demoHandle: 'lapakkini',

  /* Prefix kunci localStorage */
  storagePrefix: 'lapakkini.v1.'
};
