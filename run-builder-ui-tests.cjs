/* run-builder-ui-tests.cjs — اختبار واجهة المحرر في متصفح Chromium حقيقي (Playwright) عبر tests/builder-harness.html.
   يتخطّى بأمان إن لم يتوفر Playwright أو المتصفح (لا يفشل البناء). مسار بديل لـplaywright: PLAYWRIGHT_PATH. */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
if (!pw || !fs.existsSync(pw.chromium.executablePath())) { console.log('(تخطّي اختبارات المتصفح: Playwright/Chromium غير متوفر)\n\nالنتيجة: 0 نجح | 0 فشل'); process.exit(0); }

const ROOT = __dirname, MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };
// نفس سياسة CSP الفعلية لصفحة الأدمن (من public/_headers) تُطبَّق على صفحة الاختبار: إن حجبت iframe/srcdoc أو الأنماط يفشل الاختبار
function adminCsp() {
  try { const blk = fs.readFileSync(path.join(__dirname, 'public/_headers'), 'utf8').split(/\n(?=\/)/).find((b) => b.startsWith('/admin.html')); return (/Content-Security-Policy:\s*(.*)/.exec(blk) || [])[1] || ''; } catch (e) { return ''; }
}
const CSP = adminCsp();
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end('nf'); }
  const hd = { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }; if (path.extname(p) === '.html' && CSP) hd['Content-Security-Policy'] = CSP;
  res.writeHead(200, hd); res.end(fs.readFileSync(p));
});

