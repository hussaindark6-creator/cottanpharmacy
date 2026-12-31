/* ==========================================================
   builder-core.js — نواة المحرر (بلا DOM): حالة التصميم، التحديد، العمليات، التراجع/الإعادة، لوحة الخصائص، أهداف الإفلات.
   ----------------------------------------------------------
   • كل عملية تبني نسخة مرشَّحة من التصميم ثم تمرّرها عبر DesignSchema.normalizeDesign؛ أي مخالفة (حدود، نوع/خاصية/قيمة غير صالحة،
     عمق، أبناء) ترفض العملية كلها فلا يصل المحرر لحالة غير صالحة أبداً. نفس المدقّق الذي يعيد تطبيقه الووركر عند الحفظ والنشر.
   • القفل: عنصر مقفل (أو أحد آباءه) لا يُحرَّك ولا يُحذف ولا تُعدَّل خصائصه ولا يُخفى ولا تُضاف إليه عناصر. فكّ القفل متاح دائماً.
   • التراجع: لقطات JSON (حد 50) مع دمج التعديلات المتتالية على نفس الخاصية (منزلق/كتابة) في خطوة واحدة.
   • أدوات الأدمن (admin-product-shapes.js) تتكلم مع هذه النواة فقط؛ لا منطق تصميم مكرر هناك.
   ========================================================== */
