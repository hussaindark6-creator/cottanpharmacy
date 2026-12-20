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
  var EDITOR_CSS = '[data-n]{cursor:pointer}[data-n]:hover{outline:2px dashed rgba(22,163,74,.55);outline-offset:-2px}.is-sel{outline:2px solid #16a34a!important;outline-offset:-2px}' +
    '.is-off{opacity:.35;outline:1px dashed #94a3b8}[data-locked]{cursor:not-allowed}.dn-empty{padding:3rem 1rem;text-align:center;color:#64748b;border:2px dashed #cbd5e1;margin:1rem;border-radius:12px;font:600 14px system-ui}' +
    '.dn-drop-before{box-shadow:0 -3px 0 #16a34a}.dn-drop-after{box-shadow:0 3px 0 #16a34a}.dn-drop-inside{outline:3px solid #16a34a!important;outline-offset:-3px}';
  // ---- استوديو الحركة (مفاتيحها data-mo-* على الصفحة أو على <html> بالمتجر؛ الظهور عند التمرير يلزمه html[data-mo-js] يضعه المتجر فقط) ----
  var MO = ['.dn-tl', '.dn-ben-i', '.dn-ts-i', '.dn-gl-i', '.dn-btn', '.dnc:not([data-hover=lift]):not([data-hover=zoom])'];
  function moSel(attrSel, tail, js) { var pre = js ? 'html[data-mo-js]' : ''; return pre + attrSel + ' ' + tail + ',' + pre + ' ' + attrSel + ' ' + tail; }   // الخاصية على <html> نفسه أو على أي سلف
  var MO_ALL = ':is(' + MO.join(',') + ')';
  var MO_CSS = '[data-mo-speed]{--mo-d:.3s}[data-mo-speed=fast]{--mo-d:.18s}[data-mo-speed=slow]{--mo-d:.6s}' +
    '@media (prefers-reduced-motion:no-preference){' +
    moSel('[data-mo-reveal]', '.dn-s', true) + '{opacity:0;transition:opacity var(--mo-d,.3s) ease,transform var(--mo-d,.3s) ease}' +
    moSel('[data-mo-reveal=rise]', '.dn-s', true) + '{transform:translateY(26px)}' + moSel('[data-mo-reveal=zoom]', '.dn-s', true) + '{transform:scale(.95)}' +
    moSel('[data-mo-reveal]', '.dn-s.is-in', true) + '{opacity:1;transform:none}' +
    moSel('[data-mo-stagger=on]', '.dn-s.is-in :is(.dn-tl,.dn-ben-i,.dn-ts-i,.dn-gl-i,.dnc)', false) + '{animation:dnMoIn var(--mo-d,.3s) ease both;animation-delay:calc(var(--i,0)*70ms)}' +
    '@keyframes dnMoIn{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}}' +
    '@media (hover:hover) and (prefers-reduced-motion:no-preference){' +
    ['lift', 'scale', 'glow'].map(function (k) { return moSel('[data-mo-hover=' + k + ']', MO_ALL, false) + '{transition:transform var(--mo-d,.3s),box-shadow var(--mo-d,.3s)}'; }).join('') +
    moSel('[data-mo-hover=lift]', MO_ALL + ':hover', false) + '{transform:translateY(-4px)}' +
    moSel('[data-mo-hover=scale]', MO_ALL + ':hover', false) + '{transform:scale(1.04)}' +
    moSel('[data-mo-hover=glow]', MO_ALL + ':hover', false) + '{box-shadow:0 0 0 3px color-mix(in srgb,var(--accent,var(--c-primary,#0F766E)) 28%,transparent),0 10px 26px color-mix(in srgb,var(--accent,var(--c-primary,#0F766E)) 32%,transparent)}}' +
    '@media (prefers-reduced-motion:no-preference){' + moSel('[data-mo-micro=on]', ':is(.dn-btn,.dnc-btn,.dnc-wish)', false) + '{transition:transform .12s ease}' + moSel('[data-mo-micro=on]', ':is(.dn-btn,.dnc-btn,.dnc-wish):active', false) + '{transform:scale(.96)}}';
  function motionAttrs(design) {
    var t = design.tokens, o = {}; if (t['motion.level'] === 'off') return o;
    if (t['motion.reveal'] !== 'off') o.reveal = t['motion.reveal']; if (t['motion.hover'] !== 'none') o.hover = t['motion.hover'];
    if (t['motion.speed'] !== 'normal') o.speed = t['motion.speed']; if (t['motion.stagger'] === 'on') o.stagger = 'on'; if (t['motion.micro'] === 'on') o.micro = 'on'; return o;
  }
  function motionAttrStr(design) { var a = motionAttrs(design); return Object.keys(a).map(function (k) { return ' data-mo-' + k + '="' + a[k] + '"'; }).join(''); }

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
    '.dn-ann{text-align:center;font-weight:700;font-size:.88em;background:var(--c-primary);color:#fff}.dn-ann .dn-in{padding:8px 12px;align-items:center;max-width:100%}.dn-ann a{color:inherit;text-decoration:underline;text-underline-offset:3px}' +
    '.dn-sec-t{font-family:var(--f-head);margin:0 0 var(--sp1);font-size:1.4rem}' +
    '.dn-ben-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px;width:100%}.dn-ben-i{display:flex;gap:10px;align-items:center;min-width:0}.dn-ic{display:inline-flex;width:42px;height:42px;border-radius:50%;align-items:center;justify-content:center;background:var(--c-secondary);color:var(--c-primary);flex:none}.dn-ic svg{width:22px;height:22px}.dn-ben-i b{display:block;font-size:.95em}.dn-ben-i small{color:var(--c-muted);display:block}' +
    '.dn-ben-boxed .dn-ben-i{background:var(--c-surface);border:var(--bw) solid var(--c-border);border-radius:var(--radius);padding:12px}.dn-ben-divided .dn-ben-i+.dn-ben-i{border-inline-start:1px solid var(--c-border);padding-inline-start:14px}' +
    '.dn-tl-grid{display:grid;gap:var(--sp1);width:100%;grid-template-columns:repeat(var(--tc-d,4),minmax(0,1fr))}.dn-tl-grid.dn-hascols{grid-template-columns:repeat(var(--cols),minmax(0,1fr))}.dn-tl-circles{grid-template-columns:repeat(auto-fit,minmax(92px,1fr))!important;gap:14px}' +
    '.dn-tl{display:block;color:inherit;text-decoration:none;min-width:0}.dn-tl-img{display:block;overflow:hidden;background:var(--c-secondary)}.dn-tl-img img{width:100%;height:100%;object-fit:cover}.dn-ph-i{display:flex;width:100%;height:100%;align-items:center;justify-content:center;font-weight:800;font-size:1.4em;color:var(--c-muted);min-height:70px}' +
    '.dn-tl-circle{text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px}.dn-tl-circle .dn-tl-img{width:88px;height:88px;border-radius:50%}.dn-tl-circle b{font-size:.88em;font-weight:700}' +
    '.dn-tl-card{display:flex;justify-content:space-between;align-items:stretch;background:var(--c-secondary);border-radius:var(--radius);overflow:hidden;min-height:130px}.dn-tl-card .dn-tl-tx{padding:16px;display:flex;flex-direction:column;gap:6px;justify-content:center;flex:1;min-width:0}.dn-tl-card small{color:var(--c-muted)}.dn-tl-card b{font-family:var(--f-head);font-size:1.15em}.dn-tl-card .dn-tl-img{width:42%;flex:none;border-radius:0;background:transparent}' +
    '.dn-tl-btn{align-self:flex-start;border:1px solid var(--c-text);border-radius:6px;padding:5px 14px;font-size:.8em;font-weight:700;background:transparent}' +
    '.dn-tl-overlay{position:relative;border-radius:var(--radius);overflow:hidden;aspect-ratio:3/4}.dn-tl-overlay .dn-tl-img{position:absolute;inset:0}.dn-tl-overlay .dn-tl-cap{position:absolute;inset-inline:0;inset-block-end:0;padding:34px 12px 12px;background:linear-gradient(transparent,rgba(0,0,0,.65));color:#fff;display:flex;flex-direction:column}.dn-tl-overlay .dn-tl-cap small{opacity:.85}' +
    '.dn-tl-pastel{border-radius:var(--radius);padding:14px;display:flex;flex-direction:column;gap:4px;min-height:150px;position:relative;overflow:hidden}.dn-tl-pastel:nth-child(4n+1){background:#EDE9FE}.dn-tl-pastel:nth-child(4n+2){background:#DBEAFE}.dn-tl-pastel:nth-child(4n+3){background:#DCFCE7}.dn-tl-pastel:nth-child(4n){background:#FFE4E6}' +
    '.dn-tl-pastel .dn-tl-img{position:absolute;inset-inline-end:8px;inset-block-end:8px;width:46%;height:56%;background:transparent}.dn-tl-pastel .dn-tl-img img{object-fit:contain}.dn-tl-pastel b{font-size:1.05em}.dn-tl-pastel small{color:var(--c-muted)}.dn-tl-pastel .dn-tl-btn{border:0;padding:0;margin-top:6px;color:var(--c-primary)}' +
    '.dn-ts-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:var(--sp1);width:100%}.dn-ts-i{margin:0;display:flex;flex-direction:column;gap:8px}.dn-ts-cards .dn-ts-i{background:var(--c-surface);border:var(--bw) solid var(--c-border);border-radius:var(--radius);padding:14px}.dn-ts-i blockquote{margin:0;line-height:1.7}.dn-ts-i figcaption b{display:block}.dn-ts-i figcaption small{color:var(--c-muted)}' +
    '.dn-stars{--r:100%;background:linear-gradient(90deg,#f59e0b var(--r),#d1d5db 0);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;letter-spacing:2px}' +
    '.dn-gl-strip{display:flex;gap:var(--sp1);overflow-x:auto;scrollbar-width:none;width:100%}.dn-gl-strip::-webkit-scrollbar{width:0;height:0}.dn-gl-strip .dn-gl-i{flex:0 0 150px;aspect-ratio:1/1}.dn-gl-mosaic{display:grid;grid-template-columns:repeat(var(--cols,3),minmax(0,1fr));grid-auto-rows:110px;gap:8px;width:100%}.dn-gl-mosaic .dn-gl-i:nth-child(5n+1){grid-row:span 2}.dn-gl-mosaic .dn-gl-i:nth-child(5n+3){grid-column:span 2}' +
    '.dn-gl-i{display:block;border-radius:var(--radius);overflow:hidden;background:var(--c-secondary)}.dn-gl-i img{width:100%;height:100%;object-fit:cover;display:block}' +
    '.dn-bn{border-radius:var(--radius);overflow:hidden;width:100%}.dn-bn-split{display:grid;grid-template-columns:minmax(0,1.1fr) minmax(0,.9fr);background:var(--c-secondary)}.dn-bn-tx{padding:28px 24px;display:flex;flex-direction:column;gap:10px;justify-content:center;align-items:flex-start}.dn-bn-tx h2{margin:0;font-family:var(--f-head);font-size:1.6rem;line-height:1.25}.dn-bn-tx p{margin:0;color:var(--c-muted);line-height:1.7}.dn-bn-img img{width:100%;height:100%;object-fit:cover;display:block;min-height:180px}' +
    '.dn-bn-overlay{position:relative;min-height:240px;display:flex;align-items:flex-end;color:#fff;background:#222}.dn-bn-overlay .dn-bn-img{position:absolute;inset:0}.dn-bn-overlay .dn-bn-img::after{content:"";position:absolute;inset:0;background:linear-gradient(transparent 20%,rgba(0,0,0,.65))}.dn-bn-overlay .dn-bn-tx{position:relative;z-index:1;padding:28px 24px}.dn-bn-overlay .dn-bn-tx p{color:rgba(255,255,255,.9)}' +
    '@media (max-width:600px){.dn-tl-grid{grid-template-columns:repeat(var(--tc-m,2),minmax(0,1fr))}.dn-tl-grid.dn-hascols{grid-template-columns:repeat(var(--cols),minmax(0,1fr))}.dn-bn-split{grid-template-columns:1fr}.dn-gl-mosaic{grid-auto-rows:90px}}' +
    
    '.dn-embed{min-height:0;background:transparent}.dn-dyn .dn-in>h1{margin-bottom:var(--sp1)}' +
    '@media (prefers-reduced-motion:no-preference){.dn-motion .dn-btn{transition:transform .15s,opacity .15s}.dn-motion .dn-btn:hover{transform:translateY(-1px)}}' + MO_CSS;

  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"'`]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[m]; }); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  var ICON_SVG = {
    truck: '<path d="M3 7h11v9H3zM14 10h4l3 3v3h-7"/><circle cx="7.5" cy="17.5" r="1.8"/><circle cx="17.5" cy="17.5" r="1.8"/>', shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M9 12l2 2 4-4"/>',
    refresh: '<path d="M20 11a8 8 0 0 0-14-4M4 5v4h4M4 13a8 8 0 0 0 14 4M20 19v-4h-4"/>', headset: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1"/><rect x="17" y="14" width="4" height="6" rx="1"/><path d="M19 20c0 1.5-2 2-5 2"/>',
    leaf: '<path d="M5 19C5 10 10 5 20 4c0 10-5 15-14 15zM5 19c3-5 6-8 10-10"/>', star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.200 9.500l6.100-.9z"/>',
    gift: '<rect x="3" y="8" width="18" height="5" rx="1"/><path d="M5 13v8h14v-8M12 8v13M12 8S9 8 8 6s1.500-3.500 4 2c2.500-5.500 5-4 4-2s-4 2-4 2z"/>', heart: '<path d="M12 21s-7.500-4.900-10-9.500C.5 7.800 2.700 4 6.500 4 9 4 11 5.500 12 7c1-1.500 3-3 5.500-3 3.800 0 6 3.800 4.500 7.500C19.500 16.100 12 21 12 21z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', percent: '<path d="M19 5L5 19"/><circle cx="7" cy="7" r="2.200"/><circle cx="17" cy="17" r="2.200"/>',
    pill: '<rect x="2.500" y="9" width="19" height="6.500" rx="3.250" transform="rotate(-35 12 12)"/><path d="M9.800 7.800l4.400 4.400" />', drop: '<path d="M12 3s6 6.500 6 11a6 6 0 0 1-12 0c0-4.500 6-11 6-11z"/>'
  };
  function iconSvg(k) { return has(ICON_SVG, k) ? '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICON_SVG[k] + '</svg>' : ''; }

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
    // تخطيط قسم المنتجات لكل جهاز: خصائص data-sl-d/t/m تقرؤها قواعد section-layouts.css (الشبكة الافتراضية تبقى بلا خصائص فيبقى سلوكها الأصلي)
    function slAttrs(node) {
      if (node.t !== 'collection') return '';
      var e = effective(node), s = '';
      [['d', e.desktop], ['t', e.tablet], ['m', e.mobile]].forEach(function (x) { var l = x[1].layout; if (l && l !== 'grid' && S.SECTION_LAYOUTS.indexOf(l) !== -1) s += ' data-sl-' + x[0] + '="' + l + '"'; });
      return s;
    }
    function layoutClass(layout, node, hostGrid) {
      // مع شبكة المتجر الأصلية نترك تخطيطها الافتراضي ما لم يحدد التاجر عدد أعمدة صراحة
      return hostGrid ? (hasCols(node) ? 'dn-grid ' + hostGrid : hostGrid) : 'dn-grid';
    }
    function listWrap(r, node) {
      return '<div class="' + esc(r.cls) + (hasCols(node) ? ' dn-hascols' : '') + '"' + slAttrs(node) + ' style="' + esc(r.style || '') + '">' + r.html + '</div>';
    }
    function productsHtml(node, o) {
      var p = node.p || {}, bind = p.bind || null, layout = node.t === 'collection' ? (p.layout || 'grid') : 'grid';
      var ctx = { editor: !!o.editor, design: o._design };
      if (host.renderProducts && !o.placeholders) {
        var h = host.renderProducts(bind, p.card || 'classic', node, ctx);
        if (h && typeof h === 'object') return listWrap(h, node);                     // قائمة بطاقات v2 {cls, style, html}
        if (typeof h === 'string') return '<div class="' + layoutClass(layout, node, host.gridClass || '') + '"' + slAttrs(node) + '>' + h + '</div>';
      }
      if (!o.editor) return '';
      if (host.renderSample) { var sm = host.renderSample(p.card || 'classic', bind, node, ctx); if (sm && typeof sm === 'object') return listWrap(sm, node); }
      return '<div class="' + layoutClass(layout, node, '') + '"' + slAttrs(node) + '>' + placeholderProducts(bind) + '</div>';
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
        case 'announcement': {
          var at = p.text ? esc(p.text) : '', ag = goAttrs(p.go);
          return '<div class="' + cx(node, 'dn-s dn-ann', o) + '"' + ea + '><div class="dn-in">' + (ag ? '<a' + ag + '>' + at + '</a>' : '<span>' + at + '</span>') + '</div></div>';
        }
        case 'banner': {
          var bv = p.variant === 'overlay' ? 'overlay' : 'split', bimg = p.img ? '<div class="dn-bn-img"><img src="' + esc(p.img) + '" alt="" loading="lazy" decoding="async"></div>' : (bv === 'overlay' ? '<div class="dn-bn-img"></div>' : '');
          var bg = goAttrs(p.go), btn = p.btn ? '<a class="dn-btn dn-btn-solid dn-btn-rounded"' + (bg || ' href="#"') + '>' + esc(p.btn) + '</a>' : '';
          var btx = '<div class="dn-bn-tx">' + (p.title ? '<h2>' + esc(p.title) + '</h2>' : '') + (p.text ? '<p>' + esc(p.text) + '</p>' : '') + btn + '</div>';
          return '<section class="' + cx(node, 'dn-s', o) + '"' + ea + '><div class="dn-in"><div class="dn-bn dn-bn-' + bv + '">' + (bv === 'split' ? btx + bimg : bimg + btx) + '</div></div></section>';
        }
        case 'benefits': {
          var bi = (p.items || []).map(function (it) { return '<div class="dn-ben-i">' + (it.icon ? '<span class="dn-ic">' + iconSvg(it.icon) + '</span>' : '') + '<div>' + (it.title ? '<b>' + esc(it.title) + '</b>' : '') + (it.text ? '<small>' + esc(it.text) + '</small>' : '') + '</div></div>'; }).join('');
          return '<section class="' + cx(node, 'dn-s dn-ben dn-ben-' + (['plain', 'boxed', 'divided'].indexOf(p.style) !== -1 ? p.style : 'plain'), o) + '"' + ea + '><div class="dn-in"><div class="dn-ben-grid">' + bi + '</div></div></section>';
        }
        case 'tiles': {
          var tv = ['circles', 'cards', 'overlay', 'pastel'].indexOf(p.variant) !== -1 ? p.variant : 'circles';
          var td = { circles: [0, 0], cards: [2, 1], overlay: [4, 2], pastel: [4, 2] }[tv];
          var ti = (p.items || []).map(function (it) {
            var g = goAttrs(it.go), tag = g ? 'a' : 'div', im = it.img ? '<span class="dn-tl-img"><img src="' + esc(it.img) + '" alt="" loading="lazy" decoding="async"></span>' : '<span class="dn-tl-img"><span class="dn-ph-i">' + esc(String(it.title || '•').charAt(0)) + '</span></span>';
            var t1 = it.title ? '<b>' + esc(it.title) + '</b>' : '', t2 = it.text ? '<small>' + esc(it.text) + '</small>' : '', tb = it.btn ? '<span class="dn-tl-btn">' + esc(it.btn) + '</span>' : '';
            var inner = tv === 'circles' ? im + t1 : (tv === 'cards' ? '<div class="dn-tl-tx">' + t2 + t1 + tb + '</div>' + im : (tv === 'overlay' ? im + '<span class="dn-tl-cap">' + t1 + t2 + '</span>' : t1 + t2 + tb + im));
            return '<' + tag + ' class="dn-tl dn-tl-' + (tv === 'circles' ? 'circle' : tv) + '"' + g + '>' + inner + '</' + tag + '>';
          }).join('');
          return '<section class="' + cx(node, 'dn-s', o) + '"' + ea + '><div class="dn-in">' + (p.title ? '<h2 class="dn-sec-t">' + esc(p.title) + '</h2>' : '') + '<div class="dn-tl-grid dn-tl-' + tv + 's' + (hasCols(node) ? ' dn-hascols' : '') + '" style="--tc-d:' + td[0] + ';--tc-m:' + td[1] + '">' + ti + '</div></div></section>';
        }
        case 'testimonials': {
          var ts = (p.items || []).map(function (it) {
            var r = Math.max(1, Math.min(5, it.rating || 5));
            return '<figure class="dn-ts-i">' + '<span class="dn-stars" style="--r:' + (r * 20) + '%" aria-label="' + r + ' من 5">★★★★★</span>' + (it.text ? '<blockquote>' + esc(it.text) + '</blockquote>' : '') + '<figcaption>' + (it.name ? '<b>' + esc(it.name) + '</b>' : '') + (it.role ? '<small>' + esc(it.role) + '</small>' : '') + '</figcaption></figure>';
          }).join('');
          return '<section class="' + cx(node, 'dn-s', o) + '"' + ea + '><div class="dn-in">' + (p.title ? '<h2 class="dn-sec-t">' + esc(p.title) + '</h2>' : '') + '<div class="dn-ts-grid dn-ts-' + (p.style === 'plain' ? 'plain' : 'cards') + '">' + ts + '</div></div></section>';
        }
        case 'gallery': {
          var gv = p.variant === 'mosaic' ? 'mosaic' : 'strip';
          var gi = (p.items || []).map(function (it) {
            var g = goAttrs(it.go), tag = g ? 'a' : 'div', im = it.img ? '<img src="' + esc(it.img) + '" alt="' + esc(it.alt || '') + '" loading="lazy" decoding="async">' : '<span class="dn-ph-i">🖼️</span>';
            return '<' + tag + ' class="dn-gl-i"' + g + '>' + im + '</' + tag + '>';
          }).join('');
          return '<section class="' + cx(node, 'dn-s', o) + '"' + ea + '><div class="dn-in">' + (p.title ? '<h2 class="dn-sec-t">' + esc(p.title) + '</h2>' : '') + '<div class="dn-gl-' + gv + '">' + gi + '</div></div></section>';
        }
        case 'block': {
          var inner = (host.renderBlock && !o.placeholders) ? host.renderBlock(p.block, node, { editor: !!o.editor }) : null;
          if (typeof inner !== 'string') inner = o.editor ? '<div class="dn-ph">كتلة الرئيسية: ' + esc((host.blockLabel && host.blockLabel(p.block)) || p.block || '') + '</div>' : '';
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
      var html = '<main class="' + cls + '"' + motionAttrStr(design) + (o.editor ? ' data-n="' + esc(page.id) + '" data-t="page" data-k="page"' : '') + '>' + body + '</main>';
      return { html: html, css: BASE_CSS + tokensCss(design) + (host.extraCss ? host.extraCss(design) : '') + (o.editor && root.SectionLayouts ? root.SectionLayouts.css() : '') + css.join('') + (o.editor ? EDITOR_CSS : '') };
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
        '<style>html,body{margin:0;padding:0}' + (!o.editor && root.SectionLayouts ? root.SectionLayouts.css() : '') + r.css + '</style></head><body>' + r.html + '</body></html>';
    }
    return { renderPage: renderPage, renderEmbed: renderEmbed, motionAttrs: motionAttrs, baseCss: baseCss, renderDocument: renderDocument, tokensCss: tokensCss, esc: esc, BREAKPOINTS: BP };
  }

  var api = { create: createRenderer, esc: esc, BREAKPOINTS: BP };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DesignRenderer = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {}));
