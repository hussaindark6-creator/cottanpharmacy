/* run-design-store-tests.cjs — المسودة/النشر/السجل (design-store.js) + مسارات الأدمن المولَّدة للووركر.
   يستخدم R2 وهمياً يحاكي ETag وonlyIf. لفحص الجدول الحقيقي للووركر مرّري WORKER_FILE=مسار worker.js (وإلا يُتخطّى ذلك الفحص فقط). */
const fs = require('fs'), vm = require('vm'), assert = require('assert');
let pass = 0, fail = 0;
const queue = [];
function t(name, fn) { queue.push([name, fn]); }

function fakeBucket() {
  const m = new Map(); let n = 0;
  return {
    m,
    async get(k) { const e = m.get(k); return e ? { etag: e.etag, async text() { return e.body; } } : null; },
    async put(k, body, o) {
      await Promise.resolve();
      const e = m.get(k), oi = o && o.onlyIf;
      if (oi) {
        if (oi.etagMatches !== undefined && (!e || e.etag !== oi.etagMatches)) return null;
        if (oi.etagDoesNotMatch === '*' && e) return null;
      }
      const etag = 'e' + (++n); m.set(k, { body: String(body), etag }); return { etag };
    },
    async delete(k) { m.delete(k); }
  };
}

function loadBrowser() {
  const c = {}; vm.createContext(c);
  ['look-registry.js', 'design-schema.js', 'design-store.js'].forEach((f) => vm.runInContext(fs.readFileSync(f, 'utf8'), c));
  return c;
}
const B = loadBrowser(), S = B.DesignSchema, J = (x) => JSON.parse(JSON.stringify(x));
const mk = (b, o) => B.DesignStore.create(S, b, o);
const design = (primary, extra) => J(Object.assign({ v: 2, tokens: { 'color.primary': primary || '#112233' } }, extra || {}));
const T = 'shop-a';
// كائنات vm من سياق آخر: قارني بعد النسخ لتجنّب فرق الـprototype
const deq = (a, b) => assert.deepStrictEqual(J(a), J(b));

// ---------- المسودة ----------
t('مسودة: أول حفظ baseRev=0 ثم تسلسل rev، وbaseRev قديم = conflict', async () => {
  const st = mk(fakeBucket());
  let r = await st.saveDraft(T, design('#111111'), 0, 'o@x.com'); assert(r.ok); assert.strictEqual(r.rev, 1);
  r = await st.saveDraft(T, design('#222222'), 1, 'o@x.com'); assert(r.ok); assert.strictEqual(r.rev, 2);
  r = await st.saveDraft(T, design('#333333'), 1, 'o@x.com'); assert.strictEqual(r.ok, false); assert.strictEqual(r.error, 'conflict'); assert.strictEqual(r.currentRev, 2);
  assert.strictEqual((await st.getState(T)).draft.design.tokens['color.primary'], '#222222');
});
t('مسودة: حفظان متزامنان بنفس baseRev ينجح واحد فقط (ETag)', async () => {
  const st = mk(fakeBucket());
  await st.saveDraft(T, design(), 0, 'x');
  const rs = await Promise.all([st.saveDraft(T, design('#AAAAAA'), 1, 'a'), st.saveDraft(T, design('#BBBBBB'), 1, 'b')]);
  assert.strictEqual(rs.filter((r) => r.ok).length, 1);
  assert.strictEqual(rs.find((r) => !r.ok).error, 'conflict');
});
t('مسودة: بلا رقم نسخة/نسخة أحدث/baseRev غير صالح تُرفض ولا تُكتب', async () => {
  const b = fakeBucket(), st = mk(b);
  assert.strictEqual((await st.saveDraft(T, {}, 0, 'x')).error, 'invalid');
  assert.strictEqual((await st.saveDraft(T, null, 0, 'x')).error, 'invalid');
  assert.strictEqual((await st.saveDraft(T, { v: 99 }, 0, 'x')).error, 'too_new');
  assert.strictEqual((await st.saveDraft(T, design(), -1, 'x')).error, 'invalid');
  assert.strictEqual((await st.saveDraft(T, design(), 1.5, 'x')).error, 'invalid');
  assert.strictEqual((await st.saveDraft(T, design(), '0', 'x')).error, 'invalid');
  assert.strictEqual(b.m.size, 0);
});
t('المسودة المحفوظة منقّاة (لا خصائص/روابط خطرة) وتُعاد للعميل منقّاة', async () => {
  const st = mk(fakeBucket());
  const r = await st.saveDraft(T, design('#112233', { pages: [{ id: 'about', slug: 'about', sections: [{ t: 'content', c: [{ t: 'button', p: { label: 'x', go: 'javascript:alert(1)' } }, { t: 'script' }] }] }] }), 0, 'x');
  assert(r.ok);
  const kids = r.design.pages.find((p) => p.slug === 'about').sections[0].c;
  assert.strictEqual(kids.length, 1); assert.strictEqual(kids[0].p.go, undefined);
  assert(r.issues.length > 0);
});
t('ملف مسودة تالف بالتخزين لا يعطّل النظام (يُستبدل عند أول حفظ)', async () => {
  const b = fakeBucket(), st = mk(b);
  await b.put('design/' + T + '/draft.json', '{not json');
  assert.strictEqual((await st.getState(T)).draft, null);
  assert((await st.saveDraft(T, design(), 0, 'x')).ok);
});

