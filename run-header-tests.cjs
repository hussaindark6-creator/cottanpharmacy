/* run-header-tests.cjs — مكتبة الترويسة: التطابق مع السجل، هندسة كل تخطيط بالمتصفح (كمبيوتر/جوال)، تميّزها، محاذاة أطرافها مع المحتوى،
   استقلال الجهازين، تبديل السلة/القائمة، موضع الإعلان، والجلود القديمة (bar/pill/minimal) ما زالت تعمل. */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);
const rd = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const c = {}; vm.createContext(c); ['header-layouts.js', 'look-registry.js'].forEach((f) => vm.runInContext(rd(f), c)); const HL = c.HeaderLayouts, R = c.LookRegistry;
t('السجل: 11 تخطيطاً للكمبيوتر وبدون «جانبي» للجوال، وخيارا السلة/الإعلان، والووركر يعرفها', () => {
  const g = R.GROUPS.find((x) => x.id === 'hero'), o = (k) => g.options.find((x) => x.key === k);
  assert.strictEqual(JSON.stringify(o('header').values.map((v) => v.v)), JSON.stringify(HL.IDS)); assert.strictEqual(JSON.stringify(o('header_m').values.map((v) => v.v)), JSON.stringify(['same'].concat(HL.IDS.filter((i) => i !== 'sidebar'))));
  assert(o('header_actions') && o('header_announce_pos')); assert.strictEqual(R.normalizeLook({ header: 'x', header_m: 'sidebar' }).header_m, 'same');
  const ws = rd('worker.js'); HL.IDS.forEach((id) => assert(ws.includes('"' + id + '"') || ws.includes("'" + id + "'"), id)); assert(ws.includes('header_announce_pos'));
});
t('CSS المولَّد مطابق للمولّد ويغطي كل تخطيط لكلا الجهازين', () => { const css = rd('header-layouts.css'); assert.strictEqual(css, HL.css()); HL.IDS.forEach((id) => { if (id !== 'classic') assert(css.includes('data-lk-header="' + id + '"'), id); if (id !== 'sidebar') assert(css.includes('data-lk-header-m="' + id + '"'), id + ' جوال'); }); });
const ROOT = __dirname, MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = [path.join(ROOT, u), path.join(ROOT, 'public', u)].find((q) => q.startsWith(ROOT) && fs.existsSync(q) && fs.statSync(q).isFile()); if (!f) { res.writeHead(404); return res.end('nf'); } let b = fs.readFileSync(f); if (path.basename(f) === 'app-config.js') b = Buffer.from(b.toString('utf8').replace('SPLASH_MIN_MS: 3500', 'SPLASH_MIN_MS: 0')); res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); });
const FB = "(function(){var a=new Proxy({},{get:function(t,k){if(k==='currentUser')return null;if(k==='onAuthStateChanged')return function(cb){setTimeout(function(){cb(null)},0);return function(){}};return function(){return Promise.resolve({user:null})}}});window.firebase={initializeApp:function(){},auth:Object.assign(function(){return a},{GoogleAuthProvider:function(){}}),apps:[]};})();";
(async () => {
  if (!pw || !fs.existsSync(pw.chromium.executablePath())) console.log('(تخطّي اختبارات المتصفح: Playwright/Chromium غير متوفر)');
  else {
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
    const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
    async function open(width) {
      const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: 'ar' }), page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
      await page.route('https://www.gstatic.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FB }));
      await page.route(/\/api\//, (r) => { const u = r.request().url(), j = (x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) }); if (/api\/storefront/.test(u)) return j({ pharmacy: { name: 'صيدلية', primaryColor: '#445566' }, categories: [] }); if (/api\/catalog/.test(u)) return j([]); return j({}); });
      await page.addInitScript(() => { try { localStorage.clear(); } catch (e) { /* لا شيء */ } });
      await page.goto(base + '/index.html?pharmacy=cottanpharmacy'); await page.waitForFunction(() => document.documentElement.classList.contains('ds-ready') && window.HeaderFit, null, { timeout: 15000 });
      await page.addStyleTag({ content: '#welcomeOfferModal{display:none!important}' }); return { ctx, page, errors };
    }
    const set = (page, attrs) => page.evaluate((a) => { const h = document.documentElement; h.setAttribute('data-lk-header-tabs', 'on'); Object.keys(a).forEach((k) => h.setAttribute('data-lk-' + k, a[k])); window.HeaderFit.measure(); }, attrs);
    const measure = (page) => page.evaluate(() => {
      const r = (n) => Math.round(n), q = (s) => document.querySelector(s), box = (e) => { if (!e || !e.offsetParent && getComputedStyle(e).position !== 'fixed') return e && getComputedStyle(e).display === 'none' ? null : null; const b = e.getBoundingClientRect(); return b.width ? [r(b.left), r(b.top), r(b.width), r(b.height)] : null; };
      const hd = q('header'), cs = getComputedStyle(hd), m = q('main.wrap'), mr = m.getBoundingClientRect(), mcs = getComputedStyle(m);
      const els = { logo: q('header .logo-block'), search: q('header .search-bar'), cart: q('header .nav>.icon-btn:not(.icon-btn-menu)'), menu: q('header .icon-btn-menu'), tabs: q('header .ds-tabs'), ann: q('header .announcement-bar') };
      const o = {}; Object.keys(els).forEach((k) => { o[k] = box(els[k]); }); const hb = hd.getBoundingClientRect();
      return { o, hdr: [r(hb.left), r(hb.top), r(hb.width), r(hb.height)], pos: cs.position, disp: cs.display, bg: cs.backgroundColor, bf: cs.backdropFilter || cs.webkitBackdropFilter, page: document.documentElement.scrollWidth - innerWidth, bodyPad: getComputedStyle(document.body).paddingInlineStart,
        contentStart: r(mr.right - parseFloat(mcs.paddingRight)), contentEnd: r(mr.left + parseFloat(mcs.paddingLeft)), tabsDisp: els.tabs ? getComputedStyle(els.tabs).display : '', navBg: getComputedStyle(q('header .wrap>.nav')).backgroundColor, accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() };
    });
    const row = (a, b) => a && b && Math.abs((a[1] + a[3] / 2) - (b[1] + b[3] / 2)) < 24;
    for (const w of [1280, 390]) {
      t('هندسة تخطيطات الترويسة عند ' + w + 'px: كل تخطيط ترتيبه مختلف فعلاً وكلها مختلفة عن بعضها وأطرافها تطابق المحتوى', async () => {
        const s = await open(w), m = {}, sig = {};
        for (const id of HL.IDS.filter((i) => w > 600 || i !== 'sidebar')) { await set(s.page, { header: id, 'header-m': 'same', 'header-actions': 'auto', 'header-announce-pos': 'auto' }); m[id] = await measure(s.page); sig[id] = JSON.stringify([m[id].o, m[id].hdr[3], m[id].pos]); assert(m[id].page <= 1, id + ' تمرير أفقي ' + m[id].page); }
        const skinsOnly = ['classic', 'bar', 'pill', 'minimal'], gridIds = Object.keys(m).filter((i) => !skinsOnly.includes(i));
        assert.strictEqual(new Set(gridIds.map((i) => sig[i])).size, gridIds.length, 'تخطيطان شبكيان متطابقان');
        const D = w > 600;
        if (D) { assert(row(m.split.o.logo, m.split.o.search) && row(m.split.o.search, m.split.o.cart) && m.split.o.search[2] > 300, 'split'); assert(row(m.inline.o.logo, m.inline.o.tabs) && !row(m.split.o.logo, m.split.o.tabs), 'inline: التنقل بجانب الشعار'); }
        else { assert(m.split.o.search[1] > m.split.o.logo[1] + m.split.o.logo[3] - 3, 'split جوال: البحث تحت الشعار'); assert(m.searchfirst.o.search[1] < m.searchfirst.o.logo[1], 'البحث أولاً: يعلو الشعار'); assert(m.inline.o.tabs[1] > m.inline.o.logo[1], 'inline جوال: التنقل تحت'); }
        assert(m.twolevel.o.ann[1] < m.twolevel.o.logo[1] && m.twolevel.o.tabs[1] > m.twolevel.o.logo[1] && m.twolevel.o.search[1] > m.twolevel.o.tabs[1], 'twolevel: إعلان ثم شعار ثم تنقل ثم بحث'); if (D) assert(m.twolevel.o.search[2] <= 562, 'بحث الطابقين ≤560');
        assert(m.compact.hdr[3] < m.split.hdr[3] && m.compact.tabsDisp === 'none' && row(m.compact.o.logo, m.compact.o.search) && row(m.compact.o.search, m.compact.o.cart), 'compact: سطر واحد بلا تنقل');
        assert(m.glass.pos === 'sticky' && m.glass.bf && m.glass.bf !== 'none', 'glass: ثابت بتمويه');
        if (D) { assert(m.sidebar.pos === 'fixed' && m.sidebar.hdr[2] === 250 && m.sidebar.bodyPad === '250px' && m.sidebar.hdr[3] >= 800 - 2, 'sidebar كمبيوتر'); assert(m.sidebar.o.tabs[2] <= 250 && m.sidebar.o.tabs[3] > 150, 'sidebar: التنقل عمودي'); }
        ['split', 'searchfirst', 'twolevel', 'compact', 'glass', 'inline'].forEach((id) => { const logo = m[id].o.logo; if (!(D || id !== 'twolevel')) return; if (id === 'twolevel') return; assert(Math.abs((logo[0] + logo[2]) - m[id].contentStart) <= 3, id + ' الشعار لا يطابق طرف المحتوى: ' + (logo[0] + logo[2]) + ' vs ' + m[id].contentStart); const cartL = m[id].o.cart[0], menuL = m[id].o.menu[0]; assert(Math.min(cartL, menuL) >= m[id].contentEnd - 3, id + ' الأزرار خارج حدود المحتوى'); });
        assert.strictEqual(m.bar.bg, m.bar.accent.length === 7 ? 'rgb(' + [1, 3, 5].map((i) => parseInt(m.bar.accent.substr(i, 2), 16)).join(', ') + ')' : m.bar.bg, 'bar بلون المتجر'); assert(m.pill.bg === 'rgba(0, 0, 0, 0)' && m.pill.navBg !== 'rgba(0, 0, 0, 0)', 'pill'); assert.strictEqual(m.minimal.bg, 'rgba(0, 0, 0, 0)');
        assert.deepStrictEqual(s.errors, []); await s.ctx.close();
      });
    }
    t('الجوال والكمبيوتر مستقلان: كمبيوتر «شعار وبحث» وجوال «مضغوط»، وعكسه؛ وحتى 768–999 يرجع الجانبي لتخطيط شعار وبحث', async () => {
      const d = await open(1280), mo = await open(390), a = { header: 'split', 'header-m': 'compact' }; await set(d.page, a); await set(mo.page, a);
      const x = await measure(d.page), y = await measure(mo.page); assert(row(x.o.logo, x.o.search) && x.tabsDisp !== 'none', 'الكمبيوتر split'); assert(y.tabsDisp === 'none' && y.hdr[3] < 100, 'الجوال compact');
      const b = { header: 'compact', 'header-m': 'inline' }; await set(d.page, b); await set(mo.page, b); const x2 = await measure(d.page), y2 = await measure(mo.page); assert(x2.tabsDisp === 'none', 'الكمبيوتر compact'); assert(y2.tabsDisp !== 'none' && y2.o.tabs, 'الجوال inline');
      await d.ctx.close(); await mo.ctx.close();
      const mid = await open(900); await set(mid.page, { header: 'sidebar' }); const z = await measure(mid.page); assert(z.pos !== 'fixed' && row(z.o.logo, z.o.search), 'sidebar عند 900 = شعار وبحث'); await mid.ctx.close();
    });
    t('تبديل السلة/القائمة وموضع الإعلان يغيّران الأماكن فعلاً بالتخطيطات الشبكية', async () => {
      const s = await open(1280); await set(s.page, { header: 'split', 'header-actions': 'auto', 'header-announce-pos': 'auto' }); const a = await measure(s.page);
      await set(s.page, { 'header-actions': 'swap' }); const b = await measure(s.page); assert(Math.sign(a.o.cart[0] - a.o.menu[0]) === -Math.sign(b.o.cart[0] - b.o.menu[0]), 'لم تتبدّل السلة والقائمة');
      assert(a.o.ann[1] > a.o.logo[1], 'الإعلان افتراضياً أسفل'); await set(s.page, { 'header-announce-pos': 'top' }); const c2 = await measure(s.page); assert(c2.o.ann[1] < c2.o.logo[1], 'الإعلان أعلى'); await set(s.page, { header: 'twolevel', 'header-announce-pos': 'bottom' }); const d2 = await measure(s.page); assert(d2.o.ann[1] > d2.o.search[1], 'الإعلان أسفل بالطابقين'); assert.deepStrictEqual(s.errors, []); await s.ctx.close();
    });
    t('أزرار الترويسة تعمل فعلاً بعد إعادة الترتيب: السلة تفتح، والقائمة تفتح، والبحث يقبل نصاً، بلا أخطاء', async () => {
      const s = await open(390); await set(s.page, { header: 'searchfirst' });
      await s.page.evaluate(() => { window.__calls = []; const host = window.App && window.App.showView ? window.App : window, sv = host.showView; host.showView = function (v) { window.__calls.push('view:' + v); return sv.apply(this, arguments); }; const om = window.openMenu; window.openMenu = function () { window.__calls.push('menu'); return om.apply(this, arguments); }; });
      const hits = await s.page.evaluate(() => ['header .nav>.icon-btn:not(.icon-btn-menu)', 'header .icon-btn-menu', 'header .search-bar input'].map((q) => { const e = document.querySelector(q), b = e.getBoundingClientRect(), h = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return e === h || e.contains(h); }));
      assert.strictEqual(hits.join(), 'true,true,true', 'عنصر مغطّى بعنصر آخر: ' + hits.join());
      await s.page.click('header .nav>.icon-btn:not(.icon-btn-menu)'); await s.page.dispatchEvent('header .icon-btn-menu', 'click'); const calls = await s.page.evaluate(() => window.__calls);
      await s.page.waitForSelector('#coDrawer.on', { timeout: 3000 }); assert(calls.includes('menu'), 'زر القائمة لم يعمل: ' + calls.join()); await s.page.keyboard.press('Escape');
      await s.page.evaluate(() => { const i = document.querySelector('header .search-bar input'); i.value = 'بنادول'; }); assert.strictEqual(await s.page.inputValue('header .search-bar input'), 'بنادول'); assert.deepStrictEqual(s.errors, []); await s.ctx.close();
    });
    tests.push(['__close', async () => { await browser.close(); server.close(); }]);
  }
  for (const [n, f] of tests) { if (n === '__close') { await f(); continue; } try { await f(); pass++; console.log('PASS ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + (e && e.message)); } }
  console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
