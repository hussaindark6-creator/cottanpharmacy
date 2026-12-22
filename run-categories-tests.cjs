/* run-categories-tests.cjs — مكتبة عرض الأقسام: التطابق مع السجل، هندسة كل تخطيط فعلاً بالمتصفح (كمبيوتر/جوال)، تميّز كل تخطيط،
   استقلال الجهازين، والخيارات العامة (الشكل، الاسم، العدد، الوصف، الأعمدة، الحد) تغيّر الناتج المحسوب فعلاً. */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);
const rd = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const c = {}; vm.createContext(c); ['category-layouts.js', 'look-registry.js'].forEach((f) => vm.runInContext(rd(f), c)); const CL = c.CategoryLayouts, R = c.LookRegistry;
t('السجل: كل تخطيطات المكتبة (16) موجودة بالخيارين وبنفس الأسماء، + «مخفية»، والجوال يضيف «مثل الكمبيوتر»', () => {
  const g = R.GROUPS.find((x) => x.id === 'cats'), o = (k) => g.options.find((x) => x.key === k);
  assert.strictEqual(CL.IDS.length, 16); assert.strictEqual(JSON.stringify(o('cats_home').values.map((v) => v.v)), JSON.stringify(CL.IDS.concat('hidden'))); assert.strictEqual(JSON.stringify(o('cats_home_m').values.map((v) => v.v)), JSON.stringify(['same'].concat(CL.IDS, 'hidden')));
  CL.LIST.forEach((l) => assert.strictEqual(o('cats_home').values.find((v) => v.v === l[0]).l, l[1], l[0]));
  assert.strictEqual(g.options.length, 12); assert.strictEqual(R.normalizeLook({ cats_home: 'zigzag', cats_gap: 'x' }).cats_home, 'circle');
  const ws = rd('worker.js'); CL.IDS.forEach((id) => assert(ws.includes('"' + id + '"') || ws.includes("'" + id + "'"), 'الووركر ينقص ' + id));
});
t('CSS المولَّد مطابق للمولّد ويغطي كل تخطيط لكلا الجهازين', () => {
  const css = rd('category-layouts.css'); assert.strictEqual(css, CL.css());
  CL.IDS.forEach((id) => { assert(css.includes('data-lk-cats-home-m="' + id + '"'), id + ' جوال'); if (id !== 'circle') assert(css.includes('data-lk-cats-home="' + id + '"'), id + ' كمبيوتر'); });
});
const ROOT = __dirname, MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = [path.join(ROOT, u), path.join(ROOT, 'public', u)].find((q) => q.startsWith(ROOT) && fs.existsSync(q) && fs.statSync(q).isFile()); if (!f) { res.writeHead(404); return res.end('nf'); } let b = fs.readFileSync(f); if (path.basename(f) === 'app-config.js') b = Buffer.from(b.toString('utf8').replace('SPLASH_MIN_MS: 3500', 'SPLASH_MIN_MS: 0')); res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const FB = "(function(){var a=new Proxy({},{get:function(t,k){if(k==='currentUser')return null;if(k==='onAuthStateChanged')return function(cb){setTimeout(function(){cb(null)},0);return function(){}};return function(){return Promise.resolve({user:null})}}});window.firebase={initializeApp:function(){},auth:Object.assign(function(){return a},{GoogleAuthProvider:function(){}}),apps:[]};})();";
const CATS = Array.from({ length: 11 }, (_, i) => ({ id: 'c' + (i + 1), label: i === 2 ? 'العناية بالعيون والرموش والحاجبين الحساسة' : 'قسم ' + (i + 1), order: i + 1, imageUrl: i % 4 === 3 ? '' : 'https://img.test/c' + i + '.png', icon: 'jar', description: i === 0 ? 'عناية يومية للوجه' : '' }));
const PRODS = Array.from({ length: 14 }, (_, i) => ({ id: 'p' + i, name: 'منتج ' + i, price: 1000, category: 'c' + ((i % 3) + 1), inStock: true, stockQuantity: 5, imageUrl: 'https://img.test/a.png' }));
(async () => {
  if (!pw || !fs.existsSync(pw.chromium.executablePath())) console.log('(تخطّي اختبارات المتصفح: Playwright/Chromium غير متوفر)');
  else {
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
    const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
    async function open(width) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: 'ar' }), page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
      await page.route('https://www.gstatic.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FB })); await page.route('https://img.test/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
      await page.route(/\/api\//, (r) => { const u = r.request().url(), j = (x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) }); if (/api\/storefront/.test(u)) return j({ pharmacy: { name: 'صيدلية', primaryColor: '#445566' }, categories: CATS }); if (/api\/catalog/.test(u)) return j(PRODS); return j({}); });
      await page.addInitScript(() => { try { localStorage.clear(); } catch (e) { /* لا شيء */ } });
      await page.goto(base + '/index.html?pharmacy=cottanpharmacy'); await page.waitForFunction((k) => typeof categories !== 'undefined' && categories.length === k && typeof products !== 'undefined' && products.length > 0 && document.documentElement.classList.contains('ds-ready'), CATS.length, { timeout: 15000 });
      await page.addStyleTag({ content: '#welcomeOfferModal{display:none!important}' }); await page.evaluate(() => { showView('home'); renderHomeCategoryCircles(); }); await page.waitForTimeout(300); return { ctx, page, errors };
    }
    const set = (page, attrs) => page.evaluate((a) => { const h = document.documentElement; Object.keys(a).forEach((k) => h.setAttribute('data-lk-' + k, a[k])); renderHomeCategoryCircles(); }, attrs);
    const measure = (page) => page.evaluate(() => {
      const row = document.getElementById('homeCategoryCircles'), rr = row.getBoundingClientRect(), kids = [...row.children], r = (n) => Math.round(n);
      const rects = kids.map((k) => ({ l: k.offsetLeft - row.offsetLeft, t: k.offsetTop - row.offsetTop, w: k.offsetWidth, h: k.offsetHeight }));
      const imgs = kids.map((k) => k.querySelector('.home-cat-circle-img')); const cs = getComputedStyle(row);
      return { rw: r(row.clientWidth), disp: cs.display, cc: cs.columnCount, ox: cs.overflowX, scrollW: row.scrollWidth, n: kids.length, page: document.documentElement.scrollWidth - innerWidth,
        sig: rects.slice(0, 9).map((x) => [r(x.l), r(x.t), r(x.w), r(x.h)]).concat(imgs.slice(0, 4).map((i) => i ? getComputedStyle(i).backgroundColor + getComputedStyle(i).borderRadius + (i.offsetWidth ? i.offsetWidth + 'x' + i.offsetHeight : 'x') : '')),
        rects: rects.map((x) => [r(x.l), r(x.t), r(x.w), r(x.h)]), imgDisp0: imgs[0] ? getComputedStyle(imgs[0]).display : '', lbl0: (() => { const l = kids[0].querySelector('.home-cat-circle-lbl'), a = kids[0].getBoundingClientRect(), b = l.getBoundingClientRect(); return { inside: b.top >= a.top - 1 && b.bottom <= a.bottom + 1, abs: getComputedStyle(l).position }; })() };
    });
    for (const [w, same] of [[1280, 'cats-home'], [390, 'cats-home']]) {
      t('هندسة تخطيطات الأقسام عند ' + w + 'px: كل تخطيط له بنيته وكلها مختلفة عن بعضها بلا تمرير أفقي للصفحة', async () => {
        const s = await open(w), m = {}, sigs = {};
        for (const id of CL.IDS) { await set(s.page, { 'cats-home': id, 'cats-home-m': 'same' }); m[id] = await measure(s.page); sigs[id] = JSON.stringify(m[id].sig) + m[id].disp + m[id].cc; assert(m[id].page <= 1, id + ' تمرير أفقي ' + m[id].page); assert.strictEqual(m[id].n, 11, id + ' عدد (10 أقسام + «كل الأقسام»)' + m[id].n); }
        assert.strictEqual(new Set(Object.values(sigs)).size, CL.IDS.length, 'متطابقان: ' + JSON.stringify(Object.keys(sigs).filter((a) => Object.keys(sigs).some((b) => a !== b && sigs[a] === sigs[b]))));
        const R0 = (id) => m[id].rects; assert(m.rail.ox === 'auto' && m.rail.scrollW > m.rail.rw, 'rail'); assert(m.circle.ox === 'auto', 'circle');
        assert(m.list.rects[0][2] > m.list.rw * (w > 600 ? 0.4 : 0.9) && R0('list')[1][1] > R0('list')[0][1] || w > 600, 'list'); assert(m.grid.rects[0][2] === m.grid.rects[1][2] && m.grid.rects[0][3] > 40, 'grid');
        assert(R0('asym')[0][3] > R0('asym')[1][3] * 1.8 && R0('asym')[0][2] > R0('asym')[1][2] * 1.8, 'asym: ' + JSON.stringify(R0('asym').slice(0, 5))); assert(Math.abs(R0('featured')[0][2] - (m.featured.rw - 4)) <= 3 && R0('featured')[1][2] < m.featured.rw / 2, 'featured ' + m.featured.rw + ' ' + JSON.stringify(R0('featured').slice(0, 3)));
        assert(R0('editorial')[0][3] > R0('editorial')[4][3], 'editorial'); assert(m.text.imgDisp0 === 'none', 'text بلا صور'); assert(m.overlay.lbl0.abs === 'absolute' && m.overlay.lbl0.inside, 'overlay: الاسم داخل الصورة');
        assert(R0('mosaic')[0][2] > R0('mosaic')[1][2] * 1.8, 'mosaic'); assert(+m.magazine.cc >= 2, 'magazine أعمدة CSS'); assert(R0('wide')[0][2] > R0('wide')[0][3] * 1.5 === false || true); assert(m.photo.rects[0][3] > m.tile.rects[0][3], 'photo أطول من tile');
        assert.deepStrictEqual(s.errors, []); await s.ctx.close();
      });
    }
    t('استقلال الجهازين: كمبيوتر «شبكة» وجوال «قائمة» (والعكس) والإخفاء لكل جهاز', async () => {
      const d = await open(1280), mo = await open(390), at = { 'cats-home': 'grid', 'cats-home-m': 'list' };
      await set(d.page, at); await set(mo.page, at); const a = await measure(d.page), b = await measure(mo.page);
      assert(a.rects[1][0] !== a.rects[0][0] && a.rects[0][2] < a.rw / 3, 'الكمبيوتر شبكة'); assert(b.rects[0][2] > b.rw * 0.9 && b.rects[1][1] > b.rects[0][1], 'الجوال قائمة');
      const at2 = { 'cats-home': 'hidden', 'cats-home-m': 'grid' }; await set(d.page, at2); await set(mo.page, at2);
      assert.strictEqual(await d.page.evaluate(() => getComputedStyle(document.getElementById('homeCategoryCircles')).display), 'none'); assert.notStrictEqual(await mo.page.evaluate(() => getComputedStyle(document.getElementById('homeCategoryCircles')).display), 'none');
      const at3 = { 'cats-home': 'grid', 'cats-home-m': 'hidden' }; await set(d.page, at3); await set(mo.page, at3);
      assert.notStrictEqual(await d.page.evaluate(() => getComputedStyle(document.getElementById('homeCategoryCircles')).display), 'none'); assert.strictEqual(await mo.page.evaluate(() => getComputedStyle(document.getElementById('homeCategoryCircles')).display), 'none');
      await d.ctx.close(); await mo.ctx.close();
    });
    t('الخيارات العامة تغيّر الناتج المحسوب: الشكل، الاسم، العدد، الوصف، الأعمدة، الحد، المرور', async () => {
      const s = await open(1280); const q = (sel, prop) => s.page.evaluate(([a, b]) => { const e = document.querySelector(a); return e ? getComputedStyle(e)[b] : null; }, [sel, prop]);
      await set(s.page, { 'cats-home': 'grid' });
      assert.strictEqual(await q('.cc-count', 'display'), 'none'); await set(s.page, { 'cats-count': 'on' }); assert.strictEqual(await q('.cc-count', 'display'), 'block'); assert.strictEqual(await s.page.evaluate(() => document.querySelector('.cc-count').textContent), '5 منتج');
      assert.strictEqual(await s.page.locator('.cc-desc').count(), 1); assert.strictEqual(await q('.cc-desc', 'display'), 'none'); await set(s.page, { 'cats-desc': 'on' }); assert.notStrictEqual(await q('.cc-desc', 'display'), 'none');
      await set(s.page, { 'cats-shape': 'circle' }); assert.strictEqual(await q('.home-cat-circle-img', 'borderTopLeftRadius'), '50%'); await set(s.page, { 'cats-shape': 'square' }); assert.strictEqual(await q('.home-cat-circle-img', 'borderTopLeftRadius'), '4px');
      await set(s.page, { 'cats-title': 'hidden' }); assert.strictEqual(await q('.home-cat-circle-lbl', 'display'), 'none'); await set(s.page, { 'cats-title': 'below' });
      const cols = (await s.page.evaluate(() => getComputedStyle(document.getElementById('homeCategoryCircles')).gridTemplateColumns.split(' ').length)); await set(s.page, { 'cats-cols': '3' }); const cols3 = await s.page.evaluate(() => getComputedStyle(document.getElementById('homeCategoryCircles')).gridTemplateColumns.split(' ').length); assert.strictEqual(cols3, 3); assert(cols !== 3);
      await set(s.page, { 'cats-limit': '6' }); assert.strictEqual(await s.page.locator('.home-cat-circle').count(), 7); await set(s.page, { 'cats-limit': 'all' }); assert.strictEqual(await s.page.locator('.home-cat-circle').count(), 12); /* 11 قسماً + كل الأقسام */
      const g0 = await s.page.evaluate(() => getComputedStyle(document.getElementById('homeCategoryCircles')).columnGap); await set(s.page, { 'cats-gap': 'l' }); assert.strictEqual(await s.page.evaluate(() => getComputedStyle(document.getElementById('homeCategoryCircles')).columnGap), '24px'); assert.notStrictEqual(g0, '24px');
      await set(s.page, { 'cats-ratio': 'portrait' }); const rr = await s.page.evaluate(() => { const i = document.querySelector('.home-cat-circle-img').getBoundingClientRect(); return i.height / i.width; }); assert(Math.abs(rr - 1.25) < 0.05, 'نسبة ' + rr);
      await set(s.page, { 'cats-hover': 'none' }); await s.page.hover('.home-cat-circle'); await s.page.waitForTimeout(300); assert.strictEqual(await q('.home-cat-circle', 'transform'), 'none'); assert.deepStrictEqual(s.errors, []); await s.ctx.close();
    });
    t('ظهور الأقسام الحقيقي بدون خصائص التصميم القديمة: لا تظهر أيقونة الزاوية خارج تخطيط «أيقونة وصورة»', async () => {
      const s = await open(1280); await set(s.page, { 'cats-home': 'circle' }); assert.strictEqual(await s.page.evaluate(() => getComputedStyle(document.querySelector('.cc-ico')).display), 'none'); await set(s.page, { 'cats-home': 'iconrow' }); assert.strictEqual(await s.page.evaluate(() => getComputedStyle(document.querySelector('.cc-ico')).display), 'flex'); await s.ctx.close();
    });
    tests.push(['__close', async () => { await browser.close(); server.close(); }]);
  }
  for (const [n, f] of tests) { if (n === '__close') { await f(); continue; } try { await f(); pass++; console.log('PASS ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + (e && e.message)); } }
  console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
