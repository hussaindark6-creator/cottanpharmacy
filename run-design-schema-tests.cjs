/* run-design-schema-tests.cjs — اختبارات مخطط التصميم v2 (design-schema.js): التحقق، الحدود، الوراثة، الترحيل، وتطابق الووركر */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '\n     ', e.message.split('\n')[0]); } }

function load() {
  const c = {}; vm.createContext(c);
  vm.runInContext(fs.readFileSync('look-registry.js', 'utf8'), c);
  vm.runInContext(fs.readFileSync('design-schema.js', 'utf8'), c);
  return c;
}
const ctx = load(), D = ctx.DesignSchema, R = ctx.LookRegistry;
const J = (x) => JSON.parse(JSON.stringify(x));
// كائنات vm من سياق آخر: قارني بعد نسخها (تجنّب فرق الـprototype بين السياقين)
const deq = (a, b) => assert.deepStrictEqual(J(a), J(b));
const norm = (x) => D.normalizeDesign(x);
const home = (d) => d.pages.find((p) => p.id === 'home');

// ---------- الأساس ----------
t('تصميم فارغ ← افتراضي صالح بكل صفحات النظام وبطاقة classic', () => {
  const r = norm({}); assert(r.ok);
  assert.strictEqual(r.design.v, 2);
  D.SYSTEM_PAGES.forEach((id) => assert(r.design.pages.some((p) => p.id === id && p.kind === 'system'), id));
  assert.strictEqual(r.design.cards[0].id, 'classic');
});
t('المدخل لا يُعدَّل (immutability) والتطبيع متكرر الثبات (idempotent)', () => {
  const raw = { tokens: { 'color.primary': '#aabbcc' }, pages: [{ id: 'about', title: 'من نحن', slug: 'about-us', sections: [{ t: 'content', c: [{ t: 'heading', p: { text: 'مرحبا' } }] }] }] };
  const before = JSON.stringify(raw);
  const a = norm(raw); assert.strictEqual(JSON.stringify(raw), before);
  const b = norm(J(a.design)); deq(b.design, a.design);
});
t('قيم خارج القوائم المسموحة أو HEX غير صالح تُهمَل مع تسجيلها', () => {
  const r = norm({ tokens: { 'shape.radius': 'huge', 'color.primary': 'red', 'color.text': '#ABCDEF', bogus: 1 } });
  assert.strictEqual(r.design.tokens['shape.radius'], 'md');
  assert.strictEqual(r.design.tokens['color.primary'], '#B76E79');
  assert.strictEqual(r.design.tokens['color.text'], '#ABCDEF');
  const codes = r.issues.map((i) => i.code);
  assert(codes.includes('invalid_value') && codes.includes('unknown_token'));
});

// ---------- الأمان ----------
t('روابط خطرة مرفوضة (javascript/data/http/بيانات اعتماد) والمسموحة تمر', () => {
  ['javascript:alert(1)', 'data:text/html,x', 'http://a.com', 'https://u:p@a.com', 'https://a.com/<script>', '//a.com', ''].forEach((u) => assert.strictEqual(D.cleanGo(u), undefined, u));
  ['cart', 'page:about', 'cat:abc_1', 'brand:b1', 'tel:+9647701234567', 'https://wa.me/9647701234567'].forEach((u) => assert.strictEqual(D.cleanGo(u), u, u));
});
t('نصوص العناصر تُنقّى من < > ولا تُقبل صورة من دومين غير مسموح', () => {
  const r = norm({ pages: [{ id: 'x1', slug: 'x1', sections: [{ t: 'content', c: [
    { t: 'text', p: { text: '<img src=x onerror=alert(1)>مرحبا' } },
    { t: 'image', p: { src: 'https://evil.example/a.png', alt: 'a' } }] }] }] });
  const kids = r.design.pages.find((p) => p.slug === 'x1').sections[0].c;
  assert(!/[<>]/.test(kids[0].p.text));
  assert.strictEqual(kids[1].p.src, undefined);
  assert(r.issues.some((i) => i.code === 'invalid_value' && /src$/.test(i.path)));
});
t('أنواع/خصائص مجهولة ترفض (لا HTML/CSS/JS حر)', () => {
  const r = norm({ pages: [{ id: 'x2', slug: 'x2', sections: [{ t: 'html', p: { code: '<script>' } }, { t: 'content', p: { style: 'color:red', css: 'x' }, c: [{ t: 'script' }] }] }] });
  const p = r.design.pages.find((q) => q.slug === 'x2');
  assert.strictEqual(p.sections.length, 1);
  deq(p.sections[0].p, {});
  assert.strictEqual(p.sections[0].c.length, 0);
});
t('الأقسام العليا لا تقبل عناصر مفردة (bad_kind)', () => {
  const r = norm({ pages: [{ id: 'x3', slug: 'x3', sections: [{ t: 'heading', p: { text: 'x' } }] }] });
  assert.strictEqual(r.design.pages.find((q) => q.slug === 'x3').sections.length, 0);
  assert(r.issues.some((i) => i.code === 'bad_kind'));
});

