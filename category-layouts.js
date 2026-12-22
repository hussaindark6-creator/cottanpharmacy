/* category-layouts.js — مكتبة تخطيطات «أقسام الصفحة الرئيسية» (شريط الأقسام): سجلّ + مولّد CSS (category-layouts.css عبر gen-category-layouts.cjs).
   كل تخطيط بنية مختلفة فعلاً (شبكة، شريط أقراص، قائمة، بطاقات عريضة، فسيفساء، مجلة…) وليس تلويناً لشبكة واحدة.
   يعمل بخصائص html المعتادة للسجل: data-lk-cats-home (كمبيوتر/تابلت >600px) و data-lk-cats-home-m (جوال ≤600px؛ «same» = مثل الكمبيوتر).
   الخيارات العامة (الشكل، موضع الاسم، العدد، الوصف، الأعمدة، المسافة، النسبة، المرور) تتحكم بها data-lk-cats-* وتعمل مع كل التخطيطات. */
(function (root) {
  'use strict';
  // [id, الاسم, الوصف, أعمدة افتراضية [جوال, كمبيوتر]]
  var LIST = [
    ['circle', 'دوائر', 'صورة دائرية واسم تحتها', [0, 0]],
    ['tile', 'بلاطات', 'مربعات ناعمة', [0, 0]],
    ['photo', 'صور كاملة', 'صورة والاسم فوقها', [0, 0]],
    ['pastel', 'بطاقات ملوّنة', 'خلفيات بألوان ناعمة', [0, 0]],
    ['grid', 'شبكة صور', 'شبكة منتظمة بصور مربعة', [3, 6]],
    ['rail', 'شريط أقراص', 'أقراص صغيرة تُسحب أفقياً', [0, 0]],
    ['list', 'قائمة عمودية', 'صف لكل قسم مع سهم', [1, 2]],
    ['wide', 'بطاقات عريضة', 'مستطيلات عريضة والاسم عليها', [2, 3]],
    ['asym', 'شبكة غير متماثلة', 'بطاقة كبيرة وأخرى صغيرة', [2, 4]],
    ['featured', 'قسم بارز', 'قسم كبير ثم أقسام أصغر', [3, 5]],
    ['editorial', 'تحريري', 'قسمان كبيران ثم صف صغير', [2, 4]],
    ['overlay', 'صور بطبقة', 'صور طولية والاسم داخلها', [2, 4]],
    ['text', 'نصي بسيط', 'روابط نصية بلا صور', [0, 0]],
    ['iconrow', 'أيقونة وصورة', 'بطاقات بصورة وأيقونة صغيرة', [1, 3]],
    ['mosaic', 'فسيفساء', 'قياسات متناوبة بإيقاع ثابت', [2, 4]],
    ['magazine', 'مجلة', 'أعمدة متدرّجة الارتفاع', [2, 3]]
  ];
  var IDS = LIST.map(function (x) { return x[0]; });
  function def(id) { for (var i = 0; i < LIST.length; i++) if (LIST[i][0] === id) return LIST[i]; return null; }

  var I = '.home-cat-circle', IMG = '.home-cat-circle-img', LBL = '.home-cat-circle-lbl';
  var SHADE = 'content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 45%,rgba(0,0,0,.64));pointer-events:none';
  var OVL = 'position:absolute;inset-inline:10px;bottom:9px;max-width:none;color:#fff;text-align:start;white-space:normal;z-index:2;text-shadow:0 1px 6px rgba(0,0,0,.5)';

  // قواعد تخطيط واحد لجهاز واحد: S = محدّد الشريط، N = عدد الأعمدة، G = المسافة
  function rules(id, dv, S, N, G) {
    var cols = 'display:grid;grid-template-columns:repeat(' + N + ',minmax(0,1fr));gap:' + G + ';overflow:visible;justify-content:normal;flex-wrap:nowrap;padding:4px 2px';
    var item = S + ' ' + I + '{width:auto;min-width:0}';
    var fill = S + ' ' + IMG + '{width:100%;height:100%;aspect-ratio:auto}' + S + ' ' + I + '{position:relative;display:block;min-width:0;width:auto}' + S + ' ' + IMG + '::after{' + SHADE + '}' + S + ' ' + LBL + '{' + OVL + '}';
    switch (id) {
      case 'circle': return S + '{display:flex}'; // الأساس: صف دوائر قابل للسحب (قاعدة تثبّت العودة إليه عند اختلاف تخطيط الجهازين)
      case 'tile': return S + ' ' + I + '{width:92px}' + S + ' ' + IMG + '{width:92px;height:92px;border-radius:var(--lk-r-media,16px)}';
      case 'photo': return S + ' ' + I + '{width:112px;position:relative}' + S + ' ' + IMG + '{width:112px;height:144px;border-radius:var(--lk-r-media,16px);position:relative}' + S + ' ' + IMG + ' img{width:100%;height:100%;object-fit:cover}' + S + ' ' + IMG + '::after{' + SHADE + '}' + S + ' ' + LBL + '{position:absolute;bottom:10px;inset-inline:8px;max-width:none;color:#fff;z-index:2;text-shadow:0 1px 6px rgba(0,0,0,.5)}';
      case 'pastel': return S + ' ' + I + '{width:92px}' + S + ' ' + IMG + '{width:92px;height:92px;border-radius:var(--lk-r-media,16px);border:0;box-shadow:none}' +
        [['4n+1', 'var(--accent)', 14], ['4n+2', 'var(--accent-2)', 22], ['4n+3', 'var(--accent)', 26], ['4n+4', 'var(--accent-2)', 34]].map(function (c) { return S + ' ' + I + ':nth-child(' + c[0] + ') ' + IMG + '{background:color-mix(in srgb,' + c[1] + ' ' + c[2] + '%,var(--card,#fff))}'; }).join('');
      case 'grid': return S + '{' + cols + '}' + item + S + ' ' + IMG + '{width:100%;height:auto;aspect-ratio:1/1;border-radius:var(--lk-r-media,18px)}' + S + ' ' + LBL + '{white-space:normal;text-align:center;line-height:1.35}';
      case 'rail': return S + '{display:flex;flex-wrap:nowrap;overflow-x:auto;justify-content:flex-start;gap:8px;padding:4px 2px 6px}' + S + ' ' + I + '{flex-direction:row;width:auto;gap:8px;padding:5px 14px 5px 5px;border:1px solid var(--line);border-radius:999px;background:var(--card,#fff)}' + S + ' ' + IMG + '{width:34px;height:34px;border-radius:50%;box-shadow:none;border:0}' + S + ' ' + LBL + '{font-size:12.5px}';
      case 'list': return S + '{' + cols + ';gap:8px}' + S + ' ' + I + '{display:grid;grid-template-columns:52px minmax(0,1fr) auto;column-gap:12px;align-items:center;width:auto;padding:8px 12px;background:var(--card,#fff);border:1px solid var(--line);border-radius:14px;text-align:start}' + S + ' ' + IMG + '{grid-row:1/span 3;width:52px;height:52px;border-radius:12px}' + S + ' ' + I + '>:not(' + IMG + '){grid-column:2;text-align:start;justify-self:start;max-width:100%}' + S + ' ' + I + '::after{content:"‹";grid-column:3;grid-row:1/span 3;color:var(--text-soft);font-size:22px}' + S + ' ' + LBL + '{white-space:normal;font-size:13px}';
      case 'wide': return S + '{' + cols + '}' + S + ' ' + I + '{position:relative;display:block;width:auto;min-width:0}' + S + ' ' + IMG + '{width:100%;height:auto;aspect-ratio:16/9;border-radius:var(--lk-r-media,16px);position:relative}' + S + ' ' + IMG + '::after{' + SHADE + '}' + S + ' ' + LBL + '{' + OVL + ';font-size:13.5px}';
      case 'asym': return S + '{' + cols + ';grid-auto-rows:' + (dv === 'm' ? '92px' : '116px') + ';grid-auto-flow:dense}' + fill + S + ' ' + IMG + '{border-radius:var(--lk-r-media,16px)}' + S + '>:nth-child(1){grid-column:span 2;grid-row:span 2}' + (dv === 'm' ? S + '>:nth-child(5){grid-column:span 2}' : S + '>:nth-child(4){grid-column:span 2}' + S + '>:nth-child(8){grid-row:span 2}');
      case 'featured': return S + '{' + cols + '}' + S + '>:first-child{grid-column:1/-1;position:relative;display:block;width:auto}' + S + '>:first-child ' + IMG + '{width:100%;height:auto;aspect-ratio:' + (dv === 'm' ? '16/8' : '21/7') + ';border-radius:var(--lk-r-media,18px);position:relative}' + S + '>:first-child ' + IMG + '::after{' + SHADE + '}' + S + '>:first-child ' + LBL + '{' + OVL + ';font-size:17px}' + S + '>:not(:first-child) ' + IMG + '{width:100%;height:auto;aspect-ratio:1/1;border-radius:var(--lk-r-media,14px)}' + S + '>:not(:first-child) ' + LBL + '{white-space:normal;text-align:center;font-size:11.5px}' + S + '>:not(:first-child){width:auto;min-width:0}';
      case 'editorial': return S + '{' + cols + ';gap:calc(' + G + '*1.4)}' + item + S + ' ' + IMG + '{width:100%;height:auto;aspect-ratio:1/1;border-radius:var(--lk-r-media,4px)}' + S + '>:nth-child(-n+2){grid-column:span ' + (dv === 'm' ? 1 : 2) + '}' + S + '>:nth-child(-n+2) ' + IMG + '{aspect-ratio:4/5}' + S + '>:nth-child(-n+2) ' + LBL + '{font-size:15px;font-weight:900}' + S + ' ' + LBL + '{white-space:normal;text-align:start;align-self:flex-start;letter-spacing:.01em}' + S + ' ' + I + '{align-items:stretch}';
      case 'overlay': return S + '{' + cols + '}' + S + ' ' + I + '{position:relative;display:block;width:auto;min-width:0}' + S + ' ' + IMG + '{width:100%;height:auto;aspect-ratio:4/5;border-radius:var(--lk-r-media,16px);position:relative}' + S + ' ' + IMG + '::after{' + SHADE + '}' + S + ' ' + LBL + '{' + OVL + ';font-size:13px}';
      case 'text': return S + '{display:flex;flex-wrap:wrap;justify-content:center;gap:4px 20px;overflow:visible;padding:4px 2px}' + S + ' ' + I + '{flex-direction:row;width:auto;gap:6px;padding:6px 2px;border-bottom:2px solid transparent;transition:border-color .2s}' + S + ' ' + I + ':hover{border-bottom-color:var(--accent);transform:none}' + S + ' ' + IMG + '{display:none}' + S + ' ' + LBL + '{font-size:13.5px;font-weight:800}';
      case 'iconrow': return S + '{' + cols + '}' + S + ' ' + I + '{position:relative;display:flex;flex-direction:row;align-items:center;width:auto;min-width:0;gap:10px;padding:10px;background:var(--card,#fff);border:1px solid var(--line);border-radius:16px;text-align:start}' + S + ' ' + IMG + '{width:46px;height:46px;flex:0 0 auto;border-radius:14px}' + S + ' ' + LBL + '{white-space:normal;text-align:start;font-size:12.5px}' + S + ' .cc-ico{display:flex}';
      case 'mosaic': return S + '{' + cols + ';grid-auto-rows:' + (dv === 'm' ? '96px' : '120px') + ';grid-auto-flow:dense}' + fill + S + ' ' + IMG + '{border-radius:var(--lk-r-media,12px)}' + (dv === 'm' ? S + '>:nth-child(5n+1){grid-column:span 2}' : S + '>:nth-child(6n+1){grid-column:span 2;grid-row:span 2}' + S + '>:nth-child(6n+4){grid-column:span 2}');
      case 'magazine': return S + '{display:block;column-count:' + N + ';column-gap:' + G + ';overflow:visible;padding:4px 2px}' + S + ' ' + I + '{break-inside:avoid;display:flex;margin-bottom:' + G + ';width:auto;align-items:stretch}' + S + ' ' + IMG + '{width:100%;height:auto;border-radius:var(--lk-r-media,14px)}' + S + '>:nth-child(odd) ' + IMG + '{aspect-ratio:4/5}' + S + '>:nth-child(even) ' + IMG + '{aspect-ratio:1/1}' + S + ' ' + LBL + '{white-space:normal;text-align:start;font-size:13px}';
    }
    return '';
  }

  // الخيارات العامة (مستقلة عن التخطيط)
  function optionCss() {
    var o = '';
    [2, 3, 4, 5, 6].forEach(function (n) { o += 'html[data-lk-cats-cols="' + n + '"]{--cc-nd:' + n + '}'; });
    [2, 3].forEach(function (n) { o += 'html[data-lk-cats-cols-m="' + n + '"]{--cc-nm:' + n + '}'; });
    o += 'html[data-lk-cats-gap="s"]{--cc-gap:8px}html[data-lk-cats-gap="l"]{--cc-gap:24px}';
    o += 'html[data-lk-cats-shape="circle"] .home-cat-circle-img{border-radius:50%!important}html[data-lk-cats-shape="rounded"] .home-cat-circle-img{border-radius:18px!important}html[data-lk-cats-shape="square"] .home-cat-circle-img{border-radius:4px!important}html[data-lk-cats-shape="arch"] .home-cat-circle-img{border-radius:999px 999px 14px 14px!important}';
    o += 'html[data-lk-cats-ratio="square"] .home-cat-circle-img{aspect-ratio:1/1!important;height:auto!important}html[data-lk-cats-ratio="portrait"] .home-cat-circle-img{aspect-ratio:4/5!important;height:auto!important}html[data-lk-cats-ratio="wide"] .home-cat-circle-img{aspect-ratio:16/10!important;height:auto!important}';
    o += 'html[data-lk-cats-title="overlay"] .home-cat-circle{position:relative}html[data-lk-cats-title="overlay"] .home-cat-circle-img::after{' + SHADE + '}html[data-lk-cats-title="overlay"] .home-cat-circle-img{position:relative}html[data-lk-cats-title="overlay"] .home-cat-circle-lbl{position:absolute;inset-inline:6px;bottom:8px;max-width:none;color:#fff;z-index:2;white-space:normal;text-shadow:0 1px 6px rgba(0,0,0,.5)}html[data-lk-cats-title="hidden"] .home-cat-circle-lbl{display:none}';
    o += 'html[data-lk-cats-count="on"] .cc-count{display:block}html[data-lk-cats-desc="on"] .cc-desc{display:-webkit-box}';
    o += 'html[data-lk-cats-hover="none"] .home-cat-circle:hover{transform:none}html[data-lk-cats-hover="zoom"] .home-cat-circle:hover{transform:none}html[data-lk-cats-hover="zoom"] .home-cat-circle:hover img{transform:scale(1.08)}html[data-lk-cats-hover="ring"] .home-cat-circle:hover{transform:none}html[data-lk-cats-hover="ring"] .home-cat-circle:hover .home-cat-circle-img{outline:2px solid var(--accent);outline-offset:2px}';
    o += '@media (min-width:601px){html[data-lk-cats-home="hidden"] .home-cat-circles-row{display:none}}@media (max-width:600px){html[data-lk-cats-home-m="hidden"] .home-cat-circles-row,html[data-lk-cats-home="hidden"][data-lk-cats-home-m="same"] .home-cat-circles-row{display:none}}';
    return o;
  }
  var BASE = '.cc-count,.cc-desc{display:none;font-size:10.5px;color:var(--text-soft);text-align:center;line-height:1.4;margin:0}.cc-desc{-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}.cc-ico{display:none;position:absolute;inset-block-start:6px;inset-inline-end:6px;width:20px;height:20px;border-radius:50%;background:var(--accent);align-items:center;justify-content:center;z-index:3}.cc-ico svg{width:12px;height:12px}.home-cat-circle-img img{transition:transform .35s ease}';

  function css() {
    var out = '/* مولَّد آلياً من category-layouts.js بواسطة gen-category-layouts.cjs — لا تعدّليه يدوياً */\n' + BASE + optionCss() + '\n';
    var dvs = [['d', '(min-width:601px)', 1], ['m', '(max-width:600px)', 0]];
    dvs.forEach(function (d) {
      var body = '';
      LIST.forEach(function (l) {
        var n = l[3][d[2]] || 0, N = 'var(--cc-n' + d[0] + ',' + (n || 4) + ')', G = 'var(--cc-gap,' + (l[0] === 'list' ? 8 : 14) + 'px)';
        var sel = d[0] === 'd' ? 'html[data-lk-cats-home="' + l[0] + '"] .home-cat-circles-row' : 'html[data-lk-cats-home-m="' + l[0] + '"] .home-cat-circles-row,html[data-lk-cats-home="' + l[0] + '"][data-lk-cats-home-m="same"] .home-cat-circles-row';
        var rs = sel.split(',').map(function (S) { return rules(l[0], d[0], S, N, G); });
        // نولّد القواعد لكل محدّد على حدة (الجوال له محدّدان)
        body += rs.join('');
      });
      out += '@media ' + d[1] + '{\n' + body + '\n}\n';
    });
    return out;
  }
  root.CategoryLayouts = { LIST: LIST, IDS: IDS, def: def, css: css, rules: rules };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.CategoryLayouts;
})(typeof window !== 'undefined' ? window : globalThis);
