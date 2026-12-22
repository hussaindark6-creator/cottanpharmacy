/* admin-design-library.js — «مكتبة تصاميمي» داخل استوديو التصميم: حفظ تصميم مسمّى للترويسة أو الأقسام أو الهيرو، تطبيقه، نسخه، إعادة تسميته، حذفه،
   + «استرجاع النشر السابق» (النسخة الاحتياطية التي يحفظها الووركر تلقائياً قبل كل نشر).
   لا يغيّر آلية النشر: التطبيق يضع القيم بمسودة الاستوديو (المعاينة فوراً) ولا يظهر للزبائن حتى تضغطي «نشر التصميم».
   المكتبة نفسها تُحفظ فوراً عبر /api/admin/look/save (حقل library) فلا تضيع إن لم تنشري. التدقيق الفعلي بالووركر (normalizeSavedDesigns). */
(function (root) {
  'use strict';
  var DOMAINS = [['header', '🧭 الترويسة'], ['cats', '🗂️ الأقسام'], ['hero', '🖼️ الهيرو']];
  var dom = 'header', lib = [], busy = false, bodyEl = null, backupInfo = null;
  function R() { return (typeof STU_R !== 'undefined' && STU_R) || root.LookRegistry; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]; }); }
  function toast(m) { if (typeof showToast === 'function') showToast(m); }
  function prof() { return (typeof pharmacyProfile !== 'undefined' && pharmacyProfile) ? pharmacyProfile : {}; }
  function uid() { return 'd' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  // مفاتيح كل مجال (مطابقة لـ libLookKeys بالووركر)
  function keysFor(d) {
    var ks = []; R().GROUPS.forEach(function (g) { g.options.forEach(function (o) {
      if (d === 'header' && (o.key === 'header' || o.key.indexOf('header_') === 0 || o.key === 'announce' || o.key === 'search_style')) ks.push(o.key);
      if (d === 'cats' && o.key.indexOf('cats_') === 0) ks.push(o.key);
    }); }); return ks;
  }
  function load() { lib = Array.isArray(prof().savedDesigns) ? prof().savedDesigns.slice() : []; }
  async function authedPost(body) {
    var user = (typeof auth !== 'undefined' && auth) ? auth.currentUser : null; if (!user) throw new Error('سجّلي الدخول أولاً');
    var token = await user.getIdToken();
    var res = await fetch(WORKER_API_BASE + '/api/admin/look/save', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Pharmacy-Id': stuPid(), 'Authorization': 'Bearer ' + token }, body: JSON.stringify(body) });
    var data = await res.json().catch(function () { return {}; }); if (!res.ok || !data.success) throw new Error(data.message || 'تعذر الحفظ'); return data;
  }
  async function persist() {
    busy = true; render();
    try { var d = await authedPost({ library: lib }); lib = Array.isArray(d.library) ? d.library : lib; pharmacyProfile = Object.assign({}, prof(), { savedDesigns: lib }); return true; }
    catch (e) { toast('تعذر حفظ المكتبة: ' + (e.message || '')); return false; }
    finally { busy = false; render(); }
  }
  function snapshot(d) {
    if (d === 'hero') { var hp = stuHeroPayload(); if (!hp) return null; return { hero: JSON.parse(JSON.stringify(hp)) }; }
    var o = {}; keysFor(d).forEach(function (k) { if (stuLook[k] !== undefined) o[k] = stuLook[k]; }); return { look: o };
  }
  function refreshStudio() { stuRefreshChips(); stuRenderExtras(); studioPush(); }
  function apply(item) {
    if (item.domain === 'hero') { stuHero = stuHeroNorm(item.hero); stuHeroTouch(true); }
    else { stuLook = R().normalizeLook(Object.assign({}, stuLook, item.look)); refreshStudio(); }
    toast('طُبّق «' + item.name + '» في المعاينة. اضغطي «نشر التصميم» ليظهر للزبائن.');
  }
  async function save() {
    if (lib.filter(function (x) { return x.domain === dom; }).length >= 8) { toast('الحد الأقصى ٨ تصاميم لكل مجال: احذفي تصميماً قبل الإضافة'); return; }
    var snap = snapshot(dom); if (!snap) { toast('الهيرو الحالي هو الافتراضي؛ عدّلي الهيرو أولاً ثم احفظيه'); return; }
    var name = (root.prompt('اسم التصميم (حتى ٣٠ حرفاً):', '') || '').trim().slice(0, 30); if (!name) return;
    lib.push(Object.assign({ id: uid(), name: name, domain: dom }, snap)); if (await persist()) toast('حُفظ «' + name + '» في مكتبتك ✓');
  }
  async function act(a, id) {
    var i = -1; lib.forEach(function (x, k) { if (x.id === id) i = k; }); if (i < 0) return; var it = lib[i];
    if (a === 'apply') return apply(it);
    if (a === 'dup') { if (lib.length >= 24) { toast('المكتبة ممتلئة'); return; } lib.splice(i + 1, 0, Object.assign({}, JSON.parse(JSON.stringify(it)), { id: uid(), name: (it.name + ' (نسخة)').slice(0, 30) })); await persist(); return; }
    if (a === 'ren') { var n = (root.prompt('الاسم الجديد:', it.name) || '').trim().slice(0, 30); if (!n) return; it.name = n; await persist(); return; }
    if (a === 'del') { if (!root.confirm('حذف «' + it.name + '» من مكتبتك؟ (لا يغيّر متجرك المنشور)')) return; lib.splice(i, 1); await persist(); }
  }
  async function restorePrevious() {
    try {
      var snap = await dbPaths.pharmacyDoc().get(), b = snap.exists ? snap.data().designBackup : null;
      if (!b) { toast('لا توجد نسخة سابقة بعد: تُحفظ تلقائياً عند النشر القادم'); return; }
      backupInfo = b.at ? new Date(b.at).toLocaleString('ar') : '';
      if (!root.confirm('سيُحمَّل التصميم المنشور قبل آخر نشر' + (backupInfo ? ' (' + backupInfo + ')' : '') + ' في المعاينة. لن يتغير متجرك حتى تضغطي «نشر التصميم». متابعة؟')) return;
      if (b.look) stuLook = R().normalizeLook(b.look);
      if (Array.isArray(b.homeBlocks)) { stuBlocks = R().normalizeHomeBlocks(b.homeBlocks); stuBlocksTouched = true; }
      if (b.copy) stuCopy = R().normalizeCopy(b.copy);
      if (b.heroDesign) { stuHero = stuHeroNorm(b.heroDesign); stuHeroTouched = true; }
      refreshStudio(); toast('حُمّل النشر السابق في المعاينة. اضغطي «نشر التصميم» لتثبيته.');
    } catch (e) { toast('تعذر قراءة النسخة السابقة'); }
  }
  function render() {
    bodyEl = document.getElementById('stuBody-x-library'); if (!bodyEl) return;
    var items = lib.filter(function (x) { return x.domain === dom; });
    bodyEl.innerHTML = '<style>.slb-t{display:flex;gap:6px;margin-bottom:10px;flex-wrap:wrap}.slb-t button{border:1.5px solid var(--line);background:var(--card);color:var(--ink);border-radius:999px;padding:7px 12px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}.slb-t button.on{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,var(--card))}' +
      '.slb-r{display:flex;align-items:center;gap:6px;padding:8px 10px;border:1px solid var(--line);border-radius:12px;margin:6px 0;background:var(--card)}.slb-r b{flex:1;font-size:12.5px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.slb-r button,.slb-b{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:9px;padding:5px 9px;font:inherit;font-size:11.5px;font-weight:700;cursor:pointer}.slb-b.pri{border-color:var(--accent);color:var(--accent)}.slb-i{font-size:12px;color:var(--text-soft);line-height:1.7;margin:6px 0}</style>' +
      '<p class="slb-i">احفظي ترويستك أو شريط أقسامك أو هيروك الحالي باسم، وطبّقيه لاحقاً بضغطة. التطبيق يظهر بالمعاينة فقط حتى تنشري.</p>' +
      '<div class="slb-t" data-slb="tabs">' + DOMAINS.map(function (d) { return '<button type="button" data-d="' + d[0] + '" class="' + (dom === d[0] ? 'on' : '') + '">' + d[1] + '</button>'; }).join('') + '</div>' +
      '<button type="button" class="slb-b pri" data-a="save"' + (busy ? ' disabled' : '') + '>💾 حفظ الحالي كتصميم جديد</button>' +
      (items.length ? items.map(function (x) { return '<div class="slb-r" data-id="' + esc(x.id) + '"><b>' + esc(x.name) + '</b><button type="button" data-a="apply" data-i="' + esc(x.id) + '">تطبيق</button><button type="button" data-a="dup" data-i="' + esc(x.id) + '">نسخ</button><button type="button" data-a="ren" data-i="' + esc(x.id) + '">اسم</button><button type="button" data-a="del" data-i="' + esc(x.id) + '" aria-label="حذف">🗑️</button></div>'; }).join('') : '<p class="slb-i">لا توجد تصاميم محفوظة لهذا المجال بعد.</p>') +
      '<hr style="border:0;border-top:1px solid var(--line);margin:14px 0 10px"><button type="button" class="slb-b" data-a="restore">↩️ استرجاع النشر السابق</button><p class="slb-i">يُحمَّل بالمعاينة التصميم الذي كان منشوراً قبل آخر نشر (الترويسة والأقسام والهيرو والرئيسية والنصوص).</p>';
    bodyEl.onclick = function (e) {
      var d = e.target.closest('[data-d]'); if (d) { dom = d.getAttribute('data-d'); render(); return; }
      var b = e.target.closest('[data-a]'); if (!b || busy) return; var a = b.getAttribute('data-a');
      if (a === 'save') save(); else if (a === 'restore') restorePrevious(); else act(a, b.getAttribute('data-i'));
    };
  }
  function mount(host, wasOpen) {
    if (!host) return; load();
    if (!host.querySelector('.st-group[data-gid="x-library"]')) {
      var html = (typeof stuGroup === 'function') ? stuGroup('x-library', '📚', 'مكتبة تصاميمي', '', wasOpen ? false : true) : '';
      var anchor = host.querySelector('.st-group[data-gid="x-shapes"]'); if (anchor) anchor.insertAdjacentHTML('afterend', html); else host.insertAdjacentHTML('beforeend', html);
    }
    render();
  }
  root.StudioLibrary = { mount: mount, keysFor: keysFor, snapshot: snapshot, get items() { return lib; } };
})(window);
