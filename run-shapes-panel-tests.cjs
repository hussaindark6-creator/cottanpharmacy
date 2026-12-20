/* run-shapes-panel-tests.cjs — لوحة «عرض المنتجات» الجديدة (تبويبات: تصميم البطاقة / تخصيص البطاقة / تخطيط القسم) في Chromium حقيقي عبر shapes-harness.html.
   يتخطّى بأمان إن لم يتوفر Playwright. مسار بديل: PLAYWRIGHT_PATH. */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
if (!pw || !fs.existsSync(pw.chromium.executablePath())) { console.log('(تخطّي اختبارات المتصفح: Playwright/Chromium غير متوفر)\n\nالنتيجة: 0 نجح | 0 فشل'); process.exit(0); }
const ROOT = __dirname, MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };
function adminCsp() { try { const blk = fs.readFileSync(path.join(__dirname, 'public/_headers'), 'utf8').split(/\n(?=\/)/).find((b) => b.startsWith('/admin.html')); return (/Content-Security-Policy:\s*(.*)/.exec(blk) || [])[1] || ''; } catch (e) { return ''; } }
const CSP = adminCsp();   // سياسة CSP الفعلية لصفحة الأدمن: إن حجبت iframe/srcdoc أو الأنماط يفشل الاختبار
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  const hd = { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }; if (path.extname(p) === '.html' && CSP) hd['Content-Security-Policy'] = CSP; res.writeHead(200, hd); res.end(fs.readFileSync(p));
});
let pass = 0, fail = 0; const tests = [], t = (name, fn) => tests.push([name, fn]), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
  async function open(opts) {
    opts = opts || {}; const ctx = await browser.newContext({ viewport: opts.viewport || { width: 460, height: 900 }, locale: 'ar' }); const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|fonts\./.test(m.text() + m.location().url)) errors.push('console: ' + m.text()); });
    if (opts.pre) await page.addInitScript(opts.pre);
    await page.goto(base + (fs.existsSync(path.join(__dirname, 'tests/shapes-harness.html')) ? '/tests/shapes-harness.html' : '/shapes-harness.html')); await page.waitForSelector('[data-sps=grid] [data-lay]', { state: 'attached', timeout: 5000 });
    // المجموعة تبدأ مطوية كبقية مجموعات الاستوديو؛ تفتحها المستخدمة بالنقر على عنوانها
    if (!opts.pre) { assert.strictEqual(await page.locator('[data-sps=grid]').isVisible(), false); await page.evaluate(() => document.querySelector('[data-gid="x-shapes"]').classList.remove('closed')); }   // مع بقايا قديمة تُفتح المجموعة تلقائياً ولا نفتحها نحن
    return { ctx, page, errors, close: () => ctx.close() };
  }
  const roles = (p) => p.evaluate(() => window.StudioProductShapes.core.getDesign().roles);
  const layoutOf = (p, role) => p.evaluate((r) => { const d = window.StudioProductShapes.core.getDesign(); const c = d.cards.find((x) => x.id === d.roles[r]); return c ? c.layout : 'classic'; }, role);
  const savedOk = (p) => p.waitForFunction(() => document.getElementById('spsStatus').textContent.indexOf('حُفظت') !== -1, null, { timeout: 12000 });

  const design = (p) => p.evaluate(() => window.StudioProductShapes.core.getDesign());
  const pick = async (s, area, lay) => { await s.page.click('[data-area="' + area + '"]'); await s.page.click('[data-sps=grid] [data-lay="' + lay + '"]'); };
  const cardOf = async (p, area) => p.evaluate((a) => { const d = window.StudioProductShapes.core.getDesign(); return d.cards.find((c) => c.id === d.roles[a]); }, area);
  t('التبويبات الثلاثة موجودة، والافتراضي «تصميم البطاقة» بنفس الشبكة، والتخصيص يشرح سبب عدم توفره للبطاقة الافتراضية وللمناطق كلها', async () => {
    const s = await open(); assert.deepStrictEqual(await s.page.locator('[data-tab]').evaluateAll((a) => a.map((x) => x.getAttribute('data-tab'))), ['card', 'custom', 'section']); assert.strictEqual(await s.page.locator('[data-tab].on').getAttribute('data-tab'), 'card');
    await s.page.click('[data-tab=custom]'); assert(/اختاري منطقة محدّدة/.test(await s.page.locator('[data-sps=pane]').textContent()));
    await s.page.click('[data-area="best-sellers"]'); assert(/بطاقة المتجر الافتراضية/.test(await s.page.locator('[data-sps=pane]').textContent())); assert.strictEqual(await s.page.locator('[data-cc]').count(), 0);
    await s.page.click('[data-tab=card]'); assert((await s.page.locator('[data-sps=grid] [data-lay]').count()) >= 21); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('إخفاء/إظهار عنصر: يُرسل للمعاينة الحقيقية فوراً ويُحفظ مسودة، ولا يظهر إلا ما يغيّر الناتج فعلاً (supports)', async () => {
    const s = await open(); await pick(s, 'best-sellers', 'overlay-info'); await s.page.click('[data-tab=custom]');
    const names = await s.page.locator('[data-cc]').evaluateAll((a) => a.map((x) => x.getAttribute('data-cc'))); assert(names.includes('price') && names.includes('name') && names.length >= 5, names.join());
    await s.page.uncheck('[data-cc=price]'); const c = await cardOf(s.page, 'best-sellers'); assert.strictEqual(c.comps.find((x) => x.c === 'price').on, false);
    await s.page.waitForFunction(() => window.__got && window.__got.type === 'design-preview' && window.__got.design.cards.some((k) => k.layout === 'overlay-info' && k.comps.some((x) => x.c === 'price' && x.on === false)), null, { timeout: 4000 });
    await savedOk(s.page); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('ترتيب العناصر: ▲▼ يغيّران الترتيب فعلاً في التصميم، والأزرار الطرفية معطّلة', async () => {
    const s = await open(); await pick(s, 'offers', 'ticket-dotted'); await s.page.click('[data-tab=custom]');
    const order = async () => (await cardOf(s.page, 'offers')).comps.map((x) => x.c);
    const rows = await s.page.locator('[data-cc]').evaluateAll((a) => a.map((x) => x.getAttribute('data-cc'))); const first = rows[0], second = rows[1];
    assert.strictEqual(await s.page.locator('[data-act=up][data-comp="' + first + '"]').isDisabled(), true); assert.strictEqual(await s.page.locator('[data-act=down][data-comp="' + rows[rows.length - 1] + '"]').isDisabled(), true);
    const before = await order(); await s.page.click('[data-act=down][data-comp="' + first + '"]'); const after = await order();
    assert(after.indexOf(first) > before.indexOf(first) && after.indexOf(second) < before.indexOf(second), 'لم يتغير الترتيب: ' + before.join() + ' → ' + after.join());
    assert.strictEqual(await s.page.locator('[data-cc]').first().getAttribute('data-cc'), second); await s.page.click('[data-act=up][data-comp="' + first + '"]'); assert.deepStrictEqual(await order(), before); await s.close();
  });
  t('خصائص المظهر لكل جهاز: حدّ البطاقة على الكمبيوتر وآخر للجوال يُحفظان منفصلين، و«نفس الكمبيوتر» يزيل تخصيص الجهاز', async () => {
    const s = await open(); await pick(s, 'best-sellers', 'price-focus'); await s.page.click('[data-tab=custom]');
    await s.page.selectOption('[data-cp=border]', 'strong'); let c = await cardOf(s.page, 'best-sellers'); assert.strictEqual(c.p.border, 'strong');
    await s.page.click('[data-dev=mobile]'); assert.strictEqual(await s.page.locator('[data-cp=border] option').first().textContent(), 'نفس الكمبيوتر');
    await s.page.selectOption('[data-cp=border]', 'accent'); c = await cardOf(s.page, 'best-sellers'); assert.strictEqual(c.p.border, 'strong'); assert.strictEqual(c.r.mobile.border, 'accent');
    await s.page.selectOption('[data-cp=border]', ''); c = await cardOf(s.page, 'best-sellers'); assert(!c.r || !c.r.mobile || c.r.mobile.border === undefined, 'لم يُزل تخصيص الجوال'); assert.strictEqual(c.p.border, 'strong');
    await s.page.click('[data-dev=desktop]'); await s.page.selectOption('[data-cp=radius]', 'lg'); c = await cardOf(s.page, 'best-sellers'); assert.strictEqual(c.p.radius, 'lg'); await savedOk(s.page); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('بطاقة مشتركة بين منطقتين: تحذير بعدد الأماكن، و«تخصيص مستقل» ينسخها فلا يتأثر المكان الآخر', async () => {
    const s = await open(); await s.page.click('[data-area="*"]'); await s.page.click('[data-sps=grid] [data-lay="catalog-plain"]'); await s.page.click('[data-area="offers"]'); await s.page.click('[data-tab=custom]');
    assert(/تُستعمل في 7 أماكن/.test(await s.page.locator('.sps-warn').textContent()), await s.page.locator('.sps-warn').textContent());
    await s.page.click('[data-act=own]'); const d = await design(s.page); assert.notStrictEqual(d.roles.offers, d.roles['best-sellers']); assert.strictEqual(await s.page.locator('.sps-warn').count(), 0);
    await s.page.selectOption('[data-cp=radius]', 'pill'); const mine = await cardOf(s.page, 'offers'), other = await cardOf(s.page, 'best-sellers'); assert.strictEqual(mine.p.radius, 'pill'); assert(!other.p.radius, 'تسرّب التخصيص للبطاقة المشتركة'); await s.close();
  });
  t('تبويب تخطيط القسم: أقسام الرئيسية الثلاثة تعرض محرر الكتل نفسه، والمناطق الأخرى تشرح مكان ضبط تخطيطها', async () => {
    const s = await open(); await s.page.evaluate(() => { window.stuBlocks = [{ id: 'best-sellers', on: true, style: 'grid' }, { id: 'offers', on: false, style: 'bento' }]; window.stuBlockLayoutHtml = (b, i) => '<div data-test-blk="' + b.id + '" data-i="' + i + '">محرر</div>'; });
    await s.page.click('[data-tab=section]'); assert(/مستقلاً عن تصميم البطاقة/.test(await s.page.locator('[data-sps=pane]').textContent()));
    await s.page.click('[data-area="best-sellers"]'); assert.strictEqual(await s.page.locator('[data-test-blk="best-sellers"]').count(), 1);
    await s.page.click('[data-area="offers"]'); assert.strictEqual(await s.page.locator('[data-test-blk="offers"]').count(), 1); assert(/مخفي حالياً/.test(await s.page.locator('[data-sps=pane]').textContent()));
    await s.page.click('[data-area="new-arrivals"]'); assert(/غير موجود بكتل الرئيسية/.test(await s.page.locator('[data-sps=pane]').textContent()));
    await s.page.click('[data-area="listing"]'); assert(/شبكة المتجر العامة/.test(await s.page.locator('[data-sps=pane]').textContent())); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('الواجهة على الجوال 390px: تبويب التخصيص كاملاً بلا تمرير أفقي ولا أخطاء', async () => {
    const s = await open({ viewport: { width: 390, height: 900 } }); await pick(s, 'best-sellers', 'line-price'); await s.page.click('[data-tab=custom]'); await s.page.click('[data-dev=tablet]');
    assert((await s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0); assert((await s.page.locator('.sps-row').count()) >= 5); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  for (const [name, fn] of tests) { try { await fn(); pass++; console.log('PASS ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n      ' + String(e && e.message || e).split('\n').slice(0, 3).join(' | ')); } }
  await browser.close(); server.close(); console.log(`\nالنتيجة: ${pass} نجح | ${fail} فشل`); process.exit(fail ? 1 : 0);
})();
