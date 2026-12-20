/* ==========================================================================
   smart.js — الميزات الذكية الخاصة بالصيدلية (المرحلة 4) — سكربت كلاسيكي بعد shopping.js و checkout.js
   • توصيات «قد يعجبك أيضاً» و«يكمل طلبك»: من بيانات الزبون الفعلية (سلة/مفضلة/مشاهدات) وبيانات المنتجات فقط، وتختفي إن لم توجد إشارات.
   • نقاط الولاء: بنية سياسة يحدّدها المدير، والنقاط تُحسب من طلبات الزبون المؤكَّدة (تم التسليم) فقط.
   واجهة عامة: window.Smart = { recs:{list}, loyalty:{policy,summary}, stockSubs }
   ========================================================================== */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  var Smart = root.Smart = root.Smart || {};

  /* ---------- أدوات ---------- */
  function $(id) { return doc.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]; }); }
  function P() { return (typeof products !== 'undefined' && products) ? products : []; }
  function live() { return P().filter(function (p) { return p && p.isDeleted !== true; }); }
  function byId(id) { var a = P(); for (var i = 0; i < a.length; i++) if (String(a[i].id) === String(id)) return a[i]; return null; }
  function stockOf(p) { return (p && p.stockQuantity !== undefined && p.stockQuantity !== null && !isNaN(Number(p.stockQuantity))) ? Number(p.stockQuantity) : null; }
  function inStock(p) { var s = stockOf(p); return p.inStock !== false && (s === null || s > 0); }
  function img(p) { try { return (root.sanitizeUrl ? root.sanitizeUrl(p.imageUrl || '') : '') || ''; } catch (e) { return ''; } }
  function money(n) { try { return typeof fmtPrice === 'function' ? fmtPrice(n) : String(n); } catch (e) { return String(n); } }
  function norm(s) { try { return typeof normalizeArabic === 'function' ? normalizeArabic(s) : String(s || '').toLowerCase(); } catch (e) { return String(s || '').toLowerCase(); } }
  function sk(n) { try { return getStorageKey(n); } catch (e) { return 'saas_x_' + n; } }
  function load(n, d) { try { var v = JSON.parse(localStorage.getItem(sk(n))); return v == null ? d : v; } catch (e) { return d; } }
  function save(n, v) { try { localStorage.setItem(sk(n), JSON.stringify(v)); } catch (e) { /* غير حرج */ } }
  function toast(m) { if (typeof root.showToast === 'function') root.showToast(m); }
  function prof() { return (typeof pharmacyProfile !== 'undefined' && pharmacyProfile) ? pharmacyProfile : {}; }
  function cats() { return (typeof categories !== 'undefined' && categories) ? categories : []; }
  function view() { return typeof currentView !== 'undefined' ? currentView : ''; }
  function CART() { return (typeof cart !== 'undefined' && cart) ? cart : {}; }
  function rm() { return !!(root.Motion && root.Motion.off && root.Motion.off()); }
  function sheet(id, label) {
    var old = $(id); if (old) old.remove();
    var el = doc.createElement('div'); el.id = id; el.className = 'sh-sheet sm-sheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', label);
    doc.body.appendChild(el); doc.documentElement.style.overflow = 'hidden';
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } }
    function close() { el.remove(); doc.documentElement.style.overflow = ''; doc.removeEventListener('keydown', onKey, true); if (el.__onClose) el.__onClose(); }
    doc.addEventListener('keydown', onKey, true); el.__close = close; el.addEventListener('click', function (e) { if (e.target === el) close(); });
    return el;
  }

  /* ======================= 3) توصيات من بيانات الزبون الفعلية ======================= */
  Smart.recs = {
    list: function (max, opts) {
      opts = opts || {}; var inCart = {}, brands = {}, catsW = {}, sig = 0;
      if (root.Retain && Retain.pref && Retain.pref('personalize') === false) return [];   // الزبون أوقف الاقتراحات المخصّصة
      Object.keys(CART()).forEach(function (id) { inCart[id] = 1; var p = byId(id); if (p) { if (p.brand) brands[p.brand] = (brands[p.brand] || 0) + 3; if (p.category) catsW[p.category] = (catsW[p.category] || 0) + 3; sig++; } });
      if (!opts.cartOnly) {
        var wl = typeof wishlist !== 'undefined' && wishlist ? Array.from(wishlist) : [], vw = load('sh_viewed', []);
        wl.forEach(function (id) { var p = byId(id); if (p) { if (p.brand) brands[p.brand] = (brands[p.brand] || 0) + 2; if (p.category) catsW[p.category] = (catsW[p.category] || 0) + 2; sig++; } });
        vw.slice(0, 8).forEach(function (id, i) { var p = byId(id); if (p) { var w = i < 3 ? 2 : 1; if (p.brand) brands[p.brand] = (brands[p.brand] || 0) + w; if (p.category) catsW[p.category] = (catsW[p.category] || 0) + w; sig++; } });
      }
      if (!sig) return [];
      var seen = opts.cartOnly ? {} : {}; if (!opts.cartOnly) load('sh_viewed', []).slice(0, 3).forEach(function (id) { seen[id] = 1; });
      return live().filter(function (p) { return inStock(p) && !inCart[p.id] && !seen[p.id]; }).map(function (p) {
        var s = (brands[p.brand] || 0) + (catsW[p.category] || 0) * 0.8 + (Number(p.oldPrice) > Number(p.price) ? 0.5 : 0); return { p: p, s: s };
      }).filter(function (x) { return x.s >= 1.5; }).sort(function (a, b) { return b.s - a.s || ((Number(a.p.price) || 0) - (Number(b.p.price) || 0)); }).slice(0, max || 8).map(function (x) { return x.p; });
    }
  };
  function mountRecs() {
    var host = $('view-home'); if (!host) return; var list = view() === 'home' ? Smart.recs.list(8) : null; if (list === null) return;
    var el = $('smRecsHome'), sig = list.map(function (p) { return p.id; }).join(',');
    if (!list.length) { if (el) el.remove(); return; }
    if (el && el.getAttribute('data-sig') === sig) return;
    if (!el) { el = doc.createElement('section'); el.id = 'smRecsHome'; el.className = 'sm-recs'; var anchor = host.querySelector('[data-home-section="best-sellers"]'); if (anchor && anchor.parentNode === host) host.insertBefore(el, anchor.nextSibling); else host.appendChild(el); }
    el.setAttribute('data-sig', sig);
    el.innerHTML = '<div class="section-head"><h2>قد يعجبك أيضاً</h2></div><p class="sm-hint">اقتراحات من اهتماماتك في المتجر (ما شاهدتِه وأضفتِه للمفضلة والسلة)</p><div class="product-grid sh-rail" id="smRecsGrid"></div>';
    if (typeof root.renderProductGrid === 'function') root.renderProductGrid('smRecsGrid', list);
  }
  // «يكمل طلبك»: تحت سلة الزبون الجانبية/الصفحة (من بيانات السلة فقط)
  function mountCartRecs() {
    ['coDrawerBody', 'view-cart'].forEach(function (hostId) {
      var host = $(hostId); if (!host) return; var visible = hostId === 'view-cart' ? view() === 'cart' : (host.offsetParent !== null);
      var id = 'smCartRecs-' + hostId, el = $(id); if (!visible) return;
      if (!Object.keys(CART()).length) { if (el) el.remove(); return; }
      var list = Smart.recs.list(3, { cartOnly: true }), sig = list.map(function (p) { return p.id; }).join(',');
      if (!list.length) { if (el) el.remove(); return; }
      if (el && el.getAttribute('data-sig') === sig && el.parentNode === host) return;
      if (!el) { el = doc.createElement('div'); el.id = id; el.className = 'sm-cartrecs'; el.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-sm="addrec"]'); if (b) { root.addToCart(b.getAttribute('data-v')); } var o = e.target.closest && e.target.closest('[data-sm="openrec"]'); if (o) { if (root.CartUI) root.CartUI.close(true); root.openProduct(o.getAttribute('data-v'), true); } }); }
      el.setAttribute('data-sig', sig);
      el.innerHTML = '<h4>يكمل طلبك</h4>' + list.map(function (p) { var im = img(p); return '<div class="sm-rrow"><span class="sh-th" role="button" tabindex="0" data-sm="openrec" data-v="' + esc(p.id) + '">' + (im ? '<img src="' + esc(im) + '" alt="" loading="lazy">' : '📦') + '</span><span class="sh-tx"><b>' + esc(p.name) + '</b><small class="mono">' + money(p.price) + '</small></span><button type="button" data-sm="addrec" data-v="' + esc(p.id) + '" aria-label="أضف ' + esc(p.name) + '">+</button></div>'; }).join('');
      host.appendChild(el);
    });
  }

  /* ======================= 4) نقاط الولاء (بنية سياسة + حساب من الطلبات المؤكَّدة) ======================= */
  function policy() {
    var c = prof().loyalty || {}, spend = Math.max(100, Number(c.spendPerPoint) || 1000);
    return { v: 1, enabled: c.enabled === true, spendPerPoint: spend, rewardText: String(c.rewardText || '').slice(0, 400) };
  }
  function isDelivered(o) { return /تم التسليم/.test(String(o && o.status || '')); }
  function isCancelled(o) { return /ملغ/.test(String(o && o.status || '')); }
  Smart.loyalty = {
    policy: policy,
    summary: function (orders) {
      var pl = policy(), earned = 0, pending = 0;
      (orders || []).forEach(function (o) { var t = Number(o.total) || 0, pts = Math.floor(t / pl.spendPerPoint); if (isDelivered(o)) earned += pts; else if (!isCancelled(o)) pending += pts; });
      return { policy: pl, earned: earned, pending: pending };
    }
  };
  function mountLoyalty() {
    var host = $('view-account'), pl = policy(); var el = $('smLoyalty');
    if (!host || !pl.enabled || view() !== 'account') { if (el && !pl.enabled) el.remove(); return; }
    var orders = (typeof myOrders !== 'undefined' && Array.isArray(myOrders)) ? myOrders : [], s = Smart.loyalty.summary(orders), sig = s.earned + ':' + s.pending + ':' + pl.spendPerPoint + ':' + pl.rewardText;
    if (el && el.getAttribute('data-sig') === sig) return;
    if (!el) { el = doc.createElement('div'); el.id = 'smLoyalty'; el.className = 'sm-loyal'; host.insertBefore(el, host.firstChild); }
    el.setAttribute('data-sig', sig);
    el.innerHTML = '<div class="sm-loyal-top"><span aria-hidden="true">⭐</span><div><b>نقاطي</b><small>تُحتسب من طلباتكِ المسلَّمة فقط</small></div><strong class="mono" id="smPts">' + s.earned + '</strong></div>' +
      (s.pending ? '<p class="sm-loyal-p">+' + s.pending + ' نقطة قيد الانتظار حتى تسليم طلباتكِ الحالية.</p>' : '') +
      '<p class="sm-loyal-rule">كل ' + money(pl.spendPerPoint) + ' من مشترياتكِ المسلَّمة = نقطة واحدة.</p>' + (pl.rewardText ? '<p class="sm-loyal-rw">🎁 ' + esc(pl.rewardText) + '</p>' : '');
  }

  /* ======================= 6) تحسين «أبلغيني عند التوفر» (واجهة فقط؛ الووركر كما هو) ======================= */
  // يُنادى من stock-alerts.js عند نجاح التسجيل: نتذكّر الطلب بجهاز الزبون كي لا يُسأل مرة ثانية ونُظهر حالته
  Smart.stockSubs = {
    has: function (id) { return !!load('sm_stock_subs', {})[String(id)]; },
    add: function (id) { var m = load('sm_stock_subs', {}); m[String(id)] = Date.now(); save('sm_stock_subs', m); markStockButtons(); },
    similar: function (id) { var p = byId(id); if (!p) return []; return live().filter(function (q) { return String(q.id) !== String(id) && q.category === p.category && inStock(q); }).sort(function (a, b) { return Math.abs((Number(a.price) || 0) - (Number(p.price) || 0)) - Math.abs((Number(b.price) || 0) - (Number(p.price) || 0)); }).slice(0, 3); }
  };
  function markStockButtons() {
    var bs = doc.querySelectorAll('[onclick*="openStockAlertModal"], [data-dnc-act="alert"]');
    for (var i = 0; i < bs.length; i++) {
      var m = /openStockAlertModal\('([^']+)'\)/.exec(bs[i].getAttribute('onclick') || ''), pid = m ? m[1] : (bs[i].closest('[data-pid]') ? bs[i].closest('[data-pid]').getAttribute('data-pid') : '');
      if (pid && Smart.stockSubs.has(pid)) { bs[i].classList.add('sm-subbed'); bs[i].setAttribute('aria-label', 'تم تسجيل طلب الإشعار لهذا المنتج'); bs[i].title = 'تم تسجيل طلب الإشعار'; }
    }
    var pd = $('pdAddBtn'); if (pd && typeof currentProductId !== 'undefined' && currentView === 'product' && Smart.stockSubs.has(currentProductId) && /أبلغيني/.test(pd.textContent || '')) { pd.classList.add('sm-subbed'); pd.textContent = '✓ سنُبلغ الصيدلية عند التوفر'; }
  }

  /* ---------- تحديث دوري خفيف (بعد وصول الكتالوج/تبدّل الصفحات) ---------- */
  var rt = 0;
  function refresh() { try { mountRecs(); mountCartRecs(); mountLoyalty(); markStockButtons(); } catch (e) { console.warn('[Smart]', e); } }
  function later() { clearTimeout(rt); rt = setTimeout(refresh, 180); }
  function init() {
    refresh();
    new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) { var n = ms[i].addedNodes[j]; if (n.nodeType === 1 && (n.id || '').indexOf('smCartRecs') !== 0 && !(n.classList && n.classList.contains('sm-recs'))) { if (n.querySelector && (n.matches('.product-card') || n.querySelector('.product-card, .cart-item, .order-card') || n.id === 'coDrawer')) { later(); return; } } } }).observe(doc.body, { childList: true, subtree: true });
    var vs = doc.querySelectorAll('.view'); for (var k = 0; k < vs.length; k++) new MutationObserver(function (ms) { if (ms[0].target.classList.contains('active')) later(); }).observe(vs[k], { attributes: true, attributeFilter: ['class'] });
    doc.addEventListener('mo:cart-count', later); doc.addEventListener('mo:cart-add', later);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
