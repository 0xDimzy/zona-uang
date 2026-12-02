/* =========================================================
   server.js — Lapak Kini
   Express + PostgreSQL: akun, sesi, favorit, katalog lapak,
   dan pesan langsung (DM) di dalam situs.
   ========================================================= */
'use strict';

const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { Pool } = require('pg');

/* Versi skema. Mengubah angka ini menghapus akun, sesi, dan favorit
   lama satu kali (reset), lalu membuat tabel baru. */
const SCHEMA_VERSION = '2';
const DB_DOWN = 'Database belum tersambung. Isi DATABASE_URL lalu jalankan ulang server.';

const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

const PORT = process.env.PORT || 8080;
const DATABASE_URL = process.env.DATABASE_URL || '';
const COOKIE_NAME = 'lk_session';
const SESSION_DAYS = 30;

const CATEGORY_LABELS = {
  'app-premium': 'App Premium',
  'top-up': 'Top-up',
  desain: 'Desain',
  sosmed: 'Sosmed',
  jastip: 'Jastip',
  gaming: 'Gaming',
  'jasa-rekber': 'Jasa & Rekber'
};

const pool = DATABASE_URL
  ? new Pool({
      connectionString: DATABASE_URL,
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
      ssl: /supabase|sslmode=require/i.test(DATABASE_URL)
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

const SCHEMA_SQL = `
CREATE TABLE users (
  id BIGSERIAL PRIMARY KEY,
  handle TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX sessions_user_idx ON sessions (user_id);
CREATE INDEX sessions_expiry_idx ON sessions (expires_at);

CREATE TABLE favorites (
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  post_id TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, post_id)
);

CREATE TABLE stores (
  handle TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  cat TEXT NOT NULL DEFAULT 'jastip',
  verified BOOLEAN NOT NULL DEFAULT false,
  siap_order BOOLEAN NOT NULL DEFAULT false,
  is_baru BOOLEAN NOT NULL DEFAULT true,
  website TEXT NOT NULL DEFAULT '',
  wa_link TEXT NOT NULL DEFAULT '',
  hue INT NOT NULL DEFAULT 32,
  followers INT NOT NULL DEFAULT 0,
  following INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  handle TEXT NOT NULL REFERENCES stores(handle) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'jual' CHECK (kind IN ('jual', 'cari')),
  cat TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  price INT,
  brand TEXT NOT NULL DEFAULT '',
  images JSONB NOT NULL DEFAULT '[]'::jsonb,
  curated BOOLEAN NOT NULL DEFAULT false,
  url TEXT NOT NULL DEFAULT '',
  reply_count INT NOT NULL DEFAULT 0,
  repost_count INT NOT NULL DEFAULT 0,
  like_count INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX posts_created_idx ON posts (created_at DESC);

CREATE TABLE messages (
  id BIGSERIAL PRIMARY KEY,
  from_handle TEXT NOT NULL REFERENCES stores(handle) ON DELETE CASCADE,
  to_handle TEXT NOT NULL REFERENCES stores(handle) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX messages_pair_idx ON messages (from_handle, to_handle, created_at);
`;

async function withTx(work) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

async function initDb() {
  if (!pool) {
    console.warn('[db] DATABASE_URL belum diisi. Login dan katalog dinonaktifkan sampai database tersambung.');
    return;
  }

  await withTx(async (client) => {
    await client.query('CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)');
    const current = await client.query("SELECT value FROM meta WHERE key = 'schema'");
    const version = current.rows[0] ? current.rows[0].value : '';

    if (version !== SCHEMA_VERSION) {
      await client.query('DROP TABLE IF EXISTS messages, posts, stores, favorites, sessions, users CASCADE');
      await client.query(SCHEMA_SQL);
      await client.query(
        "INSERT INTO meta (key, value) VALUES ('schema', $1) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value",
        [SCHEMA_VERSION]
      );
      console.log('[db] skema v' + SCHEMA_VERSION + ' dibuat ulang; data lama dikosongkan.');
    }
  });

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

function hueFor(handle) {
  return parseInt(sha256(handle).slice(0, 4), 16) % 360;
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

function minutesSince(date) {
  return Math.max(0, Math.round((Date.now() - new Date(date).getTime()) / 60000));
}

async function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await pool.query(
    "INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, now() + interval '" + SESSION_DAYS + " days')",
    [sha256(token), userId]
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

function mapStore(r) {
  return {
    handle: r.handle,
    name: r.name,
    bio: r.bio,
    location: r.location,
    cat: r.cat,
    catLabel: CATEGORY_LABELS[r.cat] || r.cat,
    verified: r.verified,
    siapOrder: r.siap_order,
    isBaru: r.is_baru,
    website: r.website,
    wa: { display: '', link: r.wa_link },
    hue: r.hue,
    followers: r.followers,
    following: r.following,
    joined: r.created_at ? new Date(r.created_at).toISOString().slice(0, 10) : ''
  };
}

function mapPost(r) {
  return {
    id: r.id,
    handle: r.handle,
    name: r.name,
    verified: r.verified,
    hue: r.hue,
    cat: r.cat,
    catLabel: CATEGORY_LABELS[r.cat] || r.cat,
    kind: r.kind,
    title: r.title,
    body: r.body,
    price: r.price === null ? null : Number(r.price),
    brandName: r.brand,
    images: Array.isArray(r.images) ? r.images : [],
    curated: r.curated,
    url: r.url,
    minutesAgo: minutesSince(r.created_at),
    counts: { reply: r.reply_count, repost: r.repost_count, like: r.like_count }
  };
}

/* ---------------- API: kesehatan ---------------- */
app.get('/api/health', (req, res) => {
  res.json({ ok: true, database: dbReady && !!pool });
});

/* ---------------- API: akun ---------------- */
app.post('/api/auth/register', async (req, res) => {
  if (!pool || !dbReady) { return failure(res, 503, DB_DOWN); }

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
    const user = await withTx(async (client) => {
      const result = await client.query(
        'INSERT INTO users (handle, name, pin_hash) VALUES ($1, $2, $3) RETURNING id, handle, name',
        [handle, name, hashPin(pin)]
      );
      await client.query(
        'INSERT INTO stores (handle, name, hue) VALUES ($1, $2, $3) ON CONFLICT (handle) DO NOTHING',
        [handle, name, hueFor(handle)]
      );
      return result.rows[0];
    });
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
  if (!pool || !dbReady) { return failure(res, 503, DB_DOWN); }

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
  if (!pool || !dbReady) { return failure(res, 503, DB_DOWN); }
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

/* ---------------- API: favorit ---------------- */
app.get('/api/favorites', async (req, res) => {
  if (!pool || !dbReady) { return failure(res, 503, DB_DOWN); }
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
  if (!pool || !dbReady) { return failure(res, 503, DB_DOWN); }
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
  if (!pool || !dbReady) { return failure(res, 503, DB_DOWN); }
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
  if (!pool || !dbReady) { return failure(res, 503, DB_DOWN); }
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

/* ---------------- API: katalog (dari database) ---------------- */
app.get('/api/catalog', async (req, res) => {
  if (!pool || !dbReady) { return failure(res, 503, DB_DOWN); }
  try {
    const stores = await pool.query(
      'SELECT handle, name, bio, location, cat, verified, siap_order, is_baru, website, wa_link, hue, followers, following, created_at ' +
      'FROM stores ORDER BY created_at DESC, handle'
    );
    const posts = await pool.query(
      'SELECT p.id, p.handle, p.kind, p.cat, p.title, p.body, p.price, p.brand, p.images, p.curated, p.url, ' +
      'p.reply_count, p.repost_count, p.like_count, p.created_at, s.name, s.verified, s.hue ' +
      'FROM posts p JOIN stores s ON s.handle = p.handle ORDER BY p.created_at DESC LIMIT 1000'
    );
    res.json({
      stores: stores.rows.map(mapStore),
      posts: posts.rows.map(mapPost)
    });
  } catch (err) {
    console.error('[catalog]', err.message);
    failure(res, 500, 'Gagal memuat data lapak.');
  }
});

/* ---------------- API: pesan langsung (DM) ---------------- */
app.get('/api/messages/:handle', async (req, res) => {
  if (!pool || !dbReady) { return failure(res, 503, DB_DOWN); }
  try {
    const user = await currentUser(req);
    if (!user) { return failure(res, 401, 'Masuk dulu untuk membaca pesan.'); }

    const other = normalizeHandle(req.params.handle);
    if (!other || other.length > 40 || other === user.handle) {
      return failure(res, 400, 'Penerima tidak valid.');
    }

    const exists = await pool.query('SELECT 1 FROM stores WHERE handle = $1', [other]);
    if (!exists.rows[0]) { return failure(res, 404, 'Penerima tidak ditemukan.'); }

    const rows = await pool.query(
      'SELECT id, from_handle, to_handle, body, created_at FROM messages ' +
      'WHERE (from_handle = $1 AND to_handle = $2) OR (from_handle = $2 AND to_handle = $1) ' +
      'ORDER BY created_at DESC, id DESC LIMIT 100',
      [user.handle, other]
    );

    res.json({
      messages: rows.rows.reverse().map((r) => ({
        id: String(r.id),
        from: r.from_handle,
        to: r.to_handle,
        body: r.body,
        minutesAgo: minutesSince(r.created_at)
      }))
    });
  } catch (err) {
    console.error('[messages:get]', err.message);
    failure(res, 500, 'Gagal memuat pesan.');
  }
});

app.post('/api/messages', async (req, res) => {
  if (!pool || !dbReady) { return failure(res, 503, DB_DOWN); }
  try {
    const user = await currentUser(req);
    if (!user) { return failure(res, 401, 'Masuk dulu untuk mengirim pesan.'); }

    const to = normalizeHandle(req.body && req.body.to);
    const body = String((req.body && req.body.body) || '').trim();

    if (!to || to.length > 40 || to === user.handle) {
      return failure(res, 400, 'Penerima tidak valid.');
    }
    if (!body) { return failure(res, 400, 'Pesan tidak boleh kosong.'); }
    if (body.length > 1000) { return failure(res, 400, 'Pesan maksimal 1000 karakter.'); }

    const exists = await pool.query('SELECT 1 FROM stores WHERE handle = $1', [to]);
    if (!exists.rows[0]) { return failure(res, 404, 'Penerima tidak ditemukan.'); }

    await pool.query('INSERT INTO messages (from_handle, to_handle, body) VALUES ($1, $2, $3)', [user.handle, to, body]);
    res.status(201).json({ ok: true });
  } catch (err) {
    console.error('[messages:post]', err.message);
    failure(res, 500, 'Pesan gagal dikirim.');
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
  if (err && err.type === 'entity.parse.failed') {
    return failure(res, 400, 'Data permintaan tidak valid.');
  }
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
