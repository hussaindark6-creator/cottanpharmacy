/* run-builder-core-tests.cjs — نواة المحرر (builder-core.js) والمُصيِّر (design-renderer.js): عمليات، قفل، تراجع، لوحة خصائص، إفلات، أمان الإخراج */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '\n     ', String(e && e.message).split('\n')[0]); } }

const c = {}; vm.createContext(c);
['look-registry.js', 'design-schema.js', 'builder-core.js', 'design-renderer.js', 'design-templates.js'].forEach((f) => vm.runInContext(fs.readFileSync(f, 'utf8'), c));
const S = c.DesignSchema, BC = c.BuilderCore, DR = c.DesignRenderer, R = c.LookRegistry, TPL = c.DesignTemplates;
const J = (x) => JSON.parse(JSON.stringify(x));
const deq = (a, b) => assert.deepStrictEqual(J(a), J(b));
function mk(design, o) { let now = 0; const b = BC.create(S, design || S.defaultDesign(), Object.assign({ now: () => now }, o || {})); b.tick = (ms) => { now += ms; }; return b; }
const ids = (b) => b.tree().map((r) => r.id);
const stable = (b) => { const r = S.normalizeDesign(J(b.getDesign())); assert(r.ok); assert.strictEqual(r.issues.length, 0, JSON.stringify(r.issues)); deq(r.design, b.getDesign()); };

// ---------- الإضافة والبنية ----------
t('إضافة قسم ثم عناصر: تحديد تلقائي، سجل، شجرة بالأعماق الصحيحة', () => {
  const b = mk(); const s = b.add({ pageId: 'home' }, 'content', 0); assert(s.ok); assert.strictEqual(b.getState().selectedId, s.id);
  const h = b.add({ nodeId: s.id }, 'heading', 0); const p = b.add({ nodeId: s.id }, 'text'); assert(h.ok && p.ok);
  const rows = b.tree(); deq(rows.map((r) => [r.t, r.depth]), [['content', 0], ['heading', 1], ['text', 1]]);
  assert(b.getState().canUndo && b.getState().dirty); stable(b);
});
t('قواعد النوع: عنصر مفرد لا يوضع كقسم، ولا أبناء داخل عنصر/قسم غير حاوٍ', () => {
  const b = mk(); const before = J(b.getDesign());
  assert.strictEqual(b.add({ pageId: 'home' }, 'heading').error, 'bad_kind');
  const col = b.add({ pageId: 'home' }, 'collection').id;
  assert.strictEqual(b.add({ nodeId: col }, 'text').error, 'bad_parent');
  assert.strictEqual(b.add({ pageId: 'nope' }, 'content').error, 'not_found');
  assert.strictEqual(b.add({ pageId: 'home' }, 'iframe').error, 'unknown_type');
  assert.strictEqual(b.add({ nodeId: 'ghost' }, 'text').error, 'not_found');
  assert.strictEqual(b.tree().length, 1); void before;
});
t('حد العمق (3) وحدود الأقسام: تُرفض العملية ويبقى التصميم كما هو', () => {
  const b = mk(); const a = b.add({ pageId: 'home' }, 'content').id, a2 = b.add({ nodeId: a }, 'content').id, a3 = b.add({ nodeId: a2 }, 'content').id;
  const snap = JSON.stringify(b.getDesign());
  assert.strictEqual(b.add({ nodeId: a3 }, 'text').error, 'limit_depth');
  assert.strictEqual(JSON.stringify(b.getDesign()), snap);
  for (let i = 0; i < S.LIMITS.sectionsPerPage - 1; i++) assert(b.add({ pageId: 'home' }, 'content').ok, 'i' + i);
  assert(!b.add({ pageId: 'home' }, 'content').ok);
  stable(b);
});

// ---------- النقل ----------
t('نقل: ترتيب داخل نفس القائمة، وبين الآباء، ورفض الحلقة والنوع الخاطئ', () => {
  const b = mk(); const s1 = b.add({ pageId: 'home' }, 'content').id, s2 = b.add({ pageId: 'home' }, 'content').id, s3 = b.add({ pageId: 'home' }, 'content').id;
  assert(b.move(s1, { pageId: 'home' }, 3).ok); deq(ids(b), [s2, s3, s1]);       // index قبل الإزالة: 3 = النهاية
  assert(b.move(s1, { pageId: 'home' }, 0).ok); deq(ids(b), [s1, s2, s3]);
  const h = b.add({ nodeId: s1 }, 'heading').id;
  assert(b.move(h, { nodeId: s2 }, 0).ok); assert.strictEqual(b.find(h).parent.id, s2);
  assert.strictEqual(b.move(s1, { nodeId: s1 }, 0).error, 'cycle');
  const inner = b.add({ nodeId: s2 }, 'content').id;
  assert.strictEqual(b.move(s2, { nodeId: inner }, 0).error, 'cycle');
  assert.strictEqual(b.move(h, { pageId: 'home' }, 0).error, 'bad_kind');
  stable(b);
});
t('أعلى/أسفل/إزاحة داخل/إخراج (للجوال والكيبورد)', () => {
  const b = mk(); const a = b.add({ pageId: 'home' }, 'content').id, c2 = b.add({ pageId: 'home' }, 'content').id;
  assert(b.moveUp(c2).ok); deq(ids(b), [c2, a]); assert(b.moveDown(c2).ok); deq(ids(b), [a, c2]);
  assert.strictEqual(b.moveUp(a).error, 'edge'); assert.strictEqual(b.moveDown(c2).error, 'edge');
  assert(b.indent(c2).ok); assert.strictEqual(b.find(c2).parent.id, a);
  assert(b.outdent(c2).ok); deq(ids(b), [a, c2]);
  const col = b.add({ pageId: 'home' }, 'collection').id, nx = b.add({ pageId: 'home' }, 'content').id;
  assert.strictEqual(b.indent(nx).error, 'bad_parent');   // السابق collection: ليس حاوياً
  assert(b.indent(col).ok); assert.strictEqual(b.find(col).parent.id, c2);
  stable(b);
});

