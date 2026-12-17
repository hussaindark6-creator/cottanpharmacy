#!/usr/bin/env node
/* gen-worker-design.cjs — يولّد مقطع «نظام التصميم» الخاص بالووركر من look-registry.js (المصدر الوحيد للحقيقة)
   ثم يطبّقه على worker.js بين علامتين ثابتتين.
   الاستخدام:
     node gen-worker-design.cjs --print                      # يطبع المقطع
     node gen-worker-design.cjs path/to/worker.js [--out out.js]   # يستبدل المقطع داخل worker.js (أو يكتب نسخة جديدة)
   لا يمس أي جزء آخر من الووركر. آمن للتكرار (idempotent). */
const fs = require('fs'), vm = require('vm'), path = require('path');
const here = __dirname;
const regSrc = fs.readFileSync(path.join(here, 'look-registry.js'), 'utf8');
const ctx = {}; vm.createContext(ctx); vm.runInContext(regSrc, ctx);
const R = ctx.LookRegistry;

const shared = regSrc.split('// @@SHARED-BEGIN')[1].split('// @@SHARED-END')[0].replace(/^[^\n]*\n/, '');
const dedent = shared.split('\n').map(l => l.replace(/^  /, '')).join('\n');

// 🧩 مخطط التصميم v2: يُنسخ حرفياً من design-schema.js (بين @@SCHEMA-BEGIN/END) ويُنشأ بنفس الاعتماديات المشتركة أعلاه
const schemaSrc = fs.readFileSync(path.join(here, 'design-schema.js'), 'utf8');
const schemaBody = schemaSrc.split('// @@SCHEMA-BEGIN')[1].split('// @@SCHEMA-END')[0].replace(/^[^\n]*\n/, '');
const schemaDedent = schemaBody.split('\n').map(l => l.replace(/^  /, '')).join('\n');
// 🗄️ مخزن التصميم (مسودة/منشور/سجل على R2) من design-store.js + مسارات الأدمن من design-routes.worker.js
const storeSrc = fs.readFileSync(path.join(here, 'design-store.js'), 'utf8');
const storeBody = storeSrc.split('// @@STORE-BEGIN')[1].split('// @@STORE-END')[0].replace(/^[^\n]*\n/, '');
const storeDedent = storeBody.split('\n').map(l => l.replace(/^  /, '')).join('\n');
const routesSrc = fs.readFileSync(path.join(here, 'design-routes.worker.js'), 'utf8');
const schemaInit = `const DesignSchema = createDesignSchema({
  text: dsText, imageUrl: dsImageUrl, allowed: DESIGN_LOOK_ALLOWED,
  legacy: { normalizeHomeBlocks, defaultHomeBlocks, blockIds: Object.keys(BLOCK_DEFS) }
});
`;

