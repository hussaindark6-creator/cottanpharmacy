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
    setCss('home', css);
  }

  // ---------- بقية صفحات النظام: أقسام v2 أعلى المحتوى ----------
  function applyExtra(viewName) {
    if (!design || viewName === 'home' || viewName === 'dpage') return;
    var pid = VIEW_PAGE[viewName], view = $('view-' + viewName); if (!pid || !view) return;
    var old = view.querySelector(':scope > [data-v2-extra]'); if (old) old.parentNode.removeChild(old);
    var pg = pageById(pid); if (!pg || !pg.sections.length) { setCss('extra:' + pid, ''); return; }
    var r = renderer.renderEmbed(design, pg.sections, {}); if (!r.html) { setCss('extra:' + pid, ''); return; }
    var box = document.createElement('div'); box.setAttribute('data-v2-extra', pid); box.innerHTML = r.html;
    view.insertBefore(box, view.firstChild); setCss('extra:' + pid, r.css);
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
    host.innerHTML = r.html; setCss('page', r.css);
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

  // ---------- واجهة عامة ----------
  function setDesign(raw, m) {
    design = null; meta = null; cssParts = {};
    if (styleEl) styleEl.textContent = '';
    if (raw && typeof raw === 'object') {
      var r = S.normalizeDesign(raw);
      if (r.ok) { design = r.design; meta = m || null; }
    }
    renderer = design ? DR.create(S, { fontFamily: function (id) { return (R.FONTS[id] && R.FONTS[id].fam) || 'system-ui, sans-serif'; }, renderProducts: renderProducts, gridClass: 'product-grid', extraCss: function (d) { return DC ? DC.css(d) : ''; } }) : null;
    injectNav();
    if (typeof root.renderCurrentActiveView === 'function') { try { root.renderCurrentActiveView(); } catch (e) { /* لا يعطّل التحميل */ } }
    checkHash();
  }
  root.DSV2 = { renderGridInto: renderGridInto, releaseGrid: releaseGrid, toVM: toVM, setDesign: setDesign, homeProfile: homeProfile, applyHome: applyHome, applyExtra: applyExtra, renderCurrent: renderCurrent, openPage: openPage, go: go, productsFor: productsFor,
    get design() { return design; }, get meta() { return meta; } };
})(typeof window !== 'undefined' ? window : globalThis);