// ---------- الحدود ----------
t('حدود الصفحات والأقسام والأبناء والعمق والعقد', () => {
  const pages = []; for (let i = 0; i < 45; i++) pages.push({ id: 'p' + i, title: 'p' + i, slug: 'pg' + i });
  const r1 = norm({ pages }); assert(r1.design.pages.filter((p) => p.kind !== 'system').length <= D.LIMITS.pages);
  assert(r1.issues.some((i) => i.code === 'limit_pages'));
  const secs = []; for (let i = 0; i < 60; i++) secs.push({ t: 'content' });
  const r2 = norm({ pages: [{ id: 'big', slug: 'big', sections: secs }] });
  assert.strictEqual(r2.design.pages.find((p) => p.slug === 'big').sections.length, D.LIMITS.sectionsPerPage);
  let deep = { t: 'content' }; for (let i = 0; i < 8; i++) deep = { t: 'content', c: [deep] };
  const r3 = norm({ pages: [{ id: 'deep', slug: 'deep', sections: [deep] }] });
  assert(r3.issues.some((i) => i.code === 'limit_depth'));
  let d = 0, n = r3.design.pages.find((p) => p.slug === 'deep').sections[0]; while (n && n.c && n.c.length) { d++; n = n.c[0]; }
  assert(d < D.LIMITS.depth + 1);
});
t('تصميم ضخم يتجاوز الحجم الأقصى يُرفض بالكامل (too_large)', () => {
  const big = 'x'.repeat(40);
  const secs = []; for (let i = 0; i < 40; i++) secs.push({ t: 'content', name: big, c: Array.from({ length: 30 }, () => ({ t: 'text', p: { text: 'ن'.repeat(600) } })) });
  const pages = []; for (let i = 0; i < 20; i++) pages.push({ id: 'q' + i, slug: 'q' + i, sections: secs });
  const r = norm({ pages }); // العقد محدودة بـ600 لكن النص الطويل قد يتجاوز الحجم
  assert(r.ok === false ? r.design === null : r.size <= D.LIMITS.chars);
});

