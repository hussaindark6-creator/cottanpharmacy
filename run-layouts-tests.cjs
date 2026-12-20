/* run-layouts-tests.cjs — تخطيطات قسم المنتجات: تطابق السجل/المخطط/CSS، هندسة كل تخطيط فعلياً بالمتصفح، تميّز كل تخطيط عن غيره،
   تخطيط مستقل للجوال، وبلا تمرير أفقي للصفحة (إلا داخل الأشرطة المقصودة). */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);
const rd = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const c = {}; vm.createContext(c); ['section-layouts.js', 'look-registry.js', 'design-schema.js'].forEach((f) => { try { vm.runInContext(rd(f), c); } catch (e) { /* design-schema قد يحتاج بيئة */ } });
const SL = c.SectionLayouts, R = c.LookRegistry;
t('السجل: 13 تخطيطاً بمعرّفات فريدة وأعمدة افتراضية لكل جهاز، والمصغّرات SVG حقيقية لكلٍّ منها', () => {
  assert.strictEqual(SL.IDS.length, 13); assert.strictEqual(new Set(SL.IDS).size, 13);
  SL.LIST.forEach((l) => { assert.strictEqual(l[3].length, 3); assert(/<rect/.test(SL.thumb(l[0])), l[0]); });
  assert.strictEqual(new Set(SL.IDS.map((i) => SL.thumb(i))).size, 13, 'مصغّرتان متطابقتان');
});
t('التطابق: قائمة look-registry والمخطط وsection-layouts.js واحدة', () => {
  const blk = R.normalizeHomeBlocks([{ id: 'best-sellers', style: 'large', styleM: 'slider' }]).filter((b) => b.id === 'best-sellers')[0];
  assert.strictEqual(blk.style, 'large'); assert.strictEqual(blk.styleM, 'slider');
  SL.IDS.forEach((id) => assert.strictEqual(R.normalizeHomeBlocks([{ id: 'offers', style: id }]).filter((b) => b.id === 'offers')[0].style, id, 'السجل ينقص ' + id));
  const ws = rd('worker.js'); SL.IDS.forEach((id) => assert(ws.includes("'" + id + "'"), 'الووركر ينقص ' + id));
  const sch = rd('design-schema.js'); assert(sch.includes("SECTION_LAYOUTS = ['" + SL.IDS.join("', '") + "']"), 'المخطط لا يطابق الترتيب');
});
t('المعيار: styleM يرجع فارغاً إن ساوى style أو لم يصحّ، والبكجات بلا styleM', () => {
  const g = (b) => R.normalizeHomeBlocks([b]).filter((x) => x.id === b.id)[0];
  assert.strictEqual(g({ id: 'best-sellers', style: 'bento', styleM: 'bento' }).styleM, ''); assert.strictEqual(g({ id: 'best-sellers', styleM: 'x' }).styleM, ''); assert.strictEqual(g({ id: 'bundles', style: 'slider' }).styleM, undefined);
});
t('CSS المولَّد مطابق للمولّد ويغطي كل تخطيط × كل جهاز', () => {
  const css = rd('section-layouts.css'); assert.strictEqual(css, SL.css());
  SL.IDS.forEach((id) => ['m', 't', 'd'].forEach((d) => assert(css.includes('[data-sl-' + d + '="' + id + '"]'), id + ' ' + d)));
});
t('المخطط v2: collection.layout يقبل التخطيطات الجديدة لكل جهاز ويرفض غيرها', () => {
  const S = c.DesignSchema; if (!S) return;
  const base = (p, r) => ({ v: 2, pages: [{ id: 'home', kind: 'system', sections: [{ t: 'collection', id: 's1', p: Object.assign({ bind: { src: 'all' } }, p), r }] }] });
  const out = S.normalizeDesign(base({ layout: 'editorial' }, { mobile: { layout: 'slider' } })).design.pages.filter((p) => p.id === 'home')[0].sections[0];
  assert.strictEqual(out.p.layout, 'editorial'); assert.strictEqual(out.r.mobile.layout, 'slider');
  const bad = S.normalizeDesign(base({ layout: 'zigzag' })).design.pages.filter((p) => p.id === 'home')[0].sections[0]; assert.notStrictEqual(bad.p.layout, 'zigzag');
});
const ROOT = __dirname, MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = [path.join(ROOT, u), path.join(ROOT, 'public', u)].find((q) => q.startsWith(ROOT) && fs.existsSync(q) && fs.statSync(q).isFile()); if (!f) { res.writeHead(404); return res.end('nf'); } let b = fs.readFileSync(f); if (path.basename(f) === 'app-config.js') b = Buffer.from(b.toString('utf8').replace('SPLASH_MIN_MS: 3500', 'SPLASH_MIN_MS: 0')); res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const FB = "(function(){var a=new Proxy({},{get:function(t,k){if(k==='currentUser')return null;if(k==='onAuthStateChanged')return function(cb){setTimeout(function(){cb(null)},0);return function(){}};return function(){return Promise.resolve({user:null})}}});window.firebase={initializeApp:function(){},auth:Object.assign(function(){return a},{GoogleAuthProvider:function(){}}),apps:[]};})();";
const P = Array.from({ length: 13 }, (_, i) => ({ id: 'p' + (i + 1), name: i % 3 ? 'منتج رقم ' + (i + 1) : 'كريم مرطب مكثف للبشرة الجافة رقم ' + (i + 1), price: 5000 + i * 250, category: 'c1', inStock: true, stockQuantity: 20, imageUrl: 'https://img.test/a.png', oldPrice: i % 4 === 0 ? 9000 : undefined }));
(async () => {
  if (!pw || !fs.existsSync(pw.chromium.executablePath())) console.log('(تخطّي اختبارات المتصفح: Playwright/Chromium غير متوفر)');
  else {
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
    const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
    async function open(width) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: 'ar' }), page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
      await page.route('https://www.gstatic.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FB })); await page.route('https://img.test/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
      await page.route(/\/api\//, (r) => { const u = r.request().url(), j = (x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) }); if (/api\/storefront/.test(u)) return j({ pharmacy: { name: 'صيدلية', primaryColor: '#445566' }, categories: [{ id: 'c1', label: 'العناية', order: 1 }] }); if (/api\/catalog/.test(u)) return j(P); return j({}); });
      await page.addInitScript(() => { try { localStorage.clear(); } catch (e) { /* لا شيء */ } });
      await page.goto(base + '/index.html?pharmacy=cottanpharmacy'); await page.waitForFunction((k) => typeof products !== 'undefined' && products.length === k && document.documentElement.classList.contains('ds-ready'), P.length, { timeout: 15000 });
      await page.addStyleTag({ content: '#welcomeOfferModal{display:none!important}' }); await page.evaluate(() => { showView('home'); renderProductGrid('bestSellersGrid', products); }); await page.waitForTimeout(500); return { ctx, page, errors };
    }
    const measure = (page, attrs) => page.evaluate((a) => {
      const g = document.getElementById('bestSellersGrid'); ['data-sl-d', 'data-sl-t', 'data-sl-m'].forEach((k) => g.removeAttribute(k)); Object.keys(a).forEach((k) => g.setAttribute(k, a[k]));
      const gr = { width: g.clientWidth, left: 0, top: 0 }, kids = [...g.children], rs = kids.map((k) => ({ left: k.offsetLeft - g.offsetLeft, top: k.offsetTop - g.offsetTop, width: k.offsetWidth, height: k.offsetHeight })), cs = getComputedStyle(g); // offset* لا تتأثر بحركات الظهور (scale) أثناء القياس
      const r = (n) => Math.round(n);
      return { gw: r(gr.width), overflowX: g.scrollWidth > g.clientWidth + 1, ox: cs.overflowX, cols: cs.columnCount, disp: cs.display, tops: [...new Set(rs.map((x) => r(x.top)))].length, rects: rs.slice(0, 8).map((x) => [r(x.left - gr.left), r(x.top - gr.top), r(x.width), r(x.height)]), n: kids.length, pageOverflow: document.documentElement.scrollWidth - innerWidth };
    }, attrs);
    for (const [w, dk] of [[1280, 'data-sl-d'], [390, 'data-sl-m']]) {
      t('هندسة التخطيطات عند ' + w + 'px: كل تخطيط له بنيته المميزة، وكلها مختلفة عن بعضها، بلا تمرير أفقي للصفحة', async () => {
        const s = await open(w), sig = {}, m = {};
        for (const id of SL.IDS) { m[id] = await measure(s.page, { [dk]: id }); sig[id] = JSON.stringify(m[id].rects.map((x) => x.slice(0, 4))); assert(m[id].pageOverflow <= 1, id + ' تمرير أفقي ' + m[id].pageOverflow + 'px'); assert.strictEqual(m[id].n, P.length, id + ' عدد العناصر'); }
        assert.strictEqual(new Set(Object.values(sig)).size, SL.IDS.length, 'تخطيطان متطابقان هندسياً: ' + JSON.stringify(Object.entries(sig).filter(([a, v]) => Object.entries(sig).some(([b, u]) => a !== b && u === v)).map((x) => x[0])));
        const gw = m.grid.gw, isRow = (id) => m[id].tops === 1;
        assert(isRow('slider') && m.slider.overflowX && m.slider.ox === 'auto', 'شريط'); assert(m.multirow.overflowX && m.multirow.tops === 2, 'بصفين');
        assert(m.list.rects[0][2] > gw * (w > 600 ? 0.4 : 0.9), 'قائمة'); assert(m.compact.rects[1][2] < m.grid.rects[1][2], 'مضغوط أصغر');
        assert(m.bento.rects[0][2] > m.bento.rects[1][2] * 1.8, 'bento أول عنصر مزدوج'); assert(m.masonry.cols !== 'auto' && +m.masonry.cols >= 2, 'masonry أعمدة CSS');
        assert(Math.abs(m.showcase.rects[0][2] - gw) <= 2, 'بارز: الأول بعرض كامل'); assert(m.editorial.rects[0][2] > m.editorial.rects[Math.min(3, m.editorial.rects.length - 1)][2] * 1.5 || w < 600, 'تحريري');
        assert(m.asymmetric.rects[1][1] > m.asymmetric.rects[0][1] || m.asymmetric.rects[1][1] !== m.asymmetric.rects[0][1], 'غير متماثل: إزاحة'); assert(m.sidefeat.rects[0][3] > m.sidefeat.rects[1][3] * 1.6, 'بارز جانبي: ارتفاع مزدوج');
        assert(m.mosaic.rects[0][2] > m.mosaic.rects[1][2] * 1.5, 'فسيفساء'); assert(m.large.rects[0][2] >= gw * 0.45, 'كبير'); assert.deepStrictEqual(s.errors, []); await s.ctx.close();
      });
    }
    t('تخطيط مستقل لكل جهاز: كمبيوتر «شريط» وجوال «شبكة» (والعكس) بنفس القسم', async () => {
      const d = await open(1280), mo = await open(390); const attrs = { 'data-sl-d': 'slider', 'data-sl-t': 'slider' };
      const a = await measure(d.page, attrs), b = await measure(mo.page, attrs);
      assert(a.overflowX && a.tops === 1, 'الكمبيوتر شريط'); assert(!b.overflowX && b.tops > 1, 'الجوال يبقى شبكة المتجر');
      const b2 = await measure(mo.page, { 'data-sl-m': 'large' }), a2 = await measure(d.page, { 'data-sl-m': 'large' }); assert(b2.rects[0][2] > b.rects[0][2], 'جوال كبير'); assert(a2.tops > 1 && !a2.overflowX, 'الكمبيوتر لا يتأثر بتخطيط الجوال');
      await d.ctx.close(); await mo.ctx.close();
    });
    t('الكتل الحقيقية: DS.applyBlocks يضبط خصائص الكمبيوتر/الجوال من style وstyleM، و«شبكة» بلا خصائص', async () => {
      const s = await open(1280);
      const attrs = await s.page.evaluate(() => { const out = []; const run = (style, styleM) => { const prof = { homeBlocks: [{ id: 'best-sellers', on: true, style, styleM: styleM || '' }] }; DS.applyBlocks(prof); const g = document.getElementById('bestSellersGrid'); return ['data-sl-d', 'data-sl-t', 'data-sl-m'].map((k) => g.getAttribute(k) || ''); }; out.push(run('bento', 'slider')); out.push(run('grid', 'large')); out.push(run('editorial', '')); out.push(run('grid', '')); return out; });
      assert.deepStrictEqual(attrs, [['bento', 'bento', 'slider'], ['', '', 'large'], ['editorial', 'editorial', 'editorial'], ['', '', '']]); await s.ctx.close();
    });
    tests.push(['__close', async () => { await browser.close(); server.close(); }]);
  }
  for (const [n, f] of tests) { if (n === '__close') { await f(); continue; } try { await f(); pass++; console.log('PASS ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + (e && e.message)); } }
  console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
