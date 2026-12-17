/* run-cards-tests.cjs — محرك البطاقات (design-cards.js): تنوّع بنيوي حقيقي، المكونات والخصائص، الأمان، والحاويات + عمليات البطاقات والأدوار بنواة المحرر */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let pass = 0, fail = 0;
function t(name, fn) { try { fn(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '\n     ', String(e && e.message).split('\n')[0]); } }

const ctx = {}; vm.createContext(ctx);
['look-registry.js', 'design-schema.js', 'builder-core.js', 'design-cards.js'].forEach((f) => vm.runInContext(fs.readFileSync(f, 'utf8'), ctx));
const S = ctx.DesignSchema, BC = ctx.BuilderCore, DC = ctx.DesignCards.create(S, {});
const J = (x) => JSON.parse(JSON.stringify(x)); const deq = (a, b) => assert.deepStrictEqual(J(a), J(b));
const LAYOUTS = Object.keys(S.CARD_LAYOUTS);
const mkCard = (layout, extra) => S.normalizeDesign({ cards: [Object.assign({ id: 'k1', layout }, extra || {})] }).design.cards.find((c) => c.id === 'k1');
const vm0 = DC.SAMPLE[0], vmOut = DC.SAMPLE[3], vmLow = DC.SAMPLE[2];
const mk = () => BC.create(S, S.defaultDesign());
const stable = (b) => { const r = S.normalizeDesign(J(b.getDesign())); assert(r.ok && r.issues.length === 0, JSON.stringify(r.issues)); deq(r.design, b.getDesign()); };
const skeleton = (html) => html.replace(/>[^<]+</g, '><').replace(/="[^"]*"/g, '').replace(/\s+/g, ' ');