let pass = 0, fail = 0; const tests = [];
const t = (name, fn) => tests.push([name, fn]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });

  async function open(opts) {
    opts = opts || {};
    const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1400, height: 850 }, locale: 'ar' });
    const page = await ctx.newPage(); const errors = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message)); page.on('console', (m) => { if (m.type() === 'error' && !/ERR_NAME_NOT_RESOLVED|ERR_INTERNET_DISCONNECTED|fonts\.g/.test(m.text() + m.location().url)) errors.push('console: ' + m.text()); });
    if (opts.pre) await page.addInitScript(opts.pre);
    await page.goto(base + '/tests/builder-harness.html' + (opts && opts.legacy ? '?legacy=1' : ''));
    await page.waitForSelector('.bld [data-r=tree] .bld-row', { state: 'attached', timeout: 5000 });
    await page.waitForFunction(() => document.querySelector('.bld-frame').contentDocument.querySelector('[data-n]'), null, { timeout: 5000 });
    const f = page.frameLocator('.bld-frame');
    return { ctx, page, f, errors, close: () => ctx.close() };
  }
  // لوحة الخصائص الجديدة: المحتوى والتصميم والألوان ظاهرة، و«خيارات إضافية» مطوية؛ cnt يفتحها ثم يعدّ الحقل
  const adv = async (p) => { const g = p.locator('[data-grp=x]'); if (await g.count() && !(await g.evaluate((e) => e.open))) await g.locator('summary').click(); };
  const cnt = async (p, key) => { await adv(p); return p.locator(key ? '[data-field=' + key + ']' : '[data-field]').count(); };
  const rows = (p) => p.locator('[data-r=tree] .bld-row');
  const saved = async (p) => p.waitForFunction(() => document.querySelector('[data-r=status]').getAttribute('data-status') === 'saved', null, { timeout: 4000 });
  const srv = (p, fn) => p.evaluate(fn);
  const design = (p) => p.evaluate(() => window.__ui.core.getDesign());

  t('إقلاع: الواجهة والمعاينة والشجرة من بذرة التصميم القديم، بلا أخطاء، بلا تمرير أفقي', async () => {
    const s = await open();
    assert.strictEqual(await rows(s.page).count(), 12);                              // كتل الرئيسية القديمة (hero/…): 12
    assert((await s.page.locator('[data-r=page] option').count()) === 12);
    assert(await s.f.locator('[data-n="home"]').count() === 1);
    assert(/محفوظ/.test(await s.page.locator('[data-r=status]').textContent()));
    const ov = await s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); assert(ov <= 0, 'overflow ' + ov);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('إضافة قسم وعنصر من القائمة: الشجرة والمعاينة والحفظ التلقائي بـbaseRev الصحيح', async () => {
    const s = await open(); const n0 = await rows(s.page).count();
    await s.page.click('[data-add=content]'); await s.page.click('[data-add=heading]');
    assert.strictEqual(await rows(s.page).count(), n0 + 2);
    assert.strictEqual(await s.f.locator('[data-t=content] [data-t=heading]').count(), 1);       // العنوان داخل القسم المحدد
    await saved(s.page);
    const log = await srv(s.page, () => window.__log.filter((x) => x[0] === 'saveDraft').map((x) => x[1]));
    assert.strictEqual(log[0], 0); assert(log.every((v, i) => i === 0 || v === log[i - 1] + 1), JSON.stringify(log));
    const d = await srv(s.page, () => window.__srv.draft.design); assert(JSON.stringify(d).includes('عنوان جديد'));
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('تحديد من المعاينة + لوحة خصائص ذكية + تعديل حي ينعكس فوراً ويُحفظ', async () => {
    const s = await open(); await s.page.click('[data-add=content]'); await s.page.click('[data-add=heading]');
    await s.f.locator('[data-t=heading]').click();
    assert(await s.page.locator('[data-field=text]').count() === 1 && await cnt(s.page, 'cols') === 0 && await cnt(s.page, 'bind') === 0);
    await s.page.fill('[data-f=text]', 'أهلاً بكِ في متجرنا');
    assert.strictEqual((await s.f.locator('[data-t=heading]').textContent()).trim(), 'أهلاً بكِ في متجرنا');
    await s.page.click('[data-add=collection]');
    assert(await cnt(s.page, 'cols') === 1 && await cnt(s.page, 'bind') === 1 && await cnt(s.page, 'text') === 0);
    await saved(s.page); assert(JSON.stringify(await srv(s.page, () => window.__srv.draft.design)).includes('أهلاً بكِ في متجرنا'));
    await s.close();
  });
  t('لون من اللوحة يغيّر المعاينة، والمصدر "مخصّص" وزر ↺ يعيد الوراثة', async () => {
    const s = await open(); await s.page.click('[data-add=content]'); await s.page.click('[data-add=heading]');
    const fg = s.page.locator('[data-field=fg]');
    assert(/من الهوية العامة/.test(await fg.locator('.src').first().textContent())); assert(!(await fg.locator('[data-reset]').isVisible()));
    await fg.locator('input[type=color]').fill('#ff0000');
    assert(/مخصّص/.test(await fg.locator('.src').first().textContent())); assert(await fg.locator('[data-reset]').isVisible());
    const col = await s.f.locator('[data-t=heading]').evaluate((e) => getComputedStyle(e).color); assert.strictEqual(col, 'rgb(255, 0, 0)');
    await fg.locator('[data-reset]').click();
    const col2 = await s.f.locator('[data-t=heading]').evaluate((e) => getComputedStyle(e).color); assert.notStrictEqual(col2, 'rgb(255, 0, 0)');
    await s.close();
  });
  t('تراجع/إعادة بالأزرار وبالاختصارات', async () => {
    const s = await open(); const n0 = await rows(s.page).count();
    assert(await s.page.locator('[data-r=undo]').isDisabled());
    await s.page.click('[data-add=content]'); assert.strictEqual(await rows(s.page).count(), n0 + 1);
    await s.page.click('[data-r=undo]'); assert.strictEqual(await rows(s.page).count(), n0);
    await s.page.click('[data-r=redo]'); assert.strictEqual(await rows(s.page).count(), n0 + 1);
    await s.page.locator('.bld-panel.nav').click({ position: { x: 5, y: 5 } }); await s.page.keyboard.press('Control+z'); assert.strictEqual(await rows(s.page).count(), n0);
    await s.page.keyboard.press('Control+Shift+z'); assert.strictEqual(await rows(s.page).count(), n0 + 1);
    await s.close();
  });
  t('الأجهزة: عرض الإطار، حقول استجابية فقط، تجاوز الموبايل يُحفظ في r.mobile ولا يمس الديسكتوب', async () => {
    const s = await open(); await s.page.click('[data-add=collection]');
    await s.page.fill('[data-field=cols] input', '4');
    const w = async () => (await s.page.locator('.bld-frame').boundingBox()).width;
    const w0 = await w(); await s.page.click('[data-dev=tablet]'); await sleep(300); assert(Math.abs(await w() - 768) < 3); await s.page.click('[data-dev=mobile]'); await sleep(300); assert(Math.abs(await w() - 390) < 3);
    assert(await cnt(s.page, 'cols') === 1 && await cnt(s.page, 'title') === 0 && await cnt(s.page, 'bind') === 0);
    await s.page.fill('[data-field=cols] input', '1');
    const cols = await s.f.locator('[data-t=collection] > .dn-in').evaluate((e) => getComputedStyle(e).getPropertyValue('--cols')); assert.strictEqual(cols.trim(), '1');
    await s.page.click('[data-dev=desktop]'); await sleep(300); assert(Math.abs(await w() - w0) < 3);
    const cd = await s.f.locator('[data-t=collection] > .dn-in').evaluate((e) => getComputedStyle(e).getPropertyValue('--cols')); assert.strictEqual(cd.trim(), '4');
    await saved(s.page); const node = (await srv(s.page, () => window.__srv.draft.design)).pages[0].sections.pop(); assert.deepStrictEqual(node.r, { mobile: { cols: 1 } }); assert.strictEqual(node.p.cols, 4);
    await s.close();
  });
  t('إخفاء/قفل/تكرار/حذف من الشجرة، والمقفول لا يُحذف', async () => {
    const s = await open(); await s.page.click('[data-add=content]'); const row = rows(s.page).last(); const n0 = await rows(s.page).count();
    const off0 = await s.f.locator('.is-off').count();
    await row.locator('[data-act=off]').click(); assert(await rows(s.page).last().evaluate((e) => e.classList.contains('off'))); assert.strictEqual(await s.f.locator('.is-off').count(), off0 + 1);
    await rows(s.page).last().locator('[data-act=off]').click(); assert.strictEqual(await s.f.locator('.is-off').count(), off0);
    await rows(s.page).last().locator('[data-act=lock]').click(); await rows(s.page).last().locator('.bld-lbl').click();
    await rows(s.page).last().locator('[data-act=del]').click(); assert.strictEqual(await rows(s.page).count(), n0); assert(/مقفل/.test(await s.page.locator('[data-r=toast]').textContent()));
    await rows(s.page).last().locator('[data-act=lock]').click();
    await rows(s.page).last().locator('[data-act=dup]').click(); assert.strictEqual(await rows(s.page).count(), n0 + 1);
    await rows(s.page).last().locator('[data-act=del]').click(); assert.strictEqual(await rows(s.page).count(), n0);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('سحب وإفلات: إعادة ترتيب بالشجرة، وإضافة عنصر من القائمة إلى المعاينة، ونقل بالمعاينة', async () => {
    const s = await open(); await s.page.click('[data-add=content]'); await s.page.click('[data-add=heading]'); await s.page.click('[data-add=text]');
    await s.page.evaluate(() => window.__ui.core.select(null));
    // إضافة قسمين ثم ترتيبهما: نسحب الأخير فوق الأول
    await s.page.click('[data-add=content]'); const ids0 = await s.page.evaluate(() => window.__ui.core.tree().filter((r) => r.depth === 0).map((r) => r.id));
    const lastId = ids0[ids0.length - 1], prevId = ids0[ids0.length - 2];
    await s.page.locator('[data-r=treebox]').evaluate((e) => { e.scrollTop = e.scrollHeight; });   // الصفّان الأخيران ظاهران داخل منطقة الشجرة
    await s.page.evaluate(([a, b]) => {       // سحب وإفلات فعلي بأحداث DnD الحقيقية (مستقل عن تمرير اللوحة): البدء من الصف ثم الإفلات على بدايته العليا
      const src = document.querySelector('[data-r=tree] [data-id="' + a + '"]'), dst = document.querySelector('[data-r=tree] [data-id="' + b + '"]'), dt = new DataTransfer(), r = dst.getBoundingClientRect();
      const fire = (type, el, extra) => el.dispatchEvent(new DragEvent(type, Object.assign({ bubbles: true, cancelable: true, dataTransfer: dt }, extra || {})));
      fire('dragstart', src); fire('dragover', dst, { clientX: r.left + 40, clientY: r.top + 3 }); fire('drop', dst, { clientX: r.left + 40, clientY: r.top + 3 }); fire('dragend', src);
    }, [lastId, prevId]);
    const ids1 = await s.page.evaluate(() => window.__ui.core.tree().filter((r) => r.depth === 0).map((r) => r.id));
    assert.strictEqual(ids1.indexOf(lastId), ids1.indexOf(prevId) - 1, JSON.stringify([ids0, ids1]));
    // سحب «زر» من القائمة إلى داخل قسم المحتوى بالمعاينة
    const sec = (await s.page.evaluate(() => window.__ui.core.tree().filter((r) => r.t === 'content')[0].id));
    const before = await s.page.evaluate((id) => window.__ui.core.find(id).node.c.length, sec);
    await s.page.locator('[data-add=button]').dragTo(s.f.locator('[data-n="' + sec + '"]'));
    const after = await s.page.evaluate((id) => window.__ui.core.find(id).node.c.length, sec); assert.strictEqual(after, before + 1);
    // عنصر مفرد لا يُفلت على مستوى الصفحة (يُرفض)
    const n = await s.page.evaluate(() => window.__ui.core.tree().length);
    await s.page.locator('[data-add=heading]').dragTo(s.f.locator('[data-n="home"]'), { targetPosition: { x: 30, y: 600 } });
    assert.strictEqual(await s.page.evaluate(() => window.__ui.core.tree().length), n);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('تحرير النص مباشرة داخل المعاينة (نقرتان) ويُحفظ، وEscape يلغي', async () => {
    const s = await open(); await s.page.click('[data-add=content]'); await s.page.click('[data-add=heading]');
    const hd = s.f.locator('[data-t=heading]'); await hd.dblclick(); assert.strictEqual(await hd.getAttribute('contenteditable'), 'true');
    await s.page.keyboard.press('Control+a'); await s.page.keyboard.type('عنوان مباشر'); await s.page.keyboard.press('Enter');
    assert.strictEqual((await s.f.locator('[data-t=heading]').textContent()).trim(), 'عنوان مباشر');
    assert.strictEqual(await s.page.evaluate(() => window.__ui.core.tree().find((r) => r.t === 'heading').name), 'عنوان مباشر');
    await s.f.locator('[data-t=heading]').dblclick(); await s.page.keyboard.press('Control+a'); await s.page.keyboard.type('لن يُحفظ'); await s.page.keyboard.press('Escape');
    assert.strictEqual((await s.f.locator('[data-t=heading]').textContent()).trim(), 'عنوان مباشر');
    await s.close();
  });
  t('الأمان: نص خبيث لا يتحول لعنصر ولا ينفّذ شيئاً داخل المعاينة', async () => {
    const s = await open(); await s.page.click('[data-add=content]'); await s.page.click('[data-add=heading]');
    await s.f.locator('[data-t=heading]').click(); await s.page.fill('[data-f=text]', '<img src=x onerror="parent.__pwn=1">مرحبا');
    await sleep(200);
    assert.strictEqual(await s.f.locator('[data-t=heading] img').count(), 0); assert.strictEqual(await s.page.evaluate(() => window.__pwn), undefined);
    assert(!/[<>]/.test(await s.f.locator('[data-t=heading]').textContent()));
    assert.strictEqual(await s.page.locator('.bld-frame').getAttribute('sandbox'), 'allow-same-origin'); await s.close();
  });
  t('اختصارات: Ctrl+D للتكرار وDelete للحذف وEscape للإلغاء، وليس أثناء الكتابة', async () => {
    const s = await open(); await s.page.click('[data-add=content]'); const n0 = await rows(s.page).count();
    await s.page.locator('.bld-panel.nav').click({ position: { x: 5, y: 5 } }); await s.page.keyboard.press('Control+d'); assert.strictEqual(await rows(s.page).count(), n0 + 1);
    await s.page.keyboard.press('Delete'); assert.strictEqual(await rows(s.page).count(), n0);
    await s.page.click('[data-add=heading]'); await s.f.locator('[data-t=heading]').click(); await s.page.focus('[data-f=text]'); await s.page.keyboard.press('Delete');
    assert.strictEqual(await s.f.locator('[data-t=heading]').count(), 1);                      // Delete داخل حقل نص لا يحذف العنصر
    await s.page.locator('.bld-panel.nav').click({ position: { x: 5, y: 5 } }); await s.page.keyboard.press('Escape');
    assert.strictEqual(await s.page.evaluate(() => window.__ui.core.getState().selectedId), null); await s.close();
  });
  t('تجربة واحدة ذكية: لا أوضاع (سهل/متقدم/حر)، وكل القدرات متاحة، والخيارات الإضافية مطوية', async () => {
    const s = await open(); assert.strictEqual(await s.page.locator('[data-mode]').count(), 0);
    await s.page.click('[data-add=content]'); await s.page.click('[data-add=text]');
    assert(await s.page.locator('[data-act=in]').count() === 1 && await s.page.locator('[data-act=out]').count() === 1);          // الإدخال/الإخراج متاحان دائماً
    assert.strictEqual(await s.page.locator('[data-grp=x]').evaluate((e) => e.open), false);                                      // الخيارات الإضافية مطوية
    await s.page.evaluate(() => { const c = window.__ui.core; c.select(c.tree().find((r) => r.t === 'content').id); });
    assert.strictEqual(await s.page.locator('[data-r=variants] [data-var]').count(), 4);
    await s.page.click('[data-var="layout:grid"]'); await s.page.fill('[data-field=cols] input', '2');
    const disp = await s.f.locator('[data-t=content] > .dn-in').first().evaluate((e) => getComputedStyle(e).display); assert.strictEqual(disp, 'grid'); await s.close();
  });
  t('معارض التصميم المرئية: معاينات حقيقية لكل تصميم، وتغيير شكل القسم والبطاقة والمسافات بنقرة واحدة', async () => {
    const s = await open(); await s.page.click('[data-add=collection]');
    assert.strictEqual(await s.page.locator('[data-r=variants] [data-var]').count(), 3);
    assert.strictEqual(await s.page.locator('[data-r=card-gallery] [data-card-layout]').count(), Object.keys(await s.page.evaluate(() => window.DesignSchema.CARD_LAYOUTS)).length);
    assert(await s.page.locator('[data-r=card-gallery] .bld-thf').count() >= 16);
    const doc = await s.page.locator('[data-card-layout=minimal-lux] iframe').getAttribute('srcdoc'); assert(/dnc-L-minimal-lux/.test(doc) && /dnc-/.test(doc), 'thumb must render the real card layout');
    await s.page.click('[data-var="layout:slider"]'); let n = (await design(s.page)).pages[0].sections.pop(); assert.strictEqual(n.p.layout, 'slider');
    await s.page.click('[data-card-layout=minimal-lux]'); await sleep(250);
    assert(await s.f.locator('[data-t=collection] .dnc-L-minimal-lux').count() >= 2); assert.strictEqual(await s.f.locator('[data-t=collection] .dn-ph-card').count(), 0);
    await s.page.click('[data-seg=padY] [data-v=l]'); n = (await design(s.page)).pages[0].sections.pop(); assert.strictEqual(n.p.padY, 'l');
    assert(n.p.card && (await design(s.page)).cards.find((c) => c.id === n.p.card).layout === 'minimal-lux');
    await s.page.click('[data-sw=bg] button >> nth=0'); n = (await design(s.page)).pages[0].sections.pop(); assert(/^#[0-9a-f]{6}$/i.test(n.p.bg));
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('الأقسام الجديدة (بانر/مزايا/تصنيفات/آراء/معرض/إعلان): تُضاف وتُرسم، ومحرر العناصر المتكررة يضيف ويحذف ويرتّب ويُحدّث المعاينة', async () => {
    const s = await open();
    for (const ty of ['banner', 'benefits', 'tiles', 'testimonials', 'gallery', 'announcement']) { await s.page.click('[data-add=' + ty + ']'); assert(await s.f.locator('[data-t=' + ty + ']').count() === 1, ty); }
    await s.page.evaluate(() => { const c = window.__ui.core; c.select(c.tree().find((r) => r.t === 'benefits').id); });
    assert.strictEqual(await s.page.locator('[data-r=variants] [data-var]').count(), 3);
    assert.strictEqual(await s.page.locator('[data-item-card]').count(), 3);
    await s.page.fill('[data-item="0:title"]', 'شحن مجاني'); assert(/شحن مجاني/.test(await s.f.locator('[data-t=benefits]').textContent()));
    await s.page.click('[data-item-add]'); assert.strictEqual(await s.page.locator('[data-item-card]').count(), 4);
    await s.page.click('[data-item-del="0"]'); assert.strictEqual(await s.page.locator('[data-item-card]').count(), 3); assert(!/شحن مجاني/.test(await s.f.locator('[data-t=benefits]').textContent()));
    await s.page.click('[data-var="style:divided"]'); const nd = (await design(s.page)).pages[0].sections.find((x) => x.t === 'benefits'); assert.strictEqual(nd.p.style, 'divided'); assert.strictEqual(nd.p.items.length, 3);
    await saved(s.page); assert(JSON.stringify(await srv(s.page, () => window.__srv.draft.design)).includes('divided'));
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('الهوية العامة: مجموعات ألوان وخطوط وأشكال تنعكس مباشرة على المعاينة كلها، وتُحفظ كهوية وتُسترجع، مع تراجع', async () => {
    const s = await open(); await s.page.click('[data-add=banner]'); await s.page.click('[data-stab=identity]');
    assert(await s.page.locator('[data-r=palettes] [data-palette]').count() >= 8);
    const prim = async () => s.f.locator('body').evaluate((b) => getComputedStyle(b.querySelector('.dn-page') || b).getPropertyValue('--c-primary') || '');
    await s.page.click('[data-palette="أزرق طبي"]'); assert.strictEqual((await design(s.page)).tokens['color.primary'], '#1D4ED8');
    assert(/1d4ed8/i.test(await s.f.locator('html').evaluate((h) => h.querySelector('#dn-style') ? h.querySelector('#dn-style').textContent : document.getElementById('dn-style').textContent)));
    await s.page.click('[data-shape-style="مسطح ونظيف"]'); const tk = (await design(s.page)).tokens; assert.strictEqual(tk['shape.radius'], 'none'); assert.strictEqual(tk['btn.shape'], 'square');
    await s.page.selectOption('[data-tokfont="font.head"]', 'tajawal'); assert.strictEqual((await design(s.page)).tokens['font.head'], 'tajawal');
    await s.page.locator('[data-grp=i-saved] summary').click(); await s.page.fill('[data-r=identity-name]', 'هوية الاختبار'); await s.page.click('[data-r=identity-save]');
    assert.strictEqual((await design(s.page)).presets.length, 1);
    await s.page.click('[data-palette="وردي أنيق"]'); assert.strictEqual((await design(s.page)).tokens['color.primary'], '#B76E79');
    await s.page.locator('[data-grp=i-saved] summary').click().catch(() => {}); if (!(await s.page.locator('[data-apply-identity]').isVisible())) await s.page.locator('[data-grp=i-saved] summary').click();
    await s.page.click('[data-apply-identity]'); assert.strictEqual((await design(s.page)).tokens['color.primary'], '#1D4ED8');
    await s.page.click('[data-r=undo]'); assert.strictEqual((await design(s.page)).tokens['color.primary'], '#B76E79');
    assert.strictEqual((await design(s.page)).site.global, false); await s.page.check('[data-r=site-global]'); assert.strictEqual((await design(s.page)).site.global, true);      // مفتاح «الهوية على المتجر كله»
    await s.page.click('[data-r=undo]'); assert.strictEqual((await design(s.page)).site.global, false);
    await saved(s.page); assert.strictEqual((await srv(s.page, () => window.__srv.draft.design)).tokens['font.head'], 'tajawal');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('أجزاء قابلة لإعادة الاستخدام: حفظ قسم كجزء ثم إضافته مجدداً (نسخة مستقلة) وحذفه', async () => {
    const s = await open(); await s.page.click('[data-add=benefits]'); const n0 = (await design(s.page)).pages[0].sections.length;
    await s.page.click('[data-tb=part]'); await s.page.fill('[data-r=part-name]', 'مزاياي'); await s.page.click('[data-r=part-save]');
    const d1 = await design(s.page); assert.strictEqual(d1.parts.length, 1); assert.strictEqual(d1.parts[0].name, 'مزاياي'); assert.strictEqual(d1.parts[0].node.t, 'benefits');
    await s.page.waitForSelector('[data-part]'); await s.page.click('[data-insert-part]');
    const d2 = await design(s.page); assert.strictEqual(d2.pages[0].sections.length, n0 + 1); const ids = d2.pages[0].sections.map((x) => x.id); assert.strictEqual(new Set(ids).size, ids.length);
    await s.page.click('[data-r=undo]'); assert.strictEqual((await design(s.page)).pages[0].sections.length, n0);
    await saved(s.page); assert.strictEqual((await srv(s.page, () => window.__srv.draft.design)).parts.length, 1);
    await s.page.locator('[data-part] .bld-mini').click(); assert.strictEqual((await design(s.page)).parts.length, 0);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('مكتبة القوالب: عشرة قوالب بمعاينات حقيقية، تأكيد من خطوتين، تطبيق كامل/هوية فقط، تراجع، وحفظ المسودة', async () => {
    const s = await open(); await s.page.click('[data-stab=templates]');
    assert.strictEqual(await s.page.locator('[data-r=tpl-grid] [data-tpl]').count(), 10);
    assert(await s.page.locator('[data-r=tpl-grid] .bld-tplf').count() >= 10);
    const doc = await s.page.locator('[data-tpl=tpl-beauty] iframe').getAttribute('srcdoc'); assert(/dn-/.test(doc) && /B76E79|b76e79/i.test(doc));         // معاينة بنفس المُصيِّر وبهوية القالب
    const before = await design(s.page);
    await s.page.click('[data-tpl-apply=tpl-night]'); assert.strictEqual(JSON.stringify(await design(s.page)), JSON.stringify(before));                  // نقرة واحدة = لا تغيير
    await s.page.click('[data-tpl-apply=tpl-night]');
    let d = await design(s.page); assert.strictEqual(d.tokens['color.bg'], '#0F172A'); assert(d.pages.find((p) => p.id === 'home').sections.length >= 5); assert(d.cards.some((c) => c.layout === 'glass-layered'));
    assert.strictEqual(await s.page.locator('[data-r=tpl-grid]').count(), 1);                                                                           // المعرض يبقى ظاهراً بالتبويب
    await s.page.waitForFunction(() => document.querySelector('.bld-frame').contentDocument.querySelectorAll('[data-t=banner],[data-t=collection]').length >= 2, null, { timeout: 5000 });
    await s.page.click('[data-r=undo]'); assert.strictEqual(JSON.stringify(await design(s.page)), JSON.stringify(before), 'undo restores in one step');
    await s.page.click('[data-stab=templates]'); await s.page.click('[data-tpl-identity=tpl-lux]'); await s.page.click('[data-tpl-identity=tpl-lux]');
    d = await design(s.page); assert.strictEqual(d.tokens['color.primary'], '#92400E'); assert.deepStrictEqual(d.pages, before.pages);
    await saved(s.page); assert.strictEqual((await srv(s.page, () => window.__srv.draft.design)).tokens['color.primary'], '#92400E');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('استوديو الحركة بالمحرر: مجموعة «الحركة والتفاعل» تغيّر الرموز، وتحفظ، وزر التجربة يعرض الظهور بالمعاينة', async () => {
    const s = await open(); await s.page.click('[data-add=benefits]'); await s.page.click('[data-add=tiles]'); await s.page.click('[data-stab=identity]');
    await s.page.locator('[data-grp=i-motion] summary').click();
    const tk = async () => (await design(s.page)).tokens; let t0 = await tk(); assert.strictEqual(t0['motion.reveal'], 'off'); assert.strictEqual(t0['motion.hover'], 'none');          // معطّل افتراضياً
    await s.page.click('[data-tok="motion.reveal"] [data-v=rise]'); await s.page.click('[data-tok="motion.hover"] [data-v=lift]'); await s.page.click('[data-tok="motion.stagger"] [data-v=on]'); await s.page.click('[data-tok="motion.speed"] [data-v=slow]'); await s.page.click('[data-tok="motion.micro"] [data-v=on]');
    t0 = await tk(); assert.strictEqual([t0['motion.reveal'], t0['motion.hover'], t0['motion.stagger'], t0['motion.speed'], t0['motion.micro']].join(), 'rise,lift,on,slow,on');
    await s.page.waitForFunction(() => document.querySelector('.bld-frame').contentDocument.querySelector('.dn-page[data-mo-reveal="rise"][data-mo-hover="lift"]'), null, { timeout: 4000 });   // المعاينة تعكس المفاتيح
    assert.strictEqual(await s.f.locator('.dn-s').first().evaluate((e) => getComputedStyle(e).opacity), '1', 'editor preview never hides sections');
    await s.page.click('[data-r=motion-replay]'); await sleep(120);
    assert.strictEqual(await s.page.evaluate(() => document.querySelector('.bld-frame').contentDocument.documentElement.getAttribute('data-mo-js')), '1', 'replay is running');
    await s.page.waitForFunction(() => !document.querySelector('.bld-frame').contentDocument.documentElement.hasAttribute('data-mo-js'), null, { timeout: 6000 });
    assert.strictEqual(await s.f.locator('.dn-s:not(.is-in)').count(), 0, 'all sections visible after replay');
    await s.page.click('[data-tok="motion.level"] [data-v=off]'); await s.page.waitForFunction(() => !document.querySelector('.bld-frame').contentDocument.querySelector('.dn-page[data-mo-reveal]'), null, { timeout: 4000 });   // الإيقاف العام
    await saved(s.page); assert.strictEqual((await srv(s.page, () => window.__srv.draft.design)).tokens['motion.reveal'], 'rise');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('المحرر الواحد: المتجر الحقيقي هو المعاينة الوحيدة، «المتجر» يتبنّى أدوات الاستوديو الاعتيادي، ومسودة التصميم تصله مباشرة، ونشر واحد، وإعادة الأدوات عند الإغلاق', async () => {
    const s = await open({ legacy: true }); const where = (id) => s.page.evaluate((i) => { const n = document.getElementById(i); return n ? (n.closest('[data-r=site-box]') ? 'site' : n.closest('[data-r=real-box]') ? 'real' : n.closest('#legacyMock') ? 'legacy' : 'other') : null; }, id);
    assert.strictEqual(await where('studioControls'), 'site'); assert.strictEqual(await where('studioFrameWrap'), 'real');                       // تبنّي الأدوات الاعتيادية
    assert.strictEqual(await s.page.locator('[data-r=side-tabs] [data-stab]').count(), 5);
    assert(await s.page.locator('[data-stab=site].on').count() === 1 && await s.page.locator('#studioControls').isVisible());                    // يبدأ بتبويب المتجر
    assert(await s.page.locator('[data-r=real-box]').isVisible() && !(await s.page.locator('.bld-stage').isVisible()) && !(await s.page.locator('[data-r=pmode]').isVisible()), 'real store only, no fake edit mode');
    await s.page.evaluate(() => { const f = document.getElementById('studioFrame'); f.srcdoc = '<script>window.addEventListener("message", e => { parent.__got = e.data; })<\/script>'; }); await sleep(250);
    await s.page.click('[data-dev=mobile]'); assert.strictEqual(await s.page.getAttribute('#studioFrameWrap', 'data-dev'), 'mobile'); await s.page.click('[data-dev=desktop]'); assert.strictEqual(await s.page.getAttribute('#studioFrameWrap', 'data-dev'), 'laptop');
    await s.page.click('[data-stab=page]'); await s.page.click('[data-add=banner]'); assert(await s.page.locator('[data-r=real-box]').isVisible(), 'real preview stays while editing sections');
    await s.page.waitForFunction(() => window.__got && window.__got.type === 'design-preview' && window.__got.design.pages.find((p) => p.id === 'home').sections.some((n) => n.t === 'banner'), null, { timeout: 4000 });   // المتجر الحقيقي يستلم المسودة بما فيها القسم المضاف
    // تبويب المنتجات: اختيار شكل لمنطقة يغيّر التصميم المرسل للمتجر الحقيقي فوراً
    await s.page.click('[data-stab=products]'); assert.strictEqual(await s.page.locator('[data-r=prod-gallery] [data-pcard]').count(), Object.keys(await s.page.evaluate(() => window.DesignSchema.CARD_LAYOUTS)).length);
    await s.page.evaluate(() => { window.__got = null; }); await s.page.click('[data-area=best-sellers]'); await s.page.click('[data-pcard=minimal-lux]');
    await s.page.waitForFunction(() => window.__got && window.__got.design.roles && Object.keys(window.__got.design.roles).length === 1, null, { timeout: 4000 });
    const d1 = await design(s.page); assert.strictEqual(Object.keys(d1.roles).join(), 'best-sellers'); assert.strictEqual(d1.cards.find((c) => c.id === d1.roles['best-sellers']).layout, 'minimal-lux');
    assert.strictEqual(await s.page.locator('[data-pcard=minimal-lux].on').count(), 1);
    await s.page.click('[data-area=\\*]'); await s.page.click('[data-pcard=grid-lines]'); const d2 = await design(s.page); assert.strictEqual(Object.keys(d2.roles).length, 7);
    await s.page.click('[data-r=undo]'); assert.strictEqual(Object.keys((await design(s.page)).roles).length, 1, 'one undo step per choice');
    // نشر واحد: تغيير مظهر غير منشور يظهر كمؤشر، ويُنشر مع التصميم
    await s.page.evaluate(() => { document.getElementById('studioDirty').style.display = ''; }); await sleep(150); assert(await s.page.locator('[data-r=unpub]').isVisible());
    await saved(s.page); await s.page.click('[data-r=publish]'); await s.page.click('[data-r=publish-confirm]'); await s.page.waitForFunction(() => window.__lookPublished === 1, null, { timeout: 5000 });
    await s.page.waitForFunction(() => document.querySelector('[data-r=pubstate]').style.display !== 'none', null, { timeout: 4000 });
    await s.page.click('[data-r=close]'); await s.page.waitForFunction(() => window.__closed === true, null, { timeout: 4000 });
    assert.strictEqual(await where('studioControls'), 'legacy'); assert.strictEqual(await where('studioFrameWrap'), 'legacy');                     // أُعيدت الأدوات لمكانها الأصلي
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('تعارض الحفظ: يظهر حوار، وتحميل نسخة السيرفر يستبدل العمل، والكتابة فوقها تنجح', async () => {
    const s = await open(); await s.page.click('[data-add=content]'); await saved(s.page);
    await s.page.evaluate(() => { window.__srv.forceConflict = true; }); await s.page.click('[data-add=heading]');
    await s.page.waitForSelector('[data-r=conflict-load]'); assert(/تعارض/.test(await s.page.locator('[data-r=status]').textContent()));
    await s.page.evaluate(() => { window.__srv.forceConflict = false; window.__srv.rev += 1; });   // نسخة أحدث على السيرفر
    await s.page.click('[data-r=conflict-overwrite]'); await saved(s.page);
    assert(JSON.stringify(await srv(s.page, () => window.__srv.draft.design)).includes('heading'));
    await s.page.evaluate(() => { window.__srv.forceConflict = true; }); await s.page.click('[data-add=text]'); await s.page.waitForSelector('[data-r=conflict-load]');
    await s.page.evaluate(() => { window.__srv.forceConflict = false; }); const nBefore = await rows(s.page).count();
    await s.page.click('[data-r=conflict-load]'); await sleep(300);
    assert(await rows(s.page).count() < nBefore); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('فشل الحفظ: حالة خطأ ثم إعادة محاولة تلقائية تنجح', async () => {
    const s = await open(); await s.page.evaluate(() => { window.__srv.failSaves = 1; }); await s.page.click('[data-add=content]');
    await s.page.waitForFunction(() => document.querySelector('[data-r=status]').getAttribute('data-status') === 'error', null, { timeout: 3000 });
    assert(/تعذر الحفظ/.test(await s.page.locator('[data-r=status]').textContent()));
    await s.page.waitForFunction(() => document.querySelector('[data-r=status]').getAttribute('data-status') === 'saved', null, { timeout: 9000 }); await s.close();
  });
  t('نشر: تأكيد، expectRev = آخر rev محفوظ، شريط "غير منشور" يختفي، ثم السجل والاسترجاع', async () => {
    const s = await open(); await s.page.click('[data-add=content]'); await s.page.click('[data-add=heading]');
    assert(await s.page.locator('[data-r=unpub]').isVisible());
    await s.page.click('[data-r=publish]'); await s.page.fill('[data-r=publish-note]', 'أول نسخة'); await s.page.click('[data-r=publish-confirm]');
    await s.page.waitForFunction(() => !document.querySelector('[data-r=unpub]') || document.querySelector('[data-r=unpub]').style.display === 'none', null, { timeout: 4000 });
    const pub = await s.page.evaluate(() => window.__log.filter((x) => x[0] === 'publish')[0]); const rev = await s.page.evaluate(() => window.__srv.draft.rev);
    assert.strictEqual(pub[1], rev); assert.strictEqual(pub[2], 'أول نسخة');
    await s.page.click('[data-add=text]'); await saved(s.page); assert(await s.page.locator('[data-r=unpub]').isVisible());     // تعديل جديد = غير منشور
    await s.page.click('[data-r=history]'); await s.page.waitForSelector('[data-restore="1"]'); assert(/أول نسخة/.test(await s.page.locator('[data-r=history-list]').textContent()));
    const n = await rows(s.page).count(); await s.page.click('[data-restore="1"]'); await sleep(300);
    assert(await rows(s.page).count() < n); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('الصفحات: نافذة الإنشاء (حرة/ديناميكية)، التبديل بينها، وخصائص الصفحة', async () => {
    const s = await open(); await s.page.click('[data-r=pages]');
    assert.strictEqual(await s.page.locator('[data-r=pages-list] [data-page]').count(), 12);
    await s.page.fill('[data-r=new-page-title]', 'من نحن'); await s.page.click('[data-r=new-page-add]');
    assert.strictEqual(await s.page.evaluate(() => window.__ui.core.getState().pageId.startsWith('page')), true); assert.strictEqual(await s.page.locator('[data-r=page] option').count(), 13);
    assert(await s.page.locator('[data-r=page-meta]').count() === 1); assert.strictEqual(await s.page.inputValue('[data-f=page-title]'), 'من نحن');
    assert(/الصفحة فارغة/.test(await s.f.locator('.dn-empty').textContent()));
    await s.page.click('[data-add=content]'); await s.page.click('[data-add=heading]'); assert.strictEqual(await s.f.locator('[data-t=heading]').count(), 1);
    await s.page.selectOption('[data-r=page]', 'home'); assert.strictEqual(await s.f.locator('[data-t=heading]').count(), 0);                          // كل صفحة مستقلة
    await s.page.click('[data-r=pages]'); await s.page.fill('[data-r=new-page-title]', 'عروض نيفيا'); await s.page.selectOption('[data-r=new-page-kind]', 'dynamic'); await s.page.click('[data-r=new-page-add]');
    assert(await s.page.locator('[data-f=page-bind]').count() === 1); assert(/عروض نيفيا/.test(await s.f.locator('.dn-dyn h1').textContent())); assert(await s.f.locator('.dn-dyn .dnc').count() >= 2);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('خصائص الصفحة: الرابط (محجوز/مكرر/غير صالح يُرفض ويعود)، الظهور، القائمة، وتحديث روابط الأزرار تلقائياً', async () => {
    const s = await open(); await s.page.click('[data-r=pages]'); await s.page.fill('[data-r=new-page-title]', 'about'); await s.page.click('[data-r=new-page-add]');
    const pid = await s.page.evaluate(() => window.__ui.core.getState().pageId);
    for (const bad of ['cart', 'Bad Slug', '']) { await s.page.fill('[data-f=page-slug]', bad); await s.page.locator('[data-f=page-slug]').blur(); assert.strictEqual(await s.page.inputValue('[data-f=page-slug]'), 'about'); }
    assert(/محجوز|أحرف إنجليزية/.test(await s.page.locator('[data-r=toast]').textContent()));
    // زر بالرئيسية يشير للصفحة، ثم نغيّر الرابط
    await s.page.evaluate(() => { window.__ui.core.setPage('home'); }); await s.page.click('[data-add=content]'); await s.page.click('[data-add=button]');
    const btnId = await s.page.evaluate(() => window.__ui.core.tree().find((r) => r.t === 'button').id); await s.page.evaluate((id) => window.__ui.core.setProp(id, 'go', 'page:about'), btnId);
    await s.page.evaluate((id) => window.__ui.core.select(id), pid);
    await s.page.fill('[data-f=page-slug]', 'our-story'); await s.page.locator('[data-f=page-slug]').blur();
    assert.strictEqual(await s.page.evaluate((id) => window.__ui.core.find(id).node.p.go, btnId), 'page:our-story'); assert(/رابط داخلي/.test(await s.page.locator('[data-r=toast]').textContent()));
    await s.page.check('[data-f=page-nav]'); await s.page.fill('[data-f=page-nav-label]', 'قصتنا'); await s.page.fill('[data-f=page-nav-order]', '7'); await s.page.uncheck('[data-f=page-visible]');
    const m = await s.page.evaluate((id) => window.__ui.core.pageMeta(id), pid); assert.deepStrictEqual(m.nav, { on: true, label: 'قصتنا', order: 7 }); assert.strictEqual(m.visible, false);
    await saved(s.page); const pub = (await srv(s.page, () => window.__srv.draft.design)).pages.find((p) => p.id === pid); assert.strictEqual(pub.slug, 'our-story'); assert.strictEqual(pub.nav.label, 'قصتنا');
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('ربط الصفحة الديناميكية: ماركة بالعربية + ترتيب + حد، وتكرار وحذف الصفحة مع تأكيد', async () => {
    const s = await open(); await s.page.click('[data-r=pages]'); await s.page.fill('[data-r=new-page-title]', 'نيفيا'); await s.page.selectOption('[data-r=new-page-kind]', 'dynamic'); await s.page.click('[data-r=new-page-add]');
    await s.page.selectOption('[data-bind=src]', 'brand'); await s.page.fill('[data-bind=ref]', 'لاروش بوزيه'); await s.page.selectOption('[data-bind=sort]', 'price-asc'); await s.page.fill('[data-bind=limit]', '6');
    const pid = await s.page.evaluate(() => window.__ui.core.getState().pageId); const m = await s.page.evaluate((id) => window.__ui.core.pageMeta(id).bind, pid); assert.deepStrictEqual(m, { src: 'brand', sort: 'price-asc', limit: 6, ref: 'لاروش بوزيه' });
    assert.strictEqual(await s.page.locator('[data-bind=src] option').count(), 7);                         // المصادر المدعومة فعلياً فقط
    await s.page.click('[data-r=page-dup]'); const n = await s.page.locator('[data-r=page] option').count(); assert.strictEqual(n, 14);
    await s.page.click('[data-r=page-del]'); await s.page.click('[data-r=page-del-confirm]'); assert.strictEqual(await s.page.locator('[data-r=page] option').count(), 13); assert.strictEqual(await s.page.evaluate(() => window.__ui.core.getState().pageId), 'home');
    await s.page.click('[data-r=undo]'); assert.strictEqual(await s.page.locator('[data-r=page] option').count(), 14); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('صفحات النظام: لا تُحذف ولا يتغير رابطها، وتقبل أقسام v2', async () => {
    const s = await open(); await s.page.selectOption('[data-r=page]', 'cart'); await s.page.evaluate(() => window.__ui.core.select('cart'));
    assert(await s.page.locator('[data-r=page-del]').count() === 0 && await s.page.locator('[data-f=page-slug]').count() === 0); assert(/صفحة نظام/.test(await s.page.locator('[data-r=page-meta]').textContent()));
    await s.page.click('[data-add=content]'); assert.strictEqual(await s.f.locator('[data-t=content]').count(), 1); await s.close();
  });

  t('استوديو البطاقات: معرض 16 تصميماً، الإضافة بنقرة، والمعاينة تعكس البنية الفعلية', async () => {
    const s = await open(); await s.page.click('[data-stab=products]'); await s.page.click('[data-r=cards]');
    assert.strictEqual(await s.page.locator('[data-r=cards-gallery] [data-layout]').count(), 16); assert.strictEqual(await s.page.locator('[data-r=cards-lib] [data-card]').count(), 1);
    await s.page.click('[data-layout=floating]'); assert.strictEqual(await s.page.locator('[data-r=cards-lib] [data-card]').count(), 2);
    assert(await s.page.locator('[data-r=cards-frame] .dnc-L-floating').count() >= 4); assert.strictEqual(await s.page.locator('[data-r=cards-frame] .dnc-L-floating .dnc-fl-c').count() >= 1, true);
    await s.page.selectOption('[data-f=card-layout]', 'bordered-action'); assert(await s.page.locator('[data-r=cards-frame] .dnc-L-bordered-action .dnc-actionbar').count() >= 4); assert.strictEqual(await s.page.locator('[data-r=cards-frame] .dnc-L-floating').count(), 0);
    const cls = await s.page.locator('[data-r=cards-frame] > .dn-page > div').first().getAttribute('class'); assert(/dnc-C-bordered-action/.test(cls));
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('بطاقة: إظهار/إخفاء/ترتيب/إزالة/إضافة المكونات وخصائصها تنعكس بالمعاينة والبيانات', async () => {
    const s = await open(); await s.page.click('[data-stab=products]'); await s.page.click('[data-r=cards]'); await s.page.click('[data-layout=modern-shop]');
    const fr = '[data-r=cards-frame]'; assert(await s.page.locator(fr + ' .dnc-rating').count() > 0 && await s.page.locator(fr + ' .dnc-wish').count() > 0);
    await s.page.uncheck('[data-comp-on=rating]'); assert.strictEqual(await s.page.locator(fr + ' .dnc-rating').count(), 0); await s.page.check('[data-comp-on=rating]'); assert(await s.page.locator(fr + ' .dnc-rating').count() > 0);
    await s.page.click('[data-comp-del=wishlist]'); assert.strictEqual(await s.page.locator(fr + ' .dnc-wish').count(), 0); assert(await s.page.locator('[data-comp-add=wishlist]').count() === 1);
    await s.page.click('[data-comp-add=wishlist]'); assert(await s.page.locator(fr + ' .dnc-wish').count() > 0);
    const order = () => s.page.locator('[data-r=cards-ins] [data-comp]').evaluateAll((e) => e.map((x) => x.getAttribute('data-comp')));
    const o0 = await order(); await s.page.click('[data-comp-up=name]'); const o1 = await order(); assert.strictEqual(o1.indexOf('name'), o0.indexOf('name') - 1);
    await s.page.click('[data-comp-gear=name]'); await s.page.selectOption('[data-comp=name] [data-f=lines]', '3');
    assert(/-webkit-line-clamp:\s*3/.test(await s.page.locator(fr + ' .dnc-name').first().getAttribute('style')));
    await s.page.click('[data-comp-gear=addToCart]'); await s.page.selectOption('[data-comp=addToCart] [data-f=style]', 'wide'); assert(await s.page.locator(fr + ' .dnc-btn-wide').count() > 0);
    await s.page.evaluate(() => window.__ui.flush()); await sleep(150); const srvCard = (await srv(s.page, () => window.__srv.draft.design)).cards.find((c) => c.layout === 'modern-shop');
    assert.strictEqual(srvCard.comps.find((c) => c.c === 'name').p.lines, '3'); assert.strictEqual(srvCard.comps.find((c) => c.c === 'addToCart').p.style, 'wide'); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('تنسيق البطاقة: ألوان/استدارة/تفاعل مباشرة، وتجاوز الجهاز للخصائص الاستجابية فقط، والتراجع', async () => {
    const s = await open(); await s.page.click('[data-stab=products]'); await s.page.click('[data-r=cards]'); await s.page.click('[data-layout=glass-layered]');
    const card = () => s.page.locator('[data-r=cards-frame] .dnc-L-glass-layered').first();
    await s.page.locator('[data-r=card-style] [data-field=accent] input[type=color]').fill('#ff0000');
    assert.strictEqual((await card().evaluate((e) => getComputedStyle(e).getPropertyValue('--dnc-accent-o'))).trim().toLowerCase(), '#ff0000');
    assert(await s.page.locator('[data-r=card-style] [data-field=accent] [data-reset]').isVisible());
    await s.page.selectOption('[data-r=card-style] [data-field=hover] select', 'zoom'); assert.strictEqual(await card().getAttribute('data-hover'), 'zoom');
    await s.page.selectOption('[data-r=card-style] [data-field=radius] select', 'pill');
    // تابلت: الاستدارة قابلة للتجاوز، أما التمييز والتفاعل فلا
    await s.page.click('[data-r=cards-top] [data-dev=mobile], .bcs-seg [data-dev=mobile]'); await sleep(250);
    assert(Math.abs((await s.page.locator('[data-r=cards-frame]').boundingBox()).width - 390) < 24);
    assert(await s.page.locator('[data-r=card-style] [data-field=accent]').textContent().then((t) => /لا يُجاوَز/.test(t)));
    await s.page.selectOption('[data-r=card-style] [data-field=radius] select', 'none'); await s.page.evaluate(() => window.__ui.flush()); await sleep(150);
    const c = (await srv(s.page, () => window.__srv.draft.design)).cards.find((x) => x.layout === 'glass-layered'); assert.strictEqual(c.p.accent, '#FF0000'); assert.strictEqual(c.p.radius, 'pill'); assert.deepStrictEqual(c.r, { mobile: { radius: 'none' } });
    await s.page.click('.bcs-seg [data-dev=desktop]'); await s.page.click('[data-r=cards-undo]'); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('أدوار العرض: ربط شبكة المتجر ببطاقة، حفظ بالمسودة، وحذف البطاقة يفك الربط', async () => {
    const s = await open(); await s.page.click('[data-stab=products]'); await s.page.click('[data-r=cards]'); await s.page.click('[data-layout=compact-slider]');
    const id = await s.page.evaluate(() => window.__ui.core.getDesign().cards.slice(-1)[0].id);
    await s.page.selectOption('[data-role=best-sellers]', id); await s.page.selectOption('[data-role=offers]', id);
    assert.deepStrictEqual(await s.page.evaluate(() => window.__ui.core.getDesign().roles), { 'best-sellers': id, offers: id });
    assert.strictEqual(await s.page.locator('[data-r=cards-lib] [data-card="' + id + '"] .bcs-badge').textContent(), '2');
    await s.page.evaluate(() => window.__ui.flush()); await sleep(150); assert.deepStrictEqual((await srv(s.page, () => window.__srv.draft.design)).roles, { 'best-sellers': id, offers: id });
    await s.page.locator('[data-r=cards-lib] [data-card="' + id + '"] [data-act=del]').click(); assert.deepStrictEqual(await s.page.evaluate(() => window.__ui.core.getDesign().roles), {});
    assert.strictEqual(await s.page.locator('[data-role=best-sellers]').inputValue(), 'classic'); assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('قسم بالصفحة يستخدم البطاقة الجديدة: معاينة الصفحة تعرض بنيتها بمنتجات عيّنة', async () => {
    const s = await open(); await s.page.click('[data-stab=products]'); await s.page.click('[data-r=cards]'); await s.page.click('[data-layout=minimal-lux]'); await s.page.click('[data-r=cards-close]');
    assert.strictEqual(await s.page.locator('.bcs').count(), 0);
    await s.page.evaluate(() => window.__ui.core.setPage('home')); await s.page.click('[data-stab=page]'); await s.page.click('[data-add=collection]');
    const cardId = await s.page.evaluate(() => window.__ui.core.getDesign().cards.slice(-1)[0].id);
    await s.page.click('[data-card-layout=minimal-lux]'); await sleep(250); void cardId;
    assert(await s.f.locator('[data-t=collection] .dnc-L-minimal-lux').count() >= 2); assert.strictEqual(await s.f.locator('[data-t=collection] .dn-ph-card').count(), 0);
    const ov = await s.f.locator('body').evaluate((b) => b.ownerDocument.documentElement.scrollWidth - b.ownerDocument.documentElement.clientWidth); assert(ov <= 0);
    await s.page.click('[data-dev=mobile]'); await sleep(250); const ov2 = await s.f.locator('body').evaluate((b) => b.ownerDocument.documentElement.scrollWidth - b.ownerDocument.documentElement.clientWidth); assert(ov2 <= 0, 'mobile overflow ' + ov2);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('استوديو البطاقات على الجوال (390px): تبويبات المكتبة/المعاينة/الخصائص بلا تمرير أفقي', async () => {
    const s = await open({ viewport: { width: 390, height: 800 } }); await s.page.click('[data-tab=nav]'); await s.page.click('[data-stab=products]'); await s.page.click('[data-r=cards]');
    assert(await s.page.locator('.bcs-tabs').isVisible()); await s.page.click('.bcs-tabs [data-tab=lib]'); assert(await s.page.locator('[data-r=cards-gallery]').isVisible());
    await s.page.click('[data-layout=horizontal-list]'); assert(await s.page.locator('[data-r=cards-frame]').isVisible());
    await s.page.click('.bcs-tabs [data-tab=ins]'); assert(await s.page.locator('[data-f=card-name]').isVisible());
    const ov = await s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); assert(ov <= 0, 'overflow ' + ov); assert.deepStrictEqual(s.errors, []); await s.close();
  });

  t('أدوات التسوق: نافذة تفعّل التصفية والترتيب والترقيم وشريط السلة وتُحفظ بالمسودة', async () => {
    const s = await open(); await s.page.click('[data-stab=products]'); await s.page.click('[data-r=shop]');
    await s.page.check('[data-shop="listing.on"]'); await s.page.selectOption('[data-shop="listing.style"]', 'underline'); await s.page.selectOption('[data-shop="listing.pager"]', 'more'); await s.page.fill('[data-shop="listing.perPage"]', '6');
    await s.page.uncheck('[data-shop="listing.counts"]'); await s.page.check('[data-shop="cartBar.on"]'); await s.page.selectOption('[data-shop="cartBar.style"]', 'pill'); await s.page.fill('[data-shop="cartBar.label"]', 'اذهبي للسلة');
    await s.page.click('[data-r=shop-close]'); await s.page.evaluate(() => window.__ui.flush()); await sleep(150);
    const dsn = await srv(s.page, () => window.__srv.draft.design);
    assert.deepStrictEqual(dsn.listing, { on: true, chips: 'categories', style: 'underline', counts: false, sort: true, pager: 'more', perPage: 6 }); assert.strictEqual(dsn.cartBar.on, true); assert.strictEqual(dsn.cartBar.style, 'pill'); assert.strictEqual(dsn.cartBar.label, 'اذهبي للسلة');
    await s.page.click('[data-stab=products]'); await s.page.click('[data-r=shop]'); assert.strictEqual(await s.page.inputValue('[data-shop="listing.perPage"]'), '6'); assert.strictEqual(await s.page.isChecked('[data-shop="listing.counts"]'), false); assert.deepStrictEqual(s.errors, []); await s.close();
  });

  t('الإغلاق: يحفظ المعلّق ثم يزيل الواجهة ويستدعي onClose', async () => {
    const s = await open(); await s.page.click('[data-add=content]'); await s.page.click('[data-r=close]');
    await s.page.waitForFunction(() => window.__closed === true, null, { timeout: 4000 });
    assert.strictEqual(await s.page.locator('.bld').count(), 0); assert((await srv(s.page, () => window.__srv.draft)) !== null); await s.close();
  });
  t('الجوال (390px): لوحة واحدة بالتبويب، بلا تمرير أفقي، وإمكانية الإضافة والتحرير', async () => {
    const s = await open({ viewport: { width: 390, height: 800 } });
    assert(await s.page.locator('.bld-tabs').isVisible()); assert(!(await s.page.locator('.bld-panel.nav').isVisible())); assert(await s.page.locator('.bld-canvas').isVisible());
    await s.page.click('[data-tab=nav]'); assert(await s.page.locator('.bld-panel.nav').isVisible()); assert(!(await s.page.locator('.bld-canvas').isVisible()));
    await s.page.click('[data-add=content]'); await s.page.click('[data-add=heading]');
    await s.page.click('[data-tab=nav]'); assert(await s.page.locator('[data-f=text]').isVisible()); await s.page.fill('[data-f=text]', 'من الجوال');
    await s.page.click('[data-tab=canvas]'); assert.strictEqual((await s.f.locator('[data-t=heading]').textContent()).trim(), 'من الجوال');
    const ov = await s.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); assert(ov <= 0, 'overflow ' + ov);
    assert.deepStrictEqual(s.errors, []); await s.close();
  });
  t('أمان الإخراج داخل المعاينة: لا تمرير أفقي في المعاينة بحجم الموبايل', async () => {
    const s = await open(); await s.page.click('[data-dev=mobile]'); await sleep(300);
    const ov = await s.f.locator('body').evaluate((b) => b.ownerDocument.documentElement.scrollWidth - b.ownerDocument.documentElement.clientWidth); assert(ov <= 0, 'frame overflow ' + ov); await s.close();
  });

  for (const [name, fn] of tests) {
    try { await fn(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '\n     ', String(e && e.message).split('\n').slice(0, 3).join(' | ').slice(0, 300)); }
  }
  await browser.close(); server.close();
  console.log(`\nالنتيجة: ${pass} نجح | ${fail} فشل`); process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
