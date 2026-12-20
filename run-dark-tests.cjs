/* run-dark-tests.cjs — الوضع الليلي: off/toggle/default، حفظ خيار الزبون، ألوان المدير المخصّصة، وعدم التأثير على الفاتح */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
if (!pw || !fs.existsSync(pw.chromium.executablePath())) { console.log('(تخطّي: Playwright/Chromium غير متوفر)\n\nالنتيجة: 0 نجح | 0 فشل'); process.exit(0); }
const ROOT = __dirname, MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = [path.join(ROOT, u), path.join(ROOT, 'public', u)].find((c) => c.startsWith(ROOT) && fs.existsSync(c) && fs.statSync(c).isFile()); if (!f) { res.writeHead(404); return res.end('nf'); } let b = fs.readFileSync(f); if (path.basename(f) === 'app-config.js') b = Buffer.from(b.toString('utf8').replace('SPLASH_MIN_MS: 3500', 'SPLASH_MIN_MS: 0')); res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); });
const FB = "(function(){var a=new Proxy({},{get:function(t,k){if(k==='currentUser')return null;if(k==='onAuthStateChanged')return function(cb){setTimeout(function(){cb(null)},0);return function(){}};return function(){return Promise.resolve({user:null})}}});window.firebase={initializeApp:function(){},auth:Object.assign(function(){return a},{GoogleAuthProvider:function(){}}),apps:[]};})();";
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
  async function open(ctx0) {
    const ctx = ctx0 || await browser.newContext({ viewport: { width: 390, height: 800 }, locale: 'ar' }), page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.route('https://www.gstatic.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FB }));
    await page.route(/\/api\//, (r) => { const u = r.request().url(), j = (x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) }); if (/api\/storefront/.test(u)) return j({ pharmacy: { name: 'صيدلية', primaryColor: '#445566' }, categories: [] }); if (/api\/catalog/.test(u)) return j([]); return j({}); });
    await page.goto(base + '/index.html?pharmacy=cottanpharmacy'); await page.waitForFunction(() => window.DarkMode && document.documentElement.classList.contains('ds-ready'), null, { timeout: 15000 });
    await page.addStyleTag({ content: '#welcomeOfferModal{display:none!important}' }); return { ctx, page, errors };
  }
  const th = (p) => p.evaluate(() => document.documentElement.getAttribute('data-theme'));
  t('الملف يُحمَّل بلا أخطاء وDarkMode معرَّف', async () => { const s = await open(); assert.strictEqual(typeof s.page.evaluate, 'function'); assert.deepStrictEqual(s.errors, []); await s.ctx.close(); });
  t('off: لا زر ولا أسلوب ليلي، والمتجر فاتح', async () => {
    const s = await open(); await s.page.evaluate(() => DarkMode.apply({ dark_mode: 'off' }));
    assert.strictEqual(await s.page.locator('#dmToggle').count(), 0); assert.strictEqual(await s.page.locator('#dmStyle').count(), 0); assert.strictEqual(await th(s.page), 'light'); await s.ctx.close();
  });
  t('toggle: يبدأ فاتحاً، الزر ظاهر، الضغط يقلب فعلياً ويغيّر ألوان الصفحة، ويُحفظ بعد إعادة التحميل', async () => {
    const s = await open(); await s.page.evaluate(() => { localStorage.removeItem('qotn_dm_pref'); DarkMode.apply({ dark_mode: 'toggle' }); });
    assert.strictEqual(await th(s.page), 'light'); assert(await s.page.locator('#dmToggle').isVisible());
    const light = await s.page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    await s.page.click('#dmToggle'); assert.strictEqual(await th(s.page), 'dark');
    const dark = await s.page.evaluate(() => getComputedStyle(document.body).backgroundColor); assert.notStrictEqual(light, dark);
    const lum = (c) => { const m = c.match(/\d+/g).map(Number); return (m[0] + m[1] + m[2]) / 3; }; assert(lum(dark) < 60, 'الخلفية الليلية غير داكنة: ' + dark);
    const ink = await s.page.evaluate(() => getComputedStyle(document.body).color); assert(lum(ink) > 180, 'نص الوضع الليلي غير فاتح: ' + ink);
    const s2 = await open(s.ctx); await s2.page.evaluate(() => DarkMode.apply({ dark_mode: 'toggle' })); assert.strictEqual(await th(s2.page), 'dark', 'خيار الزبون لم يُحفظ');
    await s2.page.click('#dmToggle'); assert.strictEqual(await th(s2.page), 'light'); assert.deepStrictEqual(s.errors.concat(s2.errors), []); await s.ctx.close();
  });
  t('default: ليلي افتراضياً لزبون جديد ويمكنه التبديل', async () => {
    const s = await open(); await s.page.evaluate(() => { localStorage.removeItem('qotn_dm_pref'); DarkMode.apply({ dark_mode: 'default' }); });
    assert.strictEqual(await th(s.page), 'dark'); await s.page.click('#dmToggle'); assert.strictEqual(await th(s.page), 'light'); await s.ctx.close();
  });
  t('ألوان المدير المخصّصة (bg/card/ink) تُطبَّق فعلاً بالوضع الليلي ولا تؤثر بالفاتح', async () => {
    const s = await open(); await s.page.evaluate(() => { localStorage.setItem('qotn_dm_pref', 'dark'); DarkMode.apply({ dark_mode: 'toggle', dark: { bg: '#101a2b', card: '#1b2940', ink: '#f0e6d2' } }); });
    const v = await s.page.evaluate(() => { const c = getComputedStyle(document.documentElement); return [c.getPropertyValue('--paper').trim(), c.getPropertyValue('--card').trim(), c.getPropertyValue('--ink').trim(), getComputedStyle(document.body).backgroundColor]; });
    assert.deepStrictEqual(v, ['#101a2b', '#1b2940', '#f0e6d2', 'rgb(16, 26, 43)']);
    await s.page.click('#dmToggle'); const l = await s.page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--paper').trim()); assert.notStrictEqual(l, '#101a2b'); await s.ctx.close();
  });
  for (const [n, f] of tests) { try { await f(); pass++; console.log('PASS ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + (e && e.message)); } }
  await browser.close(); server.close(); console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
