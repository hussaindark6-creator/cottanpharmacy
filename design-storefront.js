/* ==========================================================
   design-storefront.js — ربط التصميم المنشور (v2) بواجهة المتجر الحقيقية.
   ----------------------------------------------------------
   • المدخل الوحيد: لقطة المتجر (/api/storefront → data.design). لا قراءة Firestore ولا طلبات إضافية. أي متجر بلا تصميم v2 منشور: لا شيء يتغير.
   • الأمان: يُعاد تطبيع التصميم بالمخطط نفسه (DesignSchema) قبل أي رسم، والرسم عبر DesignRenderer (تهريب كامل، بلا CSS/HTML حر).
   • الرئيسية: ترتيب/إخفاء الكتل القديمة يؤخذ من v2 (homeProfile)، وأقسام v2 الجديدة تُدرَج بين الكتل (applyHome).
   • بقية صفحات النظام: أقسام v2 تُعرض أعلى المحتوى الأصلي (applyExtra) دون المساس به.
   • الصفحات الحرة/الديناميكية: عرض #view-dpage وعنوان #pg=<slug>، وروابطها في قائمة التنقل (nav.on).
   • المنتجات تُرسم بنفس دالة البطاقة الحالية (renderProductGrid) فتعمل السلة والمفضلة والقوالب كما هي.
   ========================================================== */