(function (root) {
  var FATAL = { limit_cards: 1, limit_nodes: 1, limit_depth: 1, limit_children: 1, limit_sections: 1, limit_pages: 1, bad_kind: 1, unknown_type: 1, unknown_prop: 1, invalid_value: 1, too_large: 1, dup_id: 1 };

  // ثوابت عرض (تُستخدم من واجهة المحرر)
  var LABELS = {
    bg: 'لون الخلفية', fg: 'لون النص', padY: 'مسافة عمودية', padX: 'مسافة أفقية', gap: 'المسافة بين العناصر', align: 'المحاذاة', width: 'عرض المحتوى',
    radius: 'استدارة الزوايا', shadow: 'الظل', fontSize: 'حجم الخط', hidden: 'إخفاء على هذا الجهاز', text: 'النص', level: 'مستوى العنوان', src: 'الصورة', alt: 'وصف الصورة',
    go: 'الرابط', ratio: 'نسبة الصورة', fit: 'احتواء الصورة', label: 'نص الزر', style: 'النمط', shape: 'الشكل', h: 'الارتفاع', bind: 'مصدر المنتجات', card: 'تصميم البطاقة',
    cols: 'عدد الأعمدة', accent: 'لون التمييز', hover: 'تأثير المرور', border: 'حدّ البطاقة', lines: 'عدد الأسطر', title: 'العنوان', subtitle: 'العنوان الفرعي', layout: 'التخطيط', block: 'الكتلة',
    variant: 'الشكل', btn: 'نص الزر', img: 'الصورة', items: 'العناصر', icon: 'الأيقونة', name: 'الاسم', role: 'الوصف', rating: 'التقييم'
  };
  var NEW_DEFAULTS = {
    heading: { text: 'عنوان جديد', level: '2' }, text: { text: 'اكتبي نصك هنا' }, button: { label: 'زر', style: 'solid', go: 'products' }, image: { ratio: '16:9' },
    spacer: { h: 'm' }, divider: {}, 'product-grid': { bind: { src: 'bestsellers', sort: 'default', limit: 8 } },
    content: { layout: 'stack', padY: 'm', gap: 'm' },
    announcement: { text: 'شحن مجاني للطلبات فوق 100 ريال', bg: '#166534', fg: '#ffffff', align: 'center', padY: 's' },
    banner: { title: 'صحتك في أيدٍ أمينة', text: 'عروض وخصومات على منتجات العناية والصحة', btn: 'تسوّقي الآن', go: 'products', variant: 'split', padY: 'm' },
    benefits: { style: 'boxed', padY: 'm', items: [{ icon: 'truck', title: 'توصيل سريع', text: 'لباب بيتك' }, { icon: 'shield', title: 'منتجات أصلية', text: 'مضمونة 100%' }, { icon: 'headset', title: 'استشارة صيدلاني', text: 'على مدار الساعة' }] },
    tiles: { title: 'تسوّقي حسب التصنيف', variant: 'circles', cols: 4, padY: 'm', items: [{ title: 'العناية بالبشرة' }, { title: 'الفيتامينات' }, { title: 'الأطفال' }, { title: 'العناية بالشعر' }] },
    testimonials: { title: 'آراء عملائنا', style: 'cards', padY: 'm', items: [{ name: 'سارة', role: 'عميلة', text: 'خدمة ممتازة وتوصيل سريع', rating: 5 }, { name: 'منى', role: 'عميلة', text: 'منتجات أصلية وأسعار مناسبة', rating: 5 }, { name: 'ريم', role: 'عميلة', text: 'ساعدني الصيدلاني باختيار المنتج المناسب', rating: 4 }] },
    gallery: { title: 'معرض الصور', variant: 'mosaic', cols: 3, padY: 'm', items: [] },
    collection: { title: 'منتجات مختارة', bind: { src: 'bestsellers', sort: 'default', limit: 8 }, layout: 'grid', padY: 'm' }
  };
  var PALETTE = [
    { type: 'content', group: 'أقسام', label: 'قسم محتوى حر' }, { type: 'collection', group: 'أقسام', label: 'مجموعة منتجات' },
    { type: 'banner', group: 'أقسام', label: 'بانر ترويجي' }, { type: 'benefits', group: 'أقسام', label: 'شريط مزايا' }, { type: 'tiles', group: 'أقسام', label: 'تصنيفات / بلاطات' },
    { type: 'testimonials', group: 'أقسام', label: 'آراء العملاء' }, { type: 'gallery', group: 'أقسام', label: 'معرض صور' }, { type: 'announcement', group: 'أقسام', label: 'شريط إعلان' },
    { type: 'heading', group: 'عناصر', label: 'عنوان' }, { type: 'text', group: 'عناصر', label: 'نص' }, { type: 'image', group: 'عناصر', label: 'صورة' },
    { type: 'button', group: 'عناصر', label: 'زر' }, { type: 'product-grid', group: 'عناصر', label: 'شبكة منتجات' }, { type: 'spacer', group: 'عناصر', label: 'مسافة' }, { type: 'divider', group: 'عناصر', label: 'فاصل' }
  ];

  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }

  function createBuilder(S, initial, opts) {
    opts = opts || {};
    var HIST_MAX = opts.historyMax || 50;
    var COALESCE_MS = opts.coalesceMs === undefined ? 900 : opts.coalesceMs;
    var clock = opts.now || function () { return Date.now(); };

    var cur, curJson, savedJson, revision = 0;
    var past = [], future = [], lastCo = { key: null, at: 0 };
    var st = { pageId: 'home', selectedId: null, device: 'desktop', mode: opts.mode || 'advanced' };
    var listeners = [];

    function load(design) {
      var r = S.normalizeDesign(design || { v: S.VERSION });
      if (!r.ok) throw new Error('invalid_design');
      cur = r.design; curJson = JSON.stringify(cur);
    }
    load(initial); savedJson = curJson;
    if (!pageById(cur, st.pageId)) st.pageId = cur.pages[0].id;

    function emit(type, extra) {
      var e = { type: type, rev: revision }; if (extra) for (var k in extra) e[k] = extra[k];
      listeners.slice().forEach(function (fn) { try { fn(e); } catch (x) { if (typeof console !== 'undefined' && console.error) console.error('builder listener error:', x && x.stack || x); /* مشترك معطوب لا يوقف المحرر */ } });
    }
    function subscribe(fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (f) { return f !== fn; }); }; }

    // ---------- بحث وتنقّل ----------
    function pageById(d, id) { for (var i = 0; i < d.pages.length; i++) if (d.pages[i].id === id) return d.pages[i]; return null; }
    function locate(d, id) {
      var pg = pageById(d, id);
      if (pg) return { isPage: true, page: pg, node: pg, chain: [], list: null, index: -1, depth: 0, parent: null };
      for (var i = 0; i < d.pages.length; i++) {
        var f = walk(d.pages[i].sections, d.pages[i], [], 1, id, d.pages[i]);
        if (f) return f;
      }
      return null;
    }
    function walk(list, parent, chain, depth, id, page) {
      for (var i = 0; i < list.length; i++) {
        var n = list[i];
        if (n.id === id) return { isPage: false, page: page, node: n, parent: parent, list: list, index: i, depth: depth, chain: chain };
        if (n.c) { var f = walk(n.c, n, chain.concat([n]), depth + 1, id, page); if (f) return f; }
      }
      return null;
    }
    function allIds(d) {
      var set = {};
      d.pages.forEach(function (p) { set[p.id] = 1; (function w(l) { l.forEach(function (n) { set[n.id] = 1; if (n.c) w(n.c); }); })(p.sections); });
      d.cards.forEach(function (c) { set[c.id] = 1; }); d.presets.forEach(function (c) { set[c.id] = 1; }); d.parts.forEach(function (c) { set[c.id] = 1; });
      return set;
    }
    function freshId(type, used) {
      var base = String(type).slice(0, 26), n = 1, id;
      do { id = base + '-' + n; n++; } while (used[id]);
      used[id] = 1; return id;
    }
    function defOf(type) { return S.SECTIONS[type] ? { def: S.SECTIONS[type], kind: 'section' } : (S.COMPONENTS[type] ? { def: S.COMPONENTS[type], kind: 'component' } : null); }
    function isLocked(loc) {
      if (!loc || loc.isPage) return false;
      if (loc.node.locked) return true;
      for (var i = 0; i < loc.chain.length; i++) if (loc.chain[i].locked) return true;
      return false;
    }
    function height(n) { var h = 1; if (n.c) n.c.forEach(function (k) { var x = 1 + height(k); if (x > h) h = x; }); return h; }
    function countNodes(n) { var c = 1; if (n.c) n.c.forEach(function (k) { c += countNodes(k); }); return c; }

    // ---------- تثبيت التعديلات ----------
    function pushHistory(coKey) {
      var t = clock();
      if (coKey && lastCo.key === coKey && t - lastCo.at < COALESCE_MS && past.length) { lastCo.at = t; return; }
      past.push(curJson); if (past.length > HIST_MAX) past.shift();
      lastCo = { key: coKey || null, at: t };
    }
    function commit(next, reason, coKey, extra) {
      var r = S.normalizeDesign(next);
      var bad = null;
      (r.issues || []).forEach(function (i) { if (!bad && FATAL[i.code]) bad = i; });
      if (!r.ok || bad) return { ok: false, error: bad ? bad.code : 'invalid', path: bad ? bad.path : '' };
      var json = JSON.stringify(r.design);
      if (json === curJson) return { ok: true, unchanged: true };
      pushHistory(coKey); future = [];
      cur = r.design; curJson = json; revision++;
      if (st.selectedId && !locate(cur, st.selectedId)) st.selectedId = null;
      emit('change', Object.assign({ reason: reason }, extra || {}));
      emit('history');
      return { ok: true };
    }
    function work() { return clone(cur); }
    function fail(error) { return { ok: false, error: error }; }

    // ---------- العمليات ----------
    function add(parentRef, type, index, init) {
      var dd = defOf(type); if (!dd) return fail('unknown_type');
      var d = work(), list, parentLoc = null;
      if (parentRef && parentRef.pageId) {
        var pg = pageById(d, parentRef.pageId); if (!pg) return fail('not_found');
        if (dd.kind !== 'section') return fail('bad_kind');
        list = pg.sections;
      } else if (parentRef && parentRef.nodeId) {
        parentLoc = locate(d, parentRef.nodeId);
        if (!parentLoc || parentLoc.isPage) return fail('not_found');
        if (isLocked(parentLoc)) return fail('locked');
        var pd = defOf(parentLoc.node.t); if (!pd || !pd.def.children) return fail('bad_parent');
        if (parentLoc.depth >= S.LIMITS.depth) return fail('limit_depth');
        list = parentLoc.node.c = parentLoc.node.c || [];
      } else return fail('bad_parent');
      var used = allIds(d), node = { id: freshId(type, used), t: type, p: Object.assign({}, NEW_DEFAULTS[type] || {}, init && init.p ? init.p : {}) };
      if (init && init.name) node.name = init.name;
      if (dd.def.children) node.c = [];
      var at = typeof index === 'number' ? Math.max(0, Math.min(list.length, index)) : list.length;
      list.splice(at, 0, node);
      var r = commit(d, 'add', null, { ids: [node.id] });
      if (r.ok) { st.selectedId = node.id; emit('select'); r.id = node.id; }
      return r;
    }
    function resolveParentList(d, parentRef) {
      if (parentRef && parentRef.pageId) { var pg = pageById(d, parentRef.pageId); return pg ? { list: pg.sections, node: null, depth: 0 } : null; }
      if (parentRef && parentRef.nodeId) {
        var l = locate(d, parentRef.nodeId);
        if (!l || l.isPage) return null;
        return { list: l.node.c = l.node.c || [], node: l.node, depth: l.depth, loc: l };
      }
      return null;
    }
    function move(id, parentRef, index) {
      var d = work(), loc = locate(d, id);
      if (!loc || loc.isPage) return fail('not_found');
      if (isLocked(loc)) return fail('locked');
      var target = resolveParentList(d, parentRef); if (!target) return fail('bad_parent');
      if (target.loc && isLocked(target.loc)) return fail('locked');
      if (target.node) {
        if (target.node.id === id || locate({ pages: [{ id: '_', sections: [loc.node] }] }, target.node.id)) return fail('cycle');
        var pd = defOf(target.node.t); if (!pd || !pd.def.children) return fail('bad_parent');
      } else if (defOf(loc.node.t).kind !== 'section') return fail('bad_kind');
      if (target.depth + height(loc.node) > S.LIMITS.depth) return fail('limit_depth');
      var sameList = target.list === loc.list, at = typeof index === 'number' ? index : target.list.length;
      loc.list.splice(loc.index, 1);
      if (sameList && loc.index < at) at -= 1;
      at = Math.max(0, Math.min(target.list.length, at));
      target.list.splice(at, 0, loc.node);
      var r = commit(d, 'move', null, { ids: [id] });
      if (r.ok) emit('select');
      return r;
    }
    function duplicate(id) {
      var d = work(), loc = locate(d, id);
      if (!loc || loc.isPage) return fail('not_found');
      var used = allIds(d), copy = clone(loc.node);
      (function reid(n) { n.id = freshId(n.t, used); delete n.locked; if (n.c) n.c.forEach(reid); })(copy);
      if (copy.name) copy.name = (copy.name + ' (نسخة)').slice(0, 40);
      loc.list.splice(loc.index + 1, 0, copy);
      var r = commit(d, 'duplicate', null, { ids: [copy.id] });
      if (r.ok) { st.selectedId = copy.id; r.id = copy.id; emit('select'); }
      return r;
    }
    function remove(id) {
      var d = work(), loc = locate(d, id);
      if (!loc || loc.isPage) return fail('not_found');
      if (isLocked(loc)) return fail('locked');
      loc.list.splice(loc.index, 1);
      var next = loc.list[loc.index] || loc.list[loc.index - 1] || (loc.parent && loc.parent.id !== loc.page.id ? loc.parent : null);
      var nextId = next ? next.id : null;
      var r = commit(d, 'remove', null, { ids: [id] });
      if (r.ok) { st.selectedId = nextId; emit('select'); }
      return r;
    }
    function patchNode(id, fn, reason, coKey, allowLocked) {
      var d = work(), loc = locate(d, id);
      if (!loc) return fail('not_found');
      if (!allowLocked && isLocked(loc)) return fail('locked');
      var e = fn(loc.node, loc); if (e) return fail(e);
      return commit(d, reason, coKey, { ids: [id] });
    }
    function setOff(id, on) { return patchNode(id, function (n, l) { if (l.isPage) return 'bad_kind'; if (on) n.off = true; else delete n.off; }, 'off'); }
    function setLocked(id, on) { return patchNode(id, function (n, l) { if (l.isPage) return 'bad_kind'; if (on) n.locked = true; else delete n.locked; }, 'lock', null, true); }
    function rename(id, name) { return patchNode(id, function (n, l) { if (l.isPage) return 'bad_kind'; if (name) n.name = String(name); else delete n.name; }, 'rename', 'rename:' + id); }
    function slotFor(node, device, create) {
      if (!device || device === 'desktop') { if (create && !node.p) node.p = {}; return node.p; }
      if (create) { node.r = node.r || {}; node.r[device] = node.r[device] || {}; }
      return node.r && node.r[device];
    }
    function setProp(id, key, value, device) {
      if (value === undefined || value === null) return resetProp(id, key, device);
      return patchNode(id, function (n) { slotFor(n, device, true)[key] = value; }, 'prop', 'prop:' + id + ':' + key + ':' + (device || 'desktop'));
    }
    function resetProp(id, key, device) {
      return patchNode(id, function (n) { S.resetProp(n, key, device || 'desktop'); }, 'reset', 'prop:' + id + ':' + key + ':' + (device || 'desktop'));
    }
    function moveBy(id, delta) {
      var loc = locate(cur, id);
      if (!loc || loc.isPage) return fail('not_found');
      var to = loc.index + delta;
      if (to < 0 || to >= loc.list.length) return fail('edge');
      var parentRef = loc.parent && loc.parent.id !== loc.page.id ? { nodeId: loc.parent.id } : { pageId: loc.page.id };
      return move(id, parentRef, delta > 0 ? to + 1 : to);
    }
    function moveUp(id) { return moveBy(id, -1); }
    function moveDown(id) { return moveBy(id, 1); }
    function indent(id) {
      var loc = locate(cur, id);
      if (!loc || loc.isPage) return fail('not_found');
      var prev = loc.list[loc.index - 1];
      if (!prev) return fail('edge');
      var pd = defOf(prev.t); if (!pd || !pd.def.children) return fail('bad_parent');
      return move(id, { nodeId: prev.id }, (prev.c || []).length);
    }
    function outdent(id) {
      var loc = locate(cur, id);
      if (!loc || loc.isPage) return fail('not_found');
      if (!loc.parent || loc.parent.id === loc.page.id) return fail('edge');
      var pl = locate(cur, loc.parent.id);
      var parentRef = pl.parent && pl.parent.id !== pl.page.id ? { nodeId: pl.parent.id } : { pageId: pl.page.id };
      return move(id, parentRef, pl.index + 1);
    }


    // ---------- إدارة الصفحات ----------
    var PAGE_ERR = { format: 'slug_format', reserved: 'slug_reserved', duplicate: 'slug_duplicate' };
    function isSystemPage(page) { return page.kind === 'system'; }
    function eachNode(d, fn) { d.pages.forEach(function (p) { (function w(l) { l.forEach(function (n) { fn(n, p); if (n.c) w(n.c); }); })(p.sections); }); }
    // عدد الروابط (page:<slug>) المشيرة لصفحة، من عناصر وقوائم تنقل
    function pageRefs(id) {
      var pg = pageById(cur, id); if (!pg) return 0; var n = 0, want = 'page:' + pg.slug;
      eachNode(cur, function (node) { if (node.p && node.p.go === want) n++; });
      return n;
    }
    function addPage(spec) {
      spec = spec || {};
      var d = work(), used = allIds(d), kind = spec.kind === 'dynamic' ? 'dynamic' : 'editorial';
      var title = String(spec.title || (kind === 'dynamic' ? 'صفحة منتجات' : 'صفحة جديدة')).slice(0, 60);
      var id = freshId('page', used), want = spec.slug ? String(spec.slug) : S.slugify(title);
      if (spec.slug) { var vs = S.validateSlug(want, d.pages, ''); if (!vs.ok) return fail(PAGE_ERR[vs.reason] || 'slug_format'); }
      var page = { id: id, kind: kind, slug: want, title: title, visible: true, nav: { on: false, label: '', order: 50 }, p: {}, sections: [] };
      if (kind === 'dynamic') page.bind = spec.bind || { src: 'all', sort: 'default', limit: 12 };
      d.pages.push(page);
      var r = commit(d, 'page-add', null, { ids: [id] });
      if (r.ok) { r.id = id; st.pageId = id; st.selectedId = null; emit('view'); emit('select'); }
      return r;
    }
    function updatePage(id, patch) {
      var d = work(), pg = pageById(d, id); if (!pg) return fail('not_found');
      patch = patch || {}; var sys = isSystemPage(pg), oldSlug = pg.slug;
      if (patch.title !== undefined) pg.title = String(patch.title).slice(0, 60) || pg.title;
      if (patch.slug !== undefined && patch.slug !== pg.slug) {
        if (sys) return fail('system_page');
        var vs = S.validateSlug(String(patch.slug), d.pages, id); if (!vs.ok) return fail(PAGE_ERR[vs.reason] || 'slug_format');
        pg.slug = String(patch.slug);
        // لا تنكسر الروابط الداخلية: كل page:<القديم> يصبح page:<الجديد>
        eachNode(d, function (n) { if (n.p && n.p.go === 'page:' + oldSlug) n.p.go = 'page:' + pg.slug; });
      }
      if (patch.visible !== undefined) { if (sys) return fail('system_page'); pg.visible = !!patch.visible; }
      if (patch.nav) pg.nav = Object.assign({}, pg.nav, patch.nav);
      if (patch.bind !== undefined) { if (pg.kind !== 'dynamic') return fail('bad_kind'); pg.bind = patch.bind; }
      return commit(d, 'page-update', 'page:' + id + ':' + Object.keys(patch).join(','), { ids: [id] });
    }
    function removePage(id) {
      var d = work(), pg = pageById(d, id); if (!pg) return fail('not_found');
      if (isSystemPage(pg)) return fail('system_page');
      d.pages = d.pages.filter(function (p) { return p.id !== id; });
      var r = commit(d, 'page-remove', null, { ids: [id] });
      if (r.ok) { if (st.pageId === id) { st.pageId = 'home'; st.selectedId = null; } emit('view'); emit('select'); }
      return r;
    }
    function duplicatePage(id) {
      var d = work(), pg = pageById(d, id); if (!pg) return fail('not_found');
      var used = allIds(d), copy = clone(pg);
      copy.id = freshId('page', used); copy.kind = pg.kind === 'dynamic' ? 'dynamic' : 'editorial';
      copy.title = (pg.title + ' (نسخة)').slice(0, 60); copy.slug = S.slugify(pg.slug + '-copy'); copy.nav = { on: false, label: '', order: pg.nav ? pg.nav.order : 50 }; copy.visible = true;
      (function reid(l) { l.forEach(function (n) { n.id = freshId(n.t, used); delete n.locked; if (n.c) reid(n.c); }); })(copy.sections);
      d.pages.push(copy);
      var r = commit(d, 'page-duplicate', null, { ids: [copy.id] });
      if (r.ok) { r.id = copy.id; st.pageId = copy.id; st.selectedId = null; emit('view'); emit('select'); }
      return r;
    }
    function pageMeta(id) {
      var pg = pageById(cur, id); if (!pg) return null;
      return { id: pg.id, kind: pg.kind, system: isSystemPage(pg), title: pg.title, slug: pg.slug, visible: pg.visible, nav: clone(pg.nav), bind: pg.bind ? clone(pg.bind) : null, refs: pageRefs(id), sections: pg.sections.length };
    }


    // ---------- بطاقات المنتجات (استوديو البطاقات) ----------
    var CARD_ERR = { classic: 'classic_card' };
    function cardById(d, id) { for (var i = 0; i < d.cards.length; i++) if (d.cards[i].id === id) return d.cards[i]; return null; }
    function cardUsage(d, id) {
      var n = 0; eachNode(d, function (node) { if (node.p && node.p.card === id) n++; });
      Object.keys(d.roles || {}).forEach(function (k) { if (d.roles[k] === id) n++; });
      return n;
    }
    function addCard(layout, name) {
      if (!S.CARD_LAYOUTS[layout]) return fail('unknown_type');
      var d = work(), used = allIds(d), id = freshId('card', used);
      d.cards.push({ id: id, name: String(name || S.CARD_LAYOUTS[layout].label).slice(0, 40), layout: layout, p: {}, comps: S.CARD_LAYOUTS[layout].comps.map(function (c) { return { c: c, on: true, p: {} }; }) });
      var r = commit(d, 'card-add', null, { ids: [id] }); if (r.ok) r.id = id; return r;
    }
    function duplicateCard(id) {
      var d = work(), c = cardById(d, id); if (!c) return fail('not_found');
      var used = allIds(d), copy = clone(c); copy.id = freshId('card', used); copy.name = (c.name + ' (نسخة)').slice(0, 40);
      d.cards.push(copy);
      var r = commit(d, 'card-add', null, { ids: [copy.id] }); if (r.ok) r.id = copy.id; return r;
    }
    function removeCard(id) {
      if (id === 'classic') return fail('classic_card');
      var d = work(), c = cardById(d, id); if (!c) return fail('not_found');
      d.cards = d.cards.filter(function (x) { return x.id !== id; });
      eachNode(d, function (n) { if (n.p && n.p.card === id) delete n.p.card; });      // الأقسام التي تستخدمها تعود للبطاقة الافتراضية
      Object.keys(d.roles || {}).forEach(function (k) { if (d.roles[k] === id) delete d.roles[k]; });
      return commit(d, 'card-remove', null, { ids: [id] });
    }
    function patchCard(id, fn, reason, coKey) {
      var d = work(), c = cardById(d, id); if (!c) return fail('not_found');
      var e = fn(c, d); if (e) return fail(e);
      return commit(d, reason, coKey, { ids: [id] });
    }
    function updateCard(id, patch) {
      return patchCard(id, function (c) {
        if (id === 'classic' && patch.layout !== undefined && patch.layout !== 'classic') return 'classic_card';
        if (patch.name !== undefined) c.name = String(patch.name).slice(0, 40) || c.name;
        if (patch.layout !== undefined) { if (!S.CARD_LAYOUTS[patch.layout]) return 'unknown_type'; c.layout = patch.layout; }
      }, 'card-update', 'card:' + id + ':meta');
    }
    function setCardProp(id, key, value, device) {
      if (value === undefined || value === null) return resetCardProp(id, key, device);
      return patchCard(id, function (c) { slotFor(c, device, true)[key] = value; }, 'card-prop', 'cardp:' + id + ':' + key + ':' + (device || 'desktop'));
    }
    function resetCardProp(id, key, device) {
      return patchCard(id, function (c) { S.resetProp(c, key, device || 'desktop'); }, 'card-prop', 'cardp:' + id + ':' + key + ':' + (device || 'desktop'));
    }
    function supportOf(c) {
      var D = typeof window !== 'undefined' && window.DesignCards;
      return D && D.create ? D.create(S, {}).supports(c) : null;
    }
    function compOf(c, comp) { for (var i = 0; i < c.comps.length; i++) if (c.comps[i].c === comp) return c.comps[i]; return null; }
    function setCardComp(id, comp, on) {
      return patchCard(id, function (c) { var x = compOf(c, comp); if (!x) return 'not_found'; x.on = !!on; }, 'card-comp', null);
    }
    function setCardCompProp(id, comp, key, value) {
      return patchCard(id, function (c) {
        var x = compOf(c, comp); if (!x) return 'not_found';
        if (value === undefined || value === null || value === '') { if (x.p) delete x.p[key]; } else { x.p = x.p || {}; x.p[key] = value; }
      }, 'card-comp', 'cardc:' + id + ':' + comp + ':' + key);
    }
    function addCardComp(id, comp) {
      if (!S.CARD_COMPONENTS[comp]) return fail('unknown_type');
      return patchCard(id, function (c) { if (compOf(c, comp)) return 'duplicate'; c.comps.push({ c: comp, on: true, p: {} }); }, 'card-comp', null);
    }
    function removeCardComp(id, comp) {
      return patchCard(id, function (c) { var i = c.comps.indexOf(compOf(c, comp)); if (i === -1) return 'not_found'; if (c.comps.length <= 1) return 'edge'; c.comps.splice(i, 1); }, 'card-comp', null);
    }
    function moveCardComp(id, comp, delta) {
      return patchCard(id, function (c) {
        var x = compOf(c, comp); if (!x) return 'not_found';
        var sup = supportOf(c), step = delta < 0 ? -1 : 1, i = c.comps.indexOf(x), j = i + step;
        while (sup && c.comps[j] && !sup[c.comps[j].c]) j += step; // تخطَّ العناصر المخفية عن المحرر
        if (j < 0 || j >= c.comps.length) return 'edge';
        c.comps.splice(i, 1); c.comps.splice(j, 0, x);
      }, 'card-comp', null);
    }
    function setRole(role, cardId) {
      if (S.CARD_ROLES.indexOf(role) === -1) return fail('unknown_type');
      var d = work(); d.roles = d.roles || {};
      if (!cardId || cardId === 'classic') delete d.roles[role];
      else { if (!cardById(d, cardId)) return fail('not_found'); d.roles[role] = cardId; }
      return commit(d, 'card-role', null, { ids: [role] });
    }
    // ---------- إزالة بقايا «التصميم الحر» (قوالب/أقسام v2/هوية عامة/أدوات تسوق) فيعود المتجر لإعدادات الاستوديو القديم بالكامل ----------
    // لا تُحذف الصفحات المخصّصة (pages غير النظامية) ولا الأجزاء والهويات المحفوظة؛ تُصفَّر أقسام صفحات النظام فتبقى كتل الرئيسية بترتيبها من إعدادات الاستوديو.
    function freeLeftovers(d) {
      var def = S.defaultDesign(), out = [];
      d.pages.forEach(function (p) { if (p.kind === 'system' && (p.sections || []).some(function (n) { return n.t !== 'block'; })) out.push('sections:' + p.id); });   // كتل الرئيسية وحدها (بذرة الاستوديو) ليست بقايا
      if (d.site && d.site.global) out.push('site-global');
      if (d.listing && JSON.stringify(d.listing) !== JSON.stringify(def.listing)) out.push('listing');
      if (d.cartBar && JSON.stringify(d.cartBar) !== JSON.stringify(def.cartBar)) out.push('cartbar');
      return out;
    }
    function clearFreeDesign() {
      var d = work(), def = S.defaultDesign();
      d.pages.forEach(function (p) { if (p.kind === 'system') p.sections = []; });
      d.tokens = clone(def.tokens); d.site = clone(def.site); d.listing = clone(def.listing); d.cartBar = clone(def.cartBar); d.roles = {};
      st.selectedId = null; return commit(d, 'clear-free', null, null);
    }
    // شكل بطاقة لمنطقة (أو لكل المناطق role='*') بخطوة واحدة: يستعمل بطاقة موجودة بهذا التصميم أو ينشئها
    function setRoleLayout(role, layout) {
      if (!S.CARD_LAYOUTS[layout]) return fail('unknown_type');
      var roles = role === '*' ? S.CARD_ROLES.slice() : [role]; if (roles.some(function (r) { return S.CARD_ROLES.indexOf(r) === -1; })) return fail('unknown_type');
      var d = work(); d.roles = d.roles || {}; var cid = null;
      if (layout !== 'classic') {
        d.cards.forEach(function (c) { if (!cid && c.layout === layout) cid = c.id; });
        if (!cid) { if (d.cards.length >= 24) { var used = JSON.stringify(Object.assign({}, d, { cards: null })), ref = function (c) { return used.indexOf('"' + c.id + '"') !== -1; };
          var kept = d.cards.filter(function (c) { return ref(c) || c.layout !== 'classic'; }); d.cards = kept.length < 24 ? kept : d.cards.filter(ref); }
        cid = freshId('card', allIds(d)); d.cards.push({ id: cid, name: S.CARD_LAYOUTS[layout].label, layout: layout, p: {}, comps: S.CARD_LAYOUTS[layout].comps.map(function (c) { return { c: c, on: true, p: {} }; }) }); }
      }
      roles.forEach(function (r) { if (cid) d.roles[r] = cid; else delete d.roles[r]; });
      return commit(d, 'card-role', null, { ids: roles });
    }
    // لوحة خصائص البطاقة: الحقول الجاهزة للواجهة (خصائص البطاقة + مكوناتها)
    function cardInspector(id) {
      var c = cardById(cur, id); if (!c) return null;
      function field(defs, key, val) {
        var def = defs[key], f = { key: key, type: def.t, label: LABELS[key] || key, value: val };
        if (def.v) f.options = def.v.slice(); if (def.t === 'text') f.max = def.max; return f;
      }
      var sup = supportOf(c);
      var inList = {}; c.comps.forEach(function (x) { inList[x.c] = 1; });
      return { id: id, name: c.name, layout: c.layout, usage: cardUsage(cur, id), isClassic: id === 'classic',
        style: Object.keys(S.CARD_PROPS).map(function (k) { return field(S.CARD_PROPS, k, c.p ? c.p[k] : undefined); }),
        comps: c.comps.filter(function (x) { return !sup || sup[x.c]; }).map(function (x) { var def = S.CARD_COMPONENTS[x.c]; return { c: x.c, label: def.label, on: x.on !== false, fields: Object.keys(def.props).filter(function (k) { return !sup || sup[x.c].indexOf(k) !== -1; }).map(function (k) { return field(def.props, k, x.p ? x.p[k] : undefined); }) }; }),
        available: Object.keys(S.CARD_COMPONENTS).filter(function (k) { return !inList[k] && (!sup || sup[k]); }).map(function (k) { return { c: k, label: S.CARD_COMPONENTS[k].label }; }) };
    }


    // ---------- أدوات التسوق (صفحة المنتجات + شريط السلة) ----------
    function setShopBlock(key, patch) {
      var d = work(); d[key] = Object.assign({}, d[key], patch || {});
      return commit(d, 'shop-' + key, 'shop:' + key + ':' + Object.keys(patch || {}).join(','), {});
    }
    function setListing(patch) { return setShopBlock('listing', patch); }
    function setCartBar(patch) { return setShopBlock('cartBar', patch); }
    function setSite(patch) { return setShopBlock('site', patch); }

    // ---------- أهداف الإفلات ----------
    // drag: { id } لنقل عنصر موجود، أو { type } لإضافة جديد. position: before | after | inside
    function dropTarget(drag, overId, position) {
      var over = locate(cur, overId); if (!over) return null;
      var dragLoc = drag && drag.id ? locate(cur, drag.id) : null;
      var type = dragLoc ? dragLoc.node.t : (drag && drag.type);
      var dd = type ? defOf(type) : null; if (!dd) return null;
      var parentRef, index;
      if (position === 'inside' || over.isPage) {
        if (over.isPage) { parentRef = { pageId: over.page.id }; index = over.page.sections.length; }
        else { parentRef = { nodeId: overId }; index = (over.node.c || []).length; }
      } else {
        parentRef = over.parent && over.parent.id !== over.page.id ? { nodeId: over.parent.id } : { pageId: over.page.id };
        index = over.index + (position === 'after' ? 1 : 0);
      }
      return canPlace(dragLoc, dd, parentRef, index) ? { parentRef: parentRef, index: index } : null;
    }
    function canPlace(dragLoc, dd, parentRef, index) {
      var t = resolveParentListRO(parentRef); if (!t) return false;
      if (t.node) {
        var pd = defOf(t.node.t); if (!pd || !pd.def.children) return false;
        if (t.locked) return false;
        if (t.list.length >= S.LIMITS.children && !(dragLoc && t.list === dragLoc.list)) return false;
      } else {
        if (dd.kind !== 'section') return false;
        if (t.list.length >= S.LIMITS.sectionsPerPage && !(dragLoc && t.list === dragLoc.list)) return false;
      }
      if (dragLoc) {
        if (isLocked(dragLoc)) return false;
        if (t.node && (t.node.id === dragLoc.node.id || locate({ pages: [{ id: '_', sections: [dragLoc.node] }] }, t.node.id))) return false;
        return t.depth + height(dragLoc.node) <= S.LIMITS.depth;
      }
      return t.depth + 1 <= S.LIMITS.depth;
    }
    function resolveParentListRO(parentRef) {
      if (parentRef.pageId) { var pg = pageById(cur, parentRef.pageId); return pg ? { list: pg.sections, node: null, depth: 0 } : null; }
      var l = locate(cur, parentRef.nodeId);
      if (!l || l.isPage) return null;
      return { list: l.node.c || [], node: l.node, depth: l.depth, locked: isLocked(l) };
    }

    // ---------- لوحة الخصائص (الحقول المناسبة للعنصر المحدد فقط) ----------
    function inspectorFor(id, device) {
      var loc = locate(cur, id); if (!loc) return null;
      device = device || st.device;
      var props, label, kind, type;
      if (loc.isPage) { props = S.PAGE_PROPS; label = loc.page.title; kind = 'page'; type = 'page'; }
      else { var dd = defOf(loc.node.t); props = dd.def.props; label = dd.def.label; kind = dd.kind; type = loc.node.t; }
      var chain = [];
      if (!loc.isPage) {
        chain.push({ level: 'page', node: loc.page });
        loc.chain.forEach(function (a) { chain.push({ level: 'section', node: a }); });
        chain.push({ level: kind === 'section' ? 'section' : 'element', node: loc.node });
      } else chain.push({ level: 'page', node: loc.page });
      var res = S.resolveProps(cur.tokens, chain, device, loc.isPage ? { fg: 'color.text', width: 'space.container' } : S.inheritFor(type));
      var fields = Object.keys(props).map(function (k) {
        var def = props[k];
        var f = { key: k, type: def.t, label: LABELS[k] || k, group: S.STYLE_PROPS[k] ? 'style' : 'content', responsive: !!def.rs,
          value: loc.node.p ? loc.node.p[k] : undefined, effective: res.value[k], source: res.source[k] || null,
          overridden: loc.isPage ? !!(loc.page.p && S.isOverridden(loc.page, k, device)) : S.isOverridden(loc.node, k, device) };
        if (def.v) f.options = def.v.slice();
        if (def.t === 'int') { f.min = def.min; f.max = def.max; }
        if (def.t === 'text') f.max = def.max;
        if (def.t === 'items') { f.max = def.max; f.itemFields = def.fields; }
        if (def.t === 'cardref') f.options = cur.cards.map(function (c) { return c.id; }), f.optionLabels = cur.cards.map(function (c) { return c.name; });
        if (device !== 'desktop') { f.deviceValue = loc.node.r && loc.node.r[device] ? loc.node.r[device][k] : undefined; }
        return f;
      });
      if (device !== 'desktop') fields = fields.filter(function (f) { return f.responsive; });
      return { page: loc.isPage ? pageMeta(id) : null, id: id, type: type, kind: kind, label: label, name: loc.node.name || '', off: !!loc.node.off, locked: !loc.isPage && !!loc.node.locked, lockedByParent: isLocked(loc) && !loc.node.locked, device: device, fields: fields };
    }

    // ---------- شجرة العناصر (Navigator) ----------
    function tree(pageId) {
      var pg = pageById(cur, pageId || st.pageId), rows = [];
      if (!pg) return rows;
      (function w(list, depth, parentId, lockedAnc) {
        list.forEach(function (n, i) {
          var dd = defOf(n.t), nm = n.name || (n.p && (n.p.text || n.p.title || n.p.label)) || '';
          rows.push({ id: n.id, t: n.t, kind: dd.kind, label: dd.def.label, name: String(nm).slice(0, 30), depth: depth, parentId: parentId, index: i, off: !!n.off, locked: !!n.locked, lockedByParent: lockedAnc,
            childCount: (n.c || []).length, canHaveChildren: !!dd.def.children });
          if (n.c) w(n.c, depth + 1, n.id, lockedAnc || !!n.locked);
        });
      })(pg.sections, 0, pg.id, false);
      return rows;
    }

    // ---------- التراجع والعرض ----------
    function undo() {
      if (!past.length) return false;
      future.push(curJson); curJson = past.pop(); cur = JSON.parse(curJson); revision++; lastCo = { key: null, at: 0 };
      if (st.selectedId && !locate(cur, st.selectedId)) st.selectedId = null;
      if (!pageById(cur, st.pageId)) st.pageId = cur.pages[0].id;
      emit('change', { reason: 'undo' }); emit('history'); emit('select'); return true;
    }
    function redo() {
      if (!future.length) return false;
      past.push(curJson); curJson = future.pop(); cur = JSON.parse(curJson); revision++; lastCo = { key: null, at: 0 };
      if (st.selectedId && !locate(cur, st.selectedId)) st.selectedId = null;
      emit('change', { reason: 'redo' }); emit('history'); emit('select'); return true;
    }
    function select(id) { var l = id ? locate(cur, id) : null; st.selectedId = l ? id : null; if (l && st.pageId !== l.page.id) st.pageId = l.page.id; emit('select'); return !!l || id === null; }
    function setPage(id) { if (!pageById(cur, id)) return false; if (st.pageId !== id) { st.pageId = id; st.selectedId = null; } emit('view'); emit('select'); return true; }
    function setDevice(dev) { if (S.DEVICES.indexOf(dev) === -1) return false; st.device = dev; emit('view'); return true; }
    function setMode(m) { if (['easy', 'advanced', 'free'].indexOf(m) === -1) return false; st.mode = m; emit('view'); return true; }
    function replaceDesign(design, resetHistory) {
      load(design); revision++; if (resetHistory !== false) { past = []; future = []; lastCo = { key: null, at: 0 }; savedJson = curJson; }
      if (!pageById(cur, st.pageId)) st.pageId = cur.pages[0].id;
      if (st.selectedId && !locate(cur, st.selectedId)) st.selectedId = null;
      emit('change', { reason: 'load' }); emit('history'); emit('select');
    }
    function markSaved() { savedJson = curJson; emit('history'); }
    function getState() {
      return { pageId: st.pageId, selectedId: st.selectedId, device: st.device, mode: st.mode, canUndo: past.length > 0, canRedo: future.length > 0, dirty: curJson !== savedJson, revision: revision };
    }

    // ---------- عمليات ذرّية إضافية (خطوة تراجع واحدة): خصائص متعددة، شجرة كاملة، هوية عامة، أجزاء قابلة لإعادة الاستخدام ----------
    function setProps(id, patch, device) {
      return patchNode(id, function (n) { var slot = slotFor(n, device, true); Object.keys(patch).forEach(function (k) { if (patch[k] === undefined || patch[k] === null) S.resetProp(n, k, device || 'desktop'); else slot[k] = patch[k]; }); }, 'prop', null);
    }
    function reidTree(n, used) { n.id = freshId(n.t, used); delete n.locked; if (n.c) n.c.forEach(function (k) { reidTree(k, used); }); }
    function addTree(parentRef, tree, index) {
      var d = work(), pl = resolveParentList(d, parentRef); if (!pl) return fail('bad_parent');
      if (pl.locked) return fail('locked');
      var node = clone(tree); reidTree(node, allIds(d));
      var at = typeof index === 'number' ? Math.max(0, Math.min(pl.list.length, index)) : pl.list.length;
      pl.list.splice(at, 0, node);
      var r = commit(d, 'add', null, { ids: [node.id] });
      if (r.ok) { st.selectedId = node.id; emit('select'); r.id = node.id; }
      return r;
    }
    function setTokens(patch) {
      var d = work(); Object.keys(patch).forEach(function (k) { d.tokens[k] = patch[k]; });
      return commit(d, 'tokens', 'tok:' + Object.keys(patch).sort().join(','));
    }
    function saveIdentity(name) {
      var d = work(); if (d.presets.length >= S.LIMITS.presets) return fail('limit_presets');
      var id = freshId('identity', allIds(d)); d.presets.push({ id: id, name: String(name || 'هوية جديدة').slice(0, 40), tokens: clone(d.tokens) });
      var r = commit(d, 'identity'); if (r.ok) r.id = id; return r;
    }
    function applyIdentity(id) {
      var pr = cur.presets.filter(function (x) { return x.id === id; })[0]; if (!pr) return fail('not_found');
      return setTokens(clone(pr.tokens));
    }
    function removeIdentity(id) { var d = work(); d.presets = d.presets.filter(function (x) { return x.id !== id; }); return commit(d, 'identity'); }
    function savePart(id, name) {
      var d = work(), loc = locate(d, id); if (!loc || loc.isPage) return fail('not_found');
      if (d.parts.length >= S.LIMITS.parts) return fail('limit_parts');
      var dd = defOf(loc.node.t), pid = freshId('part', allIds(d)), node = clone(loc.node); delete node.locked; delete node.off;
      d.parts.push({ id: pid, name: String(name || loc.node.name || dd.def.label).slice(0, 40), kind: dd.kind, node: node });
      var r = commit(d, 'part'); if (r.ok) r.id = pid; return r;
    }
    function insertPart(partId, parentRef, index) {
      var pt = cur.parts.filter(function (x) { return x.id === partId; })[0]; if (!pt || !pt.node) return fail('not_found');
      return addTree(parentRef, pt.node, index);
    }
    function removePart(id) { var d = work(); d.parts = d.parts.filter(function (x) { return x.id !== id; }); return commit(d, 'part'); }

    // ---------- القوالب الكاملة: تطبيق ذرّي بخطوة تراجع واحدة (opts.only === 'identity' ← الهوية فقط) ----------
    function applyTemplate(tpl, opts) {
      if (!tpl || typeof tpl !== 'object') return fail('invalid_value');
      var d = work(), identityOnly = !!(opts && opts.only === 'identity');
      Object.keys(tpl.tokens || {}).forEach(function (k) { d.tokens[k] = tpl.tokens[k]; });
      if (tpl.site) { d.site = Object.assign({}, d.site, tpl.site); }   // الهوية تصل للمتجر كله (في الكامل والهوية فقط)
      if (!identityOnly) {
        var byLayout = {}; d.cards.forEach(function (c) { if (!byLayout[c.layout]) byLayout[c.layout] = c.id; });
        var cardFor = function (layout) {
          if (layout === 'classic') return null;
          if (byLayout[layout]) return byLayout[layout];
          if (!S.CARD_LAYOUTS[layout]) return null;
          var id = freshId('card', allIds(d));
          d.cards.push({ id: id, name: S.CARD_LAYOUTS[layout].label, layout: layout, p: {}, comps: S.CARD_LAYOUTS[layout].comps.map(function (c) { return { c: c, on: true, p: {} }; }) });
          byLayout[layout] = id; return id;
        };
        d.roles = {}; Object.keys(tpl.roles || {}).forEach(function (r) { var id = cardFor(tpl.roles[r]); if (id) d.roles[r] = id; });
        if (tpl.listing) Object.keys(tpl.listing).forEach(function (k) { d.listing[k] = tpl.listing[k]; });
        if (tpl.cartBar) Object.keys(tpl.cartBar).forEach(function (k) { d.cartBar[k] = tpl.cartBar[k]; });
        if (Array.isArray(tpl.home)) {
          var page = pageById(d, 'home'); if (!page) return fail('not_found');
          var used = allIds(d), resolve = function (n) { if (n.p && typeof n.p.card === 'string' && n.p.card.charAt(0) === '@') { var cid = cardFor(n.p.card.slice(1)); if (cid) n.p.card = cid; else delete n.p.card; } (n.c || []).forEach(resolve); };
          page.sections = tpl.home.map(function (n) { var c = clone(n); resolve(c); reidTree(c, used); return c; });
        }
        st.selectedId = null;
      }
      var r = commit(d, 'template', null, null); if (r.ok) emit('select'); return r;
    }

    return {
      applyTemplate: applyTemplate, setRoleLayout: setRoleLayout, clearFreeDesign: clearFreeDesign, freeLeftovers: function () { return freeLeftovers(cur); }, setSite: setSite, setProps: setProps, addTree: addTree, setTokens: setTokens, saveIdentity: saveIdentity, applyIdentity: applyIdentity, removeIdentity: removeIdentity, savePart: savePart, insertPart: insertPart, removePart: removePart,
      subscribe: subscribe, getDesign: function () { return cur; }, getState: getState, find: function (id) { return locate(cur, id); },
      select: select, setPage: setPage, setDevice: setDevice, setMode: setMode,
      add: add, move: move, duplicate: duplicate, remove: remove, setOff: setOff, setLocked: setLocked, rename: rename, setProp: setProp, resetProp: resetProp,
      setListing: setListing, setCartBar: setCartBar, addCard: addCard, duplicateCard: duplicateCard, removeCard: removeCard, updateCard: updateCard, setCardProp: setCardProp, resetCardProp: resetCardProp, setCardComp: setCardComp, setCardCompProp: setCardCompProp,
      addCardComp: addCardComp, removeCardComp: removeCardComp, moveCardComp: moveCardComp, setRole: setRole, cardInspector: cardInspector, cardUsage: function (id) { return cardUsage(cur, id); },
      addPage: addPage, updatePage: updatePage, removePage: removePage, duplicatePage: duplicatePage, pageMeta: pageMeta, pageRefs: pageRefs,
      moveUp: moveUp, moveDown: moveDown, indent: indent, outdent: outdent, dropTarget: dropTarget, inspectorFor: inspectorFor, tree: tree,
      undo: undo, redo: redo, replaceDesign: replaceDesign, markSaved: markSaved, isLocked: function (id) { return isLocked(locate(cur, id)); },
      nodeCount: function () { var c = 0; cur.pages.forEach(function (p) { p.sections.forEach(function (n) { c += countNodes(n); }); }); return c; }
    };
  }

  var api = { create: createBuilder, LABELS: LABELS, NEW_DEFAULTS: NEW_DEFAULTS, PALETTE: PALETTE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BuilderCore = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {}));
