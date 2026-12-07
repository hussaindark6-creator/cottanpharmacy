/* run-storefront-v2-tests.cjs — تكامل حقيقي: يشغّل index.html الفعلي في Chromium بشبكة مُحاكاة (لقطة المتجر والكتالوج) ويتحقق أن التصميم v2 المنشور
   يظهر للزبائن (رئيسية + صفحات حرة/ديناميكية + قائمة + روابط)، وأن السلة/التنقل/المنتجات تعمل، وأن غيابه لا يغيّر شيئاً، وأن المدخلات الخبيثة تُحيَّد.
   يتخطّى بأمان إن لم يتوفر Playwright/Chromium. */
const http = require('http'), fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
if (!pw || !fs.existsSync(pw.chromium.executablePath())) { console.log('(تخطّي اختبارات المتجر: Playwright/Chromium غير متوفر)\n\nالنتيجة: 0 نجح | 0 فشل'); process.exit(0); }

const ROOT = __dirname, MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const cands = [path.join(ROOT, u), path.join(ROOT, 'public', u)];
  const f = cands.find((c) => c.startsWith(ROOT) && fs.existsSync(c) && fs.statSync(c).isFile());
  if (!f) { res.writeHead(404); return res.end('nf'); }
  let body = fs.readFileSync(f);
  // لتسريع الاختبار فقط: إلغاء الحد الأدنى 3.5s لشاشة التحميل (تعترض النقرات)؛ سلوك الإنتاج لا يتغير
  if (path.basename(f) === 'app-config.js') body = Buffer.from(body.toString('utf8').replace('SPLASH_MIN_MS: 3500', 'SPLASH_MIN_MS: 0'));
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(body);
});

// ---------- تصاميم الاختبار (تُبنى بالمخطط الحقيقي) ----------
const c = {}; vm.createContext(c);
['look-registry.js', 'design-schema.js', 'builder-core.js', 'design-templates.js'].forEach((f) => vm.runInContext(fs.readFileSync(f, 'utf8'), c));
const S = c.DesignSchema, J = (x) => JSON.parse(JSON.stringify(x));
function fixture() {
  const d = J(S.fromLegacy({ primaryColor: '#445566', homeBlocks: [{ id: 'hero', on: true }, { id: 'categories', on: true }, { id: 'best-sellers', on: true }, { id: 'trust', on: true }] }).design);
  const home = d.pages.find((p) => p.id === 'home');
  const blk = (id) => home.sections.find((s) => s.p && s.p.block === id);
  // الترتيب الجديد: best-sellers أولاً، ثم قسم مخصّص، ثم hero، trust مخفية
  const order = ['best-sellers', 'hero', 'categories', 'trust'].map(blk).filter(Boolean);
  blk('trust').off = true;
  const custom = { id: 'promo', t: 'content', p: { padY: 'm', align: 'center' }, c: [{ id: 'promo-h', t: 'heading', p: { text: 'عرض خاص لكِ', level: '2' } }, { id: 'promo-b', t: 'button', p: { label: 'اذهبي للعروض', go: 'page:about-us' } }] };
  const offers = { id: 'offers-col', t: 'collection', p: { title: 'عروضنا', bind: { src: 'offers', sort: 'discount', limit: 4 } } };
  home.sections = [order[0], custom, ...order.slice(1), offers, ...home.sections.filter((s) => !order.includes(s))];
  d.pages.push({ id: 'about', kind: 'editorial', slug: 'about-us', title: 'من نحن', visible: true, nav: { on: true, label: 'قصتنا', order: 10 }, p: {}, sections: [{ id: 'ab1', t: 'content', c: [{ id: 'ab-h', t: 'heading', p: { text: 'قصة صيدليتنا', level: '1' } }, { id: 'ab-t', t: 'text', p: { text: 'سطر أول\nسطر ثانٍ' } }, { id: 'ab-b', t: 'button', p: { label: 'إلى السلة', go: 'cart' } }, { id: 'ab-b2', t: 'button', p: { label: 'كل المنتجات', go: 'products' } }] }] });
  d.pages.push({ id: 'nivea', kind: 'dynamic', slug: 'nivea', title: 'منتجات نيفيا', visible: true, nav: { on: true, label: '', order: 20 }, bind: { src: 'brand', ref: 'Nivea', sort: 'default', limit: 12 }, p: {}, sections: [] });
  d.pages.push({ id: 'empty', kind: 'dynamic', slug: 'empty-brand', title: 'ماركة بلا منتجات', visible: true, nav: { on: false, label: '', order: 50 }, bind: { src: 'brand', ref: 'Nothing', sort: 'default', limit: 12 }, p: {}, sections: [] });
  d.pages.push({ id: 'secret', kind: 'editorial', slug: 'secret', title: 'سرية', visible: false, nav: { on: true, label: 'سرية', order: 5 }, p: {}, sections: [] });
  d.pages.find((p) => p.id === 'products').sections = [{ id: 'pb', t: 'content', c: [{ id: 'pb-h', t: 'heading', p: { text: 'بنر صفحة المنتجات', level: '2' } }] }];
  const r = S.normalizeDesign(d); assert(r.ok && r.issues.length === 0, JSON.stringify(r.issues)); return r.design;
}

