/* run-shopping-tests.cjs — اختبارات المرحلة 2 (تجربة التسوق) على المتجر الحقيقي داخل Chromium:
   اقتراحات البحث (عربي/إنجليزي/أخطاء إملائية/اسم علمي/لوحة المفاتيح)، سجل المشاهدة، المقارنة، التصفية والترتيب والعرض التدريجي،
   «من نفس الماركة»، والخصوصية (كل شيء محلي ويُمسح). يتخطّى بأمان إن لم يتوفر Playwright/Chromium. */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
if (!pw || !fs.existsSync(pw.chromium.executablePath())) { console.log('(تخطّي اختبارات التسوق: Playwright/Chromium غير متوفر)\n\nالنتيجة: 0 نجح | 0 فشل'); process.exit(0); }
const ROOT = __dirname, MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = [path.join(ROOT, u), path.join(ROOT, 'public', u)].find((c) => c.startsWith(ROOT) && fs.existsSync(c) && fs.statSync(c).isFile());
  if (!f) { res.writeHead(404); return res.end('nf'); }
  let body = fs.readFileSync(f); if (path.basename(f) === 'app-config.js') body = Buffer.from(body.toString('utf8').replace('SPLASH_MIN_MS: 3500', 'SPLASH_MIN_MS: 0'));
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(body);
});
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const now = Date.now();
const BASE = [
  { id: 'p1', name: 'كريم مرطب', price: 5000, oldPrice: 7000, brand: 'Nivea', category: 'c1', inStock: true, imageUrl: 'https://img.test/a.png', ingredients: 'جليسرين', createdAt: new Date(now - 86400000).toISOString() },
  { id: 'p2', name: 'غسول وجه', price: 9000, brand: 'Cetaphil', category: 'c1', inStock: true, imageUrl: 'https://img.test/b.png', createdAt: new Date(now - 90 * 86400000).toISOString() },
  { id: 'p3', name: 'منتج نافد', price: 3000, brand: 'Nivea', category: 'c1', inStock: false, imageUrl: 'https://img.test/c.png' },
  { id: 'p4', name: 'بنادول اكسترا', price: 2500, brand: 'Panadol', category: 'c2', inStock: true, imageUrl: 'https://img.test/d.png', scientificName: 'Paracetamol', usage: 'قرص كل 8 ساعات', warnings: 'لا تتجاوز الجرعة المحددة' },
  { id: 'p5', name: 'شامبو ناعم', price: 4000, brand: 'Nivea', category: 'c2', inStock: true, imageUrl: 'https://img.test/e.png', ageRange: 'للكبار' }
];
const BULK = Array.from({ length: 30 }, (_, i) => ({ id: 'b' + (i + 1), name: 'منتج رقم ' + (i + 1), price: (i + 1) * 100, brand: i % 3 ? 'Bulk' : 'Other', category: 'c3', inStock: i % 5 !== 0, imageUrl: 'https://img.test/f.png', oldPrice: i % 4 === 0 ? (i + 1) * 130 : undefined }));
const FIREBASE_STUB = "(function(){var a=new Proxy({},{get:function(t,k){if(k==='currentUser')return null;if(k==='onAuthStateChanged')return function(cb){setTimeout(function(){cb(null)},0);return function(){}};return function(){return Promise.resolve({user:null})}}});window.firebase={initializeApp:function(){},auth:Object.assign(function(){return a},{GoogleAuthProvider:function(){}}),apps:[]};})();";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
  async function open(o) {
    o = o || {}; const data = o.bulk ? BASE.concat(BULK) : BASE;
    const ctx = await browser.newContext({ viewport: o.viewport || { width: 420, height: 900 }, locale: 'ar' }), page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)); });
    await page.route('https://www.gstatic.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FIREBASE_STUB }));
    await page.route('https://img.test/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
    await page.route(/\/api\//, (r) => {
      const u = r.request().url(), j = (x) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(x) });
      if (/api\/storefront/.test(u)) return j({ pharmacy: { name: 'صيدلية الاختبار', primaryColor: '#445566' }, categories: [{ id: 'c1', label: 'العناية بالبشرة', order: 1 }, { id: 'c2', label: 'الأدوية', order: 2 }, { id: 'c3', label: 'متنوع', order: 3 }], bundles: [], notifications: [] });
      if (/api\/catalog/.test(u)) return j(data); return j({});
    });
    await page.addInitScript((keep) => { if (!keep) { try { localStorage.clear(); } catch (e) { /* لا شيء */ } } }, !!o.keepStorage);
    await page.goto(base + '/index.html?pharmacy=cottanpharmacy');
    await page.waitForFunction((n) => typeof products !== 'undefined' && products.length === n && window.DSV2 && window.Motion && window.Shop, data.length, { timeout: 8000 });
    await page.waitForFunction(() => document.documentElement.classList.contains('ds-ready'), null, { timeout: 9000 }); await sleep(500);
    await page.addStyleTag({ content: '#welcomeOfferModal{display:none!important}' });
    return { ctx, page, errors, close: () => ctx.close() };
  }
  const type = async (p, v) => { await p.locator('#mainSearchInput').fill(v); await sleep(260); };
  const rows = (p) => p.evaluate(() => Array.from(document.querySelectorAll('#shSuggest .sh-row')).map((r) => r.textContent.replace(/\s+/g, ' ').trim()));

  t('البحث: اقتراحات فورية بصور وأسعار وتوفر، بالعربية والإنجليزية دون حساسية حالة، داخل حدود الشاشة', async () => {
    const s = await open(); await s.page.locator('#mainSearchInput').click(); await type(s.page, 'كريم');
    const r = await rows(s.page); assert(r.some((x) => /كريم مرطب/.test(x) && /5,000/.test(x) && /متوفر/.test(x)), r.join(' | '));
    assert(await s.page.locator('#shSuggest .sh-prod img').count() >= 1, 'صورة المنتج');
    await type(s.page, 'NIVEA'); const e = await rows(s.page); assert(e.some((x) => /كريم مرطب/.test(x)) && e.some((x) => /Nivea · ماركة|ماركة/.test(x)), 'ماركة + منتجاتها: ' + e.join(' | '));
    const box = await s.page.locator('#shSuggest').boundingBox(); assert(box.x >= 0 && box.x + box.width <= 420 + 1, 'داخل الشاشة');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('البحث: تسامح بالأخطاء الإملائية (تبديل/حذف حرف)، واسم علمي عند توفره، وباركود/وصف كما كان', async () => {
    const s = await open(); await s.page.locator('#mainSearchInput').click();
    await type(s.page, 'cetapihl'); assert((await rows(s.page)).some((x) => /غسول وجه/.test(x)), 'تبديل حرفين');
    await type(s.page, 'cetaphl'); assert((await rows(s.page)).some((x) => /غسول وجه/.test(x)), 'حذف حرف');
    await type(s.page, 'paracetamol'); assert((await rows(s.page)).some((x) => /بنادول/.test(x)), 'الاسم العلمي');
    await type(s.page, 'جليسرين'); assert((await rows(s.page)).some((x) => /كريم مرطب/.test(x)), 'المكوّنات'); await s.close();
  });
  t('البحث: لا نتائج = رسالة واضحة، و«هل تقصد» تقترح كلمة حقيقية من المتجر', async () => {
    const s = await open(); await s.page.locator('#mainSearchInput').click(); await type(s.page, 'qqqqzzzz');
    assert(/لا نتائج مطابقة/.test(await s.page.locator('#shSuggest').innerText()));
    await type(s.page, 'بنادل اكسترا'); const dym = await s.page.locator('#shSuggest .sh-dym').count();
    const r = await rows(s.page); assert(dym === 1 || r.some((x) => /بنادول/.test(x)), 'اقتراح أو نتيجة تقريبية');
    if (dym) { await s.page.locator('#shSuggest .sh-dym').click(); await sleep(300); assert((await rows(s.page)).some((x) => /بنادول/.test(x))); } await s.close();
  });
  t('لوحة المفاتيح: ↓ ثم Enter يفتح المنتج، Enter بلا تحديد يبحث ويسجّل العملية، Esc يغلق، وARIA صحيحة', async () => {
    const s = await open(); const inp = s.page.locator('#mainSearchInput'); await inp.click(); await type(s.page, 'منتج نافد');
    assert.strictEqual(await inp.getAttribute('role'), 'combobox'); assert.strictEqual(await inp.getAttribute('aria-expanded'), 'true');
    await s.page.keyboard.press('ArrowDown'); assert(await inp.getAttribute('aria-activedescendant'));
    await s.page.keyboard.press('Enter'); await sleep(400); assert.strictEqual(await s.page.evaluate(() => currentView), 'product');
    await s.page.evaluate(() => goBackFromProduct()); await sleep(300);
    await inp.fill('شامبو'); await sleep(250); await s.page.keyboard.press('Escape'); assert.strictEqual(await s.page.locator('#shSuggest').isVisible(), false);
    await inp.fill('شامبو'); await sleep(250); await s.page.keyboard.press('Escape'); await inp.fill('شامبو');   // Esc في حقل البحث يمسحه أصلاً بالمتصفح
    await s.page.keyboard.press('Enter'); await sleep(400); assert.strictEqual(await s.page.evaluate(() => currentView + ':' + listingMode), 'listing:search');
    assert(await s.page.evaluate(() => JSON.parse(localStorage.getItem(getStorageKey('sh_searches'))).includes('شامبو'))); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('آخر عمليات البحث: تظهر عند التركيز بحقل فارغ، تُحذف واحدة واحدة أو كلها، وتبقى بعد التحديث', async () => {
    const s = await open({ keepStorage: true }); await s.page.evaluate(() => { onSearch('كريم'); onSearch('غسول'); }); await sleep(200);
    await s.page.reload(); await s.page.waitForFunction(() => window.Shop && products.length > 0); await sleep(700); await s.page.locator('#mainSearchInput').click(); await sleep(250);
    const r = await rows(s.page); assert(r[0].includes('غسول') && r[1].includes('كريم'), r.join('|'));
    await s.page.locator('#shSuggest [data-sh="del-search"]').first().click(); await sleep(200); assert.strictEqual((await rows(s.page)).length, 1);
    await s.page.locator('#shSuggest [data-sh="clear-searches"]').click(); await sleep(200); assert.strictEqual(await s.page.evaluate(() => JSON.parse(localStorage.getItem(getStorageKey('sh_searches'))).length), 0); await s.close();
  });
  t('سجل المشاهدة: يُسجَّل عند الفتح، يظهر بالرئيسية وبصفحة المنتج (بدون المنتج الحالي)، يبقى بعد التحديث، ويُمسح', async () => {
    const s = await open({ keepStorage: true }); await s.page.evaluate(() => { openProduct('p1', true); openProduct('p2', true); }); await sleep(400);
    assert.deepStrictEqual(await s.page.evaluate(() => JSON.parse(localStorage.getItem(getStorageKey('sh_viewed')))), ['p2', 'p1']);
    await s.page.waitForSelector('#shRecent-product'); const onP = await s.page.locator('#shRecent-product .product-card').count(); assert.strictEqual(onP, 1, 'المنتج الحالي مستثنى');
    await s.page.evaluate(() => goBackFromProduct()); await s.page.evaluate(() => showView('home')); await s.page.waitForSelector('#shRecent-home'); assert.strictEqual(await s.page.locator('#shRecent-home .product-card').count(), 2);
    await s.page.reload(); await s.page.waitForFunction(() => window.Shop && products.length > 0); await sleep(900); assert(await s.page.locator('#shRecent-home').count() === 1, 'يبقى بعد التحديث');
    await s.page.locator('#shRecent-home [data-sh="clear-viewed"]').click(); await sleep(200); assert.strictEqual(await s.page.locator('#shRecent-home').count(), 0); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('المقارنة: زر على كل بطاقة، شريط سفلي، حد أقصى، وصفوف حقيقية فقط (لا صف بلا بيانات) مع تمييز الفروقات والأقل سعراً', async () => {
    const s = await open(); await s.page.evaluate(() => { renderProductGrid('bestSellersGrid', products, ''); }); await sleep(400);
    const cards = await s.page.locator('#bestSellersGrid .product-card').count(); assert.strictEqual(await s.page.locator('#bestSellersGrid .sh-cmp').count(), cards);
    await s.page.evaluate(() => { Shop.compare.toggle('p1'); }); assert.strictEqual(await s.page.locator('#shTray .sh-tray-go').isDisabled(), true);
    await s.page.evaluate(() => { Shop.compare.toggle('p2'); Shop.compare.toggle('p4'); }); await sleep(100);
    await s.page.evaluate(() => { Shop.compare.toggle('p5'); }); await sleep(100); assert.strictEqual(await s.page.evaluate(() => Shop.compare.ids().length), 3, 'حد 3 على الهاتف');
    assert(await s.page.evaluate(() => window.__t = 1)); await s.page.locator('#shTray .sh-tray-go').click(); await sleep(400);
    const th = await s.page.locator('#shCmpSheet thead .sh-pcol').count(); assert.strictEqual(th, 3);
    const labels = await s.page.locator('#shCmpSheet tbody th').allInnerTexts(); assert(labels.includes('السعر') && labels.includes('التوفر') && labels.includes('الماركة'));
    assert(labels.includes('طريقة الاستخدام') && labels.includes('تحذيرات'), 'تظهر لأن منتجاً واحداً عنده بيانات'); assert(labels.includes('المكوّنات'), 'p1 عنده مكوّنات'); assert(!labels.includes('الفئة العمرية'), 'p5 لم يُضَف (الحد 3) ولا أحد عنده فئة عمرية ← الصف غير موجود');
    assert(/الأقل سعراً/.test(await s.page.locator('#shCmpSheet').innerText()));
    await s.page.locator('#shCmpSheet [data-sh="diff"]').check(); await sleep(200); assert(await s.page.locator('#shCmpSheet tbody tr.diff').count() === await s.page.locator('#shCmpSheet tbody tr').count(), 'الفروقات فقط');
    await s.page.locator('#shCmpSheet tbody tr').first().waitFor();
    await s.page.locator('#shCmpSheet [data-sh="add"]').first().click(); await sleep(150); assert(await s.page.evaluate(() => Object.keys(cart).length) === 1);
    await s.page.locator('#shCmpSheet [data-sh="rm"]').first().click(); await sleep(200); assert.strictEqual(await s.page.locator('#shCmpSheet thead .sh-pcol').count(), 2);
    await s.page.keyboard.press('Escape'); await sleep(200); assert.strictEqual(await s.page.locator('#shCmpSheet').count(), 0); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('المقارنة: تبقى بعد التحديث، تتزامن حالة الأزرار (بطاقة + صفحة المنتج)، ويُمسح الاختيار بزر السلة المهملات', async () => {
    const s = await open({ keepStorage: true }); await s.page.evaluate(() => { Shop.compare.toggle('p1'); Shop.compare.toggle('p3'); openProduct('p1', true); }); await sleep(400);
    assert.strictEqual(await s.page.locator('#shPdCmp').getAttribute('aria-pressed'), 'true');
    await s.page.locator('#shPdCmp').click(); await sleep(150); assert.strictEqual(await s.page.locator('#shPdCmp').getAttribute('aria-pressed'), 'false'); assert.deepStrictEqual(await s.page.evaluate(() => Shop.compare.ids()), ['p3']);
    await s.page.reload(); await s.page.waitForFunction(() => window.Shop && products.length > 0); await sleep(700); assert.deepStrictEqual(await s.page.evaluate(() => Shop.compare.ids()), ['p3']);
    await s.page.locator('#shTray [data-sh="clear"]').click(); await sleep(150); assert.strictEqual(await s.page.locator('#shTray').count(), 0); await s.close();
  });
  t('التصفح: ترتيب بالسعر/الخصم، تصفية المتوفر والماركة والسعر، شارات الفلاتر والمسح، وعدّاد صحيح', async () => {
    const s = await open({ bulk: true }); await s.page.evaluate(() => { openCategory('c3'); }); await s.page.waitForSelector('#shListingBar .sh-sort'); await sleep(300);
    assert.strictEqual(await s.page.locator('#listingGrid .product-card').count(), 12, 'عرض تدريجي: 12 أولاً');
    await s.page.selectOption('#shListingBar .sh-sort', 'pdesc'); await sleep(350);
    const pr = await s.page.evaluate(() => Array.from(document.querySelectorAll('#listingGrid .product-card .p-price, #listingGrid .product-card .mono')).slice(0, 3).map((n) => n.textContent.replace(/[^\d]/g, '')).filter(Boolean)); assert(Number(pr[0]) >= Number(pr[1] || 0), 'تنازلي: ' + pr.join(','));
    await s.page.selectOption('#shListingBar .sh-sort', 'rel'); await s.page.locator('#shListingBar [data-sh="filters"]').click(); await sleep(300);
    await s.page.locator('#shFilter #shfStock').check(); await s.page.locator('#shFilter [data-brand="Bulk"]').check(); await s.page.fill('#shFilter #shfMax', '2000'); await s.page.locator('#shFilter [data-sh="apply"]').click(); await sleep(400);
    const exp = await s.page.evaluate(() => products.filter((p) => p.category === 'c3' && p.inStock !== false && p.brand === 'Bulk' && p.price <= 2000).length);
    assert.strictEqual(await s.page.locator('#listingGrid .product-card').count(), exp); assert(await s.page.locator('#shListingBar .sh-fchip').count() === 3);
    assert(new RegExp('^' + exp + ' من 30 منتج').test((await s.page.locator('#listingCount').textContent()).trim()), await s.page.locator('#listingCount').textContent());
    await s.page.locator('#shListingBar [data-sh="clearf"]').click(); await sleep(400); assert.strictEqual(await s.page.locator('#shListingBar .sh-fchip').count(), 0); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('التصفح: «عرض المزيد» يحمّل تدريجياً، ويُحفظ مكان التصفح (الفلاتر والمرتبة) عند الرجوع من المنتج', async () => {
    const s = await open({ bulk: true }); await s.page.evaluate(() => { openCategory('c3'); }); await s.page.waitForSelector('#shMore button'); await s.page.evaluate(() => document.getElementById('shMore').scrollIntoView({ block: 'center' }));   // التمرير يحمّل الدفعة التالية تلقائياً (IntersectionObserver)
    await s.page.waitForFunction(() => document.querySelectorAll('#listingGrid .product-card').length === 24, null, { timeout: 5000 });
    await s.page.selectOption('#shListingBar .sh-sort', 'pasc'); await sleep(300);
    await s.page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; window.scrollTo(0, 400); }); await sleep(150); const y0 = await s.page.evaluate(() => window.scrollY); await s.page.evaluate(() => openProduct(products.find((p) => p.category === 'c3').id, true)); await sleep(300); await s.page.evaluate(() => goBackFromProduct()); await sleep(500);
    assert.strictEqual(await s.page.evaluate(() => currentView), 'listing'); assert.strictEqual(await s.page.locator('#shListingBar .sh-sort').inputValue(), 'pasc');
    assert(await s.page.evaluate((y) => Math.abs(window.scrollY - y) < 60, y0), 'استرجاع موضع التمرير'); await s.close();
  });
  t('التصفح مع أدوات v2 للصفحة: يتنحّى الترتيب والترقيم (لا نسخة مكرّرة) وتبقى التصفية', async () => {
    const s = await open({ bulk: true }); await s.page.evaluate(() => { DSV2.listingOn = () => true; openCategory('c3'); }); await sleep(400);
    assert.strictEqual(await s.page.locator('#shListingBar .sh-sort').count(), 0); assert.strictEqual(await s.page.locator('#shMore').count(), 0); assert.strictEqual(await s.page.locator('#shListingBar [data-sh="filters"]').count(), 1); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('صفحة المنتج: «من نفس الماركة» بمنتجات حقيقية من أقسام أخرى بلا تكرار، وتختفي إن لم يوجد', async () => {
    const s = await open(); await s.page.evaluate(() => openProduct('p1', true)); await s.page.waitForSelector('#shSameBrandGrid .product-card'); await sleep(300);
    assert.strictEqual((await s.page.locator('#shSameBrandTitle').textContent()).trim(), 'من Nivea'); const names = await s.page.locator('#shSameBrandGrid .product-card').allInnerTexts(); assert(names.some((x) => /شامبو/.test(x)) && !names.some((x) => /كريم مرطب/.test(x)));
    await s.page.evaluate(() => openProduct('p4', true)); await sleep(400); assert.strictEqual(await s.page.locator('#shSameBrandWrap').count(), 0, 'لا منتجات أخرى بماركة Panadol'); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('الموبايل 390px: لا تمرير أفقي مع القوائم المفتوحة، وأهداف اللمس ≥ 32px', async () => {
    const s = await open({ viewport: { width: 390, height: 800 }, touch: true, bulk: true }); await s.page.evaluate(() => { openCategory('c3'); }); await s.page.waitForSelector('#shListingBar'); await sleep(300);
    assert(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)); const b = await s.page.locator('#listingGrid .sh-cmp').first().boundingBox(); assert(b.width >= 32);
    await s.page.evaluate(() => Shop.compare.toggle('b1')); await s.page.evaluate(() => Shop.compare.toggle('b2')); await s.page.locator('#shTray .sh-tray-go').click(); await sleep(400);
    assert(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)); await s.close();
  });

  for (const [name, fn] of tests) { try { await fn(); pass++; console.log('PASS ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n   ' + (e && e.message ? e.message.split('\n')[0] : e)); } }
  await browser.close(); server.close(); console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
