/* run-retain-tests.cjs — اختبارات المرحلة 5 (الاحتفاظ بالزبائن) على المتجر الحقيقي داخل Chromium:
   مركز الحساب، تفضيلات الخصوصية (تُطبَّق فعلاً وتمسح)، توفّر ما طُلب إشعاره، عروض فعلية، تذكير السلة الاختياري،
   مشاركة السلة/البكج برابط مُتحقَّق، إعادة الطلب بالمخزون، وبطاقة الطلب. */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
if (!pw || !fs.existsSync(pw.chromium.executablePath())) { console.log('(تخطّي اختبارات الاحتفاظ: Playwright/Chromium غير متوفر)\n\nالنتيجة: 0 نجح | 0 فشل'); process.exit(0); }
const ROOT = __dirname, MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = [path.join(ROOT, u), path.join(ROOT, 'public', u)].find((c) => c.startsWith(ROOT) && fs.existsSync(c) && fs.statSync(c).isFile());
  if (!f) { res.writeHead(404); return res.end('nf'); }
  let body = fs.readFileSync(f); if (path.basename(f) === 'app-config.js') body = Buffer.from(body.toString('utf8').replace('SPLASH_MIN_MS: 3500', 'SPLASH_MIN_MS: 0'));
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(body);
});
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const PRODUCTS = [
  { id: 'p1', name: 'كريم مرطب', price: 5000, oldPrice: 7000, brand: 'Nivea', category: 'c1', inStock: true, stockQuantity: 20, imageUrl: 'https://img.test/a.png' },
  { id: 'p2', name: 'غسول وجه', price: 9000, brand: 'Cetaphil', category: 'c1', inStock: true, stockQuantity: 3, imageUrl: 'https://img.test/b.png' },
  { id: 'p3', name: 'منتج نافد', price: 3000, brand: 'Nivea', category: 'c1', inStock: false, stockQuantity: 0, imageUrl: 'https://img.test/c.png' },
  { id: 'p4', name: 'منتج محدود', price: 2000, brand: 'X', category: 'c2', inStock: true, stockQuantity: 2, imageUrl: 'https://img.test/d.png' },
  { id: 'p5', name: 'شامبو بخصم', price: 4000, oldPrice: 6000, brand: 'Nivea', category: 'c1', inStock: true, stockQuantity: 9, imageUrl: 'https://img.test/e.png' },
  { id: 'p6', name: 'منتج عاد للتوفر', price: 3500, brand: 'Y', category: 'c2', inStock: true, stockQuantity: 5, imageUrl: 'https://img.test/f.png' }
];
const BUNDLES = [{ id: 'bu1', title: 'بكج العناية', price: 12000, oldPrice: 14000, productIds: ['p1', 'p2'], active: true }];
const FIREBASE_STUB = "(function(){var a=new Proxy({},{get:function(t,k){if(k==='currentUser')return null;if(k==='onAuthStateChanged')return function(cb){setTimeout(function(){cb(null)},0);return function(){}};return function(){return Promise.resolve({user:null})}}});window.firebase={initializeApp:function(){},auth:Object.assign(function(){return a},{GoogleAuthProvider:function(){}}),apps:[]};})();";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
  async function open(o) {
    o = o || {}; const ctx = await browser.newContext({ viewport: o.viewport || { width: 420, height: 900 }, locale: 'ar', hasTouch: !!o.touch }), page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)); });
    await page.route('https://www.gstatic.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FIREBASE_STUB }));
    await page.route('https://img.test/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
    await page.route(/\/api\//, (r) => {
      const u = r.request().url(), j = (x) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(x) });
      if (/api\/storefront/.test(u)) return j({ pharmacy: { name: 'صيدلية الاختبار', primaryColor: '#445566', freeDeliveryThreshold: 0 }, categories: [{ id: 'c1', label: 'العناية', order: 1 }, { id: 'c2', label: 'متنوع', order: 2 }], bundles: BUNDLES, notifications: [] });
      if (/api\/catalog/.test(u)) return j(o.products || PRODUCTS); return j({});
    });
    await page.addInitScript(([keep, seed]) => { try { if (!keep) { localStorage.clear(); sessionStorage.clear(); } if (seed && !sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); Object.keys(seed).forEach((k) => localStorage.setItem('saas_cottanpharmacy_' + k, JSON.stringify(seed[k]))); } } catch (e) { /* لا شيء */ } }, [!!o.keepStorage, o.seed || null]);
    await page.goto(base + (o.url || '/index.html?pharmacy=cottanpharmacy'));
    const n = (o.products || PRODUCTS).length;
    await page.waitForFunction((k) => typeof products !== 'undefined' && products.length === k && window.DSV2 && window.Motion && window.Retain && window.CartUI, n, { timeout: 8000 });
    await page.waitForFunction(() => document.documentElement.classList.contains('ds-ready'), null, { timeout: 9000 }); await sleep(600);
    await page.addStyleTag({ content: '#welcomeOfferModal{display:none!important}' });
    return { ctx, page, errors, close: () => ctx.close() };
  }
  const ls = (p, k, v) => p.evaluate(([k, v]) => localStorage.setItem(getStorageKey(k), JSON.stringify(v)), [k, v]);
  const lg = (p, k) => p.evaluate((k) => JSON.parse(localStorage.getItem(getStorageKey(k)) || 'null'), k);

  t('مركز الحساب: عدّادات حقيقية (طلبات/مفضلة/مشاهدات)، إعادة آخر طلب، وافتراضيات الخصوصية (سجل وتخصيص مفعّلان، تذكير السلة مُعطّل)', async () => {
    const s = await open(); await s.page.evaluate(() => { myOrders.length = 0; myOrders.push({ id: 'o1', total: 5000, status: 'تم التسليم بنجاح ✅', items: [{ id: 'p1', name: 'كريم مرطب', quantity: 1, unitPrice: 5000 }] }); toggleWishlist('p2'); Shop.viewed('p1'); showView('account'); }); await s.page.waitForSelector('#rtHub');
    const tiles = (await s.page.locator('#rtHub .rt-tiles b').allInnerTexts()).map((x) => x.trim()); assert.deepStrictEqual(tiles, ['1', '1', '1']); assert(/آخر طلب #o1/.test(await s.page.locator('#rtHub .rt-last').innerText()));
    const sw = await s.page.locator('#rtHub input[data-rt="pref"]').evaluateAll((els) => els.map((e) => e.getAttribute('data-k') + ':' + e.checked)); assert.deepStrictEqual(sw, ['history:true', 'personalize:true', 'cartReminder:false']);
    await s.page.locator('#rtHub [data-rt="orders"]').click(); await sleep(300); assert.strictEqual(await s.page.evaluate(() => currentView), 'orders'); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('الخصوصية: إيقاف السجل يمسحه ويمنع التسجيل ويخفي «شاهدتها مؤخراً»، وإيقاف التخصيص يخفي الاقتراحات، ومسح التصفح لا يمسح المفضلة', async () => {
    const s = await open(); await s.page.evaluate(() => { toggleWishlist('p2'); openProduct('p1', true); goBackFromProduct(); showView('home'); }); await s.page.waitForSelector('#smRecsHome', { timeout: 4000 }); assert((await lg(s.page, 'sh_viewed')).length >= 1);
    await s.page.evaluate(() => Retain.setPref('history', false)); await sleep(300); assert.deepStrictEqual(await lg(s.page, 'sh_viewed'), []); await s.page.evaluate(() => { openProduct('p5', true); goBackFromProduct(); }); assert.deepStrictEqual(await lg(s.page, 'sh_viewed'), [], 'لا تسجيل بعد الإيقاف');
    assert.strictEqual(await s.page.locator('[id^="shRecent-"]').count(), 0);
    await s.page.evaluate(() => { Retain.setPref('history', true); Retain.setPref('personalize', false); showView('home'); }); await sleep(700); assert.strictEqual(await s.page.locator('#smRecsHome').count(), 0, 'اقتراحات مخصّصة مُوقفة'); assert.strictEqual(await s.page.locator('#rtOffers').count(), 0);
    await s.page.evaluate(() => { Retain.setPref('personalize', true); Shop.viewed('p1'); onSearch('كريم'); Shop.compare.toggle('p1'); }); await s.page.evaluate(() => Retain.clearBrowsing()); await sleep(300);
    assert.deepStrictEqual(await lg(s.page, 'sh_viewed'), []); assert.deepStrictEqual(await lg(s.page, 'sh_searches'), []); assert.deepStrictEqual(await lg(s.page, 'sh_compare'), []); assert(await s.page.evaluate(() => wishlist.has('p2')), 'المفضلة تبقى'); await s.close();
  });
  t('توفّر ما طُلب إشعاره: يظهر فقط للمنتج المتوفر فعلاً، الإضافة تزيل الاشتراك، والإخفاء يبقى بعد التحديث', async () => {
    const s = await open({ keepStorage: true }); await ls(s.page, 'sm_stock_subs', { p6: 1, p3: 1 }); await s.page.evaluate(() => showView('categories')); await s.page.evaluate(() => showView('home')); await s.page.waitForSelector('#rtAlerts', { timeout: 4000 });
    const txt = await s.page.locator('#rtAlerts').innerText(); assert(/منتج عاد للتوفر/.test(txt) && !/منتج نافد/.test(txt), txt);
    await s.page.locator('#rtAlerts [data-rt="ialert-hide"]').click(); await sleep(300); assert.strictEqual(await s.page.locator('#rtAlerts').count(), 0); await s.page.reload(); await s.page.waitForFunction(() => window.Retain && products.length === 6); await sleep(900); assert.strictEqual(await s.page.locator('#rtAlerts').count(), 0, 'الإخفاء يدوم');
    await ls(s.page, 'rt_stock_seen', {}); await s.page.evaluate(() => { showView('categories'); showView('home'); }); await s.page.waitForSelector('#rtAlerts'); await s.page.locator('#rtAlerts [data-rt="ialert-add"]').click(); await sleep(400);
    assert.strictEqual(await s.page.evaluate(() => cart.p6), 1); assert.strictEqual(await s.page.locator('#rtAlerts').count(), 0); assert.strictEqual((await lg(s.page, 'sm_stock_subs')).p6, undefined); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('عروض على ما يهمّك: خصم موجود بالبيانات فقط وعلى ماركات/أقسام اهتمامك، وبلا اهتمامات لا يظهر شيء مزيّف', async () => {
    const s = await open(); await s.page.evaluate(() => showView('home')); await sleep(600); assert.strictEqual(await s.page.locator('#rtOffers').count(), 0, 'بلا إشارات');
    await s.page.evaluate(() => { openProduct('p3', true); goBackFromProduct(); showView('home'); }); await s.page.waitForSelector('#rtOffers .product-card', { timeout: 4000 });
    const names = await s.page.locator('#rtOffers .product-card').allInnerTexts(); assert(names.some((x) => /شامبو بخصم/.test(x)) && !names.some((x) => /منتج محدود/.test(x)), names.join('|')); assert.deepStrictEqual(await s.page.evaluate(() => Retain.offers(6).every((p) => p.oldPrice > p.price || p.isSpecialOffer)), true); await s.close();
  });
  t('تذكير السلة: اختياري (مُعطّل افتراضياً)، يظهر داخل المتجر فقط بعد غياب ≥ 30 دقيقة وبسلة غير فارغة، ويُغلق، ولا يظهر لعودة سريعة أو لسلة فارغة أو عند التعطيل', async () => {
    const base0 = { rt_prefs: { cartReminder: true }, cart: { p1: 1 } };
    const s = await open({ seed: Object.assign({ rt_cart_ts: Date.now() - 2 * 3600 * 1000 }, base0) }); await s.page.waitForSelector('#rtCartNote', { timeout: 5000 }); const t1 = await s.page.locator('#rtCartNote').innerText();
    assert(/لديكِ سلة لم تكتمل/.test(t1) && /1 منتج/.test(t1) && !/متبقي|ينفد|عجّل|ثوانٍ/.test(t1), 'بلا ضغط مصطنع: ' + t1);
    await s.page.locator('#rtCartNote [data-rt="resume"]').click(); await sleep(400); assert.strictEqual(await s.page.locator('#rtCartNote').count(), 0); assert(await s.page.locator('#coDrawer.on').count() === 1); assert.deepStrictEqual(s.errors, []); await s.close();
    const q = await open({ seed: Object.assign({ rt_cart_ts: Date.now() - 5 * 60 * 1000 }, base0) }); await sleep(2200); assert.strictEqual(await q.page.locator('#rtCartNote').count(), 0, 'عودة سريعة'); await q.close();
    const e = await open({ seed: { rt_prefs: { cartReminder: true }, rt_cart_ts: Date.now() - 5 * 3600 * 1000 } }); await sleep(2200); assert.strictEqual(await e.page.locator('#rtCartNote').count(), 0, 'سلة فارغة'); await e.close();
    const d = await open({ seed: { cart: { p1: 1 }, rt_cart_ts: Date.now() - 5 * 3600 * 1000 } }); await sleep(2200); assert.strictEqual(await d.page.locator('#rtCartNote').count(), 0, 'التفضيل مُعطّل افتراضياً'); await d.close();
  });
  t('مشاركة السلة: رابط #share بمعرّفات وكميات فقط، ويُعرض للمستلم للمراجعة قبل الإضافة مع تمييز غير المتوفر، ويتجاهل المدخلات الخبيثة', async () => {
    const s = await open(); await s.page.evaluate(() => { window.__shared = null; navigator.share = async (d) => { window.__shared = d; }; addToCart('p1'); addToCart('p1'); addToCart('p2', true, 1); }); await s.page.evaluate(() => Retain.share.cart()); await sleep(200);
    const shared = await s.page.evaluate(() => window.__shared); assert(shared && /#share=p1%3A2%2Cp2%3A1$/.test(shared.url), JSON.stringify(shared));
    const r = await open({ url: '/index.html?pharmacy=cottanpharmacy#share=' + encodeURIComponent('p1:2,p3:1,zzz:1,<script>:3,p2:99,' + 'a'.repeat(60) + ':1') }); await r.page.waitForSelector('#rtShareSheet', { timeout: 5000 });
    const body = await r.page.locator('#rtShareSheet').innerText(); assert(/كريم مرطب/.test(body) && /منتج نافد/.test(body) && /غير متوفر/.test(body) && /منتج غير موجود/.test(body) && !/script/.test(body), body);
    assert.strictEqual(await r.page.evaluate(() => location.hash), '', 'يُمسح الهاش بعد الفتح'); await r.page.locator('#rtShareSheet [data-rt="addall"]').click(); await sleep(700);
    const c = await r.page.evaluate(() => JSON.parse(JSON.stringify(cart))); assert.strictEqual(c.p1, 2); assert.strictEqual(c.p3, undefined); assert.strictEqual(c.p2, 10, 'الكمية مقيّدة بحد 10 للمشاركة'); assert(await r.page.locator('#coDrawer.on').count() === 1);
    assert.deepStrictEqual(r.errors, []); await r.close(); await s.close();
  });
  t('مشاركة بكج المتجر: زر بتفاصيل البكج يولّد رابط bundle_ID، ويُستقبل بالسلة كبكج', async () => {
    const s = await open(); await s.page.evaluate(() => { window.__shared = null; navigator.share = async (d) => { window.__shared = d; }; openBundleDetail('bu1'); }); await s.page.waitForSelector('#rtBundleShare', { timeout: 3000 }); await s.page.locator('#rtBundleShare').click(); await sleep(200);
    const url = await s.page.evaluate(() => window.__shared && window.__shared.url); assert(/#share=bundle_bu1%3A1$/.test(url), url);
    const r = await open({ url: '/index.html?pharmacy=cottanpharmacy#share=bundle_bu1%3A1' }); await r.page.waitForSelector('#rtShareSheet'); assert(/بكج العناية/.test(await r.page.locator('#rtShareSheet').innerText())); await r.page.locator('#rtShareSheet [data-rt="addall"]').click(); await sleep(500); assert.strictEqual(await r.page.evaluate(() => cart.bundle_bu1), 1); await r.close(); await s.close();
  });
  t('إعادة الطلب: تلتزم بالمخزون الحالي وتذكر غير المتوفر بالاسم، وإعادة منتج واحد تعمل، والملغي بلا خط زمني', async () => {
    const s = await open(); await s.page.evaluate(() => { myOrders.length = 0; myOrders.push({ id: 'o9', date: 'اليوم', address: 'x', total: 20000, status: 'تم التسليم بنجاح ✅', items: [{ id: 'p1', name: 'كريم مرطب', quantity: 2, unitPrice: 5000 }, { id: 'p3', name: 'منتج نافد', quantity: 1, unitPrice: 3000 }, { id: 'p4', name: 'منتج محدود', quantity: 5, unitPrice: 2000 }] }, { id: 'o8', date: 'اليوم', address: 'x', total: 3000, status: 'طلب ملغي من قبل الزبون ❌', items: [{ id: 'p5', name: 'شامبو', quantity: 1, unitPrice: 3000 }] }); showView('orders'); }); await sleep(500);
    assert.strictEqual(await s.page.locator('#order-card-o9 .order-tracker-timeline').count(), 1); assert.strictEqual(await s.page.locator('#order-card-o8 .order-tracker-timeline').count(), 0); assert(/تم إلغاء هذا الطلب/.test(await s.page.locator('#order-card-o8').innerText()));
    await s.page.locator('#order-card-o9 .rt-again').nth(0).click(); await sleep(300); assert.strictEqual(await s.page.evaluate(() => cart.p1), 2);
    await s.page.evaluate(() => { for (const k in cart) delete cart[k]; }); await s.page.locator('#order-card-o9 .btn-reorder', { hasText: 'أعد الطلب' }).click(); await sleep(500);
    const c = await s.page.evaluate(() => JSON.parse(JSON.stringify(cart))); assert.deepStrictEqual(c, { p1: 2, p4: 2 }, 'p4 مقيّد بالمخزون 2 ، p3 نافد مستبعد'); assert.strictEqual(await s.page.evaluate(() => currentView), 'cart');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('رابط التتبّع من بطاقة الطلب: يُنسخ رابط #order، ويفتح «طلباتي» ويبرز الطلب', async () => {
    const s = await open(); await s.page.evaluate(() => { window.__clip = ''; navigator.clipboard.writeText = async (x) => { window.__clip = x; }; myOrders.length = 0; myOrders.push({ id: 'o7', date: 'اليوم', address: 'x', total: 3000, status: 'قيد المعالجة والتجهيز 🚚', items: [{ id: 'p5', name: 'شامبو', quantity: 1, unitPrice: 3000 }] }); showView('orders'); }); await sleep(400);
    await s.page.locator('#order-card-o7 .btn-reorder', { hasText: 'رابط التتبّع' }).click(); await sleep(200); assert(/#order=o7$/.test(await s.page.evaluate(() => window.__clip))); await s.close();
  });
  t('الموبايل 390px: مركز الحساب والسلة المشارَكة بلا تمرير أفقي، وأهداف اللمس معقولة', async () => {
    const s = await open({ viewport: { width: 390, height: 800 }, touch: true }); const ok = () => s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    await s.page.evaluate(() => { showView('account'); }); await s.page.waitForSelector('#rtHub'); await sleep(300); assert(await ok(), 'حسابي'); const sw = await s.page.locator('#rtHub .rt-sw input').first().boundingBox(); assert(sw.height >= 26);
    const r = await open({ viewport: { width: 390, height: 800 }, touch: true, url: '/index.html?pharmacy=cottanpharmacy#share=p1%3A2%2Cp2%3A1' }); await r.page.waitForSelector('#rtShareSheet'); await sleep(300); assert(await r.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'مشاركة'); await r.close(); await s.close();
  });

  for (const [name, fn] of tests) { try { await fn(); pass++; console.log('PASS ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n   ' + (e && e.message ? e.message.split('\n')[0] : e)); } }
  await browser.close(); server.close(); console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
