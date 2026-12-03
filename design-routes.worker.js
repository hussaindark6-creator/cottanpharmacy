// مسارات التصميم v2: المسودة / النشر / السجل. تُدمج حرفياً بالووركر عبر gen-worker-design.cjs (لا تُعدَّل داخل worker.js).
// تعتمد على دوال الووركر العامة: jsonResponse, memRateLimit, recordAuditLog, buildAndStoreStorefront, buildAndStoreTenantTheme, pharmacyCache.
// الصلاحية: dispatchAdminRoutes يتحقق قبلها (مالك/مدير/مشرف عام فقط؛ موظف الكوزمتك محجوب لأن المسارات ليست ضمن استثنائه).
const DESIGN_NO_STORE = { "Cache-Control": "no-store" };
function designReply(request, data, status) { return jsonResponse(data, status || 200, request, DESIGN_NO_STORE); }
function designStore(env) { return createDesignStore(DesignSchema, env.MY_BUCKET); }

const DESIGN_ERRORS = {
  invalid: [400, "التصميم غير صالح"],
  too_large: [413, "حجم التصميم أكبر من المسموح"],
  too_new: [409, "هذا التصميم من نسخة أحدث من المنصة"],
  conflict: [409, "تغيّرت المسودة من مكان آخر؛ حمّلي آخر نسخة ثم أعيدي التعديل"],
  no_draft: [409, "لا توجد مسودة لنشرها"],
  not_found: [404, "النسخة المطلوبة غير موجودة"]
};
function designFail(request, r) {
  const e = DESIGN_ERRORS[r && r.error] || [500, "تعذر تنفيذ العملية"];
  const out = { success: false, error: (r && r.error) || "failed", message: e[1] };
  if (r && r.issues) out.issues = r.issues;
  if (r && typeof r.currentRev === "number") out.currentRev = r.currentRev;
  return designReply(request, out, e[0]);
}
async function readDesignBody(request) {
  const raw = await request.text();
  if (raw.length > DesignSchema.LIMITS.chars + 4000) return { status: 413 };
  try {
    const b = JSON.parse(raw || "{}");
    return { body: (b && typeof b === "object" && !Array.isArray(b)) ? b : {} };
  } catch (e) { return { status: 400 }; }
}
function designGate(c, key, max) {
  if (!c.env.MY_BUCKET) return designReply(c.request, { success: false, message: "تخزين التصميم غير مهيّأ" }, 503);
  if (!memRateLimit(`${key}:${c.clientIP}`, max, 60)) return designReply(c.request, { success: false, message: "محاولات كثيرة، انتظري قليلاً" }, 429);
  return null;
}

// يقرأ المنشور فقط (لا المسودة أبداً) لدمجه بلقطة المتجر. أي فشل = لقطة بلا تصميم v2 (المتجر يعمل بالنظام الحالي).
async function readPublishedDesignForSnapshot(env, tenantId) {
  try {
    if (!env.MY_BUCKET) return null;
    const pub = await designStore(env).getPublished(tenantId);
    return pub && pub.design ? pub : null;
  } catch (e) { return null; }
}

async function designRefreshStorefront(c) {
  const { request, env, tenantId } = c;
  const snap = await buildAndStoreStorefront(tenantId, env).catch(() => null);
  await buildAndStoreTenantTheme(tenantId, env).catch(() => null);
  try {
    const cache = caches.default;
    const themeUrl = new URL("/api/theme", request.url);
    themeUrl.searchParams.set("pharmacy", tenantId);
    await cache.delete(new Request(themeUrl.toString()));
  } catch (e) { /* غير حرج */ }
  pharmacyCache.delete(tenantId);
  return !!snap;
}

// GET /api/admin/design — الحالة الكاملة (مسودة + منشور). إن لم يوجد شيء تُعاد بذرة مبنية من التصميم القديم دون حفظها.
async function routeAdminDesignGet(c) {
  const { request, env, tenantId, pharmacy } = c;
  const g = designGate(c, "dsg-get", 60); if (g) return g;
  try {
    const st = await designStore(env).getState(tenantId);
    let seed = null;
    if (!st.draft && !st.published) {
      const m = DesignSchema.migrate(undefined, pharmacy);
      if (m.ok) seed = { design: m.design, from: m.from, issues: (m.issues || []).slice(0, 50) };
    }
    return designReply(request, { success: true, schemaVersion: DesignSchema.VERSION, limits: DesignSchema.LIMITS, draft: st.draft, published: st.published, seed });
  } catch (err) { return designReply(request, { success: false, message: "تعذر قراءة التصميم" }, 500); }
}