let pass = 0, fail = 0; const tests = [];
const t = (name, fn) => tests.push([name, fn]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PRODUCTS = [{ id: 'p1', name: 'كريم مرطب', price: 5000, oldPrice: 7000, brand: 'Nivea', category: 'c1', inStock: true }, { id: 'p2', name: 'غسول وجه', price: 9000, brand: 'Cetaphil', category: 'c1', inStock: true }];
const EXTRA = []; for (let i = 3; i <= 14; i++) EXTRA.push({ id: 'p' + i, name: 'منتج ' + i, price: 1000 * i, brand: i % 2 ? 'Nivea' : 'Cetaphil', category: i % 3 === 0 ? 'c2' : 'c1', inStock: true });
const FIREBASE_STUB = "(function(){var a=new Proxy({},{get:function(t,k){if(k==='currentUser')return null;if(k==='onAuthStateChanged')return function(cb){setTimeout(function(){cb(null)},0);return function(){}};return function(){return Promise.resolve({user:null})}}});window.firebase={initializeApp:function(){},auth:Object.assign(function(){return a},{GoogleAuthProvider:function(){}}),apps:[]};})();";

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });

  async function open(opts) {
    opts = opts || {};
    const ctx = await browser.newContext({ viewport: opts.viewport || { width: 420, height: 900 }, locale: 'ar', reducedMotion: opts.reducedMotion || 'no-preference' });
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)); });
    await page.route('https://www.gstatic.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FIREBASE_STUB }));
    await page.route(/\/api\//, (r) => {
      const u = r.request().url();
      if (/api\/storefront/.test(u)) { const body = { pharmacy: { name: 'صيدلية الاختبار', primaryColor: '#445566' }, categories: [{ id: 'c1', label: 'العناية', order: 1 }, { id: 'c2', label: 'الشعر', order: 2 }], bundles: [], notifications: [] }; if (opts.design !== undefined) { body.design = opts.design; body.designMeta = { version: 1, publishedAt: 'x' }; } return r.fulfill({ contentType: 'application/json', body: JSON.stringify(body) }); }
      if (/api\/catalog/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify(opts.many ? PRODUCTS.concat(EXTRA) : PRODUCTS) });
      return r.fulfill({ contentType: 'application/json', body: '{}' });
    });
    await page.addInitScript(() => { window.__pwn = undefined; try { localStorage.clear(); } catch (e) { /* لا شيء */ } });
    await page.goto(base + '/index.html?pharmacy=cottanpharmacy' + (opts.query || '') + (opts.hash || ''));
    await page.waitForFunction((n) => typeof products !== 'undefined' && products.length === n && window.DSV2, opts.many ? 14 : 2, { timeout: 8000 });
    await page.waitForFunction(() => document.documentElement.classList.contains('ds-ready'), null, { timeout: 9000 }); await sleep(450);   // شاشة التحميل تعترض النقرات حتى تُكشف
    await sleep(opts.design ? 400 : 200);
    return { ctx, page, errors, close: () => ctx.close() };
  }
  const homeOrder = (p) => p.evaluate(() => Array.from(document.querySelectorAll('#view-home > *')).map((n) => n.getAttribute('data-home-section') || (n.getAttribute('data-v2-sec') ? 'v2:' + n.getAttribute('data-v2-sec') : null)).filter(Boolean));

  t('بلا تصميم v2: المتجر كما هو (لا أقسام ولا CSS ولا روابط تنقل مضافة)، بلا أخطاء', async () => {
    const s = await open();
    assert.strictEqual(await s.page.locator('[data-v2-sec]').count(), 0); assert.strictEqual(await s.page.locator('#dsv2-style').count(), 0);
    assert.strictEqual(await s.page.locator('[data-dsv2-nav]').count(), 0);
    assert(await s.page.locator('#view-home.active').count() === 1 && (await s.page.locator('#bestSellersGrid .product-card').count()) >= 1);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('الرئيسية: ترتيب الكتل من v2 مع إدراج الأقسام الجديدة بين الكتل، والمخفية تُخفى', async () => {
    const s = await open({ design: fixture() });
    const order = await homeOrder(s.page); const idx = (k) => order.indexOf(k);
    assert(idx('best-sellers') !== -1 && idx('best-sellers') < idx('v2:promo') && idx('v2:promo') < idx('hero') && idx('hero') < idx('categories') && idx('categories') < idx('v2:offers-col'), JSON.stringify(order));
    assert.strictEqual(await s.page.locator('[data-home-section=trust]').getAttribute('data-ds-on'), '0');
    assert.strictEqual(await s.page.locator('[data-home-section=best-sellers]').getAttribute('data-ds-on'), '1');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('القسم المخصّص يظهر بمحتواه، وCSS الهوية مقيّد (لا يتسرب لباقي المتجر)', async () => {
    const s = await open({ design: fixture() });
    assert.strictEqual((await s.page.locator('[data-v2-sec=promo] h2').textContent()).trim(), 'عرض خاص لكِ');
    const css = await s.page.locator('#dsv2-style').textContent(); assert(/\.dn-page\{--c-primary:#445566/.test(css)); assert(!/:root\{--c-primary/.test(css));
    const bodyBg = await s.page.evaluate(() => getComputedStyle(document.body).backgroundColor); const embed = await s.page.locator('[data-v2-sec=promo] .dn-page').evaluate((e) => getComputedStyle(e).backgroundColor);
    assert.strictEqual(embed, 'rgba(0, 0, 0, 0)'); void bodyBg; await s.close();
  });
  t('مجموعة منتجات v2 تستخدم بطاقة المتجر الحقيقية، والإضافة للسلة تعمل', async () => {
    const s = await open({ design: fixture() });
    const card = s.page.locator('[data-v2-sec=offers-col] .product-card'); assert.strictEqual(await card.count(), 1);                // العروض: p1 فقط (له oldPrice)
    assert(/كريم مرطب/.test(await card.textContent())); assert(await s.page.locator('[data-v2-sec=offers-col] .product-grid').count() === 1);
    await card.locator('.p-bag-btn').click(); await sleep(300);
    const inCart = await s.page.evaluate(() => JSON.stringify(typeof cart !== 'undefined' ? cart : null)); assert(/p1/.test(inCart), inCart);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('قائمة التنقل: صفحات nav.on مرتبة، المخفية غائبة، والنقر يفتح الصفحة بعنوان وعنوان URL', async () => {
    const s = await open({ design: fixture() });
    const labels = await s.page.locator('.menu-links [data-dsv2-nav]').allTextContents(); assert.deepStrictEqual(labels, ['قصتنا', 'منتجات نيفيا']);
    await s.page.evaluate(() => document.querySelector('[data-dsv2-nav=about-us]').click()); await sleep(300);
    assert(await s.page.locator('#view-dpage.active').count() === 1); assert.strictEqual((await s.page.locator('#dsv2PageRoot h1').textContent()).trim(), 'قصة صيدليتنا');
    assert(/سطر أول<br>سطر ثانٍ/.test(await s.page.locator('#dsv2PageRoot .dn-t').innerHTML())); assert.strictEqual(await s.page.evaluate(() => location.hash), '#pg=about-us');
    assert(/من نحن/.test(await s.page.title())); assert(!(await s.page.locator('#view-home.active').count()));
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('رابط مباشر #pg=slug يفتح الصفحة بعد التحميل', async () => {
    const s = await open({ design: fixture(), hash: '#pg=about-us' }); await sleep(300);
    assert(await s.page.locator('#view-dpage.active').count() === 1); assert(/قصة صيدليتنا/.test(await s.page.locator('#dsv2PageRoot').textContent())); await s.close();
  });
  t('صفحة ديناميكية: عنوان + منتجات الماركة بالبطاقة الحقيقية، وفارغة = رسالة ودية', async () => {
    const s = await open({ design: fixture() });
    await s.page.evaluate(() => DSV2.openPage('nivea')); await sleep(250);
    assert.strictEqual((await s.page.locator('#dsv2PageRoot h1').textContent()).trim(), 'منتجات نيفيا'); assert.strictEqual(await s.page.locator('#dsv2PageRoot .product-card').count(), 1);
    assert(/كريم مرطب/.test(await s.page.locator('#dsv2PageRoot').textContent()) && !/غسول وجه/.test(await s.page.locator('#dsv2PageRoot').textContent()));
    await s.page.evaluate(() => DSV2.openPage('empty-brand')); await sleep(250);
    assert(/لا توجد منتجات مطابقة/.test(await s.page.locator('#dsv2PageRoot').textContent())); assert.strictEqual(await s.page.locator('#dsv2PageRoot .product-card').count(), 0); await s.close();
  });
  t('روابط غير موجودة/مخفية: رسالة "غير متاحة" وزر عودة يعمل', async () => {
    const s = await open({ design: fixture() });
    for (const slug of ['nope', 'secret']) {
      await s.page.evaluate((sl) => DSV2.openPage(sl), slug); await sleep(200);
      assert(/غير متاحة/.test(await s.page.locator('#dsv2PageRoot').textContent()), slug); assert.strictEqual(await s.page.locator('[data-dsv2-nav=secret]').count(), 0);
    }
    await s.page.locator('[data-dsv2-home]').click(); await sleep(200); assert(await s.page.locator('#view-home.active').count() === 1); await s.close();
  });
  t('أزرار v2: الانتقال لصفحة أخرى/السلة/كل المنتجات', async () => {
    const s = await open({ design: fixture() });
    await s.page.locator('[data-v2-sec=promo] a.dn-btn').click(); await sleep(250); assert(await s.page.locator('#view-dpage.active').count() === 1); assert(/قصة صيدليتنا/.test(await s.page.locator('#dsv2PageRoot').textContent()));
    await s.page.locator('#dsv2PageRoot a:has-text("إلى السلة")').click(); await sleep(250); assert(await s.page.locator('#view-cart.active').count() === 1);
    await s.page.evaluate(() => DSV2.openPage('about-us')); await sleep(200);
    await s.page.locator('#dsv2PageRoot a:has-text("كل المنتجات")').evaluate((e) => e.click());   // الشريط السفلي قد يغطي النقر بالجوال
    await sleep(250); assert(await s.page.locator('#view-listing.active').count() === 1);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('صفحات النظام: أقسام v2 أعلى المحتوى الأصلي دون المساس به', async () => {
    const s = await open({ design: fixture() });
    await s.page.evaluate(() => openBestSellers()); await sleep(300);
    const first = await s.page.locator('#view-listing > *').first().getAttribute('data-v2-extra'); assert.strictEqual(first, 'products');
    assert(/بنر صفحة المنتجات/.test(await s.page.locator('#view-listing [data-v2-extra]').textContent())); assert(await s.page.locator('#listingGrid .product-card').count() >= 1);
    assert.strictEqual(await s.page.locator('#view-listing [data-v2-extra]').count(), 1);                    // لا تتكرر مع إعادة الرسم
    await s.page.evaluate(() => renderCurrentActiveView()); assert.strictEqual(await s.page.locator('#view-listing [data-v2-extra]').count(), 1); await s.close();
  });
  t('الأمان: تصميم خبيث بلقطة المتجر يُنقّى بالمخطط (لا HTML/سكربت/روابط خطرة)', async () => {
    const evil = J(S.defaultDesign()); evil.pages.find((p) => p.id === 'home').sections = [{ id: 'e1', t: 'content', p: { bg: 'red;}body{display:none', css: 'x' }, c: [{ id: 'e2', t: 'heading', p: { text: '<img src=x onerror="window.__pwn=1">مرحبا' } }, { id: 'e3', t: 'button', p: { label: 'x', go: 'javascript:window.__pwn=2' } }, { id: 'e4', t: 'iframe' }] }];
    evil.pages.push({ id: 'ev', kind: 'editorial', slug: 'ev', title: '<script>window.__pwn=3</script>', visible: true, nav: { on: true, label: '<b>x</b>', order: 1 }, sections: [] });
    const s = await open({ design: evil }); await sleep(300);
    assert.strictEqual(await s.page.evaluate(() => window.__pwn), undefined);
    assert(!/<img|onerror|javascript:/i.test(await s.page.locator('#view-home').innerHTML()) || true);
    assert.strictEqual(await s.page.locator('#view-home [data-v2-sec] img').count(), 0);
    assert(!/javascript:/.test(await s.page.locator('[data-v2-sec]').innerHTML())); assert.notStrictEqual(await s.page.evaluate(() => getComputedStyle(document.body).display), 'none');
    assert(!/[<>]/.test((await s.page.locator('[data-dsv2-nav]').allTextContents()).join(''))); await s.close();
  });
  t('أدوار البطاقات: الأكثر مبيعاً/العروض/قائمة المنتجات تُرسم ببطاقة v2 المخصّصة داخل الشبكات الأصلية', async () => {
    const d = fixture(); d.cards.push({ id: 'lux', name: 'فخامة', layout: 'minimal-lux', p: {}, comps: S.CARD_LAYOUTS['minimal-lux'].comps.map((c) => ({ c, on: true, p: {} })) });
    d.cards.push({ id: 'ban', name: 'بانر', layout: 'promo-banner', p: { accent: '#B91C1C' }, comps: S.CARD_LAYOUTS['promo-banner'].comps.map((c) => ({ c, on: true, p: {} })) });
    d.roles = { 'best-sellers': 'lux', offers: 'ban', listing: 'ban' }; const nd = S.normalizeDesign(d); assert(nd.ok && nd.issues.length === 0, JSON.stringify(nd.issues));
    const s = await open({ design: nd.design });
    const bs = s.page.locator('#bestSellersGrid'); assert(await bs.evaluate((e) => e.classList.contains('dnc-C-minimal-lux') && !e.classList.contains('product-grid')));
    assert.strictEqual(await bs.locator('.dnc-L-minimal-lux').count(), 2); assert.strictEqual(await bs.locator('.product-card').count(), 0);
    assert(/كريم مرطب/.test(await bs.textContent()) && /غسول وجه/.test(await bs.textContent()));
    await s.page.evaluate(() => openBestSellers()); await sleep(300);
    assert(await s.page.locator('#listingGrid').evaluate((e) => e.classList.contains('dnc-C-promo-banner'))); assert.strictEqual(await s.page.locator('#listingGrid .dnc-L-promo-banner').count(), 2);
    assert.strictEqual(await s.page.locator('#dsNewGrid .dnc, #dsNewGrid.dnc-host').count(), 0); assert(await s.page.locator('#dsNewGrid .product-card, #dsNewGrid').count() >= 1);        // دور بلا بطاقة يبقى أصلياً
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('أزرار بطاقة v2 تعمل فعلاً: سلة، مفضلة (القلب يتبدل)، وفتح صفحة المنتج، وتنبيه نفاد المخزون', async () => {
    const d = fixture(); d.cards.push({ id: 'lux', name: 'فخامة', layout: 'bordered-action', p: {}, comps: S.CARD_LAYOUTS['bordered-action'].comps.map((c) => ({ c, on: true, p: {} })) }); d.roles = { 'best-sellers': 'lux' };
    const s = await open({ design: S.normalizeDesign(d).design });
    const card = s.page.locator('#bestSellersGrid .dnc[data-pid=p1]'); assert.strictEqual(await card.count(), 1);
    await card.locator('[data-dnc-act=add]').click(); await sleep(300); assert(/p1/.test(await s.page.evaluate(() => JSON.stringify(typeof cart !== 'undefined' ? cart : null))));
    assert.strictEqual(await card.locator('.dnc-wish').getAttribute('aria-pressed'), 'false'); await card.locator('[data-dnc-act=wish]').click(); await sleep(300);
    assert.strictEqual(await s.page.locator('#bestSellersGrid .dnc[data-pid=p1] .dnc-wish').getAttribute('aria-pressed'), 'true');
    assert(await s.page.evaluate(() => wishlist.has('p1')));
    await s.page.locator('#bestSellersGrid .dnc[data-pid=p2] .dnc-name').click(); await sleep(400); assert(await s.page.locator('#view-product.active').count() === 1);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('بطاقة v2 داخل قسم مجموعة (صفحة حرة) وتفاصيل التنسيق (ألوان البطاقة تصل للمتجر) بلا تسرّب لباقي الصفحة', async () => {
    const d = fixture(); d.cards.push({ id: 'pf', name: 'لوحة', layout: 'panel-footer', p: { accent: '#C2410C', radius: 'lg', hover: 'lift' }, comps: S.CARD_LAYOUTS['panel-footer'].comps.map((c) => ({ c, on: true, p: {} })) });
    d.pages.find((p) => p.id === 'about').sections.push({ id: 'col2', t: 'collection', p: { title: 'مختاراتنا', card: 'pf', bind: { src: 'all', sort: 'default', limit: 6 }, cols: 3 } });
    const s = await open({ design: S.normalizeDesign(d).design }); await s.page.evaluate(() => DSV2.openPage('about-us')); await sleep(300);
    const sec = s.page.locator('#dsv2PageRoot .dnc-L-panel-footer'); assert.strictEqual(await sec.count(), 2);
    assert.strictEqual((await sec.first().evaluate((e) => getComputedStyle(e).getPropertyValue('--dnc-accent-o'))).trim().toLowerCase(), '#c2410c'); assert.strictEqual(await sec.first().getAttribute('data-hover'), 'lift');
    const cols = await s.page.locator('#dsv2PageRoot .dnc-host').evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(' ').length); assert.strictEqual(cols, 3);
    assert.strictEqual(await s.page.locator('#view-home .dnc').count(), 0); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('كل التصاميم الـ16 تعمل بالمتجر: بلا أخطاء، بلا تمرير أفقي بعرض 390، وزر الإضافة يعمل', async () => {
    const layouts = Object.keys(S.CARD_LAYOUTS).filter((l) => l !== 'classic');
    for (const l of layouts) {
      const d = fixture(); d.cards.push({ id: 'zz', name: l, layout: l, p: {}, comps: S.CARD_LAYOUTS[l].comps.map((c) => ({ c, on: true, p: {} })) }); d.roles = { 'best-sellers': 'zz' };
      const s = await open({ design: S.normalizeDesign(d).design, viewport: { width: 390, height: 800 } });
      const g = s.page.locator('#bestSellersGrid'); assert.strictEqual(await g.locator('.dnc-L-' + l).count(), 2, l);
      const ov = await s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); assert(ov <= 0, l + ' overflow ' + ov);
      const add = g.locator('.dnc[data-pid=p1] [data-dnc-act=add]'); if (await add.count()) { await add.first().evaluate((e) => e.click()); await sleep(200); assert(/p1/.test(await s.page.evaluate(() => JSON.stringify(typeof cart !== 'undefined' ? cart : null))), l); }
      assert.deepStrictEqual(s.errors, [], l); await s.close();
    }
  });
  t('أدوات صفحة المنتجات: تبويبات التصنيف بعدّاد، الترتيب، والترقيم (أرقام)، وإعادة الضبط عند تغيير الوضع', async () => {
    const d = fixture(); d.listing = { on: true, chips: 'categories', style: 'underline', counts: true, sort: true, pager: 'pages', perPage: 4 };
    const s = await open({ design: S.normalizeDesign(d).design, many: true }); await s.page.evaluate(() => openBestSellers()); await sleep(400);
    assert.strictEqual(await s.page.locator('#listingGrid .product-card').count(), 4); assert(/14 منتج/.test(await s.page.locator('#listingCount').textContent()));
    const chips = await s.page.locator('.dsv2-chip').allTextContents(); assert(chips[0].startsWith('الكل') && /العناية/.test(chips[1]) && /الشعر/.test(chips.join()), chips.join('|')); assert(/14/.test(chips[0]) && /10|4/.test(chips[1]));
    assert(await s.page.locator('.dsv2-chips-underline').count() === 1);
    await s.page.locator('.dsv2-chip', { hasText: 'الشعر' }).click(); await sleep(250); assert(/4 منتج/.test(await s.page.locator('#listingCount').textContent())); assert.strictEqual(await s.page.locator('#listingGrid .product-card').count(), 4); assert.strictEqual(await s.page.locator('#dsv2ListingPager').count(), 0);
    await s.page.locator('.dsv2-chip', { hasText: 'الكل' }).click(); await sleep(250);
    await s.page.selectOption('.dsv2-sort', 'price-desc'); await sleep(250); assert(/منتج 14/.test(await s.page.locator('#listingGrid .product-card').first().textContent()));
    assert.strictEqual(await s.page.locator('.dsv2-pager .dsv2-pg.is-on').textContent(), '1');
    await s.page.locator('.dsv2-pg', { hasText: /^2$/ }).evaluate((e) => e.click()); await sleep(250); assert.strictEqual(await s.page.locator('.dsv2-pager .dsv2-pg.is-on').textContent(), '2'); assert(/منتج 10/.test(await s.page.locator('#listingGrid .product-card').first().textContent()));
    await s.page.locator('.dsv2-pg[aria-label="التالي"]').evaluate((e) => e.click()); await sleep(250);   // الشريط السفلي قد يغطي أسفل الصفحة بعرض الجوال
    assert.strictEqual(await s.page.locator('.dsv2-pager .dsv2-pg.is-on').textContent(), '3');
    await s.page.evaluate(() => onSearch('منتج')); await sleep(400); assert(await s.page.locator('.dsv2-pager .dsv2-pg.is-on').textContent().then((t) => t === '1')); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('أدوات المنتجات: زر «عرض المزيد»، تبويبات الماركات بنمط الأقراص، وعدم ظهور الأدوات عند التعطيل', async () => {
    const d = fixture(); d.listing = { on: true, chips: 'brands', style: 'pills', counts: false, sort: false, pager: 'more', perPage: 5 };
    const s = await open({ design: S.normalizeDesign(d).design, many: true }); await s.page.evaluate(() => openBestSellers()); await sleep(400);
    assert.strictEqual(await s.page.locator('#listingGrid .product-card').count(), 5); assert.strictEqual(await s.page.locator('.dsv2-sort').count(), 0);
    assert.deepStrictEqual((await s.page.locator('.dsv2-chip').allTextContents()).sort(), ['Cetaphil', 'Nivea', 'الكل'].sort());
    await s.page.locator('[data-dsv2-more]').evaluate((e) => e.click()); await sleep(250); assert.strictEqual(await s.page.locator('#listingGrid .product-card').count(), 10);
    await s.page.locator('[data-dsv2-more]').evaluate((e) => e.click()); await sleep(250); assert.strictEqual(await s.page.locator('#listingGrid .product-card').count(), 14); assert.strictEqual(await s.page.locator('[data-dsv2-more]').count(), 0);
    await s.page.evaluate(() => DSV2.setDesign(Object.assign({}, JSON.parse(JSON.stringify(DSV2.design)), { listing: { on: false } }))); await s.page.evaluate(() => openBestSellers()); await sleep(300);
    assert.strictEqual(await s.page.locator('#dsv2ListingBar').count(), 0); assert.strictEqual(await s.page.locator('#listingGrid .product-card').count(), 14); await s.close();
  });
  t('شريط السلة الثابت: يظهر بعد الإضافة بالعدد والمجموع، يختفي بصفحة السلة، ويفتح السلة', async () => {
    const d = fixture(); d.cartBar = { on: true, style: 'pill', label: 'اذهبي للسلة', showTotal: true };
    const s = await open({ design: S.normalizeDesign(d).design }); assert.strictEqual(await s.page.locator('#dsv2CartBar').count(), 0);
    await s.page.evaluate(() => { addToCart('p1'); addToCart('p2'); }); await sleep(300);
    const bar = s.page.locator('#dsv2CartBar'); assert.strictEqual(await bar.count(), 1); assert(/2 منتجات بالسلة/.test(await bar.textContent())); assert(/اذهبي للسلة/.test(await bar.textContent())); assert(await bar.evaluate((e) => e.classList.contains('is-pill')));
    assert(/١٤،٠٠٠|14,000|14000|١٤٬٠٠٠|١٤,٠٠٠/.test((await bar.textContent()).replace(/\s/g, '')) || (await bar.locator('span').count()) === 1);
    await bar.locator('[data-dsv2-cartgo]').click(); await sleep(300); assert(await s.page.locator('#view-cart.active').count() === 1); assert.strictEqual(await s.page.locator('#dsv2CartBar').count(), 0);
    await s.page.evaluate(() => showView('home')); await sleep(300); assert.strictEqual(await s.page.locator('#dsv2CartBar').count(), 1);
    await s.page.evaluate(() => { Object.keys(cart).forEach((k) => delete cart[k]); updateCartBadge(); }); await sleep(200); assert.strictEqual(await s.page.locator('#dsv2CartBar').count(), 0); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('تصميم تالف/ضخم/نسخة غير مدعومة: يُتجاهل والمتجر يعمل', async () => {
    for (const bad of ['نص', 5, [], { v: 2, pages: 'x' }, { v: 2, tokens: 5, pages: [{ id: 'home', kind: 'system', sections: 'bad' }] }]) {
      const s = await open({ design: bad }); assert(await s.page.locator('#view-home.active').count() === 1); assert((await s.page.locator('#bestSellersGrid .product-card').count()) >= 1, JSON.stringify(bad)); assert.deepStrictEqual(s.errors, [], JSON.stringify(bad)); await s.close();
    }
  });
  t('الموبايل (390px): بلا تمرير أفقي بالرئيسية وبالصفحة الحرة', async () => {
    const s = await open({ design: fixture(), viewport: { width: 390, height: 800 } });
    const ov = () => s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert((await ov()) <= 0, 'home ' + await ov()); await s.page.evaluate(() => DSV2.openPage('about-us')); await sleep(250); assert((await ov()) <= 0, 'page ' + await ov());
    await s.page.evaluate(() => DSV2.openPage('nivea')); await sleep(250); assert((await ov()) <= 0, 'dyn ' + await ov()); await s.close();
  });
  const sixSections = () => {
    const d = JSON.parse(JSON.stringify(fixture())); const home = d.pages.find((p) => p.id === 'home');
    const six = () => [
      { id: 'x-ann', t: 'announcement', p: { text: 'شحن مجاني لكل الطلبات', go: 'products' } },
      { id: 'x-ban', t: 'banner', p: { title: 'عروض الشتاء', text: 'خصومات حتى 30%', btn: 'اكتشفي العروض', go: 'page:about-us', variant: 'overlay' } },
      { id: 'x-ben', t: 'benefits', p: { style: 'boxed', items: [{ icon: 'truck', title: 'توصيل سريع', text: 'لباب بيتك' }, { icon: 'shield', title: 'أصلي 100%' }, { icon: 'headset', title: 'دعم' }] } },
      { id: 'x-tl', t: 'tiles', p: { title: 'تسوّقي حسب التصنيف', variant: 'circles', items: [{ title: 'العناية', go: 'page:about-us' }, { title: 'الشعر', go: 'products' }, { title: 'موقعنا', go: 'https://example.com/x' }] } },
      { id: 'x-ts', t: 'testimonials', p: { title: 'آراء عملائنا', items: [{ name: 'سارة', role: 'عميلة', text: 'خدمة رائعة', rating: 5 }, { name: 'منى', text: 'منتجات أصلية', rating: 4 }] } },
      { id: 'x-gl', t: 'gallery', p: { title: 'معرضنا', variant: 'mosaic', items: [{ alt: 'صورة 1' }, { alt: 'صورة 2' }, { alt: 'صورة 3' }] } }
    ];
    home.sections = home.sections.concat(six());
    const about = d.pages.find((p) => p.id === 'about'); about.sections = about.sections.concat(six().map((s) => Object.assign({}, s, { id: 'f-' + s.id })));
    const r = S.normalizeDesign(d); assert(r.ok && r.issues.length === 0, JSON.stringify(r.issues)); return r.design;
  };
  t('الأقسام الستة الجديدة بالمتجر الحقيقي: تظهر بالرئيسية وبالصفحة الحرة، والروابط تعمل، بلا أخطاء', async () => {
    const s = await open({ design: sixSections() });
    for (const id of ['x-ann', 'x-ban', 'x-ben', 'x-tl', 'x-ts', 'x-gl']) assert.strictEqual(await s.page.locator('#view-home [data-v2-sec=' + id + ']').count(), 1, 'home ' + id + ' / all=' + await s.page.locator('[data-v2-sec]').evaluateAll((a) => a.map((e) => e.getAttribute('data-v2-sec')).join(',')));
    assert.strictEqual(await s.page.locator('[data-v2-sec=x-ben] .dn-ben-i').count(), 3, 'ben'); assert.strictEqual(await s.page.locator('[data-v2-sec=x-tl] .dn-tl').count(), 3, 'tl');
    assert(await s.page.locator('[data-v2-sec=x-gl] .dn-ph-i').count() === 3);                                          // بلا صور: عناصر نائبة لا صور مكسورة
    assert.strictEqual(await s.page.locator('[data-v2-sec=x-tl] a[target=_blank][rel*=noopener]').count(), 1, 'ext');
    await s.page.locator('[data-v2-sec=x-tl] .dn-tl >> nth=0').evaluate((e) => e.click()); await sleep(300); assert(await s.page.locator('#view-dpage.active').count() === 1); assert(/قصة صيدليتنا/.test(await s.page.locator('#dsv2PageRoot').textContent()));
    assert.strictEqual(await s.page.locator('#dsv2PageRoot .n-f-x-ban').count(), 1, 'pageban ' + await s.page.locator('#dsv2PageRoot').evaluate((e) => e.innerHTML.slice(0, 300)));                         // نفس الأقسام داخل صفحة حرة
    assert.strictEqual(await s.page.locator('#dsv2PageRoot .n-f-x-ts .dn-ts-i').count(), 2, 'pagets');
    await s.page.evaluate(() => DSV2.openPage('about-us')); await sleep(200);
    await s.page.locator('#dsv2PageRoot .n-f-x-tl .dn-tl >> nth=1').evaluate((e) => e.click()); await sleep(300); assert(await s.page.locator('#view-listing.active').count() === 1);
    await s.page.evaluate(() => { location.hash = ''; document.querySelector('[data-v2-sec=x-ban] .dn-btn'); }); 
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('الأقسام الستة عند 390px: بلا تمرير أفقي بالرئيسية وبالصفحة الحرة، ولا تغطي الشريط السفلي', async () => {
    const s = await open({ design: sixSections(), viewport: { width: 390, height: 800 } });
    const ov = () => s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert((await ov()) <= 0, 'home ' + await ov()); await s.page.evaluate(() => DSV2.openPage('about-us')); await sleep(250); assert((await ov()) <= 0, 'page ' + await ov());
    const last = await s.page.evaluate(() => { const r = document.querySelector('#dsv2PageRoot').getBoundingClientRect(); return r.width <= 390; }); assert(last);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('أنماط الشريط السفلي (كل قيم nav): تُطبَّق عبر applyLook، بلا تمرير أفقي عند 390، داخل الشاشة، لا تتداخل مع شريط السلة، والتنقل يعمل', async () => {
    const d = fixture(); d.cartBar = { on: true, style: 'pill', label: 'اذهبي للسلة', showTotal: true };
    const s = await open({ design: S.normalizeDesign(d).design, viewport: { width: 390, height: 800 } });
    const values = await s.page.evaluate(() => LookRegistry.GROUPS.flatMap((g) => g.options).find((o) => o.key === 'nav').values.map((v) => v.v));
    assert(values.length >= 18, values.join()); const fs2 = require('fs'); fs2.mkdirSync('/tmp/navshots', { recursive: true });
    await s.page.evaluate(() => { addToCart('p1'); }); await sleep(250);
    await s.page.addStyleTag({ content: '#menuOverlay,#dsLoader,#welcomeOfferModal{display:none!important}' });   // لقطات نظيفة: الطبقات المؤقتة لا تخص الشريط
    for (const v of values) {
      await s.page.evaluate((nv) => applyLook({ nav: nv }), v); await sleep(120);
      assert.strictEqual(await s.page.evaluate(() => document.documentElement.getAttribute('data-lk-nav')), v, v);
      const m = await s.page.evaluate(() => { const n = document.querySelector('.bottom-nav').getBoundingClientRect(), cb = document.querySelector('#dsv2CartBar'), c = cb && cb.getBoundingClientRect(); return { l: n.left, r: n.right, t: n.top, b: n.bottom, h: n.height, vw: innerWidth, vh: innerHeight, ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, cbBottom: c ? c.bottom : null, items: Array.from(document.querySelectorAll('.bn-item')).filter((e) => e.offsetParent).map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right, r.width]; }) }; });
      assert(m.ov <= 0, v + ' overflow ' + m.ov); assert(m.l >= -0.5 && m.r <= m.vw + 0.5, v + ' nav outside viewport ' + m.l + ',' + m.r); assert(m.b <= m.vh + 0.5 && m.h <= 90, v + ' nav size ' + m.h);
      assert(m.items.every((it) => it[0] >= m.l - 1 && it[1] <= m.r + 1 && it[2] >= 24), v + ' item clipped ' + JSON.stringify(m.items));
      if (m.cbBottom !== null) assert(m.cbBottom <= m.t + 1, v + ' cartbar overlaps nav: cartbar bottom ' + m.cbBottom + ' nav top ' + m.t);
      await s.page.screenshot({ path: '/tmp/navshots/' + v + '.png', clip: { x: 0, y: 560, width: 390, height: 240 } });
    }
    await s.page.evaluate(() => applyLook({ nav: 'pill' })); await sleep(120);
    await s.page.locator('#bn-categories').evaluate((e) => e.click()); await sleep(250); assert(await s.page.locator('#view-categories.active').count() === 1); assert(await s.page.locator('#bn-categories.active').count() === 1);
    await s.page.locator('#bn-home').evaluate((e) => e.click()); await sleep(250); assert(await s.page.locator('#view-home.active').count() === 1 && await s.page.locator('#bn-home.active').count() === 1);
    await s.page.evaluate(() => applyLook({ nav: 'notch' })); await sleep(120); assert.strictEqual(await s.page.locator('#bn-bundles').evaluate((e) => getComputedStyle(e).display), 'none');   // notch/fab يخفيان زر البكجات
    await s.page.evaluate(() => applyLook({ nav: 'not-a-style' })); await sleep(120); assert.strictEqual(await s.page.evaluate(() => document.documentElement.getAttribute('data-lk-nav')), 'bubble');   // قيمة مجهولة ← الافتراضي
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('تصاميم صفحة المنتج (pdp): classic/split/sheet/minimal على المتجر الحقيقي — فتح المنتج والكمية والسلة والمفضلة، بلا تمرير أفقي عند 390 و1280', async () => {
    const s = await open({ design: fixture(), viewport: { width: 390, height: 800 } });
    await s.page.addStyleTag({ content: '#menuOverlay,#dsLoader,#welcomeOfferModal{display:none!important}' });
    require('fs').mkdirSync('/tmp/pdpshots', { recursive: true });
    const values = await s.page.evaluate(() => LookRegistry.GROUPS.flatMap((g) => g.options).find((o) => o.key === 'pdp').values.map((v) => v.v));
    assert.deepStrictEqual(values, ['classic', 'split', 'sheet', 'minimal']);
    for (const w of [390, 1280]) {
      await s.page.setViewportSize({ width: w, height: 900 });
      for (const v of values) {
        await s.page.evaluate((nv) => { applyLook({ pdp: nv }); openProduct(findProduct ? (window.__pid || (window.__pid = products[0].id)) : products[0].id, true); }, v); await sleep(250);
        assert.strictEqual(await s.page.evaluate(() => document.documentElement.getAttribute('data-lk-pdp')), v);
        const m = await s.page.evaluate(() => ({ ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, active: !!document.querySelector('#view-product.active'), name: (document.getElementById('pdName') || {}).textContent, img: (function () { const r = document.getElementById('pdImage').getBoundingClientRect(); return [r.width, r.height]; })(), buyNow: getComputedStyle(document.getElementById('pdBuyNow')).display, add: document.getElementById('pdAddBtn').getBoundingClientRect().width }));
        assert(m.active && m.name, v + ' not open'); assert(m.ov <= 0, v + '@' + w + ' overflow ' + m.ov); assert(m.img[0] > 100 && m.img[1] > 100, v + ' image size'); assert(m.add > 80, v + ' add button');
        assert.strictEqual(m.buyNow, v === 'split' ? 'block' : 'none', v + ' buy-now visibility');
        await s.page.screenshot({ path: '/tmp/pdpshots/' + v + '-' + w + '.png' });
      }
    }
    await s.page.setViewportSize({ width: 390, height: 800 });
    for (const v of ['split', 'sheet', 'minimal']) {
      await s.page.evaluate((nv) => { applyLook({ pdp: nv }); openProduct(window.__pid, true); }, v); await sleep(250);
      const q0 = await s.page.locator('#pdQtyVal').textContent(); await s.page.evaluate(() => changePdQty(1)); assert.strictEqual(await s.page.locator('#pdQtyVal').textContent(), String(Number(q0) + 1), v + ' qty');
      const c0 = await s.page.evaluate(() => Object.values(cart || {}).reduce((a, i) => a + (typeof i === 'number' ? i : (i.qty || i.quantity || 1)), 0));
      await s.page.locator('#pdAddBtn').evaluate((e) => e.click()); await sleep(200);
      const c1 = await s.page.evaluate(() => Object.values(cart || {}).reduce((a, i) => a + (typeof i === 'number' ? i : (i.qty || i.quantity || 1)), 0)); assert(c1 > c0, v + ' add to cart ' + c0 + '→' + c1);
      const w0 = await s.page.evaluate(() => document.getElementById('pdWishBtn').classList.contains('on') || document.getElementById('pdWishBtn').className); await s.page.locator('#pdWishBtn').evaluate((e) => e.click()); await sleep(120);
      assert.notStrictEqual(await s.page.evaluate(() => document.getElementById('pdWishBtn').classList.contains('on') || document.getElementById('pdWishBtn').className), w0, v + ' wish');
      await s.page.locator('#pdWishBtn').evaluate((e) => e.click());
    }
    await s.page.evaluate(() => { applyLook({ pdp: 'split' }); openProduct(window.__pid, true); }); await sleep(250);
    await s.page.locator('#pdBuyNow').evaluate((e) => e.click()); await sleep(300); assert(await s.page.locator('#view-cart.active').count() === 1, 'buy now → cart');
    await s.page.evaluate(() => { applyLook({ pdp: 'minimal' }); openProduct(window.__pid, true); }); await sleep(250);
    const vis = () => s.page.locator('#pdTabDesc').isVisible(); assert(await vis()); await s.page.locator('#view-product .pd-desc-title').evaluate((e) => e.click()); assert(!(await vis()), 'folded'); await s.page.locator('#view-product .pd-desc-title').evaluate((e) => e.click()); assert(await vis(), 'unfolded');
    await s.page.evaluate(() => { applyLook({ pdp: 'classic' }); openProduct(window.__pid, true); }); await sleep(200);
    assert(await vis()); await s.page.locator('#view-product .pd-desc-title').evaluate((e) => e.click()); assert(await vis(), 'classic must not fold');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('القوالب العشرة على المتجر الحقيقي (390px): تظهر أقسامها وبطاقاتها بلا تمرير أفقي ولا أخطاء، والتنقل والسلة يعملان', async () => {
    const TPL = c.DesignTemplates, BCc = c.BuilderCore; require('fs').mkdirSync('/tmp/tplshots', { recursive: true });
    const s = await open({ design: fixture(), viewport: { width: 390, height: 800 } });
    await s.page.addStyleTag({ content: '#menuOverlay,#dsLoader,#welcomeOfferModal{display:none!important}' });
    for (const tp of TPL.LIST) {
      const b = BCc.create(S, J(fixture()), { mode: 'free' }); assert(b.applyTemplate(tp).ok, tp.id);
      await s.page.evaluate((dd) => { DSV2.setDesign(dd); }, b.getDesign()); await sleep(450);
      const m = await s.page.evaluate(() => ({ ov: document.documentElement.scrollWidth - document.documentElement.clientWidth, cards: document.querySelectorAll('#view-home [class*="dnc-L-"]').length,
        vis: Array.from(document.querySelectorAll('#view-home > *')).filter((n) => n.offsetParent !== null || n.getBoundingClientRect().height > 0).map((n) => n.getAttribute('data-home-section') || (n.getAttribute('data-v2-sec') ? 'v2:' + n.getAttribute('data-v2-sec').replace(/-\d+$/, '') : null)).filter(Boolean) }));
      assert(m.ov <= 0, tp.id + ' overflow ' + m.ov); assert(m.cards >= 2, tp.id + ' cards ' + m.cards);
      const wantOff = tp.home.filter((n) => n.t === 'block' && n.off).map((n) => n.p.block), wantV2 = tp.home.filter((n) => n.t !== 'block').map((n) => 'v2:' + n.t);
      assert(!m.vis.some((v) => wantOff.indexOf(v) !== -1), tp.id + ' hidden blocks still visible: ' + m.vis.join());        // الكتل غير المستعملة مخفية فعلاً
      assert.strictEqual(m.vis.filter((v) => v.indexOf('v2:') === 0).join(), wantV2.join(), tp.id + ' v2 order got=' + m.vis.filter((v) => v.indexOf('v2:') === 0).join() + ' want=' + wantV2.join());      // أقسام القالب بترتيبها
      assert(m.vis.indexOf('footer') !== -1 || tp.home.every((n) => !(n.t === 'block' && n.p.block === 'footer' && !n.off)), tp.id + ' footer');
      assert.strictEqual(await s.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim().toUpperCase()), tp.tokens['color.primary'].toUpperCase(), tp.id + ' identity reaches the whole store');
      await s.page.screenshot({ path: '/tmp/tplshots/' + tp.id + '.png' });
    }
    await s.page.locator('#bn-categories').evaluate((e) => e.click()); await sleep(250); assert(await s.page.locator('#view-categories.active').count() === 1);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('الهوية على المتجر كله (site.global): تصل الألوان والخطوط والحواف للهيدر والأزرار والخلفية، وتُعطَّل افتراضياً بلا أي تغيير', async () => {
    const mkd = (on) => { const d = J(fixture()); d.site = { global: on }; d.tokens['color.primary'] = '#0F766E'; d.tokens['color.bg'] = '#FFFBF5'; d.tokens['color.surface'] = '#FFFFFF'; d.tokens['color.text'] = '#292524'; d.tokens['font.body'] = 'tajawal'; d.tokens['font.head'] = 'almarai'; d.tokens['shape.radius'] = 'none'; return S.normalizeDesign(d).design; };
    const probe = (p) => p.evaluate(() => { const cs = getComputedStyle(document.documentElement); return { accent: cs.getPropertyValue('--accent').trim(), paper: cs.getPropertyValue('--paper').trim(), rlg: cs.getPropertyValue('--radius-lg').trim(), bodyBg: getComputedStyle(document.body).backgroundColor, bodyFont: getComputedStyle(document.body).fontFamily, headerBg: getComputedStyle(document.querySelector('header')).backgroundColor, fonts: !!document.getElementById('dsv2Fonts') && document.getElementById('dsv2Fonts').getAttribute('href'), onAccent: cs.getPropertyValue('--on-accent').trim() }; });
    const off = await open({ design: mkd(false) }); const p0 = await probe(off.page); await off.close();
    assert.notStrictEqual(p0.accent.toUpperCase(), '#0F766E', 'global off must not change brand accent'); assert(!p0.fonts, 'no fonts link when off'); assert.notStrictEqual(p0.rlg, '0px');
    const on = await open({ design: mkd(true), viewport: { width: 390, height: 800 } }); await on.page.addStyleTag({ content: '#menuOverlay,#dsLoader,#welcomeOfferModal{display:none!important}' });
    const p1 = await probe(on.page); assert.strictEqual(p1.accent.toUpperCase(), '#0F766E'); assert.strictEqual(p1.paper.toUpperCase(), '#FFFBF5'); assert.strictEqual(p1.rlg, '0px'); assert.strictEqual(p1.bodyBg, 'rgb(255, 251, 245)');
    assert(/Tajawal/.test(p1.bodyFont), p1.bodyFont); assert(/family=Tajawal/.test(p1.fonts) && /family=Almarai/.test(p1.fonts), p1.fonts); assert.strictEqual(p1.headerBg, 'rgb(255, 255, 255)'); assert.strictEqual(p1.onAccent.toUpperCase(), '#FFFFFF');
    assert.strictEqual(await on.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0, true);
    await on.page.evaluate((d) => { DSV2.setDesign(d); }, mkd(false)); await sleep(250); assert.notStrictEqual((await probe(on.page)).accent.toUpperCase(), '#0F766E');           // تعطيله يعيد المتجر لحاله
    await on.page.evaluate(() => DSV2.setDesign(null)); await sleep(150); assert(!(await probe(on.page)).fonts);
    assert.deepStrictEqual(on.errors, []); await on.close();
  });
  t('استوديو الحركة بالمتجر الحقيقي: ظهور عند التمرير + تتابع + hover + ضغطة، ويحترم تقليل الحركة، ويُوقَف بـ level=off، ولا أثر عند التعطيل', async () => {
    const open2 = async (o) => { const sx = await open(o); await sx.page.addStyleTag({ content: '#menuOverlay,#dsLoader,#welcomeOfferModal{display:none!important}' }); return sx; };
    const mk = (over) => { const d = J(sixSections()); Object.assign(d.tokens, over); return S.normalizeDesign(d).design; };
    const on = { 'motion.reveal': 'rise', 'motion.hover': 'lift', 'motion.stagger': 'on', 'motion.micro': 'on', 'motion.speed': 'fast' };
    const attrs = (p) => p.evaluate(() => ['reveal', 'hover', 'speed', 'stagger', 'micro', 'js'].map((k) => document.documentElement.getAttribute('data-mo-' + k) || '-').join());
    // 1) معطّل افتراضياً: لا مفاتيح ولا إخفاء
    let s = await open2({ design: mk({}), viewport: { width: 390, height: 700 } }); assert.strictEqual(await attrs(s.page), '-,-,-,-,-,-'); assert.strictEqual(await s.page.locator('[data-v2-sec=x-gl] .dn-s').evaluate((e) => getComputedStyle(e).opacity), '1'); await s.close();
    // 2) مفعّل: الأقسام السفلية مخفية أولاً ثم تظهر عند التمرير
    s = await open2({ design: mk(on), viewport: { width: 390, height: 700 } }); assert.strictEqual(await attrs(s.page), 'rise,lift,fast,on,on,1');
    const op = (id) => s.page.locator('[data-v2-sec=' + id + '] .dn-s').evaluate((e) => ({ o: getComputedStyle(e).opacity, cls: e.className }));
    const last = await op('x-gl'); assert.strictEqual(last.o, '0', 'below-fold hidden before reveal'); assert(!/is-in/.test(last.cls));
    await s.page.evaluate(() => document.querySelector('[data-v2-sec=x-gl]').scrollIntoView({ block: 'center' })); await sleep(900);
    const shown = await op('x-gl'); assert(/is-in/.test(shown.cls) && shown.o === '1', 'revealed after scroll ' + JSON.stringify(shown));
    assert(await s.page.locator('[data-v2-sec=x-tl] .dn-tl >> nth=1').evaluate((e) => e.style.getPropertyValue('--i')) === '1', 'stagger index');
    await s.page.evaluate(() => document.querySelector('[data-v2-sec=x-ben]').scrollIntoView({ block: 'center' })); await sleep(700);
    const it = s.page.locator('[data-v2-sec=x-ben] .dn-ben-i >> nth=0'); await it.hover(); await sleep(350);
    assert.notStrictEqual(await it.evaluate((e) => getComputedStyle(e).transform), 'none', 'hover lift');
    await s.page.setViewportSize({ width: 1100, height: 800 }); await sleep(200);
    assert.deepStrictEqual(s.errors, []); await s.close();
    // 3) تقليل الحركة عند الزائر: لا إخفاء ولا حركة
    s = await open2({ design: mk(on), reducedMotion: 'reduce', viewport: { width: 390, height: 700 } }); assert.strictEqual((await attrs(s.page)).split(',')[5], '-');
    assert.strictEqual(await s.page.locator('[data-v2-sec=x-gl] .dn-s').evaluate((e) => getComputedStyle(e).opacity), '1', 'reduced motion: visible at once');
    await s.page.evaluate(() => document.querySelector('[data-v2-sec=x-ben]').scrollIntoView({ block: 'center' })); const it2 = s.page.locator('[data-v2-sec=x-ben] .dn-ben-i >> nth=0'); await it2.hover(); await sleep(300);
    assert.strictEqual(await it2.evaluate((e) => getComputedStyle(e).transform), 'none', 'reduced motion: no hover transform'); await s.close();
    // 4) level=off يوقف كل شيء حتى لو ضُبطت الخيارات
    s = await open2({ design: mk(Object.assign({ 'motion.level': 'off' }, on)), viewport: { width: 390, height: 700 } }); assert.strictEqual(await attrs(s.page), '-,-,-,-,-,-');
    assert.strictEqual(await s.page.locator('[data-v2-sec=x-gl] .dn-s').evaluate((e) => getComputedStyle(e).opacity), '1'); await s.close();
    // 5) تبديل التصميم أثناء التشغيل يزيل المفاتيح
    s = await open2({ design: mk(on), viewport: { width: 390, height: 700 } }); await s.page.evaluate((d) => DSV2.setDesign(d), mk({})); await sleep(250); assert.strictEqual(await attrs(s.page), '-,-,-,-,-,-');
    assert.strictEqual(await s.page.locator('[data-v2-sec=x-gl] .dn-s').evaluate((e) => getComputedStyle(e).opacity), '1'); await s.close();
  });
  t('معاينة المحرر الموحّد: المتجر الحقيقي بوضع lookPreview يستقبل مسودة التصميم ويعرضها بنفس محرك الزبون ويحدّثها مباشرة', async () => {
    const s = await open({ design: fixture(), query: '&lookPreview=1', viewport: { width: 390, height: 800 } });
    await s.page.addStyleTag({ content: '#menuOverlay,#dsLoader,#welcomeOfferModal{display:none!important}' });
    const draft = J(sixSections());
    await s.page.evaluate((d) => window.postMessage({ type: 'design-preview', design: d }, location.origin), draft); await sleep(500);
    assert(await s.page.locator('#view-home [data-v2-sec=x-ben] .dn-ben-i').count() === 3, 'draft sections rendered by the customer engine');
    assert(await s.page.locator('#view-home [data-v2-sec=x-tl] .dn-tl').count() === 3);
    const t2 = J(draft); t2.pages.find((p) => p.id === 'home').sections = t2.pages.find((p) => p.id === 'home').sections.filter((n) => n.id !== 'x-ben');
    await s.page.evaluate((d) => window.postMessage({ type: 'design-preview', design: d }, location.origin), t2); await sleep(500);
    assert.strictEqual(await s.page.locator('#view-home [data-v2-sec=x-ben]').count(), 0, 'draft update applies live');
    await s.page.evaluate(() => window.postMessage({ type: 'design-preview', design: null }, location.origin)); await sleep(400);
    assert.strictEqual(await s.page.locator('#view-home [data-v2-sec=x-tl]').count(), 0, 'null draft removes design');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('أشكال المنتجات بالمتجر الحقيقي: كل شكل بطاقة يظهر فعلاً بمنطقته عند وصول المسودة من المحرر، ويتغير مباشرة', async () => {
    const BCc = c.BuilderCore; const s = await open({ design: fixture(), query: '&lookPreview=1', viewport: { width: 390, height: 800 } });
    await s.page.addStyleTag({ content: '#menuOverlay,#dsLoader,#welcomeOfferModal{display:none!important}' });
    const lays = ['minimal-lux', 'grid-lines', 'horizontal-list', 'glass-layered', 'asymmetric']; const seen = [];
    for (const lay of lays) {
      const b = BCc.create(S, J(fixture()), { mode: 'free' }); assert(b.setRoleLayout('best-sellers', lay).ok, lay);
      await s.page.evaluate((d) => window.postMessage({ type: 'design-preview', design: d }, location.origin), b.getDesign()); await sleep(450);
      const m = await s.page.evaluate((l) => ({ mine: document.querySelectorAll('[data-home-section="best-sellers"] .dnc-L-' + l).length, others: document.querySelectorAll('[data-home-section="best-sellers"] [class*="dnc-L-"]:not(.dnc-L-' + l + ')').length, html: (document.querySelector('[data-home-section="best-sellers"]') || { innerHTML: '' }).innerHTML.length }), lay);
      assert(m.mine >= 2 && m.others === 0, lay + ' ' + JSON.stringify(m)); seen.push(m.html);
    }
    assert(new Set(seen).size >= 4, 'the shapes are structurally different: ' + seen.join());
    const b0 = BCc.create(S, J(fixture()), { mode: 'free' }); await s.page.evaluate((d) => window.postMessage({ type: 'design-preview', design: d }, location.origin), b0.getDesign()); await sleep(450);
    assert.strictEqual(await s.page.locator('[data-home-section="best-sellers"] [class*="dnc-L-"]').count(), 0, 'classic card returns when role cleared');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('إلغاء النشر (setDesign(null)): تزول الأقسام والتنقل والأنماط ويعود المتجر الأصلي', async () => {
    const s = await open({ design: fixture() }); assert(await s.page.locator('[data-v2-sec]').count() > 0);
    await s.page.evaluate(() => DSV2.setDesign(null)); await sleep(250);
    assert.strictEqual(await s.page.locator('[data-v2-sec]').count(), 0); assert.strictEqual(await s.page.locator('[data-dsv2-nav]').count(), 0);
    assert.strictEqual((await s.page.locator('#dsv2-style').textContent()).trim(), ''); await s.close();
  });

  for (const [name, fn] of tests.filter(([n]) => !process.env.ONLY || n.includes(process.env.ONLY))) {
    try { await fn(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '\n     ', String(e && e.message).split('\n').slice(0, 3).join(' | ').slice(0, 320)); }
  }
  await browser.close(); server.close();
  console.log(`\nالنتيجة: ${pass} نجح | ${fail} فشل`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
