/* header-layouts.js — مكتبة تخطيطات الترويسة (الهيدر): سجلّ + مولّد CSS (header-layouts.css عبر gen-header-layouts.cjs).
   كل تخطيط ترتيب مختلف فعلاً للعناصر (الشعار، البحث، التنقل، السلة، القائمة، شريط الإعلان) على شبكة CSS، وليس تلويناً.
   تعمل الشبكة على نفس DOM الموجود (header > .wrap > .nav …) بجعل الأغلفة display:contents؛ ويحسب header-fit.js حدود حاوية الصفحة
   (--hd-s / --hd-e) لتتطابق أطراف الترويسة مع أطراف المحتوى بكل عرض.
   الخصائص: data-lk-header (كمبيوتر ≥768) · data-lk-header-m (جوال <768؛ same = مثل الكمبيوتر) · data-lk-header-actions=swap (تبديل السلة/القائمة)
            · data-lk-header-announce-pos=top|bottom (موضع شريط الإعلان؛ auto = حسب التخطيط). */
(function (root) {
  'use strict';
  // [id, الاسم, الوصف]
  var LIST = [
    ['classic', 'كلاسيكي', 'شعار بالمنتصف، خلفية البطاقة'],
    ['bar', 'شريط ملوّن', 'شريط بلون المتجر'],
    ['pill', 'كبسولة', 'شريط عائم دائري'],
    ['minimal', 'بسيط', 'بلا خلفية ولا حدود'],
    ['split', 'شعار وبحث', 'الشعار والبحث والأزرار بسطر واحد'],
    ['searchfirst', 'البحث أولاً', 'بحث كبير بارز (يعلو على الجوال)'],
    ['twolevel', 'طابقان', 'إعلان، شعار كبير، تنقل، ثم بحث'],
    ['compact', 'مضغوط', 'سطر واحد نحيف بلا تنقل'],
    ['glass', 'زجاجي', 'شفاف ثابت بتمويه'],
    ['inline', 'تنقل بالسطر', 'روابط التنقل بجانب الشعار'],
    ['sidebar', 'شريط جانبي', 'قائمة عمودية ثابتة بالكمبيوتر'],
    ['duo', 'دائرتان مدمجتان', 'أزرار دائرية تطفو فوق البنر']
  ];
  var IDS = LIST.map(function (x) { return x[0]; });
  var GRID = ['split', 'searchfirst', 'twolevel', 'compact', 'glass', 'inline', 'sidebar'];
  // الأعمدة الطرفية تطرح فراغ الأعمدة (10px) ليبقى طرف العنصر على حدّ المحتوى تماماً
  var S = 'max(0px,calc(var(--hd-s,16px) - 10px))', E = 'max(0px,calc(var(--hd-e,16px) - 10px))';
  // مواصفات الشبكة: cols (أعمدة)، rows (صفوف المناطق؛ 'an' = شريط الإعلان)، an = موضع الإعلان الافتراضي
  var SPEC = {
    split: { d: { cols: [S, 'auto', 'minmax(0,1fr)', 'auto', 'auto', E], rows: ['. lg sr ct mn .', '. tb tb tb tb .'], an: 'bottom' }, m: { cols: [S, 'minmax(0,1fr)', 'auto', 'auto', E], rows: ['. lg ct mn .', '. sr sr sr .', '. tb tb tb .'], an: 'bottom' } },
    searchfirst: { d: { cols: [S, 'auto', 'minmax(0,1fr)', 'auto', 'auto', E], rows: ['. lg sr ct mn .', '. tb tb tb tb .'], an: 'bottom' }, m: { cols: [S, 'minmax(0,1fr)', 'auto', 'auto', E], rows: ['. sr sr sr .', '. lg ct mn .', '. tb tb tb .'], an: 'bottom' } },
    twolevel: { d: { cols: [S, 'minmax(0,1fr)', 'minmax(0,560px)', 'minmax(0,1fr)', E], rows: ['. mn lg ct .', '. tb tb tb .', '. . sr . .'], an: 'top' }, m: { cols: [S, 'auto', 'minmax(0,1fr)', 'auto', E], rows: ['. mn lg ct .', '. tb tb tb .', '. sr sr sr .'], an: 'top' } },
    compact: { d: { cols: [S, 'auto', 'minmax(0,1fr)', 'auto', 'auto', E], rows: ['. lg sr ct mn .'], an: 'bottom' }, m: { cols: [S, 'auto', 'minmax(0,1fr)', 'auto', 'auto', E], rows: ['. lg sr ct mn .'], an: 'bottom' } },
    glass: { d: { cols: [S, 'auto', 'minmax(0,1fr)', 'auto', 'auto', E], rows: ['. lg . ct mn .', '. sr sr sr sr .', '. tb tb tb tb .'], an: 'bottom' }, m: { cols: [S, 'minmax(0,1fr)', 'auto', 'auto', E], rows: ['. lg ct mn .', '. sr sr sr .', '. tb tb tb .'], an: 'bottom' } },
    inline: { d: { cols: [S, 'auto', 'minmax(0,1fr)', 'auto', 'auto', E], rows: ['. lg tb ct mn .', '. sr sr sr sr .'], an: 'bottom' }, m: { cols: [S, 'minmax(0,1fr)', 'auto', 'auto', E], rows: ['. lg ct mn .', '. tb tb tb .', '. sr sr sr .'], an: 'bottom' } }
  };
  SPEC.sidebar = { d: SPEC.split.d, m: SPEC.split.m };

  function areas(sp, ap, swap) {
    var rows = sp.rows.slice(), n = sp.cols.length, an = ap === 'auto' ? sp.an : ap, bar = []; for (var i = 0; i < n; i++) bar.push('an');
    if (an === 'top') rows.unshift(bar.join(' ')); else rows.push(bar.join(' '));
    var out = rows.map(function (r) { return swap ? r.replace(/\bct\b/g, '@').replace(/\bmn\b/g, 'ct').replace(/@/g, 'mn') : r; });
    return 'grid-template-areas:' + out.map(function (r) { return '"' + r + '"'; }).join(' ') + ';grid-template-columns:' + sp.cols.join(' ');
  }
  // محدّدات المتغيّرات: لكل (جهاز، تخطيط، موضع إعلان، تبديل)
  function sel(id, dv, ap, swap) {
    var v = (ap === 'auto' ? '' : '[data-lk-header-announce-pos="' + ap + '"]') + (swap ? '[data-lk-header-actions="swap"]' : '');
    if (dv === 'd') return 'html[data-lk-header="' + id + '"]' + v + ' header';
    return 'html[data-lk-header-m="' + id + '"]' + v + ' header,html[data-lk-header="' + id + '"][data-lk-header-m="same"]' + v + ' header';
  }
  function css() {
    var out = '/* مولَّد آلياً من header-layouts.js بواسطة gen-header-layouts.cjs — لا تعدّليه يدوياً */\n';
    var base = {};
    [['d', '(min-width:768px)'], ['m', '(max-width:767px)']].forEach(function (D) {
      var dv = D[0], body = '';
      // —— الجلود القديمة (ألوان فقط) لكل جهاز ——
      var skins = {
        classic: function (S) { return S + '{}'; }, // الأساس: يثبّت العودة إليه عند اختلاف ترويسة الجهازين
        bar: function (S) { return S + '{background:var(--accent);border-bottom:0}' + S + ' .logo-text{color:var(--on-accent)}' + S + ' .icon-btn{background:rgba(255,255,255,.18);color:var(--on-accent)}' + S + ' .wrap{background-color:transparent!important}' + S + ' .wrap.search-wrap{background-color:var(--paper)!important}'; },
        pill: function (S) { return S + '{background:transparent;border-bottom:0}' + S + ' .wrap>.nav{background:var(--card,#fff);border:1px solid var(--line);border-radius:999px;margin-top:10px;padding:7px 12px;box-shadow:0 10px 26px rgba(0,0,0,.08)}' + S + ' .wrap:not(.search-wrap){background-color:transparent!important}'; },
        duo: function (S) { var H = S.replace(/ header$/, ''); return S + '{background:transparent;border-bottom:0;box-shadow:none;position:relative;z-index:20}' + S + ' .icon-btn{background:var(--card,#fff);border-radius:50%;width:44px;height:44px;box-shadow:0 6px 18px rgba(0,0,0,.14)}' + S + ' .wrap:not(.search-wrap){background-color:transparent!important}' + S + ' :is(.ds-tabs,.search-wrap){display:none!important}' + H + ' body:has(#view-home.active .hero-wrap) header{margin-bottom:-76px}' + H + ' body:has(#view-home.active .hero-wrap) .hero-wrap{padding-top:0;margin-top:0}'; },
        minimal: function (S) { return S + '{background:transparent;border-bottom:0}' + S + ' .icon-btn{background:transparent}' + S + ' .wrap:not(.search-wrap){background-color:transparent!important}'; }
      };
      Object.keys(skins).forEach(function (id) {
        var parts = sel(id, dv, 'auto', 0).split(',');
        parts.forEach(function (p) { body += skins[id](p); });
      });
      // —— تخطيطات الشبكة ——
      GRID.forEach(function (id) {
        var sp = SPEC[id][dv];
        [['auto', 0], ['top', 0], ['bottom', 0], ['auto', 1], ['top', 1], ['bottom', 1]].forEach(function (v) {
          var ap = v[0], swap = v[1];
          sel(id, dv, ap, swap).split(',').forEach(function (S) {
            if (ap === 'auto' && !swap) {
              body += S + '{display:grid;align-items:center;column-gap:10px;row-gap:8px;padding-block:10px;' + areas(sp, ap, swap) + '}' +
                S + ' .wrap,' + S + ' .nav,' + S + ' .search-wrap{display:contents}' +
                S + ' .nav .logo-block{position:static;transform:none;inset:auto;max-width:none;grid-area:lg;justify-self:start;min-width:0}' +
                S + ' .nav>.icon-btn:not(.icon-btn-menu){grid-area:ct}' + S + ' .nav>.icon-btn-menu{grid-area:mn}' +
                S + ' .ds-tabs{grid-area:tb;min-width:0}' + S + ' .announcement-bar{grid-area:an;align-self:stretch}' + S + ' .search-bar{grid-area:sr;min-width:0}';
            } else body += S + '{' + areas(sp, ap, swap) + '}';
          });
        });
      });
      // —— خصائص كل تخطيط ——
      var T = function (id) { return sel(id, dv, 'auto', 0).split(','); };
      var each = function (id, fn) { return T(id).map(fn).join(''); };
      body += each('split', function (S) { return S + ' .search-bar{max-width:none}'; });
      body += each('searchfirst', function (S) { return S + ' .search-bar{padding:' + (dv === 'm' ? '13px 18px' : '14px 22px') + ';border:2px solid var(--accent);border-radius:16px;box-shadow:0 10px 30px color-mix(in srgb,var(--accent) 18%,transparent)}' + S + ' .nav .logo-block{transform:none}'; });
      body += each('twolevel', function (S) { return S + ' .nav .logo-block{justify-self:center;font-size:1.25em}' + S + ' .ds-tabs{justify-content:center;border-block:1px solid var(--line);padding-block:6px;margin-block:2px}' + S + ' .nav>.icon-btn:not(.icon-btn-menu){justify-self:end}' + S + ' .nav>.icon-btn-menu{justify-self:start}' + S + ' .search-bar{border-radius:12px}'; });
      body += each('compact', function (S) { return S + '{padding-block:6px;row-gap:0}' + S + ' .ds-tabs{display:none!important}' + S + ' .icon-btn{width:36px;height:36px}' + S + ' .search-bar{padding:6px 12px;border-radius:999px}' + S + ' .search-bar input{min-width:0;font-size:12.5px}' + S + ' .nav .logo-text{font-size:16px;white-space:nowrap}' + S + ' .announcement-bar{padding:3px 8px;font-size:11px}'; });
      body += each('glass', function (S) { return S + '{position:sticky;top:0;background:color-mix(in srgb,var(--paper) 68%,transparent);-webkit-backdrop-filter:blur(16px) saturate(1.4);backdrop-filter:blur(16px) saturate(1.4);border-bottom:1px solid color-mix(in srgb,var(--line) 60%,transparent)}' + S + ' .icon-btn{background:color-mix(in srgb,var(--card) 70%,transparent)}' + S + ' .search-bar{background:color-mix(in srgb,var(--card) 75%,transparent);border-radius:14px}'; });
      body += each('inline', function (S) { return S + ' .ds-tabs{display:flex!important;gap:2px;overflow-x:auto;scrollbar-width:none;padding:0}' + (dv === 'd' ? S + ' .ds-tabs{justify-content:center}' : ''); });
      if (dv === 'd') body += '@media (min-width:1000px){' + sel('sidebar', 'd', 'auto', 0).split(',').map(function (S) {
        return S + '{position:fixed;inset-block:0;inset-inline-start:0;width:250px;z-index:60;display:flex;flex-wrap:wrap;align-content:flex-start;gap:14px 8px;padding:22px 16px;overflow-y:auto;border-bottom:0;border-inline-end:1px solid var(--line);background:var(--card,#fff)}' +
          S + ' .nav .logo-block,' + S + ' .search-bar,' + S + ' .ds-tabs,' + S + ' .announcement-bar{flex:0 0 100%;margin:0}' + S + ' .nav .logo-block{order:1;justify-content:flex-start}' + S + ' .search-bar{order:2}' +
          S + ' .ds-tabs{order:3;display:flex!important;flex-direction:column;gap:2px;overflow:visible}' + S + ' .ds-tabs button{text-align:start;width:100%;padding:10px 12px;border-radius:12px}' + S + ' .nav>.icon-btn{order:4}' + S + ' .announcement-bar{order:5;border:0;border-radius:12px}';
      }).join('') + 'html[data-lk-header="sidebar"] body{padding-inline-start:250px}html[data-lk-header="sidebar"] .bottom-nav{display:none}}';
      out += '@media ' + D[1] + '{\n' + body + '\n}\n';
    });
    return out;
  }
  root.HeaderLayouts = { LIST: LIST, IDS: IDS, GRID: GRID, SPEC: SPEC, css: css };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.HeaderLayouts;
})(typeof window !== 'undefined' ? window : globalThis);
