/* run-grid-tests.cjs — شبكة المنتجات: لا تمرير أفقي، لا قصّ، لا تداخل بين البطاقات، والزر والسعر داخل البطاقة،
   ببيانات قاسية (أسماء طويلة جداً، سعر بـ10 خانات، إنجليزي/عربي، بلا صورة، نافد) وبعروض وأنماط بطاقات مختلفة. */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
if (!pw || !fs.existsSync(pw.chromium.executablePath())) { console.log('(تخطّي: Playwright/Chromium غير متوفر)\n\nالنتيجة: 0 نجح | 0 فشل'); process.exit(0); }
const ROOT = __dirname, MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = [path.join(ROOT, u), path.join(ROOT, 'public', u)].find((c) => c.startsWith(ROOT) && fs.existsSync(c) && fs.statSync(c).isFile()); if (!f) { res.writeHead(404); return res.end('nf'); } let b = fs.readFileSync(f); if (path.basename(f) === 'app-config.js') b = Buffer.from(b.toString('utf8').replace('SPLASH_MIN_MS: 3500', 'SPLASH_MIN_MS: 0')); res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const FB = "(function(){var a=new Proxy({},{get:function(t,k){if(k==='currentUser')return null;if(k==='onAuthStateChanged')return function(cb){setTimeout(function(){cb(null)},0);return function(){}};return function(){return Promise.resolve({user:null})}}});window.firebase={initializeApp:function(){},auth:Object.assign(function(){return a},{GoogleAuthProvider:function(){}}),apps:[]};})();";
const LONG = 'كريم مرطب مكثف للوجه والجسم بخلاصة الألوفيرا وفيتامين E للبشرة الجافة والحساسة جداً 500 مل عبوة اقتصادية';
const P = [
  { id: 'p1', name: 'كريم مرطب', price: 5000, brand: 'Nivea', category: 'c1', inStock: true, stockQuantity: 20, imageUrl: 'https://img.test/a.png', description: 'قصير' },
  { id: 'p2', name: LONG, price: 1234567890, oldPrice: 2234567890, brand: 'Cetaphil Gentle Skin Cleanser Extra Long Brand', category: 'c1', inStock: true, stockQuantity: 3, imageUrl: 'https://img.test/b.png', description: LONG + ' ' + LONG },
  { id: 'p3', name: 'Panadol Extra Advance 500mg 24 Tablets Strip Pack', price: 12000, oldPrice: 15000, category: 'c1', inStock: false, stockQuantity: 0 },
  { id: 'p4', name: 'شامبو', price: 6000, category: 'c1', inStock: true, stockQuantity: 9, imageUrl: 'https://img.test/d.png', oldPrice: 8000 },
  { id: 'p5', name: 'بنادول اكسترا Extra', price: 2500, category: 'c1', inStock: true, stockQuantity: 40, imageUrl: 'https://img.test/e.png', description: LONG },
  { id: 'p6', name: LONG, price: 3000, category: 'c1', inStock: true, stockQuantity: 12, imageUrl: 'https://img.test/f.png' },
  { id: 'p7', name: 'ق', price: 1, category: 'c1', inStock: true, stockQuantity: 12 },
  { id: 'p8', name: 'معجون اسنان', price: 3000, category: 'c1', inStock: true, stockQuantity: 12, imageUrl: 'https://img.test/f.png' }
];
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
  async function open(width, attrs) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: 'ar' }), page = await ctx.newPage();
    await page.route('https://www.gstatic.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FB }));
    await page.route('https://img.test/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
    await page.route(/\/api\//, (r) => { const u = r.request().url(), j = (x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) }); if (/api\/storefront/.test(u)) return j({ pharmacy: { name: 'صيدلية', primaryColor: '#445566' }, categories: [{ id: 'c1', label: 'العناية', order: 1 }] }); if (/api\/catalog/.test(u)) return j(P); return j({}); });
    await page.addInitScript(() => { try { localStorage.clear(); } catch (e) { /* لا شيء */ } });
    await page.goto(base + '/index.html?pharmacy=cottanpharmacy');
    await page.waitForFunction((k) => typeof products !== 'undefined' && products.length === k && document.documentElement.classList.contains('ds-ready'), P.length, { timeout: 15000 });
    await page.addStyleTag({ content: '#welcomeOfferModal{display:none!important}' });
    await page.evaluate((a) => { Object.keys(a || {}).forEach((k) => document.documentElement.setAttribute(k, a[k])); showView('home'); renderProductGrid('bestSellersGrid', products); }, attrs || {});
    await page.waitForTimeout(700); return { ctx, page };
  }
  const probe = (page) => page.evaluate(() => {
    const g = document.getElementById('bestSellersGrid'), gr = g.getBoundingClientRect(), issues = [];
    const cards = [...g.querySelectorAll('.product-card')], rs = cards.map((c) => c.getBoundingClientRect());
    cards.forEach((c, i) => { const cr = rs[i];
      if (cr.right > gr.right + 1 || cr.left < gr.left - 1) issues.push('بطاقة ' + i + ' خارج الشبكة');
      c.querySelectorAll('.p-bag-btn,.p-price,.p-oldprice,.p-name,.product-thumb').forEach((e) => { const er = e.getBoundingClientRect(); if (er.width && (er.bottom > cr.bottom + 1 || er.right > cr.right + 1 || er.left < cr.left - 1)) issues.push('عنصر ' + e.className + ' خارج بطاقة ' + i); });
      for (let j = i + 1; j < cards.length; j++) { const a = rs[i], b = rs[j]; if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2) issues.push('تداخل ' + i + '/' + j); }
    });
    return { n: cards.length, hs: document.documentElement.scrollWidth - innerWidth, vw: innerWidth, gridW: gr.width, issues };
  });
  for (const w of [320, 390, 768, 1280]) for (const [label, attrs] of [['الافتراضي', {}], ['ناعمة', { 'data-lk-card': 'soft' }], ['مؤطّرة', { 'data-lk-card': 'outline' }], ['قائمة', { 'data-lk-card': 'row' }]]) {
    t('شبكة المنتجات ' + w + 'px — بطاقة ' + label + ': بلا تمرير أفقي ولا قصّ ولا تداخل', async () => {
      const s = await open(w, attrs); const r = await probe(s.page); await s.ctx.close();
      assert.strictEqual(r.n, P.length); assert.deepStrictEqual(r.issues, []); assert(r.hs <= 1, 'تمرير أفقي ' + r.hs + 'px');
    });
  }
  for (const [n, f] of tests) { try { await f(); pass++; console.log('PASS ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + (e && e.message)); } }
  await browser.close(); server.close(); console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