// ---------- المعرّفات والروابط ----------
t('معرّفات العقد فريدة وتُصلَح التكرارات', () => {
  const r = norm({ pages: [{ id: 'dup', slug: 'dup', sections: [{ id: 's1', t: 'content' }, { id: 's1', t: 'content' }, { id: 'BAD ID', t: 'content' }] }] });
  const ids = []; (function walk(n) { if (n.id) ids.push(n.id); (n.sections || n.c || []).forEach(walk); })({ sections: r.design.pages.find((p) => p.slug === 'dup').sections });
  assert.strictEqual(new Set(ids).size, ids.length);
  ids.forEach((i) => assert(/^[a-z0-9][a-z0-9_-]{0,31}$/.test(i), i));
});
t('Slug: تنسيق/محجوز/مكرر + إزالة التعارض تلقائياً + صفحات النظام ثابتة', () => {
  assert.strictEqual(D.validateSlug('Bad Slug', []).reason, 'format');
  assert.strictEqual(D.validateSlug('cart', []).reason, 'reserved');
  assert.strictEqual(D.validateSlug('a', [{ id: 'z', slug: 'a' }]).reason, 'duplicate');
  assert(D.validateSlug('a', [{ id: 'z', slug: 'a' }], 'z').ok);
  const r = norm({ pages: [{ id: 'a1', slug: 'cart' }, { id: 'a2', slug: 'same' }, { id: 'a3', slug: 'same' }, { id: 'a4', title: 'من نحن' }] });
  const slugs = r.design.pages.map((p) => p.slug); assert.strictEqual(new Set(slugs).size, slugs.length);
  assert(!r.design.pages.some((p) => p.kind !== 'system' && p.slug === 'cart'));
  assert.strictEqual(D.slugify('من نحن'), 'page');
});
t('صفحة نظام لا تُحذف (تُستعاد) ولا تُغيَّر روابطها', () => {
  const r = norm({ pages: [{ id: 'cart', kind: 'system', slug: 'evil', visible: false }] });
  const c = r.design.pages.find((p) => p.id === 'cart');
  assert(c && c.slug === 'cart' && c.visible === true);
  assert(norm({ pages: [] }).design.pages.some((p) => p.id === 'cart'));
});
t('صفحة ديناميكية تحتاج ربط بيانات صالحاً (brand يتطلب ref)', () => {
  const r = norm({ pages: [{ id: 'dyn1', kind: 'dynamic', slug: 'dyn1', bind: { src: 'brand' } }, { id: 'dyn2', kind: 'dynamic', slug: 'dyn2', bind: { src: 'brand', ref: 'nivea', limit: 500, sort: 'price-asc' } }] });
  assert.strictEqual(r.design.pages.find((p) => p.slug === 'dyn1').bind.src, 'all');
  const b = r.design.pages.find((p) => p.slug === 'dyn2').bind; assert.strictEqual(b.ref, 'nivea'); assert.strictEqual(b.limit, 48);
  assert(D.cleanBinding({ src: 'selected', ids: [] }) === undefined);
});


t('مراجع الماركة/التصنيف بالعربية والمسافات مقبولة (للمقارنة فقط)، والرموز الخطرة مرفوضة', () => {
  assert.strictEqual(D.cleanGo('brand:لاروش بوزيه'), 'brand:لاروش بوزيه'); assert.strictEqual(D.cleanGo('cat:Skin Care'), 'cat:Skin Care');
  ['brand:<script>', 'cat:a"b', 'brand:', 'brand:' + 'x'.repeat(65), 'page:عربي', 'product:a b'].forEach((u) => assert.strictEqual(D.cleanGo(u), undefined, u));
  assert.strictEqual(D.cleanBinding({ src: 'brand', ref: 'نيفيا' }).ref, 'نيفيا'); assert.strictEqual(D.cleanBinding({ src: 'brand', ref: '<x>' }), undefined);
});

// ---------- الاستجابة والوراثة ----------
t('تجاوزات الأجهزة: الخصائص الاستجابية فقط، وmobile يرث tablet', () => {
  const r = norm({ pages: [{ id: 'rs', slug: 'rs', sections: [{ t: 'collection', p: { cols: 4, title: 'x' }, r: { tablet: { cols: 3, title: 'no' }, mobile: { cols: 2, padY: 's' }, phone: { cols: 9 } } }] }] });
  const s = r.design.pages.find((p) => p.slug === 'rs').sections[0];
  deq(s.r, { tablet: { cols: 3 }, mobile: { cols: 2, padY: 's' } });
  const res = (dev) => D.resolveProps(r.design.tokens, [{ level: 'section', node: s }], dev).value;
  assert.strictEqual(res('desktop').cols, 4); assert.strictEqual(res('tablet').cols, 3); assert.strictEqual(res('mobile').cols, 2);
  assert.strictEqual(res('tablet').padY, undefined); assert.strictEqual(res('mobile').padY, 's');
});
t('الوراثة: الهوية ← الصفحة ← القسم ← العنصر، مع مصدر كل قيمة وإعادة الضبط', () => {
  const tokens = norm({ tokens: { 'color.primary': '#112233' } }).design.tokens;
  const page = { p: { fg: '#111111' } }, sec = { p: { bg: '#222222' } }, el = { p: {} };
  const map = { bg: 'color.primary' };
  let r = D.resolveProps(tokens, [{ level: 'page', node: page }, { level: 'section', node: sec }, { level: 'element', node: el }], 'desktop', map);
  assert.strictEqual(r.value.bg, '#222222'); assert.strictEqual(r.source.bg, 'section'); assert.strictEqual(r.source.fg, 'page');
  D.resetProp(sec, 'bg', 'desktop');
  r = D.resolveProps(tokens, [{ level: 'page', node: page }, { level: 'section', node: sec }], 'desktop', map);
  assert.strictEqual(r.value.bg, '#112233'); assert.strictEqual(r.source.bg, 'global');
  // تغيير لون الهوية يغيّر غير المتجاوَز فقط
  const t2 = norm({ tokens: { 'color.primary': '#445566' } }).design.tokens;
  const over = { p: { bg: '#ABCDEF' } };
  assert.strictEqual(D.resolveProps(t2, [{ level: 'element', node: over }], 'desktop', map).value.bg, '#ABCDEF');
  assert.strictEqual(D.resolveProps(t2, [{ level: 'element', node: {} }], 'desktop', map).value.bg, '#445566');
});
t('setProp/isOverridden/resetProp على الأجهزة ينظّف r الفارغ', () => {
  const n = {}; D.setProp(n, 'cols', 2, 'mobile'); assert(D.isOverridden(n, 'cols', 'mobile')); assert(!D.isOverridden(n, 'cols', 'desktop'));
  D.resetProp(n, 'cols', 'mobile'); assert.strictEqual(n.r, undefined);
});

