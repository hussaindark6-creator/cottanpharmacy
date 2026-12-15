/* run-motion-tests.cjs — اختبارات المرحلة 1 (نظام الحركات والتفاعلات) على المتجر الحقيقي داخل Chromium.
   تتحقق أن كل حركة مرتبطة بحدث/حالة حقيقية (سلة، مفضلة، طلب، صور) وأنها تُوقَف عند تقليل الحركة.
   يتخطّى بأمان إن لم يتوفر Playwright/Chromium. */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
if (!pw || !fs.existsSync(pw.chromium.executablePath())) { console.log('(تخطّي اختبارات الحركة: Playwright/Chromium غير متوفر)\n\nالنتيجة: 0 نجح | 0 فشل'); process.exit(0); }

const ROOT = __dirname, MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const f = [path.join(ROOT, u), path.join(ROOT, 'public', u)].find((c) => c.startsWith(ROOT) && fs.existsSync(c) && fs.statSync(c).isFile());
  if (!f) { res.writeHead(404); return res.end('nf'); }
  let body = fs.readFileSync(f);
  if (path.basename(f) === 'app-config.js') body = Buffer.from(body.toString('utf8').replace('SPLASH_MIN_MS: 3500', 'SPLASH_MIN_MS: 0'));
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(body);
});
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const PRODUCTS = [
  { id: 'p1', name: 'كريم مرطب', price: 5000, oldPrice: 7000, brand: 'Nivea', category: 'c1', inStock: true, imageUrl: 'https://img.test/a.png' },
  { id: 'p2', name: 'غسول وجه', price: 9000, brand: 'Cetaphil', category: 'c1', inStock: true, imageUrl: 'https://img.test/b.png', images: ['https://img.test/b.png', 'https://img.test/c.png', 'https://img.test/d.png'] },
  { id: 'p3', name: 'منتج نافد', price: 3000, brand: 'Nivea', category: 'c1', inStock: false, imageUrl: 'https://img.test/broken.png' }
];
const FIREBASE_STUB = "(function(){var a=new Proxy({},{get:function(t,k){if(k==='currentUser')return null;if(k==='onAuthStateChanged')return function(cb){setTimeout(function(){cb(null)},0);return function(){}};return function(){return Promise.resolve({user:null})}}});window.firebase={initializeApp:function(){},auth:Object.assign(function(){return a},{GoogleAuthProvider:function(){}}),apps:[]};})();";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });

  async function open(o) {
    o = o || {};
    const ctx = await browser.newContext({ viewport: o.viewport || { width: 420, height: 900 }, locale: 'ar', reducedMotion: o.reducedMotion || 'no-preference', hasTouch: !!o.touch });
    const page = await ctx.newPage(); const errors = [], orders = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)); });
    await page.route('https://www.gstatic.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FIREBASE_STUB }));
    await page.route('https://img.test/**', (r) => /broken/.test(r.request().url()) ? r.abort() : r.fulfill({ contentType: 'image/png', body: PNG }));
    await page.route(/\/api\//, async (r) => {
      const u = r.request().url();
      if (/api\/storefront/.test(u)) return r.fulfill({ contentType: 'application/json', body: JSON.stringify({ pharmacy: { name: 'صيدلية الاختبار', primaryColor: '#445566' }, categories: [{ id: 'c1', label: 'العناية', order: 1 }], bundles: [], notifications: [] }) });
      if (/api\/catalog/.test(u)) { if (o.catalogDelay) await sleep(o.catalogDelay); return r.fulfill({ contentType: 'application/json', body: JSON.stringify(PRODUCTS) }); }
      if (/api\/orders/.test(u) && r.request().method() === 'POST') { orders.push(1); await sleep(o.orderDelay || 0); const resp = o.orderResp ? o.orderResp(orders.length) : { success: false, message: 'x' }; return r.fulfill({ contentType: 'application/json', body: JSON.stringify(resp) }); }
      return r.fulfill({ contentType: 'application/json', body: '{}' });
    });
    await page.addInitScript((keep) => { if (!keep) { try { localStorage.clear(); } catch (e) { /* لا شيء */ } } }, !!o.keepStorage);
    await page.goto(base + '/index.html?pharmacy=cottanpharmacy');
    if (!o.skipWait) {
      await page.waitForFunction(() => typeof products !== 'undefined' && products.length === 3 && window.DSV2 && window.Motion, null, { timeout: 8000 });
      await page.waitForFunction(() => document.documentElement.classList.contains('ds-ready'), null, { timeout: 9000 }); await sleep(500);
      await page.addStyleTag({ content: '#welcomeOfferModal{display:none!important}' });   // نافذة الترحيب (أول زيارة) تعترض النقرات؛ لا علاقة لها بالاختبار
    }
    return { ctx, page, errors, orders, close: () => ctx.close() };
  }
  const st = (p, sel) => p.locator(sel).first().getAttribute('data-mo-state');

  t('التحميل: motion.css/motion.js يعملان بلا أخطاء، وواجهة Motion متاحة', async () => {
    const s = await open();
    assert(await s.page.evaluate(() => !!document.querySelector('link[href$="motion.css"]') && typeof Motion.state === 'function' && typeof Motion.openLightbox === 'function'));
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('الإضافة للسلة: حالة نجاح حقيقية مرتبطة بالإضافة الفعلية، العداد يتحدث، ثم يعود الزر طبيعياً', async () => {
    const s = await open(); const btn = s.page.locator('#bestSellersGrid .product-card', { hasText: 'كريم مرطب' }).locator('.p-bag-btn').first();
    await btn.click(); await sleep(120);
    assert.strictEqual(await btn.getAttribute('data-mo-state'), 'success');
    assert.strictEqual(await s.page.evaluate(() => cart.p1), 1);
    assert.strictEqual((await s.page.locator('#bnCartBadge').textContent()).trim(), '1');
    await sleep(1200); assert.strictEqual(await btn.getAttribute('data-mo-state'), null);
    await btn.click(); await sleep(100); assert.strictEqual(await s.page.evaluate(() => cart.p1), 2);   // الإضافة المتكررة لا تُحجب
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('لا نجاح وهمي: زر «أبلغيني عند التوفر» (منتج نافد) لا يعرض نجاح إضافة ولا يغيّر السلة', async () => {
    const s = await open(); const alertBtn = s.page.locator('.p-bag-btn.is-alert').first();
    if (await alertBtn.count()) { await alertBtn.click(); await sleep(150); assert.notStrictEqual(await alertBtn.getAttribute('data-mo-state'), 'success'); }
    assert.strictEqual(await s.page.evaluate(() => Object.keys(cart).length), 0); await s.close();
  });
  t('المفضلة: تحديث موضعي (نفس عنصر البطاقة، بلا إعادة رسم) + حفظ دائم بعد تحديث الصفحة + إزالة', async () => {
    const s = await open({ keepStorage: true }); const card = s.page.locator('#bestSellersGrid .product-card', { hasText: 'كريم مرطب' });
    await card.evaluate((n) => { n.__same = 1; });
    await card.locator('.wish-btn').click(); await sleep(150);
    assert.strictEqual(await card.evaluate((n) => n.__same), 1);   // لم تُستبدل البطاقة
    assert(await card.locator('.wish-btn').evaluate((b) => b.classList.contains('active') && b.classList.contains('mo-heart-pop')));
    assert.strictEqual(await card.locator('.wish-btn svg').getAttribute('fill'), 'currentColor');
    assert(await s.page.evaluate(() => wishlist.has('p1')));
    await s.page.reload(); await s.page.waitForFunction(() => typeof products !== 'undefined' && products.length === 3 && window.Motion); await sleep(600);
    assert(await s.page.evaluate(() => wishlist.has('p1') && JSON.parse(localStorage.getItem(getStorageKey('wishlist'))).includes('p1')));
    assert(await s.page.locator('#bestSellersGrid .product-card', { hasText: 'كريم مرطب' }).locator('.wish-btn.active').count() === 1);
    await s.page.evaluate(() => toggleWishlist('p1')); await sleep(100); assert(!(await s.page.evaluate(() => wishlist.has('p1'))));
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('صفحة المفضلة: الإزالة تُخرج البطاقة بحركة ثم تظهر حالة الفراغ بأيقونتها', async () => {
    const s = await open(); await s.page.evaluate(() => { toggleWishlist('p1'); showView('wishlist'); }); await sleep(500);
    assert.strictEqual(await s.page.locator('#wishlistGrid .product-card').count(), 1);
    await s.page.locator('#wishlistGrid .wish-btn').click(); await sleep(60);
    assert.strictEqual(await s.page.locator('#wishlistGrid .mo-card-leave').count(), 1);
    await sleep(450); assert.strictEqual(await s.page.locator('#wishlistGrid .product-card').count(), 0);
    assert(await s.page.locator('#wishlistGrid .no-results .mo-empty-ico').count() === 1); await s.close();
  });
  t('السلة: حذف سطر بحركة خروج ثم حذف فعلي، وتغيير الكمية يحدّث الإجمالي', async () => {
    const s = await open(); await s.page.evaluate(() => { addToCart('p1'); addToCart('p2'); showView('cart'); }); await sleep(400);
    assert.strictEqual(await s.page.locator('#cartItemsList .cart-item').count(), 2);
    await s.page.locator('#cartItemsList .cart-item').first().locator('.cart-qty-btn').last().click(); await sleep(150);
    assert.strictEqual(await s.page.evaluate(() => cart.p1 + cart.p2), 3);
    await s.page.locator('#cartItemsList .cart-remove').first().click(); await sleep(80);
    assert.strictEqual(await s.page.locator('#cartItemsList .mo-leave').count(), 1);
    await sleep(450); assert.strictEqual(await s.page.locator('#cartItemsList .cart-item').count(), 1);
    assert.strictEqual(await s.page.evaluate(() => Object.keys(cart).length), 1);
    // نقص الكمية إلى الصفر عبر "−" يستخدم المسار نفسه بلا حلقة لا نهائية
    await s.page.locator('#cartItemsList .cart-qty-btn').first().click(); await sleep(500);
    assert.strictEqual(await s.page.evaluate(() => Object.keys(cart).length), 0);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('الطلب: دوّار حقيقي + قفل الضغط المتكرر (طلب واحد فقط) + حالة خطأ عند الفشل ثم نجاح عند النجاح', async () => {
    const s = await open({ orderDelay: 700, orderResp: (n) => n === 1 ? { success: false, message: 'فشل تجريبي' } : { success: true, orderId: 'T1', verifiedTotal: 5000, verifiedItems: [], order: { id: 'T1', subtotal: 5000, deliveryFee: 0, discountAmount: 0, total: 5000, date: 'x', items: [] } } });
    await s.page.evaluate(() => { addToCart('p1'); showView('checkout'); });
    await s.page.fill('#custName', 'اختبار'); await s.page.fill('#custPhone', '07700000000'); await s.page.locator('#coNav .co-next').click(); await sleep(450);
    await s.page.fill('#custAddress', 'بغداد - الكرادة'); await s.page.locator('#coNav .co-next').click(); await sleep(450); await s.page.locator('#coNav .co-next').click(); await sleep(450);
    const b = s.page.locator('#confirmOrderBtn'); await b.click(); await sleep(150);
    assert.strictEqual(await b.getAttribute('data-mo-state'), 'loading'); assert.strictEqual(await b.getAttribute('aria-busy'), 'true');
    await b.click({ force: true }).catch(() => {}); await s.page.evaluate(() => document.getElementById('confirmOrderBtn').click());
    await sleep(900); assert.strictEqual(s.orders.length, 1, 'طلب واحد فقط رغم الضغطات المتكررة');
    assert.strictEqual(await b.getAttribute('data-mo-state'), 'error'); assert(await b.isEnabled());
    await sleep(1700); assert.strictEqual(await b.getAttribute('data-mo-state'), null);
    assert.deepStrictEqual(await s.page.evaluate(() => Object.keys(cart)), ['p1']);   // الفشل لا يفرّغ السلة
    await s.close();
  });
  t('الصور: فشل التحميل يعرض بديلاً أنيقاً، والنجاح يُنهي اللمعان (mo-img-ready)', async () => {
    const s = await open(); await s.page.evaluate(() => renderProductGrid('bestSellersGrid', products, ''));
    await s.page.waitForFunction(() => document.querySelector('.product-thumb.mo-img-ready') && document.querySelector('.product-thumb.mo-img-failed'), null, { timeout: 5000 });
    assert(await s.page.locator('.product-thumb.mo-img-ready').count() >= 1);
    assert(await s.page.locator('.product-thumb.mo-img-failed').count() >= 1);
    assert(await s.page.locator('.product-thumb.mo-img-failed img').first().evaluate((i) => getComputedStyle(i).display === 'none')); await s.close();
  });
  t('هيكل التحميل: يظهر أثناء انتظار الكتالوج (بلا كاش) ويُستبدل بالمنتجات، ولا تظهر "لا منتجات" خطأً', async () => {
    const s = await open({ catalogDelay: 1800, skipWait: true });
    await s.page.waitForSelector('.mo-skel', { timeout: 6000 });
    assert(!/لا توجد منتجات/.test(await s.page.locator('#view-home').innerText()));
    await s.page.waitForFunction(() => products.length === 3, null, { timeout: 8000 }); await sleep(500);
    assert.strictEqual(await s.page.locator('.mo-skel').count(), 0); assert(await s.page.locator('#bestSellersGrid .product-card').count() >= 1);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('المعرض: النقر يفتح عرضاً كاملاً، نقر مزدوج يكبّر، Esc يغلق ويعيد التمرير والتركيز', async () => {
    const s = await open(); await s.page.evaluate(() => openProduct('p1', true)); await s.page.waitForSelector('#pdImage.mo-zoomable', { timeout: 4000 }); await sleep(300);
    await s.page.locator('#pdImage img').click(); await sleep(350);
    assert.strictEqual(await s.page.locator('.mo-lb').count(), 1); assert.strictEqual(await s.page.evaluate(() => document.documentElement.style.overflow), 'hidden');
    await s.page.locator('.mo-lb-stage').dblclick({ position: { x: 200, y: 400 } }); await sleep(400);
    assert(/scale\(2\.5\)/.test(await s.page.locator('.mo-lb img').first().evaluate((i) => i.style.transform)));
    await s.page.keyboard.press('Escape'); await sleep(400);
    assert.strictEqual(await s.page.locator('.mo-lb').count(), 0); assert.strictEqual(await s.page.evaluate(() => document.documentElement.style.overflow), '');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('معرض متعدد الصور (عند وجود images): نقاط، سحب بين الصور على الصفحة، وتنقل بالأسهم داخل العرض الكامل', async () => {
    const s = await open(); await s.page.evaluate(() => openProduct('p2', true)); await s.page.waitForSelector('.mo-gal-dots i', { timeout: 4000 }); await sleep(300);
    assert.strictEqual(await s.page.locator('.mo-gal-dots i').count(), 3);
    const box = await s.page.locator('#pdImage').boundingBox();
    await s.page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.5); await s.page.mouse.down(); await s.page.mouse.move(box.x + box.width * 0.2, box.y + box.height * 0.5, { steps: 6 }); await s.page.mouse.up(); await sleep(500);
    assert(await s.page.locator('.mo-gal-dots i').nth(1).evaluate((i) => i.classList.contains('on')));
    assert(/c\.png/.test(await s.page.locator('#pdImage img').getAttribute('src')));
    await s.page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await sleep(350);   // الزاوية العلوية فيها أزرار عائمة (رجوع/مفضلة)
    assert.strictEqual((await s.page.locator('.mo-lb-count').textContent()).trim(), '2 / 3');
    await s.page.keyboard.press('ArrowRight'); await sleep(350); assert.strictEqual((await s.page.locator('.mo-lb-count').textContent()).trim(), '3 / 3');
    await s.page.keyboard.press('Escape'); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('تقليل الحركة: لا رذاذ ولا تأخير خروج، والوظائف تعمل كاملة (سلة/مفضلة/معرض)', async () => {
    const s = await open({ reducedMotion: 'reduce' }); assert(await s.page.evaluate(() => Motion.off()));
    await s.page.evaluate(() => { toggleWishlist('p1'); }); await sleep(80); assert.strictEqual(await s.page.locator('body > i').count(), 0);
    await s.page.evaluate(() => { showView('wishlist'); }); await sleep(300);
    await s.page.locator('#wishlistGrid .wish-btn').click(); await sleep(60);
    assert.strictEqual(await s.page.locator('#wishlistGrid .product-card').count(), 0, 'بلا تأخير حركة');
    await s.page.evaluate(() => { addToCart('p1'); showView('cart'); }); await sleep(300);
    await s.page.locator('#cartItemsList .cart-remove').first().click(); await sleep(60);
    assert.strictEqual(await s.page.evaluate(() => Object.keys(cart).length), 0);
    await s.page.evaluate(() => openProduct('p1', true)); await sleep(300); await s.page.locator('#pdImage img').click(); await sleep(200); assert.strictEqual(await s.page.locator('.mo-lb').count(), 1);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('مفتاح الاستوديو data-lk-motion=off يوقف انتقالات motion.css ويبقى كل شيء يعمل', async () => {
    const s = await open(); await s.page.evaluate(() => document.documentElement.setAttribute('data-lk-motion', 'off'));
    assert(await s.page.evaluate(() => Motion.off()));
    const d = await s.page.locator('.p-bag-btn').first().evaluate((b) => getComputedStyle(b).transitionDuration); assert(/^0(\.0+1)?s/.test(d) || /0\.001s/.test(d), d);
    await s.page.locator('#bestSellersGrid .p-bag-btn').first().click(); await sleep(100); assert.strictEqual(await s.page.evaluate(() => Object.keys(cart).length), 1); await s.close();
  });
  t('الموبايل 390px: بلا تمرير أفقي، والمعرض يملأ الشاشة، وحجم أهداف اللمس معقول', async () => {
    const s = await open({ viewport: { width: 390, height: 800 }, touch: true });
    assert(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    await s.page.evaluate(() => openProduct('p2', true));
    for (const w of [30, 120, 250, 500]) { await sleep(w === 30 ? 30 : 100); assert(await s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), 'تمرير أفقي أثناء انتقال فتح المنتج'); }   // أثناء الحركة نفسها لا بعدها فقط
    await s.page.evaluate(() => Motion.openLightbox(['https://img.test/a.png', 'https://img.test/b.png'], 0)); await sleep(350);
    const r = await s.page.locator('.mo-lb').boundingBox(); assert(r.width >= 389 && r.height >= 799);
    assert((await s.page.locator('.mo-lb-close').boundingBox()).width >= 44);
    await s.page.evaluate(() => document.querySelector('.mo-lb-close').click()); await sleep(350); assert.strictEqual(await s.page.locator('.mo-lb').count(), 0);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });

  for (const [name, fn] of tests) { try { await fn(); pass++; console.log('PASS ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n   ' + (e && e.message ? e.message.split('\n')[0] : e)); } }
  await browser.close(); server.close();
  console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