function buildRegion() {
  return `// ================= 🎛️ نظام التصميم (Design): حفظ تصميم الصيدلية =================
// ⚠️ هذا المقطع مولَّد آلياً من look-registry.js بالأمر: node gen-worker-design.cjs worker.js — لا يُعدَّل يدوياً.
// المصدر الوحيد للقيم هو look-registry.js. الحفظ هنا فقط (قواعد Firestore تمنع المالك من كتابة look/homeBlocks/copy مباشرة):
// قيم من قوائم مسموحة وألوان HEX ونصوص قصيرة منقّاة وروابط https بدومينات مسموحة فقط. لا CSS ولا HTML ولا روابط عشوائية.
const DESIGN_LOOK_ALLOWED = ${JSON.stringify(R.ALLOWED, null, 2)};
const DESIGN_COLOR_KEYS = ["primaryColor", "pageBgColor", "cardColor", "secondaryColor", "textColor"];
const DESIGN_COLOR_REQUIRED = new Set(["primaryColor"]); // لا يُمسح الأساسي؛ البقية اختيارية (تلقائي = فارغ)
const DESIGN_MAX_BODY_CHARS = 60000;

${dedent}
// ---- مخطط التصميم v2 (مولَّد من design-schema.js) ----
${schemaDedent}
${schemaInit}
// ---- مخزن التصميم v2 + مساراته (مولَّد من design-store.js و design-routes.worker.js) ----
${storeDedent}
${routesSrc}
function sanitizeLookInput(rawLook) {
  const out = {};
  const src = (rawLook && typeof rawLook === "object") ? rawLook : {};
  for (const key of Object.keys(DESIGN_LOOK_ALLOWED)) {
    const v = src[key];
    if (typeof v === "string" && DESIGN_LOOK_ALLOWED[key].includes(v)) out[key] = v;
  }
  if (src.splash && typeof src.splash === "object") out.splash = normalizeSplash(src.splash);
  if (src.btns && typeof src.btns === "object") out.btns = normalizeButtons(src.btns);
  if (src.dark && typeof src.dark === "object") out.dark = normalizeDark(src.dark);
  return out;
}

function sanitizeDesignColors(rawColors) {
  const out = {};
  const src = (rawColors && typeof rawColors === "object") ? rawColors : {};
  for (const key of DESIGN_COLOR_KEYS) {
    if (!(key in src)) continue;
    const v = src[key];
    if (typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v)) out[key] = v.toUpperCase();
    else if (v === "" && !DESIGN_COLOR_REQUIRED.has(key)) out[key] = "";
  }
  return out;
}

// POST /api/admin/look/save (مالك الصيدلية / المدير / المشرف العام)
async function routeAdminLookSave(c) {
  const { request, env, ctx, clientIP, tenantId } = c;
  const { verifiedUser } = c.admin;
  if (!memRateLimit(\`look:\${clientIP}\`, 20, 60)) return jsonResponse({ success: false, message: "محاولات كثيرة، انتظري قليلاً" }, 429, request);
  try {
    const rawText = await request.text();
    if (rawText.length > DESIGN_MAX_BODY_CHARS) return jsonResponse({ success: false, message: "حجم التصميم أكبر من المسموح" }, 413, request);
    let body = {};
    try { body = JSON.parse(rawText || "{}"); } catch (e) { return jsonResponse({ success: false, message: "بيانات غير صالحة" }, 400, request); }
    if (!body || typeof body !== "object") body = {};

    const look = sanitizeLookInput(body.look);
    const colors = sanitizeDesignColors(body.colors);
    const hasBlocks = Array.isArray(body.homeBlocks);
    const hasCopy = !!body.copy && typeof body.copy === "object" && !Array.isArray(body.copy);
    const homeBlocks = hasBlocks ? normalizeHomeBlocks(body.homeBlocks) : null;
    const copy = hasCopy ? normalizeCopy(body.copy) : null;
    const hasHero = !!body.heroDesign && typeof body.heroDesign === "object" && !Array.isArray(body.heroDesign);
    const heroDesign = hasHero ? normalizeHeroDesign(body.heroDesign) : null;

    if (!Object.keys(look).length && !Object.keys(colors).length && !hasBlocks && !hasCopy && !hasHero) {
      return jsonResponse({ success: false, message: "لا توجد قيم تصميم صالحة" }, 400, request);
    }
    const fields = { ...colors };
    const mask = Object.keys(colors);
    if (Object.keys(look).length) { fields.look = look; mask.push("look"); }
    if (hasBlocks) { fields.homeBlocks = homeBlocks; mask.push("homeBlocks"); }
    if (hasCopy) { fields.copy = copy; mask.push("copy"); }
    if (hasHero) { fields.heroDesign = heroDesign; mask.push("heroDesign"); }
    await firestorePatchFields(env, \`pharmacies/\${tenantId}\`, fields, mask);

    // لقطة المتجر والثيم تُحدَّث فوراً (بلا قراءات إضافية للزوار)
    const snap = await buildAndStoreStorefront(tenantId, env).catch(() => null);
    await buildAndStoreTenantTheme(tenantId, env).catch(() => null);
    try {
      const cache = caches.default;
      const themeUrl = new URL("/api/theme", request.url);
      themeUrl.searchParams.set("pharmacy", tenantId);
      await cache.delete(new Request(themeUrl.toString()));
    } catch (e) { /* غير حرج */ }
    pharmacyCache.delete(tenantId);

    recordAuditLog(env, ctx, "حفظ تصميم المتجر", \`\${Object.keys(look).length} خيار + \${Object.keys(colors).length} لون\${hasBlocks ? " + كتل" : ""}\${hasHero ? " + هيرو" : ""}\${hasCopy ? " + نصوص" : ""}\`, verifiedUser.email, clientIP, tenantId);
    return jsonResponse({ success: true, look, colors, homeBlocks, copy, heroDesign, snapshotRebuilt: !!snap, message: "تم نشر التصميم ✓" }, 200, request);
  } catch (err) {
    return jsonResponse({ success: false, message: "تعذر حفظ التصميم: " + err.message }, 500, request);
  }
}

`;
}
const START = '// ================= 🎛️ نظام';
const END = '// POST /api/admin/orders/status (مشرف)';
// رقعتان صغيرتان خارج المقطع المولَّد (آمنتان للتكرار): دمج المنشور بلقطة المتجر + تسجيل مسارات التصميم بجدول الأدمن
const SNAP_ANCHOR = '  await env.MY_BUCKET.put(`storefront_${tenantId}.json`, JSON.stringify(snapshot), {';
const SNAP_PATCH = `  // 🎨 التصميم المنشور (v2) فقط — المسودة لا تدخل اللقطة أبداً. أي فشل بالقراءة = لقطة بلا تصميم v2 (المتجر يعمل كما هو).
  const publishedDesign = await readPublishedDesignForSnapshot(env, tenantId);
  if (publishedDesign) { snapshot.design = publishedDesign.design; snapshot.designMeta = { version: publishedDesign.version, publishedAt: publishedDesign.publishedAt }; }
`;
const ROUTE_ANCHOR = '  { path: "/api/admin/look/save", method: "POST", handler: routeAdminLookSave },\n';
const ROUTE_PATCH = `  { path: "/api/admin/design", method: "GET", handler: routeAdminDesignGet },
  { path: "/api/admin/design/draft", method: "POST", handler: routeAdminDesignSaveDraft },
  { path: "/api/admin/design/publish", method: "POST", handler: routeAdminDesignPublish },
  { path: "/api/admin/design/history", method: "GET", handler: routeAdminDesignHistory },
  { path: "/api/admin/design/restore", method: "POST", handler: routeAdminDesignRestore },
  { path: "/api/admin/design/reset-draft", method: "POST", handler: routeAdminDesignResetDraft },
`;
function patchOnce(src, anchor, patch, marker, label, before, strict) {
  if (src.includes(marker)) return src;
  const n = src.split(anchor).length - 1;
  if (n === 0 && !strict) return src; // ووركر مصغّر (اختبارات): لا يوجد ما يُرقَّع
  if (n !== 1) throw new Error('رقعة ' + label + ': العلامة وُجدت ' + n + ' مرة (المتوقع 1) — الووركر تغيّر، راجعي gen-worker-design.cjs');
  return before ? src.replace(anchor, patch + anchor) : src.replace(anchor, anchor + patch);
}
function applyTo(workerSrc, opts) {
  const strict = !!(opts && opts.strict);
  const a = workerSrc.indexOf(START), b = workerSrc.indexOf(END);
  if (a === -1 || b === -1 || b < a) throw new Error('لم أجد علامتي المقطع في worker.js (نظام ... / POST /api/admin/orders/status)');
  let out = workerSrc.slice(0, a) + buildRegion() + workerSrc.slice(b);
  out = patchOnce(out, SNAP_ANCHOR, SNAP_PATCH, 'readPublishedDesignForSnapshot(env, tenantId);\n  if (publishedDesign)', 'اللقطة', true, strict);
  out = patchOnce(out, ROUTE_ANCHOR, ROUTE_PATCH, '"/api/admin/design"', 'المسارات', false, strict);
  return out;
}
module.exports = { buildRegion, applyTo };
if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes('--print') || !args.length) { process.stdout.write(buildRegion()); process.exit(0); }
  const file = args[0], outIdx = args.indexOf('--out'), out = outIdx !== -1 ? args[outIdx + 1] : file;
  const next = applyTo(fs.readFileSync(file, 'utf8'), { strict: true });
  fs.writeFileSync(out, next);
  console.log('✅ تم تحديث مقطع التصميم في', out);
}