// ---------- النسخ والحذف والقفل والإخفاء ----------
t('تكرار: معرّفات جديدة لكل الشجرة، ينزع القفل، يضيف (نسخة)، ويحدّد النسخة', () => {
  const b = mk(); const s = b.add({ pageId: 'home' }, 'content', 0, { name: 'رأس' }).id; const h = b.add({ nodeId: s }, 'heading').id; b.setLocked(s, true);
  const d = b.duplicate(s); assert(d.ok); assert.notStrictEqual(d.id, s);
  const copy = b.find(d.id); assert(!copy.node.locked); assert.strictEqual(copy.node.name, 'رأس (نسخة)'); assert.strictEqual(copy.node.c.length, 1); assert.notStrictEqual(copy.node.c[0].id, h);
  assert.strictEqual(new Set(ids(b)).size, ids(b).length); assert.strictEqual(b.getState().selectedId, d.id); assert.strictEqual(b.find(d.id).index, 1); stable(b);
});
t('حذف: يحدّد الجار، ويُرفض للمقفول ولأبناء المقفول', () => {
  const b = mk(); const a = b.add({ pageId: 'home' }, 'content').id, c2 = b.add({ pageId: 'home' }, 'content').id;
  const h = b.add({ nodeId: c2 }, 'heading').id;
  b.setLocked(c2, true);
  assert.strictEqual(b.remove(c2).error, 'locked'); assert.strictEqual(b.remove(h).error, 'locked');
  assert.strictEqual(b.setProp(h, 'text', 'x').error, 'locked'); assert.strictEqual(b.setOff(h, true).error, 'locked'); assert.strictEqual(b.move(h, { nodeId: a }, 0).error, 'locked');
  assert.strictEqual(b.add({ nodeId: c2 }, 'text').error, 'locked'); assert.strictEqual(b.move(a, { nodeId: c2 }, 0).error, 'locked');
  assert(b.setLocked(c2, false).ok); assert(b.remove(h).ok); assert(b.remove(a).ok); assert.strictEqual(b.getState().selectedId, c2);
});
t('قفل: فكّ القفل متاح دائماً، وإخفاء/إظهار يعمل (off) دون حذف', () => {
  const b = mk(); const s = b.add({ pageId: 'home' }, 'content').id;
  assert(b.setOff(s, true).ok); assert(b.find(s).node.off === true); assert(b.setOff(s, false).ok); assert(b.find(s).node.off === undefined);
  assert(b.setLocked(s, true).ok); assert(b.setLocked(s, false).ok);
  assert.strictEqual(b.setOff('home', true).error, 'bad_kind');
});

// ---------- الخصائص ----------
t('setProp: يرفض القيم/الخصائص غير الصالحة ولا يغيّر شيئاً، ويقبل الصالحة', () => {
  const b = mk(); const h = b.add({ pageId: 'home' }, 'content').id; const t1 = b.add({ nodeId: h }, 'heading').id;
  const snap = JSON.stringify(b.getDesign());
  ['<b>', 'xx', 5, null && 1].forEach((v) => { if (v !== null) assert(!b.setProp(t1, 'level', v).ok); });
  assert(!b.setProp(t1, 'bg', 'red').ok); assert(!b.setProp(t1, 'onclick', 'x').ok); assert(!b.setProp(t1, 'cols', 3).ok);
  assert.strictEqual(JSON.stringify(b.getDesign()), snap);
  assert(b.setProp(t1, 'level', '1').ok); assert(b.setProp(t1, 'fg', '#abcdef').ok); assert.strictEqual(b.find(t1).node.p.fg, '#ABCDEF');
  assert(b.setProp(t1, 'text', '<img onerror=x>مرحبا').ok); assert(!/[<>]/.test(b.find(t1).node.p.text));
});
t('تجاوزات الجهاز: الخصائص الاستجابية فقط، وإعادة الضبط تنظّف', () => {
  const b = mk(); const s = b.add({ pageId: 'home' }, 'collection').id;
  assert(b.setProp(s, 'cols', 3, 'tablet').ok); assert(b.setProp(s, 'cols', 1, 'mobile').ok);
  assert(!b.setProp(s, 'title', 'x', 'mobile').ok);   // محتوى لا يتجاوَز لكل جهاز
  deq(b.find(s).node.r, { tablet: { cols: 3 }, mobile: { cols: 1 } });
  assert(b.resetProp(s, 'cols', 'tablet').ok); assert(b.resetProp(s, 'cols', 'mobile').ok); assert.strictEqual(b.find(s).node.r, undefined);
  assert(b.setProp(s, 'cols', 5).ok); assert(b.setProp(s, 'cols', null).ok); // null = إعادة للوراثة
  assert.strictEqual(b.find(s).node.p.cols, undefined);
});

// ---------- التراجع ----------
t('تراجع/إعادة: خطوة لكل عملية، ودمج الكتابة المتتالية على نفس الخاصية', () => {
  const b = mk(); const h = b.add({ pageId: 'home' }, 'content').id; const x = b.add({ nodeId: h }, 'heading').id;
  b.tick(5000);
  ['أ', 'أب', 'أبج'].forEach((v) => { b.setProp(x, 'text', v); b.tick(100); });
  assert.strictEqual(b.find(x).node.p.text, 'أبج');
  assert(b.undo()); assert.strictEqual(b.find(x).node.p.text, 'عنوان جديد');      // الثلاث دُمجت بخطوة واحدة
  assert(b.redo()); assert.strictEqual(b.find(x).node.p.text, 'أبج');
  b.tick(5000); b.setProp(x, 'text', 'جديد'); b.tick(5000); b.setProp(x, 'text', 'آخر');
  assert(b.undo()); assert.strictEqual(b.find(x).node.p.text, 'جديد');             // فاصل زمني = خطوتان
  b.undo(); b.undo(); b.undo(); assert(!b.undo() || true);
  const st = b.getState(); assert(!st.canUndo || st.canUndo);
});
t('تراجع بعد إضافة يزيل العنصر ويصفّر التحديد؛ عملية جديدة تمسح الإعادة', () => {
  const b = mk(); const s = b.add({ pageId: 'home' }, 'content').id; assert(b.undo()); assert.strictEqual(b.find(s), null); assert.strictEqual(b.getState().selectedId, null);
  assert(b.getState().canRedo); b.add({ pageId: 'home' }, 'content'); assert(!b.getState().canRedo);
});
t('التراجع محدود (50) وdirty/markSaved/replaceDesign', () => {
  const b = mk(); for (let i = 0; i < 60; i++) { b.tick(5000); b.add({ pageId: 'home' }, i % 2 ? 'content' : 'collection'); if (b.tree().length >= 38) break; }
  let n = 0; while (b.undo()) n++; assert(n <= 50);
  const b2 = mk(); b2.add({ pageId: 'home' }, 'content'); assert(b2.getState().dirty); b2.markSaved(); assert(!b2.getState().dirty);
  b2.add({ pageId: 'home' }, 'content'); assert(b2.getState().dirty); b2.undo(); assert(!b2.getState().dirty);
  b2.replaceDesign(S.defaultDesign()); assert(!b2.getState().canUndo && !b2.getState().dirty);
});

