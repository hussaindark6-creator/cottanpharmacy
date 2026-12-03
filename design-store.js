/* ==========================================================
   design-store.js — مخزن التصميم: مسودة / منشور / سجل نسخ، على R2 (بلا أي قراءة أو كتابة Firestore).
   ----------------------------------------------------------
   المفاتيح (معزولة لكل صيدلية):
     design/<tenant>/draft.json      المسودة الحالية  { rev, updatedAt, by, design }      ← للأدمن فقط، لا تدخل لقطة المتجر أبداً
     design/<tenant>/published.json  المنشور          { version, publishedAt, by, note, design } ← يدخل لقطة المتجر
     design/<tenant>/history.json    فهرس النسخ       [{ version, at, by, note, size }]
     design/<tenant>/history/<v>.json  نسخة كاملة لكل نشر (آخر HISTORY_MAX فقط)
   التزامن: كل كتابة مشروطة بـETag (إنشاء فقط إن لم يوجد / تعديل فقط إن لم يتغيّر). المسودة ترقَّم بـrev،
   والعميل يرسل baseRev الذي بدأ منه؛ أي اختلاف = conflict (لا تُكتب فوق عمل جهاز/تبويب آخر).
   كل تصميم يُعاد تطبيعه بـDesignSchema.migrate قبل أي كتابة (الواجهة غير موثوقة).
   مولَّد إلى الووركر عبر gen-worker-design.cjs (بين @@STORE-BEGIN/END) — لا اعتماد على window/document.
   ========================================================== */