// ---------- النشر ----------
t('المسودة لا تظهر كمنشور أبداً قبل النشر الصريح', async () => {
  const st = mk(fakeBucket());
  await st.saveDraft(T, design('#123456'), 0, 'x');
  assert.strictEqual(await st.getPublished(T), null);
});
t('نشر: no_draft / conflict (expectRev) / نجاح + نسخة سجل + المسودة تبقى', async () => {
  const b = fakeBucket(), st = mk(b);
  assert.strictEqual((await st.publish(T, 'o', 1, '')).error, 'no_draft');
  await st.saveDraft(T, design('#111111'), 0, 'o');
  assert.strictEqual((await st.publish(T, 'o', 5, '')).error, 'conflict');
  const r = await st.publish(T, 'o@x.com', 1, 'أول نشر'); assert(r.ok); assert.strictEqual(r.version, 1);
  const pub = await st.getPublished(T); assert.strictEqual(pub.version, 1); assert.strictEqual(pub.design.tokens['color.primary'], '#111111'); assert.strictEqual(pub.note, 'أول نشر');
  assert(b.m.has('design/' + T + '/history/1.json'));
  assert.strictEqual((await st.getState(T)).draft.rev, 1);
  await st.saveDraft(T, design('#222222'), 1, 'o');
  assert.strictEqual((await st.getPublished(T)).design.tokens['color.primary'], '#111111'); // تعديل المسودة لا يمس المنشور
  const r2 = await st.publish(T, 'o', 2, ''); assert.strictEqual(r2.version, 2);
  deq((await st.listHistory(T)).map((h) => h.version), [2, 1]);
});
t('نشر متزامن لنفس المسودة: ينجح واحد فقط ولا تضيع نسخة السجل', async () => {
  const b = fakeBucket(), st = mk(b);
  await st.saveDraft(T, design('#111111'), 0, 'o');
  const rs = await Promise.all([st.publish(T, 'a', 1, ''), st.publish(T, 'b', 1, '')]);
  assert.strictEqual(rs.filter((r) => r.ok).length, 1);
  assert.strictEqual((await st.getPublished(T)).version, 1);
  assert(b.m.has('design/' + T + '/history/1.json'));
});
t('النشر يعيد التحقق: مسودة عبث بها مباشرة بالتخزين لا تنشر خصائص خطرة', async () => {
  const b = fakeBucket(), st = mk(b);
  const evil = { rev: 1, updatedAt: 'x', by: 'x', design: { v: 2, pages: [{ id: 'z', slug: 'z', sections: [{ t: 'content', p: { css: 'x{}' }, c: [{ t: 'image', p: { src: 'https://evil.example/a.png', onerror: 'x' } }] }] }] } };
  await b.put('design/' + T + '/draft.json', JSON.stringify(evil));
  assert((await st.publish(T, 'o', 1, '')).ok);
  const pub = await st.getPublished(T), sec = pub.design.pages.find((p) => p.slug === 'z').sections[0];
  deq(J(sec.p), {}); deq(J(sec.c[0].p), {});
});
t('ملاحظة النشر تُنقّى وتُقصّ', async () => {
  const st = mk(fakeBucket());
  await st.saveDraft(T, design(), 0, 'o');
  const r = await st.publish(T, 'o', 1, '<b>' + 'x'.repeat(200)); assert(r.ok);
  const n = (await st.getPublished(T)).note; assert(!/[<>]/.test(n)); assert(n.length <= 60);
});

