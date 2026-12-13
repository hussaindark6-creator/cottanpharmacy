/* ==========================================================================
   motion.js — نظام الحركات والتفاعلات الموحّد (المرحلة 1) — سكربت كلاسيكي (بلا module) كباقي ملفات المتجر.
   المبدأ: كل حركة تُطلَق من حدث/نتيجة حقيقية (إضافة فعلية للسلة، تبدّل فعلي للمفضلة، استجابة فعلية من الطلب)
   ولا يوجد أي تأثير "تمثيلي" منفصل عن الوظيفة. يحترم: prefers-reduced-motion، html[data-lk-motion=off]، html[data-mo-off].
   واجهة عامة: window.Motion = { state, guard, wishChanged, leaveCartItem, pulse, skeleton, emptyHtml, openLightbox, off }
   ========================================================================== */
(function (root) {
  'use strict';
  var doc = root.document; if (!doc) return;
  var de = doc.documentElement, M = root.Motion = root.Motion || {};
  var EASE = 'cubic-bezier(.22,1,.36,1)', SPRING = 'cubic-bezier(.34,1.56,.64,1)';

  function off() {
    try { if (root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches) return true; } catch (e) { /* لا شيء */ }
    return de.getAttribute('data-lk-motion') === 'off' || de.hasAttribute('data-mo-off');
  }
  M.off = off;
  function anim(el, kf, opt) { try { if (el && el.animate && !off()) return el.animate(kf, opt); } catch (e) { /* اختياري */ } return null; }
  function css(s) { return (root.CSS && root.CSS.escape) ? root.CSS.escape(String(s)) : String(s).replace(/["\\]/g, '\\$&'); }

  /* ---------- 1) حالات الأزرار: idle / loading / success / error ---------- */
  var CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
  function clearIco(b) { var o = b.querySelectorAll(':scope > .mo-ico'); for (var i = 0; i < o.length; i++) o[i].remove(); }
  M.state = function (btn, st, o) {
    if (!btn || !btn.setAttribute) return; o = o || {};
    clearTimeout(btn.__moT); clearIco(btn);
    if (!st || st === 'idle') { btn.removeAttribute('data-mo-state'); btn.removeAttribute('aria-busy'); btn.classList.remove('mo-iconbtn'); return; }
    var w = btn.getBoundingClientRect().width; btn.classList.toggle('mo-iconbtn', w < 70);
    btn.setAttribute('data-mo-state', st);
    if (st === 'loading') { btn.setAttribute('aria-busy', 'true'); return; }
    btn.removeAttribute('aria-busy');
    var ico = doc.createElement('span'); ico.className = 'mo-ico'; ico.setAttribute('role', 'status');
    ico.innerHTML = (st === 'success' ? CHECK : CROSS) + ((o.label && w >= 70) ? '<span>' + o.label + '</span>' : '');
    btn.appendChild(ico);
    btn.__moT = setTimeout(function () { M.state(btn, 'idle'); }, o.ms || (st === 'error' ? 1500 : 1100));
  };
  // ينفّذ عملية غير متزامنة مع منع الضغط المتكرر، ثم success/error حسب النتيجة الفعلية
  M.guard = function (btn, fn, o) {
    if (btn && btn.__moBusy) return Promise.resolve();
    if (btn) { btn.__moBusy = 1; M.state(btn, 'loading'); }
    var fin = function (st) { if (btn) { btn.__moBusy = 0; M.state(btn, st, o); } };
    var p; try { p = Promise.resolve(fn()); } catch (e) { fin('error'); return Promise.reject(e); }
    return p.then(function (r) { fin('success'); return r; }, function (e) { fin('error'); throw e; });
  };

  // آخر زر ضُغط (لربط الأحداث الفعلية بالزر الذي سبّبها)
  var last = { el: null, t: 0 };
  var ADD_SEL = '.p-bag-btn:not(.is-alert), [data-dnc-act="add"], #pdAddBtn, .pd-buy-now';
  doc.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('button') : null;
    last = { el: t, t: Date.now() };
  }, true);
  function recentBtn(sel) { var b = last.el; return (b && b.isConnected && Date.now() - last.t < 500 && (!sel || b.matches(sel))) ? b : null; }

  /* ---------- 2) الإضافة للسلة: الحركة تتبع الحدث الحقيقي ---------- */
  doc.addEventListener('mo:cart-add', function () {
    var b = recentBtn(ADD_SEL); if (b) M.state(b, 'success', { label: 'تمت الإضافة', ms: 900 });
  });
  var prevCount = null;
  doc.addEventListener('mo:cart-count', function (e) {
    var n = e.detail && e.detail.count, grew = prevCount !== null && n !== prevCount; prevCount = n;
    if (!grew) return;
    ['cartBadge', 'bnCartBadge'].forEach(function (id) {
      var el = doc.getElementById(id); if (!el || n <= 0) return;
      anim(el, [{ scale: '1', translate: '0 0', opacity: 1 }, { scale: '1.5', translate: '0 -3px', opacity: 1, offset: .4 }, { scale: '1', translate: '0 0', opacity: 1 }], { duration: 380, easing: SPRING });
    });
  });

  // تحريك سطر السلة (الكمية/السعر) بعد تغيير فعلي
  M.pulse = function (el) { anim(el, [{ scale: '1' }, { scale: '1.25' }, { scale: '1' }], { duration: 280, easing: SPRING }); };
  function cartRowFor(id, fn) {
    var els = doc.querySelectorAll('#cartItemsList [onclick*="' + fn + '"], #shDrawerList [onclick*="' + fn + '"]'), hidden = null;
    for (var i = 0; i < els.length; i++) {
      if ((els[i].getAttribute('onclick') || '').indexOf("'" + id + "'") === -1) continue;
      var row = els[i].closest('.cart-item'); if (!row) continue;
      if (row.offsetParent !== null) return row;   // نفضّل الصف الظاهر (السلة الجانبية أو صفحة السلة)
      hidden = hidden || row;
    }
    return hidden;
  }
  M.pulseCartRow = function (id) {
    var row = cartRowFor(id, 'changeCartQty'); if (!row) return;
    M.pulse(row.querySelector('.cart-qty-val')); M.pulse(row.querySelector('.p-price'));
  };
  // خروج سطر السلة قبل الحذف الفعلي (يرجع true إن بدأ حركة وسيستدعي cb بعدها)
  M.leaveCartItem = function (id, cb) {
    if (off()) return false;
    var row = cartRowFor(id, 'removeCartItem');
    if (!row || row.classList.contains('mo-leave')) return false;   // لا حلقة: المحاولة الثانية (بعد الحركة) تُنفَّذ فعلياً
    row.classList.add('mo-leave'); setTimeout(cb, 250); return true;
  };

  /* ---------- 3) المفضلة: تحديث موضعي + نبضة + رذاذ، بلا إعادة رسم الصفحة ---------- */
  function burst(btn) {
    if (off()) return; var r = btn.getBoundingClientRect(); if (!r.width) return;
    var cx = r.left + r.width / 2, cy = r.top + r.height / 2, col = (root.getComputedStyle(btn).color) || '#e11d48';
    for (var i = 0; i < 6; i++) {
      var d = doc.createElement('i'), a = (Math.PI * 2 * i) / 6, dist = 20 + Math.random() * 8;
      d.style.cssText = 'position:fixed;z-index:9998;pointer-events:none;width:5px;height:5px;border-radius:50%;background:' + col + ';left:' + (cx - 2.5) + 'px;top:' + (cy - 2.5) + 'px';
      doc.body.appendChild(d);
      (function (dot) { var an = anim(dot, [{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: 'translate(' + Math.cos(a) * dist + 'px,' + Math.sin(a) * dist + 'px) scale(.2)', opacity: 0 }], { duration: 460, easing: EASE }); if (an) an.onfinish = function () { dot.remove(); }; else dot.remove(); })(d);
    }
  }
  function setHeart(btn, on, pop) {
    btn.classList.toggle('active', on); btn.classList.toggle('is-on', on); if (btn.hasAttribute('aria-pressed')) btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    var sv = btn.querySelector('svg'); if (sv) sv.setAttribute('fill', on ? 'currentColor' : 'none');
    if (pop) { btn.classList.remove('mo-heart-pop'); void btn.offsetWidth; btn.classList.add('mo-heart-pop'); if (on) burst(btn); }
  }
  // يرجع true إذا تم التحديث موضعياً (فلا حاجة لإعادة رسم العرض)
  M.wishChanged = function (id, on) {
    id = String(id); var hit = 0, i, els;
    els = doc.querySelectorAll('[onclick*="toggleWishlist"]');
    for (i = 0; i < els.length; i++) if ((els[i].getAttribute('onclick') || '').indexOf("'" + id + "'") !== -1) { setHeart(els[i], on, true); hit++; }
    els = doc.querySelectorAll('.dnc[data-pid="' + css(id) + '"] .dnc-wish'); for (i = 0; i < els.length; i++) { setHeart(els[i], on, true); hit++; }
    var pd = doc.getElementById('pdWishBtn');
    if (pd && typeof currentProductId !== 'undefined' && String(currentProductId) === id) { setHeart(pd, on, true); hit++; }
    // صفحة المفضلة: عند الإزالة تخرج البطاقة بحركة ثم يُعاد الرسم (حالة فراغ إن لزم)
    var grid = doc.getElementById('wishlistGrid');
    if (!on && grid && grid.offsetParent !== null) {
      var card = grid.querySelector('#prod-card-' + css(id)) || grid.querySelector('.dnc[data-pid="' + css(id) + '"]');
      if (card) {
        var done = function () { if (typeof root.renderCurrentActiveView === 'function') root.renderCurrentActiveView(); };
        if (off()) done(); else { card.classList.add('mo-card-leave'); setTimeout(done, 260); }
        return true;
      }
    }
    return hit > 0;
  };

  /* ---------- 4) تحميل الصور التدريجي + هيكل التحميل + حالة الفراغ ---------- */
  var IMG_BOX = '.product-thumb, .pd-image, .dnc-img, .cart-item .thumb';
  function trackImg(img) {
    if (img.__mo) return; var box = img.closest ? img.closest(IMG_BOX) : null; if (!box) return; img.__mo = 1;
    if (img.complete) { if (img.naturalWidth) box.classList.add('mo-img-ready'); else if (img.getAttribute('src')) box.classList.add('mo-img-failed'); }
  }
  doc.addEventListener('load', function (e) { var t = e.target; if (t && t.tagName === 'IMG' && t.closest) { var b = t.closest(IMG_BOX); if (b) { b.classList.remove('mo-img-failed'); b.classList.add('mo-img-ready'); } } }, true);
  doc.addEventListener('error', function (e) { var t = e.target; if (t && t.tagName === 'IMG' && t.closest) { var b = t.closest(IMG_BOX); if (b) { b.classList.remove('mo-img-ready'); b.classList.add('mo-img-failed'); } } }, true);

  M.skeleton = function (n) {
    var one = '<div class="mo-skel" aria-hidden="true"><div class="mo-sk mo-sk-img"></div><div class="mo-sk mo-sk-line"></div><div class="mo-sk mo-sk-line s"></div><div class="mo-sk mo-sk-line p"></div></div>', s = '';
    for (var i = 0; i < (n || 4); i++) s += one; return s;
  };
  var BOX_SVG = '<span class="mo-empty-ico" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M21 8l-9-5-9 5v8l9 5 9-5V8z"/><path d="M3.3 7.5L12 12.5l8.7-5M12 12.5V21"/></svg></span>';
  M.emptyHtml = function (msg) { return '<div class="no-results">' + BOX_SVG + msg + '</div>'; };
  // حارس أمان: لا يبقى هيكل التحميل أكثر من 8 ثوانٍ مهما حدث (الشبكة بطيئة/فشل)
  setTimeout(function () { if (!root.__catalogSettled) { root.__catalogSettled = true; if (typeof root.renderCurrentActiveView === 'function') root.renderCurrentActiveView(); } }, Math.max(0, 8000 - (root.performance ? root.performance.now() : 0)));

  /* ---------- 5) انتقال الصفحات الاتجاهي ---------- */
  var lastView = null;
  function watchViews() {
    var vs = doc.querySelectorAll('.view'); if (!vs.length) return;
    for (var i = 0; i < vs.length; i++) if (vs[i].classList.contains('active')) lastView = vs[i].id;
    var mo = new MutationObserver(function (ms) {
      for (var k = 0; k < ms.length; k++) {
        var t = ms[k].target; if (!t.classList.contains('active') || t.id === lastView) continue;
        var prev = lastView; lastView = t.id;
        de.setAttribute('data-mo-nav', t.id === 'view-product' ? 'forward' : (prev === 'view-product' ? 'back' : 'fade'));
      }
    });
    for (var j = 0; j < vs.length; j++) mo.observe(vs[j], { attributes: true, attributeFilter: ['class'] });
  }

  /* ---------- 6) معرض الصور: تكبير بالتحويم، شاشة كاملة، سحب، قرص، نقر مزدوج ---------- */
  function productUrls() {
    var out = [], p = (typeof currentProductId !== 'undefined' && typeof root.findProduct === 'function') ? root.findProduct(currentProductId) : null;
    if (!p) return out; var su = root.sanitizeUrl || function (u) { return u; };
    var raw = [p.imageUrl].concat(Array.isArray(p.images) ? p.images.map(function (x) { return x && x.url ? x.url : x; }) : []);
    raw.forEach(function (u) { u = typeof u === 'string' ? su(u) : ''; if (u && out.indexOf(u) === -1) out.push(u); });
    return out;
  }
  var lb = null;
  M.openLightbox = function (urls, start) {
    if (!urls || !urls.length || lb) return;
    var prevFocus = doc.activeElement, W = function () { return root.innerWidth; };
    var idx = Math.max(0, Math.min(start || 0, urls.length - 1)), sc = 1, tx = 0, ty = 0, dragX = 0, ptrs = {}, mode = '', sx = 0, sy = 0, pd0 = 0, sc0 = 1, tapT = 0;
    var el = doc.createElement('div'); el.className = 'mo-lb'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'معرض الصور');
    el.innerHTML = '<div class="mo-lb-stage"><div class="mo-lb-track">' + urls.map(function (u) { return '<div class="mo-lb-slide"><img alt="" draggable="false"></div>'; }).join('') + '</div></div>' +
      '<button class="mo-lb-close" aria-label="إغلاق" type="button">✕</button>' +
      (urls.length > 1 ? '<button class="mo-lb-nav prev" aria-label="السابق" type="button">‹</button><button class="mo-lb-nav next" aria-label="التالي" type="button">›</button><div class="mo-lb-count"></div>' : '');
    var track = el.querySelector('.mo-lb-track'), imgs = el.querySelectorAll('img'), cnt = el.querySelector('.mo-lb-count');
    for (var i = 0; i < imgs.length; i++) imgs[i].src = urls[i];
    doc.body.appendChild(el); lb = el; de.style.overflow = 'hidden';
    requestAnimationFrame(function () { el.classList.add('on'); });
    function cur() { return imgs[idx]; }
    function paint(smooth) {
      var dur = (smooth && !off()) ? '.28s' : '0s';
      track.style.transition = 'transform ' + dur + ' ' + EASE; track.style.transform = 'translate3d(' + (-idx * W() + dragX) + 'px,0,0)';
      for (var k = 0; k < imgs.length; k++) { var on = k === idx; imgs[k].style.transition = 'transform ' + dur + ' ' + EASE; imgs[k].style.transform = on ? 'translate(' + tx + 'px,' + ty + 'px) scale(' + sc + ')' : 'none'; }
      if (cnt) cnt.textContent = (idx + 1) + ' / ' + urls.length;
    }
    function clampPan() { var im = cur(), mx = Math.max(0, (im.clientWidth * sc - W()) / 2), my = Math.max(0, (im.clientHeight * sc - root.innerHeight) / 2); tx = Math.max(-mx, Math.min(mx, tx)); ty = Math.max(-my, Math.min(my, ty)); }
    function go(n) { if (n < 0 || n >= urls.length) { dragX = 0; paint(true); return; } idx = n; sc = 1; tx = ty = 0; dragX = 0; paint(true); }
    function close() { if (!lb) return; var n = lb; lb = null; doc.removeEventListener('keydown', onKey, true); de.style.overflow = ''; n.classList.remove('on'); setTimeout(function () { n.remove(); }, off() ? 0 : 230); try { if (prevFocus && prevFocus.focus) prevFocus.focus(); } catch (e) { /* لا شيء */ } }
    function zoomAt(s2) { sc = Math.max(1, Math.min(4, s2)); if (sc === 1) tx = ty = 0; clampPan(); paint(true); }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); close(); } else if (e.key === 'ArrowRight') go(idx + 1); else if (e.key === 'ArrowLeft') go(idx - 1); }
    doc.addEventListener('keydown', onKey, true);
    el.querySelector('.mo-lb-close').onclick = close;
    var pv = el.querySelector('.prev'), nx = el.querySelector('.next'); if (pv) pv.onclick = function () { go(idx - 1); }; if (nx) nx.onclick = function () { go(idx + 1); };
    var stage = el.querySelector('.mo-lb-stage');
    function dist() { var k = Object.keys(ptrs); if (k.length < 2) return 0; var a = ptrs[k[0]], b = ptrs[k[1]]; return Math.hypot(a.x - b.x, a.y - b.y); }
    stage.addEventListener('pointerdown', function (e) {
      ptrs[e.pointerId] = { x: e.clientX, y: e.clientY }; try { stage.setPointerCapture(e.pointerId); } catch (x) { /* لا شيء */ }
      var n = Object.keys(ptrs).length;
      if (n === 2) { mode = 'pinch'; pd0 = dist(); sc0 = sc; } else { mode = ''; sx = e.clientX; sy = e.clientY; }
    });
    stage.addEventListener('pointermove', function (e) {
      var p = ptrs[e.pointerId]; if (!p) return; var dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
      if (mode === 'pinch') { if (pd0) { sc = Math.max(1, Math.min(4, sc0 * dist() / pd0)); clampPan(); paint(false); } return; }
      var tdx = e.clientX - sx, tdy = e.clientY - sy;
      if (!mode) { if (Math.abs(tdx) < 8 && Math.abs(tdy) < 8) return; mode = sc > 1 ? 'pan' : (Math.abs(tdx) > Math.abs(tdy) ? 'swipe' : 'down'); }
      if (mode === 'pan') { tx += dx; ty += dy; clampPan(); paint(false); }
      else if (mode === 'swipe') { dragX = tdx; if ((idx === 0 && tdx > 0) || (idx === urls.length - 1 && tdx < 0)) dragX = tdx * 0.3; paint(false); }
      else if (mode === 'down') { ty = Math.max(0, tdy); cur().style.transform = 'translate(0,' + ty + 'px) scale(' + Math.max(.7, 1 - ty / 900) + ')'; el.style.background = 'rgba(15,18,20,' + Math.max(.3, .94 - ty / 500) + ')'; }
    });
    function up(e) {
      var had = ptrs[e.pointerId]; delete ptrs[e.pointerId]; if (!had) return;
      if (mode === 'pinch') { if (Object.keys(ptrs).length < 2) { mode = 'pinched'; if (sc < 1.05) zoomAt(1); } return; }
      var tdx = e.clientX - sx, tdy = e.clientY - sy;
      if (mode === 'swipe') { if (Math.abs(tdx) > W() * 0.18) go(tdx < 0 ? idx + 1 : idx - 1); else { dragX = 0; paint(true); } }
      else if (mode === 'down') { if (ty > 110) close(); else { ty = 0; el.style.background = ''; paint(true); } }
      else if (mode === '' && Math.abs(tdx) < 8 && Math.abs(tdy) < 8) {   // نقرة: مزدوجة = تكبير/تصغير، ومفردة على الخلفية = إغلاق
        var now = Date.now(); if (now - tapT < 300) { zoomAt(sc > 1 ? 1 : 2.5); tapT = 0; } else { tapT = now; var tgt = e.target; setTimeout(function () { if (tapT && Date.now() - tapT >= 280 && sc === 1 && tgt && !(tgt.tagName === 'IMG')) close(); }, 300); }
      }
      mode = '';
    }
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('wheel', function (e) { e.preventDefault(); zoomAt(sc * (e.deltaY < 0 ? 1.15 : 0.87)); }, { passive: false });
    root.addEventListener('resize', function r() { if (!lb) { root.removeEventListener('resize', r); return; } paint(false); });
    paint(false); el.querySelector('.mo-lb-close').focus();
    return { close: close, go: go };
  };

  // صورة المنتج: تحويم (مؤشر دقيق) + نقر لفتح المعرض + سحب بين الصور عند وجود أكثر من صورة
  function setupPd() {
    var box = doc.getElementById('pdImage'); if (!box) return;
    function sync() {
      var img = box.querySelector('img'); box.classList.toggle('mo-zoomable', !!img);
      var dots = box.querySelector('.mo-gal-dots'); if (dots) dots.remove(); box.__urls = null; box.__i = 0;
      if (!img) return; var urls = productUrls(); if (urls.length < 2) return;
      box.__urls = urls; box.__i = Math.max(0, urls.indexOf(img.getAttribute('src')));
      dots = doc.createElement('div'); dots.className = 'mo-gal-dots'; dots.innerHTML = urls.map(function (u, k) { return '<i' + (k === box.__i ? ' class="on"' : '') + '></i>'; }).join(''); box.appendChild(dots);
    }
    new MutationObserver(function (ms) { if (ms.some(function (m) { return m.addedNodes.length && !(m.addedNodes[0].className === 'mo-gal-dots'); })) sync(); }).observe(box, { childList: true });
    sync();
    function step(d) {
      var u = box.__urls; if (!u) return; var n = box.__i + d; if (n < 0 || n >= u.length) return; var img = box.querySelector('img'); if (!img) return;
      box.__i = n; var a = anim(img, [{ opacity: 1 }, { opacity: 0 }], { duration: 110, fill: 'forwards' }), put = function () { img.src = u[n]; var b = anim(img, [{ opacity: 0 }, { opacity: 1 }], { duration: 180, fill: 'forwards' }); if (!b) img.style.opacity = 1; };
      if (a) a.onfinish = put; else put();
      var ds = box.querySelectorAll('.mo-gal-dots i'); for (var k = 0; k < ds.length; k++) ds[k].classList.toggle('on', k === n);
    }
    var sx = 0, sy = 0, moved = false, down = false;
    box.addEventListener('dragstart', function (e) { e.preventDefault(); });   // سحب الصورة الأصلي يلغي أحداث المؤشر
    box.addEventListener('pointerdown', function (e) { if (e.target.closest('button')) return; down = true; moved = false; sx = e.clientX; sy = e.clientY; });
    box.addEventListener('pointermove', function (e) {
      if (e.pointerType === 'mouse' && box.classList.contains('mo-zoomable') && !down) {
        var r = box.getBoundingClientRect(), img = box.querySelector('img'); if (img) { img.style.transformOrigin = ((e.clientX - r.left) / r.width * 100) + '% ' + ((e.clientY - r.top) / r.height * 100) + '%'; box.classList.add('mo-zoom-on'); }
      }
      if (down && Math.abs(e.clientX - sx) > 10) moved = true;
    });
    box.addEventListener('pointerleave', function () { box.classList.remove('mo-zoom-on'); });
    box.addEventListener('pointerup', function (e) {
      if (!down) return; down = false; var dx = e.clientX - sx;
      if (moved && box.__urls && Math.abs(dx) > 40 && Math.abs(e.clientY - sy) < 60) { step(dx < 0 ? 1 : -1); return; }
      if (moved) return;
      var img = box.querySelector('img'); if (!img || e.target.closest('button')) return;
      var urls = box.__urls || productUrls(); if (!urls.length) urls = [img.currentSrc || img.src];
      box.classList.remove('mo-zoom-on'); M.openLightbox(urls, box.__i || 0);
    });
  }

  /* ---------- 7) منع الضغط المتكرر على العمليات غير المتزامنة (تسجيل الدخول…) ---------- */
  ['registerWithPhone', 'loginWithPhone', 'signInWithGoogle', 'cancelMyOrder'].forEach(function (name) {
    var f = root[name]; if (typeof f !== 'function' || f.__mo) return;
    var w = function () {
      var btn = recentBtn(); if (btn && btn.__moBusy) return;
      var r = f.apply(this, arguments);
      if (btn && r && typeof r.then === 'function') { btn.__moBusy = 1; M.state(btn, 'loading'); var done = function () { btn.__moBusy = 0; M.state(btn, 'idle'); }; r.then(done, done); }
      return r;
    }; w.__mo = 1; root[name] = w;
  });

  /* ---------- تهيئة ---------- */
  function init() {
    watchViews(); setupPd();
    var imgs = doc.querySelectorAll('img'); for (var i = 0; i < imgs.length; i++) trackImg(imgs[i]);
    new MutationObserver(function (ms) {
      for (var k = 0; k < ms.length; k++) for (var j = 0; j < ms[k].addedNodes.length; j++) {
        var n = ms[k].addedNodes[j]; if (n.nodeType !== 1) continue;
        if (n.tagName === 'IMG') trackImg(n); else if (n.querySelectorAll) { var l = n.querySelectorAll('img'); for (var q = 0; q < l.length; q++) trackImg(l[q]); }
      }
    }).observe(doc.body, { childList: true, subtree: true });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