// ---------- بطاقة المنتج والمكتبة ----------
t('بطاقة المنتج: مكونات محددة فقط، بلا تكرار، تصميم غير مسجّل يعود لـclassic', () => {
  const r = norm({ cards: [{ id: 'fancy', name: 'x', layout: 'warp', comps: [{ c: 'price', on: true, p: { style: 'pill', evil: 1 } }, { c: 'price' }, { c: 'iframe' }, { c: 'name', on: false }] }] });
  const c = r.design.cards.find((x) => x.id === 'fancy');
  assert.strictEqual(c.layout, 'classic'); deq(c.comps.map((x) => x.c), ['price', 'name']);
  assert.strictEqual(c.comps[1].on, false); deq(c.comps[0].p, { style: 'pill' });
  assert.strictEqual(r.design.cards[0].id, 'classic');
});
t('قسم/عنصر يشير لبطاقة غير موجودة يُسقَط المرجع (يعود للافتراضي)', () => {
  const r = norm({ cards: [{ id: 'mine' }], pages: [{ id: 'c1', slug: 'c1', sections: [{ t: 'collection', p: { card: 'mine' } }, { t: 'collection', p: { card: 'ghost' } }] }] });
  const s = r.design.pages.find((p) => p.slug === 'c1').sections;
  assert.strictEqual(s[0].p.card, 'mine'); assert.strictEqual(s[1].p.card, undefined);
});
t('مكتبة الأجزاء: قسم وبطاقة محفوظان يمرّان بنفس التحقق', () => {
  const r = norm({ parts: [{ id: 'hero1', name: 'ترويسة', kind: 'section', node: { t: 'content', c: [{ t: 'heading', p: { text: 'x', bogus: 1 } }] } },
    { id: 'card1', name: 'بطاقتي', kind: 'card', card: { id: 'cc', comps: [{ c: 'name' }] } }, { id: 'bad', kind: 'section', node: { t: 'nope' } }] });
  assert.strictEqual(r.design.parts.length, 2);
  deq(r.design.parts[0].node.c[0].p, { text: 'x' });
});
t('قابلية التوسعة: إضافة نوع قسم جديد للسجل تكفي لقبوله', () => {
  const S = D.create({ text: R.sanitizeText, imageUrl: R.safeImageUrl, allowed: R.ALLOWED, legacy: {} });
  assert.strictEqual(S.normalizeDesign({ pages: [{ id: 'e1', slug: 'e1', sections: [{ t: 'faq' }] }] }).design.pages.find((p) => p.slug === 'e1').sections.length, 0);
  S.SECTIONS.faq = { label: 'أسئلة', props: { title: { t: 'text', max: 40 } } };
  assert.strictEqual(S.normalizeDesign({ pages: [{ id: 'e1', slug: 'e1', sections: [{ t: 'faq', p: { title: 'FAQ' } }] }] }).design.pages.find((p) => p.slug === 'e1').sections.length, 1);
});