// ---------- السجل والاسترجاع ----------
t('السجل يحتفظ بآخر N نسخة فقط ويحذف ملفات الأقدم', async () => {
  const b = fakeBucket(), st = mk(b, { historyMax: 3 });
  for (let i = 1; i <= 5; i++) { const d = await st.getState(T); await st.saveDraft(T, design('#00000' + i), d.draft ? d.draft.rev : 0, 'o'); await st.publish(T, 'o', i, 'v' + i); }
  deq((await st.listHistory(T)).map((h) => h.version), [5, 4, 3]);
  assert(!b.m.has('design/' + T + '/history/1.json') && !b.m.has('design/' + T + '/history/2.json') && b.m.has('design/' + T + '/history/3.json'));
  assert.strictEqual((await st.getPublished(T)).version, 5);
});
t('استرجاع: يضع النسخة القديمة بالمسودة فقط ولا ينشر', async () => {
  const st = mk(fakeBucket());
  await st.saveDraft(T, design('#111111'), 0, 'o'); await st.publish(T, 'o', 1, '');
  await st.saveDraft(T, design('#222222'), 1, 'o'); await st.publish(T, 'o', 2, '');
  const r = await st.restore(T, 1, 'o'); assert(r.ok); assert.strictEqual(r.restoredVersion, 1);
  const s = await st.getState(T);
  assert.strictEqual(s.draft.design.tokens['color.primary'], '#111111'); assert.strictEqual(s.draft.rev, 3);
  assert.strictEqual(s.published.design.tokens['color.primary'], '#222222'); assert.strictEqual(s.published.version, 2);
  assert.strictEqual((await st.restore(T, 77, 'o')).error, 'not_found');
  for (const v of ['x', 0, -1, 1.2, null, 2e9]) assert.strictEqual((await st.restore(T, v, 'o')).error, 'invalid');
});
t('إعادة المسودة للمنشور / حذفها إن لم يوجد منشور', async () => {
  const st = mk(fakeBucket());
  await st.saveDraft(T, design('#111111'), 0, 'o');
  let r = await st.resetDraft(T, 'o'); assert(r.ok); assert.strictEqual(r.rev, 0); assert.strictEqual((await st.getState(T)).draft, null);
  await st.saveDraft(T, design('#111111'), 0, 'o'); await st.publish(T, 'o', 1, '');
  await st.saveDraft(T, design('#999999'), 1, 'o');
  r = await st.resetDraft(T, 'o'); assert(r.ok);
  assert.strictEqual((await st.getState(T)).draft.design.tokens['color.primary'], '#111111');
});

// ---------- العزل ----------
t('عزل المتاجر: مسودة/منشور/سجل كل متجر مستقل، ومعرّفات خبيثة تُرفض', async () => {
  const b = fakeBucket(), st = mk(b);
  await st.saveDraft('shop-a', design('#111111'), 0, 'a'); await st.publish('shop-a', 'a', 1, '');
  assert.strictEqual((await st.getState('shop-b')).draft, null); assert.strictEqual(await st.getPublished('shop-b'), null);
  deq(await st.listHistory('shop-b'), []);
  for (const bad of ['../x', 'A/B', '', 'a b', 'x'.repeat(101), null, undefined, 'a\\b']) {
    await assert.rejects(() => st.getState(bad), /bad_tenant/, String(bad));
    await assert.rejects(() => st.saveDraft(bad, design(), 0, 'x'), /bad_tenant/);
  }
  [...b.m.keys()].forEach((k) => assert(k.startsWith('design/shop-a/'), k));
});

