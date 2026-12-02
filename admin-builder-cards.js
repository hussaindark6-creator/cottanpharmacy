/* ==========================================================
   admin-builder-cards.js — استوديو البطاقات (Product Card Studio) داخل المحرر المتقدم.
   • معرض التصاميم (17 بنية مختلفة) بمعاينة حية لكل تصميم، وإضافة بطاقة منه بنقرة.
   • بطاقاتك: تسمية/تكرار/حذف، تغيير التصميم، المكونات (إظهار/إخفاء/ترتيب/إزالة/إضافة) وخصائص كل مكون.
   • تنسيق البطاقة: ألوان (خلفية/نص/تمييز)، استدارة، ظل، حشوات، محاذاة، تأثير المرور — مع تجاوز لكل جهاز للخصائص الاستجابية.
   • أدوار العرض: لكل شبكة بالمتجر (الأكثر مبيعاً، الجديدة، العروض، ذات الصلة، كل المنتجات، البحث، المفضلة) بطاقتها المستقلة.
   كل التعديلات عبر BuilderCore (يرفض غير الصالح) والمعاينة بـDesignCards — نفس شيفرة المتجر.
   ========================================================== */
(function (root) {
  var ROLE_LABELS = { 'best-sellers': 'الأكثر مبيعاً', 'new-arrivals': 'المنتجات الجديدة', offers: 'العروض', related: 'منتجات ذات صلة', listing: 'كل المنتجات / التصنيفات', search: 'نتائج البحث', wishlist: 'المفضلة' };
  var OPT = { s: 'صغير', m: 'متوسط', l: 'كبير', xl: 'كبير جداً', '0': 'بلا', start: 'بداية', center: 'وسط', end: 'نهاية', none: 'بلا', sm: 'خفيفة', md: 'متوسطة', lg: 'كبيرة', pill: 'دائرية', soft: 'ناعم', lift: 'بارز',
    zoom: 'تكبير الصورة', reveal: 'إظهار الزر', bold: 'عريض', accent: 'ملوّن', tag: 'وسم', round: 'دائرة', cover: 'تعبئة', contain: 'احتواء', cart: 'أيقونة سلة', bag: 'أيقونة حقيبة', plus: 'علامة +', text: 'نص', wide: 'عريض', link: 'رابط', outline: 'إطار', flat: 'مسطّح' };
  var COMP_ICON = { image: '🖼️', badge: '🏷️', name: 'Aa', brand: '®', desc: '¶', price: '﷼', oldPrice: '﷼̶', discount: '％', stock: '📦', size: '📏', rating: '★', addToCart: '🛒', wishlist: '♡' };
  var DEVICES = [['desktop', '🖥️', 1100], ['tablet', '▭', 768], ['mobile', '📱', 390]];
  var CSS = '.bcs{position:absolute;inset:0;z-index:7;background:#f1f5f9;display:flex;flex-direction:column;direction:rtl}.bcs-top{display:flex;align-items:center;gap:8px;padding:8px 12px;background:#fff;border-bottom:1px solid #e2e8f0;flex-wrap:wrap}' +
    '.bcs-main{flex:1;min-height:0;display:grid;grid-template-columns:300px minmax(0,1fr) 340px}.bcs-col{background:#fff;overflow:auto;min-height:0;border-inline-end:1px solid #e2e8f0}.bcs-col.ins{border-inline-end:0;border-inline-start:1px solid #e2e8f0}' +
    '.bcs-stage{overflow:auto;padding:14px;background:#e2e8f0;display:flex;justify-content:center;align-items:flex-start;min-height:0}.bcs-frame{background:#fff;border-radius:10px;box-shadow:0 4px 24px rgba(0,0,0,.14);padding:16px;width:100%;transition:width .2s}' +
    '.bcs-frame[data-dev=tablet]{width:min(100%,768px)}.bcs-frame[data-dev=mobile]{width:min(100%,390px)}.bcs-h{padding:9px 12px;font-weight:800;background:#f8fafc;border-bottom:1px solid #e2e8f0;position:sticky;top:0;z-index:2;display:flex;gap:6px;align-items:center}' +
    '.bcs-row{display:flex;align-items:center;gap:6px;padding:7px 10px;border-bottom:1px solid #f1f5f9;cursor:pointer}.bcs-row:hover{background:#f8fafc}.bcs-row.sel{background:#dbeafe}.bcs-row .nm{flex:1;min-width:0}.bcs-row .nm b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bcs-row .nm small{color:#64748b}' +
    '.bcs-badge{background:#e2e8f0;border-radius:999px;font-size:11px;padding:1px 8px}.bcs-gal{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:10px}.bcs-g{border:1px solid #cbd5e1;border-radius:10px;background:#fff;padding:0;overflow:hidden;cursor:pointer;text-align:center}.bcs-g:hover{border-color:#2563eb;box-shadow:0 0 0 2px #dbeafe}' +
    '.bcs-pv{height:150px;overflow:hidden;position:relative;background:#f8fafc;pointer-events:none}.bcs-pv>div{width:200px;transform:scale(.62);transform-origin:top center;margin:6px auto 0}.bcs-g span{display:block;padding:5px 4px;font-size:12px;font-weight:700;border-top:1px solid #e2e8f0}' +
    '.bcs-f{padding:8px 12px;border-bottom:1px solid #f1f5f9}.bcs-f label{display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:12.5px;margin-bottom:4px;gap:6px}.bcs-f input[type=text],.bcs-f select{width:100%;border:1px solid #cbd5e1;border-radius:8px;padding:6px 8px;font:inherit;background:#fff}' +
    '.bcs-f input[type=color]{width:44px;height:32px;padding:0;border:1px solid #cbd5e1;border-radius:8px;background:#fff}.bcs-f .src{font-weight:400;color:#64748b;font-size:11.5px}.bcs-f .src.ov{color:#2563eb;font-weight:700}.bcs-f .line{display:flex;gap:6px;align-items:center}' +
    '.bcs-comp{border-bottom:1px solid #f1f5f9;padding:6px 10px}.bcs-comp .hd{display:flex;align-items:center;gap:5px}.bcs-comp .hd .nm{flex:1}.bcs-comp.off .nm{opacity:.45;text-decoration:line-through}.bcs-comp .body{padding:6px 0 2px 0}.bcs-mini{border:0;background:transparent;border-radius:6px;min-width:26px;height:26px;padding:0;font-size:13px;cursor:pointer}.bcs-mini:hover:not(:disabled){background:#cbd5e1}.bcs-mini:disabled{opacity:.3}' +
    '.bcs-chips{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px}.bcs-chip{border:1px dashed #94a3b8;background:#f8fafc;border-radius:999px;padding:3px 10px;font-size:12px;cursor:pointer}.bcs-chip:hover{background:#dbeafe}.bcs-btn{border:1px solid #cbd5e1;background:#fff;border-radius:10px;padding:6px 12px;min-height:34px;cursor:pointer;font:inherit}.bcs-btn:hover:not(:disabled){background:#f1f5f9}.bcs-btn:disabled{opacity:.4}.bcs-btn.on{background:#dbeafe;border-color:#2563eb}.bcs-btn.danger{color:#b91c1c}' +
    '.bcs-seg{display:inline-flex;border:1px solid #cbd5e1;border-radius:10px;overflow:hidden}.bcs-seg button{border:0;background:#fff;padding:6px 10px;min-height:34px;cursor:pointer}.bcs-seg button.on{background:#2563eb;color:#fff}.bcs-note{padding:8px 12px;font-size:12px;color:#64748b;background:#f8fafc}.bcs-tabs{display:none}' +
    '@media (max-width:900px){.bcs-main{grid-template-columns:1fr}.bcs-main>*{display:none}.bcs[data-tab=lib] .bcs-col.lib{display:block}.bcs[data-tab=pv] .bcs-stage{display:flex}.bcs[data-tab=ins] .bcs-col.ins{display:block}.bcs-tabs{display:flex;background:#fff;border-top:1px solid #e2e8f0}.bcs-tabs button{flex:1;border:0;background:#fff;padding:10px;font-weight:700;cursor:pointer}.bcs-tabs button.on{background:#dbeafe;color:#1d4ed8}}';

  function open(c) {
    var core = c.core, S = c.S, DC = c.DC, DR = c.DR, h = c.h, toast = c.toast, device = 'desktop', selId = null, quiet = false, closed = false;
    if (!document.getElementById('bcs-css')) { var st = document.createElement('style'); st.id = 'bcs-css'; st.textContent = CSS; document.head.appendChild(st); }
    var root = h('div', { class: 'bcs', 'data-tab': 'pv', dir: 'rtl' }), styleEl = h('style', { 'data-r': 'cards-style' });
    var lib = h('div', { class: 'bcs-col lib', 'data-r': 'cards-lib' }), stage = h('div', { class: 'bcs-stage' }), frame = h('div', { class: 'bcs-frame', 'data-r': 'cards-frame', 'data-dev': 'desktop' }), ins = h('div', { class: 'bcs-col ins', 'data-r': 'cards-ins' });
    stage.appendChild(frame);
    var undo = h('button', { class: 'bcs-btn', 'data-r': 'cards-undo', text: '↶', title: 'تراجع', onclick: function () { core.undo(); } }), redo = h('button', { class: 'bcs-btn', 'data-r': 'cards-redo', text: '↷', title: 'إعادة', onclick: function () { core.redo(); } });
    var seg = h('div', { class: 'bcs-seg' }, DEVICES.map(function (d) { return h('button', { 'data-dev': d[0], text: d[1], title: d[0], onclick: function () { device = d[0]; frame.setAttribute('data-dev', d[0]); syncDev(); renderIns(); } }); }));
    var top = h('div', { class: 'bcs-top', 'data-r': 'cards-top' }, [h('b', { text: '🃏 استوديو البطاقات' }), seg, undo, redo, h('span', { style: 'flex:1' }), h('button', { class: 'bcs-btn', 'data-r': 'cards-close', text: '✕ إغلاق', onclick: close })]);
    var tabs = h('div', { class: 'bcs-tabs' }, [['lib', '📚 البطاقات'], ['pv', '👁️ المعاينة'], ['ins', '🎛️ الخصائص']].map(function (t) { return h('button', { 'data-tab': t[0], text: t[1], onclick: function () { root.setAttribute('data-tab', t[0]); syncTabs(); } }); }));
    [styleEl, top, h('div', { class: 'bcs-main' }, [lib, stage, ins]), tabs].forEach(function (x) { root.appendChild(x); });
    c.host.appendChild(root);

    function syncDev() { Array.prototype.forEach.call(seg.children, function (b) { b.classList.toggle('on', b.getAttribute('data-dev') === device); }); }
    function syncTabs() { var t = root.getAttribute('data-tab'); Array.prototype.forEach.call(tabs.children, function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); }); }
    function err(r) { toast(({ classic_card: 'البطاقة الافتراضية محمية', limit_cards: 'وصلتِ للحد الأقصى من البطاقات', edge: 'لا يمكن', duplicate: 'المكوّن موجود', invalid_value: 'القيمة غير صالحة' })[r && r.error] || 'تعذر تنفيذ العملية'); }
    // تنفيذ تعديل: prop edits لا تعيد بناء اللوحة (حتى لا يفقد المستخدم المؤشر)
    function edit(fn, rebuild) {
      quiet = true; var r; try { r = fn(); } finally { quiet = false; }
      if (!r || !r.ok) { err(r); return r; }
      refreshPreview(); renderList(); if (rebuild) renderIns(); return r;
    }
    function selCard() { var d = core.getDesign(), i; for (i = 0; i < d.cards.length; i++) if (d.cards[i].id === selId) return d.cards[i]; return d.cards[0]; }

    // ---------- المعاينة الحية ----------
    function refreshPreview() {
      var d = core.getDesign(), card = selCard(); selId = card.id;
      var R = c.renderer; styleEl.textContent = R.baseCss(d) + '.bcs-frame .dnc{pointer-events:auto}';
      var sample = DC.SAMPLE.concat(DC.SAMPLE).slice(0, 6), r = DC.renderList(card, sample, {});
      frame.innerHTML = '<div class="dn-page dn-embed"><div class="' + DC.esc(r.cls) + '" style="' + DC.esc(r.style) + '">' + r.html + '</div></div>' +
        (card.layout === 'classic' ? '<div class="bcs-note">البطاقة الافتراضية تُرسم في المتجر بقالب متجرك الفعلي؛ هذه معاينة تقريبية لها.</div>' : '');
    }

    // ---------- قائمة البطاقات + المعرض + الأدوار ----------
    function renderList() {
      var d = core.getDesign(); lib.innerHTML = '';
      lib.appendChild(h('div', { class: 'bcs-h', text: 'بطاقاتك' }));
      d.cards.forEach(function (cd) {
        var used = core.cardUsage(cd.id);
        lib.appendChild(h('div', { class: 'bcs-row' + (cd.id === selId ? ' sel' : ''), 'data-card': cd.id, onclick: function () { selId = cd.id; refreshPreview(); renderList(); renderIns(); } }, [
          h('div', { class: 'nm' }, [h('b', { text: cd.name }), h('small', { text: S.CARD_LAYOUTS[cd.layout].label })]), used ? h('span', { class: 'bcs-badge', title: 'مستخدمة في', text: used }) : null,
          h('button', { class: 'bcs-mini', 'data-act': 'dup', title: 'تكرار', 'aria-label': 'تكرار', text: '⧉', onclick: function (e) { e.stopPropagation(); var r = edit(function () { return core.duplicateCard(cd.id); }); if (r && r.ok) { selId = r.id; refreshPreview(); renderList(); renderIns(); } } }),
          cd.id === 'classic' ? null : h('button', { class: 'bcs-mini', 'data-act': 'del', title: 'حذف', 'aria-label': 'حذف', text: '🗑', onclick: function (e) { e.stopPropagation(); var r = edit(function () { return core.removeCard(cd.id); }); if (r && r.ok) { selId = 'classic'; refreshPreview(); renderList(); renderIns(); } } })]));
      });
      lib.appendChild(h('div', { class: 'bcs-h', text: '➕ أضيفي تصميماً جديداً' }));
      var gal = h('div', { class: 'bcs-gal', 'data-r': 'cards-gallery' });
      var tmp = { cards: Object.keys(S.CARD_LAYOUTS).map(function (l) { return { id: 'g-' + l, layout: l, name: l, p: {}, comps: S.CARD_LAYOUTS[l].comps.map(function (k) { return { c: k, on: true, p: {} }; }) }; }) };
      Object.keys(S.CARD_LAYOUTS).forEach(function (l) {
        if (l === 'classic') return;
        var card = tmp.cards.filter(function (x) { return x.layout === l; })[0];
        var pv = h('div', { class: 'bcs-pv' }), inner = h('div'); inner.innerHTML = '<div class="dn-page dn-embed">' + DC.renderCard(card, DC.SAMPLE[0], {}) + '</div>'; pv.appendChild(inner);
        gal.appendChild(h('button', { class: 'bcs-g', 'data-layout': l, title: 'إضافة بطاقة بهذا التصميم', onclick: function () { var r = edit(function () { return core.addCard(l); }); if (r && r.ok) { selId = r.id; refreshPreview(); renderList(); renderIns(); root.setAttribute('data-tab', 'pv'); syncTabs(); } } }, [pv, h('span', { text: S.CARD_LAYOUTS[l].label })]));
      });
      lib.appendChild(gal);
      lib.appendChild(h('div', { class: 'bcs-h', text: 'بطاقة كل قسم بالمتجر' }));
      S.CARD_ROLES.forEach(function (role) {
        var sel = h('select', { 'data-role': role, onchange: function () { edit(function () { return core.setRole(role, sel.value); }); } });
        d.cards.forEach(function (cd) { sel.appendChild(h('option', { value: cd.id, text: cd.name + (cd.id === 'classic' ? ' (الأصلية)' : '') })); });
        sel.value = (d.roles && d.roles[role]) || 'classic';
        lib.appendChild(h('div', { class: 'bcs-f' }, [h('label', null, [ROLE_LABELS[role]]), sel]));
      });
      lib.appendChild(h('div', { class: 'bcs-note', text: 'يمكنكِ أيضاً اختيار بطاقة لأي قسم تضيفينه بالصفحات من خصائص القسم (تصميم البطاقة).' }));
    }

    // ---------- لوحة الخصائص ----------
    function fieldCtl(f, getVal, setVal, resetVal, opts) {
      opts = opts || {}; var wrap = h('div', { class: 'bcs-f', 'data-field': f.key }), cur = getVal(), ctl;
      var src = h('span', { class: 'src' + (cur !== undefined ? ' ov' : ''), text: cur !== undefined ? 'مخصّص' : 'افتراضي' });
      var reset = h('button', { class: 'bcs-mini', 'data-reset': f.key, title: 'إعادة للافتراضي', 'aria-label': 'إعادة للافتراضي', text: '↺', style: cur === undefined ? 'display:none' : '', onclick: function () { edit(resetVal); renderIns(); } });
      function mark(has) { src.textContent = has ? 'مخصّص' : 'افتراضي'; src.classList.toggle('ov', has); reset.style.display = has ? '' : 'none'; }
      wrap.appendChild(h('label', null, [f.label, h('span', null, [src, reset])]));
      if (opts.disabled) { wrap.appendChild(h('div', { class: 'src', text: 'لا يُجاوَز لكل جهاز — عدّليه من الديسكتوب' })); return wrap; }
      if (f.type === 'enum') {
        ctl = h('select', { 'data-f': f.key }); ctl.appendChild(h('option', { value: '', text: '— افتراضي —' })); f.options.forEach(function (o) { ctl.appendChild(h('option', { value: o, text: OPT[o] || o })); }); ctl.value = cur === undefined ? '' : cur;
        ctl.onchange = function () { if (ctl.value === '') { edit(resetVal); mark(false); } else { var r = edit(function () { return setVal(ctl.value); }); mark(!!(r && r.ok)); } };
      } else if (f.type === 'hex') {
        var inp = h('input', { type: 'color', 'data-f': f.key, value: /^#[0-9a-fA-F]{6}$/.test(cur || '') ? String(cur).toLowerCase() : '#888888', oninput: function () { var r = edit(function () { return setVal(inp.value); }); mark(!!(r && r.ok)); } });
        ctl = h('div', { class: 'line' }, [inp]);
      } else if (f.type === 'text') {
        ctl = h('input', { type: 'text', 'data-f': f.key, maxlength: f.max || 20, value: cur === undefined ? '' : cur, oninput: function () { if (ctl.value === '') { edit(resetVal); mark(false); } else { var r = edit(function () { return setVal(ctl.value); }); mark(!!(r && r.ok)); } } });
      } else ctl = h('div', { class: 'src', text: 'غير مدعوم' });
      wrap.appendChild(ctl); return wrap;
    }
    function renderIns() {
      var card = selCard(), info = core.cardInspector(card.id); ins.innerHTML = ''; if (!info) return;
      ins.appendChild(h('div', { class: 'bcs-h', text: '🎛️ ' + info.name }));
      var nm = h('input', { type: 'text', 'data-f': 'card-name', maxlength: 40, value: info.name, oninput: function () { if (nm.value.trim()) edit(function () { return core.updateCard(info.id, { name: nm.value.trim() }); }); } });
      var lay = h('select', { 'data-f': 'card-layout', disabled: info.isClassic, onchange: function () { edit(function () { return core.updateCard(info.id, { layout: lay.value }); }, true); } });
      Object.keys(S.CARD_LAYOUTS).forEach(function (l) { if (l !== 'classic' || info.isClassic) lay.appendChild(h('option', { value: l, text: S.CARD_LAYOUTS[l].label })); }); lay.value = info.layout;
      ins.appendChild(h('div', { class: 'bcs-f' }, [h('label', null, ['اسم البطاقة']), nm]));
      ins.appendChild(h('div', { class: 'bcs-f' }, [h('label', null, ['التصميم (يحافظ على مكوناتك)']), lay]));
      ins.appendChild(h('div', { class: 'bcs-h', text: 'المكونات' }));
      info.comps.forEach(function (cp, idx) {
        var body = h('div', { class: 'body', style: 'display:none' });
        cp.fields.forEach(function (f) { body.appendChild(fieldCtl(f, function () { var cd = selCard(), x = cd.comps.filter(function (k) { return k.c === cp.c; })[0]; return x && x.p ? x.p[f.key] : undefined; },
          function (v) { return core.setCardCompProp(info.id, cp.c, f.key, v); }, function () { return core.setCardCompProp(info.id, cp.c, f.key, null); })); });
        var on = h('input', { type: 'checkbox', 'data-comp-on': cp.c, title: 'إظهار/إخفاء', onchange: function () { edit(function () { return core.setCardComp(info.id, cp.c, on.checked); }, true); } }); on.checked = cp.on;
        var gear = h('button', { class: 'bcs-mini', 'data-comp-gear': cp.c, title: 'خصائص المكوّن', text: '⚙', onclick: function () { body.style.display = body.style.display === 'none' ? '' : 'none'; } });
        if (!cp.fields.length) gear.style.visibility = 'hidden';
        ins.appendChild(h('div', { class: 'bcs-comp' + (cp.on ? '' : ' off'), 'data-comp': cp.c }, [h('div', { class: 'hd' }, [on, h('span', { class: 'nm', text: (COMP_ICON[cp.c] || '') + ' ' + cp.label }),
          h('button', { class: 'bcs-mini', 'data-comp-up': cp.c, title: 'أعلى', text: '⬆', disabled: idx === 0, onclick: function () { edit(function () { return core.moveCardComp(info.id, cp.c, -1); }, true); } }),
          h('button', { class: 'bcs-mini', 'data-comp-down': cp.c, title: 'أسفل', text: '⬇', disabled: idx === info.comps.length - 1, onclick: function () { edit(function () { return core.moveCardComp(info.id, cp.c, 1); }, true); } }), gear,
          h('button', { class: 'bcs-mini', 'data-comp-del': cp.c, title: 'إزالة', text: '✕', onclick: function () { edit(function () { return core.removeCardComp(info.id, cp.c); }, true); } })]), body]));
      });
      if (info.available.length) {
        ins.appendChild(h('div', { class: 'bcs-note', text: 'إضافة مكوّن:' }));
        ins.appendChild(h('div', { class: 'bcs-chips' }, info.available.map(function (a) { return h('button', { class: 'bcs-chip', 'data-comp-add': a.c, text: '+ ' + a.label, onclick: function () { edit(function () { return core.addCardComp(info.id, a.c); }, true); } }); })));
      }
      ins.appendChild(h('div', { class: 'bcs-h', text: 'التنسيق' + (device !== 'desktop' ? ' — ' + (device === 'tablet' ? 'التابلت' : 'الموبايل') : '') }));
      var RS = ['bg', 'fg', 'padX', 'padY', 'align', 'radius', 'shadow'], styleBox = h('div', { 'data-r': 'card-style' }); ins.appendChild(styleBox);
      info.style.forEach(function (f) {
        var resp = RS.indexOf(f.key) !== -1, dev = device;
        styleBox.appendChild(fieldCtl(f, function () { var cd = selCard(); if (dev === 'desktop') return cd.p ? cd.p[f.key] : undefined; return cd.r && cd.r[dev] ? cd.r[dev][f.key] : undefined; },
          function (v) { return core.setCardProp(info.id, f.key, v, dev); }, function () { return core.resetCardProp(info.id, f.key, dev); }, { disabled: dev !== 'desktop' && !resp }));
      });
      ins.appendChild(h('div', { class: 'bcs-f line' }, [h('button', { class: 'bcs-btn', 'data-r': 'card-dup', text: '⧉ تكرار البطاقة', onclick: function () { var r = edit(function () { return core.duplicateCard(info.id); }); if (r && r.ok) { selId = r.id; refreshPreview(); renderList(); renderIns(); } } })]));
    }

    function renderAll() { var card = selCard(); selId = card.id; refreshPreview(); renderList(); renderIns(); var st = core.getState(); undo.disabled = !st.canUndo; redo.disabled = !st.canRedo; }
    var unsub = core.subscribe(function (e) {
      if (closed || quiet) { return; }
      if (e.type === 'change' || e.type === 'history') { renderAll(); }
    });
    // أزرار التراجع تتبع الحالة حتى أثناء التعديلات الهادئة
    var unsub2 = core.subscribe(function (e) { if (!closed && e.type === 'history') { var st = core.getState(); undo.disabled = !st.canUndo; redo.disabled = !st.canRedo; } });
    function close() { closed = true; unsub(); unsub2(); if (root.parentNode) root.parentNode.removeChild(root); if (c.onClose) c.onClose(); }
    syncDev(); syncTabs(); renderAll();
    return { close: close, root: root };
  }

  root.BuilderCards = { open: open };
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {}));