// POST /api/admin/design/draft { design, baseRev } — حفظ تلقائي للمسودة. لا يظهر للزبائن.
async function routeAdminDesignSaveDraft(c) {
  const { request, env, tenantId, clientIP } = c;
  const { verifiedUser } = c.admin;
  const g = designGate(c, "dsg-draft", 90); if (g) return g;
  const rb = await readDesignBody(request);
  if (rb.status) return designFail(request, { error: rb.status === 413 ? "too_large" : "invalid" });
  try {
    const r = await designStore(env).saveDraft(tenantId, rb.body.design, rb.body.baseRev, verifiedUser.email);
    if (!r.ok) return designFail(request, r);
    return designReply(request, { success: true, rev: r.rev, updatedAt: r.updatedAt, design: r.design, issues: r.issues });
  } catch (err) { return designReply(request, { success: false, message: "تعذر حفظ المسودة" }, 500); }
}

// POST /api/admin/design/publish { expectRev, note } — ينشر المسودة (بعد إعادة التحقق) ويحدّث لقطة المتجر.
async function routeAdminDesignPublish(c) {
  const { request, env, ctx, tenantId, clientIP } = c;
  const { verifiedUser } = c.admin;
  const g = designGate(c, "dsg-pub", 12); if (g) return g;
  const rb = await readDesignBody(request);
  if (rb.status) return designFail(request, { error: "invalid" });
  try {
    const r = await designStore(env).publish(tenantId, verifiedUser.email, rb.body.expectRev, rb.body.note);
    if (!r.ok) return designFail(request, r);
    const refreshed = await designRefreshStorefront(c);
    recordAuditLog(env, ctx, "نشر تصميم المتجر (v2)", `نسخة ${r.version}`, verifiedUser.email, clientIP, tenantId);
    return designReply(request, { success: true, version: r.version, publishedAt: r.publishedAt, snapshotRebuilt: refreshed, message: "تم نشر التصميم ✓" });
  } catch (err) { return designReply(request, { success: false, message: "تعذر نشر التصميم" }, 500); }
}

// GET /api/admin/design/history — فهرس النسخ المنشورة (الأحدث أولاً)
async function routeAdminDesignHistory(c) {
  const { request, env, tenantId } = c;
  const g = designGate(c, "dsg-hist", 60); if (g) return g;
  try { return designReply(request, { success: true, max: designStore(env).HISTORY_MAX, items: await designStore(env).listHistory(tenantId) }); }
  catch (err) { return designReply(request, { success: false, message: "تعذر قراءة السجل" }, 500); }
}

// POST /api/admin/design/restore { version } — يضع نسخة قديمة في المسودة (لا ينشر).
async function routeAdminDesignRestore(c) {
  const { request, env, ctx, tenantId, clientIP } = c;
  const { verifiedUser } = c.admin;
  const g = designGate(c, "dsg-restore", 12); if (g) return g;
  const rb = await readDesignBody(request);
  if (rb.status) return designFail(request, { error: "invalid" });
  try {
    const r = await designStore(env).restore(tenantId, rb.body.version, verifiedUser.email);
    if (!r.ok) return designFail(request, r);
    recordAuditLog(env, ctx, "استرجاع نسخة تصميم إلى المسودة", `نسخة ${r.restoredVersion}`, verifiedUser.email, clientIP, tenantId);
    return designReply(request, { success: true, rev: r.rev, updatedAt: r.updatedAt, design: r.design, restoredVersion: r.restoredVersion });
  } catch (err) { return designReply(request, { success: false, message: "تعذر الاسترجاع" }, 500); }
}

// POST /api/admin/design/reset-draft — تجاهل التعديلات غير المنشورة (المسودة = المنشور الحالي)
async function routeAdminDesignResetDraft(c) {
  const { request, env, tenantId } = c;
  const { verifiedUser } = c.admin;
  const g = designGate(c, "dsg-reset", 12); if (g) return g;
  try {
    const r = await designStore(env).resetDraft(tenantId, verifiedUser.email);
    if (!r.ok) return designFail(request, r);
    return designReply(request, { success: true, rev: r.rev, design: r.design });
  } catch (err) { return designReply(request, { success: false, message: "تعذر إعادة الضبط" }, 500); }
}
