/* section-layouts.js — سجلّ تخطيطات «قسم المنتجات» (كيف تُرتَّب مجموعة المنتجات) المنفصل تماماً عن تصميم البطاقة نفسها.
   مصدر واحد للتعريفات يستعمله: المتجر (CSS مولَّد → section-layouts.css بـ gen-section-layouts.cjs)، ومحرر الأقسام (صور مصغّرة)، والمخطط (قائمة القيم المسموحة).
   كل تخطيط يُطبَّق بخصائص على حاوية الشبكة (أياً كان نوع البطاقة داخلها):
     data-sl-d (كمبيوتر >900px) · data-sl-t (تابلت 601–900) · data-sl-m (جوال ≤600) — فيمكن لكل جهاز تخطيطه الخاص.
   الأعمدة: --cols (من المخطط v2) أو --sl-cm/--sl-ct/--sl-cd (من data-cm/data-cd بالكتل القديمة) أو الافتراضي لكل تخطيط. المسافة: --sl-gap. */
(function (root) {
  'use strict';
  var BP = { t: 900, m: 600 };
  // [id, الاسم, الوصف, أعمدة افتراضية [جوال, تابلت, كمبيوتر]]
  var LIST = [
    ['grid', 'شبكة', 'بطاقات متساوية', [2, 3, 4]],
    ['slider', 'شريط أفقي', 'يُسحب جانبياً', [2.2, 3.2, 4.2]],
    ['multirow', 'شريط بصفّين', 'صفّان يُسحبان معاً', [2.2, 3.2, 4.2]],
    ['list', 'قائمة', 'صورة بجانب التفاصيل', [1, 1, 2]],
    ['compact', 'مضغوط', 'بطاقات صغيرة كثيرة', [3, 4, 6]],
    ['bento', 'Bento', 'بطاقة كبيرة وأخرى صغيرة', [2, 3, 4]],
    ['masonry', 'Masonry', 'ارتفاعات متفاوتة', [2, 3, 4]],
    ['showcase', 'بارز', 'منتج رئيسي ثم شبكة', [2, 3, 4]],
    ['editorial', 'تحريري', 'بطاقتان كبيرتان ثم صفّ صغير', [2, 4, 4]],
    ['asymmetric', 'غير متماثل', 'أعمدة متدرّجة الارتفاع', [2, 3, 4]],
    ['sidefeat', 'بارز جانبي', 'منتج طويل بجانب شبكة', [2, 3, 3]],
    ['mosaic', 'فسيفساء', 'مقاسات متناوبة بإيقاع ثابت', [2, 4, 4]],
    ['large', 'عرض كبير', 'بطاقات كبيرة بصورة واسعة', [1, 2, 2]],
    ['circles', 'شريط دائري ملوّن', 'صور دائرية داخل شريط بلون المتجر', [2, 3, 4]]
  ];
  var IDS = LIST.map(function (x) { return x[0]; });
  var DEV = [['m', 'max-width:' + BP.m + 'px', 'm'], ['t', 'min-width:' + (BP.m + 1) + 'px) and (max-width:' + BP.t + 'px', 't'], ['d', 'min-width:' + (BP.t + 1) + 'px', 'd']];
  function def(id) { for (var i = 0; i < LIST.length; i++) if (LIST[i][0] === id) return LIST[i]; return null; }

  // قواعد تخطيط واحد لجهاز واحد. S = المحدّد، N = تعبير عدد الأعمدة، G = المسافة.
  function rules(id, dv, S, N, G) {
    var cardList = S + '>.product-card';
    var gridCols = 'display:grid;grid-template-columns:repeat(' + N + ',minmax(0,1fr));gap:' + G;
    switch (id) {
      case 'grid': return S + '{' + gridCols + '}';
      case 'slider': return S + '{display:flex;overflow-x:auto;gap:' + G + ';scroll-snap-type:x proximity;scrollbar-width:none;padding-bottom:6px;-webkit-overflow-scrolling:touch}' + S + '::-webkit-scrollbar{display:none}' + S + '>*{flex:0 0 calc((100% - ' + G + '*(' + N + ' - 1))/' + N + ');scroll-snap-align:start}';
      case 'multirow': return S + '{display:grid;grid-template-rows:repeat(2,auto);grid-auto-flow:column;grid-auto-columns:calc((100% - ' + G + '*(' + N + ' - 1))/' + N + ');gap:' + G + ';overflow-x:auto;scroll-snap-type:x proximity;scrollbar-width:none;padding-bottom:6px;-webkit-overflow-scrolling:touch}' + S + '::-webkit-scrollbar{display:none}' + S + '>*{scroll-snap-align:start}';
      case 'list': return S + '{' + gridCols + '}' + cardList + '{display:grid;grid-template-columns:112px minmax(0,1fr);grid-template-areas:none;column-gap:12px;row-gap:2px;align-items:center;text-align:start;padding:10px}' + cardList + '>*{grid-area:auto;grid-column:2;margin-inline:0}' + cardList + '>.product-thumb{grid-column:1;grid-row:1/span 6;aspect-ratio:1/1}' + cardList + '>.wish-btn,' + cardList + '>.discount-badge,' + cardList + '>[class^="badge-"]{grid-column:auto}';
      case 'compact': return S + '{' + gridCols + '}' + S + ' .p-size,' + S + ' .p-meta{display:none}' + S + ' .p-name{font-size:11.5px}' + cardList + '{padding:6px}' + S + ' .p-foot{flex-direction:column;align-items:flex-start;gap:6px}' + S + ' .p-price{font-size:12.5px}' + S + ' .p-oldprice{font-size:10px}';
      case 'bento': return S + '{' + gridCols + ';grid-auto-flow:dense}' + S + '>:nth-child(5n+1){grid-column:span 2' + (dv === 'm' ? '' : ';grid-row:span 2') + '}' + S + '>:nth-child(5n+1) .product-thumb{aspect-ratio:16/10}';
      case 'masonry': return S + '{display:block;column-count:' + N + ';column-gap:' + G + '}' + S + '>*{break-inside:avoid;margin-bottom:' + G + ';display:block}' + S + '>:nth-child(odd) .product-thumb{aspect-ratio:4/5}' + S + '>:nth-child(even) .product-thumb{aspect-ratio:1/1}';
      case 'showcase': return S + '{' + gridCols + '}' + S + '>:first-child{grid-column:1/-1}' + S + '>:first-child .product-thumb{aspect-ratio:' + (dv === 'd' ? '21/9' : '16/9') + '}';
      case 'editorial': return S + '{' + gridCols + ';gap:calc(' + G + '*1.6)}' + (dv === 'm' ? S + '>:nth-child(3n+1){grid-column:span 2}' : S + '>:nth-child(6n+1),' + S + '>:nth-child(6n+2){grid-column:span 2}') + S + '>:nth-child(' + (dv === 'm' ? '3n+1' : '6n+1') + ') .product-thumb' + (dv === 'm' ? '' : ',' + S + '>:nth-child(6n+2) .product-thumb') + '{aspect-ratio:16/10}';
      case 'asymmetric': return S + '{' + gridCols + ';align-items:start}' + S + '>:nth-child(even){margin-top:clamp(14px,3vw,34px)}';
      case 'sidefeat': return S + '{display:grid;grid-template-columns:' + (dv === 'm' ? 'repeat(2,minmax(0,1fr))' : 'minmax(0,1.5fr) repeat(2,minmax(0,1fr))') + ';grid-auto-flow:row dense;gap:' + G + '}' + S + '>:first-child{grid-row:span 2}' + S + '>:first-child .product-thumb{aspect-ratio:3/4}';
      case 'mosaic': return S + '{' + gridCols + ';grid-auto-flow:dense}' + (dv === 'm' ? S + '>:nth-child(5n+1){grid-column:span 2}' : S + '>:nth-child(6n+1),' + S + '>:nth-child(6n+6){grid-column:span 2}');
      case 'circles': return S + '{display:flex;overflow-x:auto;gap:' + G + ';padding:14px;border-radius:22px;scroll-snap-type:x proximity;scrollbar-width:none;background:color-mix(in srgb,var(--dnc-accent,var(--primary,#5d7f68)) 18%,transparent)}' + S + '>*{flex:0 0 calc((100% - ' + G + '*(' + N + ' - 1))/' + N + ');scroll-snap-align:start;background:transparent!important;box-shadow:none!important;border:0!important;text-align:center}' + S + ' :is(.dnc-stage,.product-thumb){background:transparent!important;box-shadow:none!important}' + S + ' :is(.dnc-stage,.product-thumb) img{border-radius:50%!important;aspect-ratio:1/1;object-fit:contain;background:#fff}';
      case 'large': return S + '{' + gridCols + ';gap:calc(' + G + '*1.8)}' + S + ' .product-thumb{aspect-ratio:4/3}' + S + ' .p-name{font-size:1.05em}';
    }
    return '';
  }

  // الأعمدة/المسافة/نسبة الصورة من خصائص الكتل (data-cm / data-cd / data-gap / data-ratio): متغيرات تقرؤها القواعد أعلاه
  function varsCss() {
    var o = '';
    [1, 2, 3].forEach(function (n) { o += 'html [data-cm="' + n + '"]{--sl-cm:' + n + '}'; });
    [2, 3, 4, 5, 6].forEach(function (n) { o += 'html [data-cd="' + n + '"]{--sl-cd:' + n + '}'; });
    o += 'html [data-gap="s"]{--sl-gap:8px}html [data-gap="m"]{--sl-gap:14px}html [data-gap="l"]{--sl-gap:24px}';
    o += 'html [data-ratio="square"] .product-thumb{aspect-ratio:1/1}html [data-ratio="portrait"] .product-thumb{aspect-ratio:4/5}html [data-ratio="wide"] .product-thumb{aspect-ratio:16/11}';
    // الشبكة الأصلية (بلا تخطيط خاص): أعمدة الجوال/الكمبيوتر والمسافة لكل قسم — تعمل على شبكة المتجر وعلى بطاقات v2 معاً
    o += '@media (max-width:' + BP.m + 'px){';
    [1, 2, 3].forEach(function (n) { o += 'html:root :is(.product-grid,.dnc-host)[data-cm="' + n + '"]:not([data-sl-m]){grid-template-columns:repeat(' + n + ',minmax(0,1fr))}'; });
    o += '}@media (min-width:' + (BP.t + 1) + 'px){';
    [2, 3, 4, 5, 6].forEach(function (n) { o += 'html:root :is(.product-grid,.dnc-host)[data-cd="' + n + '"]:not([data-sl-d]){grid-template-columns:repeat(' + n + ',minmax(0,1fr))}'; });
    o += '}';
    [['s', 8], ['m', 14], ['l', 24]].forEach(function (g) { o += 'html:root :is(.product-grid,.dnc-host)[data-gap="' + g[0] + '"]:not([data-sl-d]):not([data-sl-m]){gap:' + g[1] + 'px}'; });
    // تابلت يتبع الكمبيوتر إن حدّد التاجر أعمدة له (أقل من 4 فتبقى حدود معقولة)
    o += '@media (min-width:' + (BP.m + 1) + 'px) and (max-width:' + BP.t + 'px){html [data-cd]{--sl-ct:min(var(--sl-cd),4)}}';
    return o;
  }

  function css() {
    var out = '/* مولَّد آلياً من section-layouts.js بواسطة gen-section-layouts.cjs — لا تعدّليه يدوياً */\n' + varsCss() + '\n';
    DEV.forEach(function (d) {
      var dv = d[0], dc = dv === 'm' ? 0 : (dv === 't' ? 1 : 2), body = '';
      LIST.forEach(function (l) {
        var S = 'html:root:root [data-sl-' + dv + '="' + l[0] + '"]', N = 'var(--cols,var(--sl-c' + dv + ',' + l[3][dc] + '))';
        var G = 'var(--sl-gap,' + (l[0] === 'compact' ? 8 : 12) + 'px)';
        // --sl-n: عدد الأعمدة الفعلي ليُستعمل بالشريط (قيم كسرية للإيحاء بالمتابعة)
        body += S + '{--sl-n:' + N + '}' + S + '>*{min-width:0}' + rules(l[0], dv, S, '(var(--sl-n))', G).replace(/\(var\(--sl-n\)\)/g, 'var(--sl-n)') + '\n';
      });
      out += '@media (' + d[1] + '){\n' + body + '}\n';
    });
    return out;
  }

  // صور مصغّرة SVG لمحرر الأقسام (مستطيلات توضح الإيقاع البصري لكل تخطيط)
  function thumb(id) {
    var A = 'var(--accent,#0f6b3a)', G = '#cfd8d3', B = '#e7ecea';
    var r = function (x, y, w, h, c) { return '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" rx="3" fill="' + (c || G) + '"/>'; };
    var b = '';
    switch (id) {
      case 'grid': b = r(4, 4, 26, 30) + r(34, 4, 26, 30) + r(64, 4, 26, 30) + r(94, 4, 22, 30) + r(4, 38, 26, 26, B) + r(34, 38, 26, 26, B) + r(64, 38, 26, 26, B); break;
      case 'slider': b = r(4, 8, 40, 48) + r(48, 8, 40, 48) + r(92, 8, 40, 48, B) + r(40, 62, 14, 4, A) + r(58, 62, 6, 4, G); break;
      case 'multirow': b = r(4, 4, 34, 26) + r(42, 4, 34, 26) + r(80, 4, 34, 26, B) + r(4, 34, 34, 26) + r(42, 34, 34, 26) + r(80, 34, 34, 26, B) + r(40, 63, 14, 4, A); break;
      case 'list': b = r(4, 4, 112, 18, B) + r(8, 7, 18, 12) + r(30, 9, 40, 4, A) + r(4, 26, 112, 18, B) + r(8, 29, 18, 12) + r(30, 31, 40, 4, A) + r(4, 48, 112, 18, B) + r(8, 51, 18, 12) + r(30, 53, 40, 4, A); break;
      case 'compact': b = [4, 28, 52, 76, 100].map(function (x) { return r(x, 4, 18, 20) + r(x, 28, 18, 20, B) + r(x, 52, 18, 14); }).join(''); break;
      case 'bento': b = r(4, 4, 54, 62, A) + r(62, 4, 26, 30) + r(92, 4, 24, 30) + r(62, 38, 26, 28, B) + r(92, 38, 24, 28, B); break;
      case 'masonry': b = r(4, 4, 36, 38) + r(4, 46, 36, 20, B) + r(44, 4, 36, 22, B) + r(44, 30, 36, 36) + r(84, 4, 32, 32) + r(84, 40, 32, 26, B); break;
      case 'showcase': b = r(4, 4, 112, 28, A) + r(4, 36, 26, 30) + r(34, 36, 26, 30) + r(64, 36, 26, 30) + r(94, 36, 22, 30); break;
      case 'editorial': b = r(4, 4, 54, 34, A) + r(62, 4, 54, 34, A) + r(4, 42, 26, 24) + r(34, 42, 26, 24, B) + r(64, 42, 26, 24) + r(94, 42, 22, 24, B); break;
      case 'asymmetric': b = r(4, 4, 34, 28) + r(4, 36, 34, 28, B) + r(42, 14, 34, 28, B) + r(42, 46, 34, 20) + r(80, 4, 34, 28) + r(80, 36, 34, 28, B); break;
      case 'sidefeat': b = r(4, 4, 52, 62, A) + r(60, 4, 26, 30) + r(90, 4, 26, 30) + r(60, 38, 26, 28, B) + r(90, 38, 26, 28, B); break;
      case 'mosaic': b = r(4, 4, 56, 30, A) + r(64, 4, 24, 30) + r(92, 4, 24, 30, B) + r(4, 38, 24, 28, B) + r(32, 38, 24, 28) + r(60, 38, 56, 28, A); break;
      case 'circles': b = r(2, 6, 116, 58, G) + r(10, 14, 28, 28, B) + r(46, 14, 28, 28, B) + r(82, 14, 28, 28, B) + r(14, 50, 20, 4, A) + r(50, 50, 20, 4, A) + r(86, 50, 20, 4, A); break;
      case 'large': b = r(4, 4, 54, 44, A) + r(62, 4, 54, 44, A) + r(4, 52, 40, 4, G) + r(62, 52, 40, 4, G) + r(4, 60, 20, 4, B) + r(62, 60, 20, 4, B); break;
    }
    return '<svg viewBox="0 0 120 70" class="stk-thumb" aria-hidden="true">' + b + '</svg>';
  }

  var api = { LIST: LIST, IDS: IDS, DEV: DEV, def: def, css: css, thumb: thumb, rules: rules, BP: BP,
    label: function (id) { var d = def(id); return d ? d[1] : id; } };
  root.SectionLayouts = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
