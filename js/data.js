/* =========================================================
   js/data.js — kategori tetap dan penampung katalog.
   Lapak, toko, dan brand TIDAK dibuat di sini. Semuanya dimuat
   dari database lewat GET /api/catalog (lihat js/app.js).
   ========================================================= */
(function (global) {
  'use strict';

  /* Kategori adalah taksonomi aplikasi, bukan data contoh. */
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

  const catalog = { stores: [], posts: [], brands: [], loaded: false };

  function slug(str) {
    return String(str || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
  }

  function normalizeHandle(h) {
    return String(h || '').replace(/^@/, '').toLowerCase();
  }

  function normStore(s) {
    return {
      id: s.handle,
      official: false,
      name: s.name,
      handle: s.handle,
      cat: s.cat,
      catLabel: CAT_BY_ID[s.cat] ? CAT_BY_ID[s.cat].label : (s.catLabel || s.cat),
      bio: s.bio || '',
      location: s.location || '',
      verified: !!s.verified,
      siapOrder: !!s.siapOrder,
      isBaru: !!s.isBaru,
      followers: s.followers || 0,
      following: s.following || 0,
      joined: s.joined || '',
      hue: typeof s.hue === 'number' ? s.hue : 32,
      wa: { display: '', link: (s.wa && s.wa.link) || '' },
      website: s.website || '',
      rating: 0
    };
  }

  function normPost(p) {
    const brandName = p.brandName || '';
    return {
      id: p.id,
      num: 0,
      storeId: p.handle,
      name: p.name,
      handle: p.handle,
      verified: !!p.verified,
      hue: typeof p.hue === 'number' ? p.hue : 32,
      cat: p.cat,
      catLabel: CAT_BY_ID[p.cat] ? CAT_BY_ID[p.cat].label : (p.catLabel || p.cat),
      brand: slug(brandName),
      brandName: brandName,
      kind: p.kind === 'cari' ? 'cari' : 'jual',
      title: p.title,
      body: p.body,
      price: p.price === null || p.price === undefined ? null : Number(p.price),
      images: Array.isArray(p.images) ? p.images : [],
      curated: !!p.curated,
      minutesAgo: p.minutesAgo || 0,
      counts: p.counts || { reply: 0, repost: 0, like: 0 },
      url: p.url || ''
    };
  }

  function buildBrands(posts) {
    const map = {};
    posts.forEach((p) => {
      if (p.brand && !map[p.brand]) {
        map[p.brand] = {
          id: p.brand,
          name: p.brandName,
          letter: (p.brandName || '?').charAt(0).toUpperCase(),
          hue: (p.brand.length * 47) % 360
        };
      }
    });
    return Object.keys(map).map((k) => map[k]);
  }

  function setCatalog(raw) {
    const stores = ((raw && raw.stores) || []).map(normStore);
    const posts = ((raw && raw.posts) || []).map(normPost);
    catalog.stores = stores;
    catalog.posts = posts;
    catalog.brands = buildBrands(posts);
    catalog.loaded = true;
  }

  function storeByHandle(handle) {
    const key = normalizeHandle(handle);
    if (!key) { return null; }
    return catalog.stores.find((s) => s.handle === key) || null;
  }

  function postsByHandle(handle) {
    const key = normalizeHandle(handle);
    return catalog.posts.filter((p) => p.handle === key);
  }

  function storePostCount(handle) {
    return postsByHandle(handle).length;
  }

  function testimonialsFor() {
    return [];
  }

  global.ZDATA = {
    categories: CATEGORIES,
    catById: CAT_BY_ID,
    get brands() { return catalog.brands; },
    get stores() { return catalog.stores; },
    get posts() { return catalog.posts; },
    get loaded() { return catalog.loaded; },
    setCatalog: setCatalog,
    storeByHandle: storeByHandle,
    postsByHandle: postsByHandle,
    storePostCount: storePostCount,
    testimonialsFor: testimonialsFor
  };
})(window);
