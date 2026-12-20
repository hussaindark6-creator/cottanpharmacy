/* run-smooth-tests.cjs — Smooth Mode: زر الزبون، الحفظ المحلي، تقليل الحركة من النظام، قفل المدير، تأثير فعلي على CSS، وإيقاف بلا كسر */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);
const ctx0 = {}; vm.createContext(ctx0); vm.runInContext(fs.readFileSync(path.join(__dirname, 'look-registry.js'), 'utf8'), ctx0);
t('المعيار: smooth_ui يقبل show/hide فقط ويعود إلى show', () => {
  const R = ctx0.LookRegistry; assert.strictEqual(R.normalizeLook({ smooth_ui: 'hide' }).smooth_ui, 'hide'); assert.strictEqual(R.normalizeLook({ smooth_ui: 'x' }).smooth_ui, 'show'); assert.strictEqual(R.normalizeLook({}).smooth_ui, 'show');
});
t('الووركر المولَّد يعرف smooth_ui', () => assert(/smooth_ui/.test(fs.readFileSync(path.join(__dirname, 'worker.js'), 'utf8'))));
const ROOT = __dirname, MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = [path.join(ROOT, u), path.join(ROOT, 'public', u)].find((c) => c.startsWith(ROOT) && fs.existsSync(c) && fs.statSync(c).isFile()); if (!f) { res.writeHead(404); return res.end('nf'); } let b = fs.readFileSync(f); if (path.basename(f) === 'app-config.js') b = Buffer.from(b.toString('utf8').replace('SPLASH_MIN_MS: 3500', 'SPLASH_MIN_MS: 0')); res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); });
const FB = "(function(){var a=new Proxy({},{get:function(t,k){if(k==='currentUser')return null;if(k==='onAuthStateChanged')return function(cb){setTimeout(function(){cb(null)},0);return function(){}};return function(){return Promise.resolve({user:null})}}});window.firebase={initializeApp:function(){},auth:Object.assign(function(){return a},{GoogleAuthProvider:function(){}}),apps:[]};})();";
(async () => {
  if (!pw || !fs.existsSync(pw.chromium.executablePath())) console.log('(تخطّي اختبارات المتصفح: Playwright/Chromium غير متوفر)');
  else {
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
    const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
    const open = async (o = {}) => {
      const ctx = o.ctx || await browser.newContext({ viewport: { width: 390, height: 800 }, locale: 'ar', reducedMotion: o.reduced ? 'reduce' : 'no-preference' }), page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
      await page.route('https://www.gstatic.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FB }));
      await page.route(/\/api\//, (r) => { const u = r.request().url(), j = (x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) }); if (/api\/storefront/.test(u)) return j({ pharmacy: { name: 'صيدلية', primaryColor: '#445566', look: o.look || {} }, categories: [] }); if (/api\/catalog/.test(u)) return j([]); return j({}); });
      await page.goto(base + '/index.html?pharmacy=cottanpharmacy'); await page.waitForFunction(() => window.SmoothMode && document.documentElement.classList.contains('ds-ready'), null, { timeout: 15000 });
      await page.addStyleTag({ content: '#welcomeOfferModal{display:none!important}' }); return { ctx, page, errors };
    };
    const st = (p) => p.evaluate(() => ({ sm: document.documentElement.getAttribute('data-smooth'), off: document.documentElement.hasAttribute('data-mo-off'), sb: getComputedStyle(document.documentElement).scrollBehavior, btn: !!document.getElementById('smToggle'), dis: !!(document.getElementById('smToggle') || {}).disabled }));
    const cardMove = async (p) => { await p.evaluate(() => { const c = document.createElement('div'); c.className = 'product-card'; c.id = 'tcard'; c.style.cssText = 'position:fixed;top:120px;inset-inline-start:40px;width:150px;height:150px'; document.body.appendChild(c); }); await p.hover('#tcard'); await p.waitForTimeout(450); return p.evaluate(() => getComputedStyle(document.getElementById('tcard')).transform); };
    t('الافتراضي: مفعّل، الزر ظاهر، التمرير ناعم، وتأثير المرور الأصلي للبطاقة يعمل (ولا تتجاوز السلاسة ضبط المدير)', async () => {
      const s = await open(); const r = await st(s.page); assert.deepStrictEqual([r.sm, r.off, r.sb, r.btn, r.dis], ['on', false, 'smooth', true, false]);
      const tr = await cardMove(s.page); assert(/matrix\(1, 0, 0, 1, 0, -\d/.test(tr), 'transform=' + tr); assert.deepStrictEqual(s.errors, []); await s.ctx.close();
    });
    t('الإيقاف بالزر: data-mo-off + تمرير فوري + لا ارتفاع بالـhover، ويُحفظ بعد إعادة التحميل، وإعادة التشغيل تعمل', async () => {
      const s = await open(); await s.page.click('#smToggle'); let r = await st(s.page); assert.deepStrictEqual([r.sm, r.off, r.sb], ['off', true, 'auto']);
      const tr = await cardMove(s.page); assert(tr === 'none' || /matrix\(1, 0, 0, 1, 0, 0\)/.test(tr), 'transform=' + tr);
      const s2 = await open({ ctx: s.ctx }); r = await st(s2.page); assert.deepStrictEqual([r.sm, r.off], ['off', true], 'الاختيار لم يُحفظ');
      await s2.page.click('#smToggle'); r = await st(s2.page); assert.deepStrictEqual([r.sm, r.off, r.sb], ['on', false, 'smooth']); assert.deepStrictEqual(s.errors.concat(s2.errors), []); await s.ctx.close();
    });
    t('تقليل الحركة من النظام: مُوقَف تلقائياً والزر معطّل ولا يمكن تجاوزه', async () => {
      const s = await open({ reduced: true }); let r = await st(s.page); assert.deepStrictEqual([r.sm, r.off, r.sb, r.dis], ['off', true, 'auto', true]);
      await s.page.evaluate(() => window.SmoothMode.set(true)); r = await st(s.page); assert.strictEqual(r.sm, 'off'); await s.ctx.close();
    });
    t('مستوى الحركة «بلا حركة» من المدير يقفل السلاسة، وsmooth_ui=hide يخفي الزر فقط', async () => {
      let s = await open({ look: { motion: 'off' } }); let r = await st(s.page); assert.deepStrictEqual([r.sm, r.dis], ['off', true]); await s.ctx.close();
      s = await open({ look: { smooth_ui: 'hide' } }); r = await st(s.page); assert.deepStrictEqual([r.sm, r.btn], ['on', false]); await s.ctx.close();
    });
    t('الإيقاف لا يكسر الوظائف: تبديل العروض والفتح والإغلاق والتمرير يعملان بلا أخطاء', async () => {
      const s = await open(); await s.page.click('#smToggle');
      await s.page.evaluate(() => { showView('categories'); showView('home'); }); await s.page.waitForTimeout(200);
      assert(await s.page.evaluate(() => document.querySelector('.view.active') && getComputedStyle(document.querySelector('.view.active')).opacity === '1'));
      await s.page.evaluate(() => window.scrollTo(0, 400)); await s.page.waitForTimeout(100); assert.deepStrictEqual(s.errors, []); await s.ctx.close();
    });
    tests.push(['__close', async () => { await browser.close(); server.close(); }]);
  }
  for (const [n, f] of tests) { if (n === '__close') { await f(); continue; } try { await f(); pass++; console.log('PASS ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + (e && e.message)); } }
  console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