(function (root) {
  var S = root.DesignSchema, DR = root.DesignRenderer, R = root.LookRegistry;
  if (!S || !DR || !R) return;
  var DC = root.DesignCards ? root.DesignCards.create(S, {}) : null;
  var design = null, meta = null, renderer = null, currentSlug = null, cssParts = {}, styleEl = null, tmpHost = null;
  var VIEW_PAGE = { listing: 'products', categories: 'categories', brands: 'brands', bundles: 'bundles', offers: 'offers', wishlist: 'wishlist', cart: 'cart', checkout: 'checkout', orders: 'orders', account: 'account', product: 'product' };

  function $(id) { return document.getElementById(id); }
  function allProducts() { var p = (typeof products !== 'undefined' && products) || []; return p.filter(function (x) { return x && x.isDeleted !== true; }); }
  function inStock(p) { return p.inStock !== false && (p.stockQuantity === undefined || p.stockQuantity > 0); }
  function discountOf(p) { return p.oldPrice && p.oldPrice > p.price ? (p.oldPrice - p.price) / p.oldPrice : 0; }
  function dateOf(p) { var c = p.createdAt || p.addedAt; return c ? new Date(c.toDate ? c.toDate() : c).getTime() || 0 : 0; }

  // ---------- اختيار المنتجات حسب الربط ----------
  function productsFor(b) {
    if (!b) return [];
    var all = allProducts(), list = [];
    switch (b.src) {
      case 'all': list = all.slice(); break;
      case 'bestsellers': list = all.filter(inStock); if (typeof root.sortProductsByCategoryOrder === 'function') list = root.sortProductsByCategoryOrder(list); break;
      case 'new': list = all.filter(inStock).sort(function (a, c) { return dateOf(c) - dateOf(a); }); break;
      case 'offers': list = all.filter(function (p) { return discountOf(p) > 0 && inStock(p); }).sort(function (a, c) { return discountOf(c) - discountOf(a); }); break;
      case 'brand': list = all.filter(function (p) { return p.brand === b.ref; }); break;
      case 'category': list = all.filter(function (p) { return p.category === b.ref; }); break;
      case 'selected': (b.ids || []).forEach(function (id) { var f = all.filter(function (p) { return String(p.id) === String(id); })[0]; if (f) list.push(f); }); break;
      case 'related': { var cid = (typeof currentProductId !== 'undefined') ? currentProductId : null, cur = all.filter(function (p) { return String(p.id) === String(cid); })[0];
        list = cur ? all.filter(function (p) { return p.category === cur.category && p.id !== cur.id && inStock(p); }) : all.filter(inStock); break; }
      default: list = [];
    }
    if (b.sort === 'newest') list = list.slice().sort(function (a, c) { return dateOf(c) - dateOf(a); });
    else if (b.sort === 'price-asc') list = list.slice().sort(function (a, c) { return a.price - c.price; });
    else if (b.sort === 'price-desc') list = list.slice().sort(function (a, c) { return c.price - a.price; });
    else if (b.sort === 'discount') list = list.slice().sort(function (a, c) { return discountOf(c) - discountOf(a); });
    return list.slice(0, b.limit || 12);
  }
  // ---------- بطاقات v2 ----------
  function cardOf(id) { if (!design || !id) return null; for (var i = 0; i < design.cards.length; i++) if (design.cards[i].id === id) return design.cards[i]; return null; }
  function toVM(p) {
    var price = Number(p.price) || 0, old = Number(p.oldPrice) || 0, disc = old > price && price > 0 ? Math.round((1 - price / old) * 100) : null;
    var img = ''; try { img = (typeof sanitizeUrl === 'function' ? sanitizeUrl(p.imageUrl || p.image || '') : '') || ''; } catch (e) { img = ''; }
    var qty = p.stockQuantity, inS = p.inStock !== false && (qty === undefined || qty > 0);
    var cat = ''; try { cat = (typeof catLabelFor === 'function' ? catLabelFor(p) : '') || ''; } catch (e) { cat = ''; }
    var fmt = function (n) { try { return typeof fmtPrice === 'function' ? fmtPrice(n) : String(n); } catch (e) { return String(n); } };
    var wished = false; try { wished = typeof wishlist !== 'undefined' && wishlist && wishlist.has && wishlist.has(p.id); } catch (e) { wished = false; }
    var size = (p.size && p.size !== 'عبوة قياسية') ? String(p.size) : '';
    var rating = typeof p.rating === 'number' && p.rating > 0 ? p.rating : null, reviews = p.reviewsCount || p.reviews || null;
    return { id: String(p.id), name: String(p.name || ''), brand: String(p.brand || ''), category: String(cat), desc: String(p.description || ''), size: size, price: fmt(price), oldPrice: old > price ? fmt(old) : '',
      discount: disc, inStock: inS, low: (inS && typeof qty === 'number' && qty > 0 && qty <= 5) ? qty : null, img: img, rating: rating, reviews: typeof reviews === 'number' ? reviews : null, wished: !!wished };
  }
  var GRID_ROLE = { bestSellersGrid: 'best-sellers', dsNewGrid: 'new-arrivals', dsOffersGrid: 'offers', offersGrid: 'offers', pdSuggestedGrid: 'related', wishlistGrid: 'wishlist' };
  function roleOf(targetId) {
    if (targetId === 'listingGrid') return (typeof listingMode !== 'undefined' && listingMode === 'search') ? 'search' : 'listing';
    return GRID_ROLE[targetId] || null;
  }
  // يرسم قائمة المنتجات داخل الشبكة الأصلية ببطاقة الدور إن خُصّصت (وإلا false فيستمر المسار الأصلي)
  function renderGridInto(targetId, list) {
    if (!design || !DC) return false;
    var role = roleOf(targetId); if (!role) return false;
    var card = cardOf(design.roles && design.roles[role]); if (!card || card.layout === 'classic') return false;
    var el = document.getElementById(targetId); if (!el) return false;
    if (el.getAttribute('data-dsv2-orig') === null) el.setAttribute('data-dsv2-orig', el.className);
    var r = DC.renderList(card, list.map(toVM), {});
    el.className = (el.getAttribute('data-dsv2-orig') || '').replace(/\bproduct-grid\b/, '').trim() + ' ' + r.cls;
    el.setAttribute('style', r.style || ''); el.innerHTML = r.html;
    return true;
  }
  function releaseGrid(el) {
    if (!el || el.getAttribute('data-dsv2-orig') === null) return;
    el.className = el.getAttribute('data-dsv2-orig'); el.removeAttribute('style'); el.removeAttribute('data-dsv2-orig');
  }

  // نرسم البطاقات بنفس دالة المتجر (renderProductGrid تكتب بعنصر بمعرّف) عبر حاوية مؤقتة مخفية؛ أو ببطاقة v2 المخصّصة للقسم
  function renderProducts(bind, cardId) {
    var list = productsFor(bind);
    var card = cardOf(cardId);
    if (card && card.layout !== 'classic' && DC) { return list.length ? DC.renderList(card, list.map(toVM), {}) : '<div class="no-results">لا توجد منتجات مطابقة حالياً.</div>'; }
    if (!list.length) return '<div class="no-results">لا توجد منتجات مطابقة حالياً.</div>';
    if (typeof root.renderProductGrid !== 'function') return '';
    if (!tmpHost) { tmpHost = document.createElement('div'); tmpHost.id = 'dsv2-card-host'; tmpHost.hidden = true; document.body.appendChild(tmpHost); }
    root.renderProductGrid('dsv2-card-host', list, '');
    var html = tmpHost.innerHTML; tmpHost.innerHTML = ''; releaseGrid(tmpHost);
    return html;
  }

  // ---------- CSS مشترك ----------
  function setCss(key, css) {
    if (!design) return;
    if (!styleEl) { styleEl = document.createElement('style'); styleEl.id = 'dsv2-style'; document.head.appendChild(styleEl); }
    if (css) cssParts[key] = css; else delete cssParts[key];
    styleEl.textContent = renderer.baseCss(design) + Object.keys(cssParts).map(function (k) { return cssParts[k]; }).join('');
  }
  function pageById(id) { for (var i = 0; i < design.pages.length; i++) if (design.pages[i].id === id) return design.pages[i]; return null; }

  // ---------- الرئيسية ----------
  // ترتيب/إخفاء الكتل القديمة من v2، مع إبقاء إعدادات محتوى كل كتلة (العناوين/العناصر) من homeBlocks كما هي.
  function homeProfile(profile) {
    if (!design) return null;
    var hp = pageById('home'); if (!hp || !hp.sections.length) return null;
    var cfg = {}; R.normalizeHomeBlocks(profile && profile.homeBlocks ? profile.homeBlocks : R.defaultHomeBlocks()).forEach(function (b) { cfg[b.id] = b; });
    var out = [];
    hp.sections.forEach(function (s) {
      if (s.t === 'block' && s.p && cfg[s.p.block]) { var b = Object.assign({}, cfg[s.p.block]); b.on = !s.off; out.push(b); delete cfg[s.p.block]; }
    });
    Object.keys(cfg).forEach(function (id) { out.push(cfg[id]); });
    return Object.assign({}, profile || {}, { homeBlocks: out });
  }
  function applyHome() {
    var view = $('view-home'); if (!view) return;
    Array.prototype.forEach.call(view.querySelectorAll('[data-v2-sec]'), function (n) { n.parentNode.removeChild(n); });
    if (!design) { setCss('home', ''); return; }
    var hp = pageById('home'); if (!hp || !hp.sections.length) { setCss('home', ''); return; }
    var css = '';
    hp.sections.forEach(function (s) {
      var node = null;
      if (s.t === 'block') node = view.querySelector('[data-home-section="' + ((s.p && s.p.block) || '') + '"]');
      else if (!s.off) {
        var r = renderer.renderEmbed(design, [s], {}); if (!r.html) return;
        node = document.createElement('div'); node.setAttribute('data-v2-sec', s.id); node.innerHTML = r.html; css += r.css;
      }
      if (node) view.appendChild(node);
    });
    setCss('home', css); observeReveal();
  }

  // ---------- بقية صفحات النظام: أقسام v2 أعلى المحتوى ----------
  function applyExtra(viewName) {
    if (!design || viewName === 'home' || viewName === 'dpage') return;
    var pid = VIEW_PAGE[viewName], view = $('view-' + viewName); if (!pid || !view) return;
    var old = view.querySelector(':scope > [data-v2-extra]'); if (old) old.parentNode.removeChild(old);
    var pg = pageById(pid); if (!pg || !pg.sections.length) { setCss('extra:' + pid, ''); return; }
    var r = renderer.renderEmbed(design, pg.sections, {}); if (!r.html) { setCss('extra:' + pid, ''); return; }
    var box = document.createElement('div'); box.setAttribute('data-v2-extra', pid); box.innerHTML = r.html;
    view.insertBefore(box, view.firstChild); setCss('extra:' + pid, r.css); observeReveal();
  }

  // ---------- الصفحات الحرة/الديناميكية ----------
  function customPage(slug) {
    if (!design) return null;
    for (var i = 0; i < design.pages.length; i++) { var p = design.pages[i]; if (p.kind !== 'system' && p.slug === slug && p.visible) return p; }
    return null;
  }
  function renderCurrent() {
    var host = $('dsv2PageRoot'); if (!host) return;
    var pg = customPage(currentSlug);
    if (!pg) {
      host.innerHTML = '<div class="no-results" style="padding:40px 16px;text-align:center"><p style="font-weight:800;margin:0 0 12px">هذه الصفحة غير متاحة.</p><button type="button" class="menu-link" data-dsv2-home style="margin:auto">العودة للرئيسية</button></div>';
      setCss('page', ''); return;
    }
    var r = renderer.renderPage(design, pg.id, {});
    host.innerHTML = r.html; setCss('page', r.css); observeReveal();
    try { var nm = ((typeof pharmacyProfile !== 'undefined' && pharmacyProfile) || {}).name; document.title = pg.title + (nm ? ' — ' + nm : ''); } catch (e) { /* العنوان غير حرج */ }
  }
  function openPage(slug, fromHash) {
    currentSlug = slug;
    if (!fromHash && root.location.hash !== '#pg=' + slug) { try { root.history.pushState(null, '', '#pg=' + slug); } catch (e) { /* لا شيء */ } }
    if (typeof root.showView === 'function') root.showView('dpage');
  }
  function checkHash() {
    var m = /^#pg=([a-z0-9]+(?:-[a-z0-9]+)*)$/.exec(root.location.hash || '');
    if (m && design) openPage(m[1], true);
  }

  // ---------- التنقل والروابط ----------
  function injectNav() {
    var box = document.querySelector('.menu-links'); if (!box) return;
    Array.prototype.forEach.call(box.querySelectorAll('[data-dsv2-nav]'), function (n) { n.parentNode.removeChild(n); });
    if (!design) return;
    design.pages.filter(function (p) { return p.kind !== 'system' && p.visible && p.nav && p.nav.on; })
      .sort(function (a, b) { return (a.nav.order - b.nav.order) || (a.title < b.title ? -1 : 1); })
      .reverse().forEach(function (p) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'menu-link'; b.setAttribute('data-dsv2-nav', p.slug); b.textContent = p.nav.label || p.title;
        box.insertBefore(b, box.firstChild);
      });
  }
  function go(target) {
    var m;
    if (/^(home|categories|brands|bundles|offers|wishlist|cart|checkout|orders|account)$/.test(target)) { root.showView(target); return; }
    if (target === 'products') { if (typeof root.openBestSellers === 'function') root.openBestSellers(); return; }
    if ((m = /^page:(.+)$/.exec(target))) { openPage(m[1]); return; }
    if ((m = /^cat:(.+)$/.exec(target)) && typeof root.openCategory === 'function') { root.openCategory(m[1]); return; }
    if ((m = /^brand:(.+)$/.exec(target)) && typeof root.openBrandListing === 'function') { root.openBrandListing(m[1]); return; }
    if ((m = /^product:(.+)$/.exec(target)) && typeof root.openProduct === 'function') { root.openProduct(m[1], true); }
  }
  // أزرار بطاقات v2: open/add/wish/alert (أقرب عنصر يحمل data-dnc-act هو الفائز، فزر السلة لا يفتح المنتج)
  document.addEventListener('click', function (e) {
    var t0 = e.target && e.target.closest ? e.target : null; if (!t0) return;
    var el = t0.closest('[data-dnc-act]'); if (!el) return;
    var card = el.closest('.dnc[data-pid]'); if (!card) return;
    var act = el.getAttribute('data-dnc-act'), pid = card.getAttribute('data-pid');
    e.preventDefault(); e.stopPropagation();
    try {
      if (act === 'add') { if (typeof flyToCart === 'function') flyToCart(card.querySelector('.dnc-img img')); addToCart(pid); }
      else if (act === 'wish') toggleWishlist(pid);
      else if (act === 'alert') { if (typeof openStockAlertModal === 'function') openStockAlertModal(pid); }
      else if (act === 'open') openProduct(pid, true);
    } catch (err) { /* لا يعطّل الصفحة */ }
  });
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t) return;
    var nav = t.closest('[data-dsv2-nav]'); if (nav) { e.preventDefault(); openPage(nav.getAttribute('data-dsv2-nav')); return; }
    if (t.closest('[data-dsv2-home]')) { e.preventDefault(); root.showView('home'); return; }
    var a = t.closest('[data-go]'); if (a && a.closest('.dn-page')) { e.preventDefault(); go(a.getAttribute('data-go')); }
  });
  root.addEventListener('hashchange', checkHash);


  // ---------- أدوات التسوق: تصفية/ترتيب/ترقيم صفحة المنتجات + شريط السلة الثابت ----------
  var SHOP_CSS = '.dsv2-bar{display:flex;flex-direction:column;gap:10px;margin:4px 0 14px}.dsv2-chips{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}.dsv2-chips::-webkit-scrollbar{display:none}' +
    '.dsv2-chip{flex:none;border:1px solid var(--line,#e5e7eb);background:var(--card,#fff);color:var(--ink,#1f2937);border-radius:999px;padding:7px 14px;font:inherit;font-weight:700;cursor:pointer;white-space:nowrap}.dsv2-chip small{opacity:.6;margin-inline-start:5px;font-weight:600}' +
    '.dsv2-chip.is-on{background:var(--accent,#B76E79);color:var(--on-accent,#fff);border-color:var(--accent,#B76E79)}' +
    '.dsv2-chips-underline{gap:22px;border-bottom:1px solid var(--line,#e5e7eb)}.dsv2-chips-underline .dsv2-chip{border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;padding:8px 0;color:var(--text-soft,#6b7280)}.dsv2-chips-underline .dsv2-chip.is-on{color:var(--ink,#111);border-bottom-color:var(--ink,#111);background:transparent}' +
    '.dsv2-chips-boxed .dsv2-chip{border-radius:4px;border-color:var(--ink,#111);background:transparent}.dsv2-chips-boxed .dsv2-chip.is-on{background:var(--ink,#111);color:var(--card,#fff);border-color:var(--ink,#111)}' +
    '.dsv2-tools{display:flex;justify-content:flex-end;align-items:center;gap:10px}.dsv2-sort{border:1px solid var(--line,#e5e7eb);background:var(--card,#fff);color:var(--ink,#1f2937);border-radius:10px;padding:7px 10px;font:inherit}' +
    '.dsv2-pager{display:flex;justify-content:center;align-items:center;gap:6px;margin:18px 0 8px;flex-wrap:wrap}.dsv2-pg{min-width:38px;height:38px;border-radius:10px;border:1px solid var(--line,#e5e7eb);background:var(--card,#fff);color:var(--ink,#1f2937);font:inherit;font-weight:700;cursor:pointer;padding:0 8px}' +
    '.dsv2-pg.is-on{background:var(--accent,#B76E79);color:var(--on-accent,#fff);border-color:var(--accent,#B76E79)}.dsv2-pg:disabled{opacity:.4;cursor:default}.dsv2-more{border:1px solid var(--ink,#111);background:transparent;color:var(--ink,#111);border-radius:999px;padding:10px 26px;font:inherit;font-weight:800;cursor:pointer}' +
    '.dsv2-cartbar{position:fixed;inset-inline:12px;bottom:calc(86px + env(safe-area-inset-bottom));z-index:60;display:flex;align-items:center;justify-content:space-between;gap:10px;background:var(--ink,#17262a);color:#fff;border-radius:16px;padding:10px 12px 10px 14px;box-shadow:0 10px 30px rgba(0,0,0,.25);max-width:560px;margin-inline:auto}' +
    '.dsv2-cartbar .cb-i{display:flex;flex-direction:column;line-height:1.3;font-size:13px}.dsv2-cartbar .cb-i b{font-size:15px}.dsv2-cartbar button{border:0;border-radius:12px;background:#fff;color:var(--ink,#17262a);font:inherit;font-weight:800;padding:9px 16px;cursor:pointer}' +
    '.dsv2-cartbar.is-pill{border-radius:999px;inset-inline:auto;left:50%;transform:translateX(-50%);padding:8px 8px 8px 16px}.dsv2-cartbar.is-compact{padding:8px 10px;border-radius:12px;font-size:13px}.dsv2-cartbar.is-compact .cb-i{flex-direction:row;gap:8px;align-items:baseline}' +
    '@media (min-width:900px){.dsv2-cartbar{bottom:18px}}';
  var lst = { key: '', chip: 'all', sort: 'default', page: 1 };
  var SORT_LABELS = [['default', 'الترتيب الافتراضي'], ['newest', 'الأحدث'], ['price-asc', 'السعر: الأقل'], ['price-desc', 'السعر: الأعلى'], ['discount', 'الأكبر خصماً']];
  function sortList(list, mode) {
    var l = list.slice();
    if (mode === 'newest') l.sort(function (a, c) { return dateOf(c) - dateOf(a); });
    else if (mode === 'price-asc') l.sort(function (a, c) { return a.price - c.price; });
    else if (mode === 'price-desc') l.sort(function (a, c) { return c.price - a.price; });
    else if (mode === 'discount') l.sort(function (a, c) { return discountOf(c) - discountOf(a); });
    return l;
  }
  function removeListingUi() { ['dsv2ListingBar', 'dsv2ListingPager'].forEach(function (id) { var n = $(id); if (n && n.parentNode) n.parentNode.removeChild(n); }); }
  function groupKey(p, mode) { return mode === 'brands' ? String(p.brand || '') : String(p.category || ''); }
  function groupLabel(k, mode) {
    if (mode === 'brands') { try { return (typeof brandsData !== 'undefined' && brandsData[k] && brandsData[k].name) || k; } catch (e) { return k; } }
    try { var c = (typeof categories !== 'undefined' ? categories : []).filter(function (x) { return x.id === k; })[0]; return c ? c.label : k; } catch (e) { return k; }
  }
  function mkBtn(cls, text, attrs) { var b = document.createElement('button'); b.type = 'button'; b.className = cls; b.textContent = text; Object.keys(attrs || {}).forEach(function (k) { b.setAttribute(k, attrs[k]); }); return b; }
  // يُستدعى من renderListing: يرجع القائمة بعد التصفية/الترتيب/الترقيم ويرسم الأشرطة. بلا تفعيل = القائمة كما هي.
  function listingTransform(list) {
    var cfg = design && design.listing, grid = $('listingGrid');
    if (!cfg || !cfg.on || !grid || !grid.parentNode) { removeListingUi(); return list; }
    var key = (typeof listingMode !== 'undefined' ? listingMode : '') + '|' + JSON.stringify(typeof listingValue !== 'undefined' ? listingValue : '');
    if (key !== lst.key) lst = { key: key, chip: 'all', sort: 'default', page: 1 };
    var base = list.filter(function (p) { return p && p.isDeleted !== true; });
    var groups = {}, order = [];
    if (cfg.chips !== 'off') base.forEach(function (p) { var k = groupKey(p, cfg.chips); if (!k) return; if (!groups[k]) { groups[k] = 0; order.push(k); } groups[k]++; });
    order.sort(function (a, b) { return groups[b] - groups[a] || (a < b ? -1 : 1); });
    if (lst.chip !== 'all' && !groups[lst.chip]) lst.chip = 'all';
    var filtered = lst.chip === 'all' ? base : base.filter(function (p) { return groupKey(p, cfg.chips) === lst.chip; });
    if (cfg.sort) filtered = sortList(filtered, lst.sort);
    var total = filtered.length, per = cfg.perPage || 12, pages = Math.max(1, Math.ceil(total / per)), out = filtered;
    if (lst.page > pages) lst.page = pages;
    if (cfg.pager === 'pages') out = filtered.slice((lst.page - 1) * per, lst.page * per); else if (cfg.pager === 'more') out = filtered.slice(0, lst.page * per);
    // ---- الشريط العلوي: تصنيفات + ترتيب ----
    var bar = $('dsv2ListingBar'); if (!bar) { bar = document.createElement('div'); bar.id = 'dsv2ListingBar'; bar.className = 'dsv2-bar'; grid.parentNode.insertBefore(bar, grid); }
    bar.innerHTML = '';
    if (cfg.chips !== 'off' && order.length >= 2) {
      var chips = document.createElement('div'); chips.className = 'dsv2-chips dsv2-chips-' + cfg.style; chips.setAttribute('role', 'tablist');
      chips.appendChild(mkBtn('dsv2-chip' + (lst.chip === 'all' ? ' is-on' : ''), 'الكل', { 'data-dsv2-chip': 'all' }));
      chips.lastChild.appendChild(Object.assign(document.createElement('small'), { textContent: cfg.counts ? String(base.length) : '' }));
      order.forEach(function (k) { var b = mkBtn('dsv2-chip' + (lst.chip === k ? ' is-on' : ''), groupLabel(k, cfg.chips), { 'data-dsv2-chip': k }); if (cfg.counts) b.appendChild(Object.assign(document.createElement('small'), { textContent: String(groups[k]) })); chips.appendChild(b); });
      bar.appendChild(chips);
    }
    if (cfg.sort) {
      var tools = document.createElement('div'); tools.className = 'dsv2-tools'; var sel = document.createElement('select'); sel.className = 'dsv2-sort'; sel.setAttribute('aria-label', 'ترتيب المنتجات'); sel.setAttribute('data-dsv2-sort', '1');
      SORT_LABELS.forEach(function (o) { var op = document.createElement('option'); op.value = o[0]; op.textContent = o[1]; sel.appendChild(op); }); sel.value = lst.sort; tools.appendChild(sel); bar.appendChild(tools);
    }
    if (!bar.firstChild && bar.parentNode) bar.parentNode.removeChild(bar);
    // ---- الترقيم ----
    var pager = $('dsv2ListingPager'); if (pager && pager.parentNode) pager.parentNode.removeChild(pager);
    if (cfg.pager !== 'off' && total > per) {
      pager = document.createElement('div'); pager.id = 'dsv2ListingPager'; pager.className = 'dsv2-pager';
      if (cfg.pager === 'more') { if (out.length < total) pager.appendChild(mkBtn('dsv2-more', 'عرض المزيد (' + (total - out.length) + ')', { 'data-dsv2-more': '1' })); }
      else {
        pager.appendChild(mkBtn('dsv2-pg', '›', { 'data-dsv2-page': String(lst.page - 1), 'aria-label': 'السابق' })); pager.lastChild.disabled = lst.page <= 1;
        var shown = {}; [1, pages, lst.page - 1, lst.page, lst.page + 1].forEach(function (n) { if (n >= 1 && n <= pages) shown[n] = 1; }); var prev = 0;
        Object.keys(shown).map(Number).sort(function (a, b) { return a - b; }).forEach(function (n) { if (prev && n - prev > 1) pager.appendChild(Object.assign(document.createElement('span'), { textContent: '…' })); pager.appendChild(mkBtn('dsv2-pg' + (n === lst.page ? ' is-on' : ''), String(n), { 'data-dsv2-page': String(n) })); prev = n; });
        pager.appendChild(mkBtn('dsv2-pg', '‹', { 'data-dsv2-page': String(lst.page + 1), 'aria-label': 'التالي' })); pager.lastChild.disabled = lst.page >= pages;
      }
      if (pager.firstChild) grid.parentNode.insertBefore(pager, grid.nextSibling); else pager = null;
    }
    var cnt = $('listingCount'); if (cnt) cnt.textContent = total + ' منتج';
    return out;
  }
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null; if (!t) return;
    var chip = t.closest('[data-dsv2-chip]'), pg = t.closest('[data-dsv2-page]'), more = t.closest('[data-dsv2-more]'), again = false;
    if (chip) { lst.chip = chip.getAttribute('data-dsv2-chip'); lst.page = 1; again = true; }
    else if (pg && !pg.disabled) { lst.page = Math.max(1, Number(pg.getAttribute('data-dsv2-page')) || 1); again = true; }
    else if (more) { lst.page += 1; again = true; }
    if (again) { e.preventDefault(); if (typeof root.renderListing === 'function') root.renderListing(); if (pg) { var g = $('listingGrid'); if (g && g.scrollIntoView) g.scrollIntoView({ block: 'start' }); } }
  });
  document.addEventListener('change', function (e) { var t = e.target; if (t && t.getAttribute && t.getAttribute('data-dsv2-sort')) { lst.sort = t.value; lst.page = 1; if (typeof root.renderListing === 'function') root.renderListing(); } });

  // شريط السلة الثابت: عدد القطع + المجموع (من getCartSubtotal الأصلية) + زر عرض السلة
  function syncCartBar() {
    var cfg = design && design.cartBar, el = $('dsv2CartBar');
    var cv = (typeof currentView !== 'undefined') ? currentView : '';
    var n = 0; try { n = Object.keys(cart).reduce(function (a, id) { return a + (Number(cart[id]) || 0); }, 0); } catch (e) { n = 0; }
    if (!cfg || !cfg.on || n <= 0 || cv === 'cart' || cv === 'checkout') { if (el && el.parentNode) el.parentNode.removeChild(el); return; }
    if (!el) { el = document.createElement('div'); el.id = 'dsv2CartBar'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'السلة'); document.body.appendChild(el); }
    el.className = 'dsv2-cartbar' + (cfg.style === 'pill' ? ' is-pill' : (cfg.style === 'compact' ? ' is-compact' : ''));
    var total = ''; try { total = cfg.showTotal && typeof getCartSubtotal === 'function' ? (typeof fmtPrice === 'function' ? fmtPrice(getCartSubtotal()) : String(getCartSubtotal())) : ''; } catch (e) { total = ''; }
    el.innerHTML = ''; var info = document.createElement('div'); info.className = 'cb-i';
    var b1 = document.createElement('b'); b1.textContent = n + (n === 1 ? ' منتج' : ' منتجات') + ' بالسلة'; info.appendChild(b1);
    if (total) { var sp = document.createElement('span'); sp.textContent = total; info.appendChild(sp); }
    var btn = document.createElement('button'); btn.type = 'button'; btn.setAttribute('data-dsv2-cartgo', '1'); btn.textContent = (cfg.label || 'عرض السلة') + ' ←';
    el.appendChild(info); el.appendChild(btn);
  }
  document.addEventListener('click', function (e) { var b = e.target && e.target.closest ? e.target.closest('[data-dsv2-cartgo]') : null; if (b) { e.preventDefault(); if (typeof root.showView === 'function') root.showView('cart'); } });
  var cartHooked = false;
  function hookCart() {
    if (cartHooked || typeof root.updateCartBadge !== 'function') return; cartHooked = true;
    var orig = root.updateCartBadge; root.updateCartBadge = function () { var r = orig.apply(this, arguments); try { syncCartBar(); } catch (e) { /* لا يعطّل السلة */ } return r; };
  }


  // ---------- الهوية على المتجر كله (اختياري: design.site.global) ----------
  // tokens التصميم ← متغيرات CSS التي يستعملها المتجر أصلاً (--accent/--paper/--card/--ink/--radius-*…). معطّلة افتراضياً فلا يتغير أي متجر لا يفعّلها.
  var G_RADII = { none: [0, 0, 0], sm: [10, 8, 6], md: [16, 12, 8], lg: [24, 18, 12], pill: [30, 24, 18] };
  function gRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function gHex(a) { return '#' + a.map(function (n) { n = Math.max(0, Math.min(255, Math.round(n))); return (n < 16 ? '0' : '') + n.toString(16); }).join('').toUpperCase(); }
  function gMix(a, b, t) { var x = gRgb(a), y = gRgb(b); return gHex([x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t]); }
  function gLum(h) { var c = gRgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function gOn(h) { return gLum(h) > 0.45 ? '#111827' : '#FFFFFF'; }
  function globalCss(d) {
    if (!d || !d.site || !d.site.global) return '';
    var t = d.tokens, r = G_RADII[t['shape.radius']] || G_RADII.md, sh = t['shape.shadow'];
    var fam = function (id) { return (R.FONTS[id] && R.FONTS[id].fam) || "'Cairo', sans-serif"; };
    var v = { '--accent': t['color.primary'], '--accent-dark': gMix(t['color.primary'], '#000000', 0.18), '--on-accent': gOn(t['color.primary']), '--accent-2': t['color.accent'], '--on-accent-2': gOn(t['color.accent']),
      '--paper': t['color.bg'], '--card': t['color.surface'], '--surface': t['color.secondary'], '--surface-hover': gMix(t['color.secondary'], '#000000', 0.06), '--line': t['color.border'], '--ink': t['color.text'], '--text-soft': t['color.muted'],
      '--rose': gMix(t['color.primary'], '#FFFFFF', 0.55), '--rose-deep': t['color.primary'], '--radius-lg': r[0] + 'px', '--radius-md': r[1] + 'px', '--radius-sm': r[2] + 'px',
      '--shadow-soft': sh === 'none' ? 'none' : (sh === 'lift' ? '0 10px 28px rgba(0,0,0,.14)' : '0 4px 20px rgba(0,0,0,.06)'), '--shadow-hover': sh === 'none' ? 'none' : '0 12px 32px rgba(0,0,0,.18)',
      '--lk-font-body': fam(t['font.body']), '--lk-font-head': fam(t['font.head']) };
    var css = 'html:not(#dsv2g){' + Object.keys(v).map(function (k) { return k + ':' + v[k] + ' !important'; }).join(';') + ';color-scheme:' + (gLum(t['color.bg']) < 0.3 ? 'dark' : 'light') + '}';
    css += 'html:not(#dsv2g) body{font-family:var(--lk-font-body)}html:not(#dsv2g) h1,html:not(#dsv2g) h2,html:not(#dsv2g) h3{font-family:var(--lk-font-head)}';
    return css;
  }
  function applyGlobalFonts() {
    var link = $('dsv2Fonts'), t = design && design.site && design.site.global ? design.tokens : null;
    if (!t) { if (link && link.parentNode) link.parentNode.removeChild(link); return; }
    var qs = [], seen = {}; [t['font.body'], t['font.head']].forEach(function (id) { if (id && id !== 'cairo' && !seen[id] && R.FONTS[id]) { seen[id] = 1; qs.push('family=' + R.FONTS[id].q); } });
    if (!qs.length) { if (link && link.parentNode) link.parentNode.removeChild(link); return; }
    var url = 'https://fonts.googleapis.com/css2?' + qs.join('&') + '&display=swap';
    if (!link) { link = document.createElement('link'); link.id = 'dsv2Fonts'; link.rel = 'stylesheet'; document.head.appendChild(link); }
    if (link.getAttribute('href') !== url) link.setAttribute('href', url);
  }

  // ---------- الحركة والتفاعل (اختياري، يحترم prefers-reduced-motion، ومعطّل افتراضياً) ----------
  var MO_KEYS = ['reveal', 'hover', 'speed', 'stagger', 'micro'], moObs = null, moFired = false;
  function moReduced() { try { return !!(root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; } }
  function markIn(n) { n.classList.add('is-in'); }
  function syncMotion() {
    var h = document.documentElement; MO_KEYS.forEach(function (k) { h.removeAttribute('data-mo-' + k); }); h.removeAttribute('data-mo-js');
    if (moObs) { try { moObs.disconnect(); } catch (e) { /* لا شيء */ } moObs = null; }
    document.querySelectorAll('.dn-s.is-in').forEach(function (n) { n.classList.remove('is-in'); });
    if (!design || !renderer || !renderer.motionAttrs) return;
    var a = renderer.motionAttrs(design); Object.keys(a).forEach(function (k) { h.setAttribute('data-mo-' + k, a[k]); });
    if (a.reveal && !moReduced() && 'IntersectionObserver' in root) h.setAttribute('data-mo-js', '1');
  }
  function observeReveal() {
    var h = document.documentElement; if (!h.hasAttribute('data-mo-js')) return;
    if (!moObs) {
      moFired = false;
      moObs = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { moFired = true; markIn(e.target); moObs.unobserve(e.target); } }); }, { threshold: 0.06, rootMargin: '0px 0px -5% 0px' });
      setTimeout(function () { if (!moFired) document.querySelectorAll('.dn-s:not(.is-in)').forEach(markIn); }, 2500);   // أمان: لو تعطّل المراقب لا يبقى المحتوى مخفياً
    }
    document.querySelectorAll('.dn-s:not(.is-in)').forEach(function (s) {
      Array.prototype.forEach.call(s.querySelectorAll('.dn-tl,.dn-ben-i,.dn-ts-i,.dn-gl-i,.dnc'), function (c, i) { c.style.setProperty('--i', i); });
      moObs.observe(s);
    });
  }
  // ---------- واجهة عامة ----------
  function setDesign(raw, m) {
    design = null; meta = null; cssParts = {};
    if (styleEl) styleEl.textContent = '';
    if (raw && typeof raw === 'object') {
      var r = S.normalizeDesign(raw);
      if (r.ok) { design = r.design; meta = m || null; }
    }
    renderer = design ? DR.create(S, { fontFamily: function (id) { return (R.FONTS[id] && R.FONTS[id].fam) || 'system-ui, sans-serif'; }, renderProducts: renderProducts, gridClass: 'product-grid', extraCss: function (d) { return (DC ? DC.css(d) : '') + SHOP_CSS; } }) : null;
    setCss('global', globalCss(design)); applyGlobalFonts();
    syncMotion();
    injectNav(); hookCart(); if (!design) { removeListingUi(); }
    if (typeof root.renderCurrentActiveView === 'function') { try { root.renderCurrentActiveView(); } catch (e) { /* لا يعطّل التحميل */ } }
    checkHash(); syncCartBar();
  }
  root.DSV2 = { listingTransform: listingTransform, listingOn: function () { return !!(design && design.listing && design.listing.on); }, syncCartBar: syncCartBar, renderGridInto: renderGridInto, releaseGrid: releaseGrid, toVM: toVM, setDesign: setDesign, homeProfile: homeProfile, applyHome: applyHome, applyExtra: applyExtra, renderCurrent: renderCurrent, openPage: openPage, go: go, productsFor: productsFor,
    get design() { return design; }, get meta() { return meta; } };
})(typeof window !== 'undefined' ? window : globalThis);
