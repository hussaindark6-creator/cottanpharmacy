/* admin-product-shapes.js — «عرض المنتجات» (كانت «أشكال المنتجات») داخل استوديو التصميم (الاستوديو القديم).
   اختيار شكل بطاقة لكل منطقة منتجات (الأكثر مبيعاً، وصل حديثاً، العروض، المشابهة، صفحة المنتجات، البحث، المفضلة) فيتغير المتجر الحقيقي بالمعاينة فوراً.
   ثلاث طبقات مستقلة: (1) تصميم البطاقة لكل منطقة (design.roles + مكتبة 21 تصميماً)، (2) تخصيص البطاقة: إظهار/إخفاء وترتيب العناصر وخصائص المظهر لكل جهاز (BuilderCore.setCardComp/moveCardComp/setCardProp)،
   (3) تخطيط القسم لكل جهاز (13 تخطيطاً) لمناطق الرئيسية الثلاث عبر كتل الاستوديو نفسها (homeBlocks.style/styleM).
   الحفظ: مسودة تلقائية على /api/admin/design/draft، والنشر مع زر «نشر التصميم» القائم (استوديو واحد، نشر واحد). */
(function (root) {
  'use strict';
  var S = root.DesignSchema, BC = root.BuilderCore, DR = root.DesignRenderer, R = root.LookRegistry;
  var DC = (root.DesignCards && root.DesignCards.create) ? root.DesignCards.create(S, {}) : null;   // محرك بطاقات المنتجات نفسه الذي يرسم المتجر
  var AREAS = [['*', 'كل المناطق'], ['best-sellers', 'الأكثر مبيعاً'], ['new-arrivals', 'وصل حديثاً'], ['offers', 'العروض'], ['related', 'المنتجات المشابهة'], ['listing', 'صفحة المنتجات'], ['search', 'نتائج البحث'], ['wishlist', 'المفضلة']];
  var undoClear = false, core = null, renderer = null, baseRev = 0, baseJson = '', saveTimer = null, saving = false, saveAgain = false, area = '*', tab = 'card', dev = 'desktop', loaded = false, loading = null, bodyEl = null, status = 'idle';

  function esc(s) { return String(s).replace(/[&<>"']/g, function (m) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[m]; }); }
  async function call(path, method, body) {
    var user = (typeof auth !== 'undefined' && auth) ? auth.currentUser : (typeof currentUser !== 'undefined' ? currentUser : null);
    if (!user) return { ok: false, status: 401, json: { message: 'سجّلي الدخول أولاً' } };
    var token = await user.getIdToken(), pid = (typeof stuPid === 'function') ? stuPid() : '';
    var res = await fetch(WORKER_API_BASE + path, { method: method, headers: { 'Content-Type': 'application/json', 'X-Pharmacy-Id': pid, 'Authorization': 'Bearer ' + token }, body: body ? JSON.stringify(body) : undefined });
    return { ok: res.ok, status: res.status, json: await res.json().catch(function () { return {}; }) };
  }
  function toast(m) { if (typeof showToast === 'function') showToast(m); }
  function cur() { return core ? JSON.stringify(core.getDesign()) : ''; }
  function dirty() { return !!core && cur() !== baseJson; }
  function markStudio() { if (typeof stuMarkDirty === 'function') stuMarkDirty(); }


  // تسميات القيم المعروضة للمدير (القيم المخزّنة تبقى إنجليزية)
  var VL = { '': 'تلقائي', none: 'بلا', thin: 'رفيع', strong: 'سميك', accent: 'بلون التمييز', sm: 'صغير', md: 'متوسط', lg: 'كبير', xl: 'كبير جداً', pill: 'كبسولة', full: 'دائري', soft: 'ناعم', lift: 'مرتفع', zoom: 'تكبير', reveal: 'إظهار', start: 'البداية', center: 'الوسط', end: 'النهاية', left: 'يسار', right: 'يمين', cover: 'ملء', contain: 'احتواء',
    cart: 'سلة', bag: 'حقيبة', plus: 'زائد', text: 'نص', wide: 'عريض', link: 'رابط', outline: 'إطار', flat: 'مسطح', xs: 'صغير جداً', s: 'صغير', m: 'متوسط', l: 'كبير', pill2: 'كبسولة', tag: 'وسم', square: 'مربع', circle: 'دائري' };
  var KL = { bg: 'لون الخلفية', fg: 'لون النص', radius: 'استدارة الزوايا', shadow: 'الظل', padX: 'مسافة أفقية', padY: 'مسافة عمودية', align: 'المحاذاة', accent: 'لون التمييز', hover: 'تأثير المرور', border: 'حدّ البطاقة', ratio: 'نسبة الصورة', fit: 'احتواء الصورة', style: 'نمط الزر', label: 'نص الزر', lines: 'عدد الأسطر', size: 'الحجم', shape: 'الشكل' };
  var DEVS = [['desktop', '🖥️ كمبيوتر'], ['tablet', '📱 تابلت'], ['mobile', '📲 جوال']];
  var TABS = [['card', '🎴 تصميم البطاقة'], ['custom', '🧩 تخصيص البطاقة'], ['section', '📐 تخطيط القسم']];
  var BLOCK_AREAS = ['best-sellers', 'new-arrivals', 'offers'];
  function vl(v) { return Object.prototype.hasOwnProperty.call(VL, v) ? VL[v] : String(v); }
  function cardIdOf(a) { var d = core.getDesign(); return d.roles && d.roles[a] || ''; }
  function cardById(id) { var d = core.getDesign(), r = null; (d.cards || []).forEach(function (c) { if (c.id === id) r = c; }); return r; }
  function slotVal(card, key, device) { if (!card) return undefined; if (device === 'desktop') return card.p ? card.p[key] : undefined; return card.r && card.r[device] ? card.r[device][key] : undefined; }
  function layoutOfRole(r) { var d = core.getDesign(), id = d.roles && d.roles[r], c = id && d.cards.filter(function (x) { return x.id === id; })[0]; return c ? c.layout : 'classic'; }
  function layoutOfArea(a) { if (a !== '*') return layoutOfRole(a); var all = S.CARD_ROLES.map(layoutOfRole); return all.every(function (x) { return x === all[0]; }) ? all[0] : null; }

  // ---------- المعاينة: المتجر الحقيقي (iframe الاستوديو) يستلم المسودة بنفس محرك الزبون ----------
  function push() { var f = document.getElementById('studioFrame'); if (!f || !f.contentWindow || !core) return; try { f.contentWindow.postMessage({ type: 'design-preview', design: core.getDesign() }, location.origin); } catch (e) { /* لا شيء */ } }
  function navForArea() {
    var f = document.getElementById('studioFrame'); try { var w = f && f.contentWindow; if (!w) return;
      if (area === 'listing' && w.showView) w.showView('products'); else if (area === 'wishlist' && w.showView) w.showView('wishlist');
      else if (area === 'related' && w.openProduct && w.products && w.products[0]) w.openProduct(w.products[0].id); else if (w.showView && area !== 'search') w.showView('home');
    } catch (e) { /* لا شيء */ }
  }

  // ---------- الحفظ: مسودة تلقائية ----------
  function setStatus(s) { status = s; var el = document.getElementById('spsStatus'); if (el) el.textContent = ({ idle: '', dirty: 'تعديل غير محفوظ…', saving: 'جارٍ الحفظ…', saved: 'حُفظت المسودة', error: 'تعذر حفظ المسودة (سنعيد المحاولة)' })[s] || ''; }
  function scheduleSave() { setStatus('dirty'); clearTimeout(saveTimer); saveTimer = setTimeout(doSave, 1200); }
  async function doSave() {
    clearTimeout(saveTimer); saveTimer = null; if (!core) return true;
    if (saving) { saveAgain = true; return false; }
    saving = true; setStatus('saving'); var snap = cur(), res;
    try { res = await call('/api/admin/design/draft', 'POST', { design: JSON.parse(snap), baseRev: baseRev }); } catch (e) { res = { ok: false, status: 0, json: {} }; }
    saving = false;
    if (res.ok && res.json && res.json.success) { baseRev = res.json.rev; checkServerKept(snap, res.json.design); if (saveAgain || cur() !== snap) { saveAgain = false; scheduleSave(); } else setStatus('saved'); return true; }
    if (res.status === 409) { setStatus('error'); toast('تغيّرت مسودة التصميم من مكان آخر. حدّثي الصفحة ثم أعيدي التعديل.'); return false; }
    setStatus('error'); saveTimer = setTimeout(doSave, 5000); return false;
  }
  // 🔎 ووركر أقدم من المتجر يُسقط الأشكال الجديدة بصمت (فلا تصل للزبائن): نقارن ما أرسلناه بما أعاده السيرفر ونخبر المالكة
  var warnedDrop = false;
  function checkServerKept(sentJson, serverDesign) {
    if (!serverDesign || !serverDesign.roles) return;
    var sent; try { sent = JSON.parse(sentJson); } catch (e) { return; }
    var layoutOf = function (d, r) { var id = d.roles && d.roles[r], c = id && (d.cards || []).filter(function (x) { return x.id === id; })[0]; return c ? c.layout : 'classic'; };
    var lost = S.CARD_ROLES.filter(function (r) { return layoutOf(sent, r) !== layoutOf(serverDesign, r); });
    if (lost.length && !warnedDrop) { warnedDrop = true; toast('⚠️ لم يحفظ السيرفر ' + lost.length + ' من أشكال المنتجات: ووركر المنصة أقدم من المتجر. ارفعي worker.js الأحدث على Cloudflare ثم أعيدي اختيار الشكل.'); }
    if (!lost.length) warnedDrop = false;
  }
  async function flush() { if (saveTimer || status === 'dirty' || saveAgain) return doSave(); while (saving) await new Promise(function (r) { setTimeout(r, 20); }); return status !== 'error'; }

  // ---------- تحميل التصميم الحالي من السيرفر ----------
  function load() {
    if (loaded) return Promise.resolve(true); if (loading) return loading;
    loading = (async function () {
      var res = await call('/api/admin/design', 'GET');
      if (!res.ok || !res.json || !res.json.success) { loading = null; return false; }
      var j = res.json, d = (j.draft && j.draft.design) || (j.published && j.published.design) || (j.seed && j.seed.design) || null; if (!d) { loading = null; return false; }
      baseRev = j.draft ? j.draft.rev : 0; core = BC.create(S, d, { mode: 'free' }); baseJson = cur();
      // خط الأساس = المنشور (أو البذرة) لا المسودة: وإلا تُعدّ مسودة محفوظة تلقائياً ثم أُعيد تحميل الصفحة «منشورة» فيختفي زر النشر ولا تصل للزبائن أبداً
      var pubD = (j.published && j.published.design) || (j.seed && j.seed.design) || null;
      if (pubD && j.draft) { try { baseJson = JSON.stringify(BC.create(S, pubD, { mode: 'free' }).getDesign()); } catch (e) { /* نبقي خط الأساس كما هو */ } }
      renderer = DR.create(S, { fontFamily: function (id) { return (R.FONTS[id] && R.FONTS[id].fam) || 'system-ui, sans-serif'; }, extraCss: function (dd) { return DC ? DC.css(dd) : ''; },
        renderSample: function (cardId, bind, node, ctx) {
          if (!DC || !ctx.design) return null; var card = null; ctx.design.cards.forEach(function (x) { if (x.id === cardId) card = x; }); if (!card) card = ctx.design.cards[0];
          var n = Math.max(2, Math.min(6, (bind && bind.limit) || 4)), list = []; for (var i = 0; i < n; i++) list.push(DC.SAMPLE[i % DC.SAMPLE.length]); return DC.renderList(card, list, {});
        } });
      loaded = true; loading = null; render(); push(); markStudio();
      if (dirty()) toast('لديكِ تعديلات على أشكال المنتجات غير منشورة. اضغطي «نشر التصميم» لتظهر لزبائنك.');
      if (core.freeLeftovers().length) { var g = document.querySelector('.st-group[data-gid="x-shapes"]'); if (g) g.classList.remove('closed'); toast('يوجد تصميم حر قديم يغطي متجرك. راجعي مجموعة «عرض المنتجات».'); }
      return true;
    })();
    return loading;
  }

  // ---------- الواجهة: مجموعة داخل لوحة الاستوديو ----------
  var CSS = '.sps-areas{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}.sps-areas button{border:1.5px solid var(--line);background:var(--card);color:var(--ink);border-radius:999px;padding:7px 12px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer}.sps-areas button.on{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,var(--card))}' +
    '.sps-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}.sps-card{border:1.5px solid var(--line);background:var(--card);border-radius:14px;padding:6px;display:flex;flex-direction:column;gap:5px;cursor:pointer;font:inherit;color:var(--ink);text-align:center;min-width:0}.sps-card b{font-size:12px}.sps-card.on{border-color:var(--accent);box-shadow:0 0 0 3px color-mix(in srgb,var(--accent) 14%,transparent)}' +
    '.sps-th{position:relative;display:block;height:140px;overflow:hidden;border-radius:10px;background:var(--surface,#f6f6f6)}.sps-th iframe{position:absolute;top:0;right:0;width:620px;height:700px;border:0;transform:scale(.23);transform-origin:top right;pointer-events:none;background:#fff}' +
    '.sps-warn{border:1.5px solid #f59e0b;background:#fffbeb;color:#78350f;border-radius:14px;padding:10px 12px;margin-bottom:12px;font-size:12.5px;line-height:1.6}.sps-warn b{display:block;margin-bottom:4px}.sps-warn button{margin-top:8px;border:0;border-radius:10px;background:#b45309;color:#fff;padding:8px 12px;font:inherit;font-weight:800;cursor:pointer}.sps-undo{border:1.5px solid var(--line);background:var(--card);color:var(--ink);border-radius:10px;padding:6px 10px;font:inherit;font-size:12px;cursor:pointer;margin-bottom:10px}.sps-note{font-size:12px;color:var(--text-soft);margin:0 0 8px}.sps-st{font-size:11.5px;color:var(--text-soft);margin-top:8px;min-height:16px}';

  CSS += '.sps-tabs{display:flex;gap:6px;margin-bottom:10px;border-bottom:1.5px solid var(--line);padding-bottom:8px;flex-wrap:wrap}.sps-tabs button{border:0;background:transparent;color:var(--text-soft);font:inherit;font-size:12.5px;font-weight:800;padding:7px 10px;border-radius:10px;cursor:pointer}.sps-tabs button.on{background:color-mix(in srgb,var(--accent) 14%,var(--card));color:var(--accent)}' +
    '.sps-devs{display:flex;gap:6px;margin:6px 0 10px}.sps-devs button{flex:1;border:1.5px solid var(--line);background:var(--card);color:var(--ink);border-radius:10px;padding:6px 4px;font:inherit;font-size:12px;font-weight:700;cursor:pointer}.sps-devs button.on{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,var(--card))}' +
    '.sps-sec{border:1px solid var(--line);border-radius:14px;padding:10px 12px;margin:10px 0;background:var(--card)}.sps-sec>b{display:block;font-size:12.5px;margin-bottom:8px}' +
    '.sps-row{display:flex;align-items:center;gap:8px;padding:6px 0;border-top:1px solid var(--line)}.sps-row:first-of-type{border-top:0}.sps-row label{flex:1;font-size:12.5px;font-weight:700;display:flex;align-items:center;gap:8px;min-width:0}.sps-row .mv{border:1px solid var(--line);background:var(--card);border-radius:8px;width:28px;height:28px;cursor:pointer;font-size:12px;color:var(--ink)}.sps-row .mv:disabled{opacity:.35;cursor:default}' +
    '.sps-f{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:6px 0;font-size:12.5px}.sps-f select,.sps-f input[type=text]{max-width:58%;border:1px solid var(--line);border-radius:8px;padding:5px 8px;background:var(--card);color:var(--ink);font:inherit;font-size:12px}.sps-f input[type=color]{width:36px;height:28px;border:1px solid var(--line);border-radius:8px;padding:0;background:none}.sps-f .clr{border:0;background:none;color:var(--text-soft);cursor:pointer;font-size:11px}' +
    '.sps-comp-f{margin:4px 0 6px;padding-inline-start:26px}.sps-info{font-size:12px;color:var(--text-soft);line-height:1.7;margin:6px 0}.sps-btn2{border:1.5px solid var(--accent);background:color-mix(in srgb,var(--accent) 10%,var(--card));color:var(--accent);border-radius:10px;padding:7px 12px;font:inherit;font-size:12.5px;font-weight:800;cursor:pointer}';
  function ensureCss() { if (!document.getElementById('spsCss')) { var s = document.createElement('style'); s.id = 'spsCss'; s.textContent = CSS; document.head.appendChild(s); } }
  function thumb(lay) {
    var d = JSON.parse(cur()); d.cards.push({ id: 'th-card', name: 'x', layout: lay, p: {}, comps: S.CARD_LAYOUTS[lay].comps.map(function (c) { return { c: c, on: true, p: {} }; }) });
    var node = { id: 'th-x', t: 'collection', p: { layout: 'grid', cols: 2, bind: { src: 'bestsellers', sort: 'default', limit: 2 }, card: 'th-card', padY: '0', gap: 's' } };
    var out; try { out = renderer.renderEmbed(d, [node], { editor: true }); } catch (e) { out = { html: '', css: '' }; }
    return '<iframe loading="lazy" sandbox="" tabindex="-1" aria-hidden="true" title="معاينة" srcdoc="' + esc('<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><style>html,body{margin:0;pointer-events:none}</style><style>' + renderer.baseCss(d) + out.css + '</style></head><body>' + out.html + '</body></html>') + '"></iframe>';
  }
  // الخيار القديم «شكل بطاقة المنتج» (look.card) لا يعمل في منطقة لها شكل مخصّص هنا؛ نوضّح ذلك بدل أن تبدو الأزرار معطّلة
  function legacyNote() {
    var chip = document.querySelector('#studioControls .st-chip[data-k="card"]'), opt = chip && chip.closest('.st-opt'); if (!opt) return;
    var old = opt.querySelector('.sps-legacy'); if (old) old.remove();
    if (!core) return; var n = S.CARD_ROLES.filter(function (r) { return layoutOfRole(r) !== 'classic'; }).length; if (!n) return;
    var p = document.createElement('p'); p.className = 'sps-warn sps-legacy'; p.style.marginTop = '8px';
    p.textContent = 'هذا الخيار لا يؤثر الآن في ' + n + ' من مناطق المنتجات لأن «أشكال المنتجات» تحدّد شكلها. اختاري «الافتراضي» هناك ليعمل هذا الخيار.'; opt.appendChild(p);
  }
  function refreshSel() {
    legacyNote();
    if (!bodyEl) return; var c = layoutOfArea(area);
    bodyEl.querySelectorAll('[data-area]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-area') === area); });
    bodyEl.querySelectorAll('[data-tab]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === tab); });
    bodyEl.querySelectorAll('[data-lay]').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-lay') === c); });
    var hint = bodyEl.querySelector('[data-sps=hint]'); if (hint) hint.textContent = c === null ? 'المناطق تستعمل أشكالاً مختلفة الآن؛ اختيار شكل يوحّدها كلها.' : 'الشكل الحالي: ' + ((S.CARD_LAYOUTS[c] && S.CARD_LAYOUTS[c].label) || 'الافتراضي');
  }
  function info(t) { return '<p class="sps-info">' + t + '</p>'; }

  // ---------- تبويب 1: تصميم البطاقة ----------
  function paneCard() {
    return '<p class="sps-note" data-sps="hint"></p><div class="sps-grid" data-sps="grid">' + Object.keys(S.CARD_LAYOUTS).map(function (lay) { return '<button type="button" class="sps-card" data-lay="' + lay + '"><span class="sps-th">' + thumb(lay) + '</span><b>' + esc(S.CARD_LAYOUTS[lay].label) + '</b></button>'; }).join('') + '</div>';
  }

  // ---------- تبويب 2: تخصيص البطاقة (عناصر + مظهر لكل جهاز) ----------
  function fieldHtml(f, attr, value, device) {
    var lab = KL[f.key] || f.label || f.key, inner;
    if (f.type === 'enum') {
      inner = '<select ' + attr + '><option value="">' + (device && device !== 'desktop' ? 'نفس الكمبيوتر' : 'تلقائي') + '</option>' + (f.options || []).map(function (o) { return '<option value="' + esc(o) + '"' + (String(value) === String(o) ? ' selected' : '') + '>' + esc(vl(o)) + '</option>'; }).join('') + '</select>';
    } else if (f.type === 'hex') {
      inner = '<span><input type="color" ' + attr + ' value="' + esc(/^#[0-9a-fA-F]{6}$/.test(value || '') ? value : '#888888') + '">' + (value ? ' <button type="button" class="clr" ' + attr.replace('data-', 'data-clr-') + '>إزالة</button>' : '') + '</span>';
    } else inner = '<input type="text" ' + attr + ' maxlength="' + (f.max || 40) + '" value="' + esc(value || '') + '" placeholder="تلقائي">';
    return '<div class="sps-f"><span>' + esc(lab) + '</span>' + inner + '</div>';
  }
  function paneCustom() {
    if (area === '*') return info('اختاري منطقة محدّدة من الأعلى (مثل «الأكثر مبيعاً») لتخصيص بطاقتها. التخصيص يخصّ بطاقة المنطقة، وكل منطقة قد تستعمل بطاقة مختلفة.');
    var id = cardIdOf(area); if (!id) return info('هذه المنطقة تستعمل بطاقة المتجر الافتراضية. اختاري تصميماً آخر من تبويب «تصميم البطاقة» لتفعيل التخصيص الكامل (العناصر والترتيب والمظهر).');
    var ins = core.cardInspector(id), card = cardById(id); if (!ins || !card) return info('تعذر تحميل خصائص البطاقة.');
    var h = '';
    if (ins.usage > 1) h += '<div class="sps-warn"><b>هذه البطاقة تُستعمل في ' + ins.usage + ' أماكن</b>أي تعديل هنا يشمل كل تلك الأماكن.<br><button type="button" data-act="own">تخصيص مستقل لهذه المنطقة فقط</button></div>';
    var vis = ins.comps;
    h += '<div class="sps-sec"><b>عناصر البطاقة (إظهار وترتيب)</b>' + vis.map(function (c, i) {
      return '<div class="sps-row"><label><input type="checkbox" data-cc="' + c.c + '"' + (c.on ? ' checked' : '') + '> ' + esc(c.label) + '</label>' +
        '<button type="button" class="mv" data-act="up" data-comp="' + c.c + '" aria-label="تحريك للأعلى"' + (i === 0 ? ' disabled' : '') + '>▲</button><button type="button" class="mv" data-act="down" data-comp="' + c.c + '" aria-label="تحريك للأسفل"' + (i === vis.length - 1 ? ' disabled' : '') + '>▼</button></div>' +
        (c.on && c.fields.length ? '<div class="sps-comp-f">' + c.fields.map(function (f) { return fieldHtml(f, 'data-cf="' + c.c + ':' + f.key + '"', f.value, 'desktop'); }).join('') + '</div>' : '');
    }).join('') + '</div>';
    h += '<div class="sps-sec"><b>مظهر البطاقة</b><div class="sps-devs" data-sps="devs">' + DEVS.map(function (d) { return '<button type="button" data-dev="' + d[0] + '" class="' + (dev === d[0] ? 'on' : '') + '">' + d[1] + '</button>'; }).join('') + '</div>' +
      (dev !== 'desktop' ? info('ما تضبطينه هنا يخصّ ' + (dev === 'tablet' ? 'التابلت' : 'الجوال') + ' فقط، وما تتركينه «نفس الكمبيوتر» يرث إعداد الكمبيوتر.') : '') +
      ins.style.map(function (f) { return fieldHtml(f, 'data-cp="' + f.key + '"', slotVal(card, f.key, dev), dev); }).join('') + '</div>';
    return h;
  }

  // ---------- تبويب 3: تخطيط القسم (لكل جهاز) ----------
  function paneSection() {
    var h = info('تخطيط القسم يحدّد كيف تُرتَّب المنتجات (شبكة، شريط، فسيفساء…) مستقلاً عن تصميم البطاقة، ويمكن اختيار تخطيط للكمبيوتر وآخر للجوال.');
    if (BLOCK_AREAS.indexOf(area) === -1) return h + info(area === '*' ? 'اختاري أحد أقسام الرئيسية: «الأكثر مبيعاً» أو «وصل حديثاً» أو «العروض» لضبط تخطيطه.' : 'هذه المنطقة (صفحة داخلية) تستعمل شبكة المتجر العامة. تخطيط الأقسام المستقلة يُضبط لأقسام الرئيسية الثلاثة، ولأقسام المنتجات في الصفحات المخصّصة من محرر الصفحات (قسم المنتجات ← التخطيط).');
    if (typeof stuBlocks === 'undefined' || typeof stuBlockLayoutHtml !== 'function') return h + info('محرر كتل الرئيسية غير متاح الآن.');
    var i = -1; stuBlocks.forEach(function (b, k) { if (b.id === area) i = k; });
    if (i < 0) return h + info('هذا القسم غير موجود بكتل الرئيسية. أضيفيه من «ترتيب الرئيسية» أولاً.');
    var title = (AREAS.filter(function (a) { return a[0] === area; })[0] || [0, area])[1];
    return h + (stuBlocks[i].on === false ? info('⚠️ هذا القسم مخفي حالياً في الرئيسية؛ فعّليه من «ترتيب الرئيسية» ليظهر.') : '') + '<div class="sps-sec"><b>تخطيط قسم «' + esc(title) + '»</b>' + stuBlockLayoutHtml(stuBlocks[i], i) + '</div>';
  }
  function renderPane() {
    var host = bodyEl && bodyEl.querySelector('[data-sps=pane]'); if (!host) return;
    host.innerHTML = tab === 'custom' ? paneCustom() : (tab === 'section' ? paneSection() : paneCard()); refreshSel();
  }
  function changed(rerender) { push(); scheduleSave(); markStudio(); if (rerender) renderPane(); }
  function render() {
    bodyEl = document.getElementById('stuBody-x-shapes'); if (!bodyEl) return;
    if (!loaded) { bodyEl.innerHTML = '<p class="sps-note">جارٍ تحميل أشكال المنتجات…</p>'; return; }
    ensureCss();
    var lo = core.freeLeftovers(), why = [];
    if (lo.some(function (x) { return x.indexOf('sections:') === 0; })) why.push('أقسام جاهزة تغطي الصفحة الرئيسية (من القالب أو المحرر الحر)'); if (lo.indexOf('site-global') !== -1) why.push('هوية تفرض ألوانها وخطوطها على المتجر كله، لذلك لا تؤثر إعدادات الألوان هنا'); if (lo.indexOf('listing') !== -1 || lo.indexOf('cartbar') !== -1) why.push('أدوات تسوق وشريط سلة من التصميم القديم');
    bodyEl.innerHTML = (lo.length ? '<div class="sps-warn" data-sps="leftovers"><b>يوجد تصميم حر قديم منشور يغيّر شكل متجرك</b>' + why.map(function (w) { return '• ' + w; }).join('<br>') + '<br>المنتجات الظاهرة في تلك الأقسام لها بطاقاتها الثابتة، ولهذا لا يغيّرها اختيار الأشكال. إزالتها تعيد المتجر لإعدادات الاستوديو (الصفحات المخصّصة لا تُمسّ).<br><button type="button" data-sps="clear">إزالة التصميم الحر القديم</button></div>' : '') +
      (undoClear ? '<button type="button" class="sps-undo" data-sps="undo">تراجع عن الإزالة</button>' : '') +
      '<p class="sps-note">اختاري المنطقة، ثم صمّمي بطاقتها وخصّصيها واختاري تخطيط القسم؛ ويتغير متجرك في المعاينة فوراً.</p>' +
      '<div class="sps-areas" data-sps="areas">' + AREAS.map(function (a) { return '<button type="button" data-area="' + a[0] + '">' + a[1] + '</button>'; }).join('') + '</div>' +
      '<div class="sps-tabs" data-sps="tabs">' + TABS.map(function (t) { return '<button type="button" data-tab="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div>' +
      '<div data-sps="pane"></div><div class="sps-st" id="spsStatus" role="status"></div>';
    bodyEl.onclick = function (e) {
      if (e.target.closest('[data-sps=clear]')) { clearLeftovers(); return; } if (e.target.closest('[data-sps=undo]')) { undoClearLeftovers(); return; }
      var a = e.target.closest('[data-area]'), l = e.target.closest('[data-lay]'), t = e.target.closest('[data-tab]'), d = e.target.closest('[data-dev]'), act = e.target.closest('[data-act]');
      if (a) { area = a.getAttribute('data-area'); if (tab !== 'card') renderPane(); else refreshSel(); navForArea(); return; }
      if (t) { tab = t.getAttribute('data-tab'); renderPane(); return; }
      if (d) { dev = d.getAttribute('data-dev'); renderPane(); return; }
      if (act) {
        var id = cardIdOf(area), what = act.getAttribute('data-act'), r;
        if (what === 'own') { r = core.duplicateCard(id); if (r.ok) { core.setRole(area, r.id); changed(true); toast('صارت لهذه المنطقة نسخة مستقلة من البطاقة.'); } return; }
        if (what === 'up' || what === 'down') { r = core.moveCardComp(id, act.getAttribute('data-comp'), what === 'up' ? -1 : 1); if (r.ok) changed(true); return; }
        return;
      }
      var cl = e.target.closest('[data-clr-cp],[data-clr-cf]');
      if (cl) { var cid = cardIdOf(area); if (cl.hasAttribute('data-clr-cp')) core.resetCardProp(cid, cl.getAttribute('data-clr-cp'), dev); else { var pr = cl.getAttribute('data-clr-cf').split(':'); core.setCardCompProp(cid, pr[0], pr[1], ''); } changed(true); return; }
      if (l) { undoClear = false; var ub = bodyEl.querySelector('[data-sps=undo]'); if (ub) ub.remove(); var r2 = core.setRoleLayout(area, l.getAttribute('data-lay')); if (!r2.ok) { toast('تعذر تطبيق الشكل [رمز: ' + r2.error + ' | ' + l.getAttribute('data-lay') + ']'); return; } refreshSel(); push(); scheduleSave(); markStudio(); }
    };
    bodyEl.onchange = function (e) {
      var el = e.target, cid = cardIdOf(area); if (!cid) return;
      if (el.hasAttribute('data-cc')) { var rr = core.setCardComp(cid, el.getAttribute('data-cc'), el.checked); if (rr.ok) changed(true); return; }
      if (el.hasAttribute('data-cp')) { var v = el.value; var r3 = v === '' ? core.resetCardProp(cid, el.getAttribute('data-cp'), dev) : core.setCardProp(cid, el.getAttribute('data-cp'), v, dev); if (r3.ok) changed(true); else toast('قيمة غير مقبولة'); return; }
      if (el.hasAttribute('data-cf')) { var pr = el.getAttribute('data-cf').split(':'); var r4 = core.setCardCompProp(cid, pr[0], pr[1], el.value); if (r4.ok) changed(true); }
    };
    renderPane();
  }
  function clearLeftovers() {
    if (!window.confirm('سيُزال التصميم الحر القديم من متجرك (أقسام الرئيسية الجاهزة والهوية العامة وأدوات التسوق)، وتعود الصفحة الرئيسية لإعدادات الاستوديو. الصفحات المخصّصة لا تُحذف. يظهر التغيير في المعاينة ولا يصل للزبائن إلا عند «نشر التصميم». متابعة؟')) return;
    var r = core.clearFreeDesign(); if (!r.ok) { toast('تعذرت الإزالة'); return; }
    undoClear = true; render(); push(); scheduleSave(); markStudio(); toast('أُزيل التصميم الحر القديم في المعاينة. اضغطي «نشر التصميم» ليظهر للزبائن.');
  }
  function undoClearLeftovers() { core.undo(); undoClear = false; render(); push(); scheduleSave(); markStudio(); }
  // يُستدعى من stuRenderExtras بعد بناء مجموعات الاستوديو: يضيف مجموعة «أشكال المنتجات» ويبدأ التحميل
  function mount(host, wasOpen) {
    if (!host || host.querySelector('.st-group[data-gid="x-shapes"]')) { render(); return; }
    var html = (typeof stuGroup === 'function') ? stuGroup('x-shapes', '🛍️', 'عرض المنتجات', '', wasOpen ? false : true) : '<div class="st-group closed" data-gid="x-shapes"><div class="st-group-head"><b>أشكال المنتجات</b></div><div class="st-group-body" id="stuBody-x-shapes"></div></div>';
    var cg = document.getElementById('studioColorsGroup'); if (cg) cg.insertAdjacentHTML('afterend', html); else host.insertAdjacentHTML('afterbegin', html);
    render(); load();
  }
  // يُستدعى من studioPublish بعد نشر المظهر: ينشر التصميم إن كان فيه تعديل
  async function publish() {
    if (!dirty()) return true; var ok = await flush(); if (!ok) { toast('تعذر حفظ مسودة أشكال المنتجات؛ لم تُنشر.'); return false; }
    var res = await call('/api/admin/design/publish', 'POST', { expectRev: baseRev, note: 'أشكال المنتجات' });
    if (res.ok && res.json && res.json.success) {
      baseJson = cur(); setStatus('saved'); markStudio();
      if (res.json.snapshotRebuilt === false) toast('⚠️ نُشرت الأشكال لكن تعذر تحديث لقطة المتجر؛ قد يتأخر ظهورها للزبائن قليلاً.');
      return true;
    }
    toast((res.json && res.json.message) || 'تعذر نشر أشكال المنتجات'); return false;
  }
  root.addEventListener('message', function (e) { if (e.origin === root.location.origin && e.data && e.data.type === 'look-preview-ready') push(); });
  root.StudioProductShapes = { mount: mount, load: load, publish: publish, dirty: dirty, push: push, flush: flush, get core() { return core; } };
})(window);
