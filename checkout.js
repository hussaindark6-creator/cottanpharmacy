/* ==========================================================================
   checkout.js — السلة وإتمام الطلب (المرحلة 3) — سكربت كلاسيكي يُحمَّل بعد storefront.js و motion.js و shopping.js
   • CartUI: سلة جانبية + تنبيهات حقيقية (نفاد المخزون/كمية أكبر من المتوفر/تغيّر السعر منذ الإضافة) + شريط التوصيل المجاني.
   • CheckoutFlow: إتمام الطلب بخطوات (بياناتك ← العنوان ← الدفع ← المراجعة والتأكيد) فوق نفس الحقول والدوال الموجودة،
     فلا يتغيّر شيء بمنطق الطلب/الووركر؛ الرجوع بين الخطوات لا يفقد البيانات.
   • صفحة النجاح تُبنى من ردّ الووركر الموثَّق فقط (بعد حفظ الطلب فعلياً) — لا نجاح قبل التثبيت.
   لا يُنشئ دوال سلة جديدة: يستخدم cart/changeCartQty/removeCartItem/calcDeliveryFee/freeDeliveryBarHtml/confirmOrder كما هي.
   ========================================================================== */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  var CartUI = root.CartUI = root.CartUI || {}, CheckoutFlow = root.CheckoutFlow = root.CheckoutFlow || {};

  function $(id) { return doc.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]; }); }
  function money(n) { try { return typeof fmtPrice === 'function' ? fmtPrice(n) : String(n); } catch (e) { return String(n); } }
  function toast(m) { if (typeof root.showToast === 'function') root.showToast(m); }
  function view() { return typeof currentView !== 'undefined' ? currentView : ''; }
  function CART() { return (typeof cart !== 'undefined' && cart) ? cart : {}; }
  function sk(n) { try { return getStorageKey(n); } catch (e) { return 'saas_x_' + n; } }
  function load(n, d) { try { var v = JSON.parse(localStorage.getItem(sk(n))); return v == null ? d : v; } catch (e) { return d; } }
  function save(n, v) { try { localStorage.setItem(sk(n), JSON.stringify(v)); } catch (e) { /* غير حرج */ } }
  function itemOf(id) { return String(id).indexOf('bundle_') === 0 ? (typeof findBundle === 'function' ? findBundle(String(id).slice(7)) : null) : (typeof findProduct === 'function' ? findProduct(id) : null); }
  function stockOf(p) { return (p && p.stockQuantity !== undefined && p.stockQuantity !== null && !isNaN(Number(p.stockQuantity))) ? Number(p.stockQuantity) : null; }
  function isProd(id) { return String(id).indexOf('bundle_') !== 0; }
  function rm() { return !!(root.Motion && root.Motion.off && root.Motion.off()); }

  /* ======================= 1) السلة: تنبيهات حقيقية + لقطات الأسعار ======================= */
  function snap() { return load('cart_snap', {}); }
  CartUI.syncSnap = function () {   // يسجّل سعر كل صنف أول مرة يُرى فيها بالسلة، ويحذف ما خرج منها
    var ids = Object.keys(CART()), s = snap(), ch = false, out = {};
    ids.forEach(function (id) { var it = itemOf(id); if (s[id] !== undefined) out[id] = s[id]; else if (it) { out[id] = Number(it.price) || 0; ch = true; } });
    if (Object.keys(s).length !== Object.keys(out).length) ch = true;
    if (ch) save('cart_snap', out); return out;
  };
  doc.addEventListener('mo:cart-add', function (e) {   // سعر لحظة الإضافة الفعلية
    var id = e.detail && e.detail.id; if (id === undefined) return; var s = snap(), it = itemOf(id);
    if (it && s[id] === undefined) { s[id] = Number(it.price) || 0; save('cart_snap', s); }
  });
  CartUI.issues = function () {
    var s = CartUI.syncSnap(), out = [];
    Object.keys(CART()).forEach(function (id) {
      var qty = Number(CART()[id]) || 0, it = itemOf(id), nm = it ? (it.name || it.title || 'منتج') : 'منتج';
      if (!it) { out.push({ id: id, type: 'missing', block: true, msg: 'لم يعد «' + nm + '» متاحاً في المتجر.', act: 'drop', label: 'إزالة' }); return; }
      if (isProd(id)) {
        var st = stockOf(it), off = it.inStock === false || (st !== null && st <= 0);
        if (off) { out.push({ id: id, type: 'out', block: true, msg: '«' + nm + '» غير متوفر حالياً.', act: 'drop', label: 'إزالة' }); return; }
        if (st !== null && qty > st) { out.push({ id: id, type: 'over', block: true, msg: 'المتوفر من «' + nm + '» ' + st + ' فقط.', act: 'fix', label: 'اجعلها ' + st }); }
      }
      var was = s[id], now = Number(it.price) || 0;
      if (was !== undefined && Number(was) !== now) out.push({ id: id, type: 'price', block: false, msg: 'تغيّر سعر «' + nm + '» من ' + money(was) + ' إلى ' + money(now) + '.', act: 'accept', label: 'حسناً' });
    });
    return out;
  };
  CartUI.blocking = function () { return CartUI.issues().filter(function (i) { return i.block; }); };
  function issuesHtml(list) {
    if (!list.length) return '';
    return '<div class="co-issues" role="alert">' + list.map(function (i) {
      return '<div class="co-issue ' + (i.block ? 'block' : 'warn') + '"><span>' + (i.block ? '⚠️ ' : 'ℹ️ ') + esc(i.msg) + '</span><button type="button" data-co="' + i.act + '" data-id="' + esc(i.id) + '">' + esc(i.label) + '</button></div>';
    }).join('') + '</div>';
  }
  function act(a, id) {
    if (a === 'drop') { if (typeof root.removeCartItem === 'function') root.removeCartItem(id); }
    else if (a === 'fix') { var it = itemOf(id), st = stockOf(it); if (st && st > 0) { CART()[id] = st; if (typeof updateCartBadge === 'function') updateCartBadge(); if (typeof saveLocalState === 'function') saveLocalState(); if (typeof renderCart === 'function') renderCart(); } }
    else if (a === 'accept') { var s = snap(), it2 = itemOf(id); if (it2) { s[id] = Number(it2.price) || 0; save('cart_snap', s); } CartUI.refresh(); }
  }
  function totals() {
    var sub = typeof getCartSubtotal === 'function' ? getCartSubtotal() : 0, disc = (typeof appliedPromo !== 'undefined' && appliedPromo) ? Number(appliedPromo.discountAmount || 0) : 0, net = Math.max(0, sub - disc), fi = { fee: 0, free: false, zoneMissing: false };
    try { fi = calcDeliveryFee(net); } catch (e) { /* احتياطي */ }
    var fee = fi.zoneMissing ? 0 : fi.fee; return { sub: sub, disc: disc, net: net, fi: fi, fee: fee, total: net + fee };
  }
  CartUI.totals = totals;

  /* ======================= 2) السلة الجانبية ======================= */
  var drawer = null, lastFocus = null;
  function ensureDrawer() {
    if (drawer) return drawer;
    drawer = doc.createElement('div'); drawer.id = 'coDrawer'; drawer.className = 'co-drawer'; drawer.hidden = true;
    drawer.innerHTML = '<div class="co-dim" data-co="close"></div><aside class="co-panel-side" role="dialog" aria-modal="true" aria-labelledby="coDrawerTitle"><header><h3 id="coDrawerTitle">🛒 سلتك <span id="coDrawerCount"></span></h3><button type="button" class="co-x" data-co="close" aria-label="إغلاق السلة">✕</button></header><div class="co-body" id="coDrawerBody"></div><footer id="coDrawerFoot"></footer></aside>';
    doc.body.appendChild(drawer);
    drawer.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-co]'); if (!b) return; var a = b.getAttribute('data-co');
      if (a === 'close') CartUI.close();
      else if (a === 'checkout') { if (CartUI.blocking().length) { toast('عالجي تنبيهات السلة أولاً'); return; } CartUI.close(true); root.showView('checkout'); }
      else if (a === 'viewcart') { CartUI.close(true); root.showView('cart'); }
      else if (a === 'shop') { CartUI.close(true); root.showView('home'); }
      else act(a, b.getAttribute('data-id'));
    });
    return drawer;
  }
  function rowHtml(id) {
    var qty = Number(CART()[id]) || 0, it = itemOf(id); if (!it) return '';
    var bundle = !isProd(id), im = ''; try { im = root.sanitizeUrl ? root.sanitizeUrl(it.imageUrl || '') : ''; } catch (e) { im = ''; }
    var color = bundle ? '#10B981' : (typeof getBrandColor === 'function' ? getBrandColor(it.brand) : '#999'), sid = esc(id);
    var thumb = im ? '<img loading="lazy" decoding="async" src="' + esc(im) + '" alt="">' : ((root.icons && root.icons[it.type || 'bottle'] ? root.icons[it.type || 'bottle'](color) : '📦'));
    return '<div class="cart-item co-item"><div class="thumb" style="background:' + color + '18;">' + thumb + '</div><div class="info"><div class="name">' + (bundle ? '🎁 ' : '') + esc(it.name || it.title) + '</div><div class="brand">' + esc(it.brand || it.savingsBadge || '') + ' <span class="mono co-unit">' + money(it.price) + '</span></div>' +
      '<div class="cart-qty-row"><button type="button" class="cart-qty-btn" aria-label="إنقاص الكمية" onclick="changeCartQty(\'' + sid + '\', -1)">−</button><span class="cart-qty-val mono" aria-live="polite">' + qty + '</span><button type="button" class="cart-qty-btn" aria-label="زيادة الكمية" onclick="changeCartQty(\'' + sid + '\', 1)">+</button><span class="cart-remove" role="button" tabindex="0" onclick="removeCartItem(\'' + sid + '\')">حذف</span></div></div><span class="p-price mono">' + money((Number(it.price) || 0) * qty) + '</span></div>';
  }
  function renderDrawer() {
    if (!drawer || drawer.hidden) return;
    var ids = Object.keys(CART()), body = $('coDrawerBody'), foot = $('coDrawerFoot'), n = ids.reduce(function (a, id) { return a + (Number(CART()[id]) || 0); }, 0);
    $('coDrawerCount').textContent = n ? '(' + n + ')' : '';
    if (!ids.length) {
      body.innerHTML = '<div class="co-empty"><div class="co-empty-ico" aria-hidden="true">🛒</div><b>سلتك فارغة</b><p>تصفّحي المنتجات وأضيفي ما يعجبك.</p><button type="button" class="checkout-btn" data-co="shop">ابدئي التسوق</button></div>'; foot.innerHTML = ''; return;
    }
    var t = totals(), iss = CartUI.issues(), block = iss.some(function (i) { return i.block; }), bar = typeof freeDeliveryBarHtml === 'function' ? freeDeliveryBarHtml(t.net) : '';
    var keepScroll = body.scrollTop;
    body.innerHTML = issuesHtml(iss) + bar + '<div id="shDrawerList" class="co-list">' + ids.map(rowHtml).join('') + '</div>';
    body.scrollTop = keepScroll;
    foot.innerHTML = '<div class="co-sum"><div><span>المجموع الفرعي</span><b class="mono">' + money(t.sub) + '</b></div>' + (t.disc > 0 ? '<div class="disc"><span>خصم الكوبون</span><b class="mono">-' + money(t.disc) + '</b></div>' : '') +
      '<div><span>التوصيل' + (t.fi.free ? ' (مجاني 🎉)' : '') + '</span><b class="mono">' + (t.fi.zoneMissing ? 'حسب المنطقة' : '+' + money(t.fee)) + '</b></div><div class="tot"><span>الإجمالي</span><b class="mono" id="coDrawerTotal">' + money(t.total) + '</b></div></div>' +
      '<button type="button" class="checkout-btn" data-co="checkout"' + (block ? ' disabled' : '') + '>إتمام الطلب</button><button type="button" class="co-link" data-co="viewcart">عرض السلة الكاملة</button>';
  }
  CartUI.open = function () {
    var d = ensureDrawer(); if (!d.hidden) return; lastFocus = doc.activeElement; d.hidden = false; renderDrawer();
    void d.offsetWidth; d.classList.add('on'); doc.documentElement.style.overflow = 'hidden';
    var c = d.querySelector('.co-x'); if (c) c.focus();
  };
  CartUI.close = function (instant) {
    if (!drawer || drawer.hidden) return; drawer.classList.remove('on'); doc.documentElement.style.overflow = '';
    var done = function () { drawer.hidden = true; }; if (instant || rm()) done(); else setTimeout(done, 260);
    try { if (lastFocus && lastFocus.focus) lastFocus.focus(); } catch (e) { /* لا شيء */ }
  };
  CartUI.isOpen = function () { return !!(drawer && !drawer.hidden); };
  CartUI.refresh = function () {   // يُستدعى بعد كل renderCart/تغيير سلة
    renderDrawer();
    var host = $('view-cart'), list = $('cartItemsList'); if (!host || !list) return;
    var el = $('coCartIssues'); if (!el) { el = doc.createElement('div'); el.id = 'coCartIssues'; list.parentNode.insertBefore(el, list); el.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-co]'); if (b) act(b.getAttribute('data-co'), b.getAttribute('data-id')); }); }
    el.innerHTML = Object.keys(CART()).length ? issuesHtml(CartUI.issues()) : '';
    var go = host.querySelector('.checkout-btn'); if (go) go.disabled = CartUI.blocking().length > 0 && Object.keys(CART()).length > 0;
  };
  // أي تغيّر بالعدّاد (إضافة/حذف) يحدّث السلة الجانبية فوراً
  doc.addEventListener('mo:cart-count', function () { CartUI.syncSnap(); if (CartUI.isOpen()) renderDrawer(); });
  // أيقونة السلة بالهيدر تفتح السلة الجانبية (على صفحتي السلة/الدفع تبقى كما كانت)
  doc.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.icon-btn[aria-label="السلة"]'); if (!b) return;
    if (/^(cart|checkout)$/.test(view())) return; e.preventDefault(); e.stopImmediatePropagation(); CartUI.open();
  }, true);
  doc.addEventListener('keydown', function (e) { if (e.key === 'Escape' && CartUI.isOpen()) { e.stopPropagation(); CartUI.close(); } }, true);
  // renderCart الأصلية تبقى كما هي؛ نضيف فقط تحديث التنبيهات والسلة الجانبية بعدها
  (function wrap() { var f = root.renderCart; if (typeof f !== 'function' || f.__co) return; var w = function () { var r = f.apply(this, arguments); try { CartUI.refresh(); } catch (e) { console.warn('[CartUI]', e); } return r; }; w.__co = 1; root.renderCart = w; })();

  /* ======================= 3) إتمام الطلب بخطوات ======================= */
  var STEPS = [['info', 'بياناتك'], ['addr', 'العنوان'], ['pay', 'الدفع'], ['review', 'المراجعة']], cur = 1, built = false;
  function val(id) { var e = $(id); return e ? String(e.value || '').trim() : ''; }
  function digits(s) { return String(s || '').replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); }).replace(/\D/g, ''); }
  var RULES = {
    1: function () { var e = {}; if (val('custName').length < 2) e.custName = 'اكتبي اسمكِ الكامل.'; var d = digits(val('custPhone')); if (d.length < 10 || d.length > 14) e.custPhone = 'رقم الهاتف غير صحيح (مثال: 07xxxxxxxxx).'; return e; },
    2: function () { var e = {}; if (val('custAddress').length < 6) e.custAddress = 'اكتبي العنوان بالتفصيل (المحافظة، المنطقة، أقرب نقطة دالة).'; try { if (getDeliveryZones().length && !getDeliveryZones().some(function (z) { return String(z.name) === String(getSelectedDeliveryZone()); })) e.deliveryZoneSelect = 'اختاري منطقة التوصيل.'; } catch (x) { /* لا مناطق */ } return e; }
  };
  function showErr(errs) {
    ['custName', 'custPhone', 'custAddress', 'deliveryZoneSelect'].forEach(function (id) {
      var el = $(id); if (!el) return; var host = el.closest('.form-field'), p = host && host.querySelector('.co-err');
      if (errs[id]) { if (!p) { p = doc.createElement('div'); p.className = 'co-err'; p.id = 'coErr-' + id; host.appendChild(p); } p.textContent = errs[id]; el.setAttribute('aria-invalid', 'true'); el.setAttribute('aria-describedby', p.id); }
      else { if (p) p.remove(); el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); }
    });
    var first = Object.keys(errs)[0]; if (first && $(first)) { try { $(first).focus({ preventScroll: false }); } catch (e) { $(first).focus(); } }
  }
  CheckoutFlow.validate = function (step) { var r = RULES[step]; var e = r ? r() : {}; showErr(e); return Object.keys(e).length === 0; };

  function build() {
    var v = $('view-checkout'); if (!v || built || !$('custName') || !$('confirmOrderBtn')) return; built = true;
    var head = v.querySelector('.section-head'), notice = $('autofillNoticeBox');
    var fName = $('custName').closest('.form-field'), fPhone = $('custPhone').closest('.form-field'), fAddr = $('custAddress').closest('.form-field'), fZone = $('deliveryZoneField'), fDel = $('delStandard').closest('.form-field'), fPromo = $('promoCodeInput').closest('.form-field');
    var sum = $('checkoutSummaryBlock'), ts = $('turnstileBox'), btn = $('confirmOrderBtn');
    var steps = doc.createElement('ol'); steps.className = 'co-steps'; steps.id = 'coSteps'; steps.setAttribute('aria-label', 'خطوات إتمام الطلب');
    steps.innerHTML = STEPS.map(function (s, i) { return '<li data-s="' + (i + 1) + '"><button type="button" class="co-dot" data-co="step" data-n="' + (i + 1) + '" aria-label="' + s[1] + '"><i>' + (i + 1) + '</i></button><span>' + s[1] + '</span></li>'; }).join('') + '<div class="co-line"><div class="co-fill" id="coFill"></div></div>';
    function panel(n, title) { var p = doc.createElement('section'); p.className = 'co-pane'; p.id = 'coPane' + n; p.setAttribute('data-n', n); p.hidden = n !== 1; p.innerHTML = '<h3 class="co-title" tabindex="-1">' + title + '</h3>'; return p; }
    var p1 = panel(1, 'بياناتك'), p2 = panel(2, 'عنوان التوصيل'), p3 = panel(3, 'طريقة الدفع'), p4 = panel(4, 'مراجعة الطلب وتأكيده');
    p1.append(fName, fPhone); p2.append(fAddr, fZone, fDel);
    var pay = doc.createElement('div'); pay.className = 'co-pay'; pay.innerHTML = '<div class="co-pay-opt on" role="radio" aria-checked="true"><span class="co-radio"></span><div><b>💵 الدفع عند الاستلام</b><small>ادفعي نقداً للمندوب عند وصول طلبكِ. لا يُطلب منكِ أي دفع الآن.</small></div></div>';
    p3.append(pay, fPromo);
    var rev = doc.createElement('div'); rev.id = 'coReview'; p4.append(rev, sum); if (ts) p4.append(ts); p4.append(btn);   // حقل الفخ #hpWebsite يبقى بمكانه الأصلي (إزاحته -9999px تُحدث تمريراً أفقياً إن نُقل)
    var nav = doc.createElement('div'); nav.className = 'co-nav'; nav.id = 'coNav'; nav.innerHTML = '<button type="button" class="co-back" data-co="back">‹ رجوع</button><button type="button" class="co-next checkout-btn" data-co="next">التالي</button>';
    var anchor = notice ? notice.nextSibling : (head ? head.nextSibling : v.firstChild);
    v.insertBefore(steps, anchor); [p1, p2, p3, p4].forEach(function (p) { v.insertBefore(p, anchor); }); v.insertBefore(nav, anchor);
    btn.style.marginTop = '12px';
    v.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-co]'); if (!b) return; var a = b.getAttribute('data-co');
      if (a === 'next') CheckoutFlow.goto(cur + 1); else if (a === 'back') { if (cur > 1) CheckoutFlow.goto(cur - 1); else root.showView('cart'); }
      else if (a === 'step') { var n = Number(b.getAttribute('data-n')); if (n < cur) CheckoutFlow.goto(n); }
      else if (a === 'edit') CheckoutFlow.goto(Number(b.getAttribute('data-n'))); else if (a === 'editcart') root.showView('cart');
      else if (a === 'drop' || a === 'fix' || a === 'accept') { act(a, b.getAttribute('data-id')); var rv = $('coReview'); if (rv && cur === 4) setTimeout(function () { rv.innerHTML = reviewHtml(); }, 30); }
    });
    v.addEventListener('keydown', function (e) { if (e.key === 'Enter' && cur < 4 && e.target.tagName === 'INPUT') { e.preventDefault(); CheckoutFlow.goto(cur + 1); } });
    // مسودة الحقول بالجلسة فقط (لا تضيع عند تحديث الصفحة، وتُمسح بإغلاق التبويب)
    ['custName', 'custPhone', 'custAddress'].forEach(function (id) { var el = $(id); if (!el) return; try { var d = JSON.parse(sessionStorage.getItem('co_draft') || '{}'); if (!el.value && d[id]) el.value = d[id]; } catch (x) { /* لا شيء */ } el.addEventListener('input', function () { try { var d = JSON.parse(sessionStorage.getItem('co_draft') || '{}'); d[id] = el.value; sessionStorage.setItem('co_draft', JSON.stringify(d)); } catch (x) { /* لا شيء */ } if (el.getAttribute('aria-invalid')) CheckoutFlow.validate(cur); }); });
    ['deliveryZoneSelect'].forEach(function (id) { var el = $(id); if (el) el.addEventListener('change', function () { if (el.getAttribute('aria-invalid')) CheckoutFlow.validate(cur); }); });
    render(1, 'init');
  }
  function methodLabel() { return (typeof deliveryMethod !== 'undefined' && deliveryMethod === 'express') ? '🛵 توصيل سريع' : '🚚 توصيل عادي'; }
  function reviewHtml() {
    var ids = Object.keys(CART()), t = totals(), zone = ''; try { zone = getSelectedDeliveryZone() || ''; } catch (e) { /* لا مناطق */ }
    var items = ids.map(function (id) { var it = itemOf(id); if (!it) return ''; return '<div class="co-rv-item"><span>' + esc(it.name || it.title) + ' <small class="mono">× ' + (Number(CART()[id]) || 0) + '</small></span><b class="mono">' + money((Number(it.price) || 0) * (Number(CART()[id]) || 0)) + '</b></div>'; }).join('');
    return '<div class="co-rv"><div class="co-rv-head"><b>بياناتك</b><button type="button" data-co="edit" data-n="1">تعديل</button></div><p>' + esc(val('custName')) + '<br><span class="mono" dir="ltr">' + esc(val('custPhone')) + '</span></p></div>' +
      '<div class="co-rv"><div class="co-rv-head"><b>التوصيل</b><button type="button" data-co="edit" data-n="2">تعديل</button></div><p>' + esc(val('custAddress')) + (zone ? '<br><small>المنطقة: ' + esc(zone) + '</small>' : '') + '<br><small>' + methodLabel() + '</small></p></div>' +
      '<div class="co-rv"><div class="co-rv-head"><b>الدفع</b><button type="button" data-co="edit" data-n="3">تعديل</button></div><p>💵 الدفع عند الاستلام</p></div>' +
      '<div class="co-rv"><div class="co-rv-head"><b>المنتجات (' + ids.length + ')</b><button type="button" data-co="editcart">تعديل السلة</button></div>' + items + '</div>' + issuesHtml(CartUI.issues());
  }
  function render(n, dir) {
    var panes = doc.querySelectorAll('#view-checkout .co-pane'), prev = cur; cur = n;
    panes.forEach(function (p) { var on = Number(p.getAttribute('data-n')) === n; p.hidden = !on; p.classList.remove('co-fwd', 'co-back'); if (on && dir && dir !== 'init') { void p.offsetWidth; p.classList.add(n >= prev ? 'co-fwd' : 'co-back'); } });
    doc.querySelectorAll('#coSteps li').forEach(function (li) { var i = Number(li.getAttribute('data-s')); li.classList.toggle('done', i < n); li.classList.toggle('cur', i === n); var d = li.querySelector('i'); d.textContent = i < n ? '✓' : String(i); li.querySelector('button').disabled = !(i < n); if (i === n) li.querySelector('button').setAttribute('aria-current', 'step'); else li.querySelector('button').removeAttribute('aria-current'); });
    var f = $('coFill'); if (f) f.style.width = ((n - 1) / (STEPS.length - 1) * 100) + '%';
    var next = doc.querySelector('#coNav .co-next'); if (next) next.style.display = n >= 4 ? 'none' : '';
    var back = doc.querySelector('#coNav .co-back'); if (back) back.textContent = n === 1 ? '‹ العودة للسلة' : '‹ رجوع';
    if (n >= 3 && typeof renderCheckoutSummary === 'function') renderCheckoutSummary();
    if (n === 4) { var rv = $('coReview'); if (rv) rv.innerHTML = reviewHtml(); }
    if (dir && dir !== 'init') {
      try { root.scrollTo({ top: 0, behavior: rm() ? 'auto' : 'smooth' }); } catch (e) { root.scrollTo(0, 0); }
      var pane = $('coPane' + n), focusEl = pane && (pane.querySelector('input,select,textarea') || pane.querySelector('.co-title')); if (focusEl && n < 4) setTimeout(function () { try { focusEl.focus({ preventScroll: true }); } catch (e) { /* لا شيء */ } }, 60);
    }
  }
  CheckoutFlow.step = function () { return cur; };
  CheckoutFlow.goto = function (n, force) {
    build(); n = Math.max(1, Math.min(4, Number(n) || 1));
    if (n > cur) { for (var s = cur; s < n; s++) { if (!force && !CheckoutFlow.validate(s)) { if (s !== cur) render(s, 'back'); return false; } } }
    if (n === 4 && CartUI.blocking().length) { toast('عالجي تنبيهات السلة أولاً (منتج غير متوفر أو كمية أكبر من المتوفر).'); }
    render(n, n === cur ? '' : 'go'); return true;
  };
  CheckoutFlow.reset = function () { cur = 1; try { sessionStorage.removeItem('co_draft'); } catch (e) { /* لا شيء */ } if (built) render(1, 'init'); };

  // كل دخول جديد لصفحة الدفع يبدأ من الخطوة الأولى (البيانات المكتوبة تبقى كما هي)
  var wasCo = false;
  function watchCheckout() {
    var v = $('view-checkout'); if (!v) return;
    new MutationObserver(function () { var on = v.classList.contains('active'); if (on && !wasCo) { build(); render(1, 'init'); if (CartUI.isOpen()) CartUI.close(true); } wasCo = on; }).observe(v, { attributes: true, attributeFilter: ['class'] });
    wasCo = v.classList.contains('active'); if (wasCo) build();
  }
  // التحقق قبل الإرسال الفعلي: الزر النهائي لا يعمل إلا من خطوة المراجعة وبعد اكتمال الخطوات
  (function guardConfirm() {
    var f = root.confirmOrder; if (typeof f !== 'function' || f.__co) return;
    var w = function () {
      if (built && cur !== 4) { CheckoutFlow.goto(4); return; }
      if (built) { if (!CheckoutFlow.validate(1)) { render(1, 'go'); return; } if (!CheckoutFlow.validate(2)) { render(2, 'go'); return; } }
      var blk = CartUI.blocking(); if (blk.length) { toast('⚠️ ' + blk[0].msg); if (built) $('coReview').innerHTML = reviewHtml(); return; }
      return f.apply(this, arguments);
    }; w.__co = 1; root.confirmOrder = w;
  })();

  /* ======================= 4) صفحة النجاح (من ردّ الووركر الموثَّق فقط) + التتبّع ======================= */
  var CHECK_SVG = '<svg viewBox="0 0 52 52" class="co-check" aria-hidden="true"><circle cx="26" cy="26" r="24" class="co-ring"/><path d="M15 27l8 8 14-16" class="co-tick"/></svg>';
  CheckoutFlow.showSuccess = function (d) {
    var m = $('orderSuccessModal'); if (!m) return false;
    var items = (d.items || []).map(function (it) {
      var p = it.isBundle ? null : (typeof findProduct === 'function' ? findProduct(it.id) : null), im = ''; try { im = p && root.sanitizeUrl ? root.sanitizeUrl(p.imageUrl || '') : ''; } catch (e) { im = ''; }
      return '<div class="co-s-item"><span class="co-s-th">' + (im ? '<img src="' + esc(im) + '" alt="">' : '📦') + '</span><span class="co-s-nm">' + (it.isBundle ? '🎁 ' : '') + esc(it.name) + '<small class="mono"> × ' + Number(it.quantity || 1) + '</small></span><b class="mono">' + money(Number(it.lineTotal) || (Number(it.unitPrice || it.price) || 0) * Number(it.quantity || 1)) + '</b></div>';
    }).join('');
    var o = d.order || {}, zone = o.deliveryZone || d.deliveryZone || '', link = location.origin + location.pathname + location.search + '#order=' + encodeURIComponent(d.orderId);
    var card = m.querySelector('.success-card'); if (!card) return false;
    m.classList.add('co-success'); card.classList.add('co-s-card'); card.setAttribute('role', 'dialog'); card.setAttribute('aria-label', 'تم استلام طلبكِ');
    card.innerHTML = CHECK_SVG + '<h2 class="co-s-h">تم استلام طلبكِ! 🎉</h2><p class="co-s-sub">سنتواصل معكِ قريباً لتأكيد التوصيل.</p>' +
      '<div class="co-s-id"><span>رقم الطلب</span><b class="mono" id="coOrderNo">#' + esc(d.orderId) + '</b><button type="button" data-cos="copyid" aria-label="نسخ رقم الطلب">نسخ</button></div>' +
      '<div class="co-s-box"><h4>المنتجات</h4>' + items + '</div>' +
      '<div class="co-s-box co-s-tot"><div><span>المجموع الفرعي</span><b class="mono">' + money(d.subtotal) + '</b></div>' + (Number(d.discount) > 0 ? '<div class="disc"><span>الخصم</span><b class="mono">-' + money(d.discount) + '</b></div>' : '') + '<div><span>التوصيل</span><b class="mono">' + (Number(d.deliveryFee) > 0 ? '+' + money(d.deliveryFee) : 'مجاني') + '</b></div><div class="grand"><span>المطلوب عند الاستلام</span><b class="mono">' + money(d.total) + '</b></div></div>' +
      '<div class="co-s-box"><h4>معلومات التوصيل</h4><p>' + esc(o.name || d.name) + ' · <span class="mono" dir="ltr">' + esc(o.phone || d.phone) + '</span><br>' + esc(o.address || d.address) + (zone ? '<br><small>المنطقة: ' + esc(zone) + '</small>' : '') + '<br><small>' + (d.deliveryMethod === 'express' ? '🛵 توصيل سريع' : '🚚 توصيل عادي') + ' · 💵 الدفع عند الاستلام</small></p></div>' +
      '<button type="button" class="checkout-btn" data-cos="track">📍 تتبّع طلبي</button>' +
      '<div class="co-s-row"><button type="button" data-cos="wa">📲 إرسال التفاصيل عبر واتساب</button><button type="button" data-cos="copylink" data-link="' + esc(link) + '">🔗 نسخ رابط التتبّع</button></div>' +
      '<button type="button" class="co-link" data-cos="home">متابعة التسوق</button>';
    card.onclick = function (e) {
      var b = e.target.closest && e.target.closest('[data-cos]'); if (!b) return; var a = b.getAttribute('data-cos');
      if (a === 'track') { closeSuccess(); CheckoutFlow.track(d.orderId); }
      else if (a === 'home') { closeSuccess(); root.showView('home'); }
      else if (a === 'wa') { if (d.whatsappUrl) root.open(d.whatsappUrl, '_blank', 'noopener'); }
      else if (a === 'copyid' || a === 'copylink') { var txt = a === 'copyid' ? String(d.orderId) : b.getAttribute('data-link'); try { navigator.clipboard.writeText(txt).then(function () { toast('تم النسخ ✓'); }, function () { toast(txt); }); } catch (x) { toast(txt); } }
    };
    function closeSuccess() { m.classList.remove('open', 'co-success'); doc.documentElement.style.overflow = ''; }
    m.classList.add('open'); doc.documentElement.style.overflow = 'hidden'; try { card.scrollTop = 0; } catch (e) { /* لا شيء */ }
    var h = card.querySelector('.co-s-h'); if (h) { h.setAttribute('tabindex', '-1'); h.focus(); }
    CheckoutFlow.reset(); return true;
  };
  CheckoutFlow.track = function (id) {
    root.showView('orders'); id = String(id);
    setTimeout(function () {
      var el = doc.getElementById('order-card-' + id); if (!el) return;
      try { el.scrollIntoView({ behavior: rm() ? 'auto' : 'smooth', block: 'center' }); } catch (e) { /* لا شيء */ }
      el.classList.remove('co-hl'); void el.offsetWidth; el.classList.add('co-hl'); setTimeout(function () { el.classList.remove('co-hl'); }, 2600);
    }, 120);
  };
  // رابط التتبّع #order=ID: يفتح «طلباتي» على نفس الجهاز/الحساب (الطلبات محفوظة محلياً وبحساب الزبون)
  function handleHash() { var m = /^#order=(.+)$/.exec(location.hash || ''); if (m) { var id = decodeURIComponent(m[1]); setTimeout(function () { CheckoutFlow.track(id); }, 400); } }
  root.addEventListener('hashchange', handleHash);

  function init() { watchCheckout(); CartUI.refresh(); setTimeout(handleHash, 900); }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