// ---------- التنوع البنيوي ----------
t('كل تصميم بالمخطط له مُصيِّر بالمحرك (تطابق السجلين) والعكس', () => {
  deq(DC.layouts.slice().sort(), LAYOUTS.slice().sort());
  assert(LAYOUTS.length >= 13, 'عدد التصاميم ' + LAYOUTS.length);
});
t('كل تصميم يرسم كل المنتجات (عادي/خصم/قليل/نفذ) بلا أخطاء وبسمات التفاعل', () => {
  LAYOUTS.forEach((l) => {
    const card = mkCard(l);
    DC.SAMPLE.forEach((p) => {
      const h = DC.renderCard(card, p, {});
      assert(h.includes('dnc-L-' + l) && h.includes('data-pid="' + p.id + '"') && h.includes('data-dnc-act="open"'), l);
      assert(!/undefined|\[object/.test(h), l + ' ' + h.match(/.{0,30}(undefined|\[object).{0,30}/));
    });
    assert(DC.renderCard(card, vm0, {}).includes('data-dnc-act="add"') || !card.comps.some((c) => c.c === 'addToCart'), l);
  });
});
t('التصاميم مختلفة بنيوياً فعلاً: هيكل HTML فريد لكل تصميم، وCSS فريد، وليست تغيير ألوان فقط', () => {
  const sk = {}, defs = DC.LAYOUT_DEFS;
  LAYOUTS.forEach((l) => { sk[l] = skeleton(DC.renderCard(mkCard(l), vm0, {})); });
  const uniq = new Set(Object.values(sk)); assert.strictEqual(uniq.size, LAYOUTS.length, 'هياكل مكررة');
  const cssSet = new Set(LAYOUTS.map((l) => defs[l].css)); assert.strictEqual(cssSet.size, LAYOUTS.length);
  // اختلاف حقيقي بالموضع: عدد عقد DOM وعمق التداخل يتباينان
  const depth = (h) => { let d = 0, m = 0; (h.match(/<\/?[a-z0-9]+/g) || []).forEach((x) => { if (x[1] === '/') d--; else { d++; if (d > m) m = d; } }); return m; };
  const depths = new Set(LAYOUTS.map((l) => depth(sk[l]))); assert(depths.size >= 4, 'أعماق DOM متشابهة: ' + [...depths]);
  // حاويات مختلفة: خطوط/متدرج/بينتو/شريط/قائمة
  const css = DC.css(S.normalizeDesign({ cards: LAYOUTS.map((l) => ({ id: 'c-' + l, layout: l })) }).design);
  ['.dnc-C-grid-lines{', '.dnc-C-asymmetric{', '.dnc-C-bento-feature{', '.dnc-C-compact-slider', '.dnc-C-bordered-action{', '.dnc-C-horizontal-list'].forEach((k) => assert(css.includes(k), k));
});
t('مواضع العناصر تختلف: صورة قبل/بعد الاسم، زر داخل الصورة أو أسفلها، السعر يمين/وسط/أسفل', () => {
  const idx = (l, a, b) => { const h = DC.renderCard(mkCard(l), vm0, {}); return [h.indexOf(a), h.indexOf(b)]; };
  let [i, n] = idx('classic', 'class="dnc-img"', 'class="dnc-name"'); assert(i < n);
  [i, n] = idx('bento-feature', 'class="dnc-over"', 'class="dnc-actions"'); assert(i < n);
  const lux = DC.renderCard(mkCard('minimal-lux'), vm0, {}); assert(/class="dnc-reveal"[^]*data-dnc-act="add"/.test(lux));           // الزر داخل البلاطة (يظهر عند المرور)
  const fl = DC.renderCard(mkCard('floating'), vm0, {}); assert(/dnc-fl-c[^]*data-dnc-act="add"/.test(fl) && fl.indexOf('dnc-fl-c') < fl.indexOf('dnc-name'));     // الزر عائم فوق الصورة قبل الاسم
  const ba = DC.renderCard(mkCard('bordered-action'), vm0, {}); assert(ba.indexOf('dnc-actionbar') > ba.indexOf('dnc-name') && /dnc-arrow/.test(ba));      // شريط إجراء مقسوم أسفل
  const ia = DC.renderCard(mkCard('image-actions'), vm0, {}); assert(/class="dnc-rail"[^]*dnc-wish[^]*dnc-eye/.test(ia));                  // عمود أيقونات جانبي
  const bn = DC.renderCard(mkCard('promo-banner'), vm0, {}); assert(/class="dnc-seal"/.test(bn) && /dnc-big/.test(bn));                    // ختم خصم كبير وأسعار ضخمة
});

// ---------- المكونات والخصائص ----------
t('إخفاء/إظهار المكونات وإزالتها، وغياب البيانات لا يرسم فراغاً', () => {
  const full = DC.renderCard(mkCard('modern-shop'), vm0, {});
  assert(/dnc-rating/.test(full) && /dnc-wish/.test(full));
  const c2 = mkCard('modern-shop', { comps: [{ c: 'image' }, { c: 'name' }, { c: 'price', on: true }, { c: 'rating', on: false }, { c: 'wishlist', on: false }, { c: 'addToCart', on: false }] });
  const h = DC.renderCard(c2, vm0, {}); assert(!/dnc-rating|dnc-wish|dnc-btn/.test(h)); assert(/dnc-name/.test(h) && /dnc-price/.test(h));
  assert(!/dnc-rating/.test(DC.renderCard(mkCard('modern-shop'), vmOut, {})));                      // بلا تقييم بالبيانات
  assert(!/dnc-old/.test(DC.renderCard(mkCard('modern-shop'), DC.SAMPLE[1], {})));                  // بلا سعر قديم
});
t('ترتيب المكونات يغيّر ترتيب الجسم فعلاً', () => {
  const a = DC.renderCard(mkCard('classic', { comps: [{ c: 'image' }, { c: 'brand' }, { c: 'name' }, { c: 'price' }] }), vm0, {});
  const b = DC.renderCard(mkCard('classic', { comps: [{ c: 'image' }, { c: 'name' }, { c: 'price' }, { c: 'brand' }] }), vm0, {});
  assert(a.indexOf('dnc-brand') < a.indexOf('dnc-name')); assert(b.indexOf('dnc-name') < b.indexOf('dnc-price') && b.indexOf('dnc-price') < b.indexOf('dnc-brand'));
});
t('خصائص المكونات: أسطر الاسم، نمط السعر، نسبة الصورة، نمط الخصم، أنماط زر السلة', () => {
  const c = mkCard('classic', { comps: [{ c: 'image', p: { ratio: '16:9', fit: 'contain', radius: 'lg' } }, { c: 'name', p: { lines: '3', fontSize: 'l', align: 'center' } }, { c: 'price', p: { style: 'pill' } },
    { c: 'discount', p: { style: 'round' } }, { c: 'addToCart', p: { style: 'text', label: 'اشتري الآن' } }] });
  const h = DC.renderCard(c, Object.assign({}, vm0, { img: 'https://x.test/a.png' }), {});
  assert(/aspect-ratio:16\/9/.test(h) && /border-radius:22px/.test(h) && /object-fit:contain/.test(h)); assert(/-webkit-line-clamp:3/.test(h) && /font-size:1\.15em/.test(h) && /text-align:center/.test(h));
  assert(/dnc-price-pill/.test(h)); assert(/dnc-chip-round">25%</.test(h)); assert(/dnc-btn-text/.test(h) && /اشتري الآن/.test(h));
  ['cart', 'bag', 'plus', 'wide', 'link', 'outline', 'flat'].forEach((st) => { const x = DC.renderCard(mkCard('classic', { comps: [{ c: 'image' }, { c: 'addToCart', p: { style: st } }] }), vm0, {}); assert(x.includes('dnc-btn-' + st), st); });
});
t('حالات المخزون: نفذت → تنبيه (alert) بدل إضافة، وبقي N، والمفضلة المضافة', () => {
  const c = mkCard('classic', { comps: [{ c: 'image' }, { c: 'stock' }, { c: 'wishlist' }, { c: 'addToCart' }] });
  const out = DC.renderCard(c, vmOut, {}); assert(/data-dnc-act="alert"/.test(out) && !/data-dnc-act="add"/.test(out) && /نفذت الكمية/.test(out));
  assert(/بقي 3 فقط/.test(DC.renderCard(c, vmLow, {}))); assert(/dnc-wish is-on/.test(DC.renderCard(c, DC.SAMPLE[1], {})) && /aria-pressed="true"/.test(DC.renderCard(c, DC.SAMPLE[1], {})));
});

// ---------- الأمان ----------
t('كل نص مهرَّب: بلا وسوم/معالجات أحداث، حتى مع بيانات خبيثة بكل الحقول', () => {
  const evil = { id: 'x"><script>', name: '<img src=x onerror=alert(1)>', brand: '"><svg onload=1>', category: '<b>', desc: '<script>alert(1)</script>\n<i>', size: "'\"", price: '<u>1</u>', oldPrice: '<s>', discount: 25, inStock: true, low: '<x>', img: 'https://x.test/a.png"onerror="alert(1)', rating: 4.5, reviews: '<r>', wished: false };
  LAYOUTS.forEach((l) => {
    const card = mkCard(l, { comps: Object.keys(S.CARD_COMPONENTS).map((c) => ({ c })) }), h = DC.renderCard(card, evil, {});
    assert(!/<script|<img src=x|<svg onload|<u>|<x>|<r>/i.test(h), l);
    assert(!/<[^>]*\son[a-z]+=/i.test(h.replace(/="[^"]*"/g, '=""')), l + ' معالج حدث داخل وسم');          // لا onerror/onload كسمة فعلية
    assert((h.match(/<img /g) || []).length <= 1, l); assert(h.includes('&lt;img src=x'), l);
  });
});
t('خصائص البطاقة تتحول لـCSS عبر جداول وألوان HEX فقط (حقن CSS مستحيل)', () => {
  const d = S.normalizeDesign({ cards: [{ id: 'k1', layout: 'modern-shop', p: { bg: '#112233', fg: '#ABCDEF', accent: '#ff0000', radius: 'lg', shadow: 'lift', padX: 'l', padY: 's', align: 'center', hover: 'zoom' }, r: { mobile: { radius: 'none', accent: '#00ff00' } } }] }).design;
  const css = DC.css(d); ['--dnc-bg-o:#112233', '--dnc-fg-o:#ABCDEF', '--dnc-accent-o:#FF0000', '--dnc-r:22px', '--dnc-px:1.5rem', '--dnc-py:.5rem', '--dnc-al:center'].forEach((x) => assert(css.includes(x), x));
  assert(/@media \(max-width:600px\)\{\.dnc-k-k1\{--dnc-r:0\}\.dnc\.dnc-k-k1\{border-radius:0\}\}/.test(css)); assert(!/#00FF00/.test(css));   // accent غير استجابي فيُهمل بالجهاز
  const bad = J(d); bad.cards[1].p = { bg: 'red;}x{', accent: 'url(x)', radius: 'huge' }; const nd = S.normalizeDesign(bad); assert(!/red;|url\(x|huge/.test(DC.css(nd.design)));
  assert(/data-hover="zoom"/.test(DC.renderCard(d.cards.find((c) => c.id === 'k1'), vm0, {})));
});

// ---------- الحاويات ----------
t('renderList: صنف الحاوية ومتغيرات الأعمدة لكل تصميم، ورسالة فارغة ودية', () => {
  LAYOUTS.forEach((l) => { const r = DC.renderList(mkCard(l), DC.SAMPLE, {}); assert(r.cls.includes('dnc-host') && r.cls.includes('dnc-C-' + l), l); assert((r.html.match(/<article/g) || []).length === 4, l); });
  assert(/--dnc-cols:2;--dnc-cols-t:3;--dnc-cols-d:4/.test(DC.renderList(mkCard('classic'), DC.SAMPLE, {}).style)); assert(DC.renderList(mkCard('editorial-row'), DC.SAMPLE, {}).style.includes('--dnc-cols:1'));
  assert(/لا توجد منتجات/.test(DC.renderList(mkCard('classic'), [], {}).html));
});

// ---------- مخطط البطاقات والأدوار ----------
t('الأدوار: تُقبل لبطاقات موجودة فقط، الأدوار المجهولة تُهمل، classic = بلا دور', () => {
  const r = S.normalizeDesign({ cards: [{ id: 'a', layout: 'floating' }], roles: { 'best-sellers': 'a', offers: 'ghost', nonsense: 'a', listing: 'classic' } });
  deq(r.design.roles, { 'best-sellers': 'a' }); const codes = r.issues.map((i) => i.code); assert(codes.includes('unknown_role') && codes.includes('invalid_value'));
  assert.strictEqual(S.normalizeDesign({}).design.roles && Object.keys(S.normalizeDesign({}).design.roles).length, 0);
});
t('حد البطاقات (24)، ومكونات افتراضية حسب التصميم، وbاعتماد خصائص accent/hover', () => {
  const many = []; for (let i = 0; i < 40; i++) many.push({ id: 'c' + i, layout: LAYOUTS[i % LAYOUTS.length] });
  const r = S.normalizeDesign({ cards: many }); assert(r.design.cards.length <= S.LIMITS.cards + 1); assert(r.issues.some((i) => i.code === 'limit_cards'));
  deq(mkCard('bordered-action').comps.map((c) => c.c), S.CARD_LAYOUTS['bordered-action'].comps);
  assert(!S.normalizeDesign({ cards: [{ id: 'z', p: { hover: 'spin', accent: 'red' } }] }).design.cards.find((c) => c.id === 'z').p.hover);
});

// ---------- عمليات البطاقات بنواة المحرر ----------
t('إضافة/تكرار/تسمية/تغيير التصميم، والبطاقة الافتراضية محمية', () => {
  const b = mk(); const a = b.addCard('minimal-lux'); assert(a.ok); const m = b.cardInspector(a.id); assert.strictEqual(m.layout, 'minimal-lux'); assert.strictEqual(m.name, S.CARD_LAYOUTS['minimal-lux'].label);
  assert(b.updateCard(a.id, { name: 'بطاقتي', layout: 'floating' }).ok); assert.strictEqual(b.cardInspector(a.id).name, 'بطاقتي'); assert.strictEqual(b.cardInspector(a.id).layout, 'floating');
  const d = b.duplicateCard(a.id); assert(d.ok && d.id !== a.id); assert(/نسخة/.test(b.cardInspector(d.id).name));
  assert.strictEqual(b.removeCard('classic').error, 'classic_card'); assert.strictEqual(b.updateCard('classic', { layout: 'floating' }).error, 'classic_card');
  assert.strictEqual(b.addCard('warp').error, 'unknown_type'); stable(b);
});
t('حد 24 بطاقة: تُرفض الإضافة بعده ولا تنتج حالة غير صالحة', () => {
  const b = mk(); let n = 0; while (b.addCard(LAYOUTS[n % LAYOUTS.length]).ok && n < 40) n++;
  assert(b.getDesign().cards.length <= S.LIMITS.cards); assert(n < 40); stable(b);
});
t('المكونات: إخفاء، ترتيب، إزالة وإعادة إضافة، وخصائصها (والقيم الخاطئة تُرفض)', () => {
  const b = mk(); const id = b.addCard('modern-shop').id; const comps = () => b.getDesign().cards.find((c) => c.id === id).comps.map((c) => c.c);
  assert(b.setCardComp(id, 'rating', false).ok); assert.strictEqual(b.getDesign().cards.find((c) => c.id === id).comps.find((c) => c.c === 'rating').on, false);
  const first = comps()[0]; assert(b.moveCardComp(id, first, 1).ok); assert.strictEqual(comps()[1], first); assert.strictEqual(b.moveCardComp(id, comps()[0], -1).error, 'edge');
  assert(b.removeCardComp(id, 'wishlist').ok && !comps().includes('wishlist')); assert(b.cardInspector(id).available.some((x) => x.c === 'wishlist')); assert(b.addCardComp(id, 'wishlist').ok && comps().includes('wishlist')); assert.strictEqual(b.addCardComp(id, 'wishlist').error, 'duplicate');
  assert(b.setCardCompProp(id, 'name', 'lines', '3').ok); assert(!b.setCardCompProp(id, 'name', 'lines', '9').ok); assert(!b.setCardCompProp(id, 'name', 'evil', 'x').ok);
  assert(b.setCardCompProp(id, 'addToCart', 'style', 'outline').ok); assert(b.setCardCompProp(id, 'addToCart', 'style', '').ok); assert.strictEqual(b.cardInspector(id).comps.find((c) => c.c === 'addToCart').fields.find((f) => f.key === 'style').value, undefined);
  while (comps().length > 1) b.removeCardComp(id, comps()[0]); assert.strictEqual(b.removeCardComp(id, comps()[0]).error, 'edge'); stable(b);
});
t('خصائص البطاقة (ألوان/استدارة/ظل/تفاعل) مع تجاوزات الأجهزة والتراجع', () => {
  const b = BC.create(S, S.defaultDesign(), { coalesceMs: 0 }); const id = b.addCard('glass-layered').id;
  assert(b.setCardProp(id, 'accent', '#aa3366').ok && b.setCardProp(id, 'hover', 'lift').ok && b.setCardProp(id, 'radius', 'pill', 'mobile').ok); assert(!b.setCardProp(id, 'accent', 'red').ok); assert(!b.setCardProp(id, 'bogus', 1).ok);
  const c = b.getDesign().cards.find((x) => x.id === id); assert.strictEqual(c.p.accent, '#AA3366'); deq(c.r, { mobile: { radius: 'pill' } });
  assert(b.resetCardProp(id, 'radius', 'mobile').ok); assert.strictEqual(b.getDesign().cards.find((x) => x.id === id).r, undefined); b.undo(); assert(b.getDesign().cards.find((x) => x.id === id).r); stable(b);
});
t('الأدوار والاستخدام: ربط دور ببطاقة، وحذف البطاقة يفك كل الارتباطات (أقسام وأدوار)', () => {
  const b = mk(); const id = b.addCard('promo-banner').id; const col = b.add({ pageId: 'home' }, 'collection').id; b.setProp(col, 'card', id);
  assert(b.setRole('offers', id).ok && b.setRole('best-sellers', id).ok); assert.strictEqual(b.cardUsage(id), 3); assert.strictEqual(b.cardInspector(id).usage, 3);
  assert.strictEqual(b.setRole('nope', id).error, 'unknown_type'); assert.strictEqual(b.setRole('offers', 'ghost').error, 'not_found');
  assert(b.setRole('offers', 'classic').ok); assert.strictEqual(b.getDesign().roles.offers, undefined);
  assert(b.removeCard(id).ok); assert.strictEqual(b.find(col).node.p.card, undefined); deq(b.getDesign().roles, {}); stable(b); assert(b.undo()); assert.strictEqual(b.find(col).node.p.card, id);
});
t('لوحة خصائص القسم تعرض البطاقات الجديدة، وfuzz عمليات البطاقات لا ينتج حالة غير صالحة', () => {
  const b = mk(); const id = b.addCard('fade-tag').id; const col = b.add({ pageId: 'home' }, 'collection').id;
  const f = b.inspectorFor(col).fields.find((x) => x.key === 'card'); assert(f.options.includes(id) && f.options.includes('classic'));
  let seed = 7; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296; const pick = (a) => a[Math.floor(rnd() * a.length)]; const b2 = mk();
  for (let i = 0; i < 300; i++) {
    const ids = b2.getDesign().cards.map((c) => c.id).concat(['ghost']), cid = pick(ids), comp = pick(Object.keys(S.CARD_COMPONENTS).concat(['zzz'])), op = Math.floor(rnd() * 11);
    if (op === 0) b2.addCard(pick(LAYOUTS.concat(['bad']))); else if (op === 1) b2.duplicateCard(cid); else if (op === 2) b2.removeCard(cid); else if (op === 3) b2.updateCard(cid, { layout: pick(LAYOUTS.concat(['bad'])), name: 'n' + i });
    else if (op === 4) b2.setCardProp(cid, pick(['bg', 'accent', 'radius', 'hover', 'zzz']), pick(['#abcdef', 'x', 'lg', 'lift', null]), pick(['desktop', 'mobile', undefined])); else if (op === 5) b2.setCardComp(cid, comp, rnd() < 0.5);
    else if (op === 6) b2.moveCardComp(cid, comp, rnd() < 0.5 ? -1 : 1); else if (op === 7) b2.removeCardComp(cid, comp); else if (op === 8) b2.addCardComp(cid, comp);
    else if (op === 9) b2.setRole(pick(S.CARD_ROLES.concat(['bad'])), cid); else b2.undo();
    if (i % 25 === 0) stable(b2);
  }
  stable(b2);
});

console.log(`\nالنتيجة: ${pass} نجح | ${fail} فشل`);
process.exit(fail ? 1 : 0);