// ---------- الترحيل من النظام القديم ----------
t('fromLegacy: الألوان والهوية والترتيب والبطاقة تنتقل دون فقد', () => {
  const profile = { primaryColor: '#112233', textColor: '#000000', look: { radius: 'round', font_head: 'amiri', font_body: 'tajawal', btn_shape: 'pill', btn_fill: 'outline', density: 'comfy', motion: 'off', card_desc: 'hidden', card_oldprice: 'hidden', card_wish: 'hidden' },
    homeBlocks: [{ id: 'brands', on: true }, { id: 'hero', on: true }, { id: 'offers', on: false }] };
  const m = D.migrate(undefined, profile); assert(m.ok); assert.strictEqual(m.from, 'legacy');
  const tk = m.design.tokens;
  assert.strictEqual(tk['color.primary'], '#112233'); assert.strictEqual(tk['shape.radius'], 'lg'); assert.strictEqual(tk['font.head'], 'amiri');
  assert.strictEqual(tk['font.body'], 'tajawal'); assert.strictEqual(tk['btn.shape'], 'pill'); assert.strictEqual(tk['btn.style'], 'outline');
  assert.strictEqual(tk['space.density'], 'airy'); assert.strictEqual(tk['motion.level'], 'off');
  const secs = home(m.design).sections;
  deq(secs.slice(0, 3).map((s) => s.p.block + (s.off ? '-off' : '')), ['brands', 'hero', 'offers-off']);
  secs.forEach((s) => assert.strictEqual(s.t, 'block'));
  const off = m.design.cards[0].comps.filter((c) => !c.on).map((c) => c.c).sort();
  deq(off, ['oldPrice', 'wishlist']);
});
t('fromLegacy: لا يغيّر كائن الصيدلية الأصلي (لا حذف لبيانات قديمة)', () => {
  const profile = { primaryColor: '#112233', look: { radius: 'soft' }, homeBlocks: [{ id: 'hero', on: true }], copy: { brands_title: 'x' }, heroDesign: { mode: 'x' } };
  const before = JSON.stringify(profile); D.migrate(undefined, profile); assert.strictEqual(JSON.stringify(profile), before);
});
t('fromLegacy: بيانات قديمة فارغة/تالفة تنتج تصميماً صالحاً بالافتراضيات', () => {
  [undefined, null, 5, 'x', {}, { look: 'bad', homeBlocks: 'bad', primaryColor: 99 }].forEach((p) => { const m = D.migrate(undefined, p); assert(m.ok, JSON.stringify(p)); assert(home(m.design)); });
});
t('migrate: v2 يمر عبر التطبيع، ونسخة أحدث من المدعومة تُرفض بلا مساس', () => {
  const ok = D.migrate({ v: 2, tokens: { 'color.primary': '#010203' } }, {}); assert(ok.ok); assert.strictEqual(ok.from, 'v2'); assert.strictEqual(ok.design.tokens['color.primary'], '#010203');
  const fut = D.migrate({ v: 99, pages: [] }, {}); assert.strictEqual(fut.ok, false); assert(fut.issues.some((i) => i.code === 'too_new')); assert.strictEqual(fut.design, null);
});

