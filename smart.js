/* ==========================================================================
   smart.js — الميزات الذكية الخاصة بالصيدلية (المرحلة 4) — سكربت كلاسيكي بعد shopping.js و checkout.js
   • مساعد اختيار منتجات العناية: يصفّي منتجات المتجر الفعلية حسب القسم/الاحتياج/الفئة العمرية/الميزانية، ويذكر سبب ظهور كل منتج
     من نص المنتج نفسه فقط. لا تشخيص ولا توصيات علاجية ولا فوائد مخترعة، وفيه تنبيه واضح لاستشارة الصيدلي.
   • ابنِ بكجك: اختيار منتجات + مجموع حيّ + خصم حقيقي يُتحقَّق منه بالووركر عبر كود الكوبون الذي يحدده المدير (إن وُجد) + إضافة للسلة.
   • توصيات «قد يعجبك أيضاً» و«يكمل طلبك»: من بيانات الزبون الفعلية (سلة/مفضلة/مشاهدات) وبيانات المنتجات فقط، وتختفي إن لم توجد إشارات.
   • نقاط الولاء: بنية سياسة يحدّدها المدير، والنقاط تُحسب من طلبات الزبون المؤكَّدة (تم التسليم) فقط.
   واجهة عامة: window.Smart = { careFinder:{open}, bundle:{open}, recs:{list}, loyalty:{policy,summary} }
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

  /* ======================= 1) مساعد اختيار منتجات العناية ======================= */
  // الاحتياجات تُطابَق فقط بكلمات مكتوبة فعلاً في اسم/وصف/مكوّنات/استخدام المنتج؛ ولا يظهر خيار إلا إن وُجد له منتج بالمتجر.
  var NEEDS = [
    { id: 'hydrate', label: 'ترطيب', kw: ['ترطيب', 'مرطب', 'رطوب', 'hydrat', 'moistur'] },
    { id: 'clean', label: 'تنظيف', kw: ['غسول', 'منظف', 'تنظيف', 'cleans', 'wash'] },
    { id: 'sun', label: 'حماية من الشمس', kw: ['واقي', 'شمس', 'spf', 'sunscreen'] },
    { id: 'hair', label: 'عناية بالشعر', kw: ['شامبو', 'شعر', 'بلسم', 'hair', 'conditioner'] },
    { id: 'oral', label: 'عناية بالفم والأسنان', kw: ['معجون', 'اسنان', 'أسنان', 'فم', 'tooth', 'oral', 'dental'] },
    { id: 'body', label: 'عناية بالجسم', kw: ['لوشن', 'جسم', 'body'] },
    { id: 'baby', label: 'للأطفال والرضّع', kw: ['اطفال', 'أطفال', 'رضع', 'baby', 'kids', 'infant'] },
    { id: 'vit', label: 'فيتامينات ومكملات', kw: ['فيتامين', 'مكمل', 'vitamin', 'supplement'] }
  ];
  var FIELD_LABEL = { name: 'اسم المنتج', description: 'وصف المنتج', ingredients: 'مكوّناته', usage: 'طريقة استخدامه', brand: 'الماركة' };
  function needHits(p, needIds) {
    var out = [];
    NEEDS.forEach(function (n) {
      if (needIds.indexOf(n.id) === -1) return;
      var done = false;
      ['name', 'description', 'ingredients', 'usage', 'brand'].forEach(function (f) {
        if (done || !p[f]) return; var txt = norm(p[f]);
        for (var i = 0; i < n.kw.length; i++) if (txt.indexOf(norm(n.kw[i])) !== -1) { out.push({ need: n.label, kw: n.kw[i], field: FIELD_LABEL[f] }); done = true; break; }
      });
    });
    return out;
  }
  function availableNeeds() { var L = live(); return NEEDS.filter(function (n) { return L.some(function (p) { return needHits(p, [n.id]).length; }); }); }
  function ages() { var m = {}; live().forEach(function (p) { var a = String(p.ageRange || '').trim(); if (a) m[a] = (m[a] || 0) + 1; }); return Object.keys(m).sort(function (a, b) { return m[b] - m[a]; }).slice(0, 8); }
  function budgetBuckets() {
    var pr = live().map(function (p) { return Number(p.price) || 0; }).filter(Boolean).sort(function (a, b) { return a - b; });
    if (pr.length < 3 || pr[0] === pr[pr.length - 1]) return [];
    var t1 = pr[Math.floor(pr.length / 3)], t2 = pr[Math.floor(pr.length * 2 / 3)];
    if (t1 === t2) return [];
    return [{ id: 'low', label: 'حتى ' + money(t1), max: t1 }, { id: 'mid', label: money(t1) + ' – ' + money(t2), min: t1, max: t2 }, { id: 'high', label: 'أكثر من ' + money(t2), min: t2 }];
  }
  function cfFilter(st, skip) {
    skip = skip || {}; var bk = budgetBuckets().filter(function (b) { return b.id === st.budget; })[0];
    return live().filter(function (p) {
      if (!skip.cat && st.cat && p.category !== st.cat) return false;
      if (!skip.age && st.age && String(p.ageRange || '').trim() !== st.age) return false;
      if (!skip.stock && st.stock && !inStock(p)) return false;
      var pr = Number(p.price) || 0; if (!skip.budget && bk && ((bk.min !== undefined && pr <= bk.min && bk.id !== 'low') || (bk.max !== undefined && pr > bk.max && bk.id !== 'high'))) return false;
      if (!skip.needs && st.needs.length && !needHits(p, st.needs).length) return false;
      return true;
    });
  }
  function cfRank(list, st) {
    return list.map(function (p) { return { p: p, h: needHits(p, st.needs) }; }).sort(function (a, b) { return b.h.length - a.h.length || (inStock(b.p) - inStock(a.p)) || ((Number(a.p.price) || 0) - (Number(b.p.price) || 0)); });
  }
  Smart.careFinder = {
    open: function () {
      var saved = load('sm_cf', {}), st = { cat: saved.cat || '', needs: Array.isArray(saved.needs) ? saved.needs : [], age: saved.age || '', budget: saved.budget || '', stock: saved.stock !== false }, step = 0;
      var needs = availableNeeds(), ag = ages(), bks = budgetBuckets(), usedCats = cats().filter(function (c) { return live().some(function (p) { return p.category === c.id; }); });
      if (st.cat && !usedCats.some(function (c) { return c.id === st.cat; })) st.cat = '';
      st.needs = st.needs.filter(function (n) { return needs.some(function (x) { return x.id === n; }); });
      var steps = ['cat']; if (needs.length) steps.push('needs'); if (ag.length) steps.push('age'); if (bks.length) steps.push('budget'); steps.push('result');
      var el = sheet('cfSheet', 'مساعد اختيار منتجات العناية');
      function pill(on, v, label, attr) { return '<button type="button" class="sh-pill sm-opt' + (on ? ' on' : '') + '" aria-pressed="' + (on ? 'true' : 'false') + '" data-cf="' + attr + '" data-v="' + esc(v) + '">' + esc(label) + '</button>'; }
      function body() {
        var k = steps[step], n = steps.length - 1, h = '';
        if (k === 'cat') h = '<h4 class="sm-q">أي قسم تبحثين عنه؟</h4><div class="sm-opts">' + pill(!st.cat, '', 'كل الأقسام', 'cat') + usedCats.map(function (c) { return pill(st.cat === c.id, c.id, c.label, 'cat'); }).join('') + '</div>';
        else if (k === 'needs') h = '<h4 class="sm-q">ما احتياجات العناية التي تهمّك؟</h4><p class="sm-hint">اختاري واحداً أو أكثر (اختياري). يُطابَق ما كُتب فعلاً في بيانات المنتجات.</p><div class="sm-opts">' + needs.map(function (x) { return pill(st.needs.indexOf(x.id) !== -1, x.id, x.label, 'need'); }).join('') + '</div>';
        else if (k === 'age') h = '<h4 class="sm-q">لمن المنتج؟ (الفئة العمرية)</h4><div class="sm-opts">' + pill(!st.age, '', 'لا يهم', 'age') + ag.map(function (a) { return pill(st.age === a, a, a, 'age'); }).join('') + '</div>';
        else if (k === 'budget') h = '<h4 class="sm-q">ما ميزانيتك للمنتج الواحد؟</h4><div class="sm-opts">' + pill(!st.budget, '', 'لا يهم', 'budget') + bks.map(function (b) { return pill(st.budget === b.id, b.id, b.label, 'budget'); }).join('') + '</div>';
        if (k !== 'result') return h + '<label class="sh-switch sm-sw"><input type="checkbox" data-cf="stock"' + (st.stock ? ' checked' : '') + '><span>أرني المتوفر فقط</span></label>';
        var all = cfRank(cfFilter(st), st), ph = '';
        ph += '<div class="sm-sum">' + [st.cat ? (cats().filter(function (c) { return c.id === st.cat; })[0] || {}).label : 'كل الأقسام'].concat(st.needs.map(function (x) { return (needs.filter(function (y) { return y.id === x; })[0] || {}).label; })).concat(st.age ? [st.age] : []).concat(st.budget ? [(bks.filter(function (b) { return b.id === st.budget; })[0] || {}).label] : []).filter(Boolean).map(function (x) { return '<span class="sm-tag">' + esc(x) + '</span>'; }).join('') + '</div>';
        if (!all.length) {
          var relax = [['needs', 'بدون الاحتياجات'], ['budget', 'بدون الميزانية'], ['age', 'بدون الفئة العمرية'], ['cat', 'في كل الأقسام'], ['stock', 'مع غير المتوفر']].map(function (r) { var n2 = cfFilter(st, (function (o) { o[r[0]] = 1; return o; })({})).length; return n2 ? '<button type="button" class="sh-pill" data-cf="relax" data-v="' + r[0] + '">' + r[1] + ' (' + n2 + ')</button>' : ''; }).join('');
          return ph + '<div class="sm-empty"><b>لا توجد منتجات مطابقة تماماً.</b><p>جرّبي توسيع الاختيار:</p><div class="sm-opts">' + relax + '</div></div>' + disclaimer();
        }
        return ph + '<p class="sm-count">' + all.length + ' منتج مناسب من المتجر</p><div class="product-grid" id="cfResultGrid"></div>' + disclaimer();
      }
      function disclaimer() { return '<p class="sm-disc">ℹ️ هذه أداة لتصفية منتجات المتجر حسب ما كُتب في بياناتها، وليست تشخيصاً ولا وصفة علاجية. للأدوية والحالات الصحية استشيري الصيدلي.</p><button type="button" class="sh-link" data-cf="consult">اسألي الصيدلي</button>'; }
      function draw(dir) {
        var n = steps.length - 1, last = step === n;
        el.innerHTML = '<div class="sh-sheet-card"><div class="sh-sheet-head"><button type="button" class="sh-x" data-cf="close" aria-label="إغلاق">✕</button><h3>مساعد العناية</h3><span class="sm-stepno">' + (last ? 'النتائج' : (step + 1) + ' / ' + n) + '</span></div><div class="sm-bar" aria-hidden="true"><i style="width:' + (step / n * 100) + '%"></i></div><div class="sh-sheet-body sm-body">' + body() + '</div><div class="sh-sheet-foot sm-foot">' +
          (step > 0 ? '<button type="button" class="co-back" data-cf="back">‹ رجوع</button>' : '') + (last ? '<button type="button" class="sh-apply" data-cf="restart">ابدئي من جديد</button>' : '<button type="button" class="sh-apply" data-cf="next">' + (step === n - 1 ? 'عرض المنتجات المناسبة' : 'التالي') + '</button>') + '</div></div>';
        if (last) { var g = $('cfResultGrid'); var ranked = cfRank(cfFilter(st), st).slice(0, 24); if (g && typeof root.renderProductGrid === 'function') { root.renderProductGrid('cfResultGrid', ranked.map(function (x) { return x.p; })); ranked.forEach(function (x) { var pid = String(x.p.id).replace(/["\\]/g, ''), c = g.querySelector('[id="prod-card-' + pid + '"]') || g.querySelector('.dnc[data-pid="' + pid + '"]');   /* البحث داخل الشبكة نفسها: نفس المعرّف قد يوجد ببطاقة الرئيسية */ if (c && x.h.length) { var w = doc.createElement('div'); w.className = 'sm-why'; w.textContent = 'ظهر لأنه ' + x.h.map(function (h) { return 'ذُكر «' + h.kw + '» في ' + h.field; }).join(' و'); c.appendChild(w); } }); } }
        var body_ = el.querySelector('.sm-body'); if (body_ && dir && !rm()) body_.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.22,1,.36,1)' });
      }
      el.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-cf]'); if (!b) return; var a = b.getAttribute('data-cf'), v = b.getAttribute('data-v');
        if (a === 'close') el.__close(); else if (a === 'cat') { st.cat = v; draw(); } else if (a === 'age') { st.age = v; draw(); } else if (a === 'budget') { st.budget = v; draw(); }
        else if (a === 'need') { var i = st.needs.indexOf(v); if (i === -1) st.needs.push(v); else st.needs.splice(i, 1); draw(); }
        else if (a === 'next') { step = Math.min(steps.length - 1, step + 1); save('sm_cf', st); draw(1); } else if (a === 'back') { step = Math.max(0, step - 1); draw(1); }
        else if (a === 'restart') { st = { cat: '', needs: [], age: '', budget: '', stock: true }; step = 0; save('sm_cf', st); draw(1); }
        else if (a === 'relax') { if (v === 'needs') st.needs = []; else if (v === 'budget') st.budget = ''; else if (v === 'age') st.age = ''; else if (v === 'cat') st.cat = ''; else if (v === 'stock') st.stock = false; save('sm_cf', st); draw(); }
        else if (a === 'consult') { el.__close(); if (typeof root.openConsultModal === 'function') root.openConsultModal(); }
      });
      el.addEventListener('change', function (e) { if (e.target.getAttribute && e.target.getAttribute('data-cf') === 'stock') { st.stock = e.target.checked; draw(); } });
      draw(); var f = el.querySelector('.sh-x'); if (f) f.focus();
    }
  };

  /* ======================= 2) ابنِ بكجك ======================= */
  function bbCfg() { var c = prof().bundleBuilder || {}; return { enabled: c.enabled !== false, min: Math.max(2, Math.min(10, Number(c.minItems) || 2)), code: String(c.couponCode || '').trim().toUpperCase() }; }
  Smart.bundle = {
    enabled: function () { return bbCfg().enabled && live().filter(inStock).length >= 2; },
    open: function () {
      var cfg = bbCfg(), sel = {}, group = '', quoteT = 0, quote = null, quoteFor = -1;
      var usedCats = cats().filter(function (c) { return live().filter(inStock).filter(function (p) { return p.category === c.id; }).length >= 1; });
      var el = sheet('bbSheet', 'ابنِ بكجك');
      function count() { return Object.keys(sel).reduce(function (a, id) { return a + sel[id]; }, 0); }
      function subtotal() { return Object.keys(sel).reduce(function (a, id) { var p = byId(id); return a + (p ? (Number(p.price) || 0) * sel[id] : 0); }, 0); }
      function maxQty(p) { var s = stockOf(p); return s === null ? 5 : Math.min(5, s); }
      function listHtml() {
        var L = live().filter(inStock).filter(function (p) { return !group || p.category === group; }).slice(0, 60);
        if (!L.length) return '<div class="sh-empty">لا توجد منتجات متوفرة بهذا القسم.</div>';
        return L.map(function (p) {
          var q = sel[p.id] || 0, im = img(p);
          return '<div class="bb-row' + (q ? ' on' : '') + '"><span class="sh-th">' + (im ? '<img src="' + esc(im) + '" alt="" loading="lazy">' : '📦') + '</span><span class="sh-tx"><b>' + esc(p.name) + '</b><small>' + esc(p.brand || '') + ' · <span class="mono">' + money(p.price) + '</span></small></span>' +
            (q ? '<span class="bb-step"><button type="button" aria-label="إنقاص" data-bb="dec" data-v="' + esc(p.id) + '">−</button><b class="mono" aria-live="polite">' + q + '</b><button type="button" aria-label="زيادة" data-bb="inc" data-v="' + esc(p.id) + '"' + (q >= maxQty(p) ? ' disabled' : '') + '>+</button></span>' : '<button type="button" class="bb-add" data-bb="inc" data-v="' + esc(p.id) + '">أضيفي</button>') + '</div>';
        }).join('');
      }
      function savingHtml() {
        if (count() < cfg.min) return '<small>اختاري ' + (cfg.min - count()) + ' ' + (cfg.min - count() === 1 ? 'منتجاً' : 'منتجات') + ' إضافياً على الأقل</small>';
        if (!cfg.code) return '<small>بلا خصم إضافي حالياً</small>';
        if (quote && quoteFor === subtotal()) return quote.ok ? '<small class="sh-ok">🎉 وفّري ' + money(quote.discount) + ' بكود ' + esc(cfg.code) + '</small>' : '<small class="sh-no">' + esc(quote.msg) + '</small>';
        return '<small>جاري التحقق من الخصم...</small>';
      }
      function requote() {
        clearTimeout(quoteT); if (!cfg.code || count() < cfg.min) return; var sub = subtotal(); if (quote && quoteFor === sub) return;
        quoteT = setTimeout(function () {
          fetch(root.WORKER_API_BASE + '/api/coupons/validate', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Pharmacy-Id': root.currentPharmacyId }, body: JSON.stringify({ code: cfg.code, subtotal: sub }) })
            .then(function (r) { return r.json().catch(function () { return {}; }); })
            .then(function (d) { if (sub !== subtotal()) return; quoteFor = sub; quote = d && d.success ? { ok: true, discount: Number(d.discountAmount || 0) } : { ok: false, msg: (d && d.message) || 'الخصم غير متاح لهذا البكج' }; var s = $('bbSaving'); if (s) s.innerHTML = savingHtml(); })
            .catch(function () { quoteFor = sub; quote = { ok: false, msg: 'تعذر التحقق من الخصم الآن' }; var s = $('bbSaving'); if (s) s.innerHTML = savingHtml(); });
        }, 380);
      }
      function foot() {
        var n = count(), ok = n >= cfg.min;
        return '<div class="bb-tray"><div><b class="mono">' + n + '</b> منتج · <b class="mono" id="bbTotal">' + money(subtotal()) + '</b><div id="bbSaving">' + savingHtml() + '</div></div></div><button type="button" class="sh-apply" data-bb="add"' + (ok ? '' : ' disabled') + '>أضيفي البكج للسلة</button>';
      }
      function draw(keepList) {
        if (!keepList) {
          el.innerHTML = '<div class="sh-sheet-card"><div class="sh-sheet-head"><button type="button" class="sh-x" data-bb="close" aria-label="إغلاق">✕</button><h3>🎁 ابنِ بكجك</h3></div><div class="sm-opts bb-groups"><button type="button" class="sh-pill sm-opt' + (!group ? ' on' : '') + '" data-bb="grp" data-v="">الكل</button>' + usedCats.map(function (c) { return '<button type="button" class="sh-pill sm-opt' + (group === c.id ? ' on' : '') + '" data-bb="grp" data-v="' + esc(c.id) + '">' + esc(c.label) + '</button>'; }).join('') + '</div><div class="sh-sheet-body bb-list" id="bbList"></div><div class="sh-sheet-foot" id="bbFoot"></div></div>';
        }
        var l = $('bbList'), st = l ? l.scrollTop : 0; if (l) { l.innerHTML = listHtml(); l.scrollTop = st; } var f = $('bbFoot'); if (f) f.innerHTML = foot(); requote();
      }
      el.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-bb]'); if (!b) return; var a = b.getAttribute('data-bb'), id = b.getAttribute('data-v');
        if (a === 'close') el.__close();
        else if (a === 'grp') { group = id; draw(false); }
        else if (a === 'inc') { var p = byId(id); if (!p) return; if ((sel[id] || 0) < maxQty(p)) sel[id] = (sel[id] || 0) + 1; else toast('هذه أقصى كمية متاحة'); draw(true); }
        else if (a === 'dec') { sel[id] = (sel[id] || 0) - 1; if (sel[id] <= 0) delete sel[id]; draw(true); }
        else if (a === 'add') {
          if (count() < cfg.min) return; var added = 0;
          Object.keys(sel).forEach(function (pid) { if (typeof root.addToCart === 'function') { root.addToCart(pid, true, sel[pid]); added += sel[pid]; } });
          if (cfg.code && typeof appliedPromo !== 'undefined' && !appliedPromo && typeof root.applyPromoCode === 'function') root.applyPromoCode(cfg.code);
          else toast('أُضيف البكج (' + added + ' منتجات) للسلة ✓');
          el.__close(); if (root.CartUI && root.CartUI.open) setTimeout(function () { root.CartUI.open(); }, 120);
        }
      });
      draw(false);
    }
  };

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

  /* ======================= 5) نقاط الدخول (الرئيسية + القائمة) ======================= */
  function mountEntries() {
    var home = $('view-home'), el = $('smEntries');
    var showB = Smart.bundle.enabled(), showC = availableNeeds().length > 0 || live().length > 0;
    if (home && (showB || showC)) {
      if (!el) {
        el = doc.createElement('div'); el.id = 'smEntries'; el.className = 'sm-entries';
        var anchor = home.querySelector('[data-home-section="categories"]'); if (anchor && anchor.parentNode === home) home.insertBefore(el, anchor.nextSibling); else home.appendChild(el);
        el.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-sm]'); if (!b) return; var a = b.getAttribute('data-sm'); if (a === 'care') Smart.careFinder.open(); else if (a === 'bundle') Smart.bundle.open(); });
      }
      var html = (showC ? '<button type="button" class="sm-entry" data-sm="care"><span aria-hidden="true">🧴</span><b>مساعد اختيار العناية</b><small>أجيبي عن أسئلة قصيرة لنعرض لكِ المنتجات المناسبة</small></button>' : '') + (showB ? '<button type="button" class="sm-entry" data-sm="bundle"><span aria-hidden="true">🎁</span><b>ابنِ بكجك</b><small>اختاري منتجاتك واطلبيها معاً' + (bbCfg().code ? ' بخصم' : '') + '</small></button>' : '');
      if (el.getAttribute('data-h') !== html) { el.setAttribute('data-h', html); el.innerHTML = html; }
    } else if (el) el.remove();
    var menu = doc.querySelector('.menu-links'); if (menu && !$('smMenuCare') && live().length) {
      var mk = function (id, ic, label, fn) { var b = doc.createElement('button'); b.className = 'menu-link'; b.id = id; b.type = 'button'; b.innerHTML = '<span aria-hidden="true" style="width:22px;text-align:center">' + ic + '</span> ' + label; b.addEventListener('click', function () { if (typeof root.closeMenu === 'function') root.closeMenu(); fn(); }); return b; };
      var ref = $('drawerConsultBtn') || menu.firstChild; menu.insertBefore(mk('smMenuCare', '🧴', 'مساعد اختيار العناية', function () { Smart.careFinder.open(); }), ref); menu.insertBefore(mk('smMenuBundle', '🎁', 'ابنِ بكجك', function () { Smart.bundle.open(); }), ref);
    }
    var mb = $('smMenuBundle'); if (mb) mb.style.display = Smart.bundle.enabled() ? '' : 'none';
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
  function refresh() { try { mountEntries(); mountRecs(); mountCartRecs(); mountLoyalty(); markStockButtons(); } catch (e) { console.warn('[Smart]', e); } }
  function later() { clearTimeout(rt); rt = setTimeout(refresh, 180); }
  function init() {
    refresh();
    new MutationObserver(function (ms) { for (var i = 0; i < ms.length; i++) for (var j = 0; j < ms[i].addedNodes.length; j++) { var n = ms[i].addedNodes[j]; if (n.nodeType === 1 && n.id !== 'smEntries' && (n.id || '').indexOf('smCartRecs') !== 0 && !(n.classList && n.classList.contains('sm-recs'))) { if (n.querySelector && (n.matches('.product-card') || n.querySelector('.product-card, .cart-item, .order-card') || n.id === 'coDrawer')) { later(); return; } } } }).observe(doc.body, { childList: true, subtree: true });
    var vs = doc.querySelectorAll('.view'); for (var k = 0; k < vs.length; k++) new MutationObserver(function (ms) { if (ms[0].target.classList.contains('active')) later(); }).observe(vs[k], { attributes: true, attributeFilter: ['class'] });
    doc.addEventListener('mo:cart-count', later); doc.addEventListener('mo:cart-add', later);
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', init); else init();
})(typeof window !== 'undefined' ? window : this);
