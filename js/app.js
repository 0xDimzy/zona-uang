/* =========================================================
   js/app.js — state, router, render, dan event Lapak Kini.
   Tanpa framework, tanpa build step, tanpa jaringan.
   ========================================================= */
(function () {
  'use strict';

  var CONF = window.ZCONF || {};
  var D = window.ZDATA;

  if (!D) {
    console.error('ZDATA tidak tersedia. Pastikan js/data.js dimuat sebelum js/app.js.');
    return;
  }

  var PAGE_SIZE = CONF.pageSize || 12;
  var MAX_ITEMS = CONF.maxItems || 1000;

  /* =========================================================
     1. Util
     ========================================================= */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  function esc(str) {
    return String(str === null || str === undefined ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatRupiah(n) {
    return 'Rp ' + String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  function formatCount(n) {
    if (n >= 1000000) { return (n / 1000000).toFixed(1).replace('.0', '') + ' jt'; }
    if (n >= 1000) { return (n / 1000).toFixed(1).replace('.0', '') + ' rb'; }
    return String(n);
  }

  function relTime(minutes) {
    var m = Math.max(0, Math.round(minutes));
    if (m < 1) { return 'Baru saja'; }
    if (m < 60) { return m + ' mnt lalu'; }
    var h = Math.floor(m / 60);
    if (h < 24) { return h + ' jam lalu'; }
    var d = Math.floor(h / 24);
    if (d < 30) { return d + ' hari lalu'; }
    var mo = Math.floor(d / 30);
    return mo + ' bln lalu';
  }

  function initials(name) {
    var parts = String(name || '?').trim().split(/\s+/);
    if (parts.length === 1) { return parts[0].slice(0, 2).toUpperCase(); }
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }

  function avatarStyle(hue) {
    var h = typeof hue === 'number' ? hue : 32;
    return '--h1:' + h + ';--h2:' + (h + 42) + ';';
  }

  function richText(text) {
    var out = esc(text);
    out = out.replace(/(^|[\s(])(#[\w-]+)/g, function (m, pre, tag) {
      return pre + '<button type="button" class="tag" data-act="search-tag" data-tag="' + esc(tag.slice(1)) + '">' + tag + '</button>';
    });
    out = out.replace(/(^|[\s(])(@[A-Za-z0-9_]+)/g, function (m, pre, men) {
      return pre + '<a class="mention" href="#/profil/' + esc(men.slice(1).toLowerCase()) + '">' + men + '</a>';
    });
    return out;
  }

  function openExternal(url) {
    if (!url) { return; }
    var a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  var toastTimer = null;
  function toast(msg) {
    var box = $('#toast');
    if (!box) { return; }
    box.textContent = msg;
    box.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { box.classList.remove('is-on'); }, 2100);
  }

  function copyText(text, okMsg) {
    var done = function () { toast(okMsg || 'Disalin'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () { fallbackCopy(text, done); });
    } else {
      fallbackCopy(text, done);
    }
  }

  function fallbackCopy(text, done) {
    try {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      done();
    } catch (e) {
      toast('Gagal menyalin');
    }
  }

  function dmAction(handle) {
    return '<button class="act" type="button" data-act="dm-open" data-handle="' + esc(handle) + '">' + icon('chat') + '<span>DM</span></button>';
  }

  function apiFetch(url, options) {
    var opts = options || {};
    var headers = opts.headers || {};
    headers.Accept = 'application/json';
    if (opts.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    opts.headers = headers;
    opts.credentials = 'same-origin';
    return fetch(url, opts).then(function (res) {
      return res.text().then(function (text) {
        var data = {};
        if (text) {
          try { data = JSON.parse(text); } catch (e) { data = {}; }
        }
        if (!res.ok) {
          var err = new Error(data.error || ('Permintaan gagal (' + res.status + ').'));
          err.status = res.status;
          throw err;
        }
        return data;
      });
    });
  }

  /* =========================================================
     2. Penyimpanan lokal
     ========================================================= */
  var PREFIX = CONF.storagePrefix || 'lapakkini.v1.';
  var LS = {
    favs: PREFIX + 'favs',
    session: PREFIX + 'session',
    accounts: PREFIX + 'accounts',
    filters: PREFIX + 'filters'
  };

  function readJSON(key, fallback) {
    try {
      var raw = window.localStorage.getItem(key);
      if (!raw) { return fallback; }
      var val = JSON.parse(raw);
      return val === null ? fallback : val;
    } catch (e) {
      return fallback;
    }
  }

  function writeJSON(key, value) {
    try { window.localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* mode privat */ }
  }

  /* =========================================================
     3. State
     ========================================================= */
  var DEFAULT_FILTERS = {
    q: '',
    cat: 'all',
    kind: 'all',
    foto: false,
    curated: false,
    favsOnly: false,
    brand: 'all',
    price: 'all',
    priceMin: '',
    priceMax: '',
    sort: 'new'
  };

  function baseFilters() {
    var out = {};
    Object.keys(DEFAULT_FILTERS).forEach(function (k) { out[k] = DEFAULT_FILTERS[k]; });
    return out;
  }

  var state = {
    ready: false,
    route: { name: 'landing', parts: [] },
    filters: baseFilters(),
    shown: PAGE_SIZE,
    view: 'timeline',
    deckIndex: 0,
    newBatch: [],
    favs: [],
    session: null,
    accounts: {},
    profil: { handle: '', tab: 'terbaru', loading: false, error: '' },
    toko: { q: '' },
    store: { handle: '', tab: 'lapak', filter: 'semua' },
    login: { tab: 'masuk', error: '', notice: '', handle: '' },
    dm: { handle: '', afterLogin: '' },
    catalogError: '',
    zoom: { id: '', index: 0 }
  };

  (function hydrate() {
    try {
      Object.keys(window.localStorage).forEach(function (key) {
        if (key.indexOf('lapakkini.v1.') === 0 || key.indexOf('zonauang.') === 0) {
          window.localStorage.removeItem(key);
        }
      });
    } catch (e) { /* mode privat */ }

    var saved = readJSON(LS.filters, null);
    if (saved && typeof saved === 'object') {
      Object.keys(DEFAULT_FILTERS).forEach(function (k) {
        if (Object.prototype.hasOwnProperty.call(saved, k)) { state.filters[k] = saved[k]; }
      });
    }
    var favs = readJSON(LS.favs, []);
    if (Array.isArray(favs)) { state.favs = favs.filter(function (x) { return typeof x === 'string'; }); }
    var session = readJSON(LS.session, null);
    if (session && session.handle) { state.session = session; }
    var accounts = readJSON(LS.accounts, {});
    if (accounts && typeof accounts === 'object') { state.accounts = accounts; }
    if (state.filters.favsOnly && !state.favs.length) {
      state.filters.favsOnly = false;
      writeJSON(LS.filters, state.filters);
    }
  })();

  function saveFilters() { writeJSON(LS.filters, state.filters); }
  function saveFavs() { writeJSON(LS.favs, state.favs); }

  function resetPage() { state.shown = PAGE_SIZE; }
  function isFav(id) { return state.favs.indexOf(id) !== -1; }

  /* =========================================================
     4. Filter & pencarian
     ========================================================= */
  function priceMatches(p) {
    var f = state.filters;
    var mode = effectivePriceFilter(f);
    if (mode === 'all') { return true; }
    if (p.price === null || p.price === undefined) { return false; }
    if (mode === 'has') { return true; }
    if (mode === '25') { return p.price <= 25000; }
    if (mode === '50') { return p.price <= 50000; }
    if (mode === '100') { return p.price <= 100000; }
    if (mode === 'custom') {
      var min = Number(String(f.priceMin).replace(/[^\d]/g, ''));
      var max = Number(String(f.priceMax).replace(/[^\d]/g, ''));
      if (min && p.price < min) { return false; }
      if (max && p.price > max) { return false; }
      return true;
    }
    return true;
  }

  function textMatches(p, needle) {
    if (!needle) { return true; }
    var hay = [
      p.title,
      p.body,
      '@' + p.handle,
      p.handle,
      p.name,
      p.catLabel,
      p.brandName,
      p.kind === 'jual' ? 'jual' : 'cari'
    ].join(' ').toLowerCase();
    return hay.indexOf(needle) !== -1;
  }

  function matchPost(p, opts) {
    var f = state.filters;
    var ignoreCat = opts && opts.ignoreCat;
    var ignoreKind = opts && opts.ignoreKind;
    var ignoreBrand = opts && opts.ignoreBrand;
    if (!textMatches(p, f.q.trim().toLowerCase())) { return false; }
    if (!ignoreCat && f.cat !== 'all' && p.cat !== f.cat) { return false; }
    if (!ignoreKind && f.kind !== 'all' && p.kind !== f.kind) { return false; }
    if (f.foto && p.images.length === 0) { return false; }
    if (f.curated && !p.curated) { return false; }
    if (f.favsOnly && !isFav(p.id)) { return false; }
    if (!ignoreBrand && f.brand !== 'all' && p.brand !== f.brand) { return false; }
    if (!priceMatches(p)) { return false; }
    return true;
  }

  function allPosts() {
    return state.newBatch.concat(D.posts);
  }

  function sortPosts(list) {
    var f = state.filters;
    var out = list.slice();
    if (f.sort === 'cheap') {
      out.sort(function (a, b) {
        var pa = a.price === null ? Infinity : a.price;
        var pb = b.price === null ? Infinity : b.price;
        if (pa === pb) { return a.minutesAgo - b.minutesAgo; }
        return pa - pb;
      });
    } else if (f.sort === 'busy') {
      out.sort(function (a, b) {
        return busyScore(b) - busyScore(a);
      });
    } else {
      out.sort(function (a, b) { return a.minutesAgo - b.minutesAgo; });
    }
    return out;
  }

  function busyScore(p) {
    return p.counts.like + p.counts.repost * 2 + p.counts.reply * 3;
  }

  function filteredPosts() {
    var base = allPosts().filter(function (p) { return matchPost(p, null); });
    return sortPosts(base);
  }

  function categoryCount(catId) {
    return allPosts().filter(function (p) {
      if (catId !== 'all' && p.cat !== catId) { return false; }
      return matchPost(p, { ignoreCat: true });
    }).length;
  }

  function kindCount(kind) {
    return allPosts().filter(function (p) {
      if (kind !== 'all' && p.kind !== kind) { return false; }
      return matchPost(p, { ignoreKind: true });
    }).length;
  }

  function brandCount(brandId) {
    var f = state.filters;
    var prev = f.brand;
    f.brand = 'all';
    var n = allPosts().filter(function (p) {
      return matchPost(p, null) && p.brand === brandId;
    }).length;
    f.brand = prev;
    return n;
  }

  function effectivePriceFilter(f) {
    if (f.price === 'custom' && !String(f.priceMin || '').trim() && !String(f.priceMax || '').trim()) {
      return 'all';
    }
    return f.price;
  }

  function activeFilterCount() {
    var f = state.filters;
    var n = 0;
    if (f.cat !== 'all') { n++; }
    if (f.kind !== 'all') { n++; }
    if (f.foto) { n++; }
    if (f.curated) { n++; }
    if (f.favsOnly) { n++; }
    if (f.brand !== 'all') { n++; }
    if (effectivePriceFilter(f) !== 'all') { n++; }
    if (f.sort !== 'new') { n++; }
    return n;
  }

  function hasAnyFilter() {
    var f = state.filters;
    return !!(f.q || activeFilterCount());
  }

  /* =========================================================
     5. Komponen kecil
     ========================================================= */
  function icon(name) {
    var paths = {
      heart: '<path d="M12 20s-7-4.4-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.6-7 9-7 9z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
      chat: '<path d="M20 12c0 3.9-3.6 7-8 7-1 0-2-.2-2.9-.5L4 20l1.4-3.6A6.5 6.5 0 0 1 4 12c0-3.9 3.6-7 8-7s8 3.1 8 7z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>',
      repost: '<path d="M7 7h8l-2.5-2.5M17 17H9l2.5 2.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M15 7v3a2 2 0 0 1-2 2H6M9 17v-3a2 2 0 0 1 2-2h7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      zoom: '<circle cx="11" cy="11" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M11 8.5v5M8.5 11h5M15.6 15.6L20 20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      pin: '<path d="M12 21s6-5.4 6-10a6 6 0 1 0-12 0c0 4.6 6 10 6 10z" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="12" cy="11" r="2.2" fill="none" stroke="currentColor" stroke-width="1.7"/>',
      wa: '<path d="M4 20l1.3-3.7A7.2 7.2 0 0 1 4.5 12a7.5 7.5 0 1 1 3 6l-3.5 2z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M9 9.5c.4 2.4 1.8 3.8 4.2 4.3" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
      link: '<path d="M10 14a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7L11.4 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M14 10a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7L12.6 17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      user: '<circle cx="12" cy="8.5" r="3.5" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 20c.7-3.7 3.5-5.6 7-5.6s6.3 1.9 7 5.6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
      x: '<path d="M4 4l16 16M20 4L4 20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
    };
    return '<svg viewBox="0 0 24 24" aria-hidden="true">' + (paths[name] || '') + '</svg>';
  }

  function avatarHtml(name, hue, size) {
    var cls = 'avatar' + (size ? ' avatar--' + size : '');
    return '<span class="' + cls + '" style="' + avatarStyle(hue) + '" aria-hidden="true">' + esc(initials(name)) + '</span>';
  }

  function verifiedHtml(on) {
    return on ? '<span class="verified-badge" title="Terverifikasi" aria-label="Terverifikasi">✓</span>' : '';
  }

  function mediaHtml(p) {
    if (!p.images.length) { return ''; }
    var tiles = p.images.map(function (im, i) {
      return '<button class="media-tile" type="button" data-act="zoom" data-id="' + esc(p.id) + '" data-idx="' + i + '"' +
        ' style="--h1:' + im.h1 + ';--h2:' + im.h2 + '" data-label="' + esc(im.label) + '"' +
        ' aria-label="Perbesar ' + esc(im.label) + '"></button>';
    }).join('');
    return '<div class="media" data-count="' + p.images.length + '">' + tiles + '</div>' +
      '<button class="btn-zoom" type="button" data-act="zoom" data-id="' + esc(p.id) + '" data-idx="0">' +
      icon('zoom') + '<span>Perbesar</span></button>';
  }

  function pricePill(p) {
    if (p.price === null || p.price === undefined) { return ''; }
    return '<span class="price-pill"><small>Rp</small>' + esc(formatRupiah(p.price).replace('Rp ', '')) + '</span>';
  }

  function badgeHtml(p) {
    var out = ['<span class="badge badge--cat">' + esc(p.catLabel) + '</span>'];
    out.push('<span class="badge ' + (p.kind === 'jual' ? 'badge--jual' : 'badge--cari') + '">' + (p.kind === 'jual' ? 'Dijual' : 'Dicari') + '</span>');
    if (p.curated) { out.push('<span class="badge badge--new">Terkurasi</span>'); }
    if (p.images.length) { out.push('<span class="badge">' + p.images.length + ' foto</span>'); }
    return out.join('');
  }

  function metricsHtml(p) {
    return '<div class="metrics">' +
      '<span>' + icon('chat') + formatCount(p.counts.reply) + '</span>' +
      '<span>' + icon('repost') + formatCount(p.counts.repost) + '</span>' +
      '<span>' + icon('heart') + formatCount(p.counts.like) + '</span>' +
      '<span>' + relTime(p.minutesAgo) + '</span>' +
      '</div>';
  }

  function postActionsHtml(p) {
    var saved = isFav(p.id);
    return '<div class="post-actions">' +
      '<button class="act act--save' + (saved ? ' is-on' : '') + '" type="button" data-act="save" data-id="' + esc(p.id) + '" aria-pressed="' + (saved ? 'true' : 'false') + '">' +
      icon('heart') + '<span>' + (saved ? 'Tersimpan' : 'Simpan') + '</span></button>' +
      '<a class="act" href="#/profil/' + esc(p.handle) + '">' + icon('user') + '<span>Profil</span></a>' +
      dmAction(p.handle) +
      '</div>';
  }

  function postCard(p, extraClass) {
    return '<article class="card post' + (extraClass ? ' ' + extraClass : '') + '" data-post="' + esc(p.id) + '">' +
      '<div class="post-top">' +
      avatarHtml(p.name, p.hue) +
      '<div class="who">' +
      '<a class="name" href="#/profil/' + esc(p.handle) + '">' + esc(p.name) + verifiedHtml(p.verified) + '</a>' +
      '<div class="meta"><a href="#/profil/' + esc(p.handle) + '">@' + esc(p.handle) + '</a><span>·</span><span>' + relTime(p.minutesAgo) + '</span></div>' +
      '</div>' +
      '</div>' +
      '<div class="post-body">' +
      '<h3 class="post-title">' + esc(p.title) + '</h3>' +
      pricePill(p) +
      '<p class="post-text">' + richText(p.body) + '</p>' +
      mediaHtml(p) +
      '</div>' +
      '<div class="post-badges">' + badgeHtml(p) + '</div>' +
      metricsHtml(p) +
      postActionsHtml(p) +
      '</article>';
  }


  /* =========================================================
     6. Halaman: Beranda
     ========================================================= */
  function searchBlockHtml() {
    var f = state.filters;
    var has = !!f.q;
    var count = filteredPosts().length;
    var active = activeFilterCount();
    return '<div class="search-wrap" id="homeSearch">' +
      '<div class="search-row">' +
      '<div class="search' + (has ? ' has-value' : '') + '" id="searchBox">' +
      '<svg class="search-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '<input id="qField" type="search" placeholder="Cari apa hari ini? …" value="' + esc(f.q) + '" autocomplete="off" enterkeyhint="search" aria-label="Cari lapak" />' +
      '<button class="search-clear" type="button" data-act="clear-q" aria-label="Hapus pencarian">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '</button>' +
      '</div>' +
      '<button class="search-filter" type="button" data-act="filter-open" aria-label="Buka filter">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '<span class="filter-badge" id="quickFilterBadge"' + (active ? '' : ' hidden') + '>' + (active || '') + '</span>' +
      '</button>' +
      '</div>' +
      (has
        ? '<div class="search-panel" id="searchPanel">' +
          '<span>Menampilkan <strong>' + count + '</strong> hasil' + (f.q ? ' untuk “' + esc(f.q) + '”' : '') + '</span>' +
          '<button class="btn-reset" type="button" data-act="reset-all">Reset Filter</button>' +
          '</div>'
        : '<div id="searchPanel"></div>') +
      '</div>';
  }

  function chipsHtml() {
    var out = '<div class="chips" id="chipsZone" role="group" aria-label="Kategori">';
    out += '<button type="button" class="chip chip--cat' + (state.filters.cat === 'all' ? ' is-active' : '') + '" data-act="set-cat" data-cat="all" aria-pressed="' + (state.filters.cat === 'all') + '">Semua<span class="chip-count">' + categoryCount('all') + '</span></button>';
    D.categories.forEach(function (c) {
      var active = state.filters.cat === c.id;
      out += '<button type="button" class="chip chip--cat' + (active ? ' is-active' : '') + '" data-act="set-cat" data-cat="' + c.id + '" aria-pressed="' + active + '">' +
        esc(c.label) + '<span class="chip-count">' + categoryCount(c.id) + '</span></button>';
    });
    return out + '</div>';
  }

  function filtersRowHtml() {
    var f = state.filters;
    var seg = [['all', 'Semua'], ['jual', 'Jual'], ['cari', 'Cari']].map(function (row) {
      var on = f.kind === row[0];
      return '<button type="button" class="' + (on ? 'is-active' : '') + '" data-act="set-kind" data-kind="' + row[0] + '" aria-pressed="' + on + '">' +
        '<span>' + row[1] + '</span></button>';
    }).join('');

    return '<div class="filters-row" id="filtersRow">' +
      '<div class="segmented" role="group" aria-label="Tipe lapak">' + seg + '</div>' +
      '<button type="button" class="fav-toggle' + (f.favsOnly ? ' is-active' : '') + '" data-act="toggle-flag" data-flag="favsOnly" aria-pressed="' + f.favsOnly + '" aria-label="Tampilkan favorit">' +
      icon('heart') + '</button>' +
      '</div>';
  }

  function feedHeadHtml() {
    var n = filteredPosts().length;
    return '<div class="feed-head">' +
      '<div class="feed-live"><span class="dot-live" aria-hidden="true"></span><span id="feedCount">' + n + ' lapak · Baru saja</span></div>' +
      '<div class="view-toggle" role="group" aria-label="Tampilan feed">' +
      '<button type="button" class="' + (state.view === 'timeline' ? 'is-active' : '') + '" data-act="set-view" data-view="timeline" aria-pressed="' + (state.view === 'timeline') + '">Timeline</button>' +
      '<button type="button" class="' + (state.view === 'swipe' ? 'is-active' : '') + '" data-act="set-view" data-view="swipe" aria-pressed="' + (state.view === 'swipe') + '">Swipe</button>' +
      '</div>' +
      '</div>';
  }

  function newBannerHtml() {
    var n = state.pendingPosts.length;
    return '<div class="new-banner' + (n ? ' is-on' : '') + '" id="newBanner" role="status">' +
      '<span class="dot-live" aria-hidden="true"></span>' +
      '<span class="new-banner-text" id="newBannerText">Ada ' + n + ' lapak baru masuk</span>' +
      '<button class="new-banner-btn" type="button" data-act="banner-view" id="btnBannerView">Lihat</button>' +
      '</div>';
  }

  function emptyHtml(title, msg, actionLabel, actionAct) {
    return '<div class="empty">' +
      '<h3>' + esc(title) + '</h3>' +
      '<p>' + esc(msg) + '</p>' +
      (actionLabel ? '<button class="btn-primary" type="button" data-act="' + esc(actionAct) + '">' + esc(actionLabel) + '</button>' : '') +
      '</div>';
  }

  function feedListHtml() {
    var list = filteredPosts();
    var total = Math.min(list.length, MAX_ITEMS);

    if (state.view === 'swipe') { return deckHtml(list, total); }

    if (!total) {
      if (!allPosts().length) {
        return emptyHtml(
          state.catalogError ? 'Katalog belum tersedia' : 'Belum ada lapak',
          state.catalogError || 'Lapak akan tampil di sini setelah datanya dimasukkan ke database.',
          '', ''
        );
      }
      return emptyHtml('Belum ada lapak yang cocok', 'Coba kata kunci lain atau reset filter yang aktif.', 'Reset semua filter', 'reset-all');
    }

    var visible = list.slice(0, Math.min(state.shown, MAX_ITEMS));
    var html = '<div class="feed" id="postFeed">' +
      visible.map(function (p) { return postCard(p); }).join('') +
      '</div>';

    html += '<div class="load-more-wrap" id="loadMoreZone">';
    if (visible.length < total) {
      html += '<button class="load-more" type="button" data-act="load-more">Muat lebih banyak (' + visible.length + ' / ' + total + ')</button>';
    } else {
      html += '<p class="tiny muted" style="text-align:center;margin:6px 0 0">Semua ' + visible.length + ' lapak sudah tampil' + (list.length > MAX_ITEMS ? ' (batas ' + MAX_ITEMS + ')' : '') + '.</p>';
    }
    html += '</div>';
    return html;
  }

  function deckHtml(list, total) {
    if (!total) {
      if (!allPosts().length) {
        return emptyHtml(
          state.catalogError ? 'Katalog belum tersedia' : 'Belum ada lapak',
          state.catalogError || 'Lapak akan tampil di sini setelah datanya dimasukkan ke database.',
          '', ''
        );
      }
      return emptyHtml('Deck kosong', 'Tidak ada lapak untuk digeser. Coba ubah filter dulu.', 'Reset semua filter', 'reset-all');
    }
    var i = Math.min(state.deckIndex, total - 1);
    var p = list[i];
    var sisa = Math.max(0, total - i - 1);

    return '<div class="deck-wrap">' +
      '<div class="deck-hint"><span>Geser kiri lewati · kanan buka</span><span>' + (i + 1) + '/' + total + '</span></div>' +
      '<div class="deck-stage" id="deckStage">' +
      '<article class="deck-card" id="deckCard" data-post="' + esc(p.id) + '" style="' + avatarStyle(p.hue) + '">' +
      '<span class="deck-stamp deck-stamp--skip" id="stampSkip">LEWATI</span>' +
      '<span class="deck-stamp deck-stamp--open" id="stampOpen">BUKA</span>' +
      '<div class="deck-inner">' +
      '<div class="post-top">' +
      avatarHtml(p.name, p.hue) +
      '<div class="who">' +
      '<a class="name" href="#/profil/' + esc(p.handle) + '">' + esc(p.name) + verifiedHtml(p.verified) + '</a>' +
      '<div class="meta"><span>@' + esc(p.handle) + '</span><span>·</span><span>' + relTime(p.minutesAgo) + '</span></div>' +
      '</div>' +
      '</div>' +
      '<h3 class="post-title">' + esc(p.title) + '</h3>' +
      pricePill(p) +
      '<p class="post-text deck-text">' + richText(p.body) + '</p>' +
      '<div class="deck-media" style="--h1:' + (p.images[0] ? p.images[0].h1 : p.hue) + ';--h2:' + (p.images[0] ? p.images[0].h2 : p.hue + 42) + '">' +
      esc(p.images[0] ? p.images[0].label : p.catLabel) +
      '</div>' +
      '<div class="post-badges">' + badgeHtml(p) + '</div>' +
      metricsHtml(p) +
      '</div>' +
      postActionsHtml(p) +
      '</article>' +
      '</div>' +
      '<div class="deck-controls">' +
      '<button class="btn-ghost" type="button" data-act="deck-skip">Lewati (' + sisa + ') →</button>' +
      '<button class="btn-primary" type="button" data-act="deck-open">Buka Lapak ↗</button>' +
      '</div>' +
      '</div>';
  }

  function footerHtml() {
    return '<footer class="site-footer">' +
      '<p><strong>Lapak Kini</strong> — alat independen untuk edukasi, tidak berafiliasi dengan X. Data lapak dibaca dari database; transaksi dilakukan di luar situs.</p>' +
      '<p><a class="footer-link" href="#/">Tentang Lapak Kini →</a></p>' +
      '<p class="footer-warn">Tips aman: gunakan rekening bersama / escrow, jangan mengirim uang langsung ke rekening pribadi, dan waspadai penipuan. <a href="#/beranda" style="color:inherit;text-decoration:underline">kembali ke beranda</a></p>' +
      '</footer>';
  }

  function landingHtml() {
    var counts = {};
    D.categories.forEach(function (c) {
      counts[c.id] = D.posts.filter(function (p) { return p.cat === c.id; }).length;
    });

    var indexRows = D.categories.slice(0, 5).map(function (c, i) {
      return '<li><span>' + ('0' + (i + 1)).slice(-2) + '</span><a href="#/beranda">' + esc(c.label) + '</a><b>' + counts[c.id] + '</b></li>';
    }).join('');

    var catLinks = D.categories.map(function (c) {
      return '<a href="#/beranda">' + esc(c.label) + '<sup>' + counts[c.id] + '</sup></a>';
    }).join('');

    var featured = D.posts.filter(function (p) { return p.price !== null; }).slice(0, 3).map(function (p) {
      return '<a class="lp-item" href="#/profil/' + esc(p.handle) + '">' +
        '<span class="lp-item-cat">' + esc(p.catLabel) + '</span>' +
        '<h3>' + esc(p.title) + '</h3>' +
        '<p class="lp-item-meta">@' + esc(p.handle) + ' · ' + relTime(p.minutesAgo) + '</p>' +
        '<div class="lp-item-foot"><span>' + esc(formatRupiah(p.price)) + '</span><span>Lihat →</span></div>' +
        '</a>';
    }).join('');

    var featuredBlock = featured || '<p class="lp-empty">Belum ada lapak di database. Data akan muncul di sini setelah diisi.</p>';
    var tokoLabel = D.stores.length ? 'Lihat ' + D.stores.length + ' toko' : 'Lihat toko';

    var faqs = [
      ['Apa itu Lapak Kini?', 'Direktori lapak berbasis postingan. Kami mengumpulkan lapak jual, cari, jasa, dan jastip dalam satu indeks yang bisa disaring.'],
      ['Apakah transaksi diproses di sini?', 'Tidak. Lapak Kini hanya alat penelusuran. Pembayaran dan kesepakatan dilakukan langsung antara pembeli dan penjual.'],
      ['Dari mana data lapaknya?', 'Dari database Lapak Kini. Jika tabel lapak masih kosong, feed akan menampilkan keadaan kosong sampai data dimasukkan.'],
      ['Bagaimana akun dan PIN disimpan?', 'Akun tersimpan di PostgreSQL, PIN di-hash dengan scrypt, dan sesi memakai cookie HttpOnly. Ini proyek contoh; jangan pakai PIN penting.'],
      ['Bisakah dipakai sebagai aplikasi Android?', 'Bisa. Frontend dapat dibungkus Capacitor atau WebView, tetapi login dan data memerlukan server yang berjalan.'],
      ['Bagaimana menghindari penipuan?', 'Gunakan rekening bersama atau escrow, simpan bukti transaksi, dan jangan mengirim uang langsung ke rekening pribadi.']
    ].map(function (row, i) {
      return '<details class="lp-faq"><summary><span>' + ('0' + (i + 1)).slice(-2) + '</span>' + esc(row[0]) + '<b>+</b></summary><p>' + esc(row[1]) + '</p></details>';
    }).join('');

    return '<div class="lp">' +
      '<section class="lp-hero">' +
      '<div class="lp-hero-copy">' +
      '<span class="lp-eyebrow">DIREKTORI LAPAK INDONESIA</span>' +
      '<h1>Cari lapak <em>tanpa berisik.</em></h1>' +
      '<p>Satu indeks untuk lapak jual, cari, jasa, dan jastip. Dibaca cepat, disaring jelas, tanpa perlu membuka sepuluh tab.</p>' +
      '<div class="lp-actions">' +
      '<a class="lp-btn lp-btn--primary" href="#/beranda">Jelajahi direktori <span>→</span></a>' +
      '<a class="lp-btn lp-btn--link" href="#/toko">' + esc(tokoLabel) + '</a>' +
      '</div>' +
      '<div class="lp-stats">' +
      '<div><strong>' + D.posts.length + '</strong><span>lapak terdaftar</span></div>' +
      '<div><strong>' + D.stores.length + '</strong><span>toko terdaftar</span></div>' +
      '<div><strong>' + D.categories.length + '</strong><span>kategori</span></div>' +
      '</div>' +
      '</div>' +
      '<aside class="lp-index" aria-label="Indeks kategori">' +
      '<div class="lp-index-head"><span>INDEKS HARI INI</span><span>01—05</span></div>' +
      '<h2>Kategori yang paling dicari.</h2>' +
      '<ol>' + indexRows + '</ol>' +
      '<div class="lp-index-foot"><span>Dari database</span><span class="lp-mark">LK</span></div>' +
      '</aside>' +
      '</section>' +

      '<nav class="lp-catbar" aria-label="Kategori">' + catLinks + '</nav>' +

      '<section class="lp-section lp-featured">' +
      '<div class="lp-section-head"><div><span class="lp-eyebrow">PILIHAN HARI INI</span><h2>Lapak yang layak dibuka.</h2></div><a class="lp-link" href="#/beranda">Semua lapak →</a></div>' +
      '<div class="lp-items">' + featuredBlock + '</div>' +
      '</section>' +

      '<section class="lp-dark">' +
      '<div class="lp-section-head"><div><span class="lp-eyebrow lp-eyebrow--light">KENAPA LAPAK KINI</span><h2>Ramai boleh. Berantakan jangan.</h2></div></div>' +
      '<div class="lp-cols">' +
      '<div><span>01</span><h3>Satu indeks</h3><p>Jual, cari, jasa, dan jastip dibaca dengan aturan yang sama. Tidak perlu menebak ada di mana.</p></div>' +
      '<div><span>02</span><h3>Filter yang jujur</h3><p>Kategori, tipe, harga, dan urutan bekerja bersama. Angka hasil berubah mengikuti pilihanmu.</p></div>' +
      '<div><span>03</span><h3>Toko terlihat utuh</h3><p>Profil, kontak, jumlah lapak, dan testimoni tersusun dalam satu halaman toko.</p></div>' +
      '</div>' +
      '</section>' +

      '<section class="lp-section">' +
      '<div class="lp-section-head"><div><span class="lp-eyebrow">CARA PAKAI</span><h2>Tiga langkah, tanpa upacara.</h2></div></div>' +
      '<div class="lp-steps">' +
      '<div><span>01</span><h3>Cari</h3><p>Ketik kata kunci atau mulai dari kategori. Pencarian membaca judul, isi, handle, dan toko.</p></div>' +
      '<div><span>02</span><h3>Saring</h3><p>Pilih jual atau cari, tentukan rentang harga, lalu urutkan dari yang terbaru atau termurah.</p></div>' +
      '<div><span>03</span><h3>Simpan</h3><p>Tandai lapak dengan hati. Favorit tersimpan di akun dan bisa dibuka lagi kapan saja.</p></div>' +
      '</div>' +
      '</section>' +

      '<section class="lp-section lp-seller-wrap">' +
      '<div class="lp-seller">' +
      '<div><span class="lp-eyebrow">UNTUK PENJUAL</span><h2>Punya lapak? Taruh di indeks.</h2><p>Klaim handle, lengkapi profil toko, dan biarkan lapakmu ditemukan lewat pencarian yang rapi.</p></div>' +
      '<div class="lp-seller-actions"><button class="lp-btn lp-btn--primary" type="button" data-act="login-open">Klaim handle <span>→</span></button><a class="lp-btn lp-btn--link" href="#/beranda">Lihat direktori</a></div>' +
      '</div>' +
      '</section>' +

      '<section class="lp-section lp-faq-section">' +
      '<div class="lp-faq-intro"><span class="lp-eyebrow">PERTANYAAN UMUM</span><h2>Yang perlu diketahui sebelum mulai.</h2><p>Jawaban singkat soal data, akun, dan keamanan transaksi.</p></div>' +
      '<div class="lp-faq-list">' + faqs + '</div>' +
      '</section>' +

      '<section class="lp-cta">' +
      '<span class="lp-eyebrow lp-eyebrow--light">MULAI DARI SATU PENCARIAN</span>' +
      '<h2>Temukan lapak berikutnya.</h2>' +
      '<p>Semua fitur bisa dicoba tanpa daftar. Akun hanya diperlukan untuk menyimpan favorit.</p>' +
      '<a class="lp-btn lp-btn--cream" href="#/beranda">Buka direktori <span>→</span></a>' +
      '</section>' +
      landingFooter() +
      '</div>';
  }

  function landingFooter() {
    return '<footer class="lp-footer">' +
      '<div class="lp-footer-grid">' +
      '<div><h3>Lapak Kini</h3><p>Direktori lapak harian untuk jual, cari, jasa, dan jastip.</p></div>' +
      '<div><h4>Jelajahi</h4><a href="#/beranda">Direktori</a><a href="#/toko">Toko</a><a href="#/profil">Profil</a><a href="#/">Tentang</a></div>' +
      '<div><h4>Catatan</h4><span>Data dari database</span><span>Tidak berafiliasi dengan X</span><span>Gunakan escrow</span></div>' +
      '</div>' +
      '<div class="lp-footer-end"><span>© 2026 Lapak Kini</span><span>Dibuat untuk eksplorasi</span></div>' +
      '</footer>';
  }

  function berandaHtml() {
    return searchBlockHtml() +
      chipsHtml() +
      filtersRowHtml() +
      feedHeadHtml() +
      newBannerHtml() +
      '<div id="resultsZone">' + feedListHtml() + '</div>' +
      footerHtml();
  }

  /* =========================================================
     7. Halaman: Profil
     ========================================================= */
  function profilSkeletonHtml() {
    var one = '<div class="card sk-card"><div class="sk-row"><span class="skeleton sk-circle"></span>' +
      '<div style="flex:1"><div class="skeleton sk-line" style="width:45%;margin-bottom:7px"></div>' +
      '<div class="skeleton sk-line" style="width:30%"></div></div></div>' +
      '<div class="skeleton sk-line" style="width:92%"></div>' +
      '<div class="skeleton sk-line" style="width:70%"></div></div>';
    return '<div class="page-pad"><div class="card" style="padding:15px;margin-bottom:14px">' +
      '<div class="skeleton" style="height:88px;border-radius:16px;margin-bottom:12px"></div>' +
      '<div class="sk-row"><span class="skeleton sk-circle" style="width:64px;height:64px;border-radius:20px"></span>' +
      '<div style="flex:1"><div class="skeleton sk-line" style="width:50%;margin-bottom:8px"></div>' +
      '<div class="skeleton sk-line" style="width:34%"></div></div></div>' +
      '<div class="skeleton sk-line" style="width:100%;margin-top:14px"></div>' +
      '<div class="skeleton sk-line" style="width:76%;margin-top:8px"></div>' +
      '</div>' +
      '<div style="display:flex;flex-direction:column;gap:12px">' + one + one + '</div></div>';
  }

  function profilSearchHtml() {
    return '<div class="profile-search">' +
      '<div class="search' + (state.profil.handle ? ' has-value' : '') + '">' +
      '<svg class="search-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '<input id="profilField" type="search" placeholder="Cari handle…" value="' + esc(state.profil.handle) + '" autocomplete="off" enterkeyhint="search" aria-label="Cari handle" />' +
      '<button class="search-clear" type="button" data-act="profil-clear" aria-label="Hapus">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '</button>' +
      '</div>' +
      '<button class="btn-check" type="button" data-act="profil-check">Cek</button>' +
      '</div>';
  }

  function profilTabsHtml(profile, posts) {
    var tabs = [
      { id: 'terbaru', label: 'Tweet Terbaru ' + posts.length },
      { id: 'lapakkini', label: '#lapakkini ' + posts.filter(function (p) { return p.body.indexOf('#lapakkini') !== -1; }).length },
      { id: 'lapakbaru', label: '#lapakbaru ' + posts.filter(function (p) { return p.body.indexOf('#lapakbaru') !== -1; }).length }
    ];
    return '<div class="tabs" role="tablist">' + tabs.map(function (t) {
      return '<button type="button" role="tab" class="tab' + (state.profil.tab === t.id ? ' is-active' : '') + '" data-act="profil-tab" data-tab="' + t.id + '" aria-selected="' + (state.profil.tab === t.id) + '">' + esc(t.label) + '</button>';
    }).join('') + '</div>';
  }

  function profilBodyHtml() {
    if (state.profil.loading) { return profilSkeletonHtml(); }

    var handle = String(state.profil.handle || '').replace(/^@/, '').toLowerCase();
    if (!handle) {
      return '<div class="page-pad">' +
        emptyHtml('Cari profil lapak', 'Masukkan handle untuk melihat profil, statistik, dan postingannya.', '', '') +
        '</div>';
    }

    var prof = D.storeByHandle(handle);
    if (!prof) {
      return '<div class="page-pad">' +
        emptyHtml('Profil tidak ditemukan', 'Tidak ada akun @' + handle + ' di direktori ini. Coba handle lain.', '', '') +
        '</div>';
    }

    var posts = D.postsByHandle(prof.handle);
    var tab = state.profil.tab;
    var shown = posts.filter(function (p) {
      if (tab === 'lapakkini') { return p.body.indexOf('#lapakkini') !== -1; }
      if (tab === 'lapakbaru') { return p.body.indexOf('#lapakbaru') !== -1; }
      return true;
    });

    var hue = typeof prof.hue === 'number' ? prof.hue : 32;

    return '<div class="profile-card">' +
      '<div class="profile-banner" style="--h1:' + hue + ';--h2:' + (hue + 140) + '"></div>' +
      '<div class="profile-main">' +
      '<span class="avatar avatar--lg" style="' + avatarStyle(hue) + '" aria-hidden="true">' + esc(initials(prof.name)) + '</span>' +
      '<h1 class="profile-name">' + esc(prof.name) + verifiedHtml(prof.verified) + '</h1>' +
      '<p class="profile-handle">@' + esc(prof.handle) + '</p>' +
      '<p class="profile-bio">' + esc(prof.bio) + '</p>' +
      '<span class="profile-loc">' + icon('pin') + esc(prof.location || 'Indonesia') + '</span>' +
      '<div class="profile-stats">' +
      '<span><strong>' + formatCount(prof.following) + '</strong>Mengikuti</span>' +
      '<span><strong>' + formatCount(prof.followers) + '</strong>Pengikut</span>' +
      '<span><strong>' + posts.length + '</strong>Post</span>' +
      '</div>' +
      '</div>' +
      '</div>' +
      profilTabsHtml(prof, posts) +
      '<div class="feed" style="padding-top:12px">' +
      (shown.length
        ? shown.map(function (p) { return postCard(p); }).join('')
        : emptyHtml('Belum ada postingan di tab ini', 'Profil ini belum punya lapak untuk filter yang aktif.', '', '')) +
      '</div>' +
      footerHtml();
  }

  function profilHtml() {
    return profilSearchHtml() + '<div id="profilZone">' + profilBodyHtml() + '</div>';
  }

  /* =========================================================
     8. Halaman: Toko
     ========================================================= */
  function storeCardHtml(s) {
    var n = D.storePostCount(s.handle);
    var wa = s.wa && s.wa.link ? s.wa.link : '';
    return '<article class="card store-card">' +
      '<div class="store-top">' +
      avatarHtml(s.name, s.hue) +
      '<div class="who">' +
      '<div class="store-name-row">' +
      '<strong>' + esc(s.name) + '</strong>' + verifiedHtml(s.verified) +
      (s.siapOrder ? '<span class="badge badge--ok">Siap Order</span>' : '') +
      (s.isBaru ? '<span class="badge badge--new">Baru</span>' : '') +
      '</div>' +
      '<div class="meta"><span>@' + esc(s.handle) + '</span><span>·</span><a href="#/toko/' + esc(s.handle) + '">' + n + ' lapak</a></div>' +
      '</div>' +
      '</div>' +
      '<div class="chip-row">' +
      '<span class="tag-chip">' + esc(s.catLabel || 'Lainnya') + '</span>' +
      '<span class="tag-chip">' + esc(s.location) + '</span>' +
      '</div>' +
      '<p class="store-bio">' + esc(s.bio) + '</p>' +
      '<div class="chip-row">' +
      (wa ? '<a class="contact-chip" href="' + esc(wa) + '" target="_blank" rel="noopener noreferrer">' + icon('wa') + 'WhatsApp</a>' : '') +
      (s.website
        ? '<a class="contact-chip" href="' + esc(s.website) + '" target="_blank" rel="noopener noreferrer">' + icon('link') + esc(String(s.website).replace('https://', '')) + '</a>'
        : '') +
      '</div>' +
      '<div class="store-actions">' +
      '<a class="act" href="#/profil/' + esc(s.handle) + '">' + icon('user') + '<span>Profil</span></a>' +
      '<button class="act" type="button" data-act="copy" data-text="' + esc('@' + s.handle) + '">Salin handle</button>' +
      dmAction(s.handle) +
      '<a class="act" href="#/toko/' + esc(s.handle) + '">Lihat Toko →</a>' +
      '</div>' +
      '</article>';
  }

  function tokoListHtml() {
    var q = state.toko.q.trim().toLowerCase();
    var list = D.stores.filter(function (s) {
      if (!q) { return true; }
      return (s.name + ' ' + s.handle + ' ' + s.catLabel + ' ' + s.location + ' ' + s.bio).toLowerCase().indexOf(q) !== -1;
    });

    return '<div class="page-head"><div><h1 class="page-title">Toko</h1>' +
      '<p class="page-sub">' + D.stores.length + ' lapak terdaftar · ' + list.length + ' tampil</p></div></div>' +
      '<div class="search-wrap">' +
      '<div class="search' + (state.toko.q ? ' has-value' : '') + '">' +
      '<svg class="search-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M16 16l4.5 4.5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '<input id="tokoField" type="search" placeholder="Cari toko atau handle…" value="' + esc(state.toko.q) + '" autocomplete="off" aria-label="Cari toko" />' +
      '<button class="search-clear" type="button" data-act="toko-clear" aria-label="Hapus">' +
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>' +
      '</button>' +
      '</div>' +
      '</div>' +
      '<div class="feed" style="padding-top:14px">' +
      (list.length
        ? list.map(storeCardHtml).join('')
        : emptyHtml(
            D.stores.length ? 'Toko tidak ditemukan' : 'Belum ada toko',
            D.stores.length ? 'Coba kata kunci lain.' : 'Toko akan muncul setelah akun atau data toko masuk ke database.',
            D.stores.length ? 'Hapus pencarian' : '',
            D.stores.length ? 'toko-clear' : ''
          )) +
      '</div>' +
      footerHtml();
  }

  function storeTabList(s) {
    var posts = D.postsByHandle(s.handle);
    return posts;
  }

  function storeDetailHtml() {
    var handle = String(state.store.handle || '').replace(/^@/, '').toLowerCase();
    var s = D.storeByHandle(handle);

    if (!s) {
      return '<div class="page-pad">' +
        emptyHtml('Toko tidak ditemukan', 'Tidak ada toko @' + handle + ' di direktori ini.', 'Lihat semua toko', 'go-toko') +
        '</div>';
    }

    var all = storeTabList(s);
    var lapak = all.filter(function (p) { return p.kind === 'jual'; });
    var testi = D.testimonialsFor(s.handle);
    var tab = state.store.tab;
    var filterTag = state.store.filter;

    var base = tab === 'lapak' ? lapak : all;
    var list = base.filter(function (p) {
      if (filterTag === 'lapakkini') { return p.body.indexOf('#lapakkini') !== -1; }
      if (filterTag === 'lapakbaru') { return p.body.indexOf('#lapakbaru') !== -1; }
      return true;
    });

    var wa = s.wa && s.wa.link ? s.wa.link : '';

    var html = '<div class="crumbs"><a href="#/beranda">Beranda</a><span>/</span><a href="#/toko">Toko</a><span>/</span><span>@' + esc(s.handle) + '</span></div>';

    html += '<section class="store-hero" style="' + avatarStyle(s.hue) + '">' +
      '<div class="store-top">' +
      avatarHtml(s.name, s.hue) +
      '<div class="who">' +
      '<div class="store-name-row"><strong>' + esc(s.name) + '</strong>' + verifiedHtml(s.verified) + '</div>' +
      '<div class="meta"><span>@' + esc(s.handle) + '</span><span>·</span><span>' + esc(s.location) + '</span></div>' +
      '</div>' +
      '</div>' +
      '<div class="chip-row" style="margin-top:10px">' +
      '<span class="tag-chip">' + esc(s.catLabel || 'Lainnya') + '</span>' +
      (s.siapOrder ? '<span class="badge badge--ok">Siap Order</span>' : '') +
      (s.isBaru ? '<span class="badge badge--new">Baru</span>' : '') +
      '</div>' +
      '<p class="store-bio" style="margin-top:10px">' + esc(s.bio) + '</p>' +
      '<div class="hero-actions">' +
      dmAction(s.handle) +
      (wa ? '<a class="act" href="' + esc(wa) + '" target="_blank" rel="noopener noreferrer">' + icon('wa') + '<span>WhatsApp</span></a>' : '') +
      '<a class="act" href="#/profil/' + esc(s.handle) + '">' + icon('user') + '<span>Profil</span></a>' +
      '<button class="act" type="button" data-act="copy-link">' + icon('link') + '<span>Salin Link</span></button>' +
      '</div>' +
      '</section>';

    html += '<div class="tabs tabs--boxed" role="tablist">' +
      '<button type="button" class="tab' + (tab === 'lapak' ? ' is-active' : '') + '" data-act="store-tab" data-tab="lapak">Lapak (' + lapak.length + ')</button>' +
      '<button type="button" class="tab' + (tab === 'postingan' ? ' is-active' : '') + '" data-act="store-tab" data-tab="postingan">Postingan (' + all.length + ')</button>' +
      '<button type="button" class="tab' + (tab === 'testimoni' ? ' is-active' : '') + '" data-act="store-tab" data-tab="testimoni">Testimoni (' + testi.length + ')</button>' +
      '</div>';

    if (tab === 'testimoni') {
      html += '<div class="feed" style="padding-top:12px">' +
        (testi.length
          ? testi.map(function (t) {
              return '<div class="testi"><p>“' + esc(t.text) + '”</p>' +
                '<div class="testi-by"><span>' + esc(t.by) + ' · ' + esc(t.at) + '</span><span class="stars">' + '★★★★★'.slice(0, t.stars) + '</span></div></div>';
            }).join('')
          : emptyHtml('Belum ada testimoni', 'Testimoni tampil setelah pembeli mengirimkannya.', '', '')) +
        '</div>';
    } else {
      html += '<div class="page-head" style="justify-content:space-between;padding-top:12px">' +
        '<div class="feed-live"><span class="dot-live" aria-hidden="true"></span><span>' + list.length + ' lapak</span></div>' +
        '<button class="btn-filter" type="button" data-act="store-refresh">Segarkan</button>' +
        '</div>';
      html += '<div class="filters-row">' +
        '<button type="button" class="chip' + (filterTag === 'semua' ? ' is-active' : '') + '" data-act="store-filter" data-filter="semua">Semua</button>' +
        '<button type="button" class="chip' + (filterTag === 'lapakkini' ? ' is-active' : '') + '" data-act="store-filter" data-filter="lapakkini">#lapakkini</button>' +
        '<button type="button" class="chip' + (filterTag === 'lapakbaru' ? ' is-active' : '') + '" data-act="store-filter" data-filter="lapakbaru">#lapakbaru</button>' +
        '</div>';
      html += '<div class="feed" style="padding-top:12px">' +
        (list.length ? list.map(function (p) { return postCard(p); }).join('') : emptyHtml('Belum ada lapak di tab ini', 'Coba tab lain atau filter Semua.', '', '')) +
        '</div>';
    }

    html += footerHtml();
    return html;
  }

  /* =========================================================
     9. Halaman tidak dikenal
     ========================================================= */
  function notFoundHtml() {
    return '<div class="notfound">' +
      '<h1>Halaman tidak ditemukan</h1>' +
      '<p>Alamat <code>' + esc(location.hash || '#/') + '</code> tidak dikenali. Mungkin tautannya salah atau sudah berubah.</p>' +
      '<a class="btn-primary" href="#/beranda">Kembali ke direktori</a>' +
      '</div>';
  }


  /* =========================================================
     10. Panel pencarian & pembaruan sebagian
     ========================================================= */
  function searchPanelHtml() {
    var f = state.filters;
    if (!f.q) { return '<div id="searchPanel"></div>'; }
    var count = filteredPosts().length;
    return '<div class="search-panel" id="searchPanel">' +
      '<span>Menampilkan <strong>' + count + '</strong> hasil untuk “' + esc(f.q) + '”</span>' +
      '<button class="btn-reset" type="button" data-act="reset-all">Reset Filter</button>' +
      '</div>';
  }

  function updateSearchPanel() {
    var box = $('#searchBox');
    if (box) { box.classList.toggle('has-value', !!state.filters.q); }
    var panel = $('#searchPanel');
    if (panel) {
      panel.outerHTML = searchPanelHtml();
    } else {
      var wrap = $('#homeSearch');
      if (wrap) { wrap.insertAdjacentHTML('beforeend', searchPanelHtml()); }
    }
  }

  function syncFilterRowChrome() {
    var f = state.filters;
    $$('.segmented [data-act="set-kind"]').forEach(function (b) {
      var on = b.getAttribute('data-kind') === f.kind;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      var count = b.querySelector('.seg-count');
      if (count) { count.textContent = String(kindCount(b.getAttribute('data-kind'))); }
    });
    ['foto', 'curated', 'favsOnly'].forEach(function (flag) {
      $$('[data-act="toggle-flag"][data-flag="' + flag + '"]').forEach(function (b) {
        var on = !!f[flag];
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
    $$('[data-act="toggle-flag"][data-flag="favsOnly"] .chip-count').forEach(function (b) {
      b.textContent = String(state.favs.length);
    });
  }

  function updateFeedChrome() {
    var chips = $('#chipsZone');
    if (chips) { chips.outerHTML = chipsHtml(); }
    var head = $('.feed-head');
    if (head) { head.outerHTML = feedHeadHtml(); }
    syncFilterRowChrome();
    syncFilterButton();
    updateSearchPanel();
  }

  function syncFilterButton() {
    var badge = $('#quickFilterBadge');
    if (!badge) { return; }
    var n = activeFilterCount();
    if (n) {
      badge.textContent = String(n);
      badge.removeAttribute('hidden');
    } else {
      badge.textContent = '';
      badge.setAttribute('hidden', 'hidden');
    }
  }

  function updateResultsSlot() {
    var zone = $('#resultsZone');
    if (!zone) { return; }
    zone.innerHTML = feedListHtml();
  }

  function onQueryChange() {
    resetPage();
    state.deckIndex = 0;
    saveFilters();
    updateFeedChrome();
    updateResultsSlot();
    syncFilterSheetChrome();
  }

  /* =========================================================
     11. Sheet filter
     ========================================================= */
  function optionHtml(act, key, value, label, count, active) {
    return '<button type="button" class="option' + (active ? ' is-active' : '') + '" data-act="' + act + '" data-' + key + '="' + esc(value) + '" aria-pressed="' + !!active + '">' +
      esc(label) + (typeof count === 'number' ? '<span class="opt-count">' + count + '</span>' : '') +
      '</button>';
  }

  function renderFilterSheet() {
    var body = $('#filterBody');
    var foot = $('#filterFoot');
    if (!body || !foot) { return; }
    var f = state.filters;

    /* Kategori */
    var catHtml = optionHtml('set-cat', 'cat', 'all', 'Semua', categoryCount('all'), f.cat === 'all');
    D.categories.forEach(function (c) {
      catHtml += optionHtml('set-cat', 'cat', c.id, c.label, categoryCount(c.id), f.cat === c.id);
    });

    /* Brand populer */
    var brandHtml = D.brands.map(function (b) {
      var active = f.brand === b.id;
      var n = brandCount(b.id);
      return '<button type="button" class="brand-card' + (active ? ' is-active' : '') + '" data-act="filter-brand" data-brand="' + b.id + '" aria-pressed="' + active + '">' +
        '<span class="brand-letter" style="--h1:' + b.hue + ';--h2:' + (b.hue + 38) + '" aria-hidden="true">' + esc(b.letter) + '</span>' +
        '<span class="brand-card-text"><strong>' + esc(b.name) + '</strong><small>' + n + ' lapak</small></span>' +
        '</button>';
    }).join('');

    /* Tipe & kurasi */
    var typeHtml = optionHtml('set-kind', 'kind', 'all', 'Semua', null, f.kind === 'all') +
      optionHtml('set-kind', 'kind', 'jual', 'Jual', null, f.kind === 'jual') +
      optionHtml('set-kind', 'kind', 'cari', 'Cari', null, f.kind === 'cari') +
      '<button type="button" class="option' + (f.foto ? ' is-active' : '') + '" data-act="toggle-flag" data-flag="foto" aria-pressed="' + f.foto + '">Ada Foto</button>' +
      '<button type="button" class="option' + (f.curated ? ' is-active' : '') + '" data-act="toggle-flag" data-flag="curated" aria-pressed="' + f.curated + '">Terkurasi</button>' +
      '<button type="button" class="option' + (f.favsOnly ? ' is-active' : '') + '" data-act="toggle-flag" data-flag="favsOnly" aria-pressed="' + f.favsOnly + '">Favorit<span class="opt-count">' + state.favs.length + '</span></button>';

    /* Harga */
    var priceHtml = '';
    [['all', 'Semua'], ['has', 'Ada Harga'], ['25', '≤25rb'], ['50', '≤50rb'], ['100', '≤100rb']].forEach(function (row) {
      priceHtml += optionHtml('filter-price', 'price', row[0], row[1], null, effectivePriceFilter(f) === row[0]);
    });

    /* Urutkan */
    var sortHtml = '';
    [['new', 'Terbaru'], ['cheap', 'Termurah'], ['busy', 'Paling Ramai']].forEach(function (row) {
      sortHtml += optionHtml('filter-sort', 'sort', row[0], row[1], null, f.sort === row[0]);
    });

    body.innerHTML =
      '<div class="filter-group">' +
      '<p class="filter-label">Kategori</p>' +
      '<div class="option-row">' + catHtml + '</div>' +
      '</div>' +

      (D.brands.length
        ? '<div class="filter-group">' +
          '<p class="filter-label">Layanan &amp; Brand populer <span>pilih satu</span></p>' +
          '<div class="brand-grid">' + brandHtml + '</div>' +
          '</div>'
        : '') +

      '<div class="filter-group">' +
      '<p class="filter-label">Tipe &amp; Kurasi</p>' +
      '<div class="option-row">' + typeHtml + '</div>' +
      '</div>' +

      '<div class="filter-group">' +
      '<p class="filter-label">Rentang Harga</p>' +
      '<div class="option-row">' + priceHtml + '</div>' +
      '<div class="price-inputs">' +
      '<div class="field"><label for="filterMin">Harga Min</label><div class="input-wrap"><span class="prefix">Rp</span><input id="filterMin" type="number" inputmode="numeric" min="0" placeholder="0" value="' + esc(f.priceMin) + '" /></div></div>' +
      '<div class="field"><label for="filterMax">Harga Maks</label><div class="input-wrap"><span class="prefix">Rp</span><input id="filterMax" type="number" inputmode="numeric" min="0" placeholder="1000000" value="' + esc(f.priceMax) + '" /></div></div>' +
      '</div>' +
      '</div>' +

      '<div class="filter-group">' +
      '<p class="filter-label">Urutkan</p>' +
      '<div class="option-row">' + sortHtml + '</div>' +
      '</div>';

    foot.innerHTML =
      '<button class="btn-ghost" type="button" data-act="reset-all">Reset</button>' +
      '<button class="btn-primary" type="button" data-act="apply-filter">Tampilkan ' + filteredPosts().length + ' Lapak</button>';
  }

  function syncFilterSheetChrome() {
    var f = state.filters;
    [['set-cat', 'cat'], ['set-kind', 'kind'], ['filter-price', 'price'], ['filter-sort', 'sort']].forEach(function (pair) {
      $$('[data-act="' + pair[0] + '"]').forEach(function (b) {
        var val = b.getAttribute('data-' + pair[1]);
        var on = pair[0] === 'filter-price'
          ? val === effectivePriceFilter(f)
          : val === f[pair[1]];
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
    });
    $$('.brand-card').forEach(function (b) {
      var id = b.getAttribute('data-brand');
      var on = id === f.brand;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      var count = b.querySelector('small');
      if (count) { count.textContent = brandCount(id) + ' lapak'; }
    });
    $$('.option[data-act="set-cat"]').forEach(function (b) {
      var count = b.querySelector('.opt-count');
      if (count) { count.textContent = String(categoryCount(b.getAttribute('data-cat'))); }
    });
    var applyBtn = $('[data-act="apply-filter"]');
    if (applyBtn) { applyBtn.textContent = 'Tampilkan ' + filteredPosts().length + ' Lapak'; }
    var minField = $('#filterMin');
    var maxField = $('#filterMax');
    if (minField) { minField.value = f.priceMin || ''; }
    if (maxField) { maxField.value = f.priceMax || ''; }
  }

  function afterFilterChange() {
    resetPage();
    state.deckIndex = 0;
    saveFilters();
    updateFeedChrome();
    updateResultsSlot();
    syncFilterSheetChrome();
  }

  /* =========================================================
     12. Sheet login / klaim handle / akun
     ========================================================= */
  function renderLoginSheet() {
    var body = $('#loginBody');
    if (!body) { return; }
    var tab = state.login.tab;
    var tabs = '<div class="login-tabs" role="tablist">' +
      '<button type="button" role="tab" class="' + (tab === 'masuk' ? 'is-active' : '') + '" data-act="login-tab" data-tab="masuk" aria-selected="' + (tab === 'masuk') + '">Masuk</button>' +
      '<button type="button" role="tab" class="' + (tab === 'klaim' ? 'is-active' : '') + '" data-act="login-tab" data-tab="klaim" aria-selected="' + (tab === 'klaim') + '">Klaim Handle</button>' +
      '</div>';

    var oauth = '<div class="divider">atau</div>' +
      '<div class="oauth-row">' +
      '<button class="oauth-btn" type="button" disabled aria-disabled="true">Akun X<small>segera hadir</small></button>' +
      '<button class="oauth-btn" type="button" disabled aria-disabled="true">Google<small>segera hadir</small></button>' +
      '</div>';

    var form;
    if (tab === 'klaim') {
      form = '<form class="login-form" id="claimForm" novalidate>' +
        '<div class="field"><label for="claimHandle">Handle X / Akun</label>' +
        '<div class="input-wrap"><span class="prefix">@</span><input id="claimHandle" name="handle" type="text" placeholder="handlepilihanmu" autocomplete="username" autocapitalize="none" spellcheck="false" /></div></div>' +
        '<div class="field"><label for="claimPin">Buat PIN Akses</label>' +
        '<div class="input-wrap"><input id="claimPin" name="pin" type="password" inputmode="numeric" maxlength="12" placeholder="Minimal 4 digit" autocomplete="new-password" /></div></div>' +
        '<p class="form-error" id="loginError" hidden></p>' +
        '<button class="btn-primary" type="submit">Klaim &amp; Daftar Lapak →</button>' +
        oauth +
        '<p class="form-note">Akun disimpan di database server. PIN di-hash dengan scrypt, tidak pernah disimpan sebagai teks biasa. Jangan pakai PIN yang sama dengan akun pentingmu.</p>' +
        '</form>';
    } else {
      form = '<form class="login-form" id="loginForm" novalidate>' +
        '<div class="field"><label for="loginHandle">Handle X / Akun</label>' +
        '<div class="input-wrap"><span class="prefix">@</span><input id="loginHandle" name="handle" type="text" placeholder="handlekamu" autocomplete="username" autocapitalize="none" spellcheck="false" value="' + esc(state.login.handle || '') + '" /></div></div>' +
        '<div class="field"><label for="loginPin">PIN Akses</label>' +
        '<div class="input-wrap"><input id="loginPin" name="pin" type="password" inputmode="numeric" maxlength="12" placeholder="Minimal 4 digit" autocomplete="current-password" /></div></div>' +
        '<div class="form-row"><span class="tiny muted">PIN diverifikasi oleh server.</span>' +
        '<button type="button" class="link-btn" data-act="forgot-pin">Lupa PIN?</button></div>' +
        '<p class="form-error" id="loginError" hidden></p>' +
        '<button class="btn-primary" type="submit">Masuk Sekarang →</button>' +
        oauth +
        '<p class="form-note">Sesi disimpan sebagai cookie HttpOnly. Belum punya akun? Pakai tab <strong>Klaim Handle</strong>.</p>' +
        '</form>';
    }

    body.innerHTML = tabs + form;
  }

  function setLoginError(msg) {
    var box = $('#loginError');
    if (!box) { return; }
    box.textContent = msg || '';
    if (msg) { box.removeAttribute('hidden'); } else { box.setAttribute('hidden', 'hidden'); }
  }

  function setDmError(msg) {
    var box = $('#dmError');
    if (!box) { return; }
    box.textContent = msg || '';
    if (msg) { box.removeAttribute('hidden'); } else { box.setAttribute('hidden', 'hidden'); }
  }

  function setFormBusy(form, busy) {
    var btn = form ? form.querySelector('button[type="submit"]') : null;
    if (!btn) { return; }
    if (busy) {
      btn.setAttribute('data-label', btn.textContent);
      btn.disabled = true;
      btn.textContent = 'Memproses…';
    } else {
      btn.disabled = false;
      if (btn.getAttribute('data-label')) { btn.textContent = btn.getAttribute('data-label'); }
    }
  }

  function renderAccountSheet() {
    var body = $('#accountBody');
    if (!body) { return; }
    if (!state.session) {
      body.innerHTML = '<p class="muted">Belum masuk. Silakan masuk atau klaim handle dulu.</p>';
      return;
    }
    var handle = state.session.handle;
    var prof = D.storeByHandle(handle);
    var name = prof ? prof.name : (state.session.name || handle);
    body.innerHTML =
      '<div class="sk-row" style="gap:12px;margin-bottom:14px">' +
      avatarHtml(name, prof ? prof.hue : 32, 'sm') +
      '<div><strong style="font-size:15px">' + esc(name) + '</strong>' +
      '<div class="tiny muted">@' + esc(handle) + '</div></div>' +
      '</div>' +
      '<div class="option-row" style="flex-direction:column;align-items:stretch">' +
      '<a class="option" href="#/profil/' + esc(handle) + '" data-act="sheet-close" style="justify-content:center">Lihat Profil Saya</a>' +
      '<a class="option" href="#/toko/' + esc(handle) + '" data-act="sheet-close" style="justify-content:center">Halaman Toko</a>' +
      '<button class="option" type="button" data-act="logout" style="justify-content:center">Keluar</button>' +
      '</div>' +
      '<p class="form-note" style="margin-top:12px">Sesi login disimpan sebagai cookie HttpOnly. Akun dan favorit tersimpan di database server.</p>';
  }

  /* =========================================================
     13. Pesan langsung (DM) di dalam situs
     ========================================================= */
  function renderDmSheet() {
    var body = $('#dmBody');
    var sub = $('#dmSub');
    if (!body) { return; }
    var handle = state.dm.handle;

    if (sub) {
      sub.textContent = handle ? 'Pesan ke @' + handle + ' · tetap di Lapak Kini' : 'Pesan tetap di Lapak Kini';
    }

    if (!state.session) {
      body.innerHTML =
        '<p class="dm-empty">Masuk dulu untuk mengirim pesan langsung.</p>' +
        '<button class="btn-primary" type="button" data-act="login-open" style="width:100%">Masuk atau klaim handle</button>';
      return;
    }

    body.innerHTML =
      '<div class="dm-thread" id="dmThread"><p class="dm-empty">Memuat pesan…</p></div>' +
      '<form class="dm-form" id="dmForm" novalidate>' +
      '<p class="form-error" id="dmError" hidden></p>' +
      '<div class="dm-input-row">' +
      '<input id="dmInput" name="message" type="text" maxlength="1000" placeholder="Tulis pesan…" autocomplete="off" aria-label="Tulis pesan" />' +
      '<button class="btn-primary" type="submit">Kirim</button>' +
      '</div>' +
      '</form>';

    loadDm();
  }

  function loadDm() {
    var thread = $('#dmThread');
    if (!thread || !state.dm.handle) { return; }

    apiFetch('/api/messages/' + encodeURIComponent(state.dm.handle)).then(function (data) {
      var list = data.messages || [];
      if (!list.length) {
        thread.innerHTML = '<p class="dm-empty">Belum ada pesan. Mulai percakapan dengan @' + esc(state.dm.handle) + '.</p>';
        return;
      }
      thread.innerHTML = list.map(function (m) {
        var mine = state.session && m.from === state.session.handle;
        return '<div class="dm-msg' + (mine ? ' dm-msg--me' : '') + '">' +
          '<p>' + esc(m.body) + '</p>' +
          '<span>' + esc(relTime(m.minutesAgo)) + '</span>' +
          '</div>';
      }).join('');
      thread.scrollTop = thread.scrollHeight;
    }).catch(function (err) {
      if (err.status === 401) {
        clearSessionCache();
        renderDmSheet();
        return;
      }
      thread.innerHTML = '<p class="form-error">' + esc(err.message || 'Gagal memuat pesan.') + '</p>';
    });
  }

  function openDm(handle) {
    var target = normalizeHandle(handle);
    if (!target) { return; }
    state.dm.handle = target;

    if (!state.session) {
      toast('Masuk dulu untuk mengirim pesan');
      state.dm.afterLogin = target;
      state.login.tab = 'masuk';
      renderLoginSheet();
      openSheet('loginSheet');
      return;
    }

    renderDmSheet();
    openSheet('dmSheet');
  }

  /* =========================================================
     14. Lightbox
     ========================================================= */
  function findPost(id) {
    var all = state.newBatch.concat(D.posts);
    for (var i = 0; i < all.length; i++) {
      if (all[i].id === id) { return all[i]; }
    }
    return null;
  }

  function renderLightbox() {
    var p = findPost(state.zoom.id);
    var stage = $('#lightboxStage');
    var cap = $('#lightboxCaption');
    if (!p || !stage) { return; }
    var imgs = p.images.length ? p.images : [{ h1: p.hue, h2: p.hue + 42, label: p.catLabel }];
    var idx = Math.max(0, Math.min(state.zoom.index, imgs.length - 1));
    state.zoom.index = idx;
    var im = imgs[idx];
    stage.style.setProperty('--h1', im.h1);
    stage.style.setProperty('--h2', im.h2);
    stage.setAttribute('data-label', im.label);
    if (cap) {
      cap.textContent = im.label + ' · ' + (idx + 1) + ' / ' + imgs.length + ' · @' + p.handle;
    }
    var prev = $('.lightbox-nav--prev');
    var next = $('.lightbox-nav--next');
    var many = imgs.length > 1;
    if (prev) { prev.style.display = many ? '' : 'none'; }
    if (next) { next.style.display = many ? '' : 'none'; }
  }

  function openLightbox(id, index) {
    state.zoom = { id: id, index: index || 0 };
    renderLightbox();
    var box = $('#lightbox');
    if (box) { box.classList.add('is-open'); }
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    var box = $('#lightbox');
    if (box) { box.classList.remove('is-open'); }
    document.body.style.overflow = '';
  }

  function stepLightbox(dir) {
    var p = findPost(state.zoom.id);
    if (!p) { return; }
    var total = p.images.length || 1;
    state.zoom.index = (state.zoom.index + dir + total) % total;
    renderLightbox();
  }

  /* =========================================================
     14. Sheet buka / tutup
     ========================================================= */
  var SHEETS = ['filterSheet', 'loginSheet', 'accountSheet', 'dmSheet'];

  function openSheet(id) {
    SHEETS.forEach(function (s) {
      var el = document.getElementById(s);
      if (!el) { return; }
      var on = s === id;
      el.classList.toggle('is-open', on);
      el.setAttribute('aria-hidden', on ? 'false' : 'true');
    });
    var bd = $('#sheetBackdrop');
    if (bd) { bd.classList.add('is-on'); }
    document.body.style.overflow = 'hidden';
  }

  function closeSheets() {
    SHEETS.forEach(function (s) {
      var el = document.getElementById(s);
      if (!el) { return; }
      el.classList.remove('is-open');
      el.setAttribute('aria-hidden', 'true');
    });
    var bd = $('#sheetBackdrop');
    if (bd) { bd.classList.remove('is-on'); }
    if (!$('#lightbox') || !$('#lightbox').classList.contains('is-open')) {
      document.body.style.overflow = '';
    }
  }

  /* =========================================================
     15. Data sesi
     ========================================================= */
  function normalizeHandle(v) {
    return String(v || '').trim().replace(/^@+/, '').toLowerCase();
  }

  function validHandle(h) {
    return /^[a-z0-9_]{2,15}$/.test(h);
  }

  function validPin(p) {
    return /^\d{4,12}$/.test(p);
  }

  function cacheSession(user) {
    state.session = { handle: user.handle, name: user.name, at: Date.now() };
    writeJSON(LS.session, state.session);
  }

  function clearSessionCache() {
    state.session = null;
    try { window.localStorage.removeItem(LS.session); } catch (e) { /* abaikan */ }
  }

  function applyAuth(data) {
    if (!data || !data.user) { return; }
    var localFavs = state.favs.slice();
    cacheSession(data.user);

    if (Array.isArray(data.favorites)) {
      var serverFavs = data.favorites.slice();
      var merged = serverFavs.slice();
      localFavs.forEach(function (id) {
        if (merged.indexOf(id) === -1) { merged.push(id); }
      });
      state.favs = merged;
      saveFavs();

      var extra = localFavs.filter(function (id) {
        return serverFavs.indexOf(id) === -1;
      });
      if (extra.length) {
        apiFetch('/api/favorites/bulk', {
          method: 'POST',
          body: JSON.stringify({ postIds: extra })
        }).catch(function () { /* favorit tetap tersimpan lokal */ });
      }
    }

    syncChrome();
    render();

    if (state.dm.afterLogin) {
      state.dm.handle = state.dm.afterLogin;
      state.dm.afterLogin = '';
      renderDmSheet();
      openSheet('dmSheet');
    }
  }

  function restoreSession() {
    apiFetch('/api/auth/me').then(function (data) {
      applyAuth(data);
    }).catch(function (err) {
      if (err.status === 401) {
        clearSessionCache();
        syncChrome();
        render();
      }
    });
  }

  function loadCatalog() {
    return apiFetch('/api/catalog').then(function (data) {
      D.setCatalog(data);
      state.catalogError = '';
      return true;
    }).catch(function (err) {
      D.setCatalog({ stores: [], posts: [] });
      state.catalogError = err.message || 'Gagal memuat katalog.';
      return false;
    });
  }

  function endSession() {
    clearSessionCache();
    state.favs = [];
    saveFavs();
    apiFetch('/api/auth/logout', { method: 'POST' }).catch(function () { /* sesi lokal tetap berakhir */ });
  }


  /* =========================================================
     16. Router
     ========================================================= */
  var profilTimer = null;

  function parseHash() {
    var raw = location.hash || '#/';
    var path = raw.replace(/^#/, '');
    path = path.replace(/^\/+/, '');
    var parts = [];
    try {
      parts = path.split('/').filter(Boolean).map(function (p) { return decodeURIComponent(p); });
    } catch (e) {
      parts = path.split('/').filter(Boolean);
    }
    if (!parts.length) { return { name: 'landing', parts: [] }; }
    var head = String(parts[0]).toLowerCase();
    if (head === 'beranda') { return { name: 'beranda', parts: [] }; }
    if (head === 'profil') { return { name: 'profil', parts: parts.slice(1) }; }
    if (head === 'toko') {
      return parts.length > 1
        ? { name: 'store', parts: parts.slice(1) }
        : { name: 'toko', parts: [] };
    }
    if (head === 'landing') { return { name: 'landing', parts: [] }; }
    return { name: 'unknown', parts: parts };
  }

  function loadProfil(handle) {
    state.profil.handle = handle;
    state.profil.tab = 'terbaru';
    state.profil.loading = true;
    renderProfilZone();
    clearTimeout(profilTimer);
    profilTimer = setTimeout(function () {
      state.profil.loading = false;
      renderProfilZone();
    }, 520);
  }

  function renderProfilZone() {
    var zone = $('#profilZone');
    if (zone) { zone.innerHTML = profilBodyHtml(); }
  }

  function routeChanged() {
    state.route = parseHash();
    var r = state.route;

    if (r.name === 'profil') {
      var h = normalizeHandle(r.parts[0]);
      if (h) {
        loadProfil(h);
      } else if (state.session) {
        loadProfil(normalizeHandle(state.session.handle));
      } else {
        state.profil.handle = '';
        state.profil.loading = false;
      }
    } else if (r.name === 'store') {
      state.store.handle = normalizeHandle(r.parts[0]);
      state.store.tab = 'lapak';
      state.store.filter = 'semua';
    } else if (r.name === 'toko') {
      state.toko.q = state.toko.q || '';
    }

    lastStickyY = 0;
    stickyUp = false;
    render();
    window.scrollTo(0, 0);
    syncSticky();
    showNewBanner();
  }

  function render() {
    var main = $('#main');
    if (!main) { return; }
    var html;
    switch (state.route.name) {
      case 'profil': html = profilHtml(); break;
      case 'toko': html = tokoListHtml(); break;
      case 'store': html = storeDetailHtml(); break;
      case 'beranda': html = berandaHtml(); break;
      case 'landing': html = landingHtml(); break;
      default: html = notFoundHtml() + footerHtml();
    }
    main.innerHTML = html;
    syncChrome();
    syncSticky();
  }

  function goTo(hash) {
    if (location.hash === hash) { routeChanged(); } else { location.hash = hash; }
  }

  function syncChrome() {
    var app = $('#app');
    if (app) { app.classList.toggle('is-landing', state.route.name === 'landing'); }

    var map = { beranda: 'navHome', profil: 'navProfile', toko: 'navStore', store: 'navStore' };
    $$('.nav-item').forEach(function (el) { el.classList.remove('is-active'); });
    var target = document.getElementById(map[state.route.name] || '');
    if (target) { target.classList.add('is-active'); }

    var add = $('#navAdd');
    var addLabel = $('#navAddLabel');
    if (add) {
      if (state.session) {
        add.classList.add('is-account');
        add.setAttribute('data-act', 'account-open');
        add.setAttribute('aria-label', 'Buka akun @' + state.session.handle);
        if (addLabel) { addLabel.textContent = 'Akun'; }
      } else {
        add.classList.remove('is-account');
        add.setAttribute('data-act', 'login-open');
        add.setAttribute('aria-label', 'Daftar atau masuk');
        if (addLabel) { addLabel.textContent = 'Daftar'; }
      }
    }

    var btn = $('#btnLogin');
    if (!btn) { return; }
    if (state.session) {
      btn.textContent = '@' + state.session.handle;
      btn.classList.add('is-account');
      btn.setAttribute('data-act', 'account-open');
    } else {
      btn.textContent = 'Masuk';
      btn.classList.remove('is-account');
      btn.setAttribute('data-act', 'login-open');
    }
  }

  var lastStickyY = 0;
  var stickyUp = false;

  function syncSticky() {
    var bar = $('#stickyBar');
    if (!bar) { return; }
    var y = window.scrollY || 0;
    var input = $('#stickySearch');
    var typing = input && document.activeElement === input;
    var delta = y - lastStickyY;
    if (Math.abs(delta) > 6) {
      stickyUp = delta < 0;
      lastStickyY = y;
    }
    var on = state.route.name === 'beranda' && y > 300 && (stickyUp || typing);
    bar.classList.toggle('is-on', on);
    bar.setAttribute('aria-hidden', on ? 'false' : 'true');
    if (input && !typing) { input.value = state.filters.q || ''; }
  }

  function rerenderKeepingFocus() {
    var active = document.activeElement;
    var id = active && active.id ? active.id : '';
    var pos = null;
    try {
      if (active && typeof active.selectionStart === 'number') { pos = active.selectionStart; }
    } catch (e) { pos = null; }
    var scroll = window.scrollY;
    render();
    window.scrollTo(0, scroll);
    if (!id) { return; }
    var el = document.getElementById(id);
    if (!el) { return; }
    try {
      el.focus();
      if (pos !== null && typeof el.setSelectionRange === 'function') { el.setSelectionRange(pos, pos); }
    } catch (e2) { /* abaikan */ }
  }

  /* =========================================================
     17. Banner lapak baru (simulasi dari data lokal)
     ========================================================= */
  state.pendingPosts = [];

  function showNewBanner() {
    var box = $('#newBanner');
    var text = $('#newBannerText');
    if (!box || !text) { return; }
    var n = state.pendingPosts.length;
    if (!n || state.route.name !== 'beranda') {
      box.classList.remove('is-on');
      return;
    }
    text.textContent = 'Ada ' + n + ' lapak baru masuk';
    box.classList.add('is-on');
  }

  function hideNewBanner() {
    var box = $('#newBanner');
    if (box) { box.classList.remove('is-on'); }
  }

  /* =========================================================
     18. Ambil lapak baru
     ========================================================= */
  function mergeNewPosts() {
    if (!state.pendingPosts.length) { return; }
    var n = state.pendingPosts.length;
    state.newBatch = state.pendingPosts.concat(state.newBatch);
    state.pendingPosts = [];
    hideNewBanner();
    resetPage();
    state.deckIndex = 0;
    if (state.route.name === 'beranda') {
      updateFeedChrome();
      updateResultsSlot();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
    toast(n + ' lapak baru ditambahkan ke feed');
  }

  /* =========================================================
     19. Deck: geser dengan pointer (sentuh & mouse)
     ========================================================= */
  var drag = null;

  function deckCurrent() {
    var list = filteredPosts();
    var total = Math.min(list.length, MAX_ITEMS);
    if (!total) { return null; }
    var idx = Math.min(Math.max(state.deckIndex, 0), total - 1);
    return { post: list[idx], index: idx, total: total };
  }

  function deckSkip() {
    var cur = deckCurrent();
    if (!cur) { return; }
    if (cur.total <= 1) { toast('Hanya ada satu lapak di deck ini'); return; }
    state.deckIndex = (cur.index + 1) % cur.total;
    if (state.deckIndex === 0) { toast('Semua lapak sudah dilewati, mulai dari awal'); }
    updateResultsSlot();
  }

  function deckOpen() {
    var cur = deckCurrent();
    if (!cur) { return; }
    openExternal(cur.post.url);
    toast('Membuka postingan di X');
  }

  function onPointerDown(e) {
    var card = e.target && e.target.closest ? e.target.closest('#deckCard') : null;
    if (!card) { return; }
    if (e.target.closest('a, button')) { return; }
    drag = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, card: card, vertical: false };
    card.style.transition = 'none';
  }

  function onPointerMove(e) {
    if (!drag) { return; }
    var dx = e.clientX - drag.x;
    var dy = e.clientY - drag.y;
    if (!drag.moved && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
      drag.moved = true;
      drag.vertical = Math.abs(dy) > Math.abs(dx);
    }
    if (drag.vertical) { return; }
    drag.dx = dx;
    drag.dy = dy;
    drag.card.style.transform = 'translate(' + dx + 'px,' + (dy * 0.12) + 'px) rotate(' + (dx / 24) + 'deg)';
    var skip = document.getElementById('stampSkip');
    var open = document.getElementById('stampOpen');
    if (skip) { skip.style.opacity = dx < -18 ? String(Math.min(1, Math.abs(dx) / 110)) : '0'; }
    if (open) { open.style.opacity = dx > 18 ? String(Math.min(1, dx / 110)) : '0'; }
  }

  function finishDrag() {
    if (!drag) { return; }
    var card = drag.card;
    var dx = drag.dx;
    var vertical = drag.vertical;
    drag = null;
    var skip = document.getElementById('stampSkip');
    var open = document.getElementById('stampOpen');
    if (skip) { skip.style.opacity = '0'; }
    if (open) { open.style.opacity = '0'; }
    if (!card) { return; }
    card.style.transition = 'transform 0.26s ease, opacity 0.26s ease';

    if (!vertical && dx <= -90) {
      card.style.transform = 'translate(-120%, 0) rotate(-14deg)';
      card.style.opacity = '0';
      setTimeout(deckSkip, 180);
      return;
    }
    if (!vertical && dx >= 90) {
      var cur = deckCurrent();
      card.style.transform = 'translate(120%, 0) rotate(14deg)';
      card.style.opacity = '0';
      if (cur) { openExternal(cur.post.url); }
      setTimeout(function () {
        if (cur && cur.total > 1) { state.deckIndex = (cur.index + 1) % cur.total; }
        updateResultsSlot();
      }, 190);
      return;
    }
    card.style.transform = '';
    card.style.opacity = '';
  }

  /* =========================================================
     20. Reset
     ========================================================= */
  function resetFilters(keepView) {
    state.filters = baseFilters();
    if (!keepView) { state.view = 'timeline'; }
    resetPage();
    state.deckIndex = 0;
    saveFilters();
  }

  function backToTop() {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /* =========================================================
     21. Aksi
     ========================================================= */
  function handleAction(act, el) {
    var cat, flag, handle, prof;

    switch (act) {
      case 'nav':
        closeSheets();
        break;

      case 'sheet-close':
        closeSheets();
        break;

      case 'refresh': {
        var btn = $('#btnRefresh');
        if (btn) {
          btn.classList.add('is-spinning');
          setTimeout(function () { btn.classList.remove('is-spinning'); }, 700);
        }
        if (state.route.name === 'beranda') {
          resetPage();
          state.deckIndex = 0;
          render();
        }
        toast(state.route.name === 'landing' ? 'Halaman disegarkan' : 'Feed disegarkan');
        break;
      }

      case 'login-open':
        state.login.tab = 'masuk';
        renderLoginSheet();
        openSheet('loginSheet');
        break;

      case 'account-open':
        renderAccountSheet();
        openSheet('accountSheet');
        break;

      case 'login-tab':
        state.login.tab = el.getAttribute('data-tab') || 'masuk';
        renderLoginSheet();
        break;

      case 'forgot-pin':
        toast('PIN tidak bisa dipulihkan. Buat akun baru atau hubungi pengelola.');
        break;

      case 'logout':
        endSession();
        closeSheets();
        syncChrome();
        render();
        toast('Kamu sudah keluar');
        break;

      case 'filter-open':
        renderFilterSheet();
        openSheet('filterSheet');
        break;

      case 'apply-filter':
        closeSheets();
        break;

      case 'filter-brand':
        state.filters.brand = state.filters.brand === el.getAttribute('data-brand') ? 'all' : el.getAttribute('data-brand');
        afterFilterChange();
        break;

      case 'filter-price':
        state.filters.price = el.getAttribute('data-price');
        if (state.filters.price !== 'custom') {
          state.filters.priceMin = '';
          state.filters.priceMax = '';
          var minEl = $('#filterMin');
          var maxEl = $('#filterMax');
          if (minEl) { minEl.value = ''; }
          if (maxEl) { maxEl.value = ''; }
        }
        afterFilterChange();
        break;

      case 'filter-sort':
        state.filters.sort = el.getAttribute('data-sort');
        afterFilterChange();
        break;

      case 'set-cat':
        cat = el.getAttribute('data-cat');
        state.filters.cat = (state.filters.cat === cat && cat !== 'all') ? 'all' : cat;
        afterFilterChange();
        break;

      case 'set-kind':
        state.filters.kind = el.getAttribute('data-kind');
        afterFilterChange();
        break;

      case 'toggle-flag':
        flag = el.getAttribute('data-flag');
        if (flag === 'foto' || flag === 'curated' || flag === 'favsOnly') {
          state.filters[flag] = !state.filters[flag];
          afterFilterChange();
        }
        break;

      case 'set-view':
        state.view = el.getAttribute('data-view') === 'swipe' ? 'swipe' : 'timeline';
        state.deckIndex = 0;
        updateFeedChrome();
        updateResultsSlot();
        break;

      case 'reset-all':
        resetFilters(true);
        render();
        renderFilterSheet();
        toast('Filter direset');
        break;

      case 'clear-q':
        state.filters.q = '';
        resetPage();
        saveFilters();
        render();
        var qf = $('#qField');
        if (qf) { qf.focus(); }
        break;

      case 'scroll-top':
      case 'deck-skip-top':
        backToTop();
        break;

      case 'load-more':
        state.shown = Math.min(state.shown + PAGE_SIZE, MAX_ITEMS);
        updateResultsSlot();
        break;

      case 'save': {
        var id = el.getAttribute('data-id');
        var idx = state.favs.indexOf(id);
        var nowOn;
        if (idx === -1) { state.favs.unshift(id); nowOn = true; } else { state.favs.splice(idx, 1); nowOn = false; }
        saveFavs();
        if (state.session) {
          var favRequest = nowOn
            ? apiFetch('/api/favorites', { method: 'POST', body: JSON.stringify({ postId: id }) })
            : apiFetch('/api/favorites/' + encodeURIComponent(id), { method: 'DELETE' });
          favRequest.catch(function (err) {
            if (err.status === 401) {
              clearSessionCache();
              syncChrome();
              render();
            }
          });
        }
        $$('[data-act="save"][data-id="' + id.replace(/"/g, '\\"') + '"]').forEach(function (b) {
          b.classList.toggle('is-on', nowOn);
          b.setAttribute('aria-pressed', nowOn ? 'true' : 'false');
          var label = b.querySelector('span');
          if (label) { label.textContent = nowOn ? 'Tersimpan' : 'Simpan'; }
        });
        var favChip = $('[data-act="toggle-flag"][data-flag="favsOnly"] .chip-count');
        if (favChip) { favChip.textContent = String(state.favs.length); }
        if (state.filters.favsOnly && !state.favs.length) {
          state.filters.favsOnly = false;
          saveFilters();
          updateFeedChrome();
          updateResultsSlot();
          toast('Favorit kosong — filter Favorit dimatikan');
          break;
        }
        toast(nowOn ? 'Disimpan ke favorit' : 'Dihapus dari favorit');
        if (state.filters.favsOnly) { updateResultsSlot(); }
        break;
      }

      case 'zoom':
        openLightbox(el.getAttribute('data-id'), Number(el.getAttribute('data-idx')) || 0);
        break;

      case 'dm-open':
        openDm(el.getAttribute('data-handle'));
        break;

      case 'lightbox-close':
        closeLightbox();
        break;

      case 'lightbox-prev':
        stepLightbox(-1);
        break;

      case 'lightbox-next':
        stepLightbox(1);
        break;

      case 'search-tag':
        state.filters.q = el.getAttribute('data-tag') || '';
        resetPage();
        saveFilters();
        render();
        backToTop();
        break;

      case 'copy':
        copyText(el.getAttribute('data-text') || '', 'Disalin');
        break;

      case 'copy-link':
        copyText(location.href, 'Link disalin');
        break;

      case 'profil-check': {
        var field = $('#profilField');
        var val = normalizeHandle(field ? field.value : '');
        if (!val) { toast('Masukkan handle dulu'); break; }
        if (!validHandle(val)) { toast('Handle hanya huruf, angka, dan garis bawah (2-15 karakter)'); break; }
        goTo('#/profil/' + encodeURIComponent(val));
        break;
      }

      case 'profil-demo':
        goTo('#/profil/');
        break;

      case 'profil-clear':
        state.profil.handle = '';
        state.profil.tab = 'terbaru';
        state.profil.loading = false;
        if (state.route.name === 'profil' && location.hash !== '#/profil') {
          try { history.replaceState(null, '', '#/profil'); } catch (err) { location.hash = '#/profil'; }
          state.route = parseHash();
        }
        render();
        break;

      case 'profil-tab':
        state.profil.tab = el.getAttribute('data-tab') || 'terbaru';
        renderProfilZone();
        break;

      case 'toko-clear':
        state.toko.q = '';
        rerenderKeepingFocus();
        break;

      case 'store-tab':
        state.store.tab = el.getAttribute('data-tab') || 'lapak';
        state.store.filter = 'semua';
        render();
        break;

      case 'store-filter':
        state.store.filter = el.getAttribute('data-filter') || 'semua';
        render();
        break;

      case 'store-refresh':
        toast('Toko disegarkan');
        render();
        break;

      case 'go-toko':
        location.hash = '#/toko';
        break;

      case 'deck-skip':
        deckSkip();
        break;

      case 'deck-open':
        deckOpen();
        break;

      case 'banner-view':
        mergeNewPosts();
        break;

      default:
        break;
    }
  }

  /* =========================================================
     22. Event global
     ========================================================= */
  function bindEvents() {
    document.addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
      if (!el) { return; }
      var act = el.getAttribute('data-act');
      if (!act) { return; }
      handleAction(act, el);
    });

    document.addEventListener('input', function (e) {
      var t = e.target;
      if (!t || !t.id) { return; }

      if (t.id === 'qField') {
        state.filters.q = t.value;
        onQueryChange();
        return;
      }
      if (t.id === 'stickySearch') {
        state.filters.q = t.value;
        if (state.route.name !== 'beranda') {
          saveFilters();
          goTo('#/beranda');
          return;
        }
        var qf = $('#qField');
        if (qf) { qf.value = t.value; }
        onQueryChange();
        return;
      }
      if (t.id === 'tokoField') {
        state.toko.q = t.value;
        rerenderKeepingFocus();
        return;
      }
      if (t.id === 'filterMin' || t.id === 'filterMax') {
        if (t.id === 'filterMin') { state.filters.priceMin = t.value; } else { state.filters.priceMax = t.value; }
        var mn = String(state.filters.priceMin || '').trim();
        var mx = String(state.filters.priceMax || '').trim();
        state.filters.price = (mn || mx) ? 'custom' : 'all';
        resetPage();
        saveFilters();
        updateFeedChrome();
        updateResultsSlot();
        syncFilterSheetChrome();
        return;
      }
    });

    document.addEventListener('change', function (e) {
      var t = e.target;
      if (t && (t.id === 'filterMin' || t.id === 'filterMax')) { syncFilterSheetChrome(); }
    });

    document.addEventListener('submit', function (e) {
      var form = e.target;
      if (!form || !form.id) { return; }
      e.preventDefault();

      if (form.id === 'dmForm') {
        var dmInput = $('#dmInput');
        var dmText = dmInput ? dmInput.value.trim() : '';
        if (!state.session) { setDmError('Masuk dulu untuk mengirim pesan.'); return; }
        if (!dmText) { setDmError('Pesan tidak boleh kosong.'); return; }
        setDmError('');
        setFormBusy(form, true);
        apiFetch('/api/messages', {
          method: 'POST',
          body: JSON.stringify({ to: state.dm.handle, body: dmText })
        }).then(function () {
          setFormBusy(form, false);
          if (dmInput) { dmInput.value = ''; }
          loadDm();
        }).catch(function (err) {
          setFormBusy(form, false);
          setDmError(err.message || 'Pesan gagal dikirim.');
        });
        return;
      }

      if (form.id === 'loginForm') {
        var handle = normalizeHandle($('#loginHandle') ? $('#loginHandle').value : '');
        var pin = $('#loginPin') ? $('#loginPin').value.trim() : '';
        if (!validHandle(handle)) { setLoginError('Handle hanya huruf, angka, dan garis bawah (2-15 karakter).'); return; }
        if (!validPin(pin)) { setLoginError('PIN minimal 4 digit angka.'); return; }
        setLoginError('');
        setFormBusy(form, true);
        apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ handle: handle, pin: pin })
        }).then(function (data) {
          setFormBusy(form, false);
          closeSheets();
          state.login.tab = 'masuk';
          state.login.handle = handle;
          applyAuth(data);
          toast('Selamat datang, @' + handle);
        }).catch(function (err) {
          setFormBusy(form, false);
          setLoginError(err.message || 'Gagal masuk. Coba lagi.');
        });
        return;
      }

      if (form.id === 'claimForm') {
        var ch = normalizeHandle($('#claimHandle') ? $('#claimHandle').value : '');
        var cp = $('#claimPin') ? $('#claimPin').value.trim() : '';
        if (!validHandle(ch)) { setLoginError('Handle hanya huruf, angka, dan garis bawah (2-15 karakter).'); return; }
        if (!validPin(cp)) { setLoginError('PIN minimal 4 digit angka.'); return; }
        var prof = D.storeByHandle(ch);
        setLoginError('');
        setFormBusy(form, true);
        apiFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({ handle: ch, pin: cp, name: prof ? prof.name : ch })
        }).then(function (data) {
          setFormBusy(form, false);
          closeSheets();
          state.login.tab = 'masuk';
          state.login.handle = ch;
          applyAuth(data);
          loadCatalog().then(function () { render(); });
          toast('Akun @' + ch + ' berhasil dibuat');
        }).catch(function (err) {
          setFormBusy(form, false);
          setLoginError(err.message || 'Gagal membuat akun. Coba lagi.');
        });
        return;
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target && e.target.id === 'profilField') {
        handleAction('profil-check', e.target);
        return;
      }
      if (e.key !== 'Escape') { return; }
      var lb = $('#lightbox');
      if (lb && lb.classList.contains('is-open')) { closeLightbox(); return; }
      closeSheets();
    });

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', finishDrag);
    document.addEventListener('pointercancel', finishDrag);

    var scrollTick = false;
    window.addEventListener('scroll', function () {
      if (scrollTick) { return; }
      scrollTick = true;
      window.requestAnimationFrame(function () {
        syncSticky();
        scrollTick = false;
      });
    }, { passive: true });

    window.addEventListener('hashchange', routeChanged);
  }

  /* =========================================================
     23. Inisialisasi
     ========================================================= */
  function init() {
    var brandName = $('#brandName');
    var brandTagline = $('#brandTagline');
    if (brandName) { brandName.textContent = CONF.siteName || 'Lapak Kini'; }
    if (brandTagline) { brandTagline.textContent = CONF.tagline || 'Direktori lapak'; }
    document.title = (CONF.siteName || 'Lapak Kini') + ' — Direktori Lapak';

    if (brandName) { $('#app').setAttribute('data-site', CONF.siteName || 'Lapak Kini'); }

    bindEvents();
    routeChanged();
    restoreSession();
    loadCatalog().then(function () {
      render();
      syncChrome();
    });

    window.setTimeout(function () {
      var splash = $('#splash');
      if (splash) { splash.classList.add('is-hidden'); }
      state.ready = true;
    }, 850);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
