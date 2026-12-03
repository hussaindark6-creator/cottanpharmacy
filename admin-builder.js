/* ==========================================================
   admin-builder.js — واجهة المحرر المتقدم (Website Builder) فوق builder-core.js + design-renderer.js.
   ----------------------------------------------------------
   لا منطق تصميم هنا: كل التعديلات تمر عبر BuilderCore (فيرفض غير الصالح) وكل الرسم عبر DesignRenderer.
   المعاينة: iframe (sandbox=allow-same-origin، بلا سكربتات) يُحدَّث موضعياً بلا إعادة تحميل (يحفظ مكان التمرير).
   الحفظ: مسودة تلقائية على /api/admin/design/draft مع baseRev (تعارض = حوار)، والنشر صريح على /publish.
   mount(host, opts) للاختبار/التضمين، وopenDesignBuilder() لزر لوحة الأدمن.
   ========================================================== */
(function (root) {
  var GLOBAL = root;   // داخل mount يُحجَب الاسم root بعنصر الواجهة
  var PAGE_NAMES = { home: 'الرئيسية', products: 'كل المنتجات', categories: 'التصنيفات', brands: 'الماركات', bundles: 'البكجات', offers: 'العروض', wishlist: 'المفضلة', cart: 'السلة', checkout: 'إتمام الطلب', orders: 'الطلبات', account: 'الحساب', product: 'تفاصيل المنتج' };
  var TYPE_ICON = { content: '▦', collection: '🛍️', heading: 'H', text: '¶', image: '🖼️', button: '⬭', 'product-grid': '▤', spacer: '↕', divider: '―', block: '🧱' };
  var ERR = { locked: 'العنصر مقفل — افتحي القفل أولاً', limit_depth: 'وصلتِ للحد الأقصى من التداخل', limit_nodes: 'وصلتِ للحد الأقصى من العناصر', limit_children: 'وصلتِ للحد الأقصى من العناصر داخل القسم', limit_sections: 'وصلتِ للحد الأقصى من الأقسام',
    bad_kind: 'هذا العنصر لا يوضع هنا', bad_parent: 'لا يمكن وضع عناصر داخل هذا العنصر', slug_format: 'الرابط: أحرف إنجليزية صغيرة وأرقام وشرطات فقط (مثل about-us)', slug_reserved: 'هذا الرابط محجوز للنظام', slug_duplicate: 'هذا الرابط مستخدم لصفحة أخرى', system_page: 'هذه صفحة نظام ولا يمكن تغيير رابطها أو حذفها', cycle: 'لا يمكن نقل العنصر داخل نفسه', edge: 'لا يمكن التحريك أكثر', invalid_value: 'القيمة غير صالحة', unknown_prop: 'خاصية غير مدعومة', not_found: 'العنصر غير موجود' };
  var SRC_LABEL = { global: 'من الهوية العامة', page: 'من الصفحة', section: 'من القسم', element: 'من العنصر' };
  var EASY_STYLE = ['bg', 'fg', 'align', 'padY', 'cols', 'hidden'];
  var ROUTE_LABELS = { home: 'الرئيسية', products: 'كل المنتجات', categories: 'التصنيفات', brands: 'الماركات', bundles: 'البكجات', offers: 'العروض', wishlist: 'المفضلة', cart: 'السلة', checkout: 'إتمام الطلب', orders: 'طلباتي', account: 'حسابي' };
  var BIND_LABELS = { all: 'كل المنتجات', bestsellers: 'الأكثر مبيعاً', 'new': 'وصل حديثاً', offers: 'العروض', bundles: 'البكجات', brand: 'ماركة محددة', category: 'تصنيف محدد', selected: 'منتجات مختارة', related: 'ذات صلة', search: 'نتائج البحث' };
  var SORT_LABELS = { 'default': 'الافتراضي', newest: 'الأحدث', 'price-asc': 'السعر: الأقل', 'price-desc': 'السعر: الأعلى', discount: 'الأكبر خصماً' };
  var OPT_LABELS = { s: 'صغير', m: 'متوسط', l: 'كبير', xl: 'كبير جداً', xs: 'صغير جداً', '0': 'بلا', start: 'بداية', center: 'وسط', end: 'نهاية', narrow: 'ضيق', normal: 'عادي', wide: 'واسع', full: 'كامل', none: 'بلا', sm: 'خفيفة', md: 'متوسطة', lg: 'كبيرة', pill: 'دائرية',
    soft: 'ناعم', lift: 'بارز', solid: 'ممتلئ', outline: 'إطار', ghost: 'شفاف', square: 'مربع', rounded: 'مستدير', cover: 'تعبئة', contain: 'احتواء', stack: 'عمودي', row: 'أفقي', grid: 'شبكة', split: 'قسمين', slider: 'شريط أفقي', list: 'قائمة' };

  var CSS = '.bld{position:fixed;inset:0;z-index:9999;background:#f1f5f9;color:#0f172a;display:flex;flex-direction:column;font:14px/1.5 system-ui,"Segoe UI",Tahoma,sans-serif;direction:rtl}' +
    '.bld *{box-sizing:border-box}.bld button{font:inherit;cursor:pointer}.bld-top{display:flex;align-items:center;gap:8px;padding:8px 12px;background:#fff;border-bottom:1px solid #e2e8f0;flex-wrap:wrap}' +
    '.bld-btn{border:1px solid #cbd5e1;background:#fff;border-radius:10px;padding:6px 12px;min-height:34px}.bld-btn:hover:not(:disabled){background:#f1f5f9}.bld-btn:disabled{opacity:.4;cursor:not-allowed}' +
    '.bld-btn.primary{background:#2563eb;border-color:#2563eb;color:#fff}.bld-btn.primary:hover:not(:disabled){background:#1d4ed8}.bld-btn.on{background:#dbeafe;border-color:#2563eb}.bld-btn.danger{color:#b91c1c}' +
    '.bld-seg{display:inline-flex;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden}.bld-seg button{border:0;background:#fff;padding:6px 10px;min-height:34px}.bld-seg button.on{background:#2563eb;color:#fff}.bld-seg button:disabled{opacity:.45;cursor:not-allowed}' +
    '.bld-sp{flex:1}.bld-chip{font-size:12px;padding:3px 9px;border-radius:999px;background:#e2e8f0}.bld-chip.warn{background:#fef3c7;color:#92400e}.bld-chip.ok{background:#dcfce7;color:#166534}.bld-chip.bad{background:#fee2e2;color:#991b1b}' +
    '.bld-notice{background:#eff6ff;border-bottom:1px solid #bfdbfe;color:#1e40af;padding:6px 12px;font-size:13px;display:flex;gap:8px;align-items:center}.bld-notice button{margin-inline-start:auto}' +
    '.bld-main{flex:1;min-height:0;display:grid;grid-template-columns:280px minmax(0,1fr) 320px;gap:0}.bld-panel{background:#fff;overflow:auto;min-height:0;border-inline-end:1px solid #e2e8f0}.bld-panel.insp{border-inline-end:0;border-inline-start:1px solid #e2e8f0}' +
    '.bld-canvas{overflow:auto;padding:12px;display:flex;justify-content:center;background:#e2e8f0;min-height:0}.bld-frame{background:#fff;border:0;box-shadow:0 4px 24px rgba(0,0,0,.15);border-radius:8px;width:100%;height:100%;min-height:400px;transition:width .2s}' +
    '.bld-frame[data-dev=tablet]{width:min(100%,768px)}.bld-frame[data-dev=mobile]{width:min(100%,390px)}' +
    '.bld-h{padding:10px 12px;font-weight:800;border-bottom:1px solid #e2e8f0;background:#f8fafc;position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:6px}' +
    '.bld-pal{display:flex;flex-wrap:wrap;gap:6px;padding:10px;border-bottom:1px solid #e2e8f0}.bld-pal button{border:1px dashed #94a3b8;background:#f8fafc;border-radius:8px;padding:5px 9px;font-size:12.5px}.bld-pal button:hover{background:#dbeafe}' +
    '.bld-row{display:flex;align-items:center;gap:4px;padding:5px 8px;border-bottom:1px solid #f1f5f9;cursor:pointer;min-height:36px}.bld-row:hover{background:#f8fafc}.bld-row.sel{background:#dbeafe}.bld-row.off .bld-lbl{opacity:.45;text-decoration:line-through}' +
    '.bld-row .ic{width:20px;text-align:center;color:#475569;flex:none}.bld-lbl{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bld-lbl small{color:#64748b;margin-inline-start:6px}' +
    '.bld-mini{border:0;background:transparent;border-radius:6px;min-width:26px;height:26px;padding:0;font-size:13px}.bld-mini:hover:not(:disabled){background:#cbd5e1}.bld-mini:disabled{opacity:.3}' +
    '.bld-row.drop-before{box-shadow:0 -3px 0 #2563eb}.bld-row.drop-after{box-shadow:0 3px 0 #2563eb}.bld-row.drop-inside{outline:2px solid #2563eb;outline-offset:-2px}' +
    '.bld-empty{padding:18px;color:#64748b;text-align:center}.bld-f{padding:8px 12px;border-bottom:1px solid #f1f5f9}.bld-f label{display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:12.5px;margin-bottom:4px;gap:6px}' +
    '.bld-f input[type=text],.bld-f input[type=number],.bld-f select,.bld-f textarea{width:100%;border:1px solid #cbd5e1;border-radius:8px;padding:6px 8px;font:inherit;background:#fff}.bld-f textarea{min-height:70px;resize:vertical}.bld-f .bad{border-color:#dc2626!important;background:#fef2f2}' +
    '.bld-f .src{font-weight:400;color:#64748b;font-size:11.5px}.bld-f .src.ov{color:#2563eb;font-weight:700}.bld-f input[type=color]{width:44px;height:32px;padding:0;border:1px solid #cbd5e1;border-radius:8px;background:#fff}.bld-f .line{display:flex;gap:6px;align-items:center}' +
    '.bld-g{padding:8px 12px 2px;font-weight:800;color:#475569;font-size:12px;background:#f8fafc}.bld-toast{position:absolute;bottom:18px;inset-inline:0;margin:auto;width:max-content;max-width:90%;background:#0f172a;color:#fff;padding:9px 16px;border-radius:10px;z-index:5;opacity:0;pointer-events:none;transition:opacity .2s}.bld-toast.on{opacity:1}' +
    '.bld-modal{position:absolute;inset:0;background:rgba(15,23,42,.5);display:flex;align-items:center;justify-content:center;z-index:6;padding:12px}.bld-modal>div{background:#fff;border-radius:14px;padding:18px;max-width:440px;width:100%;max-height:90%;overflow:auto}.bld-modal h3{margin:0 0 8px}.bld-modal .acts{display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex-wrap:wrap}' +
    '.bld-hist{display:flex;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid #f1f5f9}.bld-tabs{display:none}' +
    '@media (max-width:900px){.bld-main{grid-template-columns:1fr}.bld-main>.bld-panel,.bld-main>.bld-canvas{display:none}.bld[data-tab=nav] .bld-panel.nav{display:block}.bld[data-tab=canvas] .bld-canvas{display:flex}.bld[data-tab=insp] .bld-panel.insp{display:block}' +
    '.bld-tabs{display:flex;background:#fff;border-top:1px solid #e2e8f0}.bld-tabs button{flex:1;border:0;background:#fff;padding:10px;font-weight:700}.bld-tabs button.on{background:#dbeafe;color:#1d4ed8}.bld-top .hide-narrow{display:none}}';

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') el.textContent = attrs[k]; else if (k === 'class') el.className = attrs[k];
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] === true) el.setAttribute(k, ''); else if (attrs[k] !== false && attrs[k] !== null && attrs[k] !== undefined) el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function injectCss() {
    if (document.getElementById('bld-css')) return;
    var s = document.createElement('style'); s.id = 'bld-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  function mount(host, o) {
    injectCss();
    var S = o.S, BC = o.BC, DR = o.DR, R = o.R, api = o.api, SAVE_MS = o.autosaveMs === undefined ? 1200 : o.autosaveMs;
    var core, renderer, baseRev = 0, publishedJson = null, publishedVer = 0;
    var saveTimer = null, saving = false, saveAgain = false, status = 'saved', dragSpec = null, dropEl = null, editing = null, destroyed = false, lastSaveErr = '';
    var el = {}, frameDoc = null, frameReady = false, pendingCanvas = true;

    var root = h('div', { class: 'bld', 'data-tab': 'canvas', dir: 'rtl' });
    host.appendChild(root);

    // ---------- هيكل الواجهة ----------
    el.close = h('button', { class: 'bld-btn', 'data-r': 'close', text: '✕ إغلاق', onclick: function () { close(); } });
    el.page = h('select', { class: 'bld-btn', 'data-r': 'page', 'aria-label': 'الصفحة', onchange: function () { core.setPage(el.page.value); } });
    el.dev = h('div', { class: 'bld-seg', role: 'group', 'aria-label': 'الجهاز' }, [['desktop', '🖥️', 'ديسكتوب'], ['tablet', '📱', 'تابلت'], ['mobile', '📱', 'موبايل']].map(function (d) {
      return h('button', { 'data-dev': d[0], title: d[2], 'aria-label': d[2], text: d[0] === 'tablet' ? '▭' : d[1], onclick: function () { core.setDevice(d[0]); } });
    }));
    el.mode = h('div', { class: 'bld-seg', role: 'group', 'aria-label': 'الوضع' }, [['easy', 'سهل', 'خيارات أساسية فقط'], ['advanced', 'متقدم', 'كل خيارات التنسيق والأدوات'], ['free', 'حر', 'تخطيطات حرة (شبكة/صفوف/قسمين) وتداخل الأقسام']].map(function (m) {
      return h('button', { 'data-mode': m[0], text: m[1], title: m[2], onclick: function () { core.setMode(m[0]); } });
    }));
    el.pages = h('button', { class: 'bld-btn', 'data-r': 'pages', text: '📄 الصفحات', onclick: function () { openPages(); } });
    el.shop = h('button', { class: 'bld-btn hide-narrow', 'data-r': 'shop', text: '🛍️ أدوات التسوق', title: 'تصفية/ترتيب/ترقيم صفحة المنتجات وشريط السلة', onclick: function () { openShop(); } });
    el.cards = h('button', { class: 'bld-btn', 'data-r': 'cards', text: '🃏 البطاقات', title: 'استوديو بطاقات المنتجات', onclick: function () { openCards(); } });
    el.undo = h('button', { class: 'bld-btn', 'data-r': 'undo', text: '↶', title: 'تراجع (Ctrl+Z)', 'aria-label': 'تراجع', onclick: function () { core.undo(); } });
    el.redo = h('button', { class: 'bld-btn', 'data-r': 'redo', text: '↷', title: 'إعادة (Ctrl+Shift+Z)', 'aria-label': 'إعادة', onclick: function () { core.redo(); } });
    el.status = h('span', { class: 'bld-chip', 'data-r': 'status', role: 'status' });
    el.unpub = h('span', { class: 'bld-chip warn', 'data-r': 'unpub', text: 'تعديلات غير منشورة' });
    el.histBtn = h('button', { class: 'bld-btn hide-narrow', 'data-r': 'history', text: '🕘 السجل', onclick: function () { openHistory(); } });
    el.pub = h('button', { class: 'bld-btn primary', 'data-r': 'publish', text: '🚀 نشر', onclick: function () { openPublish(); } });
    var top = h('div', { class: 'bld-top' }, [el.close, el.page, el.pages, el.cards, el.shop, el.dev, el.mode, el.undo, el.redo, h('span', { class: 'bld-sp' }), el.status, el.unpub, el.histBtn, el.pub]);
    el.notice = h('div', { class: 'bld-notice', 'data-r': 'notice' }, [h('span', { text: 'ℹ️ المسودة تُحفظ تلقائياً. زر «نشر» يُظهر التصميم لزبائن المتجر: أقسام الرئيسية، الصفحات الجديدة (وروابطها بالقائمة)، وأقسام أعلى صفحات النظام.' }),
      h('button', { class: 'bld-btn', text: 'إخفاء', onclick: function () { el.notice.style.display = 'none'; } })]);

    el.nav = h('div', { class: 'bld-panel nav', 'data-r': 'nav' });
    el.canvas = h('div', { class: 'bld-canvas', 'data-r': 'canvas' });
    el.frame = h('iframe', { class: 'bld-frame', 'data-r': 'frame', title: 'معاينة الصفحة', sandbox: 'allow-same-origin', 'data-dev': 'desktop' });
    el.canvas.appendChild(el.frame);
    el.insp = h('div', { class: 'bld-panel insp', 'data-r': 'insp' });
    var main = h('div', { class: 'bld-main' }, [el.nav, el.canvas, el.insp]);
    el.tabs = h('div', { class: 'bld-tabs' }, [['nav', '🌲 العناصر'], ['canvas', '👁️ المعاينة'], ['insp', '🎛️ الخصائص']].map(function (t) { return h('button', { 'data-tab': t[0], text: t[1], onclick: function () { root.setAttribute('data-tab', t[0]); syncTabs(); } }); }));
    el.toast = h('div', { class: 'bld-toast', 'data-r': 'toast', role: 'alert' });
    [top, el.notice, main, el.tabs, el.toast].forEach(function (x) { root.appendChild(x); });

    function toast(msg) { el.toast.textContent = msg; el.toast.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { el.toast.classList.remove('on'); }, 2600); }
    function errText(r) { return ERR[r && r.error] || 'تعذر تنفيذ العملية'; }
    function syncTabs() { var t = root.getAttribute('data-tab'); Array.prototype.forEach.call(el.tabs.children, function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); }); }
    function doOp(r) { if (r && !r.ok) toast(errText(r)); return r; }

    // ---------- الشريط العلوي ----------
    function pageName(p) { return p.kind === 'system' ? (PAGE_NAMES[p.id] || p.title) : p.title; }
    function renderTop() {
      var st = core.getState(), d = core.getDesign();
      el.page.innerHTML = '';
      d.pages.forEach(function (p) { var op = h('option', { value: p.id, text: pageName(p) + (p.sections.length ? ' •' : '') }); if (p.id === st.pageId) op.selected = true; el.page.appendChild(op); });
      Array.prototype.forEach.call(el.dev.children, function (b) { b.classList.toggle('on', b.getAttribute('data-dev') === st.device); });
      Array.prototype.forEach.call(el.mode.children, function (b) { b.classList.toggle('on', b.getAttribute('data-mode') === st.mode); });
      el.undo.disabled = !st.canUndo; el.redo.disabled = !st.canRedo;
      el.frame.setAttribute('data-dev', st.device);
      el.unpub.style.display = JSON.stringify(d) !== publishedJson ? '' : 'none';
      renderStatus();
    }
    function renderStatus() {
      var map = { saved: ['✓ محفوظ', 'ok'], dirty: ['● تعديلات غير محفوظة', 'warn'], saving: ['⏳ جارٍ الحفظ…', ''], error: ['⚠️ تعذر الحفظ — ' + (lastSaveErr || 'سنعيد المحاولة'), 'bad'], conflict: ['⚠️ تعارض مع نسخة أخرى', 'bad'] };
      var m = map[status] || map.saved; el.status.textContent = m[0]; el.status.className = 'bld-chip ' + m[1]; el.status.setAttribute('data-status', status);
    }

    // ---------- المعاينة الحية ----------
    function skeleton() { return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link id="dn-fonts" rel="stylesheet" href=""><style>html,body{margin:0}</style><style id="dn-style"></style></head><body></body></html>'; }
    function fontsHref(d) {
      try { var u = R.fontsUrl({ font_body: d.tokens['font.body'], font_head: d.tokens['font.head'] === d.tokens['font.body'] ? 'same' : d.tokens['font.head'] }); return /^https:\/\/fonts\.googleapis\.com\//.test(u) ? u : ''; } catch (e) { return ''; }
    }
    function renderCanvas() {
      if (!frameReady) { pendingCanvas = true; return; }
      if (editing) return;
      var st = core.getState(), d = core.getDesign();
      var out = renderer.renderPage(d, st.pageId, { editor: true });
      frameDoc.getElementById('dn-style').textContent = out.css;
      var link = frameDoc.getElementById('dn-fonts'), href = fontsHref(d); if (link.getAttribute('href') !== href) link.setAttribute('href', href);
      var sy = frameDoc.defaultView.scrollY;
      frameDoc.body.innerHTML = out.html;
      frameDoc.defaultView.scrollTo(0, sy);
      markSelection();
    }
    function markSelection() {
      if (!frameReady) return;
      Array.prototype.forEach.call(frameDoc.querySelectorAll('.is-sel'), function (n) { n.classList.remove('is-sel'); });
      var id = core.getState().selectedId; if (!id) return;
      var n = frameDoc.querySelector('[data-n="' + id + '"]'); if (n) n.classList.add('is-sel');
    }
    function nodeAt(target) { return target && target.closest ? target.closest('[data-n]') : null; }
    function attachFrame() {
      frameDoc = el.frame.contentDocument; frameReady = true;
      frameDoc.addEventListener('click', function (e) {
        var n = nodeAt(e.target); e.preventDefault();
        if (editing) { if (n && n.getAttribute('data-n') === editing.id) return; finishEdit(true); }
        if (n) core.select(n.getAttribute('data-n'));
      });
      frameDoc.addEventListener('dblclick', function (e) { var n = nodeAt(e.target); if (n) startEdit(n); });
      frameDoc.addEventListener('keydown', function (e) { if (editing) { if (e.key === 'Escape') { e.preventDefault(); finishEdit(false); } else if (e.key === 'Enter' && editing.single) { e.preventDefault(); finishEdit(true); } } });
      frameDoc.addEventListener('dragstart', function (e) {
        var n = nodeAt(e.target); if (!n || n.getAttribute('data-k') === 'page') { e.preventDefault(); return; }
        dragSpec = { id: n.getAttribute('data-n') }; try { e.dataTransfer.setData('text/plain', dragSpec.id); e.dataTransfer.effectAllowed = 'move'; } catch (x) { /* بعض المتصفحات */ }
      });
      frameDoc.addEventListener('dragover', function (e) { var n = nodeAt(e.target); if (n) hoverDrop(n, e, 'canvas'); });
      frameDoc.addEventListener('drop', function (e) { var n = nodeAt(e.target); e.preventDefault(); if (n) doDrop(n.getAttribute('data-n'), e, n, 'canvas'); clearDrop(); });
      frameDoc.addEventListener('dragend', function () { dragSpec = null; clearDrop(); });
      frameDoc.addEventListener('dragleave', function (e) { if (!e.relatedTarget) clearDrop(); });
      pendingCanvas = false; renderCanvas();
    }
    el.frame.addEventListener('load', attachFrame);
    el.frame.srcdoc = skeleton();

    // ---------- تحرير النص داخل المعاينة ----------
    function startEdit(n) {
      var id = n.getAttribute('data-n'), t = n.getAttribute('data-t'), key = t === 'button' ? 'label' : (t === 'heading' || t === 'text' ? 'text' : null);
      if (!key || core.isLocked(id)) return;
      editing = { id: id, key: key, el: n, single: t !== 'text', original: n.textContent };
      n.removeAttribute('draggable'); n.setAttribute('contenteditable', 'true'); n.focus();
      var rg = frameDoc.createRange(); rg.selectNodeContents(n); var sel = frameDoc.defaultView.getSelection(); sel.removeAllRanges(); sel.addRange(rg);
      n.addEventListener('blur', onEditBlur);
    }
    function onEditBlur() { finishEdit(true); }
    function finishEdit(commit) {
      if (!editing) return; var e = editing; editing = null;
      e.el.removeEventListener('blur', onEditBlur); e.el.removeAttribute('contenteditable');
      var val = e.el.innerText.replace(/\u00a0/g, ' ');
      if (commit && val !== e.original) doOp(core.setProp(e.id, e.key, e.single ? val.replace(/\s+/g, ' ').trim() : val.trim()));
      renderCanvas(); renderInspectorValues();
    }

    // ---------- السحب والإفلات ----------
    function posFor(rect, y, isContainer) {
      var f = (y - rect.top) / Math.max(1, rect.height);
      if (isContainer) return f < 0.25 ? 'before' : (f > 0.75 ? 'after' : 'inside');
      return f < 0.5 ? 'before' : 'after';
    }
    function clearDrop() {
      if (dropEl) { dropEl.classList.remove('dn-drop-before', 'dn-drop-after', 'dn-drop-inside', 'drop-before', 'drop-after', 'drop-inside'); dropEl = null; }
    }
    function hoverDrop(n, e, space) {
      if (!dragSpec) return;
      var id = n.getAttribute('data-n') || n.getAttribute('data-id'), rect = n.getBoundingClientRect();
      var info = core.find(id); if (!info) return;
      var isContainer = info.isPage || !!(S.SECTIONS[info.node.t] && S.SECTIONS[info.node.t].children);
      var pos = info.isPage ? 'inside' : posFor(rect, e.clientY, isContainer), t = core.dropTarget(dragSpec, id, pos);
      if (!t && pos === 'inside') { pos = posFor(rect, e.clientY, false); t = core.dropTarget(dragSpec, id, pos); }
      clearDrop();
      if (!t) return;
      e.preventDefault(); try { e.dataTransfer.dropEffect = dragSpec.id ? 'move' : 'copy'; } catch (x) { /* لا شيء */ }
      dropEl = n; n.classList.add(space === 'canvas' ? 'dn-drop-' + pos : 'drop-' + pos);
    }
    function doDrop(overId, e, n, space) {
      if (!dragSpec) return;
      var info = core.find(overId); if (!info) return;
      var isContainer = info.isPage || !!(S.SECTIONS[info.node.t] && S.SECTIONS[info.node.t].children);
      var pos = info.isPage ? 'inside' : posFor(n.getBoundingClientRect(), e.clientY, isContainer), t = core.dropTarget(dragSpec, overId, pos);
      if (!t && pos === 'inside') { pos = posFor(n.getBoundingClientRect(), e.clientY, false); t = core.dropTarget(dragSpec, overId, pos); }
      var spec = dragSpec; dragSpec = null;
      if (!t) { toast('لا يمكن الإفلات هنا'); return; }
      doOp(spec.id ? core.move(spec.id, t.parentRef, t.index) : core.add(t.parentRef, spec.type, t.index));
    }

    // ---------- شجرة العناصر + الإضافة ----------
    function insertionFor(type) {
      var st = core.getState(), cand = [];
      if (st.selectedId) { cand.push([st.selectedId, 'inside']); cand.push([st.selectedId, 'after']); }
      cand.push([st.pageId, 'inside']);
      for (var i = 0; i < cand.length; i++) { var t = core.dropTarget({ type: type }, cand[i][0], cand[i][1]); if (t) return t; }
      return null;
    }
    function addType(type) {
      var t = insertionFor(type);
      if (!t) { toast('لا يمكن إضافة هذا العنصر هنا — حدّدي قسماً أولاً'); return; }
      doOp(core.add(t.parentRef, type, t.index));
    }
    function renderNav() {
      var pal = h('div', { class: 'bld-pal', 'data-r': 'palette' }), easyTypes = ['content', 'collection', 'heading', 'text', 'image', 'button'];
      var st = core.getState();
      BC.PALETTE.forEach(function (p) {
        if (st.mode === 'easy' && easyTypes.indexOf(p.type) === -1) return;
        pal.appendChild(h('button', { 'data-add': p.type, draggable: 'true', title: p.group, text: (TYPE_ICON[p.type] || '+') + ' ' + p.label,
          onclick: function () { addType(p.type); },
          ondragstart: function (e) { dragSpec = { type: p.type }; try { e.dataTransfer.setData('text/plain', p.type); e.dataTransfer.effectAllowed = 'copy'; } catch (x) { /* لا شيء */ } },
          ondragend: function () { dragSpec = null; clearDrop(); } }));
      });
      var list = h('div', { 'data-r': 'tree', ondragover: function (e) { var r = nodeAtRow(e.target); if (r) hoverDrop(r, e, 'nav'); }, ondrop: function (e) { var r = nodeAtRow(e.target); e.preventDefault(); if (r) doDrop(r.getAttribute('data-id'), e, r, 'nav'); clearDrop(); }, ondragleave: function () { /* يُمسح عند الإفلات/الانتهاء */ } });
      var rows = core.tree();
      if (!rows.length) list.appendChild(h('div', { class: 'bld-empty', text: 'الصفحة فارغة. أضيفي قسماً من الأزرار أعلاه.' }));
      rows.forEach(function (r) { list.appendChild(rowEl(r, st)); });
      el.nav.innerHTML = '';
      el.nav.appendChild(h('div', { class: 'bld-h', text: '➕ إضافة' })); el.nav.appendChild(pal);
      el.nav.appendChild(h('div', { class: 'bld-h', text: '🌲 عناصر الصفحة' })); el.nav.appendChild(list);
    }
    function nodeAtRow(t) { return t && t.closest ? t.closest('[data-id]') : null; }
    function rowEl(r, st) {
      var sel = st.selectedId === r.id, lockedAny = r.locked || r.lockedByParent;
      var row = h('div', { class: 'bld-row' + (sel ? ' sel' : '') + (r.off ? ' off' : ''), 'data-id': r.id, 'data-t': r.t, draggable: lockedAny ? false : 'true', role: 'treeitem', 'aria-selected': sel ? 'true' : 'false',
        style: 'padding-inline-start:' + (8 + r.depth * 14) + 'px', onclick: function () { core.select(r.id); },
        ondragstart: function (e) { dragSpec = { id: r.id }; try { e.dataTransfer.setData('text/plain', r.id); e.dataTransfer.effectAllowed = 'move'; } catch (x) { /* لا شيء */ } },
        ondragend: function () { dragSpec = null; clearDrop(); } });
      row.appendChild(h('span', { class: 'ic', text: TYPE_ICON[r.t] || '•' }));
      row.appendChild(h('span', { class: 'bld-lbl' }, [r.label, r.name ? h('small', { text: r.name }) : null]));
      row.appendChild(h('button', { class: 'bld-mini', 'data-act': 'off', title: r.off ? 'إظهار' : 'إخفاء مؤقت', 'aria-label': r.off ? 'إظهار' : 'إخفاء', text: r.off ? '🙈' : '👁', onclick: function (e) { e.stopPropagation(); doOp(core.setOff(r.id, !r.off)); } }));
      row.appendChild(h('button', { class: 'bld-mini', 'data-act': 'lock', title: r.locked ? 'فتح القفل' : 'قفل', 'aria-label': r.locked ? 'فتح القفل' : 'قفل', text: r.locked ? '🔒' : '🔓', onclick: function (e) { e.stopPropagation(); doOp(core.setLocked(r.id, !r.locked)); } }));
      if (sel) {
        var acts = [['up', '⬆', 'تحريك لأعلى', function () { return core.moveUp(r.id); }], ['down', '⬇', 'تحريك لأسفل', function () { return core.moveDown(r.id); }],
          ['dup', '⧉', 'تكرار', function () { return core.duplicate(r.id); }], ['del', '🗑', 'حذف', function () { return core.remove(r.id); }]];
        if (st.mode === 'free') acts.splice(2, 0, ['in', '⇥', 'إدخال داخل السابق', function () { return core.indent(r.id); }], ['out', '⇤', 'إخراج من الأب', function () { return core.outdent(r.id); }]);
        acts.forEach(function (a) { row.appendChild(h('button', { class: 'bld-mini', 'data-act': a[0], title: a[2], 'aria-label': a[2], text: a[1], onclick: function (e) { e.stopPropagation(); doOp(a[3]()); } })); });
      }
      return row;
    }

    // ---------- لوحة الخصائص ----------
    var fieldCtl = {};   // key → { setValue, meta }
    function renderInspector() {
      el.insp.innerHTML = ''; fieldCtl = {};
      var st = core.getState();
      el.insp.appendChild(h('div', { class: 'bld-h', text: '🎛️ الخصائص' }));
      if (!st.selectedId) { el.insp.appendChild(h('div', { class: 'bld-empty', text: 'اضغطي على أي عنصر في المعاينة أو في الشجرة لتعديله.' })); return; }
      var ins = core.inspectorFor(st.selectedId); if (!ins) return;
      var head = h('div', { class: 'bld-f' }, [h('div', { style: 'font-weight:800', text: ins.label + (ins.locked ? ' 🔒' : '') + (ins.lockedByParent ? ' (مقفل بالأب)' : '') })]);
      if (ins.kind !== 'page') {
        var nm = h('input', { type: 'text', 'data-f': 'name', placeholder: 'اسم العنصر (اختياري)', value: ins.name, maxlength: '40', style: 'margin-top:6px', oninput: function () { doOp(core.rename(ins.id, nm.value)); } });
        head.appendChild(nm);
      }
      if (st.device !== 'desktop') head.appendChild(h('div', { class: 'src', style: 'margin-top:6px', text: 'تعدّلين الآن قيم ' + (st.device === 'tablet' ? 'التابلت' : 'الموبايل') + ' فقط — بقية القيم تُورَّث من الأكبر.' }));
      el.insp.appendChild(head);
      if (ins.page) el.insp.appendChild(pageMetaEl(ins));
      var fields = ins.fields.filter(function (f) {
        if (st.mode === 'easy') return f.group === 'content' || EASY_STYLE.indexOf(f.key) !== -1;
        if (st.mode === 'advanced' && ins.type === 'content' && (f.key === 'layout' || f.key === 'cols')) return false;   // التخطيطات الحرة بالوضع الحر
        return true;
      });
      var groups = [['content', 'المحتوى'], ['style', 'التنسيق']];
      groups.forEach(function (g) {
        var fs = fields.filter(function (f) { return f.group === g[0]; }); if (!fs.length) return;
        el.insp.appendChild(h('div', { class: 'bld-g', text: g[1] }));
        fs.forEach(function (f) { el.insp.appendChild(fieldEl(ins, f)); });
      });
    }
    function metaText(f, dev) {
      var ov = dev === 'desktop' ? f.overridden : f.overridden;
      if (ov) return ['مخصّص', true];
      return [f.source ? SRC_LABEL[f.source] || f.source : 'افتراضي', false];
    }
    function fieldEl(ins, f) {
      var st = core.getState(), dev = st.device, locked = ins.locked || ins.lockedByParent;
      var wrap = h('div', { class: 'bld-f', 'data-field': f.key });
      var src = h('span', { class: 'src' }), reset = h('button', { class: 'bld-mini', 'data-reset': f.key, title: 'إعادة للوراثة', 'aria-label': 'إعادة للوراثة', text: '↺', onclick: function () { doOp(core.resetProp(ins.id, f.key, dev)); renderInspector(); } });
      wrap.appendChild(h('label', null, [f.label, h('span', null, [src, reset])]));
      function commit(v, ctl) { var r = core.setProp(ins.id, f.key, v, dev); if (!r.ok) { if (ctl) ctl.classList.add('bad'); toast(errText(r)); } else if (ctl) ctl.classList.remove('bad'); return r; }
      var cur = dev === 'desktop' ? f.value : f.deviceValue, eff = f.effective, ctl;
      if (f.type === 'enum') {
        ctl = h('select', { 'data-f': f.key, disabled: locked, onchange: function () { commit(ctl.value, ctl); } });
        ctl.appendChild(h('option', { value: '', text: '— موروث —' }));
        f.options.forEach(function (op) { ctl.appendChild(h('option', { value: op, text: OPT_LABELS[op] || op })); });
        ctl.value = cur === undefined ? '' : cur;
        ctl.onchange = function () { if (ctl.value === '') doOp(core.resetProp(ins.id, f.key, dev)); else commit(ctl.value, ctl); };
      } else if (f.type === 'hex') {
        var inp = h('input', { type: 'color', 'data-f': f.key, disabled: locked, value: /^#[0-9a-fA-F]{6}$/.test(eff || '') ? String(eff).toLowerCase() : '#ffffff', oninput: function () { commit(inp.value, inp); } });
        ctl = h('div', { class: 'line' }, [inp]);
      } else if (f.type === 'int') {
        ctl = h('input', { type: 'number', 'data-f': f.key, disabled: locked, min: f.min, max: f.max, value: cur === undefined ? '' : cur, placeholder: eff === undefined ? '' : String(eff), oninput: function () { if (ctl.value === '') doOp(core.resetProp(ins.id, f.key, dev)); else commit(Number(ctl.value), ctl); } });
      } else if (f.type === 'bool') {
        ctl = h('input', { type: 'checkbox', 'data-f': f.key, disabled: locked, onchange: function () { commit(ctl.checked, ctl); } }); ctl.checked = cur === true || (cur === undefined && eff === true);
      } else if (f.type === 'mtext') {
        ctl = h('textarea', { 'data-f': f.key, disabled: locked, maxlength: f.max, oninput: function () { commit(ctl.value, ctl); } }); ctl.value = cur === undefined ? '' : cur;
      } else if (f.type === 'text' || f.type === 'image') {
        ctl = h('input', { type: 'text', 'data-f': f.key, disabled: locked, maxlength: f.max || 300, placeholder: f.type === 'image' ? 'رابط الصورة (من صور متجرك)' : '', dir: f.type === 'image' ? 'ltr' : 'rtl', value: cur === undefined ? '' : cur, oninput: function () { if (ctl.value === '' && f.type === 'image') doOp(core.resetProp(ins.id, f.key, dev)); else commit(ctl.value, ctl); } });
      } else if (f.type === 'go') {
        ctl = h('select', { 'data-f': f.key, disabled: locked });
        ctl.appendChild(h('option', { value: '', text: '— بلا رابط —' }));
        Object.keys(ROUTE_LABELS).forEach(function (rt) { ctl.appendChild(h('option', { value: rt, text: ROUTE_LABELS[rt] })); });
        if (cur && !ROUTE_LABELS[cur]) ctl.appendChild(h('option', { value: cur, text: cur }));
        ctl.value = cur === undefined ? '' : cur;
        ctl.onchange = function () { if (ctl.value === '') doOp(core.resetProp(ins.id, f.key, dev)); else commit(ctl.value, ctl); };
      } else if (f.type === 'cardref') {
        ctl = h('select', { 'data-f': f.key, disabled: locked });
        f.options.forEach(function (id, i) { ctl.appendChild(h('option', { value: id, text: f.optionLabels[i] || id })); });
        ctl.value = cur === undefined ? (f.options[0] || '') : cur; ctl.onchange = function () { commit(ctl.value, ctl); };
      } else if (f.type === 'bind') {
        ctl = bindEl(function (v) { return core.setProp(ins.id, f.key, v, core.getState().device); }, f.key, cur, locked);
      } else if (f.type === 'block') {
        ctl = h('div', { class: 'src', text: String(cur || '') });
      } else { ctl = h('div', { class: 'src', text: 'غير مدعوم' }); }
      wrap.appendChild(ctl);
      fieldCtl[f.key] = { src: src, reset: reset, f: f };
      applyMeta(f, src, reset, dev);
      return wrap;
    }
    function applyMeta(f, src, reset, dev) {
      var m = metaText(f, dev); src.textContent = m[0]; src.classList.toggle('ov', m[1]); reset.style.display = f.overridden ? '' : 'none';
    }
    var BIND_SHOWN = ['all', 'bestsellers', 'new', 'offers', 'brand', 'category', 'related'];   // المصادر المدعومة فعلياً بالمتجر
    function bindEl(apply, key, cur, locked) {
      var b = Object.assign({ src: 'bestsellers', sort: 'default', limit: 8 }, cur || {}), box = h('div', { 'data-f': key });
      function push() { var v = { src: b.src, sort: b.sort, limit: b.limit }; if (b.src === 'brand' || b.src === 'category') v.ref = b.ref || ''; var r = apply(v); if (!r.ok && !(b.src === 'brand' || b.src === 'category')) toast(errText(r)); }
      var srcSel = h('select', { 'data-bind': 'src', disabled: locked, onchange: function () { b.src = srcSel.value; refRow.style.display = (b.src === 'brand' || b.src === 'category') ? '' : 'none'; push(); } });
      BIND_SHOWN.forEach(function (s) { srcSel.appendChild(h('option', { value: s, text: BIND_LABELS[s] || s })); }); srcSel.value = b.src;
      var refIn = h('input', { type: 'text', 'data-bind': 'ref', disabled: locked, dir: 'auto', placeholder: 'اسم الماركة كما في المنتجات / معرّف التصنيف', value: b.ref || '', oninput: function () { b.ref = refIn.value.trim(); push(); } });
      var refRow = h('div', { style: 'margin-top:6px;display:' + ((b.src === 'brand' || b.src === 'category') ? '' : 'none') }, [refIn]);
      var sortSel = h('select', { 'data-bind': 'sort', disabled: locked, style: 'margin-top:6px', onchange: function () { b.sort = sortSel.value; push(); } });
      S.BIND_SOURCES && ['default', 'newest', 'price-asc', 'price-desc', 'discount'].forEach(function (s) { sortSel.appendChild(h('option', { value: s, text: SORT_LABELS[s] })); }); sortSel.value = b.sort;
      var lim = h('input', { type: 'number', 'data-bind': 'limit', disabled: locked, min: 1, max: 48, style: 'margin-top:6px', value: b.limit, oninput: function () { b.limit = Math.max(1, Math.min(48, Number(lim.value) || 1)); push(); } });
      [srcSel, refRow, sortSel, lim].forEach(function (x) { box.appendChild(x); });
      return box;
    }
    // تحديث المصدر/زر الإعادة بلا إعادة بناء الحقول (حتى لا يفقد المستخدم المؤشر أثناء الكتابة)
    function renderInspectorValues() {
      var st = core.getState(); if (!st.selectedId) return;
      var ins = core.inspectorFor(st.selectedId); if (!ins) return;
      ins.fields.forEach(function (f) { var c = fieldCtl[f.key]; if (c) { c.f = f; applyMeta(f, c.src, c.reset, st.device); } });
    }


    // ---------- أدوات التسوق: صفحة المنتجات + شريط السلة ----------
    function openShop() {
      var d = core.getDesign(), body = h('div', { 'data-r': 'shop-body' }), m;
      function fld(label, ctl) { return h('div', { class: 'bld-f' }, [h('label', null, [label]), ctl]); }
      function sel(key, group, opts, apply) {
        var c = h('select', { 'data-shop': group + '.' + key, onchange: function () { doOp(apply(key, c.value)); } });
        opts.forEach(function (o) { c.appendChild(h('option', { value: o[0], text: o[1] })); }); c.value = String(d[group][key]); return c;
      }
      function chk(key, group, apply) { var c = h('input', { type: 'checkbox', 'data-shop': group + '.' + key, onchange: function () { doOp(apply(key, c.checked)); } }); c.checked = !!d[group][key]; return c; }
      var L = function (k, v) { var p = {}; p[k] = v; return core.setListing(p); }, C = function (k, v) { var p = {}; p[k] = v; return core.setCartBar(p); };
      body.appendChild(h('div', { class: 'bld-g', text: 'صفحة المنتجات (كل المنتجات / التصنيفات / البحث)' }));
      body.appendChild(fld('تفعيل أدوات التصفية', chk('on', 'listing', L)));
      body.appendChild(fld('تبويبات التصفية', sel('chips', 'listing', [['categories', 'حسب التصنيف'], ['brands', 'حسب الماركة'], ['off', 'بدون']], L)));
      body.appendChild(fld('شكل التبويبات', sel('style', 'listing', [['pills', 'أقراص'], ['underline', 'خط سفلي'], ['boxed', 'مربعات']], L)));
      body.appendChild(fld('عدد المنتجات بجانب كل تبويب', chk('counts', 'listing', L)));
      body.appendChild(fld('قائمة الترتيب (الأحدث/السعر/الخصم)', chk('sort', 'listing', L)));
      body.appendChild(fld('الترقيم', sel('pager', 'listing', [['pages', 'أرقام صفحات'], ['more', 'زر «عرض المزيد»'], ['off', 'بدون (الكل)']], L)));
      var pp = h('input', { type: 'number', 'data-shop': 'listing.perPage', min: 4, max: 48, value: d.listing.perPage, oninput: function () { var n = Math.max(4, Math.min(48, Number(pp.value) || 12)); doOp(L('perPage', n)); } });
      body.appendChild(fld('منتجات بالصفحة الواحدة', pp));
      body.appendChild(h('div', { class: 'bld-g', text: 'شريط السلة الثابت (أسفل الشاشة)' }));
      body.appendChild(fld('تفعيل الشريط', chk('on', 'cartBar', C)));
      body.appendChild(fld('الشكل', sel('style', 'cartBar', [['bar', 'شريط عريض'], ['pill', 'حبّة عائمة'], ['compact', 'مدمج']], C)));
      var lb = h('input', { type: 'text', 'data-shop': 'cartBar.label', maxlength: '20', value: d.cartBar.label, oninput: function () { if (lb.value.trim()) doOp(C('label', lb.value.trim())); } });
      body.appendChild(fld('نص الزر', lb)); body.appendChild(fld('إظهار المجموع', chk('showTotal', 'cartBar', C)));
      body.appendChild(h('div', { class: 'src', style: 'padding:8px 12px', text: 'تظهر هذه الأدوات في المتجر بعد «نشر». الشريط يظهر فقط حين تكون السلة غير فارغة.' }));
      m = modal([h('h3', { text: 'أدوات التسوق' }), body, h('div', { class: 'acts' }, [h('button', { class: 'bld-btn primary', 'data-r': 'shop-close', text: 'تم', onclick: function () { m.close(); } })])]);
    }

    // ---------- استوديو البطاقات ----------
    var cardsStudio = null;
    function openCards() {
      if (!GLOBAL.BuilderCards || !DC) { toast('ملفات استوديو البطاقات غير محمَّلة'); return; }
      if (cardsStudio) return;
      cardsStudio = GLOBAL.BuilderCards.open({ core: core, S: S, DC: DC, DR: DR, renderer: renderer, h: h, toast: toast, host: root, onClose: function () { cardsStudio = null; } });
    }

    // ---------- الصفحات: خصائص الصفحة + نافذة الإدارة ----------
    function pageMetaEl(ins) {
      var pm = ins.page, box = h('div', { 'data-r': 'page-meta' }), sys = pm.system;
      function fld(label, ctl) { return h('div', { class: 'bld-f' }, [h('label', null, [label]), ctl]); }
      function upd(patch, ctl) { var r = core.updatePage(pm.id, patch); if (!r.ok) { if (ctl) ctl.classList.add('bad'); toast(errText(r)); } else if (ctl) ctl.classList.remove('bad'); return r; }
      box.appendChild(h('div', { class: 'bld-g', text: 'الصفحة' }));
      var title = h('input', { type: 'text', 'data-f': 'page-title', maxlength: '60', value: pm.title, disabled: sys, oninput: function () { if (title.value.trim()) upd({ title: title.value.trim() }, title); } });
      box.appendChild(fld('اسم الصفحة', title));
      if (sys) {
        box.appendChild(h('div', { class: 'bld-f' }, [h('div', { class: 'src', text: pm.id === 'home' ? 'الرئيسية: الأقسام الجديدة تُدرَج بين كتل الرئيسية الحالية (محتوى الكتل القديمة يُعدَّل من الاستوديو).' : 'صفحة نظام: أقسامك تظهر أعلى المحتوى الأصلي للصفحة دون تغييره.' })]));
      } else {
        var slug = h('input', { type: 'text', 'data-f': 'page-slug', dir: 'ltr', maxlength: '48', value: pm.slug, onchange: function () { var r = upd({ slug: slug.value.trim() }, slug); if (!r.ok) slug.value = core.pageMeta(pm.id).slug; else { toast('تم تغيير الرابط' + (pm.refs ? ' وتحديث ' + pm.refs + ' رابط داخلي' : '')); renderInspector(); } } });
        box.appendChild(fld('رابط الصفحة (#pg=…)', slug));
        box.appendChild(h('div', { class: 'bld-f' }, [h('div', { class: 'src', dir: 'ltr', text: '#pg=' + pm.slug + (pm.refs ? '   —   ' + pm.refs + ' رابط داخلي يشير إليها' : '') })]));
        var vis = h('input', { type: 'checkbox', 'data-f': 'page-visible', onchange: function () { upd({ visible: vis.checked }, vis); } }); vis.checked = pm.visible;
        box.appendChild(h('div', { class: 'bld-f' }, [h('label', null, ['ظاهرة للزبائن', vis])]));
        var navOn = h('input', { type: 'checkbox', 'data-f': 'page-nav', onchange: function () { upd({ nav: { on: navOn.checked } }, navOn); } }); navOn.checked = pm.nav.on;
        box.appendChild(h('div', { class: 'bld-f' }, [h('label', null, ['إظهار بقائمة التنقل', navOn])]));
        var navLabel = h('input', { type: 'text', 'data-f': 'page-nav-label', maxlength: '24', placeholder: 'اسم القائمة (اختياري)', value: pm.nav.label, oninput: function () { upd({ nav: { label: navLabel.value } }, navLabel); } });
        var navOrd = h('input', { type: 'number', 'data-f': 'page-nav-order', min: 0, max: 99, value: pm.nav.order, style: 'margin-top:6px', oninput: function () { upd({ nav: { order: Number(navOrd.value) } }, navOrd); } });
        box.appendChild(h('div', { class: 'bld-f' }, [h('label', null, ['ترتيب بالقائمة (الأصغر أولاً)']), navLabel, navOrd]));
        if (pm.kind === 'dynamic') {
          box.appendChild(h('div', { class: 'bld-g', text: 'ربط المنتجات (ديناميكية)' }));
          box.appendChild(h('div', { class: 'bld-f' }, [bindEl(function (v) { return core.updatePage(pm.id, { bind: v }); }, 'page-bind', pm.bind, false)]));
        }
        var acts = h('div', { class: 'bld-f line' }, [
          h('button', { class: 'bld-btn', 'data-r': 'page-dup', text: '⧉ تكرار الصفحة', onclick: function () { var r = doOp(core.duplicatePage(pm.id)); if (r && r.ok) core.select(r.id); } }),
          h('button', { class: 'bld-btn danger', 'data-r': 'page-del', text: '🗑 حذف الصفحة', onclick: function () { confirmDeletePage(pm); } })]);
        box.appendChild(acts);
      }
      return box;
    }
    function confirmDeletePage(pm) {
      var m = modal([h('h3', { text: 'حذف الصفحة؟' }), h('p', { text: 'سيُحذف «' + pm.title + '» بكل أقسامه نهائياً من المسودة (يمكنكِ التراجع بزر ↶).' + (pm.refs ? ' تنبيه: ' + pm.refs + ' رابط داخلي يشير إليها وسيعرض «الصفحة غير متاحة».' : '') }),
        h('div', { class: 'acts' }, [h('button', { class: 'bld-btn', text: 'إلغاء', onclick: function () { m.close(); } }), h('button', { class: 'bld-btn danger', 'data-r': 'page-del-confirm', text: 'حذف', onclick: function () { m.close(); doOp(core.removePage(pm.id)); } })])]);
    }
    function openPages() {
      var d = core.getDesign(), list = h('div', { 'data-r': 'pages-list' }), st = core.getState(), m;
      d.pages.forEach(function (p) {
        var meta = core.pageMeta(p.id), row = h('div', { class: 'bld-hist', 'data-page': p.id }, [
          h('div', { style: 'flex:1;min-width:0' }, [h('b', { text: pageName(p) }), h('div', { class: 'src', text: (p.kind === 'system' ? 'صفحة نظام' : (p.kind === 'dynamic' ? 'ديناميكية' : 'حرة')) + ' • ' + p.sections.length + ' قسم' + (p.kind !== 'system' && !p.visible ? ' • مخفية' : '') + (p.nav && p.nav.on ? ' • بالقائمة' : '') })]),
          h('button', { class: 'bld-btn' + (p.id === st.pageId ? ' on' : ''), 'data-open': p.id, text: 'فتح', onclick: function () { core.setPage(p.id); core.select(p.id); m.close(); } })]);
        void meta; list.appendChild(row);
      });
      var title = h('input', { type: 'text', 'data-r': 'new-page-title', maxlength: '60', placeholder: 'اسم الصفحة الجديدة (مثال: من نحن)' });
      var kind = h('select', { 'data-r': 'new-page-kind' }, [h('option', { value: 'editorial', text: 'صفحة حرة (نصوص وصور وأزرار)' }), h('option', { value: 'dynamic', text: 'صفحة ديناميكية (منتجات حسب ماركة/تصنيف/عروض)' })]);
      var add = h('button', { class: 'bld-btn primary', 'data-r': 'new-page-add', text: '➕ إنشاء صفحة', onclick: function () { var r = core.addPage({ kind: kind.value, title: title.value.trim() || undefined }); if (r.ok) { m.close(); core.select(r.id); } else toast(errText(r)); } });
      m = modal([h('h3', { text: 'صفحات المتجر' }), list, h('div', { class: 'bld-g', text: 'صفحة جديدة' }), h('div', { class: 'bld-f' }, [title, h('div', { style: 'height:6px' }), kind]), h('div', { class: 'acts' }, [h('button', { class: 'bld-btn', text: 'إغلاق', onclick: function () { m.close(); } }), add])]);
    }

    // ---------- الحفظ التلقائي / النشر / السجل ----------
    function setStatus(s) { status = s; renderStatus(); }
    function scheduleSave() {
      setStatus('dirty'); clearTimeout(saveTimer);
      saveTimer = setTimeout(doSave, SAVE_MS);
    }
    async function doSave() {
      clearTimeout(saveTimer); saveTimer = null;
      if (destroyed) return true;
      if (saving) { saveAgain = true; return false; }
      saving = true; setStatus('saving');
      var snapshot = JSON.stringify(core.getDesign()), res;
      try { res = await api.saveDraft(JSON.parse(snapshot), baseRev); } catch (e) { res = { ok: false, status: 0, json: { message: 'لا يوجد اتصال' } }; }
      saving = false;
      if (res.ok && res.json && res.json.success) {
        baseRev = res.json.rev; lastSaveErr = '';
        if (saveAgain || JSON.stringify(core.getDesign()) !== snapshot) { saveAgain = false; scheduleSave(); } else setStatus('saved');
        return true;
      }
      if (res.status === 409 && res.json && res.json.error === 'conflict') { setStatus('conflict'); openConflict(res.json.currentRev); return false; }
      lastSaveErr = (res.json && res.json.message) || 'تعذر الاتصال'; setStatus('error');
      if (!destroyed) saveTimer = setTimeout(doSave, Math.max(SAVE_MS * 4, 4000));
      return false;
    }
    async function flush() { if (saveTimer || status === 'dirty' || saveAgain) { var ok = await doSave(); return ok; } while (saving) await new Promise(function (r) { setTimeout(r, 20); }); return status === 'saved'; }
    function modal(content) {
      var m = h('div', { class: 'bld-modal', role: 'dialog', 'aria-modal': 'true' }, [h('div', null, content)]); root.appendChild(m);
      return { el: m, close: function () { if (m.parentNode) m.parentNode.removeChild(m); } };
    }
    function openConflict(serverRev) {
      var m = modal([h('h3', { text: 'تغيّرت المسودة من مكان آخر' }), h('p', { text: 'يوجد تعديل أحدث على هذه المسودة (من تبويب أو جهاز آخر). اختاري كيف تتابعين.' }),
        h('div', { class: 'acts' }, [
          h('button', { class: 'bld-btn', 'data-r': 'conflict-load', text: 'تحميل نسخة السيرفر', onclick: async function () { m.close(); await loadFromServer(); } }),
          h('button', { class: 'bld-btn danger', 'data-r': 'conflict-overwrite', text: 'الكتابة فوقها بتعديلاتي', onclick: function () { baseRev = serverRev; m.close(); setStatus('dirty'); doSave(); } })])]);
    }
    async function openPublish() {
      var ok = await flush(); if (!ok) { toast('احفظي المسودة أولاً (تعذر الحفظ)'); return; }
      var note = h('input', { type: 'text', 'data-r': 'publish-note', maxlength: '60', placeholder: 'ملاحظة (اختياري) تظهر في السجل' });
      var go = h('button', { class: 'bld-btn primary', 'data-r': 'publish-confirm', text: '🚀 نشر الآن', onclick: async function () {
        go.disabled = true; go.textContent = '⏳ جارٍ النشر…';
        var res; try { res = await api.publish(baseRev, note.value); } catch (e) { res = { ok: false, json: {} }; }
        m.close();
        if (res.ok && res.json && res.json.success) { publishedJson = JSON.stringify(core.getDesign()); publishedVer = res.json.version; renderTop(); toast('تم النشر ✓ (نسخة ' + res.json.version + ')'); }
        else if (res.json && res.json.error === 'conflict') { setStatus('conflict'); openConflict(res.json.currentRev); }
        else toast((res.json && res.json.message) || 'تعذر النشر');
      } });
      var m = modal([h('h3', { text: 'نشر التصميم' }), h('p', { text: 'سيُحفظ هذا التصميم كنسخة منشورة جديدة ويُضاف إلى السجل.' }), note, h('div', { class: 'acts' }, [h('button', { class: 'bld-btn', text: 'إلغاء', onclick: function () { m.close(); } }), go])]);
    }
    async function openHistory() {
      var res; try { res = await api.history(); } catch (e) { res = { ok: false, json: {} }; }
      var items = res.ok && res.json && res.json.items ? res.json.items : [];
      var list = h('div', { 'data-r': 'history-list' });
      if (!items.length) list.appendChild(h('div', { class: 'bld-empty', text: 'لا توجد نسخ منشورة بعد.' }));
      items.forEach(function (it) {
        list.appendChild(h('div', { class: 'bld-hist', 'data-version': it.version }, [h('div', { style: 'flex:1' }, [h('b', { text: 'نسخة ' + it.version }), h('div', { class: 'src', text: new Date(it.at).toLocaleString('ar') + (it.note ? ' — ' + it.note : '') })]),
          h('button', { class: 'bld-btn', 'data-restore': it.version, text: 'استرجاع إلى المسودة', onclick: async function () {
            var r; try { r = await api.restore(it.version); } catch (e) { r = { ok: false, json: {} }; }
            m.close();
            if (r.ok && r.json && r.json.success) { baseRev = r.json.rev; core.replaceDesign(r.json.design, true); setStatus('saved'); toast('تم الاسترجاع إلى المسودة — انشريها لاعتمادها'); } else toast((r.json && r.json.message) || 'تعذر الاسترجاع');
          } })]));
      });
      var m = modal([h('h3', { text: 'سجل النسخ المنشورة' }), list, h('div', { class: 'acts' }, [h('button', { class: 'bld-btn', text: 'إغلاق', onclick: function () { m.close(); } })])]);
    }
    async function loadFromServer() {
      var res = await api.load();
      if (!res.ok || !res.json || !res.json.success) { toast('تعذر تحميل التصميم'); return false; }
      var j = res.json, d = (j.draft && j.draft.design) || (j.published && j.published.design) || (j.seed && j.seed.design) || null;
      baseRev = j.draft ? j.draft.rev : 0; publishedJson = null; publishedVer = 0;
      if (j.published && j.published.design) { try { publishedJson = JSON.stringify(S.normalizeDesign(j.published.design).design); publishedVer = j.published.version; } catch (e) { publishedJson = null; } }
      if (core) core.replaceDesign(d, true); else core = BC.create(S, d, { mode: 'advanced' });
      return true;
    }
    function close() {
      flush().then(function (ok) { if (!ok && core.getState().dirty && !confirm('لم تُحفظ آخر التعديلات. إغلاق على أي حال؟')) return; destroy(); if (o.onClose) o.onClose(); });
    }

    // ---------- اختصارات لوحة المفاتيح ----------
    function onKey(e) {
      if (destroyed) return;
      var tag = (e.target && e.target.tagName || '').toLowerCase(), typing = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);
      var mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); if (e.shiftKey) core.redo(); else core.undo(); }
      else if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); core.redo(); }
      else if (!typing && mod && e.key.toLowerCase() === 'd') { e.preventDefault(); var id = core.getState().selectedId; if (id) doOp(core.duplicate(id)); }
      else if (!typing && (e.key === 'Delete' || e.key === 'Backspace')) { var sid = core.getState().selectedId; if (sid && core.find(sid) && !core.find(sid).isPage) { e.preventDefault(); doOp(core.remove(sid)); } }
      else if (!typing && e.key === 'Escape') core.select(null);
    }
    document.addEventListener('keydown', onKey);

    // ---------- ربط الحالة ----------
    function wireCore() {
      core.subscribe(function (e) {
        if (destroyed) return;
        if (e.type === 'change') {
          if (e.reason === 'load') { renderAll(); return; }
          renderCanvas(); renderNav(); if (e.reason === 'prop' || e.reason === 'rename' || e.reason === 'reset' || e.reason === 'page-update') renderInspectorValues(); else renderInspector();
          renderTop(); scheduleSave();
        } else if (e.type === 'select') { markSelection(); renderNav(); renderInspector(); renderTop(); if (root.getAttribute('data-tab') === 'nav' && false) { /* لا شيء */ } }
        else if (e.type === 'view') { renderCanvas(); renderNav(); renderInspector(); renderTop(); }
        else if (e.type === 'history') renderTop();
      });
    }
    function renderAll() { renderTop(); renderNav(); renderInspector(); renderCanvas(); }
    function destroy() { destroyed = true; clearTimeout(saveTimer); document.removeEventListener('keydown', onKey); if (root.parentNode) root.parentNode.removeChild(root); }

    var DC = o.DC || (GLOBAL.DesignCards ? GLOBAL.DesignCards.create(S, {}) : null);
    // معاينة الصفحة تعرض بطاقات الأقسام بتصميمها الفعلي (منتجات عيّنة) لا نائبات رمادية
    renderer = DR.create(S, { fontFamily: function (id) { return (R.FONTS[id] && R.FONTS[id].fam) || 'system-ui, sans-serif'; },
      extraCss: function (d) { return DC ? DC.css(d) : ''; },
      renderSample: function (cardId, bind, node, ctx) {
        if (!DC || !ctx.design) return null;
        var card = null; ctx.design.cards.forEach(function (x) { if (x.id === cardId) card = x; }); if (!card) card = ctx.design.cards[0];
        var n = Math.max(2, Math.min(6, (bind && bind.limit) || 4)), list = []; for (var i = 0; i < n; i++) list.push(DC.SAMPLE[i % DC.SAMPLE.length]);
        return DC.renderList(card, list, {});
      } });
    var ready = loadFromServer().then(function (ok) { if (!ok) { root.querySelector('.bld-main').appendChild(h('div', { class: 'bld-empty', text: 'تعذر تحميل المحرر. حدّثي الصفحة.' })); return; } wireCore(); renderAll(); syncTabs(); });
    return { root: root, ready: ready, destroy: destroy, flush: flush, get core() { return core; }, get baseRev() { return baseRev; }, toast: toast };
  }

  // ---------- زر لوحة الأدمن ----------
  async function adminCall(path, method, body) {
    var user = (typeof auth !== 'undefined' && auth) ? auth.currentUser : (typeof currentUser !== 'undefined' ? currentUser : null);
    if (!user) return { ok: false, status: 401, json: { message: 'سجّلي الدخول أولاً' } };
    var token = await user.getIdToken();
    var pid = (typeof stuPid === 'function') ? stuPid() : '';
    var res = await fetch(WORKER_API_BASE + path, { method: method, headers: { 'Content-Type': 'application/json', 'X-Pharmacy-Id': pid, 'Authorization': 'Bearer ' + token }, body: body ? JSON.stringify(body) : undefined });
    var json = await res.json().catch(function () { return {}; });
    return { ok: res.ok, status: res.status, json: json };
  }
  var adminApi = {
    load: function () { return adminCall('/api/admin/design', 'GET'); },
    saveDraft: function (design, baseRev) { return adminCall('/api/admin/design/draft', 'POST', { design: design, baseRev: baseRev }); },
    publish: function (expectRev, note) { return adminCall('/api/admin/design/publish', 'POST', { expectRev: expectRev, note: note }); },
    history: function () { return adminCall('/api/admin/design/history', 'GET'); },
    restore: function (version) { return adminCall('/api/admin/design/restore', 'POST', { version: version }); }
  };
  var current = null;
  function openDesignBuilder() {
    if (current) return;
    if (!root.DesignSchema || !root.BuilderCore || !root.DesignRenderer || !root.LookRegistry) { alert('ملفات المحرر غير محمَّلة'); return; }
    current = mount(document.body, { S: root.DesignSchema, BC: root.BuilderCore, DR: root.DesignRenderer, R: root.LookRegistry, api: adminApi, onClose: function () { current = null; } });
  }

  var api = { mount: mount, open: openDesignBuilder };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BuilderUI = api;
  if (typeof window !== 'undefined') window.openDesignBuilder = openDesignBuilder; // يُستدعى من زر الاستوديو بالأدمن
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {}));
