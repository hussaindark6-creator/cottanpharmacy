/* ==========================================================================
   shopping.js — تجربة التسوق (المرحلة 2) — سكربت كلاسيكي يُحمَّل بعد storefront.js و motion.js
   • كل شيء مبني على بيانات المتجر الفعلية (products/categories/brandsData) ولا يخترع معلومات.
   • لا يكرّر ما هو موجود: يستعمل scoreProductForQuery (smart-search.js) وrenderProductGrid وopenProduct وaddToCart كما هي،
     ويكمّل listing الخاص بالتصميم v2 (DSV2) بدل منافسته (إن فُعِّلت أدوات v2 يُطبَّق هنا التصفية فقط).
   • الخصوصية: المفضلة/السجل/المقارنة/آخر عمليات البحث تُحفظ على جهاز الزبون فقط (localStorage لكل صيدلية)، وفيها زر مسح.
   واجهة عامة: window.Shop = { viewed, rememberSearch, listingTransform, afterProductDetail, compare:{toggle,has,ids,open}, openSuggest }
   ========================================================================== */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  var Shop = root.Shop = root.Shop || {};

  /* ---------- أدوات ---------- */
  function $(id) { return doc.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]; }); }
  function P() { return (typeof products !== 'undefined' && products) ? products : []; }
  function live() { return P().filter(function (p) { return p && p.isDeleted !== true; }); }
  function byId(id) { var a = P(); for (var i = 0; i < a.length; i++) if (String(a[i].id) === String(id)) return a[i]; return null; }
  function inStock(p) { return p.inStock !== false && (p.stockQuantity === undefined || p.stockQuantity > 0); }
  function img(p) { try { return (root.sanitizeUrl ? root.sanitizeUrl(p.imageUrl || '') : '') || ''; } catch (e) { return ''; } }
  function money(n) { try { return typeof fmtPrice === 'function' ? fmtPrice(n) : String(n); } catch (e) { return String(n); } }
  function norm(s) { try { return typeof normalizeArabic === 'function' ? normalizeArabic(s) : String(s || '').toLowerCase(); } catch (e) { return String(s || '').toLowerCase(); } }
  function sk(n) { try { return getStorageKey(n); } catch (e) { return 'saas_x_' + n; } }
  function load(n, d) { try { var v = JSON.parse(localStorage.getItem(sk(n))); return v == null ? d : v; } catch (e) { return d; } }
  function save(n, v) { try { localStorage.setItem(sk(n), JSON.stringify(v)); } catch (e) { /* وضع خاص/ممتلئ: نكمل بلا حفظ */ } }
  function toast(m) { if (typeof root.showToast === 'function') root.showToast(m); }
  function discountOf(p) { var o = Number(p.oldPrice) || 0, n = Number(p.price) || 0; return o > n && n > 0 ? Math.round((1 - n / o) * 100) : 0; }
  function view() { return typeof currentView !== 'undefined' ? currentView : ''; }
  var ICON_CMP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/></svg>';

  /* ---------- 1) سجل المشاهدة ---------- */
  var RV_MAX = 12;
  Shop.viewed = function (id) {
    if (root.Retain && Retain.pref && Retain.pref('history') === false) return;   // الزبون أوقف حفظ السجل
    id = String(id); var a = load('sh_viewed', []).filter(function (x) { return String(x) !== id; }); a.unshift(id); save('sh_viewed', a.slice(0, RV_MAX));
  };
  function viewedList(excludeId) {
    var seen = {}, out = [];
    load('sh_viewed', []).forEach(function (id) { var p = byId(id); if (p && p.isDeleted !== true && !seen[p.id] && String(p.id) !== String(excludeId || '')) { seen[p.id] = 1; out.push(p); } });
    return out;
  }
  function mountRecent(where, host, before) {
    var id = 'shRecent-' + where, el = $(id), list = (root.Retain && Retain.pref && Retain.pref('history') === false) ? [] : viewedList(where === 'product' && typeof currentProductId !== 'undefined' ? currentProductId : '');
    if (!host || !list.length) { if (el) el.remove(); return; }
    var sig = list.map(function (p) { return p.id + ':' + p.price + ':' + inStock(p); }).join('|');
    if (el && el.getAttribute('data-sig') === sig) return;
    if (!el) { el = doc.createElement('section'); el.id = id; el.className = 'sh-recent'; el.setAttribute('aria-label', 'شاهدتها مؤخراً'); }
    el.setAttribute('data-sig', sig);
    el.innerHTML = '<div class="section-head"><button type="button" class="sh-link" data-sh="clear-viewed">مسح السجل</button><h2>شاهدتها مؤخراً</h2></div><div class="product-grid sh-rail" id="shRecentGrid-' + where + '"></div>';
    if (before && before.parentNode === host) host.insertBefore(el, before); else host.appendChild(el);
    if (typeof root.renderProductGrid === 'function') root.renderProductGrid('shRecentGrid-' + where, list.slice(0, 8));
  }
  function refreshRecent() {
    var v = view();
    if (v === 'home') { var h = $('view-home'); if (h) mountRecent('home', h, h.querySelector('[data-home-section="footer"]')); }
    else if (v === 'listing') mountRecent('listing', $('view-listing'), null);
    else if (v === 'product') { var w = $('shSameBrandWrap'); mountRecent('product', $('view-product'), $('tplProductExtra') || null); if (w) { /* الترتيب: مشابهة ← ماركة ← سجل */ } }
  }

  /* ---------- 2) البحث الذكي: اقتراحات أثناء الكتابة ---------- */
  var sg = { el: null, idx: -1, rows: [], open: false, t: 0 };
  Shop.rememberSearch = function (term) {
    term = String(term || '').trim().slice(0, 60); if (!term) return;
    var a = load('sh_searches', []).filter(function (x) { return norm(x) !== norm(term); }); a.unshift(term); save('sh_searches', a.slice(0, 6));
  };
  function lev(a, b, max) {   // Damerau-Levenshtein محدود (التبديل بين حرفين متجاورين = خطأ واحد)
    if (Math.abs(a.length - b.length) > max) return max + 1;
    var d = [], i, j; for (i = 0; i <= a.length; i++) { d[i] = [i]; } for (j = 1; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      var c = a[i - 1] === b[j - 1] ? 0 : 1; d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + c);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  var vocab = null, vocabN = -1;
  function buildVocab() {
    if (vocab && vocabN === P().length) return vocab; var m = {};
    live().forEach(function (p) { [p.name, p.brand].forEach(function (s) { String(s || '').split(/\s+/).forEach(function (w) { var n = norm(w); if (n.length >= 3 && !m[n]) m[n] = w; }); }); });
    vocab = m; vocabN = P().length; return m;
  }
  function didYouMean(q) {
    var toks = norm(q).split(' ').filter(function (t) { return t.length >= 3; }), V = buildVocab(), out = [], changed = false;
    toks.forEach(function (t) {
      if (V[t]) { out.push(V[t]); return; } var best = null, bd = 9, max = t.length >= 7 ? 2 : 1;
      Object.keys(V).forEach(function (w) { var d = lev(t, w, max); if (d <= max && d < bd) { bd = d; best = w; } });
      if (best) { out.push(V[best]); changed = true; } else out.push(t);
    });
    return changed ? out.join(' ') : '';
  }
  function hl(text, q) {
    var t = String(text || ''), toks = q.split(/\s+/).filter(function (x) { return x.length >= 2; }), low = t.toLowerCase(), best = -1, len = 0;
    toks.forEach(function (k) { var i = low.indexOf(k.toLowerCase()); if (i !== -1 && (best === -1 || i < best)) { best = i; len = k.length; } });
    return best === -1 ? esc(t) : esc(t.slice(0, best)) + '<mark>' + esc(t.slice(best, best + len)) + '</mark>' + esc(t.slice(best + len));
  }
  function ensurePanel() {
    if (sg.el) return sg.el; var d = doc.createElement('div'); d.id = 'shSuggest'; d.className = 'sh-suggest'; d.setAttribute('role', 'listbox'); d.setAttribute('aria-label', 'اقتراحات البحث'); d.hidden = true; doc.body.appendChild(d); sg.el = d;
    d.addEventListener('mousedown', function (e) { e.preventDefault(); });   // لا يفقد الحقل التركيز قبل النقر
    d.addEventListener('click', onPanelClick); return d;
  }
  function place() {
    var inp = $('mainSearchInput'); if (!inp || !sg.el) return; var box = inp.closest('.search-bar') || inp, r = box.getBoundingClientRect();
    sg.el.style.top = Math.round(r.bottom + 8) + 'px'; sg.el.style.left = Math.max(8, Math.round(r.left)) + 'px'; sg.el.style.width = Math.min(Math.round(r.width), root.innerWidth - 16) + 'px';
    sg.el.style.maxHeight = Math.max(220, root.innerHeight - r.bottom - 24) + 'px';
  }
  function setOpen(o) {
    var inp = $('mainSearchInput'); sg.open = o; if (!sg.el) return; sg.el.hidden = !o; if (inp) { inp.setAttribute('aria-expanded', o ? 'true' : 'false'); if (!o) inp.removeAttribute('aria-activedescendant'); }
    if (o) place(); else sg.idx = -1;
  }
  function rowHtml(r, i) {
    if (r.kind === 'product') {
      var p = r.p, im = img(p), st = inStock(p), d = discountOf(p);
      return '<div class="sh-row sh-prod" role="option" id="shOpt' + i + '" data-i="' + i + '"><span class="sh-th">' + (im ? '<img src="' + esc(im) + '" alt="" loading="lazy">' : '📦') + '</span><span class="sh-tx"><b>' + hl(p.name, r.q) + '</b><small>' + esc([p.brand, (p.size && p.size !== 'عبوة قياسية') ? p.size : ''].filter(Boolean).join(' · ')) + '</small></span><span class="sh-pr"><b class="mono">' + money(p.price) + '</b>' + (d ? '<small class="sh-off">-' + d + '%</small>' : '') + '<small class="' + (st ? 'sh-ok' : 'sh-no') + '">' + (st ? 'متوفر' : 'غير متوفر') + '</small></span></div>';
    }
    if (r.kind === 'cat' || r.kind === 'brand') return '<div class="sh-row sh-chip" role="option" id="shOpt' + i + '" data-i="' + i + '"><span class="sh-chip-ic">' + (r.kind === 'cat' ? '🗂️' : '🏷️') + '</span><span class="sh-tx"><b>' + hl(r.label, r.q) + '</b><small>' + (r.kind === 'cat' ? 'قسم' : 'ماركة') + ' · ' + r.n + ' منتج</small></span></div>';
    if (r.kind === 'recent') return '<div class="sh-row sh-recent-q" role="option" id="shOpt' + i + '" data-i="' + i + '"><span class="sh-chip-ic">🕘</span><span class="sh-tx"><b>' + esc(r.label) + '</b></span><button type="button" class="sh-x" data-sh="del-search" data-v="' + esc(r.label) + '" aria-label="حذف من السجل">✕</button></div>';
    if (r.kind === 'all') return '<div class="sh-row sh-all" role="option" id="shOpt' + i + '" data-i="' + i + '"><span class="sh-tx"><b>عرض كل النتائج (' + r.n + ')</b></span><span aria-hidden="true">‹</span></div>';
    if (r.kind === 'dym') return '<div class="sh-dym" role="option" id="shOpt' + i + '" data-i="' + i + '">هل تقصد <b>«' + esc(r.label) + '»</b>؟</div>';
    return '';
  }
  function compute(raw) {
    var q = String(raw || '').trim(), rows = [], head = '';
    if (!q) {
      var rs = load('sh_searches', []); rs.forEach(function (s) { rows.push({ kind: 'recent', label: s }); });
      var cats = (typeof categories !== 'undefined' ? categories : []).slice(0, 6);
      return { rows: rows, head: rs.length ? 'عمليات بحث سابقة' : '', cats: cats };
    }
    var qn = norm(q), toks = qn.split(' ').filter(Boolean), all = [];
    if (typeof scoreProductForQuery === 'function') live().forEach(function (p) { var s = scoreProductForQuery(p, qn, toks); if (s > 0) all.push({ p: p, s: s }); });
    all.sort(function (a, b) { return b.s - a.s || (inStock(b.p) - inStock(a.p)); });
    var cs = (typeof categories !== 'undefined' ? categories : []).filter(function (c) { return c && c.label && norm(c.label).indexOf(qn) !== -1; }).slice(0, 2);
    cs.forEach(function (c) { rows.push({ kind: 'cat', id: c.id, label: c.label, q: q, n: live().filter(function (p) { return p.category === c.id; }).length }); });
    var seen = {}, bs = []; live().forEach(function (p) { var b = p.brand; if (b && !seen[b] && norm(b).indexOf(qn) !== -1) { seen[b] = 1; bs.push(b); } });
    bs.slice(0, 2).forEach(function (b) { rows.push({ kind: 'brand', key: b, label: b, q: q, n: live().filter(function (p) { return p.brand === b; }).length }); });
    all.slice(0, 5).forEach(function (x) { rows.push({ kind: 'product', p: x.p, q: q }); });
    if (all.length > 5) rows.push({ kind: 'all', n: all.length });
    if (!all.length) { var dy = didYouMean(q); if (dy) rows.unshift({ kind: 'dym', label: dy }); }
    return { rows: rows, total: all.length, q: q };
  }
  function render() {
    var inp = $('mainSearchInput'); if (!inp) return; var el = ensurePanel(), c = compute(inp.value), html = '';
    sg.rows = c.rows.slice();
    if (!String(inp.value).trim()) {
      if (c.head) html += '<div class="sh-h"><span>' + c.head + '</span><button type="button" class="sh-link" data-sh="clear-searches">مسح</button></div>';
      html += c.rows.map(function (r, i) { return rowHtml(r, i); }).join('');
      if (c.cats && c.cats.length) html += '<div class="sh-h"><span>تصفّحي الأقسام</span></div><div class="sh-chips">' + c.cats.map(function (k) { return '<button type="button" class="sh-pill" data-sh="cat" data-v="' + esc(k.id) + '">' + esc(k.label) + '</button>'; }).join('') + '</div>';
      if (!html) { setOpen(false); return; }
    } else if (!c.rows.length) {
      html = '<div class="sh-empty">لا نتائج مطابقة لـ «' + esc(c.q) + '». جرّبي كلمة أقصر أو اسم الماركة.</div>';
    } else {
      html = c.rows.map(function (r, i) { return rowHtml(r, i); }).join('');
      if (!c.total && c.rows[0] && c.rows[0].kind === 'dym') html += '<div class="sh-empty">لا نتائج مطابقة تماماً.</div>';
    }
    el.innerHTML = html; sg.idx = -1; setOpen(true);
  }
  function activate(i) {
    var r = sg.rows[i]; if (!r) return; var inp = $('mainSearchInput'); setOpen(false);
    if (r.kind === 'product') { if (typeof root.openProduct === 'function') root.openProduct(r.p.id, true); }
    else if (r.kind === 'cat') { if (typeof root.openCategory === 'function') root.openCategory(r.id); }
    else if (r.kind === 'brand') { if (typeof root.openBrandListing === 'function') root.openBrandListing(r.key); }
    else if (r.kind === 'recent') { if (inp) inp.value = r.label; if (typeof root.onSearch === 'function') root.onSearch(r.label); }
    else if (r.kind === 'all') { if (inp && typeof root.onSearch === 'function') root.onSearch(inp.value); }
    else if (r.kind === 'dym') { if (inp) { inp.value = r.label; render(); inp.focus(); } }
  }
  function onPanelClick(e) {
    var t = e.target, act = t.closest && t.closest('[data-sh]');
    if (act) {
      var a = act.getAttribute('data-sh'), v = act.getAttribute('data-v');
      if (a === 'del-search') { e.stopPropagation(); save('sh_searches', load('sh_searches', []).filter(function (x) { return x !== v; })); render(); return; }
      if (a === 'clear-searches') { save('sh_searches', []); render(); return; }
      if (a === 'cat') { setOpen(false); if (typeof root.openCategory === 'function') root.openCategory(v); return; }
    }
    var row = t.closest && t.closest('[data-i]'); if (row) activate(Number(row.getAttribute('data-i')));
  }
  function bindSearch() {
    var inp = $('mainSearchInput'); if (!inp || inp.__sh) return; inp.__sh = 1;
    inp.setAttribute('role', 'combobox'); inp.setAttribute('aria-autocomplete', 'list'); inp.setAttribute('aria-expanded', 'false'); inp.setAttribute('autocomplete', 'off'); inp.setAttribute('enterkeyhint', 'search');
    inp.addEventListener('input', function () { clearTimeout(sg.t); sg.t = setTimeout(render, 110); });   // تأخير بسيط: لا حساب مع كل حرف
    inp.addEventListener('focus', function () { render(); });
    inp.addEventListener('keydown', function (e) {
      if (!sg.open) { if (e.key === 'ArrowDown') { render(); e.preventDefault(); } return; }
      var n = sg.rows.length;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { if (!n) return; e.preventDefault(); sg.idx = (sg.idx + (e.key === 'ArrowDown' ? 1 : -1) + n) % n; mark(); }
      else if (e.key === 'Escape') { setOpen(false); }
      else if (e.key === 'Enter') { if (sg.idx >= 0) { e.preventDefault(); e.stopImmediatePropagation(); activate(sg.idx); } else setOpen(false); }
    }, true);
    inp.addEventListener('blur', function () { setTimeout(function () { setOpen(false); }, 120); });
    root.addEventListener('resize', function () { if (sg.open) place(); }); root.addEventListener('scroll', function () { if (sg.open) place(); }, { passive: true });
  }
  function mark() {
    var rows = sg.el.querySelectorAll('[data-i]'), inp = $('mainSearchInput');
    for (var i = 0; i < rows.length; i++) { var on = Number(rows[i].getAttribute('data-i')) === sg.idx; rows[i].classList.toggle('on', on); rows[i].setAttribute('aria-selected', on ? 'true' : 'false'); if (on) { rows[i].scrollIntoView({ block: 'nearest' }); if (inp) inp.setAttribute('aria-activedescendant', rows[i].id); } }
  }
  Shop.openSuggest = render;

  /* ---------- 3) مقارنة المنتجات ---------- */
  var CMP_FIELDS = [['brand', 'الماركة'], ['cat', 'القسم'], ['size', 'العبوة'], ['age', 'الفئة العمرية'], ['ingredients', 'المكوّنات'], ['usage', 'طريقة الاستخدام'], ['warnings', 'تحذيرات'], ['desc', 'الوصف']];
  function cmpMax() { return root.innerWidth >= 900 ? 4 : 3; }
  function cmpIds() { var a = load('sh_compare', []).filter(function (id) { var p = byId(id); return p && p.isDeleted !== true; }); return a.slice(0, 4); }
  function cmpHas(id) { return cmpIds().indexOf(String(id)) !== -1; }
  function cmpToggle(id) {
    id = String(id); var a = cmpIds(), i = a.indexOf(id);
    if (i !== -1) a.splice(i, 1); else { if (a.length >= cmpMax()) { toast('يمكن مقارنة ' + cmpMax() + ' منتجات كحد أقصى. أزيلي منتجاً أولاً.'); return false; } a.push(id); }
    save('sh_compare', a); syncCmp(); return true;
  }
  function cmpBtn(pid) {
    var b = doc.createElement('button'); b.type = 'button'; b.className = 'sh-cmp'; b.setAttribute('data-pid', pid); b.innerHTML = ICON_CMP;
    b.addEventListener('click', function (e) { e.stopPropagation(); e.preventDefault(); cmpToggle(pid); });
    return b;
  }
  function decorateCards(rootEl) {
    var cards = rootEl.querySelectorAll ? rootEl.querySelectorAll('.product-card[id^="prod-card-"], .dnc[data-pid]') : [];
    if (rootEl.matches && rootEl.matches('.product-card[id^="prod-card-"], .dnc[data-pid]')) cards = [rootEl];
    for (var i = 0; i < cards.length; i++) {
      var c = cards[i]; if (c.querySelector(':scope .sh-cmp')) continue;
      var pid = c.getAttribute('data-pid') || String(c.id).replace(/^prod-card-/, ''), host = c.querySelector('.product-thumb, .dnc-img'); if (!host || !pid) continue;
      host.appendChild(cmpBtn(pid));
    }
    syncCmp(rootEl, true);
  }
  function setCmpState(b, on) { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', on ? 'إزالة من المقارنة' : 'أضف للمقارنة'); b.title = on ? 'إزالة من المقارنة' : 'أضف للمقارنة'; }
  function syncCmp(scope, noTray) {
    var ids = cmpIds(), bs = (scope && scope.querySelectorAll ? scope : doc).querySelectorAll('.sh-cmp');
    for (var i = 0; i < bs.length; i++) setCmpState(bs[i], ids.indexOf(bs[i].getAttribute('data-pid')) !== -1);
    if (!noTray) renderTray();
  }
  function renderTray() {
    var ids = cmpIds(), tray = $('shTray'), v = view(), hide = !ids.length || /^(cart|checkout|account|orders|admin)$/.test(v) || $('shCmpSheet');
    if (hide) { if (tray) tray.remove(); return; }
    if (!tray) { tray = doc.createElement('div'); tray.id = 'shTray'; tray.className = 'sh-tray'; tray.setAttribute('role', 'region'); tray.setAttribute('aria-label', 'المقارنة'); doc.body.appendChild(tray); tray.addEventListener('click', trayClick); }
    var nav = doc.querySelector('.bottom-nav'), off = nav ? Math.round(nav.getBoundingClientRect().height) + 18 : 18; tray.style.bottom = 'calc(' + off + 'px + env(safe-area-inset-bottom, 0px))';
    var ps = ids.map(byId).filter(Boolean), key = ps.map(function (p) { return p.id; }).join(',') + '|' + off;
    if (tray.getAttribute('data-k') === key) return; tray.setAttribute('data-k', key);
    tray.innerHTML = '<div class="sh-tray-items">' + ps.map(function (p) { var im = img(p); return '<span class="sh-tray-it">' + (im ? '<img src="' + esc(im) + '" alt="' + esc(p.name) + '">' : '📦') + '<button type="button" data-sh="rm" data-v="' + esc(p.id) + '" aria-label="إزالة ' + esc(p.name) + '">✕</button></span>'; }).join('') + '</div>' +
      '<button type="button" class="sh-tray-go" data-sh="open"' + (ps.length < 2 ? ' disabled' : '') + '>' + (ps.length < 2 ? 'أضيفي منتجاً آخر للمقارنة' : 'قارني (' + ps.length + ')') + '</button><button type="button" class="sh-tray-clear" data-sh="clear" aria-label="مسح المقارنة">🗑</button>';
  }
  function trayClick(e) {
    var a = e.target.closest && e.target.closest('[data-sh]'); if (!a) return; var k = a.getAttribute('data-sh');
    if (k === 'rm') cmpToggle(a.getAttribute('data-v')); else if (k === 'clear') { save('sh_compare', []); syncCmp(); } else if (k === 'open') openCompare();
  }
  function cellVal(p, f) {
    var v = '';
    if (f === 'brand') v = p.brand; else if (f === 'cat') { try { v = typeof catLabelFor === 'function' ? catLabelFor(p) : ''; } catch (e) { v = ''; } }
    else if (f === 'size') v = (p.size && p.size !== 'عبوة قياسية') ? p.size : ''; else if (f === 'age') v = p.ageRange; else if (f === 'desc') v = p.description; else v = p[f];
    return String(v == null ? '' : v).trim();
  }
  function openCompare() {
    var ps = cmpIds().map(byId).filter(Boolean); if (ps.length < 2) { toast('اختاري منتجين على الأقل للمقارنة'); return; }
    var prev = $('shCmpSheet'); if (prev) prev.remove();
    var onlyDiff = false, el = doc.createElement('div'); el.id = 'shCmpSheet'; el.className = 'sh-sheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'مقارنة المنتجات');
    var prices = ps.map(function (p) { return Number(p.price) || 0; }), minP = Math.min.apply(null, prices), pricesDiffer = prices.some(function (x) { return x !== prices[0]; });
    function rowsHtml() {
      var out = '';
      var priceRow = '<tr class="' + (pricesDiffer ? 'diff' : '') + '"><th scope="row">السعر</th>' + ps.map(function (p) { var d = discountOf(p), best = pricesDiffer && Number(p.price) === minP; return '<td><b class="mono">' + money(p.price) + '</b>' + (p.oldPrice && Number(p.oldPrice) > Number(p.price) ? '<s class="mono">' + money(p.oldPrice) + '</s>' : '') + (d ? '<small class="sh-off">وفّري ' + d + '%</small>' : '') + (best ? '<small class="sh-best">الأقل سعراً</small>' : '') + '</td>'; }).join('') + '</tr>';
      var stockVals = ps.map(inStock), stockDiff = stockVals.some(function (x) { return x !== stockVals[0]; });
      var stockRow = '<tr class="' + (stockDiff ? 'diff' : '') + '"><th scope="row">التوفر</th>' + ps.map(function (p, i) { return '<td><span class="' + (stockVals[i] ? 'sh-ok' : 'sh-no') + '">' + (stockVals[i] ? 'متوفر' : 'غير متوفر') + '</span></td>'; }).join('') + '</tr>';
      if (pricesDiffer || !onlyDiff) out += priceRow; if (stockDiff || !onlyDiff) out += stockRow;
      CMP_FIELDS.forEach(function (f) {
        var vals = ps.map(function (p) { return cellVal(p, f[0]); }); if (vals.every(function (v) { return !v; })) return;   // لا نعرض صفاً بلا أي معلومة حقيقية
        var diff = vals.some(function (v) { return norm(v) !== norm(vals[0]); }); if (onlyDiff && !diff) return;
        out += '<tr class="' + (diff ? 'diff' : '') + '"><th scope="row">' + f[1] + '</th>' + vals.map(function (v) { return '<td>' + (v ? '<span class="sh-clamp">' + esc(v) + '</span>' : '<span class="sh-na">—</span>') + '</td>'; }).join('') + '</tr>';
      });
      return out;
    }
    function build() {
      var head = '<tr><th class="sh-corner" scope="col"></th>' + ps.map(function (p) { var im = img(p), st = inStock(p); return '<th scope="col" class="sh-pcol"><button type="button" class="sh-x" data-sh="rm" data-v="' + esc(p.id) + '" aria-label="إزالة ' + esc(p.name) + '">✕</button><a href="javascript:void(0)" data-sh="view" data-v="' + esc(p.id) + '" class="sh-pimg">' + (im ? '<img src="' + esc(im) + '" alt="">' : '📦') + '</a><b class="sh-pname">' + esc(p.name) + '</b><button type="button" class="sh-add" data-sh="add" data-v="' + esc(p.id) + '"' + (st ? '' : ' disabled') + '>' + (st ? 'أضيفي للسلة' : 'غير متوفر') + '</button></th>'; }).join('') + '</tr>';
      el.innerHTML = '<div class="sh-sheet-card"><div class="sh-sheet-head"><button type="button" class="sh-x" data-sh="close" aria-label="إغلاق">✕</button><h3>مقارنة المنتجات</h3><label class="sh-toggle"><input type="checkbox" data-sh="diff"' + (onlyDiff ? ' checked' : '') + '> الفروقات فقط</label></div><div class="sh-sheet-body"><table class="sh-table"><thead>' + head + '</thead><tbody>' + rowsHtml() + '</tbody></table></div></div>';
    }
    build(); doc.body.appendChild(el); doc.documentElement.style.overflow = 'hidden'; renderTray();
    function close() { el.remove(); doc.documentElement.style.overflow = ''; doc.removeEventListener('keydown', onKey, true); renderTray(); }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    doc.addEventListener('keydown', onKey, true);
    el.addEventListener('click', function (e) {
      if (e.target === el) { close(); return; }
      var a = e.target.closest && e.target.closest('[data-sh]'); if (!a) return; var k = a.getAttribute('data-sh'), v = a.getAttribute('data-v');
      if (k === 'close') close();
      else if (k === 'rm') { cmpToggle(v); ps = cmpIds().map(byId).filter(Boolean); if (ps.length < 2) { close(); return; } prices = ps.map(function (p) { return Number(p.price) || 0; }); minP = Math.min.apply(null, prices); pricesDiffer = prices.some(function (x) { return x !== prices[0]; }); build(); }
      else if (k === 'add') { if (typeof root.addToCart === 'function') root.addToCart(v); }
      else if (k === 'view') { close(); if (typeof root.openProduct === 'function') root.openProduct(v, true); }
    });
    el.addEventListener('change', function (e) { if (e.target.getAttribute && e.target.getAttribute('data-sh') === 'diff') { onlyDiff = e.target.checked; build(); } });
    var cb = el.querySelector('[data-sh="close"]'); if (cb) cb.focus();
  }
  Shop.compare = { toggle: cmpToggle, has: cmpHas, ids: cmpIds, open: openCompare, clear: function () { save('sh_compare', []); syncCmp(); } };

  /* ---------- 4) التصفح الذكي بصفحة المنتجات: تصفية + ترتيب + عرض تدريجي ---------- */
  var LST = {}, PER = 12;
  function lkey() { return (typeof listingMode !== 'undefined' ? listingMode : '') + '|' + JSON.stringify(typeof listingValue !== 'undefined' ? listingValue : ''); }
  function lstate() { var k = lkey(); if (!LST[k]) LST[k] = { sort: 'rel', brands: {}, stock: false, offers: false, min: '', max: '', shown: PER, base: [] }; return LST[k]; }
  function v2On() { try { return !!(root.DSV2 && root.DSV2.listingOn && root.DSV2.listingOn()); } catch (e) { return false; } }
  function dateOf(p) { var d = p.createdAt || p.addedAt; var t = d ? new Date(d).getTime() : 0; return isNaN(t) ? 0 : t; }
  function activeCount(s) { return Object.keys(s.brands).filter(function (b) { return s.brands[b]; }).length + (s.stock ? 1 : 0) + (s.offers ? 1 : 0) + (s.min !== '' ? 1 : 0) + (s.max !== '' ? 1 : 0); }
  function applyFilters(list, s) {
    var bs = Object.keys(s.brands).filter(function (b) { return s.brands[b]; }), mn = s.min === '' ? null : Number(s.min), mx = s.max === '' ? null : Number(s.max);
    return list.filter(function (p) {
      if (bs.length && bs.indexOf(p.brand) === -1) return false; if (s.stock && !inStock(p)) return false; if (s.offers && !discountOf(p)) return false;
      var pr = Number(p.price) || 0; if (mn !== null && pr < mn) return false; if (mx !== null && pr > mx) return false; return true;
    });
  }
  function applySort(list, mode, hasDates) {
    var a = list.slice();
    if (mode === 'pasc') a.sort(function (x, y) { return (Number(x.price) || 0) - (Number(y.price) || 0); });
    else if (mode === 'pdesc') a.sort(function (x, y) { return (Number(y.price) || 0) - (Number(x.price) || 0); });
    else if (mode === 'disc') a.sort(function (x, y) { return discountOf(y) - discountOf(x); });
    else if (mode === 'name') a.sort(function (x, y) { return String(x.name).localeCompare(String(y.name), 'ar'); });
    else if (mode === 'new' && hasDates) a.sort(function (x, y) { return dateOf(y) - dateOf(x); });
    return a;
  }
  Shop.listingTransform = function (list) {
    var grid = $('listingGrid'); if (!grid || !grid.parentNode) return list;
    var s = lstate(), v2 = v2On(); s.base = list.filter(function (p) { return p && p.isDeleted !== true; });
    var hasDates = s.base.some(function (p) { return dateOf(p) > 0; }), filtered = applyFilters(s.base, s), total = filtered.length;
    if (!v2) filtered = applySort(filtered, s.sort, hasDates);
    var out = v2 ? filtered : filtered.slice(0, s.shown);
    // الشريط: ترتيب + زر التصفية + شارات الفلاتر الفعلية
    var bar = $('shListingBar'); if (!bar) { bar = doc.createElement('div'); bar.id = 'shListingBar'; bar.className = 'sh-bar'; grid.parentNode.insertBefore(bar, grid); bar.addEventListener('click', barClick); bar.addEventListener('change', barChange); }
    var n = activeCount(s), chips = '';
    Object.keys(s.brands).forEach(function (b) { if (s.brands[b]) chips += '<button type="button" class="sh-fchip" data-sh="unbrand" data-v="' + esc(b) + '">' + esc(b) + ' ✕</button>'; });
    if (s.stock) chips += '<button type="button" class="sh-fchip" data-sh="unstock">المتوفر فقط ✕</button>'; if (s.offers) chips += '<button type="button" class="sh-fchip" data-sh="unoffers">عليه خصم ✕</button>';
    if (s.min !== '' || s.max !== '') chips += '<button type="button" class="sh-fchip" data-sh="unprice">' + (s.min !== '' ? 'من ' + esc(s.min) : '') + (s.max !== '' ? ' إلى ' + esc(s.max) : '') + ' ✕</button>';
    var opts = [['rel', 'الأنسب'], ['pasc', 'الأقل سعراً'], ['pdesc', 'الأعلى سعراً'], ['disc', 'الأعلى خصماً'], ['name', 'الاسم']]; if (hasDates) opts.splice(1, 0, ['new', 'الأحدث']);
    bar.innerHTML = '<div class="sh-bar-row"><button type="button" class="sh-filter-btn" data-sh="filters" aria-haspopup="dialog">تصفية' + (n ? '<i>' + n + '</i>' : '') + '</button>' +
      (v2 ? '' : '<select class="sh-sort" data-sh="sort" aria-label="ترتيب المنتجات">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (s.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>') + '</div>' + (chips ? '<div class="sh-fchips">' + chips + '<button type="button" class="sh-link" data-sh="clearf">مسح الكل</button></div>' : '');
    if (!s.base.length) bar.style.display = 'none'; else bar.style.display = '';
    // تحميل تدريجي
    var more = $('shMore'); if (more && more.parentNode) more.remove();
    if (!v2 && total > out.length) {
      more = doc.createElement('div'); more.id = 'shMore'; more.className = 'sh-more'; more.innerHTML = '<button type="button" data-sh="more">عرض المزيد (' + (total - out.length) + ')</button>'; more.addEventListener('click', barClick);
      grid.parentNode.insertBefore(more, grid.nextSibling); watchMore(more);
    }
    var cnt = $('listingCount'); if (cnt) cnt.textContent = (n ? total + ' من ' + s.base.length : total) + ' منتج';
    grid.classList.remove('sh-in'); void grid.offsetWidth; grid.classList.add('sh-in');
    return out;
  };
  var io = null;
  function watchMore(el) {
    if (!('IntersectionObserver' in root)) return; if (io) io.disconnect();
    io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { io.disconnect(); lstate().shown += PER; if (typeof root.renderListing === 'function') root.renderListing(); } }); }, { rootMargin: '240px' });
    io.observe(el);
  }
  function rerender() { if (typeof root.renderListing === 'function') root.renderListing(); }
  function barChange(e) { var t = e.target; if (t.getAttribute && t.getAttribute('data-sh') === 'sort') { var s = lstate(); s.sort = t.value; s.shown = PER; rerender(); } }
  function barClick(e) {
    var a = e.target.closest && e.target.closest('[data-sh]'); if (!a) return; var k = a.getAttribute('data-sh'), s = lstate(), v = a.getAttribute('data-v');
    if (k === 'filters') openFilters(); else if (k === 'more') { s.shown += PER; rerender(); }
    else if (k === 'unbrand') { s.brands[v] = false; s.shown = PER; rerender(); } else if (k === 'unstock') { s.stock = false; s.shown = PER; rerender(); } else if (k === 'unoffers') { s.offers = false; s.shown = PER; rerender(); }
    else if (k === 'unprice') { s.min = ''; s.max = ''; s.shown = PER; rerender(); } else if (k === 'clearf') { s.brands = {}; s.stock = false; s.offers = false; s.min = ''; s.max = ''; s.shown = PER; rerender(); }
  }
  function openFilters() {
    var s = lstate(), prev = $('shFilter'); if (prev) prev.remove();
    var base = s.base, counts = {}; base.forEach(function (p) { if (p.brand) counts[p.brand] = (counts[p.brand] || 0) + 1; });
    var brands = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a] || (a < b ? -1 : 1); }), prices = base.map(function (p) { return Number(p.price) || 0; }).filter(Boolean);
    var lo = prices.length ? Math.min.apply(null, prices) : 0, hi = prices.length ? Math.max.apply(null, prices) : 0, el = doc.createElement('div');
    el.id = 'shFilter'; el.className = 'sh-sheet sh-bottom'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'تصفية المنتجات');
    el.innerHTML = '<div class="sh-sheet-card"><div class="sh-sheet-head"><button type="button" class="sh-x" data-sh="close" aria-label="إغلاق">✕</button><h3>تصفية المنتجات</h3><button type="button" class="sh-link" data-sh="reset">مسح الكل</button></div><div class="sh-sheet-body sh-fbody">' +
      '<label class="sh-switch"><input type="checkbox" id="shfStock"' + (s.stock ? ' checked' : '') + '><span>المتوفر فقط</span></label>' +
      (base.some(function (p) { return discountOf(p); }) ? '<label class="sh-switch"><input type="checkbox" id="shfOffers"' + (s.offers ? ' checked' : '') + '><span>عليه خصم</span></label>' : '') +
      (hi > lo ? '<div class="sh-fgroup"><b>السعر (د.ع)</b><div class="sh-prange"><input type="number" inputmode="numeric" id="shfMin" min="0" placeholder="من ' + lo + '" value="' + esc(s.min) + '"><span>—</span><input type="number" inputmode="numeric" id="shfMax" min="0" placeholder="إلى ' + hi + '" value="' + esc(s.max) + '"></div></div>' : '') +
      (brands.length > 1 ? '<div class="sh-fgroup"><b>الماركة</b><div class="sh-brands">' + brands.map(function (b) { return '<label class="sh-check"><input type="checkbox" data-brand="' + esc(b) + '"' + (s.brands[b] ? ' checked' : '') + '><span>' + esc(b) + '</span><small>' + counts[b] + '</small></label>'; }).join('') + '</div></div>' : '') +
      '</div><div class="sh-sheet-foot"><button type="button" class="sh-apply" data-sh="apply">عرض النتائج</button></div></div>';
    doc.body.appendChild(el); doc.documentElement.style.overflow = 'hidden';
    function close() { el.remove(); doc.documentElement.style.overflow = ''; doc.removeEventListener('keydown', onKey, true); }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } } doc.addEventListener('keydown', onKey, true);
    function read() {
      s.stock = !!(el.querySelector('#shfStock') || {}).checked; s.offers = !!(el.querySelector('#shfOffers') || {}).checked;
      var mn = el.querySelector('#shfMin'), mx = el.querySelector('#shfMax'); s.min = mn && mn.value !== '' && Number(mn.value) >= 0 ? String(Number(mn.value)) : ''; s.max = mx && mx.value !== '' && Number(mx.value) >= 0 ? String(Number(mx.value)) : '';
      s.brands = {}; el.querySelectorAll('[data-brand]').forEach(function (c) { if (c.checked) s.brands[c.getAttribute('data-brand')] = true; }); s.shown = PER;
    }
    el.addEventListener('click', function (e) {
      if (e.target === el) { close(); return; } var a = e.target.closest && e.target.closest('[data-sh]'); if (!a) return; var k = a.getAttribute('data-sh');
      if (k === 'close') close(); else if (k === 'apply') { read(); close(); rerender(); } else if (k === 'reset') { s.brands = {}; s.stock = false; s.offers = false; s.min = ''; s.max = ''; s.shown = PER; close(); rerender(); }
    });
    var f = el.querySelector('input,button'); if (f) f.focus();
  }

  /* ---------- 5) صفحة المنتج: «من نفس الماركة» + زر المقارنة + سجل المشاهدة ---------- */
  Shop.afterProductDetail = function (p) {
    if (!p) return; var host = $('view-product'), sug = $('pdSuggestedGrid');
    var wrap = $('shSameBrandWrap'), shownIds = {}; if (sug) Array.prototype.forEach.call(sug.querySelectorAll('[id^="prod-card-"],[data-pid]'), function (n) { shownIds[n.getAttribute('data-pid') || String(n.id).replace('prod-card-', '')] = 1; });
    var list = live().filter(function (q) { return String(q.id) !== String(p.id) && p.brand && q.brand === p.brand && q.category !== p.category && !shownIds[q.id]; }).sort(function (a, b) { return inStock(b) - inStock(a); }).slice(0, 6);
    if (!list.length || !host) { if (wrap) wrap.remove(); }
    else {
      if (!wrap) { wrap = doc.createElement('div'); wrap.id = 'shSameBrandWrap'; wrap.innerHTML = '<div class="section-head"><h2 id="shSameBrandTitle"></h2></div><div class="product-grid" id="shSameBrandGrid"></div>'; (sug && sug.parentNode === host ? host.insertBefore(wrap, sug.nextSibling) : host.appendChild(wrap)); }
      $('shSameBrandTitle').textContent = 'من ' + p.brand; if (typeof root.renderProductGrid === 'function') root.renderProductGrid('shSameBrandGrid', list);
    }
    var wish = $('pdWishBtn'), pb = $('shPdCmp');
    if (wish && wish.parentNode) {
      if (!pb) { pb = doc.createElement('button'); pb.id = 'shPdCmp'; pb.type = 'button'; pb.className = 'pd-fab sh-cmp sh-cmp-pd'; pb.innerHTML = ICON_CMP; pb.addEventListener('click', function () { var id = pb.getAttribute('data-pid'); if (id) cmpToggle(id); }); wish.parentNode.insertBefore(pb, wish); }
      pb.setAttribute('data-pid', String(p.id)); setCmpState(pb, cmpHas(p.id));
    }
    refreshRecent();
  };

  /* ---------- ربط عام ---------- */
  doc.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-sh="clear-viewed"]'); if (a) { save('sh_viewed', []); refreshRecent(); }
  });
  function watchViews() {
    var vs = doc.querySelectorAll('.view'); if (!vs.length) return;
    var mo = new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) if (ms[i].target.classList.contains('active')) { refreshRecent(); renderTray(); return; } });
    for (var j = 0; j < vs.length; j++) mo.observe(vs[j], { attributes: true, attributeFilter: ['class'] });
  }
  var rt = 0;
  function init() {
    bindSearch(); watchViews(); decorateCards(doc.body); refreshRecent();
    new MutationObserver(function (ms) {
      for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) { var n = ms[i].addedNodes[j]; if (n.nodeType === 1 && !(n.classList && (n.classList.contains('sh-cmp') || n.id === 'shSuggest'))) { decorateCards(n); if (n.querySelector && (n.matches('.product-card') || n.querySelector('.product-card'))) { clearTimeout(rt); rt = setTimeout(function () { refreshRecent(); renderTray(); }, 160); /* بعد وصول الكتالوج: سجل المشاهدة + شريط المقارنة المحفوظ */ } } }
    }).observe(doc.body, { childList: true, subtree: true });
    root.addEventListener('resize', renderTray);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
