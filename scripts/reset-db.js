/* =========================================================
   scripts/reset-db.js — menghapus semua tabel Lapak Kini.
   Jalankan: npm run reset
   PERINGATAN: akun, lapak, pesan, dan favorit akan hilang.
   ========================================================= */
'use strict';

const { Pool } = require('pg');

const DATABASE_URL = process.env.DATABASE_URL || '';

if (!DATABASE_URL) {
  console.error('DATABASE_URL belum diisi. Set dulu, lalu jalankan npm run reset.');
  process.exit(1);
}

const pool = new Pool({
  connectionString: DATABASE_URL,
  connectionTimeoutMillis: 10000,
  ssl: /supabase|sslmode=require/i.test(DATABASE_URL)
    ? { rejectUnauthorized: false }
    : false
});

(async () => {
  try {
    await pool.query('DROP TABLE IF EXISTS messages, posts, stores, favorites, sessions, users, meta CASCADE');
    console.log('Semua tabel Lapak Kini sudah dihapus. Database bersih.');
    console.log('Jalankan server lagi untuk membuat tabel kosong versi terbaru.');
  } catch (err) {
    console.error('Gagal mereset database:', err.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
})();
