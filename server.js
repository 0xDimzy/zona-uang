/* =========================================================
   server.js — Lapak Kini
   Express + PostgreSQL: akun pengguna, sesi login, favorit.
   ========================================================= */
'use strict';

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { Pool } = require('pg');

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

const PORT = process.env.PORT || 8080;
const DATABASE_URL = process.env.DATABASE_URL || '';
const COOKIE_NAME = 'zu_session';
const SESSION_DAYS = 30;

const pool = DATABASE_URL
  ? new Pool({
      connectionString: DATABASE_URL,
      max: 5,
      idleTimeoutMillis: 30000,
      ssl: /neon\.tech|supabase|sslmode=require/i.test(DATABASE_URL)
        ? { rejectUnauthorized: false }
        : false
    })
  : null;

let dbReady = false;

if (pool) {
  pool.on('error', (err) => {
    console.error('[db] pool error:', err.message);
  });
}

async function initDb() {
  if (!pool) {
    console.warn('[db] DATABASE_URL belum diisi. Login dinonaktifkan sampai database tersambung.');
    return;
  }

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id BIGSERIAL PRIMARY KEY,
      handle TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      pin_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TIMESTAMPTZ NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS favorites (
      user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (user_id, post_id)
    )
  `);

  await pool.query('CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id)');
  await pool.query('CREATE INDEX IF NOT EXISTS sessions_expiry_idx ON sessions (expires_at)');

  dbReady = true;
  console.log('[db] skema siap.');
}

/* ---------------- Util ---------------- */
function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

function normalizeHandle(value) {
  return String(value || '').trim().replace(/^@+/, '').toLowerCase();
}

function validHandle(handle) {
  return /^[a-z0-9_]{2,15}$/.test(handle);
}

function validPin(pin) {
  return /^\d{4,12}$/.test(String(pin || ''));
}

function hashPin(pin) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pin), salt, 64).toString('hex');
  return 'scrypt:' + salt + ':' + hash;
}

function verifyPin(pin, stored) {
  try {
    const parts = String(stored || '').split(':');
    if (parts.length !== 3 || parts[0] !== 'scrypt') { return false; }
    const expected = Buffer.from(parts[2], 'hex');
    const actual = crypto.scryptSync(String(pin), parts[1], 64);
    return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
  } catch (err) {
    return false;
  }
}

function parseCookies(req) {
  const raw = req.headers.cookie || '';
  const out = {};
  raw.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx === -1) { return; }
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) { out[key] = decodeURIComponent(val); }
  });
  return out;
}

function isSecure(req) {
  return req.secure || req.headers['x-forwarded-proto'] === 'https';
}

function setSessionCookie(req, res, token) {
  const maxAge = SESSION_DAYS * 24 * 60 * 60;
  const secure = isSecure(req) ? '; Secure' : '';
  res.setHeader('Set-Cookie', COOKIE_NAME + '=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + maxAge + secure);
}

function clearSessionCookie(req, res) {
  const secure = isSecure(req) ? '; Secure' : '';
  res.setHeader('Set-Cookie', COOKIE_NAME + '=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' + secure);
}

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = sha256(token);
  await pool.query(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '" + SESSION_DAYS + " days')",
    [tokenHash, userId]
  );
  await pool.query('DELETE FROM sessions WHERE expires_at < now()');
  return token;
}

async function currentUser(req) {
  if (!pool || !dbReady) { return null; }
  const token = parseCookies(req)[COOKIE_NAME];
  if (!token) { return null; }
  const result = await pool.query(
    'SELECT u.id, u.handle, u.name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > now()',
    [sha256(token)]
  );
  return result.rows[0] || null;
}

async function userFavorites(userId) {
  const result = await pool.query('SELECT post_id FROM favorites WHERE user_id = $1 ORDER BY created_at DESC', [userId]);
  return result.rows.map((row) => row.post_id);
}

function authPayload(user, favorites) {
  return {
    user: { handle: user.handle, name: user.name },
    favorites: favorites || []
  };
}

function failure(res, status, message) {
  return res.status(status).json({ error: message });
}

/* ---------------- API ---------------- */
app.get('/api/health', (req, res) => {
  res.json({ ok: true, database: dbReady && !!pool });
});

app.post('/api/auth/register', async (req, res) => {
  if (!pool || !dbReady) {
    return failure(res, 503, 'Database belum tersambung. Isi DATABASE_URL lalu jalankan ulang server.');
  }

  const handle = normalizeHandle(req.body && req.body.handle);
  const pin = String((req.body && req.body.pin) || '').trim();
  let name = String((req.body && req.body.name) || '').trim().slice(0, 80);

  if (!validHandle(handle)) {
    return failure(res, 400, 'Handle hanya huruf, angka, dan garis bawah (2-15 karakter).');
  }
  if (!validPin(pin)) {
    return failure(res, 400, 'PIN minimal 4 digit angka.');
  }
  if (!name) { name = handle; }

  try {
    const result = await pool.query(
      'INSERT INTO users (handle, name, pin_hash) VALUES ($1, $2, $3) RETURNING id, handle, name',
      [handle, name, hashPin(pin)]
    );
    const user = result.rows[0];
    const token = await createSession(user.id);
    setSessionCookie(req, res, token);
    res.status(201).json(authPayload(user, []));
  } catch (err) {
    if (err.code === '23505') {
      return failure(res, 409, 'Handle @' + handle + ' sudah dipakai. Coba handle lain atau masuk.');
    }
    console.error('[register]', err.message);
    failure(res, 500, 'Gagal membuat akun. Coba lagi.');
  }
});

app.post('/api/auth/login', async (req, res) => {
  if (!pool || !dbReady) {
    return failure(res, 503, 'Database belum tersambung. Isi DATABASE_URL lalu jalankan ulang server.');
  }

  const handle = normalizeHandle(req.body && req.body.handle);
  const pin = String((req.body && req.body.pin) || '').trim();

  if (!validHandle(handle) || !validPin(pin)) {
    return failure(res, 400, 'Handle atau PIN tidak valid.');
  }

  try {
    const result = await pool.query('SELECT id, handle, name, pin_hash FROM users WHERE handle = $1', [handle]);
    const user = result.rows[0];
    if (!user || !verifyPin(pin, user.pin_hash)) {
      return failure(res, 401, 'Handle atau PIN salah.');
    }
    const token = await createSession(user.id);
    setSessionCookie(req, res, token);
    const favorites = await userFavorites(user.id);
    res.json(authPayload(user, favorites));
  } catch (err) {
    console.error('[login]', err.message);
    failure(res, 500, 'Gagal masuk. Coba lagi.');
  }
});

app.get('/api/auth/me', async (req, res) => {
  if (!pool || !dbReady) {
    return failure(res, 503, 'Database belum tersambung.');
  }
  try {
    const user = await currentUser(req);
    if (!user) {
      clearSessionCookie(req, res);
      return failure(res, 401, 'Belum masuk.');
    }
    const favorites = await userFavorites(user.id);
    res.json(authPayload(user, favorites));
  } catch (err) {
    console.error('[me]', err.message);
    failure(res, 500, 'Gagal memeriksa sesi.');
  }
});

app.post('/api/auth/logout', async (req, res) => {
  try {
    if (pool && dbReady) {
      const token = parseCookies(req)[COOKIE_NAME];
      if (token) {
        await pool.query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
      }
    }
  } catch (err) {
    console.error('[logout]', err.message);
  }
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

app.get('/api/favorites', async (req, res) => {
  if (!pool || !dbReady) { return failure(res, 503, 'Database belum tersambung.'); }
  try {
    const user = await currentUser(req);
    if (!user) { return failure(res, 401, 'Belum masuk.'); }
    res.json({ favorites: await userFavorites(user.id) });
  } catch (err) {
    console.error('[favorites:get]', err.message);
    failure(res, 500, 'Gagal memuat favorit.');
  }
});

app.post('/api/favorites', async (req, res) => {
  if (!pool || !dbReady) { return failure(res, 503, 'Database belum tersambung.'); }
  try {
    const user = await currentUser(req);
    if (!user) { return failure(res, 401, 'Belum masuk.'); }
    const postId = String((req.body && req.body.postId) || '').trim().slice(0, 120);
    if (!postId) { return failure(res, 400, 'postId wajib diisi.'); }
    await pool.query('INSERT INTO favorites (user_id, post_id) VALUES ($1, $2) ON CONFLICT DO NOTHING', [user.id, postId]);
    res.status(201).json({ ok: true });
  } catch (err) {
    console.error('[favorites:post]', err.message);
    failure(res, 500, 'Gagal menyimpan favorit.');
  }
});

app.post('/api/favorites/bulk', async (req, res) => {
  if (!pool || !dbReady) { return failure(res, 503, 'Database belum tersambung.'); }
  try {
    const user = await currentUser(req);
    if (!user) { return failure(res, 401, 'Belum masuk.'); }
    const ids = Array.isArray(req.body && req.body.postIds) ? req.body.postIds : [];
    const clean = ids
      .filter((id) => typeof id === 'string' && id.trim())
      .map((id) => id.trim().slice(0, 120))
      .slice(0, 1000);
    if (!clean.length) { return res.json({ ok: true, added: 0 }); }
    await pool.query(
      'INSERT INTO favorites (user_id, post_id) SELECT $1, unnest($2::text[]) ON CONFLICT DO NOTHING',
      [user.id, clean]
    );
    res.json({ ok: true, added: clean.length });
  } catch (err) {
    console.error('[favorites:bulk]', err.message);
    failure(res, 500, 'Gagal menyinkronkan favorit.');
  }
});

app.delete('/api/favorites/:postId', async (req, res) => {
  if (!pool || !dbReady) { return failure(res, 503, 'Database belum tersambung.'); }
  try {
    const user = await currentUser(req);
    if (!user) { return failure(res, 401, 'Belum masuk.'); }
    await pool.query('DELETE FROM favorites WHERE user_id = $1 AND post_id = $2', [user.id, req.params.postId]);
    res.json({ ok: true });
  } catch (err) {
    console.error('[favorites:delete]', err.message);
    failure(res, 500, 'Gagal menghapus favorit.');
  }
});

app.use('/api', (req, res) => failure(res, 404, 'Endpoint tidak ditemukan.'));

/* ---------------- File statis ---------------- */
const root = __dirname;
app.get('/', (req, res) => res.sendFile(path.join(root, 'index.html')));
app.get('/index.html', (req, res) => res.sendFile(path.join(root, 'index.html')));
app.get('/manifest.webmanifest', (req, res) => res.sendFile(path.join(root, 'manifest.webmanifest')));
app.use('/css', express.static(path.join(root, 'css'), { maxAge: '1h' }));
app.use('/js', express.static(path.join(root, 'js'), { maxAge: '1h' }));
app.use('/icons', express.static(path.join(root, 'icons'), { maxAge: '1d' }));

app.use((req, res) => {
  res.status(404).type('text/plain; charset=utf-8').send('Halaman tidak ditemukan.');
});

app.use((err, req, res, next) => {
  console.error('[server]', err && err.message);
  if (res.headersSent) { return next(err); }
  res.status(500).json({ error: 'Terjadi kesalahan server.' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log('[server] Lapak Kini berjalan di port ' + PORT);
});

initDb().catch((err) => {
  console.error('[db] gagal menyiapkan skema:', err.message);
});
