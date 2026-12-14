/* ==========================================================================
   retain.js — الاحتفاظ بالزبائن والتفاعل (المرحلة 5) — سكربت كلاسيكي بعد smart.js
   • مركز الزبون بصفحة «حسابي»: طلباتي/مفضلتي/مشاهداتي، إعادة آخر طلب، وتفضيلات الخصوصية والتحكم.
   • تنبيهات داخل المتجر فقط (لا رسائل خارجية ولا تسويق): توفّر منتج طلبتِ الإشعار به، وعروض فعلية على اهتماماتك (خصم موجود بالبيانات)،
     وتذكير اختياري (مُعطَّل افتراضياً) بسلة غير مكتملة عند عودتك.
   • مشاركة السلة/البكج برابط #share=… (يُتحقَّق منه بصرامة ويُعرض قبل أي إضافة).
   كل البيانات محلية بجهاز الزبون (localStorage لكل صيدلية) وفيها زر مسح. لا عدّادات وهمية ولا ادعاء نفاد ولا استعجال مصطنع.
   واجهة عامة: window.Retain = { pref, setPref, clearBrowsing, share:{cart,items}, offers }
   ========================================================================== */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  var Retain = root.Retain = root.Retain || {};

  /* ---------- أدوات ---------- */
  function $(id) { return doc.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]; }); }
  function P() { return (typeof products !== 'undefined' && products) ? products : []; }
  function live() { return P().filter(function (p) { return p && p.isDeleted !== true; }); }
  function byId(id) { var a = P(); for (var i = 0; i < a.length; i++) if (String(a[i].id) === String(id)) return a[i]; return null; }
  function stockOf(p) { return (p && p.stockQuantity !== undefined && p.stockQuantity !== null && !isNaN(Number(p.stockQuantity))) ? Number(p.stockQuantity) : null; }
  function inStock(p) { var s = stockOf(p); return p.inStock !== false && (s === null || s > 0); }
  function money(n) { try { return typeof fmtPrice === 'function' ? fmtPrice(n) : String(n); } catch (e) { return String(n); } }
  function sk(n) { try { return getStorageKey(n); } catch (e) { return 'saas_x_' + n; } }
  function load(n, d) { try { var v = JSON.parse(localStorage.getItem(sk(n))); return v == null ? d : v; } catch (e) { return d; } }
  function save(n, v) { try { localStorage.setItem(sk(n), JSON.stringify(v)); } catch (e) { /* غير حرج */ } }
  function toast(m) { if (typeof root.showToast === 'function') root.showToast(m); }
  function prof() { return (typeof pharmacyProfile !== 'undefined' && pharmacyProfile) ? pharmacyProfile : {}; }
  function view() { return typeof currentView !== 'undefined' ? currentView : ''; }
  function CART() { return (typeof cart !== 'undefined' && cart) ? cart : {}; }
  function itemOf(id) { return String(id).indexOf('bundle_') === 0 ? (typeof findBundle === 'function' ? findBundle(String(id).slice(7)) : null) : byId(id); }
  function discountOf(p) { var o = Number(p.oldPrice) || 0, n = Number(p.price) || 0; return o > n && n > 0 ? Math.round((1 - n / o) * 100) : 0; }

  /* ======================= 1) تفضيلات الخصوصية والتحكم ======================= */
  var DEF = { history: true, personalize: true, cartReminder: false };
  Retain.pref = function (k) { var p = load('rt_prefs', {}); return p[k] === undefined ? DEF[k] : !!p[k]; };
  Retain.setPref = function (k, v) {
    var p = load('rt_prefs', {}); p[k] = !!v; save('rt_prefs', p);
    if (k === 'history' && !v) { save('sh_viewed', []); }   // إيقاف السجل يمسح ما سُجِّل
    if (k === 'cartReminder') { if (v) touchCart(); else { save('rt_cart_ts', 0); var n = $('rtCartNote'); if (n) n.remove(); } }
    refreshAll(true);
  };
  Retain.clearBrowsing = function () {
    save('sh_viewed', []); save('sh_searches', []); save('sh_compare', []); save('sm_cf', {});
    if (root.Shop && Shop.compare && Shop.compare.clear) Shop.compare.clear();
    ['shRecent-home', 'shRecent-listing', 'shRecent-product', 'smRecsHome', 'rtOffers'].forEach(function (id) { var e = $(id); if (e) e.remove(); });
    toast('تم مسح سجل التصفح والمقارنة وعمليات البحث من هذا الجهاز ✓'); refreshAll(true);
  };

  /* ======================= 2) مركز الزبون بصفحة «حسابي» ======================= */
  function lastOrder() { var o = (typeof myOrders !== 'undefined' && Array.isArray(myOrders)) ? myOrders : []; for (var i = 0; i < o.length; i++) if (o[i] && (o[i].items || []).length && !/ملغ/.test(String(o[i].status || ''))) return o[i]; return null; }
  function sw(k, label, hint) { var on = Retain.pref(k); return '<label class="rt-sw"><span><b>' + label + '</b><small>' + hint + '</small></span><input type="checkbox" role="switch" data-rt="pref" data-k="' + k + '"' + (on ? ' checked' : '') + '></label>'; }
  function mountHub() {
    var host = $('view-account'), el = $('rtHub'); if (!host || view() !== 'account') return;
    var orders = (typeof myOrders !== 'undefined' && Array.isArray(myOrders)) ? myOrders : [], wl = (typeof wishlist !== 'undefined' && wishlist) ? wishlist.size : 0, vw = load('sh_viewed', []).filter(function (id) { return byId(id); }).length, lo = lastOrder();
    var sig = [orders.length, wl, vw, lo && lo.id, Retain.pref('history'), Retain.pref('personalize'), Retain.pref('cartReminder')].join('|');
    if (el && el.getAttribute('data-sig') === sig) return;
    if (!el) {
      el = doc.createElement('section'); el.id = 'rtHub'; el.className = 'rt-hub'; var anchor = $('accountAuthContainer'); if (anchor && anchor.parentNode === host) host.insertBefore(el, anchor); else host.appendChild(el);
      el.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-rt]'); if (!b) return; var a = b.getAttribute('data-rt');
        if (a === 'orders') root.showView('orders'); else if (a === 'wish') root.showView('wishlist'); else if (a === 'home') root.showView('home');
        else if (a === 'compare') { if (root.Shop && Shop.compare.ids().length >= 2) Shop.compare.open(); else toast('أضيفي منتجين على الأقل للمقارنة من بطاقات المنتجات'); }
        else if (a === 'reorder') { if (typeof root.reorderMyOrder === 'function') root.reorderMyOrder(b.getAttribute('data-id')); }
        else if (a === 'clear') { if (root.confirm ? root.confirm('مسح سجل التصفح والمقارنة وعمليات البحث من هذا الجهاز؟') : true) Retain.clearBrowsing(); }
      });
      el.addEventListener('change', function (e) { var t = e.target; if (t.getAttribute && t.getAttribute('data-rt') === 'pref') Retain.setPref(t.getAttribute('data-k'), t.checked); });
    }
    el.setAttribute('data-sig', sig);
    el.innerHTML = '<div class="rt-tiles"><button type="button" data-rt="orders"><b class="mono">' + orders.length + '</b><span>طلباتي</span></button><button type="button" data-rt="wish"><b class="mono">' + wl + '</b><span>المفضلة</span></button><button type="button" data-rt="home"><b class="mono">' + vw + '</b><span>شاهدتها مؤخراً</span></button></div>' +
      (lo ? '<div class="rt-last"><div><b>آخر طلب #' + esc(lo.id) + '</b><small>' + (lo.items || []).length + ' منتج · ' + esc(lo.status || '') + '</small></div><button type="button" class="rt-btn" data-rt="reorder" data-id="' + esc(lo.id) + '">🔁 أعد الطلب</button></div>' : '') +
      '<div class="rt-prefs"><h4>تفضيلاتك وخصوصيتك</h4>' +
      sw('history', 'حفظ سجل المشاهدة', 'يُحفظ على جهازك فقط ليظهر «شاهدتها مؤخراً».') + sw('personalize', 'اقتراحات وعروض مخصّصة', 'تُبنى مما شاهدتِه وأضفتِه، ولا تُرسل لأحد.') + sw('cartReminder', 'تذكيري بسلتي عند عودتي', 'تنبيه داخل المتجر فقط عند فتحه وفي سلتكِ منتجات (لا رسائل).') +
      '<button type="button" class="rt-link" data-rt="clear">🗑 مسح سجل التصفح والمقارنة وعمليات البحث</button><p class="rt-note">لا نرسل أي رسائل تسويقية، وكل ما سبق محفوظ على هذا الجهاز ويمكنكِ مسحه متى شئتِ.</p></div>';
  }

  /* ======================= 3) الرئيسية: توفّر ما طلبتِ إشعاره + عروض على اهتماماتك ======================= */
  function stockSubs() { return load('sm_stock_subs', {}); }
  function dropSub(id) { var m = stockSubs(); delete m[String(id)]; save('sm_stock_subs', m); }
  function mountAlerts() {
    var home = $('view-home'), el = $('rtAlerts'); if (!home || view() !== 'home') return;
    var subs = stockSubs(), seen = load('rt_stock_seen', {}), list = Object.keys(subs).map(byId).filter(function (p) { return p && p.isDeleted !== true && inStock(p) && !seen[p.id]; }).slice(0, 3);
    if (!list.length) { if (el) el.remove(); return; }
    var sig = list.map(function (p) { return p.id; }).join(',');
    if (!el) {
      el = doc.createElement('section'); el.id = 'rtAlerts'; el.className = 'rt-alerts'; el.setAttribute('aria-label', 'منتجات طلبتِ الإشعار بتوفرها');
      var anchor = $('smEntries') || home.querySelector('[data-home-section="categories"]'); if (anchor && anchor.parentNode === home) home.insertBefore(el, anchor); else home.insertBefore(el, home.firstChild);
      el.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-rt]'); if (!b) return; var a = b.getAttribute('data-rt'), id = b.getAttribute('data-id');
        if (a === 'ialert-add') { if (typeof root.addToCart === 'function') root.addToCart(id); dropSub(id); refreshAll(true); }
        else if (a === 'ialert-open') { dropSub(id); root.openProduct(id, true); }
        else if (a === 'ialert-hide') { var s = load('rt_stock_seen', {}); s[id] = Date.now(); save('rt_stock_seen', s); refreshAll(true); }
      });
    }
    if (el.getAttribute('data-sig') === sig) return; el.setAttribute('data-sig', sig);
    el.innerHTML = list.map(function (p) { return '<div class="rt-alert" role="status"><span aria-hidden="true">🔔</span><div class="rt-alert-tx"><b>«' + esc(p.name) + '» أصبح متوفراً</b><small>لأنكِ طلبتِ إشعاراً بتوفره · <span class="mono">' + money(p.price) + '</span></small></div><button type="button" class="rt-btn" data-rt="ialert-add" data-id="' + esc(p.id) + '">أضيفي للسلة</button><button type="button" class="rt-x" data-rt="ialert-hide" data-id="' + esc(p.id) + '" aria-label="إخفاء">✕</button></div>'; }).join('');
  }
  // عروض فعلية (خصم موجود بالبيانات) على ماركات/أقسام اهتمامك فقط
  Retain.offers = function (max) {
    if (!Retain.pref('personalize')) return [];
    var brands = {}, cats = {}, sig = 0, inCart = CART();
    function add(id, w) { var p = byId(id); if (!p) return; if (p.brand) brands[p.brand] = (brands[p.brand] || 0) + w; if (p.category) cats[p.category] = (cats[p.category] || 0) + w; sig++; }
    Object.keys(inCart).forEach(function (id) { add(id, 3); }); if (typeof wishlist !== 'undefined' && wishlist) Array.from(wishlist).forEach(function (id) { add(id, 3); }); load('sh_viewed', []).slice(0, 8).forEach(function (id) { add(id, 1); });
    if (!sig) return [];
    return live().filter(function (p) { return inStock(p) && !inCart[p.id] && (discountOf(p) > 0 || p.isSpecialOffer === true) && ((brands[p.brand] || 0) + (cats[p.category] || 0)) > 0; })
      .sort(function (a, b) { return ((brands[b.brand] || 0) + (cats[b.category] || 0)) - ((brands[a.brand] || 0) + (cats[a.category] || 0)) || discountOf(b) - discountOf(a); }).slice(0, max || 6);
  };
  function mountOffers() {
    var home = $('view-home'), el = $('rtOffers'); if (!home || view() !== 'home') return;
    var list = Retain.offers(6), sig = list.map(function (p) { return p.id + ':' + p.price; }).join(',');
    if (!list.length) { if (el) el.remove(); return; }
    if (el && el.getAttribute('data-sig') === sig) return;
    if (!el) { el = doc.createElement('section'); el.id = 'rtOffers'; el.className = 'rt-offers'; var anchor = $('smRecsHome') || $('smEntries'); if (anchor && anchor.parentNode === home) home.insertBefore(el, anchor.nextSibling); else home.appendChild(el); }
    el.setAttribute('data-sig', sig);
    el.innerHTML = '<div class="section-head"><h2>عروض على ما يهمّك</h2></div><p class="rt-note">منتجات عليها خصم فعلي من ماركات وأقسام اهتممتِ بها.</p><div class="product-grid sh-rail" id="rtOffersGrid"></div>';
    if (typeof root.renderProductGrid === 'function') root.renderProductGrid('rtOffersGrid', list);
  }

  /* ======================= 4) تذكير السلة غير المكتملة (اختياري، داخل المتجر فقط) ======================= */
  var startupDone = false, prevTs = 0, noteShown = false;
  function touchCart() { if (!Retain.pref('cartReminder')) return; save('rt_cart_ts', Object.keys(CART()).length ? Date.now() : 0); }
  function maybeRemind() {
    if (!Retain.pref('cartReminder') || noteShown || !Object.keys(CART()).length) return;
    if (prevTs && Date.now() - prevTs < 30 * 60 * 1000) return;   // عودة سريعة: لا داعي للتذكير
    if (!prevTs) return; if (/^(cart|checkout)$/.test(view())) return;
    noteShown = true; var n = Object.keys(CART()).reduce(function (a, id) { return a + (Number(CART()[id]) || 0); }, 0), total = (root.CartUI && CartUI.totals) ? CartUI.totals().total : 0;
    var el = doc.createElement('div'); el.id = 'rtCartNote'; el.className = 'rt-cartnote'; el.setAttribute('role', 'status');
    el.innerHTML = '<div><b>لديكِ سلة لم تكتمل 🛒</b><small>' + n + ' منتج' + (total ? ' · ' + money(total) : '') + '</small></div><button type="button" class="rt-btn" data-rt="resume">أكملي طلبك</button><button type="button" class="rt-x" data-rt="dismiss" aria-label="إخفاء">✕</button>';
    el.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-rt]'); if (!b) return; if (b.getAttribute('data-rt') === 'resume' && root.CartUI) CartUI.open(); el.remove(); });
    doc.body.appendChild(el);
  }
  function startup() {
    if (startupDone || !P().length) return; startupDone = true; prevTs = Number(load('rt_cart_ts', 0)) || 0;
    setTimeout(function () { maybeRemind(); touchCart(); }, 900);
  }
  doc.addEventListener('mo:cart-count', function () { if (startupDone) { touchCart(); var n = $('rtCartNote'); if (n && !Object.keys(CART()).length) n.remove(); } });
  doc.addEventListener('visibilitychange', function () { if (doc.visibilityState === 'hidden') touchCart(); });
  root.addEventListener('pagehide', touchCart);

  /* ======================= 5) مشاركة السلة/البكج برابط ======================= */
  function linkFor(map) {
    var parts = Object.keys(map).slice(0, 12).map(function (id) { return id + ':' + Math.max(1, Math.min(10, Number(map[id]) || 1)); });
    var pid = (typeof currentPharmacyId !== 'undefined') ? currentPharmacyId : '';
    return root.location.origin + root.location.pathname + '?pharmacy=' + encodeURIComponent(pid) + '#share=' + encodeURIComponent(parts.join(','));
  }
  function doShare(map, title) {
    if (!Object.keys(map).length) { toast('لا توجد منتجات لمشاركتها'); return; }
    var url = linkFor(map), text = title + ' — ' + (prof().name || '');
    if (navigator.share) navigator.share({ title: title, text: text, url: url }).catch(function () { /* ألغى المستخدم */ });
    else { try { navigator.clipboard.writeText(url).then(function () { toast('📋 تم نسخ رابط المشاركة'); }, function () { toast(url); }); } catch (e) { toast(url); } }
  }
  Retain.share = { cart: function () { doShare(CART(), 'سلتي المقترحة'); }, items: function (map, title) { doShare(map, title || 'بكج مقترح'); }, link: linkFor };
  function parseShare(hash) {
    var m = /^#share=([^&]+)/.exec(hash || ''); if (!m) return null; var raw; try { raw = decodeURIComponent(m[1]); } catch (e) { return null; }
    var out = {}, n = 0; raw.split(',').forEach(function (part) { var k = /^([\w-]{1,40}):(\d{1,2})$/.exec(part); if (k && n < 12) { out[k[1]] = Math.max(1, Math.min(10, Number(k[2]))); n++; } });
    return n ? out : null;
  }
  function openShared(map) {
    var old = $('rtShareSheet'); if (old) old.remove();
    var el = doc.createElement('div'); el.id = 'rtShareSheet'; el.className = 'sh-sheet sh-bottom'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'سلة مُشارَكة');
    var rows = Object.keys(map).map(function (id) { var it = itemOf(id), ok = it && (String(id).indexOf('bundle_') === 0 || inStock(it)); return { id: id, qty: map[id], it: it, ok: !!ok }; });
    var avail = rows.filter(function (r) { return r.ok; }), total = avail.reduce(function (a, r) { return a + (Number(r.it.price) || 0) * r.qty; }, 0);
    el.innerHTML = '<div class="sh-sheet-card"><div class="sh-sheet-head"><button type="button" class="sh-x" data-rt="close" aria-label="إغلاق">✕</button><h3>🎁 سلة شاركها معكِ أحدهم</h3></div><div class="sh-sheet-body" style="padding:6px 14px;">' +
      rows.map(function (r) { return '<div class="rt-srow' + (r.ok ? '' : ' off') + '"><span>' + (r.it ? esc(r.it.name || r.it.title) : 'منتج غير موجود') + ' <small class="mono">× ' + r.qty + '</small></span><b class="mono">' + (r.ok ? money((Number(r.it.price) || 0) * r.qty) : 'غير متوفر') + '</b></div>'; }).join('') +
      '</div><div class="sh-sheet-foot"><div class="rt-stotal"><span>الإجمالي (المتوفر)</span><b class="mono">' + money(total) + '</b></div><button type="button" class="sh-apply" data-rt="addall"' + (avail.length ? '' : ' disabled') + '>أضيفي المتوفر (' + avail.length + ') للسلة</button></div></div>';
    doc.body.appendChild(el); doc.documentElement.style.overflow = 'hidden';
    function close() { el.remove(); doc.documentElement.style.overflow = ''; doc.removeEventListener('keydown', onKey, true); }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } } doc.addEventListener('keydown', onKey, true);
    el.addEventListener('click', function (e) {
      if (e.target === el) { close(); return; } var b = e.target.closest && e.target.closest('[data-rt]'); if (!b) return; var a = b.getAttribute('data-rt');
      if (a === 'close') close(); else if (a === 'addall') { avail.forEach(function (r) { if (String(r.id).indexOf('bundle_') === 0) { CART()[r.id] = Math.min(99, (CART()[r.id] || 0) + r.qty); } else if (typeof root.addToCart === 'function') root.addToCart(r.id, true, r.qty); }); if (typeof updateCartBadge === 'function') updateCartBadge(); if (typeof saveLocalState === 'function') saveLocalState(); close(); if (root.CartUI) setTimeout(function () { CartUI.open(); }, 100); }
    });
    var f = el.querySelector('.sh-x'); if (f) f.focus();
  }
  function handleShareHash() { var m = parseShare(root.location.hash); if (!m) return; try { history.replaceState(null, '', root.location.pathname + root.location.search); } catch (e) { /* لا شيء */ } var wait = 0; (function go() { if (!P().length && wait++ < 30) return setTimeout(go, 200); openShared(m); })(); }
  root.addEventListener('hashchange', handleShareHash);
  function mountShareButtons() {
    // السلة الكاملة
    var b = doc.querySelector('#view-cart #cartSummaryBlock .checkout-btn'), has = Object.keys(CART()).length > 0, ex = $('rtShareCart');
    if (b && has && !ex) { var s = doc.createElement('button'); s.type = 'button'; s.id = 'rtShareCart'; s.className = 'rt-link'; s.textContent = '🔗 شاركي سلتك'; s.addEventListener('click', Retain.share.cart); b.parentNode.insertBefore(s, b.nextSibling); } else if (ex && !has) ex.remove();
    // تفاصيل بكج المتجر
    var add = $('bundleDetailAddBtn'), bx = $('rtBundleShare'); if (add && add.parentNode && !bx) { var t = doc.createElement('button'); t.type = 'button'; t.id = 'rtBundleShare'; t.className = 'rt-link'; t.textContent = '🔗 شاركي هذا البكج'; t.addEventListener('click', function () { var m = /addBundleToCart\('([^']+)'\)/.exec(add.getAttribute('onclick') || ''); if (m) { var o = {}; o['bundle_' + m[1]] = 1; doShare(o, 'بكج مقترح'); } }); add.parentNode.insertBefore(t, add.nextSibling); }
    // السلة الجانبية + ابنِ بكجك
    var foot = $('coDrawerFoot'); if (foot && foot.querySelector('.checkout-btn') && !$('rtShareDrawer')) { var d = doc.createElement('button'); d.type = 'button'; d.id = 'rtShareDrawer'; d.className = 'rt-link'; d.textContent = '🔗 شاركي السلة'; d.addEventListener('click', Retain.share.cart); foot.appendChild(d); }
  }
  // «ابنِ بكجك»: مشاركة الاختيار الحالي (يحقن الزر عند فتح النافذة)
  function mountBuilderShare() {
    var f = $('bbFoot'); if (!f || $('rtShareBuilder')) return; var d = doc.createElement('button'); d.type = 'button'; d.id = 'rtShareBuilder'; d.className = 'rt-link'; d.textContent = '🔗 شاركي هذا البكج';
    d.addEventListener('click', function () { var m = {}; doc.querySelectorAll('#bbList .bb-row.on').forEach(function (r) { var inc = r.querySelector('[data-bb="inc"]'), q = r.querySelector('.bb-step b'); if (inc && q) m[inc.getAttribute('data-v')] = Number(q.textContent) || 1; }); if (!Object.keys(m).length) { toast('اختاري منتجات أولاً'); return; } doShare(m, 'بكج من اختياري'); });
    f.appendChild(d);
  }

  /* ======================= ربط وتحديث ======================= */
  var rt = 0;
  function refreshAll(now) { clearTimeout(rt); var run = function () { try { startup(); mountHub(); mountAlerts(); mountOffers(); mountShareButtons(); mountBuilderShare(); } catch (e) { console.warn('[Retain]', e); } }; if (now) run(); else rt = setTimeout(run, 200); }
  function init() {
    refreshAll(true); handleShareHash();
    new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) { var n = ms[i].addedNodes[j]; if (n.nodeType !== 1) continue; var id = n.id || ''; if (id === 'rtHub' || id === 'rtAlerts' || id === 'rtOffers' || id === 'rtCartNote') continue; if (n.matches && (n.matches('.product-card, .cart-item, .order-card, #coDrawer, #bbSheet, #bundleDetailModal') || (n.querySelector && n.querySelector('.product-card, .cart-item, #coDrawerFoot, #bbFoot')))) { refreshAll(); return; } } }).observe(doc.body, { childList: true, subtree: true });
    var vs = doc.querySelectorAll('.view'); for (var k = 0; k < vs.length; k++) new MutationObserver(function (ms) { if (ms[0].target.classList.contains('active')) refreshAll(); }).observe(vs[k], { attributes: true, attributeFilter: ['class'] });
    var bm = $('bundleDetailModal'); if (bm) new MutationObserver(function () { refreshAll(); }).observe(bm, { attributes: true, attributeFilter: ['class'] });
    doc.addEventListener('mo:cart-count', function () { refreshAll(); });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