(function (root) {
  // @@STORE-BEGIN
  function createDesignStore(S, bucket, opts) {
    'use strict';
    var HISTORY_MAX = (opts && opts.historyMax) || 20;
    var TENANT_RE = /^[a-z0-9_-]{1,100}$/;
    var MAX_ISSUES = 50;

    function key(tenant, name) {
      if (typeof tenant !== 'string' || !TENANT_RE.test(tenant)) throw new Error('bad_tenant');
      return 'design/' + tenant + '/' + name;
    }
    function now() { return new Date().toISOString(); }
    function isVer(v) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v && v >= 1 && v <= 1000000; }

    async function readJson(k) {
      var o = await bucket.get(k);
      if (!o) return null;
      var data = null;
      try { data = JSON.parse(await o.text()); } catch (e) { data = null; }
      return { etag: o.etag, data: data };
    }
    // كتابة مشروطة: cur = ما قرأناه (أو null إن لم يكن موجوداً). تُرجع true عند النجاح، false عند تعارض.
    async function writeCas(k, value, cur) {
      var res = await bucket.put(k, JSON.stringify(value), {
        httpMetadata: { contentType: 'application/json' },
        onlyIf: cur ? { etagMatches: cur.etag } : { etagDoesNotMatch: '*' }
      });
      return res !== null && res !== undefined;
    }
    async function updateIndex(tenant, mutator) {
      var k = key(tenant, 'history.json');
      for (var i = 0; i < 5; i++) {
        var cur = await readJson(k);
        var arr = cur && Array.isArray(cur.data) ? cur.data : [];
        var next = mutator(arr.slice());
        if (await writeCas(k, next, cur)) return next;
      }
      return null;
    }

    // يتحقق ويُعيد تطبيع تصميم قادم من العميل أو من نسخة قديمة. يرفض ما بلا رقم نسخة (لا استبدال صامت بالافتراضي).
    function validate(design) {
      if (!design || typeof design !== 'object' || Array.isArray(design) || design.v === undefined || design.v === null) return { ok: false, error: 'invalid', issues: [{ path: 'v', code: 'missing_version' }] };
      var r = S.migrate(design, null);
      if (!r.ok) {
        var tooNew = r.issues && r.issues.some(function (i) { return i.code === 'too_new'; });
        var tooLarge = r.issues && r.issues.some(function (i) { return i.code === 'too_large'; });
        return { ok: false, error: tooNew ? 'too_new' : (tooLarge ? 'too_large' : 'invalid'), issues: (r.issues || []).slice(0, MAX_ISSUES) };
      }
      return { ok: true, design: r.design, issues: (r.issues || []).slice(0, MAX_ISSUES) };
    }

    async function getState(tenant) {
      var res = await Promise.all([readJson(key(tenant, 'draft.json')), readJson(key(tenant, 'published.json'))]);
      return { draft: res[0] && res[0].data ? res[0].data : null, published: res[1] && res[1].data ? res[1].data : null };
    }
    async function getPublished(tenant) {
      var p = await readJson(key(tenant, 'published.json'));
      return p && p.data ? p.data : null;
    }

    async function saveDraft(tenant, design, baseRev, by) {
      if (typeof baseRev !== 'number' || Math.floor(baseRev) !== baseRev || baseRev < 0) return { ok: false, error: 'invalid', issues: [{ path: 'baseRev', code: 'invalid_value' }] };
      var v = validate(design);
      if (!v.ok) return v;
      var k = key(tenant, 'draft.json');
      var cur = await readJson(k);
      var curRev = cur && cur.data && cur.data.rev ? cur.data.rev : 0;
      if (baseRev !== curRev) return { ok: false, error: 'conflict', currentRev: curRev };
      var next = { rev: curRev + 1, updatedAt: now(), by: String(by || '').slice(0, 120), design: v.design };
      if (!(await writeCas(k, next, cur))) {
        var again = await readJson(k);
        return { ok: false, error: 'conflict', currentRev: again && again.data && again.data.rev ? again.data.rev : 0 };
      }
      return { ok: true, rev: next.rev, updatedAt: next.updatedAt, design: v.design, issues: v.issues };
    }

    // استبدال المسودة مباشرة (للاسترجاع/إعادة الضبط): لا baseRev لأن المستخدم يطلب ذلك صراحة
    async function overwriteDraft(tenant, design, by) {
      var k = key(tenant, 'draft.json');
      for (var i = 0; i < 4; i++) {
        var cur = await readJson(k);
        var curRev = cur && cur.data && cur.data.rev ? cur.data.rev : 0;
        var next = { rev: curRev + 1, updatedAt: now(), by: String(by || '').slice(0, 120), design: design };
        if (await writeCas(k, next, cur)) return { ok: true, rev: next.rev, updatedAt: next.updatedAt };
      }
      return { ok: false, error: 'conflict' };
    }

    async function publish(tenant, by, expectRev, note) {
      var dk = key(tenant, 'draft.json');
      var draft = await readJson(dk);
      if (!draft || !draft.data || !draft.data.design) return { ok: false, error: 'no_draft' };
      if (expectRev !== draft.data.rev) return { ok: false, error: 'conflict', currentRev: draft.data.rev };
      var v = validate(draft.data.design);
      if (!v.ok) return v;
      var pk = key(tenant, 'published.json');
      var pub = await readJson(pk);
      var version = (pub && pub.data && pub.data.version ? pub.data.version : 0) + 1;
      var cleanNote = typeof note === 'string' ? note.replace(/[<>]/g, '').slice(0, 60) : '';
      var at = now();
      var entry = { version: version, publishedAt: at, by: String(by || '').slice(0, 120), note: cleanNote, design: v.design };
      var hist = { version: version, at: at, by: entry.by, note: cleanNote, design: v.design };
      // المنشور هو نقطة التسلسل: نكتبه أولاً مشروطاً بـETag، والفائز فقط يكتب نسخة السجل (فلا يستبدل خاسرٌ نسخة فائز).
      if (!(await writeCas(pk, entry, pub))) return { ok: false, error: 'conflict', currentRev: draft.data.rev };
      await bucket.put(key(tenant, 'history/' + version + '.json'), JSON.stringify(hist), { httpMetadata: { contentType: 'application/json' } });
      var dropped = [];
      await updateIndex(tenant, function (arr) {
        arr.push({ version: version, at: at, by: entry.by, note: cleanNote, size: JSON.stringify(v.design).length });
        arr.sort(function (a, b) { return a.version - b.version; });
        while (arr.length > HISTORY_MAX) dropped.push(arr.shift().version);
        return arr;
      });
      for (var i = 0; i < dropped.length; i++) { try { await bucket.delete(key(tenant, 'history/' + dropped[i] + '.json')); } catch (e) { /* غير حرج */ } }
      return { ok: true, version: version, publishedAt: at, issues: v.issues };
    }

    async function listHistory(tenant) {
      var idx = await readJson(key(tenant, 'history.json'));
      var arr = idx && Array.isArray(idx.data) ? idx.data : [];
      return arr.slice().sort(function (a, b) { return b.version - a.version; });
    }

    // الاسترجاع يضع النسخة القديمة في المسودة فقط؛ لا ينشر. يعاد التحقق منها بالمخطط الحالي (قد يكون تطوّر).
    async function restore(tenant, version, by) {
      if (!isVer(version)) return { ok: false, error: 'invalid', issues: [{ path: 'version', code: 'invalid_value' }] };
      var h = await readJson(key(tenant, 'history/' + version + '.json'));
      if (!h || !h.data || !h.data.design) return { ok: false, error: 'not_found' };
      var v = validate(h.data.design);
      if (!v.ok) return v;
      var w = await overwriteDraft(tenant, v.design, by);
      if (!w.ok) return w;
      return { ok: true, rev: w.rev, updatedAt: w.updatedAt, design: v.design, restoredVersion: version, issues: v.issues };
    }

    // إعادة المسودة إلى المنشور الحالي (تجاهل التعديلات غير المنشورة). بلا منشور: تُحذف المسودة.
    async function resetDraft(tenant, by) {
      var pub = await getPublished(tenant);
      if (!pub || !pub.design) { await bucket.delete(key(tenant, 'draft.json')); return { ok: true, rev: 0, design: null }; }
      var w = await overwriteDraft(tenant, pub.design, by);
      if (!w.ok) return w;
      return { ok: true, rev: w.rev, updatedAt: w.updatedAt, design: pub.design };
    }

    return { getState: getState, getPublished: getPublished, saveDraft: saveDraft, publish: publish, listHistory: listHistory, restore: restore, resetDraft: resetDraft, HISTORY_MAX: HISTORY_MAX };
  }
  // @@STORE-END

  var api = { create: createDesignStore };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DesignStore = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {}));