// ---------- مسارات الأدمن المولَّدة ----------
function routeHarness() {
  const gen = require('./gen-worker-design.cjs');
  const bucket = fakeBucket(), audit = [], rl = { allow: true };
  const ctx = { Response, Request, URL, console, caches: { default: { delete: async () => true } }, pharmacyCache: new Map(), GLOBAL: {} };
  vm.createContext(ctx);
  ctx.jsonResponse = (data, status, request, h) => new Response(JSON.stringify(data), { status: status || 200, headers: Object.assign({ 'Content-Type': 'application/json' }, h || {}) });
  ctx.memRateLimit = () => rl.allow;
  ctx.recordAuditLog = (env, c, action, details, email, ip, tenant) => audit.push({ action, details, email, tenant });
  // يحاكي دالة اللقطة بعد الرقعة: تقرأ المنشور فقط وتكتبه بالسلة
  ctx.buildAndStoreStorefront = async (tenantId, env) => {
    const snap = { pharmacy: { id: tenantId } };
    const pd = await ctx.readPublishedDesignForSnapshot(env, tenantId);
    if (pd) { snap.design = pd.design; snap.designMeta = { version: pd.version, publishedAt: pd.publishedAt }; }
    await env.MY_BUCKET.put('storefront_' + tenantId + '.json', JSON.stringify(snap));
    return snap;
  };
  ctx.buildAndStoreTenantTheme = async () => true;
  const region = gen.buildRegion().split('// POST /api/admin/look/save')[0];
  vm.runInContext(region, ctx);
  const env = { MY_BUCKET: bucket };
  const call = async (fn, o) => {
    const url = 'https://w.test/api/admin/design' + (o.sub || '');
    const req = new Request(url, o.raw !== undefined ? { method: 'POST', body: o.raw } : (o.body !== undefined ? { method: 'POST', body: JSON.stringify(o.body) } : { method: 'GET' }));
    const res = await ctx[fn]({ request: req, env: o.env || env, ctx: { waitUntil() {} }, clientIP: '1.1.1.1', tenantId: o.tenant || T, pharmacy: o.pharmacy || { primaryColor: '#445566' }, admin: { verifiedUser: { email: 'owner@x.com' } } });
    return { status: res.status, json: await res.json(), headers: res.headers };
  };
  return { ctx, bucket, audit, rl, env, call };
}
t('مسار GET: بلا بيانات يعيد بذرة من التصميم القديم دون حفظها + no-store', async () => {
  const h = routeHarness();
  const r = await h.call('routeAdminDesignGet', { pharmacy: { primaryColor: '#445566', look: { radius: 'round' }, homeBlocks: [{ id: 'hero', on: true }] } });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.json.draft, null); assert.strictEqual(r.json.published, null);
  assert.strictEqual(r.json.seed.from, 'legacy'); assert.strictEqual(r.json.seed.design.tokens['color.primary'], '#445566'); assert.strictEqual(r.json.seed.design.tokens['shape.radius'], 'lg');
  assert.strictEqual(r.headers.get('cache-control'), 'no-store'); assert.strictEqual(h.bucket.m.size, 0);
});
t('مسارات: مسودة → conflict → نشر → اللقطة تحمل المنشور فقط', async () => {
  const h = routeHarness();
  let r = await h.call('routeAdminDesignSaveDraft', { sub: '/draft', body: { design: design('#111111'), baseRev: 0 } });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.json.rev, 1);
  r = await h.call('routeAdminDesignSaveDraft', { sub: '/draft', body: { design: design('#222222'), baseRev: 0 } });
  assert.strictEqual(r.status, 409); assert.strictEqual(r.json.error, 'conflict'); assert.strictEqual(r.json.currentRev, 1);
  assert(!h.bucket.m.has('storefront_shop-a.json'));
  r = await h.call('routeAdminDesignPublish', { sub: '/publish', body: { expectRev: 1, note: 'اختبار' } });
  assert.strictEqual(r.status, 200); assert.strictEqual(r.json.version, 1); assert.strictEqual(r.json.snapshotRebuilt, true);
  const snap = JSON.parse(h.bucket.m.get('storefront_shop-a.json').body);
  assert.strictEqual(snap.design.tokens['color.primary'], '#111111'); assert.strictEqual(snap.designMeta.version, 1);
  // تعديل مسودة لاحق لا يدخل اللقطة
  await h.call('routeAdminDesignSaveDraft', { sub: '/draft', body: { design: design('#999999'), baseRev: 1 } });
  await h.ctx.buildAndStoreStorefront('shop-a', h.env);
  assert.strictEqual(JSON.parse(h.bucket.m.get('storefront_shop-a.json').body).design.tokens['color.primary'], '#111111');
  assert(h.audit.some((a) => a.tenant === 'shop-a' && a.email === 'owner@x.com' && /نشر/.test(a.action)));
});
t('مسارات: لقطة المتجر بلا تصميم v2 إن لم يُنشر شيء (سلوك المتجر الحالي دون تغيير)', async () => {
  const h = routeHarness();
  await h.call('routeAdminDesignSaveDraft', { sub: '/draft', body: { design: design(), baseRev: 0 } });
  const snap = await h.ctx.buildAndStoreStorefront('shop-a', h.env);
  assert.strictEqual(snap.design, undefined); assert.strictEqual(snap.designMeta, undefined);
});
t('مسارات: أخطاء الإدخال (JSON تالف، حجم كبير، تصميم بلا v، نسخة أحدث)', async () => {
  const h = routeHarness();
  assert.strictEqual((await h.call('routeAdminDesignSaveDraft', { sub: '/draft', raw: '{bad' })).status, 400);
  assert.strictEqual((await h.call('routeAdminDesignSaveDraft', { sub: '/draft', raw: JSON.stringify({ design: design(), baseRev: 0, pad: 'x'.repeat(260000) }) })).status, 413);
  assert.strictEqual((await h.call('routeAdminDesignSaveDraft', { sub: '/draft', body: { baseRev: 0 } })).status, 400);
  assert.strictEqual((await h.call('routeAdminDesignSaveDraft', { sub: '/draft', body: { design: { v: 9 }, baseRev: 0 } })).status, 409);
  assert.strictEqual((await h.call('routeAdminDesignPublish', { sub: '/publish', body: { expectRev: 0 } })).status, 409);
});
t('مسارات: تحديد المعدل 429، وبلا R2 يرجع 503', async () => {
  const h = routeHarness(); h.rl.allow = false;
  assert.strictEqual((await h.call('routeAdminDesignSaveDraft', { sub: '/draft', body: { design: design(), baseRev: 0 } })).status, 429);
  h.rl.allow = true;
  assert.strictEqual((await h.call('routeAdminDesignGet', { env: {} })).status, 503);
});
t('مسارات: سجل واسترجاع وإعادة ضبط، وعزل بين متجرين', async () => {
  const h = routeHarness();
  await h.call('routeAdminDesignSaveDraft', { sub: '/draft', body: { design: design('#111111'), baseRev: 0 } });
  await h.call('routeAdminDesignPublish', { sub: '/publish', body: { expectRev: 1 } });
  await h.call('routeAdminDesignSaveDraft', { sub: '/draft', body: { design: design('#222222'), baseRev: 1 } });
  await h.call('routeAdminDesignPublish', { sub: '/publish', body: { expectRev: 2 } });
  let r = await h.call('routeAdminDesignHistory', { sub: '/history' }); deq(r.json.items.map((i) => i.version), [2, 1]);
  r = await h.call('routeAdminDesignRestore', { sub: '/restore', body: { version: 1 } }); assert.strictEqual(r.status, 200); assert.strictEqual(r.json.design.tokens['color.primary'], '#111111');
  assert.strictEqual((await h.call('routeAdminDesignRestore', { sub: '/restore', body: { version: 9 } })).status, 404);
  r = await h.call('routeAdminDesignResetDraft', { sub: '/reset-draft', body: {} }); assert.strictEqual(r.json.design.tokens['color.primary'], '#222222');
  const other = await h.call('routeAdminDesignGet', { tenant: 'shop-b' });
  assert.strictEqual(other.json.draft, null); assert.strictEqual(other.json.published, null);
  deq((await h.call('routeAdminDesignHistory', { sub: '/history', tenant: 'shop-b' })).json.items, []);
});
t('الووركر الحقيقي: المسارات مسجّلة، محجوبة عن موظف الكوزمتك، واللقطة تُدمج بالمنشور', async () => {
  const wf = process.env.WORKER_FILE || '';
  if (!wf || !fs.existsSync(wf)) { console.log('     (تخطّي: لم يُحدَّد WORKER_FILE)'); return; }
  const out = require('./gen-worker-design.cjs').applyTo(fs.readFileSync(wf, 'utf8'), { strict: true });
  ['GET /api/admin/design', 'POST /api/admin/design/draft', 'POST /api/admin/design/publish', 'GET /api/admin/design/history', 'POST /api/admin/design/restore', 'POST /api/admin/design/reset-draft'].forEach((x) => {
    const [m, p] = x.split(' ');
    assert(out.includes(`{ path: "${p}", method: "${m}", handler: `), x);
  });
  const cos = out.match(/COSMETICS_ALLOWED_ADMIN_ROUTES = new Set\(\[([^\]]*)\]\)/)[1];
  assert(!/api\/admin\/design/.test(cos));
  const fn = out.slice(out.indexOf('async function buildAndStoreStorefront'), out.indexOf('async function serveVersionedR2Json') > 0 ? out.indexOf('// يخدم ملف JSON من R2') : undefined);
  assert(/readPublishedDesignForSnapshot\(env, tenantId\)/.test(fn) && /snapshot\.design = publishedDesign\.design/.test(fn));
  assert(fn.indexOf('snapshot.design') < fn.indexOf('MY_BUCKET.put(`storefront_'));
  fs.writeFileSync('/tmp/_w_store_check.js', out); require('child_process').execFileSync('node', ['--check', '/tmp/_w_store_check.js']);
});

(async () => {
  for (const [name, fn] of queue) {
    try { await fn(); pass++; console.log('PASS', name); } catch (e) { fail++; console.log('FAIL', name, '\n     ', String(e && e.message).split('\n')[0]); }
  }
  console.log(`\nالنتيجة: ${pass} نجح | ${fail} فشل`);
  process.exit(fail ? 1 : 0);
})();