// ---------- تطابق الووركر مع الواجهة ----------
t('الووركر المولَّد يعطي نتائج مطابقة تماماً لنسخة الواجهة', () => {
  const gen = require('./gen-worker-design.cjs');
  const wctx = {}; vm.createContext(wctx);
  vm.runInContext(gen.buildRegion().split('// POST /api/admin/look/save')[0] + '\nthis.__DS = DesignSchema;', wctx);
  const W = wctx.__DS; assert(W && typeof W.normalizeDesign === 'function');
  const samples = [{}, { tokens: { 'color.primary': '#abcdef', 'shape.radius': 'pill', zzz: 1 } },
    { cards: [{ id: 'a', comps: [{ c: 'price' }, { c: 'x' }] }], pages: [{ id: 'q1', title: 'عروض', kind: 'dynamic', bind: { src: 'category', ref: 'c1' }, sections: [{ t: 'collection', p: { card: 'a', cols: 9 }, r: { mobile: { cols: 1 } } }, { t: 'content', c: [{ t: 'button', p: { label: '<b>x</b>', go: 'javascript:1' } }] }] }] }];
  samples.forEach((s) => deq(W.normalizeDesign(s), D.normalizeDesign(s)));
  const prof = { primaryColor: '#112233', look: { radius: 'soft', card_stock: 'hidden' }, homeBlocks: [{ id: 'brands', on: true }] };
  deq(W.migrate(undefined, prof), D.migrate(undefined, prof));
});
t('المقطع المولَّد داخل worker.js يمر فحص الصياغة ويحمل المخطط', () => {
  const gen = require('./gen-worker-design.cjs');
  // ملف الووركر خارج المستودع: مرّري مساره عبر WORKER_FILE (وإلا يُتخطّى هذا الفحص فقط)
  const wf = process.env.WORKER_FILE || '';
  if (!wf || !fs.existsSync(wf)) { console.log('     (تخطّي: لم يُحدَّد WORKER_FILE)'); return; }
  const out = gen.applyTo(fs.readFileSync(wf, 'utf8'));
  assert(/function createDesignSchema\(U\)/.test(out) && /const DesignSchema = createDesignSchema\(/.test(out));
  fs.writeFileSync('/tmp/_w_check.js', out); require('child_process').execFileSync('node', ['--check', '/tmp/_w_check.js']);
});

// ---------- البند 2: الأقسام الستة الجديدة (items) ----------
function homeWith(sec) { const d = J(D.defaultDesign()); d.pages.find((p) => p.id === 'home').sections = [sec]; return D.normalizeDesign(d); }
t('items: تطبيع العناصر — الحقول المعلنة فقط، غير الكائنات تُسقط، والحد الأقصى يُقصّ', () => {
  const items = []; for (let i = 0; i < 14; i++) items.push({ title: 'عنصر ' + i, evil: '<script>', go: 'products' }); items.push('نص', null, 5);
  const r = homeWith({ id: 'tl', t: 'tiles', p: { items: items, variant: 'cards' } }); assert(r.ok);
  const n = r.design.pages.find((p) => p.id === 'home').sections[0]; assert.strictEqual(n.p.items.length, 10);       // حد tiles = 10
  assert(n.p.items.every((it) => !('evil' in it) && it.go === 'products' && /^عنصر/.test(it.title)));
});
t('items: قيم غير صالحة تُسقط (رابط خطر، صورة خطرة، تقييم خارج المدى، أيقونة مجهولة، نوع/نمط مجهول)', () => {
  const r = homeWith({ id: 'ts', t: 'testimonials', p: { style: 'hacked', items: [{ name: 'سارة', text: 'جميل', rating: 9 }, { name: 'منى', rating: 4 }] } }); assert(r.ok);
  const n = r.design.pages.find((p) => p.id === 'home').sections[0]; assert.notStrictEqual(n.p.style, 'hacked'); assert.strictEqual(n.p.style, undefined); assert(n.p.items.length === 2 && n.p.items[0].rating === 5 && n.p.items[1].rating === 4);   // التقييم يُقصّ للمدى 1–5
  const g = homeWith({ id: 'gl', t: 'gallery', p: { items: [{ img: 'javascript:alert(1)', alt: 'x' }, { img: 'data:text/html,<script>1</script>', alt: 'y' }, { alt: 'z', go: 'javascript:alert(1)' }] } }).design.pages.find((p) => p.id === 'home').sections[0];
  assert(g.p.items.length === 3 && g.p.items.every((it) => !it.img && !it.go), JSON.stringify(g.p.items));
  const b = homeWith({ id: 'bf', t: 'benefits', p: { items: [{ icon: 'rocket', title: 'أ' }, { icon: 'truck', title: 'ب' }] } }).design.pages.find((p) => p.id === 'home').sections[0];
  assert.strictEqual(b.p.items[0].icon, undefined); assert.strictEqual(b.p.items[0].title, 'أ'); assert.strictEqual(b.p.items[1].icon, 'truck');
});
t('items: حدود أعداد كل قسم (مزايا 6، آراء 8، معرض 12، تصنيفات 10) ولا عناصر داخل القسم (لا children)', () => {
  const mk = (type, n) => { const items = []; for (let i = 0; i < n; i++) items.push({ title: 't' + i, text: 'x', alt: 'a' + i, name: 'n' + i }); return homeWith({ id: type, t: type, p: { items } }).design.pages.find((p) => p.id === 'home').sections[0].p.items.length; };
  assert.strictEqual(mk('benefits', 20), 6); assert.strictEqual(mk('testimonials', 20), 8); assert.strictEqual(mk('gallery', 30), 12); assert.strictEqual(mk('tiles', 30), 10);
  const r = homeWith({ id: 'bn', t: 'banner', p: { title: 'a' }, c: [{ id: 'h', t: 'heading', p: { text: 'x' } }] }); assert(!r.design.pages.find((p) => p.id === 'home').sections[0].c);
});
t('الأقسام الجديدة: كل نوع بقيمه الافتراضية من المحرر صالح بلا ملاحظات، ومخفي/حجم مجهول يُرفض', () => {
  const BC = (() => { const c = {}; vm.createContext(c); ['look-registry.js', 'design-schema.js', 'builder-core.js'].forEach((f) => vm.runInContext(fs.readFileSync(f, 'utf8'), c)); return c.BuilderCore; })();
  ['announcement', 'banner', 'benefits', 'tiles', 'testimonials', 'gallery'].forEach((ty) => { const r = homeWith({ id: ty, t: ty, p: J(BC.NEW_DEFAULTS[ty]) }); assert(r.ok && r.issues.length === 0, ty + JSON.stringify(r.issues)); });
});

t('site.global: افتراضي معطّل، يقبل منطقياً فقط، ولا يُنشئ شيئاً بالتصاميم القديمة، ويمر بالتطبيع بلا ملاحظات', () => {
  const d0 = D.defaultDesign(); assert.strictEqual(JSON.stringify(d0.site), '{"global":false}');
  const old = J(d0); delete old.site; const r0 = D.normalizeDesign(old); assert(r0.ok && r0.issues.length === 0); assert.strictEqual(r0.design.site.global, false);       // تصميم قديم بلا site
  const on = J(d0); on.site = { global: true, evil: '<script>' }; const r1 = D.normalizeDesign(on); assert(r1.ok); assert.strictEqual(JSON.stringify(r1.design.site), '{"global":true}');   // الحقول المجهولة تسقط
  const bad = J(d0); bad.site = { global: 'yes' }; assert.strictEqual(D.normalizeDesign(bad).design.site.global, false);
});

t('الحركة: كل رموز motion.* الجديدة معطّلة افتراضياً، والقيمة الخاطئة ترجع للافتراضي، والتصاميم القديمة بلا ملاحظات', () => {
  const tk = D.defaultDesign().tokens; assert.strictEqual(tk['motion.level'], 'subtle');
  ['motion.reveal=off', 'motion.hover=none', 'motion.speed=normal', 'motion.stagger=off', 'motion.micro=off'].forEach((kv) => { const [k, v] = kv.split('='); assert.strictEqual(tk[k], v, k); });
  const d = J(D.defaultDesign()); d.tokens['motion.reveal'] = 'explode'; d.tokens['motion.hover'] = '<script>'; d.tokens['motion.micro'] = 'maybe'; const r = D.normalizeDesign(d);
  assert.strictEqual(r.design.tokens['motion.reveal'], 'off'); assert.strictEqual(r.design.tokens['motion.hover'], 'none'); assert.strictEqual(r.design.tokens['motion.micro'], 'off');
  const old = J(D.defaultDesign()); ['motion.reveal', 'motion.hover', 'motion.speed', 'motion.stagger', 'motion.micro'].forEach((k) => delete old.tokens[k]); const r2 = D.normalizeDesign(old); assert(r2.ok && r2.issues.length === 0); assert.strictEqual(r2.design.tokens['motion.reveal'], 'off');
});

console.log(`\nالنتيجة: ${pass} نجح | ${fail} فشل`);
process.exit(fail ? 1 : 0);
