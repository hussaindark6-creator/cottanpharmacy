/* ==========================================================
   design-renderer.js — مُصيِّر تصميم v2 إلى HTML/CSS (يُستخدم في معاينة المحرر وفي واجهة المتجر بنفس الشيفرة).
   ----------------------------------------------------------
   الأمان: لا يُدرَج أي نص غير مُهرَّب، ولا CSS حر. القيم الوحيدة التي تدخل CSS هي ألوان HEX مُتحقَّق منها وأرقام صحيحة وقيم
   مُجدولة من قوائم ثابتة (جداول التحويل أدناه). الروابط: تُبنى من مسارات داخلية أو https/tel فقط (rel=noopener).
   الاستجابة: كل عنصر يُصدر قواعد الديسكتوب ثم الفروق للتابلت (≤900px) ثم الموبايل (≤600px) — نفس تسلسل resolveProps في المخطط.
   الأجزاء الديناميكية (المنتجات/الكتل القديمة) تُرسَم عبر host.renderProducts/renderBlock التي توفرها الواجهة المضيفة؛
   وإلا تظهر عناصر نائبة (بالمحرر فقط).
   ========================================================== */
(function (root) {
  var BP = { tablet: 900, mobile: 600 };
  var T = {
    pad: { '0': '0', s: '.5rem', m: '1rem', l: '2rem', xl: '3rem' },
    gap: { s: '.5rem', m: '1rem', l: '1.5rem' },
    radius: { none: '0', sm: '6px', md: '12px', lg: '20px', pill: '999px' },
    shadow: { none: 'none', soft: '0 2px 10px rgba(0,0,0,.08)', lift: '0 10px 30px rgba(0,0,0,.16)' },
    width: { narrow: '640px', normal: '1100px', wide: '1400px', full: '100%' },
    fs: { s: '.875rem', m: '1rem', l: '1.25rem', xl: '1.75rem' },
    spacer: { xs: '.25rem', s: '.5rem', m: '1rem', l: '2rem', xl: '3rem' },
    align: { start: 'start', center: 'center', end: 'end' },
    scale: { s: '.94rem', m: '1rem', l: '1.1rem' },
    density: { compact: '.75', cozy: '1', airy: '1.35' },
    border: { none: '0', thin: '1px', bold: '2px' }
  };
  var EDITOR_CSS = '[data-n]{cursor:pointer}[data-n]:hover{outline:2px dashed rgba(37,99,235,.55);outline-offset:-2px}.is-sel{outline:2px solid #2563eb!important;outline-offset:-2px}' +
    '.is-off{opacity:.35;outline:1px dashed #94a3b8}[data-locked]{cursor:not-allowed}.dn-empty{padding:3rem 1rem;text-align:center;color:#64748b;border:2px dashed #cbd5e1;margin:1rem;border-radius:12px;font:600 14px system-ui}' +
    '.dn-drop-before{box-shadow:0 -3px 0 #2563eb}.dn-drop-after{box-shadow:0 3px 0 #2563eb}.dn-drop-inside{outline:3px solid #2563eb!important;outline-offset:-3px}';
  var BASE_CSS = '.dn-page{direction:rtl;font-family:var(--f-body);font-size:var(--fs);color:var(--c-text);background:var(--c-bg);min-height:100%;box-sizing:border-box}' +
    '.dn-page *,.dn-page *::before,.dn-page *::after{box-sizing:border-box}.dn-page img{max-width:100%;display:block}' +
    '.dn-s{display:block}.dn-in{display:flex;flex-direction:column;margin-inline:auto;width:100%;max-width:var(--container)}' +
    '.dn-h{font-family:var(--f-head);margin:0;line-height:1.3}h1.dn-h{font-size:2rem}h2.dn-h{font-size:1.5rem}h3.dn-h{font-size:1.25rem}.dn-t{margin:0;line-height:1.8}' +
    '.dn-hr{border:0;border-top:var(--bw) solid var(--c-border);width:100%;margin:0}.dn-sp{width:100%}' +
    '.dn-btn{display:inline-flex;align-items:center;justify-content:center;padding:.65rem 1.4rem;font-weight:700;text-decoration:none;border:var(--bw) solid var(--c-primary);background:var(--c-primary);color:#fff;cursor:pointer;font-family:var(--f-body);max-width:100%}' +
    '.dn-btn-outline{background:transparent;color:var(--c-primary)}.dn-btn-soft{background:var(--c-secondary);color:var(--c-primary);border-color:transparent}.dn-btn-ghost{background:transparent;color:var(--c-primary);border-color:transparent}' +
    '.dn-btn-square{border-radius:0}.dn-btn-rounded{border-radius:10px}.dn-btn-pill{border-radius:999px}' +
    '.dn-sec-head{margin-bottom:var(--sp1)}.dn-sec-head h2{margin:0;font-family:var(--f-head);font-size:1.4rem}.dn-sec-head p{margin:.25rem 0 0;color:var(--c-muted)}' +
    '.dn-grid{display:grid;grid-template-columns:repeat(var(--cols,2),minmax(0,1fr));gap:var(--sp1);width:100%}.dn-list{display:flex;flex-direction:column;gap:var(--sp1);width:100%}.dn-slider{display:flex;gap:var(--sp1);overflow-x:auto;width:100%}.dn-slider>*{flex:0 0 46%}' +
    '.dn-ph{background:var(--c-secondary);color:var(--c-muted);border:1px dashed var(--c-border);border-radius:var(--radius);display:flex;align-items:center;justify-content:center;min-height:120px;padding:1rem;font:600 13px system-ui;text-align:center;width:100%}' +
    '.dn-ph-card{aspect-ratio:3/4;min-height:0}' +
    '.dn-embed{min-height:0;background:transparent}.dn-dyn .dn-in>h1{margin-bottom:var(--sp1)}' +
    '@media (prefers-reduced-motion:no-preference){.dn-motion .dn-btn{transition:transform .15s,opacity .15s}.dn-motion .dn-btn:hover{transform:translateY(-1px)}}';

  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"'`]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[m]; }); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  function createRenderer(S, host) {
    host = host || {};
    var HEX = /^#[0-9A-F]{6}$/;
    var STYLE_KEYS = ['bg', 'fg', 'padY', 'padX', 'gap', 'align', 'width', 'radius', 'shadow', 'fontSize'];

    // ---------- أهداف الأنماط لكل نوع: على الجذر أو على الحاوية الداخلية ----------
    var INNER_KEYS = { width: 1, gap: 1, layout: 1, cols: 1, align: 1 };

    function declFor(k, v) {
      switch (k) {
        case 'bg': return HEX.test(v) ? 'background:' + v : '';
        case 'fg': return HEX.test(v) ? 'color:' + v : '';
        case 'padY': return has(T.pad, v) ? 'padding-top:calc(' + T.pad[v] + ' * var(--sp));padding-bottom:calc(' + T.pad[v] + ' * var(--sp))' : '';
        case 'padX': return has(T.pad, v) ? 'padding-left:calc(' + T.pad[v] + ' * var(--sp));padding-right:calc(' + T.pad[v] + ' * var(--sp))' : '';
        case 'gap': return has(T.gap, v) ? 'gap:calc(' + T.gap[v] + ' * var(--sp))' : '';
        case 'align': return has(T.align, v) ? 'text-align:' + T.align[v] + ';align-items:' + (v === 'center' ? 'center' : (v === 'end' ? 'flex-end' : 'flex-start')) : '';
        case 'width': return has(T.width, v) ? 'max-width:' + T.width[v] : '';
        case 'radius': return has(T.radius, v) ? 'border-radius:' + T.radius[v] : '';
        case 'shadow': return has(T.shadow, v) ? 'box-shadow:' + T.shadow[v] : '';
        case 'fontSize': return has(T.fs, v) ? 'font-size:' + T.fs[v] : '';
        case 'cols': return (typeof v === 'number' && v >= 1 && v <= 6) ? '--cols:' + (v | 0) : '';
        case 'h': return has(T.spacer, v) ? 'height:' + T.spacer[v] : '';
        case 'ratio': return /^\d{1,2}:\d{1,2}$/.test(v) ? 'aspect-ratio:' + v.replace(':', '/') + ';object-fit:cover;width:100%' : '';
        case 'fit': return (v === 'cover' || v === 'contain') ? 'object-fit:' + v : '';
        case 'layout':
          if (v === 'stack') return 'display:flex;flex-direction:column';
          if (v === 'row') return 'display:flex;flex-direction:row;flex-wrap:wrap;align-items:center';
          if (v === 'grid') return 'display:grid;grid-template-columns:repeat(var(--cols,2),minmax(0,1fr))';
          if (v === 'split') return 'display:grid;grid-template-columns:repeat(2,minmax(0,1fr))';
          return '';
      }
      return '';
    }
    // الخصائص الفعلية لكل جهاز بنفس تسلسل المخطط: tablet فوق الأساس، وmobile فوق tablet
    function effective(node) {
      var base = Object.assign({}, node.p || {});
      var r = node.r || {};
      var tab = Object.assign({}, base, r.tablet || {});
      var mob = Object.assign({}, tab, r.mobile || {});
      return { desktop: base, tablet: tab, mobile: mob };
    }
    function targetOf(node, k, type) {
      if (type === 'section' && INNER_KEYS[k]) return 'inner';
      return 'root';
    }
    function nodeCss(node, kind) {
      var cls = '.n-' + node.id, eff = effective(node), css = '';
      function block(props, prev) {
        var root = [], inner = [];
        Object.keys(props).forEach(function (k) {
          if (k === 'hidden') return;
          if (k === 'layout' && node.t === 'collection') return; // layout المجموعة = نمط عرض المنتجات لا تخطيط الحاوية
          if (prev && prev[k] === props[k]) return;
          var d = declFor(k, props[k]); if (!d) return;
          // الصور والمسافات: تُطبَّق على العنصر نفسه. الأقسام: خصائص التخطيط على الحاوية الداخلية
          (targetOf(node, k, kind) === 'inner' ? inner : root).push(d);
        });
        return { root: root.join(';'), inner: inner.join(';') };
      }
      function emit(b, wrapOpen, wrapClose) {
        var s = '';
        if (b.root) s += cls + '{' + b.root + '}';
        if (b.inner) s += cls + '>.dn-in{' + b.inner + '}';
        return s ? wrapOpen + s + wrapClose : '';
      }
      css += emit(block(eff.desktop, null), '', '');
      css += emit(block(eff.tablet, eff.desktop), '@media (max-width:' + BP.tablet + 'px){', '}');
      css += emit(block(eff.mobile, eff.tablet), '@media (max-width:' + BP.mobile + 'px){', '}');
      var hD = eff.desktop.hidden === true, hT = eff.tablet.hidden === true, hM = eff.mobile.hidden === true, none = '{display:none!important}';
      if (hD) css += '@media (min-width:' + (BP.tablet + 1) + 'px){' + cls + none + '}';
      if (hT) css += '@media (min-width:' + (BP.mobile + 1) + 'px) and (max-width:' + BP.tablet + 'px){' + cls + none + '}';
      if (hM) css += '@media (max-width:' + BP.mobile + 'px){' + cls + none + '}';
      return css;
    }

    function tokensCss(design) {
      var t = design.tokens, ff = host.fontFamily || function () { return 'system-ui, sans-serif'; };
      var fam = function (id) { var f = String(ff(id) || 'system-ui, sans-serif'); return /^[A-Za-z0-9 ,'"_-]{1,120}$/.test(f) ? f : 'system-ui, sans-serif'; };
      return '.dn-page{--c-primary:' + t['color.primary'] + ';--c-secondary:' + t['color.secondary'] + ';--c-accent:' + t['color.accent'] + ';--c-bg:' + t['color.bg'] + ';--c-surface:' + t['color.surface'] +
        ';--c-text:' + t['color.text'] + ';--c-muted:' + t['color.muted'] + ';--c-border:' + t['color.border'] + ';--f-head:' + fam(t['font.head']) + ';--f-body:' + fam(t['font.body']) +
        ';--radius:' + T.radius[t['shape.radius']] + ';--shadow:' + T.shadow[t['shape.shadow']] + ';--bw:' + T.border[t['shape.border']] + ';--container:' + T.width[t['space.container']] +
        ';--fs:' + T.scale[t['type.scale']] + ';--sp:' + T.density[t['space.density']] + ';--sp1:calc(1rem * var(--sp))}';
    }

    // ---------- الروابط ----------
    function goAttrs(go) {
      var g = S.cleanGo(go); if (!g) return '';
      if (/^https:\/\//.test(g)) return ' href="' + esc(g) + '" target="_blank" rel="noopener noreferrer"';
      if (/^tel:/.test(g)) return ' href="' + esc(g) + '"';
      return ' href="#" data-go="' + esc(g) + '"';
    }

    // ---------- العقد ----------
    function editorAttrs(node, kind, o) {
      if (!o.editor) return '';
      return ' data-n="' + esc(node.id) + '" data-t="' + esc(node.t) + '" data-k="' + kind + '"' + (node.locked ? ' data-locked="1"' : ' draggable="true"');
    }
    function cx(node, base, o, extra) {
      return base + ' n-' + esc(node.id) + (node.off && o.editor ? ' is-off' : '') + (extra ? ' ' + extra : '');
    }
    function placeholderProducts(bind, n) {
      var h = '', count = Math.max(2, Math.min(4, (bind && bind.limit) || 4));
      for (var i = 0; i < count; i++) h += '<div class="dn-ph dn-ph-card">منتج</div>';
      return h;
    }
    function hasCols(node) { var r = node.r || {}; return (node.p && node.p.cols !== undefined) || (r.tablet && r.tablet.cols !== undefined) || (r.mobile && r.mobile.cols !== undefined); }
    function layoutClass(layout, node, hostGrid) {
      if (layout === 'list') return 'dn-list'; if (layout === 'slider') return 'dn-slider';
      // مع شبكة المتجر الأصلية نترك تخطيطها الافتراضي ما لم يحدد التاجر عدد أعمدة صراحة
      return hostGrid ? (hasCols(node) ? 'dn-grid ' + hostGrid : hostGrid) : 'dn-grid';
    }
    function listWrap(r, node) {
      var p = node.p || {}, extra = '';
      if (node.t === 'collection') { if (p.layout === 'slider') extra = ' dn-slider-x'; else if (p.layout === 'list') extra = ' dn-list-x'; }
      return '<div class="' + esc(r.cls) + (hasCols(node) ? ' dn-hascols' : '') + extra + '" style="' + esc(r.style || '') + '">' + r.html + '</div>';
    }
    function productsHtml(node, o) {
      var p = node.p || {}, bind = p.bind || null, layout = node.t === 'collection' ? (p.layout || 'grid') : 'grid';
      var ctx = { editor: !!o.editor, design: o._design };
      if (host.renderProducts && !o.placeholders) {
        var h = host.renderProducts(bind, p.card || 'classic', node, ctx);
        if (h && typeof h === 'object') return listWrap(h, node);                     // قائمة بطاقات v2 {cls, style, html}
        if (typeof h === 'string') return '<div class="' + layoutClass(layout, node, host.gridClass || '') + '">' + h + '</div>';
      }
      if (!o.editor) return '';
      if (host.renderSample) { var sm = host.renderSample(p.card || 'classic', bind, node, ctx); if (sm && typeof sm === 'object') return listWrap(sm, node); }
      return '<div class="' + layoutClass(layout, node, '') + '">' + placeholderProducts(bind) + '</div>';
    }
    function renderNode(node, o, css) {
      if (node.off && !o.editor) return '';
      var def = S.SECTIONS[node.t] || S.COMPONENTS[node.t]; if (!def) return '';
      var kind = S.SECTIONS[node.t] ? 'section' : 'component', p = node.p || {}, ea = editorAttrs(node, kind, o), c = '';
      css.push(nodeCss(node, kind));
      switch (node.t) {
        case 'heading': { var lv = ['1', '2', '3'].indexOf(p.level) !== -1 ? p.level : '2'; return '<h' + lv + ' class="' + cx(node, 'dn-h', o) + '"' + ea + '>' + esc(p.text) + '</h' + lv + '>'; }
        case 'text': return '<p class="' + cx(node, 'dn-t', o) + '"' + ea + '>' + esc(p.text).replace(/\n/g, '<br>') + '</p>';
        case 'button': {
          var tk = o._tk || {}, st = p.style || tk['btn.style'] || 'solid', sh = p.shape || tk['btn.shape'] || 'rounded';
          if (['solid', 'outline', 'soft', 'ghost'].indexOf(st) === -1) st = 'solid'; if (['square', 'rounded', 'pill'].indexOf(sh) === -1) sh = 'rounded';
          return '<a class="' + cx(node, 'dn-btn dn-btn-' + st + ' dn-btn-' + sh, o) + '"' + ea + goAttrs(p.go) + '>' + esc(p.label) + '</a>';
        }
        case 'image': {
          if (!p.src) return o.editor ? '<div class="' + cx(node, 'dn-ph', o) + '"' + ea + '>🖼️ صورة</div>' : '';
          var img = '<img class="' + cx(node, 'dn-img', o) + '"' + ea + ' src="' + esc(p.src) + '" alt="' + esc(p.alt || '') + '" loading="lazy" decoding="async">';
          return p.go && !o.editor && goAttrs(p.go) ? '<a' + goAttrs(p.go) + '>' + img + '</a>' : img;
        }
        case 'spacer': return '<div class="' + cx(node, 'dn-sp', o) + '"' + ea + '></div>';
        case 'divider': return '<hr class="' + cx(node, 'dn-hr', o) + '"' + ea + '>';
        case 'product-grid': return '<div class="' + cx(node, 'dn-pg', o) + '"' + ea + '>' + productsHtml(node, o) + '</div>';
        case 'content': {
          (node.c || []).forEach(function (k) { c += renderNode(k, o, css); });
          return '<section class="' + cx(node, 'dn-s', o) + '"' + ea + '><div class="dn-in">' + c + '</div></section>';
        }
        case 'collection': {
          var head = (p.title || p.subtitle) ? '<div class="dn-sec-head">' + (p.title ? '<h2>' + esc(p.title) + '</h2>' : '') + (p.subtitle ? '<p>' + esc(p.subtitle) + '</p>' : '') + '</div>' : '';
          return '<section class="' + cx(node, 'dn-s', o) + '"' + ea + '><div class="dn-in">' + head + productsHtml(node, o) + '</div></section>';
        }
        case 'block': {
          var inner = (host.renderBlock && !o.placeholders) ? host.renderBlock(p.block, node, { editor: !!o.editor }) : null;
          if (typeof inner !== 'string') inner = o.editor ? '<div class="dn-ph">كتلة الرئيسية: ' + esc(p.block || '') + '</div>' : '';
          return '<section class="' + cx(node, 'dn-s', o) + '"' + ea + '><div class="dn-in">' + inner + '</div></section>';
        }
      }
      return '';
    }

    // يرسم صفحة واحدة: { html, css }
    function renderPage(design, pageId, o) {
      o = Object.assign({}, o || {}); o._tk = design.tokens; o._design = design;
      var page = null; (design.pages || []).forEach(function (p) { if (p.id === pageId) page = p; });
      if (!page) return { html: '', css: '' };
      var css = [], body = '';
      css.push(nodeCss(page, 'page'));
      if (page.kind === 'dynamic' && !o.skipDynamic) {
        body += '<section class="dn-s dn-dyn"><div class="dn-in"><h1 class="dn-h">' + esc(page.title) + '</h1>' + productsHtml({ id: '__dyn', t: 'product-grid', p: { bind: page.bind, card: 'classic' } }, o) + '</div></section>';
      }
      page.sections.forEach(function (s) { body += renderNode(s, o, css); });
      if (!body && o.editor) body = '<div class="dn-empty">الصفحة فارغة — أضيفي قسماً من القائمة أو اسحبيه إلى هنا</div>';
      var cls = 'dn-page n-' + esc(page.id) + (design.tokens['motion.level'] !== 'off' ? ' dn-motion' : '');
      var html = '<main class="' + cls + '"' + (o.editor ? ' data-n="' + esc(page.id) + '" data-t="page" data-k="page"' : '') + '>' + body + '</main>';
      return { html: html, css: BASE_CSS + tokensCss(design) + (host.extraCss ? host.extraCss(design) : '') + css.join('') + (o.editor ? EDITOR_CSS : '') };
    }
    // يرسم أقسام (عقد) مختارة داخل صفحة المتجر الحالية: html مغلَّف بحاوية مضمّنة، وcss للعقد فقط (القاعدة والهوية عبر baseCss مرة واحدة)
    function renderEmbed(design, nodes, o) {
      o = Object.assign({}, o || {}); o._tk = design.tokens; o._design = design;
      var css = [], body = '';
      (nodes || []).forEach(function (n) { body += renderNode(n, o, css); });
      return { html: body ? '<div class="dn-page dn-embed">' + body + '</div>' : '', css: css.join('') };
    }
    function baseCss(design) { return BASE_CSS + tokensCss(design) + (host.extraCss ? host.extraCss(design) : ''); }
    function renderDocument(design, pageId, o) {
      o = o || {};
      var r = renderPage(design, pageId, o);
      var fonts = (typeof o.fontsUrl === 'string' && /^https:\/\/fonts\.googleapis\.com\//.test(o.fontsUrl)) ? '<link rel="stylesheet" href="' + esc(o.fontsUrl) + '">' : '';
      return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + fonts +
        '<style>html,body{margin:0;padding:0}' + r.css + '</style></head><body>' + r.html + '</body></html>';
    }
    return { renderPage: renderPage, renderEmbed: renderEmbed, baseCss: baseCss, renderDocument: renderDocument, tokensCss: tokensCss, esc: esc, BREAKPOINTS: BP };
  }

  var api = { create: createRenderer, esc: esc, BREAKPOINTS: BP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DesignRenderer = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {}));