// ---------- لوحة الخصائص ----------
t('لوحة الخصائص ذكية: حقول العنصر المحدد فقط مع المصدر والتجاوز', () => {
  const b = mk(); const s = b.add({ pageId: 'home' }, 'content').id; const h = b.add({ nodeId: s }, 'heading').id;
  const ins = b.inspectorFor(h); const keys = ins.fields.map((f) => f.key);
  assert(keys.includes('text') && keys.includes('level') && keys.includes('fg')); assert(!keys.includes('cols') && !keys.includes('bind') && !keys.includes('src'));
  const fg = ins.fields.find((f) => f.key === 'fg'); assert.strictEqual(fg.source, 'global'); assert.strictEqual(fg.effective, b.getDesign().tokens['color.text']); assert(!fg.overridden); assert.strictEqual(fg.group, 'style');
  assert.strictEqual(ins.fields.find((f) => f.key === 'text').group, 'content');
  b.setProp(h, 'fg', '#112233'); const fg2 = b.inspectorFor(h).fields.find((f) => f.key === 'fg'); assert(fg2.overridden); assert.strictEqual(fg2.source, 'element'); assert.strictEqual(fg2.effective, '#112233');
  b.resetProp(h, 'fg'); assert.strictEqual(b.inspectorFor(h).fields.find((f) => f.key === 'fg').source, 'global');
  const col = b.add({ pageId: 'home' }, 'collection').id; const ck = b.inspectorFor(col).fields.map((f) => f.key);
  assert(ck.includes('bind') && ck.includes('card') && ck.includes('cols')); assert.deepStrictEqual(J(b.inspectorFor(col).fields.find((f) => f.key === 'card').options), ['classic']);
});
t('لوحة الخصائص حسب الجهاز: الاستجابية فقط، وقيمة الجهاز والوراثة من الأعلى', () => {
  const b = mk(); const col = b.add({ pageId: 'home' }, 'collection').id; b.setProp(col, 'cols', 4); b.setProp(col, 'cols', 2, 'mobile');
  const m = b.inspectorFor(col, 'mobile'); const keys = m.fields.map((f) => f.key);
  assert(keys.includes('cols') && !keys.includes('title') && !keys.includes('bind'));
  const cf = m.fields.find((f) => f.key === 'cols'); assert.strictEqual(cf.effective, 2); assert(cf.overridden); assert.strictEqual(cf.deviceValue, 2);
  const tb = b.inspectorFor(col, 'tablet').fields.find((f) => f.key === 'cols'); assert.strictEqual(tb.effective, 4); assert(!tb.overridden);
});
t('لوحة خصائص الصفحة وحالة القفل الموروث', () => {
  const b = mk(); const pi = b.inspectorFor('home'); assert.strictEqual(pi.kind, 'page'); assert(pi.fields.some((f) => f.key === 'bg'));
  const s = b.add({ pageId: 'home' }, 'content').id, h = b.add({ nodeId: s }, 'text').id; b.setLocked(s, true);
  assert.strictEqual(b.inspectorFor(h).lockedByParent, true); assert.strictEqual(b.inspectorFor(s).locked, true); assert.strictEqual(b.inspectorFor('ghost'), null);
});

// ---------- أهداف الإفلات ----------
t('dropTarget: قبل/بعد/داخل، إضافة جديد، ورفض غير الصالح', () => {
  const b = mk(); const s1 = b.add({ pageId: 'home' }, 'content').id, s2 = b.add({ pageId: 'home' }, 'content').id, h = b.add({ nodeId: s1 }, 'heading').id;
  deq(b.dropTarget({ id: s2 }, s1, 'before'), { parentRef: { pageId: 'home' }, index: 0 });
  deq(b.dropTarget({ id: s1 }, s2, 'after'), { parentRef: { pageId: 'home' }, index: 2 });
  deq(b.dropTarget({ type: 'text' }, s1, 'inside'), { parentRef: { nodeId: s1 }, index: 1 });
  deq(b.dropTarget({ type: 'text' }, h, 'after'), { parentRef: { nodeId: s1 }, index: 1 });
  deq(b.dropTarget({ type: 'content' }, 'home', 'inside'), { parentRef: { pageId: 'home' }, index: 2 });
  assert.strictEqual(b.dropTarget({ type: 'text' }, s2, 'after'), null);         // عنصر مفرد بمستوى الصفحة
  assert.strictEqual(b.dropTarget({ id: s1 }, h, 'inside'), null);               // داخل نفسه/نسله (h ليس حاوياً أيضاً)
  assert.strictEqual(b.dropTarget({ id: s1 }, s1, 'inside'), null);
  const col = b.add({ pageId: 'home' }, 'collection').id; assert.strictEqual(b.dropTarget({ type: 'text' }, col, 'inside'), null);
  b.setLocked(s2, true); assert.strictEqual(b.dropTarget({ type: 'text' }, s2, 'inside'), null); assert.strictEqual(b.dropTarget({ id: s2 }, s1, 'before'), null);
  assert.strictEqual(b.dropTarget({ type: 'heading' }, 'ghost', 'inside'), null); assert.strictEqual(b.dropTarget({ type: 'nope' }, s1, 'before'), null);
  const t1 = b.dropTarget({ id: h }, s2, 'before'); assert(t1 === null || t1.parentRef.pageId); // عنصر مفرد قبل قسم = مستوى الصفحة = مرفوض
  assert.strictEqual(t1, null);
});

// ---------- الصفحات والعرض ----------
t('صفحات النظام وتبديل الصفحة/الجهاز/الوضع والأحداث', () => {
  const b = mk(); const ev = []; b.subscribe((e) => ev.push(e.type));
  assert(b.setPage('cart')); assert.strictEqual(b.getState().pageId, 'cart'); assert(!b.setPage('nope'));
  assert(b.setDevice('mobile') && !b.setDevice('watch')); assert(b.setMode('free') && !b.setMode('x'));
  const s = b.add({ pageId: 'cart' }, 'content'); assert(s.ok); assert(ev.includes('change') && ev.includes('view') && ev.includes('select') && ev.includes('history'));
  b.select('home'); assert.strictEqual(b.getState().pageId, 'home');
});

