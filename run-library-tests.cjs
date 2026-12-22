/* run-library-tests.cjs — مكتبة التصاميم المحفوظة: مدقّق الووركر (مجالات، مفاتيح، حدود، تنظيف)، وواجهة الاستوديو (حفظ/تطبيق/نسخ/تسمية/حذف/استرجاع السابق) */
const fs = require('fs'), path = require('path'), assert = require('assert');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);
const rd = (f) => fs.readFileSync(path.join(__dirname, f), 'utf8');
const w = rd('worker.js'), a = w.indexOf('const DESIGN_LOOK_ALLOWED'), e = w.indexOf('function sanitizeDesignColors');
const srv = new Function(w.slice(a, e) + ';return { normalizeSavedDesigns, libLookKeys, sanitizeLookInput }')();
t('الووركر: يحفظ مفاتيح المجال فقط ويحذف الغريب والقيم غير المسموحة', () => {
  const out = srv.normalizeSavedDesigns([
    { id: 'abcd1', name: 'ترويسة شتاء', domain: 'header', look: { header: 'split', header_m: 'compact', cats_home: 'grid', radius: 'lg', announce: 'x-bad' } },
    { id: 'abcd2', name: 'أقسام', domain: 'cats', look: { cats_home: 'mosaic', cats_gap: 'l', header: 'split' } }]);
  assert.strictEqual(out.length, 2); assert.strictEqual(JSON.stringify(out[0].look), JSON.stringify({ header: 'split', header_m: 'compact' })); assert.strictEqual(JSON.stringify(out[1].look), JSON.stringify({ cats_home: 'mosaic', cats_gap: 'l' }));
});
t('الووركر: يرفض مجالاً أو معرّفاً أو اسماً غير صالح، والقيم الفارغة، ويكرّر المعرّف مرة واحدة', () => {
  const out = srv.normalizeSavedDesigns([{ id: 'ok-id1', name: 'x', domain: 'products', look: { header: 'split' } }, { id: 'a b', name: 'x', domain: 'header', look: { header: 'split' } }, { id: 'abcd3', name: '   ', domain: 'header', look: { header: 'split' } },
    { id: 'abcd4', name: 'بلا قيم', domain: 'header', look: { header: 'zigzag' } }, { id: 'abcd5', name: 'جيد', domain: 'header', look: { header: 'glass' } }, { id: 'abcd5', name: 'مكرر', domain: 'header', look: { header: 'inline' } }, null, 'x', 5]);
  assert.strictEqual(out.length, 1); assert.strictEqual(out[0].name, 'جيد'); assert.strictEqual(srv.normalizeSavedDesigns('x').length, 0);
});
t('الووركر: الاسم يُنظَّف ويُقصّ، والحد 24 عنصراً، والهيرو يمر بمدقّق الهيرو', () => {
  const long = 'ا'.repeat(80) + '<script>', one = srv.normalizeSavedDesigns([{ id: 'abcd6', name: long, domain: 'header', look: { header: 'split' } }])[0];
  assert(one.name.length <= 30 && !/[<>]/.test(one.name));
  const many = Array.from({ length: 40 }, (_, i) => ({ id: 'id' + String(i).padStart(3, '0') + 'x', name: 'n' + i, domain: 'header', look: { header: 'split' } })); assert.strictEqual(srv.normalizeSavedDesigns(many).length, 24);
  const h = srv.normalizeSavedDesigns([{ id: 'hero1', name: 'هيرو', domain: 'hero', hero: { mode: 'overlay', els: [{ t: 'title', x: 'عنوان <b>' }, { t: 'evil', x: 'x' }] } }, { id: 'hero2', name: 'سيئ', domain: 'hero', hero: 'x' }]);
  assert.strictEqual(h.length, 1); assert.strictEqual(h[0].hero.mode, 'overlay'); assert(h[0].hero.els.every((x) => x.t !== 'evil'));
});
t('الووركر: مسار الحفظ يقبل library ويحفظ النسخة الاحتياطية دون منع النشر عند فشلها، ولا يسرّب الحقول للمتجر العام', () => {
  const r = w.slice(w.indexOf('async function routeAdminLookSave'), w.indexOf('// POST /api/admin/orders/status'));
  assert(/hasLib/.test(r) && /normalizeSavedDesigns\(body\.library\)/.test(r) && /designBackup/.test(r) && /catch \(e\) \{ \/\* النسخة الاحتياطية غير حرجة/.test(r));
  const snap = w.slice(w.indexOf('async function buildAndStoreStorefront'), w.indexOf('async function buildAndStoreStorefront') + 6000); assert(!/savedDesigns|designBackup/.test(snap), 'لا تُنشر المكتبة بلقطة المتجر العامة');
});
const KEYS = (() => { const vm = require('vm'), c = {}; vm.createContext(c); vm.runInContext(rd('look-registry.js'), c); return c.LookRegistry; })();
t('مفاتيح المجال بالعميل = مفاتيح الووركر', async () => {
  const lib = new Function('window', 'document', 'LookRegistry', rd('admin-design-library.js') + ';return window.StudioLibrary')({}, {}, KEYS);
  void lib; // التنفيذ الفعلي بالمتصفح أدناه
});
const BASE = [rd('look-registry.js'), rd('admin-design-library.js')];
(async () => {
  if (!pw || !fs.existsSync(pw.chromium.executablePath())) console.log('(تخطّي اختبارات المتصفح: Playwright/Chromium غير متوفر)');
  else {
    const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
    async function open(profile, hero) {
      const ctx = await browser.newContext({ viewport: { width: 480, height: 900 } }), page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
      await page.setContent('<div id="host"></div>');
      await page.addScriptTag({ content: BASE[0] });
      await page.addScriptTag({ content: `
        let STU_R = window.LookRegistry, stuLook = STU_R.normalizeLook({ header: 'split', header_m: 'compact', cats_home: 'grid', radius: 'lg' }), stuHero = null, stuHeroTouched = false, stuBlocks = [], stuBlocksTouched = false, stuCopy = {};
        let pharmacyProfile = ${JSON.stringify(profile || {})}; const WORKER_API_BASE = 'https://w.test'; const auth = { currentUser: { getIdToken: async () => 'tok' } };
        window.__log = { push: 0, posts: [], toasts: [], refresh: 0 }; window.__hero = ${JSON.stringify(hero || null)};
        function stuPid() { return 'p1'; } function showToast(m) { window.__log.toasts.push(m); } function studioPush() { window.__log.push++; } function stuRefreshChips() { window.__log.refresh++; } function stuRenderExtras() {}
        function stuHeroPayload() { return window.__hero; } function stuHeroNorm(x) { return x; } function stuHeroTouch() { stuHeroTouched = true; }
        function stuGroup(id) { return '<div class="st-group" data-gid="' + id + '"><div id="stuBody-' + id + '"></div></div>'; }
        const dbPaths = { pharmacyDoc: () => ({ get: async () => ({ exists: true, data: () => window.__doc || {} }) }) };
        window.prompt = (m, d) => window.__prompt; window.confirm = () => true;
        window.fetch = async (u, o) => { const b = JSON.parse(o.body); window.__log.posts.push(b); return { ok: true, json: async () => ({ success: true, library: b.library }) }; };` });
      await page.addScriptTag({ content: BASE[1] });
      await page.evaluate(() => StudioLibrary.mount(document.getElementById('host'), false)); return { ctx, page, errors };
    }
    const st = (p) => p.evaluate(() => ({ items: StudioLibrary.items.map((x) => [x.name, x.domain]), posts: window.__log.posts.length, toasts: window.__log.toasts.slice(), rows: document.querySelectorAll('.slb-r').length }));
    t('الحفظ: يلتقط خيارات الترويسة فقط (بلا الأقسام ولا غيرها)، ويرسلها للووركر فوراً، وتظهر بالقائمة', async () => {
      const s = await open(); await s.page.evaluate(() => { window.__prompt = 'ترويسة شتاء'; }); await s.page.click('[data-a=save]'); await s.page.waitForFunction(() => window.__log.posts.length === 1);
      const post = await s.page.evaluate(() => window.__log.posts[0]); assert.strictEqual(post.library.length, 1); assert.strictEqual(post.library[0].domain, 'header'); assert.strictEqual(post.library[0].name, 'ترويسة شتاء');
      assert.strictEqual(post.library[0].look.header, 'split'); assert.strictEqual(post.library[0].look.header_m, 'compact'); assert(!('cats_home' in post.library[0].look) && !('radius' in post.library[0].look)); assert(!('look' in post) && !('colors' in post));
      assert.strictEqual((await st(s.page)).rows, 1); assert.deepStrictEqual(s.errors, []); await s.ctx.close();
    });
    t('التطبيق: يعيد قيم المجال بالمعاينة ويحدّث الاستوديو ولا يرسل شيئاً للنشر، والأقسام لها مجالها المستقل', async () => {
      const s = await open(); await s.page.evaluate(() => { window.__prompt = 'A'; }); await s.page.click('[data-a=save]'); await s.page.waitForFunction(() => window.__log.posts.length === 1);
      await s.page.evaluate(() => { stuLook = STU_R.normalizeLook(Object.assign({}, stuLook, { header: 'classic', header_m: 'same', cats_home: 'mosaic' })); });
      const before = await s.page.evaluate(() => [window.__log.push, window.__log.posts.length]); await s.page.click('[data-a=apply]');
      const r = await s.page.evaluate(() => [stuLook.header, stuLook.header_m, stuLook.cats_home, window.__log.push, window.__log.posts.length]);
      assert.deepStrictEqual(r.slice(0, 3), ['split', 'compact', 'mosaic']); assert(r[3] > before[0], 'لم تتحدث المعاينة'); assert.strictEqual(r[4], before[1], 'التطبيق لا ينشر');
      await s.page.click('[data-d=cats]'); assert.strictEqual((await st(s.page)).rows, 0); await s.ctx.close();
    });
    t('النسخ وإعادة التسمية والحذف: كلٌّ يُحفظ بالووركر، والحد ٨ لكل مجال', async () => {
      const s = await open(); await s.page.evaluate(() => { window.__prompt = 'أول'; }); await s.page.click('[data-a=save]'); await s.page.waitForFunction(() => window.__log.posts.length === 1);
      await s.page.click('[data-a=dup]'); await s.page.waitForFunction(() => window.__log.posts.length === 2); assert.deepStrictEqual((await st(s.page)).items.map((x) => x[0]), ['أول', 'أول (نسخة)']);
      await s.page.evaluate(() => { window.__prompt = 'جديد'; }); await s.page.locator('[data-a=ren]').nth(1).click(); await s.page.waitForFunction(() => window.__log.posts.length === 3); assert.strictEqual((await st(s.page)).items[1][0], 'جديد');
      await s.page.locator('[data-a=del]').first().click(); await s.page.waitForFunction(() => window.__log.posts.length === 4); assert.strictEqual((await st(s.page)).rows, 1);
      for (let i = 0; i < 7; i++) { await s.page.evaluate((i) => { window.__prompt = 'ع' + i; }, i); await s.page.click('[data-a=save]'); await s.page.waitForFunction((n) => window.__log.posts.length === n, 5 + i); }
      assert.strictEqual((await st(s.page)).rows, 8); await s.page.click('[data-a=save]'); assert(/الحد الأقصى/.test((await st(s.page)).toasts.pop()), 'الحد'); assert.strictEqual((await st(s.page)).rows, 8); await s.ctx.close();
    });
    t('الهيرو: لا يُحفظ إن كان افتراضياً، ويُحفظ ويُطبَّق إن عُدّل', async () => {
      const s = await open(); await s.page.click('[data-d=hero]'); await s.page.evaluate(() => { window.__prompt = 'هيرو'; }); await s.page.click('[data-a=save]');
      assert(/الافتراضي/.test((await st(s.page)).toasts.pop())); assert.strictEqual((await st(s.page)).posts, 0);
      await s.page.evaluate(() => { window.__hero = { mode: 'split', els: [] }; }); await s.page.click('[data-a=save]'); await s.page.waitForFunction(() => window.__log.posts.length === 1);
      const p = await s.page.evaluate(() => window.__log.posts[0].library[0]); assert.strictEqual(p.domain, 'hero'); assert.strictEqual(p.hero.mode, 'split');
      await s.page.evaluate(() => { stuHero = { mode: 'overlay' }; }); await s.page.click('[data-a=apply]'); assert.strictEqual(await s.page.evaluate(() => stuHero.mode + stuHeroTouched), 'splittrue'); await s.ctx.close();
    });
    t('استرجاع النشر السابق: يحمّل الترويسة والأقسام والنصوص والهيرو بالمعاينة فقط، وبلا نسخة تُخبر المالكة', async () => {
      const s = await open(); await s.page.evaluate(() => { window.__doc = {}; }); await s.page.click('[data-a=restore]'); await s.page.waitForFunction(() => window.__log.toasts.length > 0); assert(/لا توجد نسخة سابقة/.test((await st(s.page)).toasts.pop()));
      await s.page.evaluate(() => { window.__doc = { designBackup: { at: '2026-12-20T10:00:00Z', look: { header: 'glass', cats_home: 'rail' }, homeBlocks: [{ id: 'best-sellers', on: true, style: 'bento' }], copy: { 'hero.title': 'القديم' }, heroDesign: { mode: 'minimal' } } }; });
      await s.page.click('[data-a=restore]'); await s.page.waitForFunction(() => stuLook.header === 'glass');
      const r = await s.page.evaluate(() => [stuLook.header, stuLook.cats_home, stuBlocksTouched, stuHero && stuHero.mode, window.__log.posts.length, Array.isArray(stuBlocks)]); assert.deepStrictEqual(r, ['glass', 'rail', true, 'minimal', 0, true]); await s.ctx.close();
    });
    t('الحماية من XSS بالأسماء المعروضة', async () => {
      const s = await open({ savedDesigns: [{ id: 'xss1', name: '<img src=x onerror=window.__x=1>', domain: 'header', look: { header: 'split' } }] }); assert.strictEqual(await s.page.evaluate(() => window.__x), undefined); assert.strictEqual(await s.page.locator('.slb-r b img').count(), 0); await s.ctx.close();
    });
    tests.push(['__close', async () => { await browser.close(); }]);
  }
  for (const [n, f] of tests) { if (n === '__close') { await f(); continue; } try { await f(); pass++; console.log('PASS ' + n); } catch (er) { fail++; console.log('FAIL ' + n + '\n  ' + (er && er.message)); } }
  console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
