/* run-smart-tests.cjs — اختبارات المرحلة 4 (الميزات الذكية) على المتجر الحقيقي داخل Chromium:
   مساعد العناية (بيانات حقيقية، سبب الظهور، بلا ادعاءات طبية)، ابنِ بكجك (مجموع حيّ + خصم من كوبون الووركر فقط)،
   توصيات من بيانات الزبون فقط، إشعار التوفر (حالة محفوظة + بدائل)، ونقاط الولاء (من الطلبات المسلَّمة فقط). */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
if (!pw || !fs.existsSync(pw.chromium.executablePath())) { console.log('(تخطّي اختبارات الميزات الذكية: Playwright/Chromium غير متوفر)\n\nالنتيجة: 0 نجح | 0 فشل'); process.exit(0); }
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
  { id: 'p1', name: 'كريم مرطب للوجه', price: 5000, brand: 'Nivea', category: 'c1', inStock: true, stockQuantity: 20, ageRange: 'للكبار', description: 'كريم يومي للوجه', imageUrl: 'https://img.test/a.png' },
  { id: 'p2', name: 'غسول وجه لطيف', price: 9000, brand: 'Cetaphil', category: 'c1', inStock: true, stockQuantity: 3, description: 'غسول لتنظيف الوجه', imageUrl: 'https://img.test/b.png' },
  { id: 'p3', name: 'واقي شمس SPF50', price: 12000, brand: 'Nivea', category: 'c1', inStock: false, stockQuantity: 0, imageUrl: 'https://img.test/c.png' },
  { id: 'p4', name: 'شامبو للأطفال', price: 6000, brand: 'Johnson', category: 'c1', inStock: true, stockQuantity: 9, ageRange: 'أطفال', imageUrl: 'https://img.test/d.png' },
  { id: 'p5', name: 'بنادول اكسترا', price: 2500, brand: 'Panadol', category: 'c2', inStock: true, stockQuantity: 40, imageUrl: 'https://img.test/e.png' },
  { id: 'p6', name: 'معجون اسنان', price: 3000, brand: 'Sensodyne', category: 'c1', inStock: true, stockQuantity: 12, imageUrl: 'https://img.test/f.png' }
];
const FIREBASE_STUB = "(function(){var a=new Proxy({},{get:function(t,k){if(k==='currentUser')return null;if(k==='onAuthStateChanged')return function(cb){setTimeout(function(){cb(null)},0);return function(){}};return function(){return Promise.resolve({user:null})}}});window.firebase={initializeApp:function(){},auth:Object.assign(function(){return a},{GoogleAuthProvider:function(){}}),apps:[]};})();";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
  async function open(o) {
    o = o || {};
    const ctx = await browser.newContext({ viewport: o.viewport || { width: 420, height: 900 }, locale: 'ar', hasTouch: !!o.touch }), page = await ctx.newPage(); const errors = [], alerts = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)); });
    await page.route('https://www.gstatic.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FIREBASE_STUB }));
    await page.route('https://img.test/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
    await page.route(/\/api\//, (r) => {
      const u = r.request().url(), j = (x, s) => r.fulfill({ status: s || 200, contentType: 'application/json', body: JSON.stringify(x) });
      if (/api\/storefront/.test(u)) return j({ pharmacy: Object.assign({ name: 'صيدلية الاختبار', primaryColor: '#445566', bundleBuilder: { enabled: true, minItems: 2, couponCode: 'BUNDLE10' }, loyalty: { enabled: true, spendPerPoint: 1000, rewardText: 'عند 500 نقطة تحصلين على هدية' } }, o.pharmacy || {}), categories: [{ id: 'c1', label: 'العناية', order: 1 }, { id: 'c2', label: 'الأدوية', order: 2 }, { id: 'c3', label: 'قسم فارغ', order: 3 }], bundles: [], notifications: [] });
      if (/api\/catalog/.test(u)) return j(o.products || PRODUCTS);
      if (/api\/coupons\/validate/.test(u)) { const b = JSON.parse(r.request().postData() || '{}'); return b.code === 'BUNDLE10' && b.subtotal >= 10000 ? j({ success: true, code: 'BUNDLE10', discountAmount: Math.round(b.subtotal * 0.1) }) : j({ success: false, message: 'الحد الأدنى للكوبون 10,000 د.ع' }); }
      if (/api\/stock-alerts/.test(u)) { alerts.push(JSON.parse(r.request().postData() || '{}')); return j({ success: true, message: '✅ سنبلغ الصيدلية' }); }
      return j({});
    });
    await page.addInitScript((keep) => { if (!keep) { try { localStorage.clear(); sessionStorage.clear(); } catch (e) { /* لا شيء */ } } }, !!o.keepStorage);
    await page.goto(base + '/index.html?pharmacy=cottanpharmacy');
    const n = (o.products || PRODUCTS).length;
    await page.waitForFunction((k) => typeof products !== 'undefined' && products.length === k && window.DSV2 && window.Motion && window.Smart && window.CartUI, n, { timeout: 8000 });
    await page.waitForFunction(() => document.documentElement.classList.contains('ds-ready'), null, { timeout: 9000 }); await sleep(600);
    await page.addStyleTag({ content: '#welcomeOfferModal{display:none!important}' });
    return { ctx, page, errors, alerts, close: () => ctx.close() };
  }
  const txt = (p, sel) => p.locator(sel).innerText();

  t('نقاط الدخول: بطاقتان بالرئيسية + عنصران بالقائمة، وتختفي «ابنِ بكجك» عند تعطيلها من إعدادات المدير', async () => {
    const s = await open(); assert.strictEqual(await s.page.locator('#smEntries .sm-entry').count(), 2); assert.strictEqual(await s.page.locator('#smMenuCare').count(), 1); assert.strictEqual(await s.page.locator('#smMenuBundle').count(), 1);
    await s.close(); const d = await open({ pharmacy: { bundleBuilder: { enabled: false } } }); assert.strictEqual(await d.page.locator('#smEntries [data-sm="bundle"]').count(), 0); assert.strictEqual(await d.page.locator('#smEntries [data-sm="care"]').count(), 1); assert.strictEqual(await d.page.locator('#smMenuBundle').isVisible(), false); await d.close();
  });
  t('مساعد العناية: خيارات من بيانات المتجر فقط، نتيجة بسبب ظهور من نص المنتج نفسه، وتنبيه أنه ليس تشخيصاً', async () => {
    const s = await open(); await s.page.locator('[data-sm="care"]').click(); await s.page.waitForSelector('#cfSheet'); await sleep(300);
    const cats = await s.page.locator('#cfSheet .sm-opt').allInnerTexts(); assert(cats.includes('العناية') && cats.includes('الأدوية') && !cats.includes('قسم فارغ'), 'أقسام بها منتجات فقط: ' + cats.join(','));
    await s.page.locator('#cfSheet [data-cf="cat"][data-v="c1"]').click(); await s.page.locator('#cfSheet [data-cf="next"]').click(); await sleep(250);
    const needs = await s.page.locator('#cfSheet .sm-opt').allInnerTexts(); assert(needs.includes('ترطيب') && needs.includes('تنظيف') && needs.includes('حماية من الشمس') && needs.includes('للأطفال والرضّع') && needs.includes('عناية بالفم والأسنان') && !needs.includes('فيتامينات ومكملات'), needs.join(','));
    await s.page.locator('#cfSheet [data-cf="need"][data-v="hydrate"]').click(); await s.page.locator('#cfSheet [data-cf="next"]').click(); await sleep(250);
    assert(/الفئة العمرية/.test(await txt(s.page, '#cfSheet .sm-q'))); await s.page.locator('#cfSheet [data-cf="next"]').click(); await sleep(250); assert(/ميزانيتك/.test(await txt(s.page, '#cfSheet .sm-q'))); await s.page.locator('#cfSheet [data-cf="next"]').click(); await sleep(500);
    assert.strictEqual(await s.page.locator('#cfResultGrid .product-card').count(), 1); const card = await s.page.locator('#cfResultGrid .product-card').innerText(); assert(/كريم مرطب/.test(card) && /ذُكر «مرطب» في اسم المنتج/.test(card), card);
    const all = await txt(s.page, '#cfSheet'); assert(/ليست تشخيصاً/.test(all) && /استشيري الصيدلي/.test(all)); assert(!/يعالج|يشفي|علاج لـ/.test(all)); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('مساعد العناية: لا نتائج ← اقتراحات توسيع حقيقية بأعدادها، والمتوفر فقط افتراضي، والإجابات تُحفظ ويمكن البدء من جديد', async () => {
    const s = await open(); await s.page.evaluate(() => Smart.careFinder.open()); await s.page.waitForSelector('#cfSheet');
    await s.page.locator('#cfSheet [data-cf="next"]').click(); await sleep(200); await s.page.locator('#cfSheet [data-cf="need"][data-v="sun"]').click(); for (let i = 0; i < 3; i++) { await s.page.locator('#cfSheet [data-cf="next"]').click(); await sleep(220); }
    assert(/لا توجد منتجات مطابقة/.test(await txt(s.page, '#cfSheet')), 'واقي الشمس نافد'); const relax = s.page.locator('#cfSheet [data-cf="relax"][data-v="stock"]'); assert(/\(1\)/.test(await relax.innerText()));
    await relax.click(); await sleep(500); assert.strictEqual(await s.page.locator('#cfResultGrid .product-card').count(), 1); assert(/واقي شمس/.test(await txt(s.page, '#cfResultGrid')));
    await s.page.locator('#cfSheet [data-cf="restart"]').click(); await sleep(250); assert(/أي قسم/.test(await txt(s.page, '#cfSheet .sm-q'))); await s.page.keyboard.press('Escape'); await sleep(200); assert.strictEqual(await s.page.locator('#cfSheet').count(), 0); assert.strictEqual(await s.page.evaluate(() => document.documentElement.style.overflow), ''); await s.close();
  });
  t('ابنِ بكجك: اختيار وكميات ومجموع حيّ، وخصم حقيقي من كوبون الووركر، وإضافة للسلة مع تطبيق الكود', async () => {
    const s = await open(); await s.page.locator('[data-sm="bundle"]').click(); await s.page.waitForSelector('#bbSheet'); await sleep(300);
    assert.strictEqual(await s.page.locator('#bbSheet [data-bb="add"]').isDisabled(), true); assert(/اختاري 2 منتجات/.test(await txt(s.page, '#bbSaving')));
    const row = (name) => s.page.locator('#bbSheet .bb-row', { hasText: name }); await row('كريم مرطب').locator('[data-bb="inc"]').click(); await s.page.locator('#bbSheet .bb-row', { hasText: 'غسول' }).locator('[data-bb="inc"]').click(); await sleep(150);
    assert.strictEqual((await s.page.locator('#bbTotal').textContent()).replace(/\D/g, ''), '14000'); await s.page.waitForFunction(() => /وفّري/.test(document.getElementById('bbSaving').textContent), null, { timeout: 3000 });
    assert(/وفّري 1,400/.test(await txt(s.page, '#bbSaving')), await txt(s.page, '#bbSaving')); assert.strictEqual(await s.page.locator('#bbSheet [data-bb="add"]').isDisabled(), false);
    await row('غسول').locator('[data-bb="inc"]').click(); await row('غسول').locator('[data-bb="inc"]').click(); await sleep(100); assert.strictEqual(await row('غسول').locator('[data-bb="inc"]').isDisabled(), true, 'الحد = المخزون 3');
    await s.page.locator('#bbSheet [data-bb="add"]').click(); await sleep(900);
    assert.deepStrictEqual(await s.page.evaluate(() => JSON.parse(JSON.stringify(cart))), { p1: 1, p2: 3 }); assert.strictEqual(await s.page.evaluate(() => appliedPromo && appliedPromo.code), 'BUNDLE10'); assert(await s.page.locator('#coDrawer.on').count() === 1, 'تفتح السلة الجانبية');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('ابنِ بكجك: بلا كوبون = «بلا خصم إضافي»، وكوبون لا تنطبق شروطه يعرض رسالة السيرفر ولا يمنع الإضافة', async () => {
    const a = await open({ pharmacy: { bundleBuilder: { enabled: true, minItems: 2, couponCode: '' } } }); await a.page.evaluate(() => Smart.bundle.open()); await a.page.waitForSelector('#bbSheet');
    await a.page.locator('#bbSheet .bb-row').nth(0).locator('[data-bb="inc"]').click(); await a.page.locator('#bbSheet .bb-row').nth(1).locator('[data-bb="inc"]').click(); await sleep(200); assert(/بلا خصم إضافي/.test(await txt(a.page, '#bbSaving'))); await a.close();
    const b = await open(); await b.page.evaluate(() => Smart.bundle.open()); await b.page.waitForSelector('#bbSheet'); await b.page.locator('#bbSheet .bb-row', { hasText: 'بنادول' }).locator('[data-bb="inc"]').click(); await b.page.locator('#bbSheet .bb-row', { hasText: 'معجون' }).locator('[data-bb="inc"]').click();
    await b.page.waitForFunction(() => /الحد الأدنى/.test(document.getElementById('bbSaving').textContent), null, { timeout: 3000 }); await b.page.locator('#bbSheet [data-bb="add"]').click(); await sleep(900);
    assert.deepStrictEqual(await b.page.evaluate(() => Object.keys(cart).sort()), ['p5', 'p6']); assert.strictEqual(await b.page.evaluate(() => appliedPromo), null); await b.close();
  });
  t('التوصيات: لا تظهر بلا إشارات، وتظهر بعد مشاهدة منتج من اهتماماتك الفعلية بلا تكرار المشاهد ولا ما بالسلة، و«يكمل طلبك» من السلة', async () => {
    const s = await open({ keepStorage: true }); assert.strictEqual(await s.page.locator('#smRecsHome').count(), 0, 'بلا بيانات = بلا قسم مزيّف');
    await s.page.evaluate(() => { openProduct('p1', true); goBackFromProduct(); showView('home'); }); await s.page.waitForSelector('#smRecsHome .product-card', { timeout: 4000 });
    const names = await s.page.locator('#smRecsHome .product-card').allInnerTexts(); assert(names.length >= 1 && !names.some((x) => /كريم مرطب/.test(x)) && !names.some((x) => /بنادول/.test(x)), names.join('|'));
    await s.page.evaluate(() => addToCart('p2', true)); await s.page.locator('.icon-btn[aria-label="السلة"]').first().click(); await s.page.waitForSelector('#coDrawer.on'); await s.page.waitForSelector('#smCartRecs-coDrawerBody .sm-rrow', { timeout: 3000 });
    const recs = await txt(s.page, '#smCartRecs-coDrawerBody'); assert(!/غسول/.test(recs), 'ما بالسلة مستبعد'); await s.page.locator('#smCartRecs-coDrawerBody [data-sm="addrec"]').first().click(); await sleep(300); assert.strictEqual(await s.page.evaluate(() => Object.keys(cart).length), 2); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('إشعار التوفر: حوار مهيأ للوصول، تحقق بسطر خطأ، تسجيل ناجح يُحفظ بالجهاز ويُعلَّم الزر، وبدائل متوفرة تفتح المنتج', async () => {
    const s = await open({ keepStorage: true }); await s.page.evaluate(() => openStockAlertModal('p3')); await s.page.waitForSelector('#stockAlertModal'); assert.strictEqual(await s.page.locator('#stockAlertModal').getAttribute('role'), 'dialog');
    assert((await s.page.locator('#stockAlertModal').innerText()).includes('بدائل متوفرة'), 'بدائل من نفس القسم'); await s.page.fill('#stockAlertPhone', '12'); await s.page.locator('#stockAlertSubmit').click(); await sleep(150); assert(/اكتبي رقم هاتف صحيح/.test(await txt(s.page, '#stockAlertErr')));
    await s.page.fill('#stockAlertPhone', '07701234567'); await s.page.locator('#stockAlertSubmit').click(); await sleep(500); assert.strictEqual(s.alerts.length, 1); assert.strictEqual(s.alerts[0].productId, 'p3'); assert.strictEqual(await s.page.locator('#stockAlertModal').count(), 0);
    assert(await s.page.evaluate(() => Smart.stockSubs.has('p3'))); await s.page.evaluate(() => renderProductGrid('bestSellersGrid', products, '')); await sleep(400); assert(await s.page.locator('.p-bag-btn.is-alert.sm-subbed').count() >= 1, 'علامة «تم التسجيل» على زر المنتج');
    await s.page.reload(); await s.page.waitForFunction(() => window.Smart && products.length === 6); await sleep(700); await s.page.evaluate(() => openStockAlertModal('p3')); assert(/سبق أن سجّلتِ/.test(await txt(s.page, '#stockAlertModal')));
    await s.page.locator('#stockAlertModal [onclick*="openProduct"]').first().click(); await sleep(400); assert.strictEqual(await s.page.evaluate(() => currentView), 'product'); assert.strictEqual(await s.page.locator('#stockAlertModal').count(), 0); await s.close();
  });
  t('نقاط الولاء: من الطلبات «تم التسليم» فقط وفق سياسة المدير، مع المعلّق منفصلاً، والملغاة تُهمل، وتختفي عند التعطيل', async () => {
    const s = await open(); await s.page.evaluate(() => { myOrders.length = 0; myOrders.push({ id: 'a', total: 25500, status: 'تم التسليم بنجاح ✅' }, { id: 'b', total: 10000, status: 'قيد المعالجة والتجهيز 🚚' }, { id: 'c', total: 90000, status: 'طلب ملغي من قبل الزبون ❌' }); showView('account'); }); await s.page.waitForSelector('#smLoyalty', { timeout: 3000 });
    assert.strictEqual((await s.page.locator('#smPts').textContent()).trim(), '25'); const t1 = await txt(s.page, '#smLoyalty'); assert(/\+10 نقطة قيد الانتظار/.test(t1) && /عند 500 نقطة تحصلين على هدية/.test(t1) && /تُحتسب من طلباتكِ المسلَّمة/.test(t1), t1);
    await s.close(); const d = await open({ pharmacy: { loyalty: { enabled: false } } }); await d.page.evaluate(() => { showView('account'); }); await sleep(500); assert.strictEqual(await d.page.locator('#smLoyalty').count(), 0); await d.close();
  });
  t('الموبايل 390px: بلا تمرير أفقي بمساعد العناية وابنِ بكجك ونتائجهما', async () => {
    const s = await open({ viewport: { width: 390, height: 800 }, touch: true }); const ok = () => s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    assert(await ok(), 'الرئيسية'); await s.page.evaluate(() => Smart.careFinder.open()); await s.page.waitForSelector('#cfSheet'); await sleep(300); assert(await ok(), 'مساعد'); for (let i = 0; i < 4; i++) { await s.page.locator('#cfSheet [data-cf="next"]').click(); await sleep(200); } await sleep(400); assert(await ok(), 'نتائج');
    await s.page.keyboard.press('Escape'); await s.page.evaluate(() => Smart.bundle.open()); await s.page.waitForSelector('#bbSheet'); await sleep(300); assert(await ok(), 'بكج'); const f = await s.page.locator('#bbSheet .sh-apply').boundingBox(); assert(f.height >= 40); assert.deepStrictEqual(s.errors, []); await s.close();
  });

  for (const [name, fn] of tests) { try { await fn(); pass++; console.log('PASS ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n   ' + (e && e.message ? e.message.split('\n')[0] : e)); } }
  await browser.close(); server.close(); console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