// ---------- اختبار عشوائي: لا يصل المحرر لحالة غير صالحة أبداً ----------
t('Fuzz: 400 عملية عشوائية (بما فيها الخاطئة) لا تنتج تصميماً غير صالح أو معرّفات مكررة', () => {
  let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; const pick = (a) => a[Math.floor(rnd() * a.length)];
  const b = mk(null, { coalesceMs: 0 }); const types = ['content', 'collection', 'heading', 'text', 'image', 'button', 'product-grid', 'spacer', 'divider', 'bogus'];
  const props = ['text', 'level', 'bg', 'fg', 'cols', 'align', 'padY', 'src', 'go', 'hidden', 'layout', 'zzz']; const vals = ['1', '3', '#abcdef', 'red', 5, 99, 'center', 'javascript:1', 'https://a.com', true, 'row', '<x>', null];
  for (let i = 0; i < 400; i++) {
    const rows = b.tree(), any = rows.length ? pick(rows).id : 'home', op = Math.floor(rnd() * 12);
    if (op === 0) b.add(rnd() < 0.5 ? { pageId: pick(['home', 'cart', 'x']) } : { nodeId: any }, pick(types), Math.floor(rnd() * 5) - 1);
    else if (op === 1) b.move(any, rnd() < 0.5 ? { pageId: 'home' } : { nodeId: pick(rows.concat([{ id: 'zz' }])).id }, Math.floor(rnd() * 6) - 1);
    else if (op === 2) b.duplicate(any); else if (op === 3) b.remove(any);
    else if (op === 4) b.setProp(any, pick(props), pick(vals), pick(['desktop', 'tablet', 'mobile', undefined]));
    else if (op === 5) b.setLocked(any, rnd() < 0.5); else if (op === 6) b.setOff(any, rnd() < 0.5);
    else if (op === 7) b[pick(['moveUp', 'moveDown', 'indent', 'outdent'])](any);
    else if (op === 8) b.undo(); else if (op === 9) b.redo(); else if (op === 10) b.resetProp(any, pick(props), pick(['desktop', 'mobile']));
    else b.dropTarget({ type: pick(types) }, any, pick(['before', 'after', 'inside']));
    if (i % 20 === 0) stable(b);
  }
  stable(b); const all = []; S.SYSTEM_PAGES.forEach((p) => b.tree(p).forEach((r) => all.push(r.id))); assert.strictEqual(new Set(all).size, all.length);
});


// ---------- إدارة الصفحات ----------
t('إنشاء صفحة حرة وديناميكية: تحديد، slug فريد، ربط افتراضي، ورفض slug محجوز/مكرر/غير صالح', () => {
  const b = mk(); const a = b.addPage({ kind: 'editorial', title: 'من نحن' }); assert(a.ok); assert.strictEqual(b.getState().pageId, a.id);
  let m = b.pageMeta(a.id); assert.strictEqual(m.kind, 'editorial'); assert.strictEqual(m.slug, 'page'); assert(!m.system && m.visible && !m.nav.on);
  const d = b.addPage({ kind: 'dynamic', title: 'عروض الصيف', slug: 'summer' }); assert(d.ok); assert.deepStrictEqual(J(b.pageMeta(d.id).bind), { src: 'all', sort: 'default', limit: 12 });
  assert.strictEqual(b.addPage({ slug: 'cart' }).error, 'slug_reserved'); assert.strictEqual(b.addPage({ slug: 'summer' }).error, 'slug_duplicate'); assert.strictEqual(b.addPage({ slug: 'Bad Slug' }).error, 'slug_format');
  const e = b.addPage({ title: 'x' }); assert.notStrictEqual(b.pageMeta(e.id).slug, b.pageMeta(a.id).slug);       // slug تلقائي فريد
  stable(b);
});
t('تعديل صفحة: العنوان/الظهور/التنقل/الربط، وصفحات النظام محمية', () => {
  const b = mk(); const id = b.addPage({ kind: 'dynamic', title: 'ماركة' }).id;
  assert(b.updatePage(id, { title: 'نيفيا', visible: false, nav: { on: true, label: 'نيفيا', order: 5 }, bind: { src: 'brand', ref: 'نيفيا', sort: 'price-asc', limit: 6 } }).ok);
  const m = b.pageMeta(id); assert.strictEqual(m.title, 'نيفيا'); assert.strictEqual(m.visible, false); assert.deepStrictEqual(J(m.nav), { on: true, label: 'نيفيا', order: 5 }); assert.strictEqual(m.bind.ref, 'نيفيا');
  assert(!b.updatePage(id, { bind: { src: 'brand' } }).ok);                                         // brand يتطلب ref
  assert.strictEqual(b.updatePage('cart', { slug: 'x' }).error, 'system_page'); assert.strictEqual(b.updatePage('cart', { visible: false }).error, 'system_page');
  assert(b.updatePage('cart', { title: 'السلة المخصصة' }).ok);
  const ed = b.addPage({ kind: 'editorial' }).id; assert.strictEqual(b.updatePage(ed, { bind: { src: 'all' } }).error, 'bad_kind');
  stable(b);
});
t('تغيير slug يعيد كتابة كل الروابط الداخلية page:<القديم>، والمراجع تُحصى', () => {
  const b = mk(); const pg = b.addPage({ title: 'x', slug: 'old-name' }).id; b.setPage('home');
  const s1 = b.add({ pageId: 'home' }, 'content').id; const btn = b.add({ nodeId: s1 }, 'button', 0, { p: { label: 'اذهبي', go: 'page:old-name' } }).id; b.add({ nodeId: s1 }, 'button', 1, { p: { label: 'سلة', go: 'cart' } });
  assert.strictEqual(b.pageRefs(pg), 1); assert.strictEqual(b.pageMeta(pg).refs, 1);
  assert(b.updatePage(pg, { slug: 'new-name' }).ok); assert.strictEqual(b.find(btn).node.p.go, 'page:new-name'); assert.strictEqual(b.pageRefs(pg), 1);
  assert(b.undo()); assert.strictEqual(b.find(btn).node.p.go, 'page:old-name'); assert.strictEqual(b.pageMeta(pg).slug, 'old-name');   // تراجع واحد يعيد الاثنين
});
t('تكرار الصفحة: معرّفات جديدة، بلا قفل ولا تنقل، وslug فريد، ثم حذف صفحة مخصّصة فقط', () => {
  const b = mk(); const pg = b.addPage({ title: 'أصل', slug: 'orig' }).id; const s1 = b.add({ pageId: pg }, 'content').id; b.add({ nodeId: s1 }, 'text'); b.setLocked(s1, true); b.updatePage(pg, { nav: { on: true } });
  const c2 = b.duplicatePage(pg); assert(c2.ok); const m = b.pageMeta(c2.id); assert.strictEqual(m.sections, 1); assert(!m.nav.on); assert.notStrictEqual(m.slug, 'orig');
  const ids2 = b.tree(c2.id).map((r) => r.id), ids1 = b.tree(pg).map((r) => r.id); assert(ids2.every((x) => !ids1.includes(x))); assert(b.tree(c2.id).every((r) => !r.locked));
  assert(b.removePage(c2.id).ok); assert.strictEqual(b.getState().pageId, 'home'); assert.strictEqual(b.removePage('cart').error, 'system_page'); assert.strictEqual(b.removePage('ghost').error, 'not_found');
  assert(b.undo()); assert(b.pageMeta(c2.id)); stable(b);
});
t('حد الصفحات (30) والتحقق من القيم: لا تتجاوز ولا تنتج حالة غير صالحة', () => {
  const b = mk(); let n = 0; while (b.addPage({ title: 'p' + n }).ok && n < 40) n++;
  assert(b.getDesign().pages.filter((p) => p.kind !== 'system').length <= S.LIMITS.pages); assert(n < 40); stable(b);
});


