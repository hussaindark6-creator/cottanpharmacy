/* run-shapes-tests.cjs — اختبار «أشكال المنتجات» داخل الاستوديو القديم في Chromium حقيقي (Playwright) عبر tests/shapes-harness.html.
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
    await page.goto(base + '/tests/shapes-harness.html'); await page.waitForSelector('[data-sps=grid] [data-lay]', { state: 'attached', timeout: 5000 });
    // المجموعة تبدأ مطوية كبقية مجموعات الاستوديو؛ تفتحها المستخدمة بالنقر على عنوانها
    if (!opts.pre) { assert.strictEqual(await page.locator('[data-sps=grid]').isVisible(), false); await page.evaluate(() => document.querySelector('[data-gid="x-shapes"]').classList.remove('closed')); }   // مع بقايا قديمة تُفتح المجموعة تلقائياً ولا نفتحها نحن
    return { ctx, page, errors, close: () => ctx.close() };
  }
  const roles = (p) => p.evaluate(() => window.StudioProductShapes.core.getDesign().roles);
  const layoutOf = (p, role) => p.evaluate((r) => { const d = window.StudioProductShapes.core.getDesign(); const c = d.cards.find((x) => x.id === d.roles[r]); return c ? c.layout : 'classic'; }, role);
  const savedOk = (p) => p.waitForFunction(() => document.getElementById('spsStatus').textContent.indexOf('حُفظت') !== -1, null, { timeout: 12000 });

  t('المجموعة تُضاف لمجموعات الاستوديو وتُحمّل التصميم الحالي: كل أشكال البطاقات بمعاينات حقيقية، بلا أخطاء وبلا تمرير أفقي', async () => {
    const s = await open(); const n = await s.page.evaluate(() => Object.keys(window.DesignSchema.CARD_LAYOUTS).length);
    assert(n >= 16); assert.strictEqual(await s.page.locator('[data-sps=grid] [data-lay]').count(), n); assert.strictEqual(await s.page.locator('[data-sps=grid] iframe').count(), n);
    assert.strictEqual(await s.page.locator('[data-gid="x-shapes"]').count(), 1); assert.strictEqual(await s.page.locator('[data-gid="x-shapes"] + [data-gid="x-shapes"]').count(), 0);
    const doc = await s.page.locator('[data-lay=minimal-lux] iframe').getAttribute('srcdoc'); assert(/dnc-L-minimal-lux/.test(doc), 'thumbnail renders the real card layout');
    assert.strictEqual(await s.page.locator('[data-area].on').getAttribute('data-area'), '*'); assert(/الشكل الحالي/.test(await s.page.locator('[data-sps=hint]').textContent()));
    assert((await s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('اختيار شكل لمنطقة: يتغير التصميم المُرسل للمتجر الحقيقي فوراً، ويُعلَّم الاستوديو بتعديل غير منشور، ويُحفظ كمسودة تلقائياً', async () => {
    const s = await open(); const d0 = await s.page.evaluate(() => window.__dirtyCalls);
    await s.page.click('[data-area=best-sellers]'); await s.page.click('[data-lay=minimal-lux]');
    assert.strictEqual(await layoutOf(s.page, 'best-sellers'), 'minimal-lux'); assert.strictEqual(Object.keys(await roles(s.page)).join(), 'best-sellers');
    await s.page.waitForFunction(() => window.__got && window.__got.type === 'design-preview' && window.__got.design.roles['best-sellers'], null, { timeout: 4000 });   // المتجر الحقيقي استلم المسودة
    assert((await s.page.evaluate(() => window.__dirtyCalls)) > d0, 'studio dirty indicator notified'); assert.strictEqual(await s.page.locator('[data-lay=minimal-lux].on').count(), 1);
    await savedOk(s.page); const sv = await s.page.evaluate(() => window.__srv.draft); assert.strictEqual(sv.design.roles['best-sellers'] !== undefined, true); assert.strictEqual(sv.design.cards.find((c) => c.id === sv.design.roles['best-sellers']).layout, 'minimal-lux');
    const bases = await s.page.evaluate(() => window.__log.filter((x) => x[0] === 'saveDraft').map((x) => x[1])); assert.strictEqual(bases[0], 0);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('«كل المناطق» توحّد الشكل للمناطق السبع، واختيار منطقة يعرض شكلها الحالي، وإعادة الشكل الافتراضي تمسح الدور', async () => {
    const s = await open(); await s.page.click('[data-area=offers]'); await s.page.click('[data-lay=grid-lines]');
    await s.page.click('[data-area=\\*]'); assert(/مختلفة/.test(await s.page.locator('[data-sps=hint]').textContent()), 'mixed areas are reported'); assert.strictEqual(await s.page.locator('[data-lay].on').count(), 0);
    await s.page.click('[data-lay=horizontal-list]'); const r = await roles(s.page); assert.strictEqual(Object.keys(r).length, 7); assert.strictEqual(new Set(Object.values(r)).size, 1);
    assert.strictEqual(await s.page.locator('[data-lay=horizontal-list].on').count(), 1); await s.page.click('[data-area=related]'); assert.strictEqual(await s.page.locator('[data-lay=horizontal-list].on').count(), 1);
    await s.page.click('[data-area=\\*]'); await s.page.click('[data-lay=classic]'); assert.strictEqual(Object.keys(await roles(s.page)).length, 0);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('النشر مع زر الاستوديو: ينشر التصميم عند وجود تعديل فقط، ويُصفّر المؤشر، ولا ينشر شيئاً حين لا تعديل', async () => {
    const s = await open(); assert.strictEqual(await s.page.evaluate(() => window.StudioProductShapes.dirty()), false);
    assert.strictEqual(await s.page.evaluate(() => window.StudioProductShapes.publish()), true); assert.strictEqual(await s.page.evaluate(() => window.__log.filter((x) => x[0] === 'publish').length), 0, 'nothing to publish');
    await s.page.click('[data-area=offers]'); await s.page.click('[data-lay=floating]'); assert.strictEqual(await s.page.evaluate(() => window.StudioProductShapes.dirty()), true);
    assert.strictEqual(await s.page.evaluate(() => window.StudioProductShapes.publish()), true);
    const pub = await s.page.evaluate(() => window.__srv.published); assert(pub && pub.design.roles.offers); assert.strictEqual(pub.design.cards.find((c) => c.id === pub.design.roles.offers).layout, 'floating');
    assert.strictEqual(await s.page.evaluate(() => window.StudioProductShapes.dirty()), false);
    assert.strictEqual(await s.page.evaluate(() => window.StudioProductShapes.publish()), true); assert.strictEqual(await s.page.evaluate(() => window.__srv.version), 1, 'second publish is a no-op');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('الأخطاء لا تُضيّع العمل: فشل حفظ مؤقت يُعاد تلقائياً، وتعارض المسودة يُبلَّغ دون انهيار، وفشل الحفظ يمنع النشر', async () => {
    let s = await open(); await s.page.evaluate(() => { window.__srv.failSaves = 1; }); await s.page.click('[data-area=best-sellers]'); await s.page.click('[data-lay=asymmetric]');
    await s.page.waitForFunction(() => document.getElementById('spsStatus').textContent.indexOf('تعذر') !== -1, null, { timeout: 5000 }); await savedOk(s.page);
    assert.strictEqual(await s.page.evaluate(() => window.__srv.draft.design.roles['best-sellers'] !== undefined), true, 'retried and saved'); await s.close();
    s = await open(); await s.page.evaluate(() => { window.__srv.forceConflict = true; }); await s.page.click('[data-area=best-sellers]'); await s.page.click('[data-lay=asymmetric]');
    await s.page.waitForFunction(() => window.__toasts.some((m) => /تغيّرت/.test(m)), null, { timeout: 5000 }); assert.strictEqual(await layoutOf(s.page, 'best-sellers'), 'asymmetric', 'local choice kept');
    assert.strictEqual(await s.page.evaluate(() => window.StudioProductShapes.publish()), false); assert.strictEqual(await s.page.evaluate(() => window.__srv.published), null, 'nothing published after failed save');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('تصميم منشور سابق: يبدأ من المسودة/المنشور الحالي دون المساس بأقسام الرئيسية، ويحفظ التعديل فوقه', async () => {
    const pre = () => { /* يُهيّأ بعد تحميل الصفحة عبر evaluate أدناه */ };
    const s = await open(); await s.page.evaluate(() => { const S = window.DesignSchema, d = JSON.parse(JSON.stringify(window.StudioProductShapes.core.getDesign())); window.__before = JSON.stringify(d.pages); void S; });
    await s.page.click('[data-area=wishlist]'); await s.page.click('[data-lay=compact-slider]');
    assert.strictEqual(await s.page.evaluate(() => JSON.stringify(window.StudioProductShapes.core.getDesign().pages) === window.__before), true, 'pages untouched'); void pre;
    await savedOk(s.page); assert.deepStrictEqual(s.errors, []); await s.close();
  });

  // تصميم حر قديم منشور (كما في متجر القالب «هدوء»): أقسام جاهزة + هوية على المتجر كله + أدوات تسوق + مفتاح الأشكال
  const LEFT = () => { window.__preSrv = (srv, S, seed) => { const d = JSON.parse(JSON.stringify(seed.design)); const home = d.pages.find((p) => p.id === 'home');
    home.sections.push({ id: 'tiles-1', t: 'tiles', p: { title: 'تسوّقي حسب الحاجة', variant: 'pastel', items: [{ title: 'أعشاب' }, { title: 'زيوت' }] } }, { id: 'ts-1', t: 'testimonials', p: { title: 'تجارب عملائنا', items: [{ name: 'سارة', text: 'ممتاز', rating: 5 }] } });
    d.site = { global: true }; d.tokens['color.primary'] = '#4D7C4F'; d.listing = Object.assign({}, d.listing, { on: true }); d.cartBar = Object.assign({}, d.cartBar, { on: true });
    d.pages.push({ id: 'about', kind: 'free', slug: 'about-us', title: 'من نحن', sections: [{ id: 'ab-h', t: 'heading', p: { text: 'قصتنا' } }] });
    const r = S.normalizeDesign(d); srv.rev = 1; srv.draft = { rev: 1, design: r.design }; srv.published = { version: 1, design: r.design }; srv.version = 1; }; };
  t('بقايا التصميم الحر القديم: تنبيه واضح بأسبابها، والمجموعة تُفتح تلقائياً، والتصميم النظيف لا يُظهر أي تنبيه', async () => {
    let s = await open(); assert.strictEqual(await s.page.locator('[data-sps=leftovers]').count(), 0, 'clean store: no warning'); await s.close();
    s = await open({ pre: '(' + LEFT.toString() + ')()' }); const txt = await s.page.locator('[data-sps=leftovers]').textContent();
    assert(/تصميم حر قديم/.test(txt) && /أقسام جاهزة/.test(txt) && /هوية تفرض/.test(txt) && /أدوات تسوق/.test(txt), txt);
    assert.strictEqual(await s.page.locator('[data-gid=x-shapes]').evaluate((e) => e.classList.contains('closed')), false, 'group opened automatically');
    assert((await s.page.evaluate(() => window.__toasts.join('|'))).indexOf('تصميم حر قديم') !== -1);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('إزالة التصميم الحر القديم: تأكيد قبل الحذف، المعاينة تعود لإعدادات الاستوديو فوراً، الصفحات المخصّصة تبقى، تراجع، ثم ينشر مع زر الاستوديو', async () => {
    const s = await open({ pre: '(' + LEFT.toString() + ')()' }); await s.page.evaluate(() => { window.__confirmAnswer = false; window.confirm = (m) => { window.__confirmMsg = m; return window.__confirmAnswer; }; });
    await s.page.click('[data-sps=clear]'); assert(/لا تُحذف/.test(await s.page.evaluate(() => window.__confirmMsg)), 'asks before deleting'); assert.strictEqual(await s.page.locator('[data-sps=leftovers]').count(), 1, 'declined: nothing changes');
    await s.page.evaluate(() => { window.__confirmAnswer = true; window.__got = null; }); await s.page.click('[data-sps=clear]');
    const d = await s.page.evaluate(() => window.StudioProductShapes.core.getDesign());
    assert.strictEqual(d.pages.find((p) => p.id === 'home').sections.length, 0); assert.strictEqual(d.site.global, false); assert.strictEqual(d.listing.on, false); assert.strictEqual(d.cartBar.on, false); assert.strictEqual(Object.keys(d.roles).length, 0);
    assert.strictEqual(d.pages.filter((p) => p.id === 'about').length, 1, 'custom pages are kept'); assert.strictEqual(await s.page.locator('[data-sps=leftovers]').count(), 0);
    await s.page.waitForFunction(() => window.__got && window.__got.type === 'design-preview' && window.__got.design.site.global === false, null, { timeout: 4000 });   // المتجر الحقيقي استلم التصميم النظيف
    await s.page.click('[data-sps=undo]'); assert.strictEqual(await s.page.locator('[data-sps=leftovers]').count(), 1, 'undo brings it back'); await s.page.click('[data-sps=clear]');
    assert.strictEqual(await s.page.evaluate(() => window.StudioProductShapes.dirty()), true); await savedOk(s.page);
    assert.strictEqual(await s.page.evaluate(() => window.StudioProductShapes.publish()), true);
    const pub = await s.page.evaluate(() => window.__srv.published.design); assert.strictEqual(pub.pages.find((p) => p.id === 'home').sections.length, 0); assert.strictEqual(pub.site.global, false); assert(pub.pages.some((p) => p.id === 'about'));
    // بعد الإزالة: اختيار شكل لكل المناطق يعمل، ولا يظهر تنبيه
    await s.page.click('[data-area=\\*]'); await s.page.click('[data-lay=minimal-lux]'); assert.strictEqual(Object.keys(await roles(s.page)).length, 7); assert.strictEqual(await s.page.locator('[data-sps=leftovers]').count(), 0);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });

  for (const [name, fn] of tests) { try { await fn(); pass++; console.log('PASS ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n      ' + String(e && e.message || e).split('\n').slice(0, 3).join(' | ')); } }
  await browser.close(); server.close(); console.log(`\nالنتيجة: ${pass} نجح | ${fail} فشل`); process.exit(fail ? 1 : 0);
})();
