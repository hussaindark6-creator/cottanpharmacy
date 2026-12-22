/* run-intro-tests.cjs — قسم «تعريف الصيدلية»: التدقيق (السجل/الووركر)، هندسة كل تخطيط بالمتصفح، تخطيط مستقل للجوال، العناصر الظاهرة، الخلفية/المحاذاة/المسافات، الزر، وأمان النصوص */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);
const rd = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const c = {}; vm.createContext(c); ['intro-layouts.js', 'look-registry.js'].forEach((f) => vm.runInContext(rd(f), c)); const IL = c.IntroLayouts, R = c.LookRegistry;
const norm = (b) => R.normalizeHomeBlocks([Object.assign({ id: 'story', on: true }, b)]).filter((x) => x.id === 'story')[0];
t('السجل: تخطيطات story تطابق intro-layouts.js (8) وwالووركر والـCSS المولَّد', () => {
  assert.strictEqual(JSON.stringify(R.BLOCK_DEFS.story.styles), JSON.stringify(IL.IDS)); assert.strictEqual(IL.IDS.length, 8);
  const css = rd('intro-layouts.css'); assert.strictEqual(css, IL.css()); IL.IDS.forEach((id) => { assert(css.includes('[data-ds-style="' + id + '"]') && css.includes('[data-ds-style-m="' + id + '"]'), id); });
  const ws = rd('worker.js'); IL.IDS.forEach((id) => assert(ws.includes('"' + id + '"') || ws.includes("'" + id + "'"), id)); assert(ws.includes("o.sBtn") || ws.includes('sTitle'));
});
t('التدقيق: الصور الإضافية حتى 2 وبـhttps فقط، وجهة الزر من قائمة، المحاذاة/الخلفية/المسافة من قوائم، والعناصر الظاهرة افتراضياً', () => {
  const b = norm({ style: 'gallery', styleM: 'compact', image: 'https://x.test/api/images/pharmacy_a.png', images: ['https://x.test/api/images/pharmacy_b.png', 'javascript:alert(1)', 'https://x.test/api/images/pharmacy_c.png', 'https://x.test/api/images/pharmacy_d.png'], go: 'evil', align: 'zzz', bg: 'x', space: 'q', mission: 'م'.repeat(300), btn: 'ب'.repeat(60), sBtn: false });
  assert.strictEqual(b.style, 'gallery'); assert.strictEqual(b.styleM, 'compact'); assert(b.images.length === 2 && b.images.every((u) => /^https:\/\//.test(u)), JSON.stringify(b.images)); assert(/pharmacy_a/.test(b.image)); assert.strictEqual(b.go, ''); assert.strictEqual(b.align, 'auto'); assert.strictEqual(b.bg, 'card'); assert.strictEqual(b.space, 'm');
  assert(b.mission.length <= 160 && b.btn.length <= 24); assert.deepStrictEqual([b.sTitle, b.sText, b.sImg, b.sBtn], ['1', '1', '1', '0']); assert.strictEqual(norm({ style: 'zigzag' }).style, 'side'); assert.strictEqual(norm({ style: 'side', styleM: 'side' }).styleM, '');
  const other = R.normalizeHomeBlocks([{ id: 'trust', on: true, images: ['https://x.test/a.png'], mission: 'x', btn: 'x' }]).filter((x) => x.id === 'trust')[0]; assert(!('images' in other) && !('mission' in other) && !('btn' in other), 'حقول story لا تتسرب لغيرها');
});
const ROOT = __dirname, MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = [path.join(ROOT, u), path.join(ROOT, 'public', u)].find((q) => q.startsWith(ROOT) && fs.existsSync(q) && fs.statSync(q).isFile()); if (!f) { res.writeHead(404); return res.end('nf'); } let b = fs.readFileSync(f); if (path.basename(f) === 'app-config.js') b = Buffer.from(b.toString('utf8').replace('SPLASH_MIN_MS: 3500', 'SPLASH_MIN_MS: 0')); res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const FB = "(function(){var a=new Proxy({},{get:function(t,k){if(k==='currentUser')return null;if(k==='onAuthStateChanged')return function(cb){setTimeout(function(){cb(null)},0);return function(){}};return function(){return Promise.resolve({user:null})}}});window.firebase={initializeApp:function(){},auth:Object.assign(function(){return a},{GoogleAuthProvider:function(){}}),apps:[]};})();";
const STORY = { image: 'https://img.test/api/images/pharmacy_a.png', images: ['https://img.test/api/images/pharmacy_b.png', 'https://img.test/api/images/pharmacy_c.png'], title: 'عن صيدليتنا', subtitle: 'رعاية موثوقة', text: 'نقدّم لكم أدوية أصلية ونصائح مختصة منذ عام ٢٠١٠ بخدمة سريعة وأسعار عادلة.', mission: 'تيسير الوصول إلى الدواء الآمن', vision: 'أن نكون الخيار الأول للعناية الصحية', btn: 'تصفحي الأقسام', go: 'categories', items: [{ t: '+٥٠٠٠', s: 'منتج أصلي' }, { t: '١٢', s: 'سنة خبرة' }, { t: '٢٤/٧', s: 'توصيل سريع' }, { t: '٩٨٪', s: 'رضا الزبائن' }] };
(async () => {
  if (!pw || !fs.existsSync(pw.chromium.executablePath())) console.log('(تخطّي اختبارات المتصفح: Playwright/Chromium غير متوفر)');
  else {
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
    const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
    async function open(width) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: 'ar' }), page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
      await page.route('https://www.gstatic.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FB })); await page.route('https://img.test/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
      await page.route(/\/api\//, (r) => { const u = r.request().url(), j = (x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) }); if (/api\/storefront/.test(u)) return j({ pharmacy: { name: 'صيدلية', primaryColor: '#445566' }, categories: [] }); if (/api\/catalog/.test(u)) return j([]); return j({}); });
      await page.addInitScript(() => { try { localStorage.clear(); } catch (e) { /* لا شيء */ } });
      await page.goto(base + '/index.html?pharmacy=cottanpharmacy'); await page.waitForFunction(() => window.DS && document.documentElement.classList.contains('ds-ready'), null, { timeout: 15000 });
      await page.addStyleTag({ content: '#welcomeOfferModal{display:none!important}' }); return { ctx, page, errors };
    }
    const render = (page, b) => page.evaluate((bb) => { const arr = window.LookRegistry.normalizeHomeBlocks([{ id: 'story', on: true }].concat([])); const blk = window.LookRegistry.normalizeHomeBlocks([Object.assign({ id: 'story', on: true }, bb)]).filter((x) => x.id === 'story')[0]; const prof = { homeBlocks: [{ id: 'hero', on: true }, blk] }; DS.applyBlocks(prof); void arr; const n = document.querySelector('[data-home-section="story"]'); n.scrollIntoView(); return n.getAttribute('data-ds-style') + '|' + n.getAttribute('data-ds-style-m'); }, b);
    const measure = (page) => page.evaluate(() => {
      const n = document.querySelector('[data-home-section="story"]'), r = (x) => x ? [Math.round(x.getBoundingClientRect().left), Math.round(x.getBoundingClientRect().top), Math.round(x.getBoundingClientRect().width), Math.round(x.getBoundingClientRect().height)] : null, q = (s) => n.querySelector(s), vis = (e) => !!e && getComputedStyle(e).display !== 'none' && e.getBoundingClientRect().width > 0;
      const cs = getComputedStyle(n), items = [...n.querySelectorAll('.dsx-it')];
      return { shown: getComputedStyle(n).display !== 'none', n: r(n), media: vis(q('.dsx-media')) ? r(q('.dsx-media')) : null, body: r(q('.dsx-body')), cards: vis(q('.dsx-cards')) ? r(q('.dsx-cards')) : null, items: vis(q('.dsx-items')) ? items.map(r) : null, img0: r(q('.dsx-media img')), imgs: n.querySelectorAll('.dsx-media img').length, h2: !!q('h2'), btn: !!q('.dsx-btn'), txt: !!q('.dsx-txt'),
        bg: cs.backgroundColor, ta: cs.textAlign, pad: cs.paddingTop, color: q('h2') ? getComputedStyle(q('h2')).color : '', numFs: items[0] ? getComputedStyle(items[0].querySelector('b')).fontSize : '', check: items[0] ? getComputedStyle(items[0].querySelector('b'), '::before').content : '', page: document.documentElement.scrollWidth - innerWidth, accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() };
    });
    for (const w of [1280, 390]) {
      t('هندسة تخطيطات التعريف عند ' + w + 'px: لكل تخطيط بنية مميزة وكلها مختلفة، بلا تمرير أفقي', async () => {
        const s = await open(w), m = {}, sig = {}, D = w > 600;
        for (const id of IL.IDS) { await render(s.page, Object.assign({ style: id }, STORY)); m[id] = await measure(s.page); sig[id] = JSON.stringify([m[id].media, m[id].body, m[id].cards, m[id].items, m[id].n[3]]); assert(m[id].shown && m[id].page <= 1, id + ' تمرير ' + m[id].page); }
        assert.strictEqual(new Set(Object.values(sig)).size, 8, 'تخطيطان متطابقان');
        if (D) { assert(Math.abs(m.side.media[1] - m.side.body[1]) < 120 && m.side.media[0] !== m.side.body[0], 'side بعمودين'); assert(m.mission.cards[0] !== m.mission.body[0] && !m.mission.media && m.mission.cards[3] > 60, 'mission'); } else assert(m.side.media[1] + m.side.media[3] <= m.side.body[1] + 4, 'side جوال: مكدّس');
        assert(m.center.ta === 'center', 'center'); assert(m.intro.img0[3] >= m.intro.n[3] - 4 && m.intro.color === 'rgb(255, 255, 255)', 'intro: الصورة تغطي القسم والنص أبيض');
        assert(m.services.items.length === 4 && m.services.check.indexOf('✓') !== -1 && !m.services.media && new Set(m.services.items.map((x) => x[0])).size === (D ? 4 : 2), 'services أعمدة ' + new Set(m.services.items.map((x) => x[0])).size);
        assert(m.stats.items.length === 4 && parseFloat(m.stats.numFs) >= 28 && !m.stats.media, 'stats'); assert(m.gallery.imgs === 3 && m.gallery.media && m.gallery.img0[3] > 200 - (D ? 0 : 60), 'gallery'); assert(m.compact.img0[2] === 64 && m.compact.n[3] < Math.min(m.side.n[3], 200), 'compact: ' + JSON.stringify(m.compact.n));
        assert.deepStrictEqual(s.errors, []); await s.ctx.close();
      });
    }
    t('تخطيط مستقل لكل جهاز: كمبيوتر «معرض» وجوال «مقدمة مضغوطة» (والعكس)', async () => {
      const d = await open(1280), mo = await open(390), cfg = Object.assign({ style: 'gallery', styleM: 'compact' }, STORY);
      await render(d.page, cfg); await render(mo.page, cfg); const a = await measure(d.page), b = await measure(mo.page); assert(a.imgs === 3 && a.img0[2] > 100 && a.n[3] > 200, 'الكمبيوتر معرض'); assert(b.img0[2] === 64 && b.n[3] < 200, 'الجوال مضغوط ' + JSON.stringify(b.n));
      const cfg2 = Object.assign({ style: 'compact', styleM: 'stats' }, STORY); await render(d.page, cfg2); await render(mo.page, cfg2); const c2 = await measure(d.page), e2 = await measure(mo.page); assert(c2.img0[2] === 64, 'الكمبيوتر مضغوط'); assert(e2.items && e2.items.length === 4 && !e2.media, 'الجوال أرقام'); await d.ctx.close(); await mo.ctx.close();
    });
    t('العناصر الظاهرة والمظهر: إخفاء العنوان/النص/الصور/الزر، الخلفية، المحاذاة، المسافات، والقسم الفارغ يختفي', async () => {
      const s = await open(1280); await render(s.page, Object.assign({ style: 'side' }, STORY)); let m = await measure(s.page); assert(m.h2 && m.btn && m.txt && m.media);
      await render(s.page, Object.assign({ style: 'side', sTitle: '0', sText: '0', sImg: '0', sBtn: '0' }, STORY)); m = await measure(s.page); assert(!m.h2 && !m.btn && !m.txt && !m.media, 'إخفاء العناصر');
      await render(s.page, Object.assign({ style: 'side', bg: 'accent' }, STORY)); m = await measure(s.page); const hex = m.accent.replace('#', ''), rgb = 'rgb(' + [0, 2, 4].map((i) => parseInt(hex.substr(i, 2), 16)).join(', ') + ')'; assert.strictEqual(m.bg, rgb, 'خلفية بلون المتجر');
      await render(s.page, Object.assign({ style: 'side', bg: 'none' }, STORY)); m = await measure(s.page); assert.strictEqual(m.bg, 'rgba(0, 0, 0, 0)');
      await render(s.page, Object.assign({ style: 'side', align: 'end' }, STORY)); m = await measure(s.page); assert(m.ta === 'end' || m.ta === 'left' || m.ta === 'right'); await render(s.page, Object.assign({ style: 'side', align: 'center' }, STORY)); assert.strictEqual((await measure(s.page)).ta, 'center');
      await render(s.page, Object.assign({ style: 'side', space: 'l' }, STORY)); const big = (await measure(s.page)).pad; await render(s.page, Object.assign({ style: 'side', space: 's' }, STORY)); const small = (await measure(s.page)).pad; assert(parseFloat(big) > parseFloat(small), big + ' ' + small);
      await render(s.page, { style: 'side', title: '', subtitle: '', text: '', image: '', images: [], mission: '', vision: '', btn: '', items: [] }); const em = await measure(s.page); assert.strictEqual(em.shown, false, 'قسم فارغ مخفي'); await s.ctx.close();
    });
    t('زر القسم يوجّه فعلاً، ونصوص التعريف لا تُنفَّذ كـHTML', async () => {
      const s = await open(1280); await render(s.page, Object.assign({ style: 'side' }, STORY, { go: 'bundles', title: '<img src=x onerror=window.__x=1>', text: '<script>window.__y=1</script>', mission: '<b>x</b>' }));
      assert.strictEqual(await s.page.evaluate(() => window.__x || window.__y || 0), 0); assert.strictEqual(await s.page.locator('[data-home-section="story"] h2 img, [data-home-section="story"] script').count(), 0);
      await s.page.click('.dsx-btn'); const vid = await s.page.evaluate(() => (document.querySelector('.view.active') || {}).id); assert.strictEqual(vid, 'view-bundles', 'الزر لم يوجّه: ' + vid); assert.deepStrictEqual(s.errors, []); await s.ctx.close();
    });
    tests.push(['__close', async () => { await browser.close(); server.close(); }]);
  }
  for (const [n, f] of tests) { if (n === '__close') { await f(); continue; } try { await f(); pass++; console.log('PASS ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + (e && e.message)); } }
  console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