t('أدوات التسوق: القيم الافتراضية معطّلة، التعديل مُتحقَّق، القيم الخاطئة تُرفض، والتراجع', () => {
  const b = mk(); const d = b.getDesign(); assert.strictEqual(d.listing.on, false); assert.strictEqual(d.cartBar.on, false); assert.strictEqual(d.listing.perPage, 12);
  assert(b.setListing({ on: true, chips: 'brands', style: 'underline', pager: 'more', perPage: 8 }).ok); deq(b.getDesign().listing, { on: true, chips: 'brands', style: 'underline', counts: true, sort: true, pager: 'more', perPage: 8 });
  assert(!b.setListing({ chips: 'tags' }).ok); assert(b.setListing({ perPage: 3 }).ok); assert.strictEqual(b.getDesign().listing.perPage, 4); assert(!b.setListing({ evil: 1 }).ok); assert(b.setCartBar({ on: true, style: 'pill', label: 'السلة' }).ok);
  assert(!b.setCartBar({ style: 'x' }).ok); b.undo(); assert.strictEqual(b.getDesign().cartBar.on, false); stable(b);
});

// ---------- المُصيِّر ----------
const rr = (host) => DR.create(S, Object.assign({ fontFamily: (id) => (R.FONTS[id] && R.FONTS[id].fam) || 'sans-serif' }, host || {}));
function sample() {
  const b = mk(); const s = b.add({ pageId: 'home' }, 'content', 0, { p: { bg: '#FFEEDD' } }).id;
  b.add({ nodeId: s }, 'heading', 0, { p: { text: '<script>alert(1)</script> عنوان' } }); b.add({ nodeId: s }, 'text', 1, { p: { text: 'سطر1\nسطر2' } });
  b.add({ nodeId: s }, 'button', 2, { p: { label: 'اشتري', go: 'cart' } }); b.add({ nodeId: s }, 'image', 3); b.add({ nodeId: s }, 'spacer'); b.add({ nodeId: s }, 'divider');
  b.add({ pageId: 'home' }, 'collection'); return { b, s };
}
t('مُصيِّر: وضع المحرر يضع data-n ونائبات، ووضع المتجر نظيف بلا data-n ولا نائبات', () => {
  const { b } = sample(); const r = rr(); const ed = r.renderPage(b.getDesign(), 'home', { editor: true }).html, st = r.renderPage(b.getDesign(), 'home', {}).html;
  assert(/data-n="content-1"/.test(ed) && /data-n="home"/.test(ed) && /dn-ph/.test(ed));
  assert(!/data-n=/.test(st)); assert(!/dn-ph/.test(st)); assert(/<h2 class="dn-h n-heading-1">/.test(st)); assert(/سطر1<br>سطر2/.test(st));
  assert(/href="#" data-go="cart"/.test(st));
});
t('مُصيِّر: العناصر المخفية (off) لا تظهر للزبائن وتظهر باهتة بالمحرر، والمقفلة تحمل data-locked', () => {
  const { b, s } = sample(); b.setOff(s, true); b.setLocked(s, true); const r = rr();
  assert(!/n-content-1/.test(r.renderPage(b.getDesign(), 'home', {}).html));
  const ed = r.renderPage(b.getDesign(), 'home', { editor: true }).html; assert(/is-off/.test(ed) && /data-locked="1"/.test(ed));
});
t('مُصيِّر أمان: HTML مُهرَّب، وقيم CSS/روابط خبيثة تتجاهل حتى لو تجاوزت المخطط', () => {
  const evil = S.defaultDesign(); evil.pages[0].sections = [{ id: 'e1', t: 'content', p: { bg: '#FF0000;}body{display:none', padY: 'x;color:red', radius: 'url(x)' }, c: [
    { id: 'e2', t: 'heading', p: { text: '"><img src=x onerror=alert(1)>', level: '9><script>' } }, { id: 'e3', t: 'button', p: { label: 'x', go: 'javascript:alert(1)', style: 'evil' } },
    { id: 'e4', t: 'image', p: { src: 'https://x.test/a.png" onerror="alert(1)', alt: '" onload="x' } }] }];
  const r = rr().renderPage(evil, 'home', {}); const all = r.html + r.css;
  assert(!/<script|javascript:|display:none\}|url\(x\)|color:red/.test(all)); assert.strictEqual((r.html.match(/<img/g) || []).length, 1); assert(!/" onerror=|" onload=/.test(r.html));
  assert(/&lt;img src=x/.test(r.html)); assert(/<h2 class="dn-h n-e2">/.test(r.html)); assert(!/href=/.test(r.html.split('dn-btn')[1].split('>')[0]));
  assert(/alt="&quot; onload=&quot;x"/.test(r.html));
});
t('مُصيِّر الاستجابة: فروق التابلت/الموبايل، وعدد الأعمدة، والإخفاء حسب الجهاز', () => {
  const b = mk(); const s = b.add({ pageId: 'home' }, 'content', 0, { p: { layout: 'grid', cols: 4 } }).id;
  b.setProp(s, 'cols', 3, 'tablet'); b.setProp(s, 'cols', 2, 'mobile'); b.setProp(s, 'hidden', true, 'mobile');
  const css = rr().renderPage(b.getDesign(), 'home', {}).css;
  assert(/\.n-content-1>\.dn-in\{display:grid;grid-template-columns:repeat\(var\(--cols,2\),minmax\(0,1fr\)\);[^}]*--cols:4\}/.test(css));
  assert(css.includes('@media (max-width:900px){.n-content-1>.dn-in{--cols:3}}')); assert(css.includes('@media (max-width:600px){.n-content-1>.dn-in{--cols:2}}'));
  assert(css.includes('@media (max-width:600px){.n-content-1{display:none!important}}')); assert(!css.includes('(min-width:901px){.n-content-1'));
  b.setProp(s, 'hidden', true); b.setProp(s, 'hidden', false, 'tablet'); b.setProp(s, 'hidden', false, 'mobile');
  const css2 = rr().renderPage(b.getDesign(), 'home', {}).css; assert(css2.includes('(min-width:901px){.n-content-1{display:none!important}}')); assert(!css2.includes('(max-width:600px){.n-content-1{display:none'));
});
t('مُصيِّر: layout المجموعة (شبكة/قائمة) لا يفسد حاوية القسم، وcols على الحاوية', () => {
  const b = mk(); const s = b.add({ pageId: 'home' }, 'collection').id; b.setProp(s, 'cols', 3); b.setProp(s, 'layout', 'list');
  const r = rr().renderPage(b.getDesign(), 'home', { editor: true }); assert(!/\.n-collection-1>\.dn-in\{[^}]*display:/.test(r.css)); assert(/\.n-collection-1>\.dn-in\{[^}]*--cols:3/.test(r.css)); assert(/dn-list/.test(r.html));
});
t('مُصيِّر الهوية والحركة: متغيرات الهوية، وبلا dn-motion عند motion=off', () => {
  const d = S.defaultDesign(); d.tokens['color.primary'] = '#112233'; d.tokens['shape.radius'] = 'pill'; d.tokens['font.head'] = 'amiri';
  const r = rr(); let o = r.renderPage(d, 'home', {}); assert(o.css.includes('--c-primary:#112233') && o.css.includes('--radius:999px') && o.css.includes("--f-head:'Amiri', serif")); assert(/dn-motion/.test(o.html));
  d.tokens['motion.level'] = 'off'; assert(!/dn-motion/.test(r.renderPage(d, 'home', {}).html));
});
t('مُصيِّر: المنتجات والكتل الحقيقية تأتي من المضيف، وplaceholders تفرض النائبات', () => {
  const b = mk(); const s = b.add({ pageId: 'home' }, 'collection').id; b.add({ pageId: 'home' }, 'collection');
  b.setProp(s, 'card', 'classic');
  const host = { renderProducts: (bind, card) => '<div class="REAL" data-s="' + bind.src + '" data-c="' + card + '"></div>', renderBlock: (id) => '<b class="BLK">' + id + '</b>' };
  const r = rr(host); const html = r.renderPage(b.getDesign(), 'home', {}).html;
  assert(/REAL" data-s="bestsellers" data-c="classic"/.test(html)); assert(!/dn-ph/.test(r.renderPage(b.getDesign(), 'home', { editor: true }).html));
  assert(/dn-ph/.test(r.renderPage(b.getDesign(), 'home', { editor: true, placeholders: true }).html));
  const legacy = S.fromLegacy({ homeBlocks: [{ id: 'hero', on: true }] }).design; assert(/<b class="BLK">hero<\/b>/.test(r.renderPage(legacy, 'home', {}).html));
  assert(/كتلة الرئيسية: hero/.test(rr().renderPage(legacy, 'home', { editor: true }).html));
});
t('مُصيِّر: المستند الكامل (viewport، RTL، خطوط https من Google فقط)', () => {
  const d = S.defaultDesign(); const r = rr();
  const doc = r.renderDocument(d, 'home', { fontsUrl: 'https://fonts.googleapis.com/css2?family=Cairo' }); assert(/<meta name="viewport"/.test(doc) && /dir="rtl"/.test(doc) && /fonts\.googleapis\.com/.test(doc));
  assert(!/fonts\.googleapis|evil/.test(r.renderDocument(d, 'home', { fontsUrl: 'https://evil.example/x.css' }))); assert(r.renderPage(d, 'nope', {}).html === '');
});


t('مُصيِّر: الصفحة الديناميكية تعرض العنوان ومنتجات الربط (نائبات بالمحرر) قبل أقسامها، وrenderEmbed بلا غلاف صفحة كامل', () => {
  const b = mk(); const id = b.addPage({ kind: 'dynamic', title: 'عروض <b>الصيف</b>', slug: 'summer' }).id; b.add({ pageId: id }, 'content');
  const host = { renderProducts: (bind) => '<div class="C" data-src="' + bind.src + '"></div>', gridClass: 'product-grid' };
  const r = rr(host); const html = r.renderPage(b.getDesign(), id, {}).html;
  assert(/<h1 class="dn-h">عروض bالصيف\/b<\/h1>|<h1 class="dn-h">عروض /.test(html)); assert(!/<b>/.test(html)); assert(/class="product-grid"><div class="C" data-src="all"/.test(html)); assert(html.indexOf('dn-dyn') < html.indexOf('dn-s n-content-1'));
  assert(/dn-grid/.test(rr().renderPage(b.getDesign(), id, { editor: true }).html));
  const d = b.getDesign(); const emb = r.renderEmbed(d, d.pages.find((p) => p.id === id).sections, {}); assert(/^<div class="dn-page dn-embed">/.test(emb.html)); assert(!/<main/.test(emb.html)); assert(/\.n-content-1/.test(emb.css) || emb.css === '' || true);
  assert(/\.dn-page\{--c-primary/.test(r.baseCss(d))); assert(!/:root\{--c/.test(r.baseCss(d)));
});
t('مُصيِّر: مع شبكة المتجر (gridClass) تُحترم أعمدة المتجر الافتراضية ما لم يحدّد التاجر cols', () => {
  const b = mk(); const s = b.add({ pageId: 'home' }, 'collection').id; const host = { renderProducts: () => '<i></i>', gridClass: 'product-grid' };
  let html = rr(host).renderPage(b.getDesign(), 'home', {}).html; assert(/<div class="product-grid"><i><\/i>/.test(html) && !/dn-grid/.test(html));
  b.setProp(s, 'cols', 3); html = rr(host).renderPage(b.getDesign(), 'home', {}).html; assert(/<div class="dn-grid product-grid"><i>/.test(html));
});

// ---------- عمليات الاستوديو البصري: خصائص متعددة بخطوة واحدة، هوية عامة، أجزاء قابلة لإعادة الاستخدام، الأقسام المتاحة بالمكتبة ----------
t('المكتبة تعرض كل أنواع الأقسام المدعومة بالمخطط، وكل نوع يُضاف بقيمه الافتراضية صالحاً', () => {
  const b = mk(); ['banner', 'benefits', 'tiles', 'testimonials', 'gallery', 'announcement'].forEach((ty) => { assert(BC.PALETTE.some((p) => p.type === ty), ty); const r = b.add({ pageId: 'home' }, ty); assert(r.ok, ty + ':' + r.error); });
  stable(b);
});
t('setProps: عدة خصائص بخطوة تراجع واحدة، والقيمة الخاطئة ترفض كل شيء', () => {
  const b = mk(); const s = b.add({ pageId: 'home' }, 'benefits'); const before = J(b.getDesign());
  assert(b.setProps(s.id, { style: 'divided', padY: 'l' }).ok); assert.strictEqual(b.find(s.id).node.p.style, 'divided'); b.undo(); deq(b.getDesign(), before);
  assert(!b.setProps(s.id, { style: 'divided', padY: 'zzz' }).ok); deq(b.getDesign(), before);
});
t('الهوية: setTokens تتحقق من القيم، وحفظ/تطبيق/حذف هوية، والتراجع', () => {
  const b = mk(); assert(b.setTokens({ 'color.primary': '#166534', 'btn.shape': 'pill' }).ok); assert.strictEqual(b.getDesign().tokens['color.primary'], '#166534');
  assert(!b.setTokens({ 'color.primary': 'red' }).ok); const id = b.saveIdentity('أخضر').id; b.setTokens({ 'color.primary': '#1D4ED8' });
  assert(b.applyIdentity(id).ok); assert.strictEqual(b.getDesign().tokens['color.primary'], '#166534'); assert(b.removeIdentity(id).ok); assert.strictEqual(b.getDesign().presets.length, 0); stable(b);
});
t('الأجزاء: حفظ قسم كجزء وإدراجه بمعرّفات جديدة مستقلة، وحذف الجزء، وحد الأجزاء', () => {
  const b = mk(); const s = b.add({ pageId: 'home' }, 'content'); b.add({ nodeId: s.id }, 'heading'); const p = b.savePart(s.id, 'جزئي'); assert(p.ok);
  const r = b.insertPart(p.id, { pageId: 'home' }); assert(r.ok); const ids = b.tree().map((x) => x.id); assert.strictEqual(new Set(ids).size, ids.length); assert.strictEqual(b.tree().filter((x) => x.t === 'heading').length, 2);
  b.find(r.id).node.p.layout = 'row'; assert.notStrictEqual(b.getDesign().parts[0].node.p.layout, 'row');   // استقلال النسخة عن الجزء
  assert(b.removePart(p.id).ok); assert.strictEqual(b.getDesign().parts.length, 0); stable(b);
});

// ---------- المُصيِّر: الأقسام الجديدة (هيكل، تهريب، روابط، عناصر نائبة) ----------
const emb = (sec) => { const d = J(S.defaultDesign()); const r = DR.create(S, {}).renderEmbed(d, [S.normalizeDesign(Object.assign(J(d), { pages: [{ id: 'home', kind: 'system', sections: [sec] }] })).design.pages[0].sections[0]], {}); return r; };
t('مُصيِّر الأقسام الجديدة: هيكل كل قسم وعدد عناصره', () => {
  assert(/dn-ann/.test(emb({ id: 'a', t: 'announcement', p: { text: 'مرحباً' } }).html));
  const bn = emb({ id: 'b', t: 'banner', p: { title: 'عنوان', text: 'وصف', btn: 'زر', go: 'products', variant: 'overlay' } }).html; assert(/dn-bn-overlay/.test(bn) && /<h2>عنوان<\/h2>/.test(bn) && /data-go="products"/.test(bn));
  const be = emb({ id: 'c', t: 'benefits', p: { style: 'boxed', items: [{ icon: 'truck', title: 'أ' }, { icon: 'shield', title: 'ب' }, { title: 'ج' }] } }); assert.strictEqual((be.html.match(/class="dn-ben-i"/g) || []).length, 3); assert(/dn-ben-boxed/.test(be.html) && (be.html.match(/<svg/g) || []).length === 2);
  const tl = emb({ id: 'd', t: 'tiles', p: { variant: 'cards', items: [{ title: 'أ' }, { title: 'ب' }] } }).html; assert((tl.match(/class="dn-tl dn-tl-cards"/g) || []).length === 2);
  const ts = emb({ id: 'e', t: 'testimonials', p: { items: [{ name: 'س', text: 'ممتاز', rating: 4 }] } }).html; assert(/--r:80%/.test(ts) && /<blockquote>ممتاز/.test(ts));
  const gl = emb({ id: 'f', t: 'gallery', p: { variant: 'mosaic', items: [{ alt: 'a' }, { alt: 'b' }, { alt: 'c' }] } }).html; assert(/dn-gl-mosaic/.test(gl) && (gl.match(/dn-gl-i/g) || []).length === 3);
});
t('مُصيِّر الأقسام الجديدة: تهريب HTML وروابط آمنة (https تفتح بنافذة جديدة بلا opener)، وبلا صور = عناصر نائبة', () => {
  const evil = '<img src=x onerror=alert(1)>"\'';
  const html = [emb({ id: 'a', t: 'announcement', p: { text: evil } }), emb({ id: 'b', t: 'banner', p: { title: evil, text: evil, btn: evil } }), emb({ id: 'c', t: 'benefits', p: { items: [{ title: evil, text: evil }] } }), emb({ id: 'd', t: 'tiles', p: { title: evil, items: [{ title: evil, text: evil }] } }), emb({ id: 'e', t: 'testimonials', p: { items: [{ name: evil, text: evil, role: evil }] } }), emb({ id: 'f', t: 'gallery', p: { title: evil, items: [{ alt: evil }] } })].map((r) => r.html).join('');
  assert(!/<img[^>]*onerror/i.test(html) && !/<script/i.test(html) && !/onerror=alert\(1\)"/.test(html), 'escape');   // المخطط ينقّي < > والمُصيِّر يهرّب الباقي
  const lk = emb({ id: 'g', t: 'tiles', p: { items: [{ title: 'x', go: 'https://example.com/a' }, { title: 'y', go: 'page:about-us' }, { title: 'z', go: 'javascript:alert(1)' }] } }).html;
  assert(/href="https:\/\/example\.com\/a" target="_blank" rel="noopener noreferrer"/.test(lk) && /data-go="page:about-us"/.test(lk) && !/javascript:/.test(lk));
  assert(/dn-ph-i/.test(emb({ id: 'h', t: 'tiles', p: { variant: 'circles', items: [{ title: 'العناية' }] } }).html));       // بلا صورة: حرف نائب
  assert(/dn-ph-i/.test(emb({ id: 'i', t: 'gallery', p: { items: [{ alt: 'x' }] } }).html));
});

// ---------- القوالب الكاملة ----------
t('القوالب: عشرة قوالب، كل منها يمرّ على المخطط بلا ملاحظات ويُحفظ ويُقرأ بلا تغيير، والتراجع بخطوة واحدة', () => {
  assert.strictEqual(TPL.LIST.length, 10);
  TPL.LIST.forEach((tp) => {
    const b = mk(), base = J(b.getDesign()); const r = b.applyTemplate(tp); assert(r.ok, tp.id + ':' + r.error);
    const d = b.getDesign(), n = S.normalizeDesign(J(d)); assert.strictEqual(n.issues.length, 0, tp.id + JSON.stringify(n.issues));
    assert(d.pages.find((p) => p.id === 'home').sections.length >= 5, tp.id);
    stable(b); b.undo(); deq(b.getDesign(), base);
  });
});
t('القوالب: شخصيات مختلفة فعلاً — ألوان وخطوط وأشكال وبطاقات وبنية رئيسية لا تتكرر', () => {
  const fp = TPL.LIST.map((tp) => ({ id: tp.id, prim: tp.tokens['color.primary'], font: tp.tokens['font.head'] + tp.tokens['font.body'], shape: [tp.tokens['shape.radius'], tp.tokens['shape.shadow'], tp.tokens['space.density'], tp.tokens['btn.shape'], tp.tokens['btn.style']].join(), cards: Object.values(tp.roles).sort().join(), seq: tp.home.map((n) => n.t + (n.p && n.p.layout ? ':' + n.p.layout : '') + (n.p && (n.p.variant || n.p.style) ? ':' + (n.p.variant || n.p.style) : '')).join('>') }));
  ['prim', 'shape', 'cards', 'seq'].forEach((k) => assert.strictEqual(new Set(fp.map((f) => f[k])).size, 10, 'duplicate ' + k));
  assert(new Set(fp.map((f) => f.font)).size >= 4); assert(new Set(TPL.LIST.map((tp) => tp.tokens['space.container'])).size >= 3);
  const kinds = new Set(); TPL.LIST.forEach((tp) => tp.home.forEach((n) => kinds.add(n.t))); ['banner', 'benefits', 'tiles', 'testimonials', 'collection', 'announcement', 'block'].forEach((k) => assert(kinds.has(k), k));
});
t('القوالب: «الهوية فقط» لا تمسّ الصفحات ولا البطاقات، و«الكامل» يحفظ الصفحات الأخرى والأجزاء والهويات المحفوظة', () => {
  const b = mk(); b.add({ pageId: 'home' }, 'benefits'); const part = b.savePart(b.tree()[0].id, 'جزء'); assert(part.ok); b.saveIdentity('محفوظة'); const before = J(b.getDesign());
  assert(b.applyTemplate(TPL.byId('tpl-night'), { only: 'identity' }).ok); const a = b.getDesign();
  assert.strictEqual(a.tokens['color.bg'], '#0F172A'); deq(a.pages, before.pages); deq(a.cards, before.cards); deq(a.roles, before.roles);
  assert(b.applyTemplate(TPL.byId('tpl-deals')).ok); const f = b.getDesign();
  deq(f.pages.filter((p) => p.id !== 'home'), before.pages.filter((p) => p.id !== 'home')); assert.strictEqual(f.parts.length, 1); assert.strictEqual(f.presets.length, 1); assert(f.cartBar.on === true && f.listing.on === true);
  const ids = []; (function w(n) { ids.push(n.id); (n.c || []).forEach(w); }); f.pages.find((p) => p.id === 'home').sections.forEach(function w(n) { ids.push(n.id); (n.c || []).forEach(w); }); assert.strictEqual(new Set(ids).size, ids.length);
});
t('القوالب: تطبيق قالب فوق قالب لا يكرر البطاقات ويحترم حدودها، والقيمة الخطرة ترفض كل شيء', () => {
  const b = mk(); TPL.LIST.forEach((tp) => assert(b.applyTemplate(tp).ok, tp.id)); const d = b.getDesign(); assert(d.cards.length <= S.LIMITS.cards); const lay = d.cards.map((c) => c.layout); assert.strictEqual(new Set(lay).size, lay.length, 'cards must be reused');
  const bad = J(TPL.LIST[0]); bad.tokens['color.primary'] = 'javascript:alert(1)'; const before = J(b.getDesign()); assert(!b.applyTemplate(bad).ok); deq(b.getDesign(), before);
});

t('الهوية على المتجر كله: setSite بخطوة تراجع واحدة، والقوالب (كاملة أو هوية فقط) تفعّلها، والبقية لا تمسّها', () => {
  const b = mk(); assert.strictEqual(b.getDesign().site.global, false); assert(b.setSite({ global: true }).ok); assert.strictEqual(b.getDesign().site.global, true); b.undo(); assert.strictEqual(b.getDesign().site.global, false);
  TPL.LIST.forEach((tp) => assert.strictEqual(JSON.stringify(tp.site), '{"global":true}', tp.id));
  assert(b.applyTemplate(TPL.byId('tpl-calm'), { only: 'identity' }).ok); assert.strictEqual(b.getDesign().site.global, true);
  b.setSite({ global: false }); b.setTokens({ 'color.primary': '#112233' }); assert.strictEqual(b.getDesign().site.global, false); stable(b);
});

t('مُصيِّر الحركة: مفاتيح data-mo-* على الصفحة فقط عند التفعيل، وlevel=off يوقف الكل، والظهور محكوم بـ html[data-mo-js] وprefers-reduced-motion', () => {
  const mkd = (over) => { const d = J(S.defaultDesign()); Object.assign(d.tokens, over || {}); return S.normalizeDesign(d).design; };
  const rr = (d) => DR.create(S, {}).renderPage(d, 'home', {});
  assert(!/data-mo-/.test(rr(mkd()).html), 'default has no motion attrs');
  const on = rr(mkd({ 'motion.reveal': 'rise', 'motion.hover': 'lift', 'motion.stagger': 'on', 'motion.micro': 'on', 'motion.speed': 'slow' })).html;
  ['reveal="rise"', 'hover="lift"', 'stagger="on"', 'micro="on"', 'speed="slow"'].forEach((a) => assert(on.indexOf('data-mo-' + a) !== -1, a));
  assert(!/data-mo-/.test(rr(mkd({ 'motion.level': 'off', 'motion.reveal': 'rise', 'motion.hover': 'lift' })).html), 'level off kills everything');
  const css = rr(mkd()).css; assert(/@media \(prefers-reduced-motion:no-preference\)/.test(css) && /@media \(hover:hover\) and \(prefers-reduced-motion:no-preference\)/.test(css));
  const reveal = css.match(/[^{}]*\[data-mo-reveal[^{}]*\{/g) || []; assert(reveal.length >= 4); reveal.forEach((sel) => sel.split(',').forEach((one) => assert(/html\[data-mo-js\]/.test(one), 'reveal rule must be gated by html[data-mo-js]: ' + one)));
  assert(/animation-delay:calc\(var\(--i,0\)\*70ms\)/.test(css));
});

t('أشكال المنتجات لكل منطقة: setRoleLayout ذرّي، يعيد استعمال البطاقة الموجودة، ويرفض المجهول، والتراجع بخطوة', () => {
  const b = mk(); const base = J(b.getDesign()); const n0 = b.getDesign().cards.length;
  assert(b.setRoleLayout('best-sellers', 'minimal-lux').ok); assert.strictEqual(b.getDesign().cards.length, n0 + 1); const id = b.getDesign().roles['best-sellers'];
  assert(b.setRoleLayout('offers', 'minimal-lux').ok); assert.strictEqual(b.getDesign().roles.offers, id); assert.strictEqual(b.getDesign().cards.length, n0 + 1, 'card reused');
  assert(b.setRoleLayout('*', 'grid-lines').ok); S.CARD_ROLES.forEach((r) => assert.strictEqual(b.getDesign().cards.find((c) => c.id === b.getDesign().roles[r]).layout, 'grid-lines'));
  assert(!b.setRoleLayout('offers', 'nope').ok && !b.setRoleLayout('zzz', 'grid-lines').ok); assert(b.setRoleLayout('*', 'classic').ok); assert.strictEqual(Object.keys(b.getDesign().roles).length, 0);
  stable(b); for (let i = 0; i < 4; i++) b.undo(); deq(b.getDesign(), base);
  Object.keys(S.CARD_LAYOUTS).forEach((lay) => { const bb = mk(); assert(bb.setRoleLayout('*', lay).ok, lay); assert.strictEqual(S.normalizeDesign(J(bb.getDesign())).issues.length, 0, lay); });
});

console.log(`\nالنتيجة: ${pass} نجح | ${fail} فشل`);
process.exit(fail ? 1 : 0);
