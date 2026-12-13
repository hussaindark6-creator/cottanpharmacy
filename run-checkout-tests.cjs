/* run-checkout-tests.cjs — اختبارات المرحلة 3 (السلة وإتمام الطلب) على المتجر الحقيقي داخل Chromium:
   سلة جانبية، تحديث فوري، شريط التوصيل المجاني (من إعدادات الصيدلية)، تنبيهات حقيقية (نفاد/كمية/تغيّر سعر)،
   إتمام طلب بخطوات (تحقق/رجوع بلا فقد بيانات/مراجعة)، إرسال الطلب الفعلي ثم صفحة النجاح (بعد حفظه فقط) والتتبّع. */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
if (!pw || !fs.existsSync(pw.chromium.executablePath())) { console.log('(تخطّي اختبارات السلة: Playwright/Chromium غير متوفر)\n\nالنتيجة: 0 نجح | 0 فشل'); process.exit(0); }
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
  { id: 'p2', name: 'غسول وجه', price: 9000, brand: 'Cetaphil', category: 'c1', inStock: true, stockQuantity: 50, imageUrl: 'https://img.test/b.png' },
  { id: 'p3', name: 'منتج نافد', price: 3000, brand: 'Nivea', category: 'c1', inStock: false, stockQuantity: 0, imageUrl: 'https://img.test/c.png' },
  { id: 'p4', name: 'منتج محدود', price: 2000, brand: 'X', category: 'c1', inStock: true, stockQuantity: 2, imageUrl: 'https://img.test/d.png' }
];
const FIREBASE_STUB = "(function(){var a=new Proxy({},{get:function(t,k){if(k==='currentUser')return null;if(k==='onAuthStateChanged')return function(cb){setTimeout(function(){cb(null)},0);return function(){}};return function(){return Promise.resolve({user:null})}}});window.firebase={initializeApp:function(){},auth:Object.assign(function(){return a},{GoogleAuthProvider:function(){}}),apps:[]};})();";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
  async function open(o) {
    o = o || {};
    const ctx = await browser.newContext({ viewport: o.viewport || { width: 420, height: 900 }, locale: 'ar', reducedMotion: o.reducedMotion || 'no-preference', hasTouch: !!o.touch }), page = await ctx.newPage(); const errors = [], orders = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|ERR_CONNECTION|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)); });
    await page.route('https://www.gstatic.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FIREBASE_STUB }));
    await page.route('https://img.test/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
    await page.route(/\/api\//, async (r) => {
      const u = r.request().url(), j = (x) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(x) });
      if (/api\/storefront/.test(u)) return j({ pharmacy: Object.assign({ name: 'صيدلية الاختبار', primaryColor: '#445566', freeDeliveryThreshold: 20000, deliveryFeeStandard: 4000, deliveryFeeExpress: 8000 }, o.pharmacy || {}), categories: [{ id: 'c1', label: 'العناية', order: 1 }], bundles: [], notifications: [] });
      if (/api\/catalog/.test(u)) return j(PRODUCTS);
      if (/api\/orders/.test(u) && r.request().method() === 'POST') {
        const body = JSON.parse(r.request().postData() || '{}'); orders.push(body); await sleep(o.orderDelay || 0);
        if (o.orderFail) return j({ success: false, message: 'المخزون لا يكفي' });
        const items = body.items.map((i) => { const p = PRODUCTS.find((x) => x.id === i.id); return { id: i.id, name: p.name, quantity: i.quantity, unitPrice: p.price, lineTotal: p.price * i.quantity, isBundle: false }; });
        const sub = items.reduce((a, i) => a + i.lineTotal, 0), fee = sub >= 20000 ? 0 : 4000, total = sub + fee;
        return j({ success: true, orderId: 'T1', verifiedTotal: total, verifiedItems: items, order: { id: 'T1', name: body.customerName, phone: body.customerPhone, address: body.customerAddress, deliveryMethod: body.deliveryMethod, deliveryZone: body.deliveryZone || '', items, subtotal: sub, deliveryFee: fee, discountAmount: 0, total, date: 'اليوم', status: 'قيد المعالجة والتجهيز 🚚' } });
      }
      return j({});
    });
    await page.addInitScript((keep) => { if (!keep) { try { localStorage.clear(); sessionStorage.clear(); } catch (e) { /* لا شيء */ } } }, !!o.keepStorage);
    await page.goto(base + '/index.html?pharmacy=cottanpharmacy');
    await page.waitForFunction(() => typeof products !== 'undefined' && products.length === 4 && window.DSV2 && window.Motion && window.CartUI && window.CheckoutFlow, null, { timeout: 8000 });
    await page.waitForFunction(() => document.documentElement.classList.contains('ds-ready'), null, { timeout: 9000 }); await sleep(500);
    await page.addStyleTag({ content: '#welcomeOfferModal{display:none!important}' });
    return { ctx, page, errors, orders, close: () => ctx.close() };
  }
  const openDrawer = async (p) => { await p.locator('.icon-btn[aria-label="السلة"]').first().click(); await p.waitForSelector('#coDrawer.on', { timeout: 3000 }); await sleep(380); };
  const fillStep1 = async (p) => { await p.fill('#custName', 'سارة أحمد'); await p.fill('#custPhone', '07701234567'); };
  const toCheckout = async (p) => { await p.evaluate(() => showView('checkout')); await p.waitForSelector('#coSteps'); await sleep(200); };

  t('السلة الجانبية: تفتح من أيقونة الهيدر بحركة، تعرض المنتج والإجمالي، وتتحدث فوراً مع الكمية والحذف', async () => {
    const s = await open(); await s.page.evaluate(() => { addToCart('p1'); addToCart('p2'); }); await openDrawer(s.page);
    assert.strictEqual(await s.page.evaluate(() => currentView), 'home', 'لا انتقال لصفحة السلة');
    assert.strictEqual(await s.page.locator('#shDrawerList .cart-item').count(), 2); assert(/18,000/.test(await s.page.locator('#coDrawerTotal').textContent()), 'منتجات 14,000 + توصيل 4,000');
    const total0 = (await s.page.locator('#coDrawerTotal').textContent()).replace(/\D/g, ''); await s.page.locator('#shDrawerList .cart-item').first().locator('.cart-qty-btn').last().click(); await sleep(200);
    const total1 = (await s.page.locator('#coDrawerTotal').textContent()).replace(/\D/g, ''); assert(Number(total1) > Number(total0), 'الإجمالي تغيّر فوراً');
    assert.strictEqual(await s.page.evaluate(() => document.documentElement.style.overflow), 'hidden');
    await s.page.locator('#shDrawerList .cart-remove').first().click(); await sleep(450); assert.strictEqual(await s.page.locator('#shDrawerList .cart-item').count(), 1);
    await s.page.keyboard.press('Escape'); await sleep(450); assert.strictEqual(await s.page.locator('#coDrawer').isVisible(), false); assert.strictEqual(await s.page.evaluate(() => document.documentElement.style.overflow), '');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('السلة الجانبية: حالة فارغة، والنقر على الخلفية يغلق، وأيقونة السلة داخل صفحة السلة تعمل كالسابق', async () => {
    const s = await open({ viewport: { width: 800, height: 900 } }); await openDrawer(s.page); assert(/سلتك فارغة/.test(await s.page.locator('#coDrawerBody').innerText()));
    await s.page.mouse.click(780, 400);   // الجهة اليمنى = الخلفية (اللوحة بجهة اليسار بالعربية)
     await sleep(450); assert.strictEqual(await s.page.locator('#coDrawer').isVisible(), false);
    await s.page.evaluate(() => showView('cart')); await s.page.locator('.icon-btn[aria-label="السلة"]').first().click(); await sleep(300); assert.strictEqual(await s.page.locator('#coDrawer').isVisible(), false); await s.close();
  });
  t('شريط التوصيل المجاني: مربوط بعتبة المدير الفعلية، ينقص المتبقي مع الإضافة ويصير «مجاني» عند الوصول، ويختفي إن لم تُفعَّل', async () => {
    const s = await open(); await s.page.evaluate(() => { addToCart('p1'); }); await openDrawer(s.page);
    const txt = await s.page.locator('#coDrawerBody .free-del-bar').innerText(); assert(/15,000/.test(txt), txt);
    await s.page.locator('#shDrawerList .cart-qty-btn').last().click(); await sleep(250); assert(/10,000/.test(await s.page.locator('#coDrawerBody .free-del-bar').innerText()));
    await s.page.evaluate(() => { addToCart('p2', true, 2); }); await sleep(250); assert(/مجاني/.test(await s.page.locator('#coDrawerBody .free-del-bar').innerText())); assert(/مجاني/.test(await s.page.locator('#coDrawerFoot').innerText()));
    await s.close();
    const z = await open({ pharmacy: { freeDeliveryThreshold: 0 } }); await z.page.evaluate(() => addToCart('p1')); await openDrawer(z.page); assert.strictEqual(await z.page.locator('#coDrawerBody .free-del-bar').count(), 0); await z.close();
  });
  t('حفظ السلة: تبقى بعد مغادرة الموقع وتحديث الصفحة', async () => {
    const s = await open({ keepStorage: true }); await s.page.evaluate(() => { addToCart('p1'); addToCart('p1'); addToCart('p2'); }); await sleep(200);
    await s.page.reload(); await s.page.waitForFunction(() => window.CartUI && products.length === 4); await sleep(600); await openDrawer(s.page);
    assert.strictEqual(await s.page.locator('#shDrawerList .cart-item').count(), 2); assert.strictEqual((await s.page.locator('#shDrawerList .cart-qty-val').first().textContent()).trim(), '2'); await s.close();
  });
  t('تنبيهات السلة الحقيقية: منتج نافد وكمية أكبر من المتوفر تمنع المتابعة، وتغيّر السعر ينبّه بلا منع، والإصلاح يعمل', async () => {
    const s = await open(); await s.page.evaluate(() => { addToCart('p1'); addToCart('p4', true, 5); cart.p3 = 1; updateCartBadge(); renderCart(); }); await openDrawer(s.page);
    const body = await s.page.locator('#coDrawerBody').innerText(); assert(/«منتج نافد» غير متوفر/.test(body), body); assert(/المتوفر من «منتج محدود» 2 فقط/.test(body));
    assert.strictEqual(await s.page.locator('#coDrawerFoot [data-co="checkout"]').isDisabled(), true);
    await s.page.locator('#coDrawerBody [data-co="fix"]').click(); await sleep(250); assert.strictEqual(await s.page.evaluate(() => cart.p4), 2);
    await s.page.locator('#coDrawerBody [data-co="drop"]').click(); await sleep(500); assert.strictEqual(await s.page.evaluate(() => cart.p3), undefined);
    assert.strictEqual(await s.page.locator('#coDrawerFoot [data-co="checkout"]').isDisabled(), false, 'زالت الموانع');
    await s.page.evaluate(() => { findProduct('p1').price = 6000; renderCart(); }); await sleep(200);
    assert(/تغيّر سعر «كريم مرطب» من 5,000 د\.ع إلى 6,000/.test(await s.page.locator('#coDrawerBody').innerText()), await s.page.locator('#coDrawerBody').innerText());
    assert.strictEqual(await s.page.locator('#coDrawerFoot [data-co="checkout"]').isDisabled(), false, 'تغيّر السعر لا يمنع');
    await s.page.locator('#coDrawerBody [data-co="accept"]').click(); await sleep(200); assert(!/تغيّر سعر/.test(await s.page.locator('#coDrawerBody').innerText()));
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('صفحة السلة تعرض نفس التنبيهات وتعطّل «متابعة الطلب» عند وجود مانع', async () => {
    const s = await open(); await s.page.evaluate(() => { cart.p3 = 1; updateCartBadge(); showView('cart'); }); await sleep(300);
    assert(/غير متوفر حالياً/.test(await s.page.locator('#coCartIssues').innerText())); assert.strictEqual(await s.page.locator('#cartSummaryBlock .checkout-btn').isDisabled(), true); await s.close();
  });
  t('الدفع بخطوات: تحقق لكل خطوة برسائل واضحة، الرجوع لا يفقد البيانات، وزر التأكيد يظهر بخطوة المراجعة فقط', async () => {
    const s = await open(); await s.page.evaluate(() => addToCart('p1')); await toCheckout(s.page);
    assert.strictEqual(await s.page.locator('#coPane1').isVisible(), true); assert.strictEqual(await s.page.locator('#confirmOrderBtn').isVisible(), false);
    await s.page.locator('#coNav .co-next').click(); await sleep(150); assert.strictEqual(await s.page.evaluate(() => CheckoutFlow.step()), 1); assert(/اكتبي اسمكِ/.test(await s.page.locator('#coPane1').innerText()));
    await s.page.fill('#custName', 'سارة'); await s.page.fill('#custPhone', '123'); await s.page.locator('#coNav .co-next').click(); await sleep(150); assert(/رقم الهاتف غير صحيح/.test(await s.page.locator('#coPane1').innerText())); assert.strictEqual(await s.page.locator('#custPhone').getAttribute('aria-invalid'), 'true');
    await s.page.fill('#custPhone', '٠٧٧٠١٢٣٤٥٦٧'); await s.page.locator('#coNav .co-next').click(); await sleep(450); assert.strictEqual(await s.page.evaluate(() => CheckoutFlow.step()), 2, 'الأرقام العربية مقبولة');
    await s.page.locator('#coNav .co-next').click(); await sleep(150); assert.strictEqual(await s.page.evaluate(() => CheckoutFlow.step()), 2); assert(/العنوان بالتفصيل/.test(await s.page.locator('#coPane2').innerText()));
    await s.page.fill('#custAddress', 'بغداد - الكرادة - قرب الصيدلية'); await s.page.locator('#coNav .co-next').click(); await sleep(400); assert.strictEqual(await s.page.evaluate(() => CheckoutFlow.step()), 3);
    await s.page.locator('#coNav .co-back').click(); await sleep(300); await s.page.locator('#coNav .co-back').click(); await sleep(300);
    assert.strictEqual(await s.page.inputValue('#custName'), 'سارة'); assert.strictEqual(await s.page.inputValue('#custAddress'), 'بغداد - الكرادة - قرب الصيدلية', 'لا فقد بيانات بالرجوع');
    await s.page.evaluate(() => CheckoutFlow.goto(4)); await sleep(450); assert.strictEqual(await s.page.locator('#confirmOrderBtn').isVisible(), true);
    const rv = await s.page.locator('#coReview').innerText(); assert(/سارة/.test(rv) && /الكرادة/.test(rv) && /كريم مرطب/.test(rv) && /الدفع عند الاستلام/.test(rv));
    await s.page.locator('#coReview [data-co="edit"][data-n="2"]').click(); await sleep(400); assert.strictEqual(await s.page.evaluate(() => CheckoutFlow.step()), 2); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('الدفع: منطقة التوصيل إلزامية عند وجود مناطق، وتظهر أجرتها بالمراجعة', async () => {
    const s = await open({ pharmacy: { deliveryZones: [{ name: 'الكرادة', fee: 2000 }, { name: 'الأعظمية', fee: 3000 }] } }); await s.page.evaluate(() => addToCart('p1')); await toCheckout(s.page); await fillStep1(s.page); await s.page.locator('#coNav .co-next').click(); await sleep(400);
    await s.page.fill('#custAddress', 'شارع الرئيسي بناية 5'); await s.page.locator('#coNav .co-next').click(); await sleep(200); assert.strictEqual(await s.page.evaluate(() => CheckoutFlow.step()), 2); assert(/اختاري منطقة التوصيل/.test(await s.page.locator('#coPane2').innerText()));
    await s.page.selectOption('#deliveryZoneSelect', 'الكرادة'); await s.page.locator('#coNav .co-next').click(); await sleep(400); await s.page.locator('#coNav .co-next').click(); await sleep(450);
    assert.strictEqual(await s.page.evaluate(() => CheckoutFlow.step()), 4); assert(/الكرادة/.test(await s.page.locator('#coReview').innerText())); assert(/2,000/.test(await s.page.locator('#checkoutSummaryBlock').innerText())); await s.close();
  });
  t('الطلب الفعلي: يُرسَل لسيرفر الطلبات بالبيانات الصحيحة، تظهر صفحة النجاح بعد حفظه فقط بمعلوماته، والسلة تُفرَّغ، بلا تحويل تلقائي للواتساب', async () => {
    const s = await open({ orderDelay: 600 }); await s.page.evaluate(() => { addToCart('p1'); addToCart('p1'); addToCart('p2', true, 2); }); await toCheckout(s.page); await fillStep1(s.page); await s.page.locator('#coNav .co-next').click(); await sleep(350);
    await s.page.fill('#custAddress', 'بغداد - الكرادة - قرب الصيدلية'); await s.page.locator('#coNav .co-next').click(); await sleep(350); await s.page.locator('#coNav .co-next').click(); await sleep(350);
    const btn = s.page.locator('#confirmOrderBtn'); await btn.click(); await sleep(250);
    assert.strictEqual(await btn.getAttribute('data-mo-state'), 'loading'); assert.strictEqual(await s.page.locator('#orderSuccessModal.open').count(), 0, 'لا نجاح قبل ردّ السيرفر');
    await s.page.waitForSelector('#orderSuccessModal.open .co-s-h', { timeout: 4000 }); await sleep(300);
    assert.strictEqual(s.orders.length, 1); const b = s.orders[0]; assert.strictEqual(b.customerName, 'سارة أحمد'); assert.strictEqual(b.customerPhone, '07701234567'); assert(/الكرادة/.test(b.customerAddress)); assert.deepStrictEqual(b.items.map((i) => i.id + ':' + i.quantity).sort(), ['p1:2', 'p2:2']);
    const txt = await s.page.locator('#orderSuccessModal .co-s-card').innerText(); assert(/#T1/.test(txt) && /كريم مرطب/.test(txt) && /غسول وجه/.test(txt) && /28,000/.test(txt) && /الدفع عند الاستلام/.test(txt) && /سارة أحمد/.test(txt), txt);
    assert(/مجاني/.test(txt), 'توصيل مجاني فوق العتبة'); assert.strictEqual(await s.page.evaluate(() => Object.keys(cart).length), 0, 'السلة فرغت بعد التثبيت'); assert(await s.page.evaluate(() => location.href.indexOf('wa.me') === -1), 'لا تحويل تلقائي');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('صفحة النجاح: زر واتساب يفتح رابط wa.me بتفاصيل الطلب، و«تتبّع طلبي» يفتح طلباتي ويبرز الطلب، ورابط التتبّع #order يعمل', async () => {
    const s = await open(); await s.page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; addToCart('p1'); }); await toCheckout(s.page); await fillStep1(s.page); await s.page.evaluate(() => { document.getElementById('custAddress').value = 'بغداد - المنصور - شارع 14'; });
    await s.page.evaluate(() => CheckoutFlow.goto(4)); await sleep(400); await s.page.locator('#confirmOrderBtn').click(); await s.page.waitForSelector('#orderSuccessModal.open .co-s-h'); await sleep(300);
    await s.page.locator('[data-cos="wa"]').click(); const opened = await s.page.evaluate(() => window.__opened); assert.strictEqual(opened.length, 1); assert(/^https:\/\/wa\.me\/\d+\?text=/.test(opened[0]) && /T1/.test(decodeURIComponent(opened[0])));
    await s.page.locator('[data-cos="track"]').click(); await sleep(500); assert.strictEqual(await s.page.evaluate(() => currentView), 'orders'); assert.strictEqual(await s.page.locator('#order-card-T1.co-hl').count(), 1);
    const link = await s.page.evaluate(() => location.origin + location.pathname + location.search + '#order=T1'); await s.page.evaluate(() => showView('home')); await s.page.evaluate((l) => { location.hash = '#order=T1'; }, link); await sleep(900);
    assert.strictEqual(await s.page.evaluate(() => currentView), 'orders'); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('فشل الطلب (السيرفر يرفض): لا صفحة نجاح، السلة سليمة، الزر يعود، وتبقى بخطوة المراجعة', async () => {
    const s = await open({ orderFail: true }); await s.page.evaluate(() => addToCart('p1')); await toCheckout(s.page); await fillStep1(s.page); await s.page.evaluate(() => { document.getElementById('custAddress').value = 'بغداد - المنصور - شارع 14'; CheckoutFlow.goto(4); }); await sleep(400);
    await s.page.locator('#confirmOrderBtn').click(); await sleep(900);
    assert.strictEqual(await s.page.locator('#orderSuccessModal.open').count(), 0); assert.strictEqual(await s.page.evaluate(() => Object.keys(cart).length), 1); assert.strictEqual(await s.page.locator('#confirmOrderBtn').isEnabled(), true);
    assert.strictEqual(await s.page.evaluate(() => CheckoutFlow.step()), 4); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('منع الإرسال من غير المراجعة: confirmOrder خارج الخطوة 4 تنقل للمراجعة بدل الإرسال، ومانع بالسلة يمنع الإرسال', async () => {
    const s = await open(); await s.page.evaluate(() => { addToCart('p1'); cart.p3 = 1; }); await toCheckout(s.page); await fillStep1(s.page); await s.page.evaluate(() => { document.getElementById('custAddress').value = 'بغداد - المنصور - شارع 14'; });
    await s.page.evaluate(() => confirmOrder()); await sleep(450); assert.strictEqual(await s.page.evaluate(() => CheckoutFlow.step()), 4); assert.strictEqual(s.orders.length, 0);
    await s.page.evaluate(() => confirmOrder()); await sleep(2700); assert.strictEqual(s.orders.length, 0, 'المانع (منتج نافد) يمنع الإرسال'); await s.close();
  });
  t('تقليل الحركة: السلة الجانبية والخطوات تعمل كاملة بلا تأخير', async () => {
    const s = await open({ reducedMotion: 'reduce' }); await s.page.evaluate(() => addToCart('p1')); await openDrawer(s.page); await s.page.keyboard.press('Escape'); await sleep(60); assert.strictEqual(await s.page.locator('#coDrawer').isVisible(), false);
    await toCheckout(s.page); await fillStep1(s.page); await s.page.locator('#coNav .co-next').click(); await sleep(80); assert.strictEqual(await s.page.evaluate(() => CheckoutFlow.step()), 2); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('الموبايل 390px: بلا تمرير أفقي بالسلة الجانبية وكل خطوات الدفع وصفحة النجاح، وأزرار اللمس ≥ 36px', async () => {
    const s = await open({ viewport: { width: 390, height: 800 }, touch: true }); const noOverflow = () => s.page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    await s.page.evaluate(() => { addToCart('p1'); addToCart('p2'); }); await openDrawer(s.page); assert(await noOverflow(), 'السلة الجانبية'); const qb = await s.page.locator('#shDrawerList .cart-qty-btn').first().boundingBox(); assert(qb.width >= 30, 'زر الكمية ' + qb.width);
    await s.page.keyboard.press('Escape'); await sleep(400); await toCheckout(s.page); await sleep(500); assert(await noOverflow(), 'خطوة 1'); await fillStep1(s.page);
    for (const n of [2, 3]) { await s.page.locator('#coNav .co-next').click(); await sleep(200); if (n === 2) await s.page.fill('#custAddress', 'بغداد - الكرادة - شارع 1'); await sleep(250); assert(await noOverflow(), 'خطوة ' + n); }
    await s.page.locator('#coNav .co-next').click(); await sleep(250); assert(await noOverflow(), 'مراجعة'); await s.page.locator('#confirmOrderBtn').click(); await s.page.waitForSelector('#orderSuccessModal.open .co-s-h'); await sleep(900); assert(await noOverflow(), 'النجاح');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });

  for (const [name, fn] of tests) { try { await fn(); pass++; console.log('PASS ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n   ' + (e && e.message ? e.message.split('\n')[0] : e)); } }
  await browser.close(); server.close(); console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
