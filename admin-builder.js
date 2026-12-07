/* ==========================================================
   admin-builder.js — واجهة المحرر المتقدم (Website Builder) فوق builder-core.js + design-renderer.js.
   ----------------------------------------------------------
   لا منطق تصميم هنا: كل التعديلات تمر عبر BuilderCore (فيرفض غير الصالح) وكل الرسم عبر DesignRenderer.
   المعاينة: iframe (sandbox=allow-same-origin، بلا سكربتات) يُحدَّث موضعياً بلا إعادة تحميل (يحفظ مكان التمرير).
   الحفظ: مسودة تلقائية على /api/admin/design/draft مع baseRev (تعارض = حوار)، والنشر صريح على /publish.
   mount(host, opts) للاختبار/التضمين، وopenDesignBuilder() لزر لوحة الأدمن.
   ========================================================== */
(function (root) {
  var GLOBAL = root;   // داخل mount يُحجَب الاسم root بعنصر الواجهة
  var PAGE_NAMES = { home: 'الرئيسية', products: 'كل المنتجات', categories: 'التصنيفات', brands: 'الماركات', bundles: 'البكجات', offers: 'العروض', wishlist: 'المفضلة', cart: 'السلة', checkout: 'إتمام الطلب', orders: 'الطلبات', account: 'الحساب', product: 'تفاصيل المنتج' };
  var TYPE_ICON = { content: '▦', collection: '', heading: 'H', text: '¶', image: '', button: '⬭', 'product-grid': '▤', spacer: '↕', divider: '―', block: '' };
  var ERR = { locked: 'العنصر مقفل — افتحي القفل أولاً', limit_depth: 'وصلتِ للحد الأقصى من التداخل', limit_nodes: 'وصلتِ للحد الأقصى من العناصر', limit_children: 'وصلتِ للحد الأقصى من العناصر داخل القسم', limit_sections: 'وصلتِ للحد الأقصى من الأقسام',
    bad_kind: 'هذا العنصر لا يوضع هنا', bad_parent: 'لا يمكن وضع عناصر داخل هذا العنصر', slug_format: 'الرابط: أحرف إنجليزية صغيرة وأرقام وشرطات فقط (مثل about-us)', slug_reserved: 'هذا الرابط محجوز للنظام', slug_duplicate: 'هذا الرابط مستخدم لصفحة أخرى', system_page: 'هذه صفحة نظام ولا يمكن تغيير رابطها أو حذفها', cycle: 'لا يمكن نقل العنصر داخل نفسه', edge: 'لا يمكن التحريك أكثر', invalid_value: 'القيمة غير صالحة', unknown_prop: 'خاصية غير مدعومة', not_found: 'العنصر غير موجود' };
  var SRC_LABEL = { global: 'من الهوية العامة', page: 'من الصفحة', section: 'من القسم', element: 'من العنصر' };
  var EASY_STYLE = ['bg', 'fg', 'align', 'padY', 'cols', 'hidden'];
  var ROUTE_LABELS = { home: 'الرئيسية', products: 'كل المنتجات', categories: 'التصنيفات', brands: 'الماركات', bundles: 'البكجات', offers: 'العروض', wishlist: 'المفضلة', cart: 'السلة', checkout: 'إتمام الطلب', orders: 'طلباتي', account: 'حسابي' };
  var BIND_LABELS = { all: 'كل المنتجات', bestsellers: 'الأكثر مبيعاً', 'new': 'وصل حديثاً', offers: 'العروض', bundles: 'البكجات', brand: 'ماركة محددة', category: 'تصنيف محدد', selected: 'منتجات مختارة', related: 'ذات صلة', search: 'نتائج البحث' };
  var SORT_LABELS = { 'default': 'الافتراضي', newest: 'الأحدث', 'price-asc': 'السعر: الأقل', 'price-desc': 'السعر: الأعلى', discount: 'الأكبر خصماً' };
  var OPT_LABELS = { s: 'صغير', m: 'متوسط', l: 'كبير', xl: 'كبير جداً', xs: 'صغير جداً', '0': 'بلا', start: 'بداية', center: 'وسط', end: 'نهاية', narrow: 'ضيق', normal: 'عادي', wide: 'واسع', full: 'كامل', none: 'بلا', sm: 'خفيفة', md: 'متوسطة', lg: 'كبيرة', pill: 'دائرية',
    soft: 'ناعم', lift: 'بارز', solid: 'ممتلئ', outline: 'إطار', ghost: 'شفاف', square: 'مربع', rounded: 'مستدير', cover: 'تعبئة', contain: 'احتواء', stack: 'عمودي', row: 'أفقي', grid: 'شبكة', split: 'قسمين', slider: 'شريط أفقي', list: 'قائمة' };

  var CSS = [
    // ---- الإطار العام: أبيض/رمادي فاتح + أخضر الصيدلية ----
    '.bld{--g:#166534;--g2:#16a34a;--gl:#f0fdf4;--gb:#bbf7d0;--ink:#0f172a;--mut:#64748b;--ln:#e5e7eb;--bg:#f5f7f6;position:fixed;inset:0;z-index:9999;background:var(--bg);color:var(--ink);display:flex;flex-direction:column;font:14px/1.5 system-ui,"Segoe UI",Tahoma,sans-serif;direction:rtl}',
    '.bld *{box-sizing:border-box}.bld button{font:inherit;cursor:pointer;color:inherit}',
    '.bld-top{display:flex;align-items:center;gap:8px;padding:8px 14px;background:#fff;border-bottom:1px solid var(--ln);flex-wrap:wrap}',
    '.bld-brand{font-weight:800;color:var(--g);display:flex;align-items:center;gap:6px;font-size:15px;margin-inline-end:4px}',
    '.bld-btn{border:1px solid var(--ln);background:#fff;border-radius:12px;padding:6px 12px;min-height:36px;display:inline-flex;align-items:center;gap:6px}.bld-btn:hover:not(:disabled){background:#f1f5f4;border-color:#cfd8d3}.bld-btn:disabled{opacity:.4;cursor:not-allowed}',
    '.bld-btn.primary{background:var(--g);border-color:var(--g);color:#fff;font-weight:700}.bld-btn.primary:hover:not(:disabled){background:#14532d}.bld-btn.on{background:var(--gl);border-color:var(--g2);color:var(--g)}.bld-btn.danger{color:#b91c1c}',
    '.bld-seg{display:inline-flex;border:1px solid var(--ln);border-radius:12px;overflow:hidden;background:#fff}.bld-seg button{border:0;background:#fff;padding:6px 12px;min-height:34px}.bld-seg button.on{background:var(--g);color:#fff}.bld-seg button:disabled{opacity:.45;cursor:not-allowed}',
    '.bld-top{gap:6px}.bld-top .bld-btn{padding:6px 10px}@media (max-width:1560px){.bld-top .hide-mid{display:none}}','.bld-lbl2{font-size:12px;color:var(--mut)}.bld-sp{flex:1}.bld-chip{font-size:12px;padding:4px 10px;border-radius:999px;background:#eef2f0;white-space:nowrap}.bld-chip.warn{background:#fef3c7;color:#92400e}.bld-chip.ok{background:#dcfce7;color:#166534}.bld-chip.bad{background:#fee2e2;color:#991b1b}',
    '.bld-notice{background:var(--gl);border-bottom:1px solid var(--gb);color:var(--g);padding:6px 14px;font-size:13px;display:flex;gap:8px;align-items:center;justify-content:center}.bld-notice button{margin-inline-start:auto;border:0;background:transparent;font-size:12px;text-decoration:underline}',
    // ---- ثلاثة أعمدة: (يمين) الهيكل والمكتبة — (وسط) المعاينة — (يسار) الخصائص ----
    '.bld-main{flex:1;min-height:0;display:grid;grid-template-columns:372px minmax(0,1fr);gap:10px;padding:10px}',
    '.bld-panel{background:#fff;overflow:auto;min-height:0;border:1px solid var(--ln);border-radius:16px}',
    '.bld-panel.nav{display:block;overflow:auto}.bld-treebox{max-height:250px;overflow:auto;padding-bottom:6px}.bld-libbox{padding-bottom:6px}.bld-insp{min-height:60px}.bld-insp .bld-h{position:static;border-bottom:0;padding:8px 14px 0}',
    '.bld-sg{border-bottom:1px solid var(--ln)}.bld-sg>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;padding:13px 14px;font-weight:800;background:#fff;position:sticky;top:0;z-index:3}.bld-sg>summary::-webkit-details-marker{display:none}.bld-sg>summary::after{content:"⌃";color:var(--mut);transition:transform .15s}.bld-sg:not([open])>summary::after{transform:rotate(180deg)}',
    '.bld-chips{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;padding:8px 12px 12px}.bld-chipb{border:1px solid var(--ln);background:#fff;border-radius:12px;padding:9px 8px;text-align:start;display:flex;flex-direction:column;gap:2px;min-width:0}.bld-chipb b{font-size:13px}.bld-chipb small{color:var(--mut);font-size:11px;line-height:1.3}.bld-chipb:hover{border-color:var(--g2);background:var(--gl)}.bld-chipb .ci{color:var(--g);font-size:17px}',
    '.bld-center{display:flex;flex-direction:column;min-height:0;min-width:0;background:#fff;border:1px solid var(--ln);border-radius:16px;overflow:hidden}',
    '.bld-vbar{display:flex;align-items:center;gap:10px;padding:8px 12px;border-bottom:1px solid var(--ln);background:#fff;flex-wrap:wrap}.bld-crumb{color:var(--mut);font-size:13px;margin-inline-start:auto}.bld-crumb b{color:var(--ink)}',
    '.bld-canvas{flex:1;overflow:auto;padding:8px;display:flex;justify-content:center;background:#eef1ef;min-height:0}.bld-stage{position:relative;width:100%;display:flex;justify-content:center;min-height:400px}',
    '.bld-frame{background:#fff;border:0;box-shadow:0 4px 24px rgba(15,23,42,.12);border-radius:10px;width:100%;height:100%;min-height:400px;transition:width .2s}',
    '.bld-frame[data-dev=tablet]{width:min(100%,768px)}.bld-frame[data-dev=mobile]{width:min(100%,390px)}',
    '.bld-h{padding:11px 14px;font-weight:800;border-bottom:1px solid var(--ln);background:#fff;position:sticky;top:0;z-index:2;display:flex;align-items:center;gap:8px}',
    // ---- مكتبة العناصر ----
    '.bld-modal>div:has(.bld-tplg){max-width:880px}.bld-tplg{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px;margin-top:10px}.bld-tpl{border:1px solid var(--ln);border-radius:14px;padding:8px;display:flex;flex-direction:column;gap:6px;background:#fff}.bld-tpl-h{display:flex;align-items:baseline;gap:8px}.bld-tpl-h small{color:var(--mut)}.bld-tpl p{margin:0;font-size:12px;min-height:48px}.bld-tpl-a{display:flex;gap:6px;flex-wrap:wrap}.bld-tpl-a .bld-btn{flex:1;min-height:34px;padding:4px 8px;font-size:12.5px}.bld-tpl-th{height:150px}.bld-tplf{transform:scale(.25)!important;height:600px}',
    '.bld-stabs{display:flex;gap:4px;padding:8px 10px;border-bottom:1px solid var(--ln);position:sticky;top:0;background:#fff;z-index:4}.bld-stabs button{flex:1;border:0;background:#f3f5f4;border-radius:10px;padding:9px 6px;font-weight:700;color:var(--mut)}.bld-stabs button.on{background:var(--g);color:#fff}',
    '.bld-sitebox .st-controls{position:static!important;transform:none!important;visibility:visible!important;width:auto!important;max-height:none!important;padding:6px 8px!important;background:transparent!important;border:0!important;box-shadow:none!important;overflow:visible!important}.bld-sitebox .st-panel-head{display:none}',
    '.bld-real{width:100%;height:100%;display:flex;justify-content:center;align-items:flex-start}.bld-real .st-frame-wrap{height:100%!important;min-height:480px;max-height:none}',
    '.bld svg.ic{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;vertical-align:middle;pointer-events:none}.bld-ftb button svg.ic{width:17px;height:17px}',
    '.bld-prodbox .bld-th{height:150px}.bld-prodbox .bld-thf{width:620px;height:720px;transform:scale(.235)}',
    '.bld-areas{display:flex;flex-wrap:wrap;gap:6px;padding:8px 12px}.bld-areas button{border:1px solid var(--ln);background:#fff;border-radius:999px;padding:6px 12px;font-size:12.5px}.bld-areas button.on{background:var(--g);border-color:var(--g);color:#fff}.bld-stabs{flex-wrap:wrap}.bld-stabs button{flex:1 1 30%;padding:8px 4px;font-size:13px}.bld-tplbox,.bld-idbox,.bld-prodbox{padding-bottom:14px}.bld-tplbox .bld-tplg{grid-template-columns:1fr;padding:0 12px}',
    '.bld-pgrid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;padding:8px 12px 12px}.bld-pgrid.c2{grid-template-columns:repeat(2,1fr)}',
    '.bld-pick{border:1px solid var(--ln);background:#fff;border-radius:12px;padding:5px;display:flex;flex-direction:column;gap:4px;align-items:stretch;text-align:center;min-width:0}.bld-pick:hover:not(:disabled){border-color:var(--g2);background:var(--gl)}.bld-pick.on{border:2px solid var(--g);background:var(--gl);padding:4px}.bld-pick .pl{font-size:11.5px;line-height:1.3}',
    '.bld-th{position:relative;display:block;height:92px;overflow:hidden;border-radius:8px;background:#fafafa;border:1px solid #eef1ef}.bld-thf{position:absolute;top:0;right:0;width:900px;height:610px;border:0;transform:scale(.15);transform-origin:top right;pointer-events:none;background:#fff}',
    '.bld-gl{padding:10px 14px 0;font-weight:700;font-size:12.5px;color:var(--ink)}.bld-pal2{display:flex;height:34px;border-radius:8px;overflow:hidden}.bld-pal2 i{flex:1}.bld-shp{display:block;height:34px;background:#fff;border:0 solid var(--g);border-style:solid;margin:2px}',
    '.bld-sw{display:flex;gap:6px;margin-top:6px}.bld-swb{width:26px;height:26px;border-radius:50%;border:2px solid #fff;box-shadow:0 0 0 1px var(--ln);padding:0}.bld-swb:hover{box-shadow:0 0 0 2px var(--g2)}',
    '.bld-seg2{display:flex;gap:4px;flex-wrap:wrap}.bld-seg2 button{flex:1;min-width:44px;border:1px solid var(--ln);background:#fff;border-radius:10px;padding:6px 4px;font-size:12.5px}.bld-seg2 button.on{background:var(--g);border-color:var(--g);color:#fff}.bld-seg2 button:hover:not(.on):not(:disabled){background:var(--gl)}',
    '.ibx{border:1px solid var(--ln);border-radius:12px;padding:8px;margin-bottom:8px;background:#fafcfb}.ibx-h{display:flex;align-items:center;gap:2px;margin-bottom:4px}.ibx-f{display:flex;flex-direction:column;gap:2px;margin-bottom:6px}.ibx-l{font-size:11.5px;color:var(--mut)}',
    '.bld-libh{display:flex;align-items:center;gap:8px;padding:11px 14px;font-weight:800;border-top:1px solid var(--ln);border-bottom:1px solid var(--ln);cursor:pointer;list-style:none}.bld-libh::-webkit-details-marker{display:none}',
    '.bld-lib-g{padding:8px 12px 0;font-size:12px;font-weight:700;color:var(--mut)}.bld-pal{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;padding:8px 12px 12px}',
    '.bld-tile{border:1px solid var(--ln);background:#fff;border-radius:12px;padding:8px 4px;display:flex;flex-direction:column;align-items:center;gap:2px;font-size:12px;min-height:60px;justify-content:center;text-align:center;line-height:1.25}.bld-tile .ti{font-size:18px;color:var(--g)}.bld-tile:hover{background:var(--gl);border-color:var(--g2)}',
    // ---- هيكل الصفحة ----
    '.bld-add{display:flex;width:calc(100% - 24px);margin:8px 12px;justify-content:center;border-radius:12px;min-height:40px;font-weight:700}.bld-search{margin:0 12px 8px;width:calc(100% - 24px);border:1px solid var(--ln);border-radius:12px;padding:7px 10px;font:inherit;background:#f8faf9}',
    '.bld-row{display:flex;flex-wrap:wrap;align-items:center;gap:2px;padding:4px 8px;margin:1px 8px;border-radius:10px;cursor:pointer;min-height:36px;position:relative}.bld-row:hover{background:#f5f7f6}.bld-row.sel{background:var(--gl);box-shadow:inset 0 0 0 1px var(--gb)}.bld-row.off .bld-lbl{opacity:.45;text-decoration:line-through}',
    '.bld-row[data-sub="1"]::before{content:"";position:absolute;inset-inline-start:calc(var(--ind) - 8px);top:0;bottom:0;border-inline-start:1px dashed #cbd5d0}',
    '.bld-row .ic{width:20px;text-align:center;color:var(--g);flex:none}.bld-lbl{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.bld-lbl small{color:var(--mut);margin-inline-start:6px}',
    '.bld-fold{border:0;background:transparent;width:18px;height:22px;padding:0;color:var(--mut);flex:none}.bld-fold.ph{visibility:hidden}.bld-mini{border:0;background:transparent;border-radius:8px;min-width:26px;height:26px;padding:0;font-size:13px}.bld-mini:hover:not(:disabled){background:#e2e8e5}.bld-mini:disabled{opacity:.3}',
    '.bld-row.drop-before{box-shadow:0 -3px 0 var(--g2)}.bld-row.drop-after{box-shadow:0 3px 0 var(--g2)}.bld-row.drop-inside{outline:2px solid var(--g2);outline-offset:-2px}',
    '.bld-ract{flex-basis:100%;display:flex;gap:2px;justify-content:flex-end;padding-top:2px;border-top:1px dashed var(--gb)}.bld-empty{padding:18px;color:var(--mut);text-align:center}',
    // ---- الخصائص (تبويبات + مجموعات قابلة للطي) ----
    '.bld-ih{display:flex;align-items:center;gap:8px;padding:12px 14px 6px}.bld-ih .nm{font-weight:800;flex:1}.bld-ih .ico{color:var(--g);font-size:18px}',
    '.bld-itabs{display:flex;gap:2px;padding:0 10px;border-bottom:1px solid var(--ln);position:sticky;top:0;background:#fff;z-index:2}.bld-itabs button{flex:1;border:0;background:transparent;padding:10px 4px;font-weight:700;color:var(--mut);border-bottom:3px solid transparent}.bld-itabs button.on{color:var(--g);border-bottom-color:var(--g2)}',
    '.bld-f{padding:8px 14px;border-bottom:1px solid #f1f5f3}.bld-f label{display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:12.5px;margin-bottom:4px;gap:6px}',
    '.bld-f input[type=text],.bld-f input[type=number],.bld-f select,.bld-f textarea,.bld-ih input{width:100%;border:1px solid var(--ln);border-radius:10px;padding:7px 9px;font:inherit;background:#fff}.bld-f textarea{min-height:70px;resize:vertical}.bld-f .bad{border-color:#dc2626!important;background:#fef2f2}',
    '.bld-f input:focus,.bld-f select:focus,.bld-f textarea:focus,.bld-search:focus{outline:2px solid var(--gb);border-color:var(--g2)}',
    '.bld-f .src{font-weight:400;color:var(--mut);font-size:11.5px}.bld-f .src.ov{color:var(--g);font-weight:700}.bld-f input[type=color]{width:44px;height:32px;padding:0;border:1px solid var(--ln);border-radius:10px;background:#fff}.bld-f .line{display:flex;gap:6px;align-items:center}',
    '.bld-grp{border-bottom:1px solid var(--ln)}.bld-grp>summary{list-style:none;cursor:pointer;display:flex;align-items:center;justify-content:space-between;padding:10px 14px;font-weight:800;font-size:13px;background:#fafcfb}.bld-grp>summary::-webkit-details-marker{display:none}.bld-grp>summary::after{content:"⌃";color:var(--mut);transition:transform .15s}.bld-grp:not([open])>summary::after{transform:rotate(180deg)}',
    '.bld-g{padding:8px 14px 2px;font-weight:800;color:var(--mut);font-size:12px;background:#fafcfb}.bld-note{margin:10px 14px;padding:8px 10px;background:var(--gl);border:1px solid var(--gb);border-radius:10px;color:var(--g);font-size:12.5px}',
    // ---- شريط الأدوات العائم فوق العنصر المحدد ----
    '.bld-ftb{position:absolute;z-index:4;display:none;align-items:center;gap:2px;background:#fff;border:1px solid var(--gb);border-radius:12px;box-shadow:0 6px 20px rgba(22,101,52,.18);padding:3px 4px}.bld-ftb.on{display:flex}',
    '.bld-ftb .tt{font-size:12px;font-weight:700;color:var(--g);padding:0 8px;white-space:nowrap}.bld-ftb button{border:0;background:transparent;border-radius:8px;min-width:30px;height:30px;padding:0 4px;font-size:14px}.bld-ftb button:hover:not(:disabled){background:var(--gl)}.bld-ftb button:disabled{opacity:.3}.bld-ftb button.del:hover:not(:disabled){background:#fee2e2}.bld-ftb .hd{cursor:grab}',
    '.bld-toast{position:absolute;bottom:18px;inset-inline:0;margin:auto;width:max-content;max-width:90%;background:#0f172a;color:#fff;padding:9px 16px;border-radius:12px;z-index:8;opacity:0;pointer-events:none;transition:opacity .2s}.bld-toast.on{opacity:1}',
    '.bld-modal{position:absolute;inset:0;background:rgba(15,23,42,.5);display:flex;align-items:center;justify-content:center;z-index:9;padding:12px}.bld-modal>div{background:#fff;border-radius:16px;padding:18px;max-width:440px;width:100%;max-height:90%;overflow:auto}.bld-modal h3{margin:0 0 8px}.bld-modal .acts{display:flex;gap:8px;justify-content:flex-end;margin-top:14px;flex-wrap:wrap}',
    '.bld-hist{display:flex;gap:8px;align-items:center;padding:8px 0;border-bottom:1px solid #f1f5f3}.bld-tabs{display:none}',
    '@media (min-width:1700px){.bld-main{grid-template-columns:420px minmax(0,1fr)}}','@media (max-width:1180px){.bld-main{grid-template-columns:320px minmax(0,1fr)}}',
    '@media (max-width:900px){.bld-main{grid-template-columns:1fr;padding:0;gap:0}.bld-main>.bld-panel,.bld-main>.bld-center{display:none;border-radius:0;border-width:0}.bld[data-tab=nav] .bld-panel.nav{display:block}.bld[data-tab=canvas] .bld-center{display:flex}',
    '.bld-tabs{display:flex;background:#fff;border-top:1px solid var(--ln)}.bld-tabs button{flex:1;border:0;background:#fff;padding:10px;font-weight:700}.bld-tabs button.on{background:var(--gl);color:var(--g)}.bld-top .hide-narrow{display:none}.bld-canvas{padding:6px}.bld-notice{display:none}.bld-top{padding:6px 8px;gap:4px}.bld-top .bld-btn{min-height:32px;padding:4px 8px;font-size:13px}}'
  ].join('');

  var ICONS = {"trash": "M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6", "up": "M12 19V5M5 12l7-7 7 7", "down": "M12 5v14M5 12l7 7 7-7", "copy": "M9 9h11v11H9zM5 15V5a1 1 0 0 1 1-1h10", "eye": "M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z", "eyeoff": "M3 3l18 18M10.6 6.1A9.6 9.6 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.3 6.4C3.6 8.2 2 12 2 12s4 7 10 7c1.5 0 2.9-.4 4.1-1", "lock": "M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4", "unlock": "M5 11h14v10H5zM8 11V7a4 4 0 0 1 7.5-1.5", "indent": "M3 6h18M11 12h10M3 18h18M3 9l3 3-3 3", "outdent": "M3 6h18M11 12h10M3 18h18M6 9l-3 3 3 3", "move": "M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3", "gear": "M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M16 4v4M10 10v4M18 16v4", "save": "M5 3h11l3 3v15H5zM8 3v6h8M8 21v-7h8v7", "undo": "M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3", "redo": "M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3", "history": "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2"};
  function svgIcon(n) { var ns = 'http://www.w3.org/2000/svg', sv = document.createElementNS(ns, 'svg'); sv.setAttribute('viewBox', '0 0 24 24'); sv.setAttribute('class', 'ic'); sv.setAttribute('aria-hidden', 'true'); var pa = document.createElementNS(ns, 'path'); pa.setAttribute('d', ICONS[n]); sv.appendChild(pa); return sv; }
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') { var tv = attrs[k]; if (typeof tv === 'string' && tv.charAt(0) === '@' && ICONS[tv.slice(1)]) el.appendChild(svgIcon(tv.slice(1))); else el.textContent = tv; } else if (k === 'class') el.className = attrs[k];
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), attrs[k]); else if (attrs[k] === true) el.setAttribute(k, ''); else if (attrs[k] !== false && attrs[k] !== null && attrs[k] !== undefined) el.setAttribute(k, attrs[k]);
    });
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function injectCss() {
    if (document.getElementById('bld-css')) return;
    var s = document.createElement('style'); s.id = 'bld-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  function mount(host, o) {
    injectCss();
    var S = o.S, BC = o.BC, DR = o.DR, R = o.R, api = o.api, SAVE_MS = o.autosaveMs === undefined ? 1200 : o.autosaveMs;
    var core, renderer, baseRev = 0, publishedJson = null, publishedVer = 0;
    var saveTimer = null, saving = false, saveAgain = false, status = 'saved', dragSpec = null, dropEl = null, editing = null, destroyed = false, lastSaveErr = '';
    var el = {}, frameDoc = null, frameReady = false, pendingCanvas = true;

    var root = h('div', { class: 'bld', 'data-tab': 'canvas', dir: 'rtl' });
    host.appendChild(root);

    // ---------- هيكل الواجهة ----------
    el.close = h('button', { class: 'bld-btn', 'data-r': 'close', text: 'إغلاق', onclick: function () { close(); } });
    el.page = h('select', { class: 'bld-btn', 'data-r': 'page', style: 'max-width:150px', 'aria-label': 'الصفحة', onchange: function () { core.setPage(el.page.value); } });
    el.dev = h('div', { class: 'bld-seg', role: 'group', 'aria-label': 'الجهاز' }, [['desktop', '', 'ديسكتوب'], ['tablet', '', 'تابلت'], ['mobile', '', 'موبايل']].map(function (d) {
      return h('button', { 'data-dev': d[0], title: d[2], 'aria-label': d[2], text: d[1] + ' ' + d[2], onclick: function () { core.setDevice(d[0]); } });
    }));
    el.tplBtn = h('button', { class: 'bld-btn', 'data-r': 'templates', text: 'القوالب', title: 'قوالب كاملة جاهزة بشخصيات مختلفة', onclick: function () { openTemplates(); } });
    el.identity = h('button', { class: 'bld-btn', 'data-r': 'identity', text: 'الهوية العامة', title: 'ألوان وخطوط وأشكال المتجر كله', onclick: function () { core.select(null); inspMode = inspMode === 'identity' ? 'element' : 'identity'; renderInspector(); renderTop(); } });
    el.mode = h('div', { style: 'display:none' }, [['easy', 'سهل', 'خيارات أساسية فقط'], ['advanced', 'متقدم', 'كل خيارات التنسيق والأدوات'], ['free', 'حر', 'تخطيطات حرة (شبكة/صفوف/قسمين) وتداخل الأقسام']].map(function (m) {
      return h('button', { 'data-mode': m[0], text: m[1], title: m[2], onclick: function () { core.setMode(m[0]); } });
    }));
    el.pages = h('button', { class: 'bld-btn', 'data-r': 'pages', text: 'الصفحات', onclick: function () { openPages(); } });
    el.shop = h('button', { class: 'bld-btn hide-narrow', 'data-r': 'shop', text: 'أدوات التسوق', title: 'تصفية/ترتيب/ترقيم صفحة المنتجات وشريط السلة', onclick: function () { openShop(); } });
    el.cards = h('button', { class: 'bld-btn', 'data-r': 'cards', text: 'بطاقات المنتجات', title: 'استوديو بطاقات المنتجات', onclick: function () { openCards(); } });
    el.undo = h('button', { class: 'bld-btn', 'data-r': 'undo', text: '@undo', title: 'تراجع (Ctrl+Z)', 'aria-label': 'تراجع', onclick: function () { core.undo(); } });
    el.redo = h('button', { class: 'bld-btn', 'data-r': 'redo', text: '@redo', title: 'إعادة (Ctrl+Shift+Z)', 'aria-label': 'إعادة', onclick: function () { core.redo(); } });
    el.status = h('span', { class: 'bld-chip', 'data-r': 'status', role: 'status' });
    el.unpub = h('span', { class: 'bld-chip warn', 'data-r': 'unpub', text: '● غير منشور', title: 'يوجد تعديلات لم تُنشر بعد' });
    el.pubstate = h('span', { class: 'bld-chip ok', 'data-r': 'pubstate', text: '✓ منشور' });
    el.histBtn = h('button', { class: 'bld-btn hide-narrow', 'data-r': 'history', text: '@history', title: 'سجل النسخ المنشورة', 'aria-label': 'سجل النسخ', onclick: function () { openHistory(); } });
    el.pub = h('button', { class: 'bld-btn primary', 'data-r': 'publish', text: 'نشر الموقع', onclick: function () { openPublish(); } });
    var top = h('div', { class: 'bld-top' }, [h('span', { class: 'bld-brand' }, ['', h('span', { class: 'hide-mid', text: 'صيدلية القطن' })]), el.pub, el.pages, el.page, el.undo, el.redo, h('span', { class: 'bld-sp' }), el.status, el.unpub, el.pubstate, el.histBtn, el.close]);
    el.notice = h('div', { class: 'bld-notice', 'data-r': 'notice' }, [h('span', { text: 'اختاري من القوائم ويتغير متجرك الحقيقي أمامك مباشرة. المسودة تُحفظ تلقائياً، وزر «نشر الموقع» يُظهر التصميم لزبائن المتجر.' }),
      h('button', { text: 'إخفاء', onclick: function () { el.notice.style.display = 'none'; } })]);

    // العمود الأيمن: هيكل الصفحة + مكتبة العناصر
    el.nav = h('div', { class: 'bld-panel nav', 'data-r': 'nav' });
    el.treeBox = h('div', { class: 'bld-treebox', 'data-r': 'treebox' }); el.libBox = h('div', { class: 'bld-libbox' });
    el.insp = h('div', { class: 'bld-insp', 'data-r': 'insp' });
    el.treeSearch = h('input', { class: 'bld-search', type: 'search', 'data-r': 'tree-search', placeholder: 'ابحثي عن قسم أو عنصر', oninput: function () { treeQuery = el.treeSearch.value.trim(); renderTree(); } });
    el.addSection = h('button', { class: 'bld-btn primary bld-add', 'data-r': 'add-section', text: '＋ إضافة قسم فارغ', onclick: function () { addType('content'); } });
    function group(id, title, open, kids) { var d = h('details', { class: 'bld-sg', 'data-sg': id }, [h('summary', { text: title })]); d.open = open; kids.forEach(function (k) { d.appendChild(k); }); return d; }
    el.gEdit = group('edit', 'تعديل العنصر', true, [el.insp]); el.gEditSum = el.gEdit.firstChild;
    el.gTree = group('tree', 'أقسام الصفحة', true, [el.treeSearch, el.addSection, el.treeBox]);
    el.gAdd = group('add', 'إضافة أقسام وعناصر', true, [el.libBox]);
    el.pageBox = h('div', { class: 'bld-pagebox', 'data-r': 'page-box' }, [el.gEdit, el.gTree, el.gAdd]);
    el.siteBox = h('div', { class: 'bld-sitebox', 'data-r': 'site-box', style: 'display:none' });
    el.sideTabs = h('div', { class: 'bld-stabs', role: 'tablist', 'data-r': 'side-tabs' }, [['site', 'المتجر'], ['page', 'الأقسام'], ['products', 'المنتجات'], ['templates', 'القوالب'], ['identity', 'الهوية']].map(function (t) { return h('button', { role: 'tab', 'data-stab': t[0], class: t[0] === 'page' ? 'on' : '', text: t[1], onclick: function () { setSideTab(t[0]); } }); }));
    el.prodBox = h('div', { class: 'bld-prodbox', 'data-r': 'prod-box', style: 'display:none' }); el.tplBox = h('div', { class: 'bld-tplbox', 'data-r': 'tpl-box', style: 'display:none' }); el.idBox = h('div', { class: 'bld-idbox', 'data-r': 'id-box', style: 'display:none' });
    el.nav.appendChild(el.sideTabs); el.nav.appendChild(el.pageBox); el.nav.appendChild(el.siteBox); el.nav.appendChild(el.prodBox); el.nav.appendChild(el.tplBox); el.nav.appendChild(el.idBox);
    // العمود الأوسط: معاينة الموقع (الأكبر) مع شريط الجهاز + أداة عائمة
    el.crumb = h('span', { class: 'bld-crumb', 'data-r': 'crumb' });
    el.canvas = h('div', { class: 'bld-canvas', 'data-r': 'canvas' });
    el.frame = h('iframe', { class: 'bld-frame', 'data-r': 'frame', title: 'معاينة الموقع', sandbox: 'allow-same-origin', 'data-dev': 'desktop' });
    el.ftb = h('div', { class: 'bld-ftb', 'data-r': 'ftb', role: 'toolbar', 'aria-label': 'أدوات العنصر' });
    el.stage = h('div', { class: 'bld-stage' }, [el.frame, el.ftb]);
    el.realBox = h('div', { class: 'bld-real', 'data-r': 'real-box', style: 'display:none' }); el.canvas.appendChild(el.stage); el.canvas.appendChild(el.realBox);
    var center = h('div', { class: 'bld-center' }, [h('div', { class: 'bld-vbar' }, [h('b', { text: 'معاينة الموقع' }), el.pmode = h('div', { class: 'bld-seg', role: 'group', 'aria-label': 'نوع المعاينة', 'data-r': 'pmode' }, [['edit', 'تحرير'], ['real', 'المتجر الحقيقي']].map(function (m) { return h('button', { 'data-pmode': m[0], class: m[0] === 'edit' ? 'on' : '', title: m[0] === 'edit' ? 'عرض التحرير: اختيار العناصر وسحبها' : 'عرض متجرك الحقيقي ببياناته ومنتجاته كما يراه الزبون', text: m[1], onclick: function () { setPreviewMode(m[0]); } }); })), el.dev, el.crumb]), el.canvas]);
    // العمود الأيسر: خصائص العنصر
    var main = h('div', { class: 'bld-main' }, [el.nav, center]);
    el.tabs = h('div', { class: 'bld-tabs' }, [['nav', 'الخيارات'], ['canvas', 'المعاينة']].map(function (t) { return h('button', { 'data-tab': t[0], text: t[1], onclick: function () { root.setAttribute('data-tab', t[0]); syncTabs(); positionToolbar(); } }); }));
    el.toast = h('div', { class: 'bld-toast', 'data-r': 'toast', role: 'alert' });
    [top, el.notice, main, el.tabs, el.toast].forEach(function (x) { root.appendChild(x); });

    function toast(msg) { el.toast.textContent = msg; el.toast.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { el.toast.classList.remove('on'); }, 2600); }
    function errText(r) { return ERR[r && r.error] || 'تعذر تنفيذ العملية'; }
    function syncTabs() { var t = root.getAttribute('data-tab'); Array.prototype.forEach.call(el.tabs.children, function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); }); }
    function doOp(r) { if (r && !r.ok) toast(errText(r)); return r; }

    // ---------- الشريط العلوي ----------
    function pageName(p) { return p.kind === 'system' ? (PAGE_NAMES[p.id] || p.title) : p.title; }
    function labelFor(ins, node) { var bd = node && node.t === 'block' && node.p && R.BLOCK_DEFS && R.BLOCK_DEFS[node.p.block]; return bd ? bd.label : (ins ? ins.label : ''); }
    function renderTop() {
      var st = core.getState(), d = core.getDesign();
      el.page.innerHTML = '';
      d.pages.forEach(function (p) { var op = h('option', { value: p.id, text: pageName(p) + (p.sections.length ? ' •' : '') }); if (p.id === st.pageId) op.selected = true; el.page.appendChild(op); });
      Array.prototype.forEach.call(el.dev.children, function (b) { b.classList.toggle('on', b.getAttribute('data-dev') === st.device); });
      Array.prototype.forEach.call(el.mode.children, function (b) { b.classList.toggle('on', b.getAttribute('data-mode') === st.mode); });
      el.undo.disabled = !st.canUndo; el.redo.disabled = !st.canRedo;
      el.frame.setAttribute('data-dev', st.device);
      var isPub = JSON.stringify(d) === publishedJson && !lookDirty();
      el.unpub.style.display = isPub ? 'none' : ''; el.pubstate.style.display = isPub ? '' : 'none';
      var pg = d.pages.filter(function (x) { return x.id === st.pageId; })[0], sel = st.selectedId && core.find(st.selectedId);
      el.crumb.innerHTML = ''; el.crumb.appendChild(document.createTextNode('الرئيسية ‹ ')); el.crumb.appendChild(h('b', { text: pg ? pageName(pg) : '' }));
      if (sel && !sel.isPage) { var ii = core.inspectorFor(st.selectedId); el.crumb.appendChild(document.createTextNode(' ‹ ')); el.crumb.appendChild(h('b', { text: labelFor(ii, sel.node) })); }
      renderStatus();
    }
    function renderStatus() {
      var map = { saved: ['✓ محفوظ تلقائياً', 'ok'], dirty: ['● جارٍ تجهيز الحفظ…', 'warn'], saving: ['⏳ جارٍ الحفظ…', ''], error: ['تعذر الحفظ — ' + (lastSaveErr || 'سنعيد المحاولة'), 'bad'], conflict: ['تعارض مع نسخة أخرى', 'bad'] };
      var m = map[status] || map.saved; el.status.textContent = m[0]; el.status.className = 'bld-chip ' + m[1]; el.status.setAttribute('data-status', status);
    }

    // ---------- المعاينة الحية ----------
    function skeleton() { return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link id="dn-fonts" rel="stylesheet" href=""><style>html,body{margin:0}</style><style id="dn-style"></style></head><body></body></html>'; }
    function fontsHref(d) {
      try { var u = R.fontsUrl({ font_body: d.tokens['font.body'], font_head: d.tokens['font.head'] === d.tokens['font.body'] ? 'same' : d.tokens['font.head'] }); return /^https:\/\/fonts\.googleapis\.com\//.test(u) ? u : ''; } catch (e) { return ''; }
    }
    function renderCanvas() {
      if (!frameReady) { pendingCanvas = true; return; }
      if (editing) return;
      var st = core.getState(), d = core.getDesign();
      var out = renderer.renderPage(d, st.pageId, { editor: true });
      frameDoc.getElementById('dn-style').textContent = out.css;
      var link = frameDoc.getElementById('dn-fonts'), href = fontsHref(d); if (link.getAttribute('href') !== href) link.setAttribute('href', href);
      var sy = frameDoc.defaultView.scrollY;
      frameDoc.body.innerHTML = out.html;
      frameDoc.defaultView.scrollTo(0, sy);
      markSelection(); renderToolbar();
    }
    function markSelection() {
      if (!frameReady) return;
      Array.prototype.forEach.call(frameDoc.querySelectorAll('.is-sel'), function (n) { n.classList.remove('is-sel'); });
      var id = core.getState().selectedId; if (!id) return;
      var n = frameDoc.querySelector('[data-n="' + id + '"]'); if (n) n.classList.add('is-sel');
    }
    // يمرّر المعاينة إلى العنصر المحدد إن كان خارج مجال الرؤية (حتى يظهر الشريط العائم وإطار التحديد)
    function revealSelected() {
      if (!frameReady) return; var id = core.getState().selectedId, n = id && frameDoc.querySelector('[data-n="' + id + '"]'); if (!n || n.getAttribute('data-k') === 'page') return;
      var r = n.getBoundingClientRect(), vh = frameDoc.defaultView.innerHeight; if (r.top < 48 || r.bottom > vh - 8) frameDoc.defaultView.scrollTo(0, Math.max(0, frameDoc.defaultView.scrollY + r.top - 64));
    }
    function nodeAt(target) { return target && target.closest ? target.closest('[data-n]') : null; }
    function attachFrame() {
      frameDoc = el.frame.contentDocument; frameReady = true;
      frameDoc.addEventListener('click', function (e) {
        var n = nodeAt(e.target); e.preventDefault();
        if (editing) { if (n && n.getAttribute('data-n') === editing.id) return; finishEdit(true); }
        if (n) core.select(n.getAttribute('data-n'));
      });
      frameDoc.addEventListener('dblclick', function (e) { var n = nodeAt(e.target); if (n) startEdit(n); });
      frameDoc.addEventListener('keydown', function (e) { if (editing) { if (e.key === 'Escape') { e.preventDefault(); finishEdit(false); } else if (e.key === 'Enter' && editing.single) { e.preventDefault(); finishEdit(true); } } });
      frameDoc.addEventListener('dragstart', function (e) {
        var n = nodeAt(e.target); if (!n || n.getAttribute('data-k') === 'page') { e.preventDefault(); return; }
        dragSpec = { id: n.getAttribute('data-n') }; try { e.dataTransfer.setData('text/plain', dragSpec.id); e.dataTransfer.effectAllowed = 'move'; } catch (x) { /* بعض المتصفحات */ }
      });
      frameDoc.addEventListener('dragover', function (e) { var n = nodeAt(e.target); if (n) hoverDrop(n, e, 'canvas'); });
      frameDoc.addEventListener('drop', function (e) { var n = nodeAt(e.target); e.preventDefault(); if (n) doDrop(n.getAttribute('data-n'), e, n, 'canvas'); clearDrop(); });
      frameDoc.addEventListener('dragend', function () { dragSpec = null; clearDrop(); });
      frameDoc.addEventListener('dragleave', function (e) { if (!e.relatedTarget) clearDrop(); });
      frameDoc.addEventListener('scroll', positionToolbar, true); frameDoc.defaultView.addEventListener('resize', positionToolbar);
      pendingCanvas = false; renderCanvas();
    }
    el.frame.addEventListener('load', attachFrame);
    el.frame.srcdoc = skeleton();

    // ---------- تحرير النص داخل المعاينة ----------
    function startEdit(n) {
      var id = n.getAttribute('data-n'), t = n.getAttribute('data-t'), key = t === 'button' ? 'label' : (t === 'heading' || t === 'text' ? 'text' : null);
      if (!key || core.isLocked(id)) return;
      editing = { id: id, key: key, el: n, single: t !== 'text', original: n.textContent };
      n.removeAttribute('draggable'); n.setAttribute('contenteditable', 'true'); n.focus();
      var rg = frameDoc.createRange(); rg.selectNodeContents(n); var sel = frameDoc.defaultView.getSelection(); sel.removeAllRanges(); sel.addRange(rg);
      n.addEventListener('blur', onEditBlur);
    }
    function onEditBlur() { finishEdit(true); }
    function finishEdit(commit) {
      if (!editing) return; var e = editing; editing = null;
      e.el.removeEventListener('blur', onEditBlur); e.el.removeAttribute('contenteditable');
      var val = e.el.innerText.replace(/\u00a0/g, ' ');
      if (commit && val !== e.original) doOp(core.setProp(e.id, e.key, e.single ? val.replace(/\s+/g, ' ').trim() : val.trim()));
      renderCanvas(); renderInspectorValues();
    }

    // ---------- السحب والإفلات ----------
    function posFor(rect, y, isContainer) {
      var f = (y - rect.top) / Math.max(1, rect.height);
      if (isContainer) return f < 0.25 ? 'before' : (f > 0.75 ? 'after' : 'inside');
      return f < 0.5 ? 'before' : 'after';
    }
    function clearDrop() {
      if (dropEl) { dropEl.classList.remove('dn-drop-before', 'dn-drop-after', 'dn-drop-inside', 'drop-before', 'drop-after', 'drop-inside'); dropEl = null; }
    }
    function hoverDrop(n, e, space) {
      if (!dragSpec) return;
      var id = n.getAttribute('data-n') || n.getAttribute('data-id'), rect = n.getBoundingClientRect();
      var info = core.find(id); if (!info) return;
      var isContainer = info.isPage || !!(S.SECTIONS[info.node.t] && S.SECTIONS[info.node.t].children);
      var pos = info.isPage ? 'inside' : posFor(rect, e.clientY, isContainer), t = core.dropTarget(dragSpec, id, pos);
      if (!t && pos === 'inside') { pos = posFor(rect, e.clientY, false); t = core.dropTarget(dragSpec, id, pos); }
      clearDrop();
      if (!t) return;
      e.preventDefault(); try { e.dataTransfer.dropEffect = dragSpec.id ? 'move' : 'copy'; } catch (x) { /* لا شيء */ }
      dropEl = n; n.classList.add(space === 'canvas' ? 'dn-drop-' + pos : 'drop-' + pos);
    }
    function doDrop(overId, e, n, space) {
      if (!dragSpec) return;
      var info = core.find(overId); if (!info) return;
      var isContainer = info.isPage || !!(S.SECTIONS[info.node.t] && S.SECTIONS[info.node.t].children);
      var pos = info.isPage ? 'inside' : posFor(n.getBoundingClientRect(), e.clientY, isContainer), t = core.dropTarget(dragSpec, overId, pos);
      if (!t && pos === 'inside') { pos = posFor(n.getBoundingClientRect(), e.clientY, false); t = core.dropTarget(dragSpec, overId, pos); }
      var spec = dragSpec; dragSpec = null;
      if (!t) { toast('لا يمكن الإفلات هنا'); return; }
      doOp(spec.id ? core.move(spec.id, t.parentRef, t.index) : core.add(t.parentRef, spec.type, t.index));
    }

    // ---------- شجرة العناصر + الإضافة ----------
    function insertionFor(type) {
      var st = core.getState(), cand = [];
      if (st.selectedId) { cand.push([st.selectedId, 'inside']); cand.push([st.selectedId, 'after']); }
      cand.push([st.pageId, 'inside']);
      for (var i = 0; i < cand.length; i++) { var t = core.dropTarget({ type: type }, cand[i][0], cand[i][1]); if (t) return t; }
      return null;
    }
    function addType(type) {
      var t = insertionFor(type);
      if (!t) { toast('لا يمكن إضافة هذا العنصر هنا — حدّدي قسماً أولاً'); return; }
      doOp(core.add(t.parentRef, type, t.index));
    }
    // ---------- مكتبة العناصر (تصنيفات + قوالب جاهزة مركّبة من عناصر المحرر الحالية) ----------
    var LIB_ICON = { content: '', collection: '', banner: '', benefits: '', tiles: '', testimonials: '', gallery: '', announcement: '', heading: 'H', text: '¶', image: '', button: '⬭', 'product-grid': '▦', spacer: '↕', divider: '―' };
    var LIB_LABEL = { content: 'قسم مخصّص', collection: 'مجموعة منتجات', 'product-grid': 'شبكة منتجات' };
    var LIB_DESC = { content: 'قسم فارغ ترتّبين فيه ما تشائين', collection: 'منتجات من متجرك بتصاميم متعددة', banner: 'صورة ونص وزر', benefits: 'مزايا بأيقونات', tiles: 'تصنيفات أو بلاطات', testimonials: 'آراء العملاء', gallery: 'صور متعددة', announcement: 'شريط إعلان علوي' };
    var libSig = null;
    function buildLibrary() {
      var groups = {}, order = []; libSig = String(core.getDesign().parts.length);
      BC.PALETTE.forEach(function (p) { if (!groups[p.group]) { groups[p.group] = []; order.push(p.group); } groups[p.group].push(p); });
      var body = h('div', { 'data-r': 'library' });
      order.forEach(function (g) {
        body.appendChild(h('div', { class: 'bld-lib-g', text: g === 'أقسام' ? 'أقسام الصفحة — اضغطي لإضافة قسم جاهز' : 'عناصر داخل القسم المحدد' }));
        var pal = h('div', { class: 'bld-chips', 'data-r': 'palette' });
        groups[g].forEach(function (p) {
          pal.appendChild(h('button', { class: 'bld-chipb', 'data-add': p.type, draggable: 'true', title: p.label, onclick: function () { addType(p.type); },
            ondragstart: function (e) { dragSpec = { type: p.type }; try { e.dataTransfer.setData('text/plain', p.type); e.dataTransfer.effectAllowed = 'copy'; } catch (x) { /* لا شيء */ } },
            ondragend: function () { dragSpec = null; clearDrop(); } }, [h('b', { text: LIB_LABEL[p.type] || p.label }), g === 'أقسام' ? h('small', { text: LIB_DESC[p.type] || '' }) : null]));
        });
        body.appendChild(pal);
      });
      body.appendChild(partsEl());
      el.libBox.innerHTML = ''; el.libBox.appendChild(body);
    }
    function renderNav() {
      var d = core.getDesign();
      if (!el.libBox.firstChild || libSig !== String(d.parts.length) || (el.libBox.querySelectorAll('[data-part]').length !== d.parts.filter(function (x) { return x.node; }).length)) buildLibrary();
      renderTree();
    }
    var treeQuery = '', folded = {};
    function renderTree() {
      var st = core.getState(), rows = core.tree();
      var list = h('div', { 'data-r': 'tree', ondragover: function (e) { var r = nodeAtRow(e.target); if (r) hoverDrop(r, e, 'nav'); }, ondrop: function (e) { var r = nodeAtRow(e.target); e.preventDefault(); if (r) doDrop(r.getAttribute('data-id'), e, r, 'nav'); clearDrop(); }, ondragleave: function () { /* يُمسح عند الإفلات/الانتهاء */ } });
      if (!rows.length) list.appendChild(h('div', { class: 'bld-empty', text: 'الصفحة فارغة. اضغطي «إضافة قسم» أو اختاري من المكتبة.' }));
      var q = treeQuery.toLowerCase(), hideBelow = null;
      rows.forEach(function (r, i) {
        var next = rows[i + 1], has = !!(next && next.depth > r.depth);
        if (hideBelow !== null) { if (r.depth > hideBelow) return; hideBelow = null; }
        if (q && (r.label + ' ' + (r.name || '')).toLowerCase().indexOf(q) === -1) return;
        list.appendChild(rowEl(r, st, has));
        if (has && folded[r.id] && !q) hideBelow = r.depth;
      });
      el.treeBox.innerHTML = ''; el.treeBox.appendChild(list);
    }
    function nodeAtRow(t) { return t && t.closest ? t.closest('[data-id]') : null; }
    function rowEl(r, st, has) {
      var sel = st.selectedId === r.id, lockedAny = r.locked || r.lockedByParent, ind = 8 + r.depth * 16;
      var row = h('div', { class: 'bld-row' + (sel ? ' sel' : '') + (r.off ? ' off' : ''), 'data-id': r.id, 'data-t': r.t, 'data-sub': r.depth > 0 ? '1' : false, draggable: lockedAny ? false : 'true', role: 'treeitem', 'aria-selected': sel ? 'true' : 'false',
        style: 'padding-inline-start:' + ind + 'px;--ind:' + ind + 'px', onclick: function () { core.select(r.id); },
        ondragstart: function (e) { dragSpec = { id: r.id }; try { e.dataTransfer.setData('text/plain', r.id); e.dataTransfer.effectAllowed = 'move'; } catch (x) { /* لا شيء */ } },
        ondragend: function () { dragSpec = null; clearDrop(); } });
      row.appendChild(h('button', { class: 'bld-fold' + (has ? '' : ' ph'), 'data-act': 'fold', title: folded[r.id] ? 'توسيع' : 'طي', 'aria-label': folded[r.id] ? 'توسيع' : 'طي', text: has ? (folded[r.id] ? '◂' : '▾') : '', onclick: function (e) { e.stopPropagation(); folded[r.id] = !folded[r.id]; renderTree(); } }));
      var bl = r.t === 'block' ? core.find(r.id) : null, bd = bl && bl.node.p && R.BLOCK_DEFS && R.BLOCK_DEFS[bl.node.p.block];
      row.appendChild(h('span', { class: 'bld-lbl', title: bd ? bd.label : r.label }, [bd ? bd.label : r.label, r.name ? h('small', { text: r.name }) : null]));
      row.appendChild(h('button', { class: 'bld-mini', 'data-act': 'off', title: r.off ? 'إظهار' : 'إخفاء مؤقت', 'aria-label': r.off ? 'إظهار' : 'إخفاء', text: r.off ? '@eyeoff' : '@eye', onclick: function (e) { e.stopPropagation(); doOp(core.setOff(r.id, !r.off)); } }));
      row.appendChild(h('button', { class: 'bld-mini', 'data-act': 'lock', title: r.locked ? 'فتح القفل' : 'قفل', 'aria-label': r.locked ? 'فتح القفل' : 'قفل', text: r.locked ? '@lock' : '@unlock', onclick: function (e) { e.stopPropagation(); doOp(core.setLocked(r.id, !r.locked)); } }));
      if (sel) {
        var acts = [['up', '@up', 'تحريك لأعلى', function () { return core.moveUp(r.id); }], ['down', '@down', 'تحريك لأسفل', function () { return core.moveDown(r.id); }],
          ['dup', '@copy', 'تكرار', function () { return core.duplicate(r.id); }], ['del', '@trash', 'حذف', function () { return core.remove(r.id); }]];
        if (st.mode === 'free') acts.splice(2, 0, ['in', '@indent', 'إدخال داخل السابق', function () { return core.indent(r.id); }], ['out', '@outdent', 'إخراج من الأب', function () { return core.outdent(r.id); }]);
        var bar = h('div', { class: 'bld-ract' });
        acts.forEach(function (a) { bar.appendChild(h('button', { class: 'bld-mini', 'data-act': a[0], title: a[2], 'aria-label': a[2], text: a[1], onclick: function (e) { e.stopPropagation(); doOp(a[3]()); } })); });
        row.appendChild(bar);
      }
      return row;
    }

    // ---------- الشريط العائم فوق العنصر المحدد ----------
    function renderToolbar() {
      var st = core.getState(), id = st.selectedId, loc = id ? core.find(id) : null;
      el.ftb.innerHTML = '';
      if (!loc || loc.isPage) { el.ftb.classList.remove('on'); return; }
      var ins = core.inspectorFor(id), locked = !!(ins && (ins.locked || ins.lockedByParent)), off = !!loc.node.off;
      function btn(act, text, title, fn, extra) { return h('button', Object.assign({ 'data-tb': act, title: title, 'aria-label': title, text: text, disabled: locked && act !== 'set' && act !== 'hd' ? true : false, onclick: function (e) { e.stopPropagation(); fn(); } }, extra || {})); }
      el.ftb.appendChild(h('span', { class: 'tt', text: labelFor(ins, loc.node) }));
      el.ftb.appendChild(btn('hd', '@move', 'اسحبي لنقل العنصر', function () { /* السحب فقط */ }, { class: 'hd', draggable: locked ? false : 'true',
        ondragstart: function (e) { dragSpec = { id: id }; try { e.dataTransfer.setData('text/plain', id); e.dataTransfer.effectAllowed = 'move'; } catch (x) { /* لا شيء */ } }, ondragend: function () { dragSpec = null; clearDrop(); } }));
      el.ftb.appendChild(btn('up', '@up', 'تحريك لأعلى', function () { doOp(core.moveUp(id)); }));
      el.ftb.appendChild(btn('down', '@down', 'تحريك لأسفل', function () { doOp(core.moveDown(id)); }));
      el.ftb.appendChild(btn('dup', '@copy', 'تكرار', function () { doOp(core.duplicate(id)); }));
      el.ftb.appendChild(btn('off', off ? '@eyeoff' : '@eye', off ? 'إظهار' : 'إخفاء', function () { doOp(core.setOff(id, !off)); }));
      el.ftb.appendChild(btn('part', '@save', 'حفظ كجزء قابل لإعادة الاستخدام', function () { openSavePart(id); }));
      el.ftb.appendChild(btn('set', '@gear', 'فتح الإعدادات', function () { openSettings(); }));
      el.ftb.appendChild(btn('del', '@trash', 'حذف', function () { doOp(core.remove(id)); }, { class: 'del' }));
      el.ftb.classList.add('on'); positionToolbar();
    }
    function openSettings() {
      inspMode = 'element'; renderInspector();
      if (window.matchMedia && window.matchMedia('(max-width:900px)').matches) { root.setAttribute('data-tab', 'nav'); syncTabs(); }
      el.gEdit.open = true; el.gEdit.scrollIntoView({ block: 'start' }); var f = el.insp.querySelector('input,select,textarea'); if (f) f.focus();
    }
    function positionToolbar() {
      if (!el.ftb.classList.contains('on') || !frameReady) { return; }
      var id = core.getState().selectedId, n = id && frameDoc.querySelector('[data-n="' + id + '"]');
      if (!n || root.getAttribute('data-tab') !== 'canvas' && window.matchMedia && window.matchMedia('(max-width:900px)').matches) { el.ftb.style.visibility = 'hidden'; return; }
      var fr = el.frame.getBoundingClientRect(), sr = el.stage.getBoundingClientRect(), nr = n.getBoundingClientRect(), tw = el.ftb.offsetWidth, th = el.ftb.offsetHeight;
      var offTop = nr.top < 0 && nr.bottom < 0 || nr.top > fr.height;   // العنصر خارج مجال الرؤية بالإطار
      var x = fr.left - sr.left + nr.right - tw, y = fr.top - sr.top + nr.top - th - 6;
      if (y < fr.top - sr.top + 4) y = fr.top - sr.top + Math.max(4, nr.top + 6);
      x = Math.max(4, Math.min(sr.width - tw - 4, x));
      el.ftb.style.left = x + 'px'; el.ftb.style.top = y + 'px'; el.ftb.style.visibility = offTop ? 'hidden' : 'visible';
    }

    // ---------- لوحة الخصائص: 4 تبويبات + مجموعات قابلة للطي ----------
    var fieldCtl = {};   // key → { setValue, meta }
    var closedGrp = {};
    // ======================================================================
    // تجربة التصميم البصري: معارض تصاميم بمعاينات حقيقية مصغّرة، ألوان ومسافات مفهومة، هوية عامة حيّة، أجزاء قابلة لإعادة الاستخدام
    // ======================================================================
    var inspMode = 'element';   // element | identity
    var VARIANTS = {
      banner: ['variant', 'شكل البانر', [['split', 'نص بجانب الصورة'], ['overlay', 'نص فوق الصورة']]],
      benefits: ['style', 'شكل المزايا', [['plain', 'بسيط'], ['boxed', 'بطاقات'], ['divided', 'مفصول']]],
      tiles: ['variant', 'شكل التصنيفات', [['circles', 'دوائر'], ['cards', 'بطاقات'], ['overlay', 'نص فوق الصورة'], ['pastel', 'ملوّن']]],
      testimonials: ['style', 'شكل الآراء', [['cards', 'بطاقات'], ['plain', 'بسيط']]],
      gallery: ['variant', 'شكل المعرض', [['strip', 'شريط'], ['mosaic', 'فسيفساء']]],
      collection: ['layout', 'طريقة العرض', [['grid', 'شبكة'], ['slider', 'شريط أفقي'], ['list', 'قائمة']]],
      content: ['layout', 'ترتيب المحتوى', [['stack', 'عمودي'], ['row', 'صف أفقي'], ['grid', 'أعمدة'], ['split', 'قسمان']]]
    };
    var SEG = {
      padY: ['المسافة (أعلى/أسفل)', [['0', 'بلا'], ['s', 'ضيقة'], ['m', 'متوسطة'], ['l', 'مريحة'], ['xl', 'واسعة']]],
      width: ['عرض المحتوى', [['narrow', 'ضيق'], ['normal', 'عادي'], ['wide', 'واسع'], ['full', 'كامل']]],
      align: ['محاذاة النص', [['start', 'يمين'], ['center', 'وسط'], ['end', 'يسار']]]
    };
    var FONT_NAME = { cairo: 'القاهرة', tajawal: 'تجوّل', almarai: 'المراعي', plex: 'IBM Plex' };
    var PALETTES = [
      ['أخضر الصيدلية', { 'color.primary': '#166534', 'color.secondary': '#DCFCE7', 'color.accent': '#CA8A04', 'color.bg': '#FFFFFF', 'color.surface': '#FFFFFF', 'color.text': '#1F2937', 'color.muted': '#6B7280', 'color.border': '#E5E7EB' }],
      ['أزرق طبي', { 'color.primary': '#1D4ED8', 'color.secondary': '#DBEAFE', 'color.accent': '#0EA5E9', 'color.bg': '#FFFFFF', 'color.surface': '#FFFFFF', 'color.text': '#1E293B', 'color.muted': '#64748B', 'color.border': '#E2E8F0' }],
      ['وردي أنيق', { 'color.primary': '#B76E79', 'color.secondary': '#F3E8EA', 'color.accent': '#D4A373', 'color.bg': '#FFFFFF', 'color.surface': '#FFFFFF', 'color.text': '#1F2937', 'color.muted': '#6B7280', 'color.border': '#E5E7EB' }],
      ['تيل منعش', { 'color.primary': '#0F766E', 'color.secondary': '#CCFBF1', 'color.accent': '#F59E0B', 'color.bg': '#FFFFFF', 'color.surface': '#FFFFFF', 'color.text': '#1F2937', 'color.muted': '#6B7280', 'color.border': '#E5E7EB' }],
      ['بنفسجي هادئ', { 'color.primary': '#6D28D9', 'color.secondary': '#EDE9FE', 'color.accent': '#EC4899', 'color.bg': '#FFFFFF', 'color.surface': '#FFFFFF', 'color.text': '#1F2937', 'color.muted': '#6B7280', 'color.border': '#E5E7EB' }],
      ['ذهبي فاخر', { 'color.primary': '#92400E', 'color.secondary': '#FEF3C7', 'color.accent': '#B45309', 'color.bg': '#FFFBF5', 'color.surface': '#FFFFFF', 'color.text': '#292524', 'color.muted': '#78716C', 'color.border': '#E7E5E4' }],
      ['داكن أنيق', { 'color.primary': '#34D399', 'color.secondary': '#1F2937', 'color.accent': '#FBBF24', 'color.bg': '#0F172A', 'color.surface': '#1E293B', 'color.text': '#F1F5F9', 'color.muted': '#94A3B8', 'color.border': '#334155' }],
      ['رمادي حديث', { 'color.primary': '#111827', 'color.secondary': '#F3F4F6', 'color.accent': '#10B981', 'color.bg': '#FFFFFF', 'color.surface': '#FFFFFF', 'color.text': '#111827', 'color.muted': '#6B7280', 'color.border': '#E5E7EB' }]
    ];
    var SHAPE_STYLES = [
      ['ناعم ومريح', { 'shape.radius': 'lg', 'shape.shadow': 'soft', 'shape.border': 'thin', 'btn.shape': 'pill', 'btn.style': 'solid', 'space.density': 'cozy' }],
      ['مسطح ونظيف', { 'shape.radius': 'none', 'shape.shadow': 'none', 'shape.border': 'thin', 'btn.shape': 'square', 'btn.style': 'solid', 'space.density': 'compact' }],
      ['فاخر وهادئ', { 'shape.radius': 'sm', 'shape.shadow': 'lift', 'shape.border': 'none', 'btn.shape': 'rounded', 'btn.style': 'outline', 'space.density': 'airy' }],
      ['عصري جريء', { 'shape.radius': 'md', 'shape.shadow': 'lift', 'shape.border': 'bold', 'btn.shape': 'rounded', 'btn.style': 'solid', 'space.density': 'cozy' }]
    ];

    // ---------- معاينة مصغّرة حقيقية: نفس المُصيِّر ونفس المنتجات العيّنة ----------
    function thumbEl(node, mutate) {
      var d = JSON.parse(JSON.stringify(core.getDesign())), n = JSON.parse(JSON.stringify(node)); n.id = 'th-x'; delete n.locked; delete n.off; if (n.c) n.c.forEach(function (k, i) { k.id = 'th-c' + i; });
      if (mutate) mutate(n, d);
      var out; try { out = renderer.renderEmbed(d, [n], { editor: true }); } catch (e) { out = { html: '', css: '' }; }
      var fonts = fontsHref(d), doc = '<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><style>html,body{margin:0;pointer-events:none}</style><style>' + renderer.baseCss(d) + out.css + '</style></head><body>' + out.html + '</body></html>'; void fonts;
      var fr = h('iframe', { class: 'bld-thf', loading: 'lazy', sandbox: '', tabindex: '-1', 'aria-hidden': 'true', title: 'معاينة' }); fr.srcdoc = doc;
      return h('span', { class: 'bld-th' }, [fr]);
    }
    function pickBtn(attrs, thumb, label, on, fn) {
      return h('button', Object.assign({ class: 'bld-pick' + (on ? ' on' : ''), title: label, onclick: fn }, attrs), [thumb, h('span', { class: 'pl', text: label })]);
    }
    function curVal(node, key, def) { return node.p && node.p[key] !== undefined ? node.p[key] : def; }
    function variantGallery(ins, node) {
      var V = VARIANTS[ins.type]; if (!V) return null;
      var key = V[0], cur = curVal(node, key, V[2][0][0]), locked = ins.locked || ins.lockedByParent;
      var grid = h('div', { class: 'bld-pgrid', 'data-r': 'variants' });
      V[2].forEach(function (o) {
        grid.appendChild(pickBtn({ 'data-var': key + ':' + o[0], disabled: locked }, thumbEl(node, function (n) { n.p = Object.assign({}, n.p); n.p[key] = o[0]; }), o[1], cur === o[0], function () { doOp(core.setProps(ins.id, (function () { var p = {}; p[key] = o[0]; return p; })())); }));
      });
      return grid;
    }
    var layoutOfCard = function (id) { var c = core.getDesign().cards.filter(function (x) { return x.id === id; })[0]; return c ? c.layout : 'classic'; };
    function cardGallery(ins, node) {
      var d = core.getDesign(), curId = curVal(node, 'card', d.cards[0] && d.cards[0].id), curLayout = layoutOfCard(curId), locked = ins.locked || ins.lockedByParent;
      var grid = h('div', { class: 'bld-pgrid', 'data-r': 'card-gallery' });
      Object.keys(S.CARD_LAYOUTS).forEach(function (lay) {
        var th = thumbEl({ id: 'x', t: node.t === 'collection' ? 'collection' : 'product-grid', p: { layout: 'grid', cols: 3, bind: { src: 'bestsellers', sort: 'default', limit: 3 }, card: 'th-card', padY: '0', gap: 's' } }, function (n, dd) {
          dd.cards.push({ id: 'th-card', name: 'x', layout: lay, p: {}, comps: S.CARD_LAYOUTS[lay].comps.map(function (c) { return { c: c, on: true, p: {} }; }) });
        });
        grid.appendChild(pickBtn({ 'data-card-layout': lay, disabled: locked }, th, S.CARD_LAYOUTS[lay].label, curLayout === lay, function () {
          var ex = core.getDesign().cards.filter(function (c) { return c.layout === lay; })[0], id = ex && ex.id;
          if (!id) { var r = core.addCard(lay); if (!r.ok) { toast(errText(r)); return; } id = r.id; }
          doOp(core.setProp(ins.id, 'card', id));
        }));
      });
      return grid;
    }
    // ---------- ألوان ومسافات بعناصر مرئية ----------
    function swatchRow(ins, key) {
      var tk = core.getDesign().tokens, row = h('div', { class: 'bld-sw', 'data-sw': key }), locked = ins.locked || ins.lockedByParent;
      var list = key === 'bg' ? ['color.secondary', 'color.primary', 'color.accent', 'color.surface', 'color.text'] : ['color.text', 'color.primary', 'color.accent', 'color.bg', 'color.muted'];
      list.forEach(function (t) { row.appendChild(h('button', { class: 'bld-swb', title: t, disabled: locked, style: 'background:' + tk[t], onclick: function () { var p = {}; p[key] = tk[t]; doOp(core.setProps(ins.id, p)); renderInspector(); } })); });
      return row;
    }
    function segEl(ins, node, key) {
      var D = SEG[key]; if (!D) return null; var f = ins.fields.filter(function (x) { return x.key === key; })[0]; if (!f) return null;
      var cur = node.p ? node.p[key] : undefined, locked = ins.locked || ins.lockedByParent, box = h('div', { class: 'bld-f', 'data-seg': key });
      box.appendChild(h('label', null, [D[0]]));
      box.appendChild(h('div', { class: 'bld-seg2', role: 'group' }, D[1].filter(function (o) { return !f.options || f.options.indexOf(o[0]) !== -1; }).map(function (o) {
        return h('button', { 'data-v': o[0], class: cur === o[0] ? 'on' : '', disabled: locked, text: o[1], onclick: function () { doOp(cur === o[0] ? core.resetProp(ins.id, key) : core.setProp(ins.id, key, o[0])); renderInspector(); } });
      })));
      return box;
    }
    function sect(title, open, kids, id) {
      var det = h('details', { class: 'bld-grp', 'data-grp': id || title, ontoggle: function () { closedGrp[id || title] = !det.open; } }, [h('summary', { text: title })]);
      det.open = closedGrp[id || title] === undefined ? open : !closedGrp[id || title];
      kids.forEach(function (k) { if (k) det.appendChild(k); }); return det;
    }
    function renderInspector() {
      el.insp.innerHTML = ''; fieldCtl = {}; el.gEditSum.textContent = 'تعديل العنصر';
      var st = core.getState();
      el.insp.appendChild(h('div', { class: 'bld-h', text: 'تعديل العنصر' }));
      if (!st.selectedId) {
        el.insp.appendChild(h('div', { class: 'bld-empty' }, [h('div', { text: 'اضغطي على أي قسم في المعاينة أو في هيكل الصفحة لتغيير تصميمه.' }), h('button', { class: 'bld-btn primary', style: 'margin-top:12px', 'data-r': 'open-identity', text: 'الهوية العامة للمتجر', onclick: function () { setSideTab('identity'); } })]));
        return;
      }
      var ins = core.inspectorFor(st.selectedId); if (!ins) return;
      var loc = core.find(st.selectedId), node = loc.node, dev = st.device; el.gEditSum.textContent = 'تعديل: ' + labelFor(ins, node);
      el.insp.appendChild(h('div', { class: 'bld-ih' }, [h('div', { class: 'nm', text: labelFor(ins, node) + (ins.locked ? ' ' : '') + (ins.lockedByParent ? ' (مقفل بالأب)' : '') })]));
      if (ins.kind !== 'page') {
        var nm = h('input', { type: 'text', 'data-f': 'name', placeholder: 'اسم العنصر (اختياري)', value: ins.name, maxlength: '40', oninput: function () { doOp(core.rename(ins.id, nm.value)); } });
        el.insp.appendChild(h('div', { class: 'bld-f' }, [nm]));
      }
      if (dev !== 'desktop') {   // تابلت/موبايل: القيم القابلة للتخصيص لكل جهاز فقط
        el.insp.appendChild(h('div', { class: 'bld-note', text: 'تعدّلين الآن قيم ' + (dev === 'tablet' ? 'التابلت' : 'الموبايل') + ' فقط — بقية القيم تُورَّث من الأكبر. زر ↺ يعيد الوراثة.' }));
        ins.fields.forEach(function (f) { el.insp.appendChild(fieldEl(ins, f)); });
        if (!ins.fields.length) el.insp.appendChild(h('div', { class: 'bld-empty', text: 'لا توجد إعدادات خاصة بهذا الجهاز لهذا العنصر.' }));
        return;
      }
      if (ins.page) el.insp.appendChild(pageMetaEl(ins));
      var byKey = {}; ins.fields.forEach(function (f) { byKey[f.key] = f; });
      var isProducts = ins.type === 'collection' || ins.type === 'product-grid';
      // 1) المحتوى
      var content = ins.fields.filter(function (f) { return f.group === 'content' && f.key !== 'card' && f.key !== 'layout' && f.key !== 'cols' && f.key !== 'variant' && f.key !== (VARIANTS[ins.type] && VARIANTS[ins.type][0]); });
      if (content.length) el.insp.appendChild(sect('المحتوى', true, content.map(function (f) { return fieldEl(ins, f); }), 'c'));
      // 2) التصميم (معارض مرئية)
      var design = [];
      var vg = variantGallery(ins, node); if (vg) { design.push(h('div', { class: 'bld-gl', text: VARIANTS[ins.type][1] })); design.push(vg); }
      if (isProducts && byKey.card) { design.push(h('div', { class: 'bld-gl', text: 'تصميم بطاقة المنتج' })); design.push(cardGallery(ins, node)); design.push(h('div', { class: 'bld-f' }, [h('button', { class: 'bld-btn', 'data-r': 'card-studio', text: 'تخصيص ترتيب تفاصيل البطاقة…', onclick: function () { openCards(); } })])); }
      if (byKey.cols) design.push(fieldEl(ins, byKey.cols));
      if (design.length) el.insp.appendChild(sect('التصميم', true, design, 'd'));
      // 3) الألوان والمسافات
      var look = [];
      ['bg', 'fg'].forEach(function (k) { if (byKey[k]) { var w = fieldEl(ins, byKey[k]); w.appendChild(swatchRow(ins, k)); look.push(w); } });
      ['padY', 'width', 'align'].forEach(function (k) { var sgm = segEl(ins, node, k); if (sgm) look.push(sgm); });
      if (look.length) el.insp.appendChild(sect('الألوان والمسافات', true, look, 'l'));
      // 4) خيارات إضافية (مطوية)
      var shown = { card: 1, layout: 1, cols: 1, bg: 1, fg: 1, padY: 1, width: 1, align: 1 }; if (VARIANTS[ins.type]) shown[VARIANTS[ins.type][0]] = 1;
      var rest = ins.fields.filter(function (f) { return f.group !== 'content' && !shown[f.key]; });
      var extra = ins.fields.filter(function (f) { return f.key === 'layout' && !VARIANTS[ins.type]; });
      rest = rest.concat(extra);
      if (rest.length) el.insp.appendChild(sect('خيارات إضافية', false, rest.map(function (f) { return fieldEl(ins, f); }), 'x'));
    }

    // ---------- الهوية العامة: تنعكس مباشرة على الموقع كله ----------
    function tokSeg(key, label, opts, labels) {
      var tk = core.getDesign().tokens, box = h('div', { class: 'bld-f', 'data-tok': key });
      box.appendChild(h('label', null, [label]));
      box.appendChild(h('div', { class: 'bld-seg2', role: 'group' }, opts.map(function (o) { return h('button', { 'data-v': o, class: tk[key] === o ? 'on' : '', text: labels[o] || o, onclick: function () { var p = {}; p[key] = o; doOp(core.setTokens(p)); renderIdentity(); } }); })));
      return box;
    }
    function palettePick(name, toks) {
      var tk = core.getDesign().tokens, on = Object.keys(toks).every(function (k) { return String(tk[k]).toLowerCase() === toks[k].toLowerCase(); });
      var sw = h('span', { class: 'bld-pal2' }, ['color.primary', 'color.secondary', 'color.accent', 'color.bg', 'color.text'].map(function (k) { return h('i', { style: 'background:' + toks[k] }); }));
      return h('button', { class: 'bld-pick' + (on ? ' on' : ''), 'data-palette': name, title: name, onclick: function () { doOp(core.setTokens(toks)); renderIdentity(); } }, [sw, h('span', { class: 'pl', text: name })]);
    }
    function renderIdentity() {
      var T = el.idBox; T.innerHTML = ''; var d = core.getDesign(), tk = d.tokens;
      T.appendChild(h('div', { class: 'bld-note', text: 'أي تغيير هنا ينعكس على المتجر كله فوراً. وما يخصَّص داخل قسم معيّن يبقى كما هو.' }));
      var gl = h('input', { type: 'checkbox', 'data-r': 'site-global', onchange: function () { doOp(core.setSite({ global: gl.checked })); } }); gl.checked = !!(d.site && d.site.global);
      T.appendChild(h('div', { class: 'bld-f line', style: 'justify-content:space-between;padding-bottom:2px' }, [h('label', { style: 'margin:0', text: 'تطبيق الهوية على المتجر كله' }), gl]));
      T.appendChild(h('div', { class: 'src', style: 'padding:0 14px 8px', text: 'عند التفعيل تصل الألوان والخطوط والحواف إلى الهيدر والفوتر وكل الصفحات. المعاينة هنا تعرض أقسام التصميم فقط، والنتيجة الكاملة في المتجر بعد النشر. معطّل افتراضياً.' }));
      var pg = h('div', { class: 'bld-pgrid c2', 'data-r': 'palettes' }); PALETTES.forEach(function (p) { pg.appendChild(palettePick(p[0], p[1])); });
      T.appendChild(sect('مجموعات ألوان جاهزة', true, [pg], 'i-pal'));
      var colors = [['color.primary', 'اللون الرئيسي'], ['color.secondary', 'لون ثانوي فاتح'], ['color.accent', 'لون التمييز'], ['color.bg', 'خلفية الموقع'], ['color.surface', 'خلفية البطاقات'], ['color.text', 'لون النص'], ['color.muted', 'نص ثانوي'], ['color.border', 'الحدود']];
      T.appendChild(sect('ألوان خاصة', false, colors.map(function (c) { var inp = h('input', { type: 'color', 'data-tokcolor': c[0], value: String(tk[c[0]]).toLowerCase(), oninput: function () { var p = {}; p[c[0]] = inp.value; doOp(core.setTokens(p)); } }); return h('div', { class: 'bld-f line', style: 'justify-content:space-between' }, [h('label', { style: 'margin:0' }, [c[1]]), inp]); }), 'i-col'));
      var fonts = Object.keys(R.FONTS), fsel = function (key, label) { var s = h('select', { 'data-tokfont': key, onchange: function () { var p = {}; p[key] = s.value; doOp(core.setTokens(p)); } }); fonts.forEach(function (f) { s.appendChild(h('option', { value: f, text: FONT_NAME[f] || f })); }); s.value = tk[key]; return h('div', { class: 'bld-f' }, [h('label', null, [label]), s]); };
      T.appendChild(sect('الخطوط والنصوص', true, [fsel('font.head', 'خط العناوين'), fsel('font.body', 'خط النصوص'), tokSeg('type.scale', 'حجم النصوص', ['s', 'm', 'l'], { s: 'صغير', m: 'متوسط', l: 'كبير' }), tokSeg('type.weight', 'سماكة الخط', ['regular', 'medium', 'semibold', 'bold'], { regular: 'عادي', medium: 'متوسط', semibold: 'سميك', bold: 'عريض' })], 'i-font'));
      var st = h('div', { class: 'bld-pgrid c2', 'data-r': 'shape-styles' }); SHAPE_STYLES.forEach(function (s) {
        var on = Object.keys(s[1]).every(function (k) { return tk[k] === s[1][k]; });
        st.appendChild(h('button', { class: 'bld-pick' + (on ? ' on' : ''), 'data-shape-style': s[0], onclick: function () { doOp(core.setTokens(s[1])); renderIdentity(); } }, [h('span', { class: 'bld-shp', style: 'border-radius:' + ({ none: 0, sm: 4, md: 8, lg: 14, pill: 20 }[s[1]['shape.radius']]) + 'px;border-width:' + ({ none: 0, thin: 1, bold: 3 }[s[1]['shape.border']]) + 'px;box-shadow:' + (s[1]['shape.shadow'] === 'none' ? 'none' : '0 4px 10px rgba(0,0,0,.18)') }), h('span', { class: 'pl', text: s[0] })]));
      });
      T.appendChild(sect('أسلوب عام للأشكال', true, [st], 'i-style'));
      T.appendChild(sect('الأزرار والحواف', false, [tokSeg('btn.style', 'شكل الأزرار', ['solid', 'outline', 'soft', 'ghost'], { solid: 'ممتلئ', outline: 'إطار', soft: 'ناعم', ghost: 'شفاف' }), tokSeg('btn.shape', 'زوايا الأزرار', ['square', 'rounded', 'pill'], { square: 'حادة', rounded: 'مستديرة', pill: 'دائرية' }), tokSeg('shape.radius', 'استدارة الزوايا', ['none', 'sm', 'md', 'lg', 'pill'], { none: 'بلا', sm: 'خفيفة', md: 'متوسطة', lg: 'كبيرة', pill: 'دائرية' }), tokSeg('shape.shadow', 'الظل', ['none', 'soft', 'lift'], { none: 'بلا', soft: 'خفيف', lift: 'بارز' }), tokSeg('shape.border', 'الحدود', ['none', 'thin', 'bold'], { none: 'بلا', thin: 'رفيعة', bold: 'سميكة' })], 'i-btn'));
      var rp = h('button', { class: 'bld-btn', 'data-r': 'motion-replay', text: '▶ تجربة الحركة في المعاينة', onclick: function () { replayMotion(); } });
      T.appendChild(sect('الحركة والتفاعل', false, [h('div', { class: 'bld-note', text: 'كل الحركات معطّلة افتراضياً وهادئة، وتتوقف عند الزائر الذي يفضّل تقليل الحركة في جهازه. «إيقاف» في المستوى يوقفها كلها.' }),
        tokSeg('motion.level', 'مستوى الحركة', ['off', 'subtle', 'normal'], { off: 'متوقفة', subtle: 'هادئة', normal: 'عادية' }),
        tokSeg('motion.reveal', 'ظهور الأقسام عند التمرير', ['off', 'fade', 'rise', 'zoom'], { off: 'بلا', fade: 'تلاشٍ', rise: 'صعود', zoom: 'تكبير' }),
        tokSeg('motion.stagger', 'ظهور العناصر تباعاً', ['off', 'on'], { off: 'معطّل', on: 'متتابع' }),
        tokSeg('motion.hover', 'تفاعل عند المرور بالمؤشر', ['none', 'lift', 'scale', 'glow'], { none: 'بلا', lift: 'ارتفاع', scale: 'تكبير', glow: 'توهّج' }),
        tokSeg('motion.micro', 'ضغطة الأزرار', ['off', 'on'], { off: 'بلا', on: 'تفاعلية' }),
        tokSeg('motion.speed', 'سرعة الحركة', ['fast', 'normal', 'slow'], { fast: 'سريعة', normal: 'متوسطة', slow: 'بطيئة' }), h('div', { class: 'bld-f' }, [rp])], 'i-motion'));
      T.appendChild(sect('المسافات وعرض الموقع', false, [tokSeg('space.density', 'كثافة المسافات', ['compact', 'cozy', 'airy'], { compact: 'مدمجة', cozy: 'مريحة', airy: 'واسعة' }), tokSeg('space.container', 'عرض المحتوى', ['narrow', 'normal', 'wide', 'full'], { narrow: 'ضيق', normal: 'عادي', wide: 'واسع', full: 'كامل' }), tokSeg('img.ratio', 'نسبة صور المنتجات', ['1:1', '4:5', '3:4', '16:9'], {}), tokSeg('img.fit', 'احتواء الصور', ['cover', 'contain'], { cover: 'تعبئة', contain: 'احتواء' })], 'i-space'));
      var saved = h('div', { 'data-r': 'identities' });
      d.presets.forEach(function (p) { saved.appendChild(h('div', { class: 'bld-hist', 'data-identity': p.id }, [h('b', { style: 'flex:1', text: p.name }), h('button', { class: 'bld-btn', 'data-apply-identity': p.id, text: 'تطبيق', onclick: function () { doOp(core.applyIdentity(p.id)); renderIdentity(); } }), h('button', { class: 'bld-mini', title: 'حذف', text: '@trash', onclick: function () { doOp(core.removeIdentity(p.id)); renderIdentity(); } })])); });
      var nmIn = h('input', { type: 'text', 'data-r': 'identity-name', maxlength: '40', placeholder: 'اسم الهوية الحالية لحفظها' });
      saved.appendChild(h('div', { class: 'bld-f' }, [nmIn, h('button', { class: 'bld-btn', style: 'margin-top:6px', 'data-r': 'identity-save', text: 'حفظ الهوية الحالية', onclick: function () { var r = doOp(core.saveIdentity(nmIn.value.trim() || 'هويتي')); if (r && r.ok) { toast('تم حفظ الهوية'); renderIdentity(); } } })]));
      T.appendChild(sect('هويات محفوظة', false, [saved], 'i-saved'));
    }

    // تشغيل تجريبي لظهور الأقسام داخل المعاينة (يعرض ما سيراه الزائر عند التمرير)
    function replayMotion() {
      if (!frameReady) return;
      if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { toast('جهازك يطلب تقليل الحركة، لذلك لا تُعرض التجربة'); return; }
      var a = renderer.motionAttrs(core.getDesign()); if (!a.reveal) { toast('فعّلي «ظهور الأقسام عند التمرير» أولاً'); return; }
      var h2 = frameDoc.documentElement, secs = Array.prototype.slice.call(frameDoc.querySelectorAll('.dn-s'));
      secs.forEach(function (s) { s.classList.remove('is-in'); Array.prototype.forEach.call(s.querySelectorAll('.dn-tl,.dn-ben-i,.dn-ts-i,.dn-gl-i,.dnc'), function (c, i) { c.style.setProperty('--i', i); }); });
      h2.setAttribute('data-mo-js', '1'); frameDoc.defaultView.scrollTo(0, 0);
      setTimeout(function () { secs.forEach(function (s, i) { setTimeout(function () { s.classList.add('is-in'); }, i * 220); }); }, 60);
      setTimeout(function () { h2.removeAttribute('data-mo-js'); secs.forEach(function (s) { s.classList.add('is-in'); }); }, secs.length * 220 + 1500);
    }
    // ---------- محرر العناصر المتكررة (مزايا/تصنيفات/آراء/معرض) ----------
    function itemsEl(ins, f, locked) {
      var node = core.find(ins.id).node, box = h('div', { 'data-f': f.key, class: 'bld-items' }), list = (node.p && node.p[f.key]) ? JSON.parse(JSON.stringify(node.p[f.key])) : [];
      function push(rebuild) { var r = core.setProp(ins.id, f.key, list); if (!r.ok) toast(errText(r)); if (rebuild) rebuildList(); }
      var holder = h('div');
      function ctl(name, def, it, i) {
        var c;
        if (def.t === 'enum') { c = h('select', { disabled: locked, 'data-item': i + ':' + name, onchange: function () { it[name] = c.value; push(); } }); def.v.forEach(function (o) { c.appendChild(h('option', { value: o, text: ({ truck: 'توصيل', shield: 'أمان', refresh: 'استرجاع', headset: 'دعم', leaf: 'طبيعي', star: 'نجمة', gift: 'هدية', heart: 'قلب', clock: 'وقت', percent: 'خصم', pill: 'دواء', drop: 'قطرة' })[o] || o })); }); c.value = it[name] || def.v[0]; }
        else if (def.t === 'int') { c = h('input', { type: 'number', disabled: locked, min: def.min, max: def.max, 'data-item': i + ':' + name, value: it[name] === undefined ? '' : it[name], oninput: function () { if (c.value === '') delete it[name]; else it[name] = Number(c.value); push(); } }); }
        else if (def.t === 'go') { c = goSelect(it[name], locked, { 'data-item': i + ':' + name }, function (v) { if (v === '') delete it[name]; else it[name] = v; push(true); }); }
        else { c = h('input', { type: 'text', disabled: locked, 'data-item': i + ':' + name, maxlength: def.max || 300, dir: (def.t === 'image' || def.t === 'go') ? 'ltr' : 'rtl', placeholder: def.t === 'image' ? 'رابط الصورة' : (def.t === 'go' ? 'رابط/صفحة' : ''), value: it[name] || '', oninput: function () { if (c.value === '') delete it[name]; else it[name] = c.value; push(); } }); }
        return h('div', { class: 'ibx-f' }, [h('span', { class: 'ibx-l', text: LABELS_IT[name] || name }), c]);
      }
      var LABELS_IT = { icon: 'الأيقونة', title: 'العنوان', text: 'النص', name: 'الاسم', role: 'الوصف', rating: 'التقييم (1-5)', img: 'رابط الصورة', go: 'الرابط', btn: 'نص الزر', alt: 'وصف الصورة' };
      function rebuildList() {
        holder.innerHTML = '';
        list.forEach(function (it, i) {
          var card = h('div', { class: 'ibx', 'data-item-card': i }, [h('div', { class: 'ibx-h' }, [h('b', { text: 'عنصر ' + (i + 1) }), h('span', { class: 'bld-sp' }),
            h('button', { class: 'bld-mini', disabled: locked || i === 0, title: 'للأعلى', text: '@up', onclick: function () { var t = list[i - 1]; list[i - 1] = list[i]; list[i] = t; push(true); } }),
            h('button', { class: 'bld-mini', disabled: locked || i === list.length - 1, title: 'للأسفل', text: '@down', onclick: function () { var t = list[i + 1]; list[i + 1] = list[i]; list[i] = t; push(true); } }),
            h('button', { class: 'bld-mini', disabled: locked, 'data-item-del': i, title: 'حذف', text: '@trash', onclick: function () { list.splice(i, 1); push(true); } })])]);
          Object.keys(f.itemFields || {}).forEach(function (k) { card.appendChild(ctl(k, f.itemFields[k], it, i)); });
          holder.appendChild(card);
        });
        if (!list.length) holder.appendChild(h('div', { class: 'src', text: 'لا توجد عناصر بعد.' }));
        addBtn.disabled = locked || list.length >= (f.max || 12);
      }
      var addBtn = h('button', { class: 'bld-btn', 'data-item-add': f.key, text: '＋ إضافة عنصر', onclick: function () { var it = {}; Object.keys(f.itemFields || {}).forEach(function (k) { var d0 = f.itemFields[k]; if (d0.t === 'text') it[k] = k === 'title' ? 'عنوان' : ''; if (d0.t === 'enum') it[k] = d0.v[0]; }); Object.keys(it).forEach(function (k) { if (it[k] === '') delete it[k]; });
          if (!Object.keys(it).length) { var tk = Object.keys(f.itemFields || {}).filter(function (k) { return f.itemFields[k].t === 'text'; })[0]; if (tk) it[tk] = tk === 'alt' ? 'صورة جديدة' : 'عنصر جديد'; } list.push(it); push(true); } });
      box.appendChild(holder); box.appendChild(addBtn); rebuildList(); return box;
    }

    // ---------- أجزاء قابلة لإعادة الاستخدام ----------
    function openSavePart(id) {
      var ins = core.inspectorFor(id), nm = h('input', { type: 'text', 'data-r': 'part-name', maxlength: '40', value: (ins && ins.name) || (ins ? ins.label : ''), placeholder: 'اسم الجزء' });
      var m = modal([h('h3', { text: 'حفظ كجزء قابل لإعادة الاستخدام' }), h('p', { class: 'src', text: 'يُحفظ بتصميمه ومحتواه ويظهر في «أجزائي» بمكتبة العناصر، ويمكنكِ إضافته لأي صفحة.' }), nm,
        h('div', { class: 'acts' }, [h('button', { class: 'bld-btn', text: 'إلغاء', onclick: function () { m.close(); } }), h('button', { class: 'bld-btn primary', 'data-r': 'part-save', text: 'حفظ', onclick: function () { var r = doOp(core.savePart(id, nm.value.trim())); if (r && r.ok) { m.close(); toast('تم حفظ الجزء'); } } })])]);
      setTimeout(function () { nm.focus(); nm.select(); }, 30);
    }
    // ---------- مكتبة القوالب الكاملة ----------
    function tplPreview(t) {
      var tmp = BC.create(S, JSON.parse(JSON.stringify(core.getDesign())), { mode: 'free' }); tmp.applyTemplate(t);
      var d = tmp.getDesign(), home = d.pages.filter(function (p) { return p.id === 'home'; })[0], nodes = (home ? home.sections : []).filter(function (n) { return n.t !== 'block'; });
      var out; try { out = renderer.renderEmbed(d, nodes, { editor: true }); } catch (e) { out = { html: '', css: '' }; }
      var fr = h('iframe', { class: 'bld-thf bld-tplf', loading: 'lazy', sandbox: '', tabindex: '-1', 'aria-hidden': 'true', title: 'معاينة ' + t.name });
      fr.srcdoc = '<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><style>html,body{margin:0;pointer-events:none}</style><style>' + renderer.baseCss(d) + out.css + '</style></head><body>' + out.html + '</body></html>';
      return h('span', { class: 'bld-th bld-tpl-th' }, [fr]);
    }
    function renderTemplates() {
      var T = window.DesignTemplates, box = el.tplBox; box.innerHTML = ''; if (!T) { box.appendChild(h('div', { class: 'bld-empty', text: 'مكتبة القوالب غير محمّلة' })); return; }
      var grid = h('div', { class: 'bld-tplg', 'data-r': 'tpl-grid' });
      T.LIST.forEach(function (t) {
        var sw = h('span', { class: 'bld-pal2' }, ['color.primary', 'color.secondary', 'color.accent', 'color.bg', 'color.text'].map(function (k) { return h('i', { style: 'background:' + t.tokens[k] }); }));
        var ap = h('button', { class: 'bld-btn primary', 'data-tpl-apply': t.id, text: 'تطبيق كامل' }), idb = h('button', { class: 'bld-btn', 'data-tpl-identity': t.id, text: 'الهوية فقط' });
        function arm(btn, only, label) {   // تأكيد من خطوتين: لا يُستبدل شيء بنقرة واحدة
          btn.onclick = function () {
            if (!btn.getAttribute('data-armed')) { ap.removeAttribute('data-armed'); idb.removeAttribute('data-armed'); ap.textContent = 'تطبيق كامل'; idb.textContent = 'الهوية فقط'; btn.setAttribute('data-armed', '1'); btn.textContent = only ? 'تأكيد: استبدال الهوية' : 'تأكيد: استبدال الرئيسية والهوية'; return; }
            core.setPage('home'); var r = core.applyTemplate(t, only ? { only: 'identity' } : null);
            if (!r.ok) { toast(errText(r)); return; }
            toast('تم تطبيق قالب «' + t.name + '» — يمكنكِ التراجع بزر ↶');
          };
        }
        arm(ap, false); arm(idb, true);
        grid.appendChild(h('div', { class: 'bld-tpl', 'data-tpl': t.id }, [tplPreview(t), sw, h('div', { class: 'bld-tpl-h' }, [h('b', { text: t.name }), h('small', { text: t.tag })]), h('p', { class: 'src', text: t.desc }), h('div', { class: 'bld-tpl-a' }, [ap, idb])]));
      });
      box.appendChild(h('div', { class: 'bld-note', text: 'اختاري شخصية متجرك. «تطبيق كامل» يستبدل أقسام الرئيسية والهوية والبطاقات (الصفحات الأخرى والمنتجات تبقى)، و«الهوية فقط» يغيّر الألوان والخطوط والأشكال. يمكنكِ التراجع بعد التطبيق.' })); box.appendChild(grid);
    }
    function partsEl() {
      var d = core.getDesign(), box = h('div', { 'data-r': 'parts' });
      if (!d.parts.length) { box.appendChild(h('div', { class: 'bld-lib-g', text: 'أجزائي: احفظي أي قسم من زر في الشريط العائم لتعيدي استخدامه.' })); return box; }
      box.appendChild(h('div', { class: 'bld-lib-g', text: 'أجزائي' }));
      d.parts.forEach(function (p) {
        if (!p.node) return;
        box.appendChild(h('div', { class: 'bld-hist', style: 'padding:6px 12px', 'data-part': p.id }, [h('b', { style: 'flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis', text: p.name }),
          h('button', { class: 'bld-btn', 'data-insert-part': p.id, text: 'إضافة', onclick: function () { var t = insertionFor(p.node.t); if (!t) { toast('لا يمكن إضافته هنا — حدّدي مكاناً مناسباً'); return; } doOp(core.insertPart(p.id, t.parentRef, t.index)); } }),
          h('button', { class: 'bld-mini', title: 'حذف الجزء', text: '@trash', onclick: function () { doOp(core.removePart(p.id)); renderNav(); } })]));
      });
      return box;
    }

    function metaText(f, dev) {
      var ov = dev === 'desktop' ? f.overridden : f.overridden;
      if (ov) return ['مخصّص', true];
      return [f.source ? SRC_LABEL[f.source] || f.source : 'افتراضي', false];
    }
    // قائمة الروابط: مسارات المتجر + صفحاتي (page:slug) + رابط خارجي/اتصال عبر نافذة صغيرة
    function goSelect(cur, locked, attrs, onPick) {
      var sel = h('select', Object.assign({ disabled: locked }, attrs || {})), pages = core.getDesign().pages.filter(function (p) { return p.kind !== 'system'; });
      sel.appendChild(h('option', { value: '', text: '— بلا رابط —' }));
      var g1 = h('optgroup', { label: 'صفحات المتجر' }); Object.keys(ROUTE_LABELS).forEach(function (rt) { g1.appendChild(h('option', { value: rt, text: ROUTE_LABELS[rt] })); }); sel.appendChild(g1);
      if (pages.length) { var g2 = h('optgroup', { label: 'صفحاتي' }); pages.forEach(function (p) { g2.appendChild(h('option', { value: 'page:' + p.slug, text: p.title })); }); sel.appendChild(g2); }
      sel.appendChild(h('option', { value: '__ext', text: 'رابط خارجي (https) أو اتصال…' }));
      if (cur && !sel.querySelector('option[value="' + String(cur).replace(/"/g, '') + '"]')) sel.insertBefore(h('option', { value: cur, text: cur }), sel.lastChild);
      sel.value = cur || '';
      sel.onchange = function () {
        var v = sel.value;
        if (v === '__ext') { v = (prompt('اكتبي الرابط (يبدأ بـ https://) أو رقم اتصال (tel:+9665…)', cur && /^(https:|tel:)/.test(cur) ? cur : 'https://') || '').trim(); if (!v) { sel.value = cur || ''; return; } }
        onPick(v);
      };
      return sel;
    }
    function fieldEl(ins, f) {
      var st = core.getState(), dev = st.device, locked = ins.locked || ins.lockedByParent;
      var wrap = h('div', { class: 'bld-f', 'data-field': f.key });
      var src = h('span', { class: 'src' }), reset = h('button', { class: 'bld-mini', 'data-reset': f.key, title: 'إعادة للوراثة', 'aria-label': 'إعادة للوراثة', text: '↺', onclick: function () { doOp(core.resetProp(ins.id, f.key, dev)); renderInspector(); } });
      wrap.appendChild(h('label', null, [f.label, h('span', null, [src, reset])]));
      function commit(v, ctl) { var r = core.setProp(ins.id, f.key, v, dev); if (!r.ok) { if (ctl) ctl.classList.add('bad'); toast(errText(r)); } else if (ctl) ctl.classList.remove('bad'); return r; }
      var cur = dev === 'desktop' ? f.value : f.deviceValue, eff = f.effective, ctl;
      if (f.type === 'enum') {
        ctl = h('select', { 'data-f': f.key, disabled: locked, onchange: function () { commit(ctl.value, ctl); } });
        ctl.appendChild(h('option', { value: '', text: '— موروث —' }));
        f.options.forEach(function (op) { ctl.appendChild(h('option', { value: op, text: OPT_LABELS[op] || op })); });
        ctl.value = cur === undefined ? '' : cur;
        ctl.onchange = function () { if (ctl.value === '') doOp(core.resetProp(ins.id, f.key, dev)); else commit(ctl.value, ctl); };
      } else if (f.type === 'hex') {
        var inp = h('input', { type: 'color', 'data-f': f.key, disabled: locked, value: /^#[0-9a-fA-F]{6}$/.test(eff || '') ? String(eff).toLowerCase() : '#ffffff', oninput: function () { commit(inp.value, inp); } });
        ctl = h('div', { class: 'line' }, [inp]);
      } else if (f.type === 'int') {
        ctl = h('input', { type: 'number', 'data-f': f.key, disabled: locked, min: f.min, max: f.max, value: cur === undefined ? '' : cur, placeholder: eff === undefined ? '' : String(eff), oninput: function () { if (ctl.value === '') doOp(core.resetProp(ins.id, f.key, dev)); else commit(Number(ctl.value), ctl); } });
      } else if (f.type === 'bool') {
        ctl = h('input', { type: 'checkbox', 'data-f': f.key, disabled: locked, onchange: function () { commit(ctl.checked, ctl); } }); ctl.checked = cur === true || (cur === undefined && eff === true);
      } else if (f.type === 'mtext') {
        ctl = h('textarea', { 'data-f': f.key, disabled: locked, maxlength: f.max, oninput: function () { commit(ctl.value, ctl); } }); ctl.value = cur === undefined ? '' : cur;
      } else if (f.type === 'text' || f.type === 'image') {
        ctl = h('input', { type: 'text', 'data-f': f.key, disabled: locked, maxlength: f.max || 300, placeholder: f.type === 'image' ? 'رابط الصورة (من صور متجرك)' : '', dir: f.type === 'image' ? 'ltr' : 'rtl', value: cur === undefined ? '' : cur, oninput: function () { if (ctl.value === '' && f.type === 'image') doOp(core.resetProp(ins.id, f.key, dev)); else commit(ctl.value, ctl); } });
      } else if (f.type === 'go') {
        ctl = goSelect(cur, locked, { 'data-f': f.key }, function (v) { if (v === '') doOp(core.resetProp(ins.id, f.key, dev)); else { var r = commit(v, ctl); if (!r.ok) ctl.value = cur || ''; } });
      } else if (f.type === 'cardref') {
        ctl = h('select', { 'data-f': f.key, disabled: locked });
        f.options.forEach(function (id, i) { ctl.appendChild(h('option', { value: id, text: f.optionLabels[i] || id })); });
        ctl.value = cur === undefined ? (f.options[0] || '') : cur; ctl.onchange = function () { commit(ctl.value, ctl); };
      } else if (f.type === 'bind') {
        ctl = bindEl(function (v) { return core.setProp(ins.id, f.key, v, core.getState().device); }, f.key, cur, locked);
      } else if (f.type === 'items') {
        ctl = itemsEl(ins, f, locked);
      } else if (f.type === 'block') {
        ctl = h('div', { class: 'src', text: String(cur || '') });
      } else { ctl = h('div', { class: 'src', text: 'غير مدعوم' }); }
      wrap.appendChild(ctl);
      fieldCtl[f.key] = { src: src, reset: reset, f: f };
      applyMeta(f, src, reset, dev);
      return wrap;
    }
    function applyMeta(f, src, reset, dev) {
      var m = metaText(f, dev); src.textContent = m[0]; src.classList.toggle('ov', m[1]); reset.style.display = f.overridden ? '' : 'none';
    }
    var BIND_SHOWN = ['all', 'bestsellers', 'new', 'offers', 'brand', 'category', 'related'];   // المصادر المدعومة فعلياً بالمتجر
    function bindEl(apply, key, cur, locked) {
      var b = Object.assign({ src: 'bestsellers', sort: 'default', limit: 8 }, cur || {}), box = h('div', { 'data-f': key });
      function push() { var v = { src: b.src, sort: b.sort, limit: b.limit }; if (b.src === 'brand' || b.src === 'category') v.ref = b.ref || ''; var r = apply(v); if (!r.ok && !(b.src === 'brand' || b.src === 'category')) toast(errText(r)); }
      var srcSel = h('select', { 'data-bind': 'src', disabled: locked, onchange: function () { b.src = srcSel.value; refRow.style.display = (b.src === 'brand' || b.src === 'category') ? '' : 'none'; push(); } });
      BIND_SHOWN.forEach(function (s) { srcSel.appendChild(h('option', { value: s, text: BIND_LABELS[s] || s })); }); srcSel.value = b.src;
      var refIn = h('input', { type: 'text', 'data-bind': 'ref', disabled: locked, dir: 'auto', placeholder: 'اسم الماركة كما في المنتجات / معرّف التصنيف', value: b.ref || '', oninput: function () { b.ref = refIn.value.trim(); push(); } });
      var refRow = h('div', { style: 'margin-top:6px;display:' + ((b.src === 'brand' || b.src === 'category') ? '' : 'none') }, [refIn]);
      var sortSel = h('select', { 'data-bind': 'sort', disabled: locked, style: 'margin-top:6px', onchange: function () { b.sort = sortSel.value; push(); } });
      S.BIND_SOURCES && ['default', 'newest', 'price-asc', 'price-desc', 'discount'].forEach(function (s) { sortSel.appendChild(h('option', { value: s, text: SORT_LABELS[s] })); }); sortSel.value = b.sort;
      var lim = h('input', { type: 'number', 'data-bind': 'limit', disabled: locked, min: 1, max: 48, style: 'margin-top:6px', value: b.limit, oninput: function () { b.limit = Math.max(1, Math.min(48, Number(lim.value) || 1)); push(); } });
      [srcSel, refRow, sortSel, lim].forEach(function (x) { box.appendChild(x); });
      return box;
    }
    // تحديث المصدر/زر الإعادة بلا إعادة بناء الحقول (حتى لا يفقد المستخدم المؤشر أثناء الكتابة)
    function renderInspectorValues() {
      var st = core.getState(); if (!st.selectedId) return;
      var ins = core.inspectorFor(st.selectedId); if (!ins) return;
      ins.fields.forEach(function (f) { var c = fieldCtl[f.key]; if (c) { c.f = f; applyMeta(f, c.src, c.reset, st.device); } });
    }


    // ---------- أدوات التسوق: صفحة المنتجات + شريط السلة ----------
    function openShop() {
      var d = core.getDesign(), body = h('div', { 'data-r': 'shop-body' }), m;
      function fld(label, ctl) { return h('div', { class: 'bld-f' }, [h('label', null, [label]), ctl]); }
      function sel(key, group, opts, apply) {
        var c = h('select', { 'data-shop': group + '.' + key, onchange: function () { doOp(apply(key, c.value)); } });
        opts.forEach(function (o) { c.appendChild(h('option', { value: o[0], text: o[1] })); }); c.value = String(d[group][key]); return c;
      }
      function chk(key, group, apply) { var c = h('input', { type: 'checkbox', 'data-shop': group + '.' + key, onchange: function () { doOp(apply(key, c.checked)); } }); c.checked = !!d[group][key]; return c; }
      var L = function (k, v) { var p = {}; p[k] = v; return core.setListing(p); }, C = function (k, v) { var p = {}; p[k] = v; return core.setCartBar(p); };
      body.appendChild(h('div', { class: 'bld-g', text: 'صفحة المنتجات (كل المنتجات / التصنيفات / البحث)' }));
      body.appendChild(fld('تفعيل أدوات التصفية', chk('on', 'listing', L)));
      body.appendChild(fld('تبويبات التصفية', sel('chips', 'listing', [['categories', 'حسب التصنيف'], ['brands', 'حسب الماركة'], ['off', 'بدون']], L)));
      body.appendChild(fld('شكل التبويبات', sel('style', 'listing', [['pills', 'أقراص'], ['underline', 'خط سفلي'], ['boxed', 'مربعات']], L)));
      body.appendChild(fld('عدد المنتجات بجانب كل تبويب', chk('counts', 'listing', L)));
      body.appendChild(fld('قائمة الترتيب (الأحدث/السعر/الخصم)', chk('sort', 'listing', L)));
      body.appendChild(fld('الترقيم', sel('pager', 'listing', [['pages', 'أرقام صفحات'], ['more', 'زر «عرض المزيد»'], ['off', 'بدون (الكل)']], L)));
      var pp = h('input', { type: 'number', 'data-shop': 'listing.perPage', min: 4, max: 48, value: d.listing.perPage, oninput: function () { var n = Math.max(4, Math.min(48, Number(pp.value) || 12)); doOp(L('perPage', n)); } });
      body.appendChild(fld('منتجات بالصفحة الواحدة', pp));
      body.appendChild(h('div', { class: 'bld-g', text: 'شريط السلة الثابت (أسفل الشاشة)' }));
      body.appendChild(fld('تفعيل الشريط', chk('on', 'cartBar', C)));
      body.appendChild(fld('الشكل', sel('style', 'cartBar', [['bar', 'شريط عريض'], ['pill', 'حبّة عائمة'], ['compact', 'مدمج']], C)));
      var lb = h('input', { type: 'text', 'data-shop': 'cartBar.label', maxlength: '20', value: d.cartBar.label, oninput: function () { if (lb.value.trim()) doOp(C('label', lb.value.trim())); } });
      body.appendChild(fld('نص الزر', lb)); body.appendChild(fld('إظهار المجموع', chk('showTotal', 'cartBar', C)));
      body.appendChild(h('div', { class: 'src', style: 'padding:8px 12px', text: 'تظهر هذه الأدوات في المتجر بعد «نشر». الشريط يظهر فقط حين تكون السلة غير فارغة.' }));
      m = modal([h('h3', { text: 'أدوات التسوق' }), body, h('div', { class: 'acts' }, [h('button', { class: 'bld-btn primary', 'data-r': 'shop-close', text: 'تم', onclick: function () { m.close(); } })])]);
    }

    // ---------- استوديو البطاقات ----------
    var cardsStudio = null;
    function openCards() {
      if (!GLOBAL.BuilderCards || !DC) { toast('ملفات استوديو البطاقات غير محمَّلة'); return; }
      if (cardsStudio) return;
      cardsStudio = GLOBAL.BuilderCards.open({ core: core, S: S, DC: DC, DR: DR, renderer: renderer, h: h, toast: toast, host: root, onClose: function () { cardsStudio = null; } });
    }

    // ---------- الصفحات: خصائص الصفحة + نافذة الإدارة ----------
    function pageMetaEl(ins) {
      var pm = ins.page, box = h('div', { 'data-r': 'page-meta' }), sys = pm.system;
      function fld(label, ctl) { return h('div', { class: 'bld-f' }, [h('label', null, [label]), ctl]); }
      function upd(patch, ctl) { var r = core.updatePage(pm.id, patch); if (!r.ok) { if (ctl) ctl.classList.add('bad'); toast(errText(r)); } else if (ctl) ctl.classList.remove('bad'); return r; }
      box.appendChild(h('div', { class: 'bld-g', text: 'الصفحة' }));
      var title = h('input', { type: 'text', 'data-f': 'page-title', maxlength: '60', value: pm.title, disabled: sys, oninput: function () { if (title.value.trim()) upd({ title: title.value.trim() }, title); } });
      box.appendChild(fld('اسم الصفحة', title));
      if (sys) {
        box.appendChild(h('div', { class: 'bld-f' }, [h('div', { class: 'src', text: pm.id === 'home' ? 'الرئيسية: الأقسام الجديدة تُدرَج بين كتل الرئيسية الحالية (محتوى الكتل القديمة يُعدَّل من الاستوديو).' : 'صفحة نظام: أقسامك تظهر أعلى المحتوى الأصلي للصفحة دون تغييره.' })]));
      } else {
        var slug = h('input', { type: 'text', 'data-f': 'page-slug', dir: 'ltr', maxlength: '48', value: pm.slug, onchange: function () { var r = upd({ slug: slug.value.trim() }, slug); if (!r.ok) slug.value = core.pageMeta(pm.id).slug; else { toast('تم تغيير الرابط' + (pm.refs ? ' وتحديث ' + pm.refs + ' رابط داخلي' : '')); renderInspector(); } } });
        box.appendChild(fld('رابط الصفحة (#pg=…)', slug));
        box.appendChild(h('div', { class: 'bld-f' }, [h('div', { class: 'src', dir: 'ltr', text: '#pg=' + pm.slug + (pm.refs ? '   —   ' + pm.refs + ' رابط داخلي يشير إليها' : '') })]));
        var vis = h('input', { type: 'checkbox', 'data-f': 'page-visible', onchange: function () { upd({ visible: vis.checked }, vis); } }); vis.checked = pm.visible;
        box.appendChild(h('div', { class: 'bld-f' }, [h('label', null, ['ظاهرة للزبائن', vis])]));
        var navOn = h('input', { type: 'checkbox', 'data-f': 'page-nav', onchange: function () { upd({ nav: { on: navOn.checked } }, navOn); } }); navOn.checked = pm.nav.on;
        box.appendChild(h('div', { class: 'bld-f' }, [h('label', null, ['إظهار بقائمة التنقل', navOn])]));
        var navLabel = h('input', { type: 'text', 'data-f': 'page-nav-label', maxlength: '24', placeholder: 'اسم القائمة (اختياري)', value: pm.nav.label, oninput: function () { upd({ nav: { label: navLabel.value } }, navLabel); } });
        var navOrd = h('input', { type: 'number', 'data-f': 'page-nav-order', min: 0, max: 99, value: pm.nav.order, style: 'margin-top:6px', oninput: function () { upd({ nav: { order: Number(navOrd.value) } }, navOrd); } });
        box.appendChild(h('div', { class: 'bld-f' }, [h('label', null, ['ترتيب بالقائمة (الأصغر أولاً)']), navLabel, navOrd]));
        if (pm.kind === 'dynamic') {
          box.appendChild(h('div', { class: 'bld-g', text: 'ربط المنتجات (ديناميكية)' }));
          box.appendChild(h('div', { class: 'bld-f' }, [bindEl(function (v) { return core.updatePage(pm.id, { bind: v }); }, 'page-bind', pm.bind, false)]));
        }
        var acts = h('div', { class: 'bld-f line' }, [
          h('button', { class: 'bld-btn', 'data-r': 'page-dup', text: '⧉ تكرار الصفحة', onclick: function () { var r = doOp(core.duplicatePage(pm.id)); if (r && r.ok) core.select(r.id); } }),
          h('button', { class: 'bld-btn danger', 'data-r': 'page-del', text: 'حذف الصفحة', onclick: function () { confirmDeletePage(pm); } })]);
        box.appendChild(acts);
      }
      return box;
    }
    function confirmDeletePage(pm) {
      var m = modal([h('h3', { text: 'حذف الصفحة؟' }), h('p', { text: 'سيُحذف «' + pm.title + '» بكل أقسامه نهائياً من المسودة (يمكنكِ التراجع بزر ↶).' + (pm.refs ? ' تنبيه: ' + pm.refs + ' رابط داخلي يشير إليها وسيعرض «الصفحة غير متاحة».' : '') }),
        h('div', { class: 'acts' }, [h('button', { class: 'bld-btn', text: 'إلغاء', onclick: function () { m.close(); } }), h('button', { class: 'bld-btn danger', 'data-r': 'page-del-confirm', text: 'حذف', onclick: function () { m.close(); doOp(core.removePage(pm.id)); } })])]);
    }
    function openPages() {
      var d = core.getDesign(), list = h('div', { 'data-r': 'pages-list' }), st = core.getState(), m;
      d.pages.forEach(function (p) {
        var meta = core.pageMeta(p.id), row = h('div', { class: 'bld-hist', 'data-page': p.id }, [
          h('div', { style: 'flex:1;min-width:0' }, [h('b', { text: pageName(p) }), h('div', { class: 'src', text: (p.kind === 'system' ? 'صفحة نظام' : (p.kind === 'dynamic' ? 'ديناميكية' : 'حرة')) + ' • ' + p.sections.length + ' قسم' + (p.kind !== 'system' && !p.visible ? ' • مخفية' : '') + (p.nav && p.nav.on ? ' • بالقائمة' : '') })]),
          h('button', { class: 'bld-btn' + (p.id === st.pageId ? ' on' : ''), 'data-open': p.id, text: 'فتح', onclick: function () { core.setPage(p.id); core.select(p.id); m.close(); } })]);
        void meta; list.appendChild(row);
      });
      var title = h('input', { type: 'text', 'data-r': 'new-page-title', maxlength: '60', placeholder: 'اسم الصفحة الجديدة (مثال: من نحن)' });
      var kind = h('select', { 'data-r': 'new-page-kind' }, [h('option', { value: 'editorial', text: 'صفحة حرة (نصوص وصور وأزرار)' }), h('option', { value: 'dynamic', text: 'صفحة ديناميكية (منتجات حسب ماركة/تصنيف/عروض)' })]);
      var add = h('button', { class: 'bld-btn primary', 'data-r': 'new-page-add', text: 'إنشاء صفحة', onclick: function () { var r = core.addPage({ kind: kind.value, title: title.value.trim() || undefined }); if (r.ok) { m.close(); core.select(r.id); } else toast(errText(r)); } });
      m = modal([h('h3', { text: 'صفحات المتجر' }), list, h('div', { class: 'bld-g', text: 'صفحة جديدة' }), h('div', { class: 'bld-f' }, [title, h('div', { style: 'height:6px' }), kind]), h('div', { class: 'acts' }, [h('button', { class: 'bld-btn', text: 'إغلاق', onclick: function () { m.close(); } }), add])]);
    }

    // ---------- الحفظ التلقائي / النشر / السجل ----------
    function setStatus(s) { status = s; renderStatus(); }
    function scheduleSave() {
      setStatus('dirty'); clearTimeout(saveTimer);
      saveTimer = setTimeout(doSave, SAVE_MS);
    }
    async function doSave() {
      clearTimeout(saveTimer); saveTimer = null;
      if (destroyed) return true;
      if (saving) { saveAgain = true; return false; }
      saving = true; setStatus('saving');
      var snapshot = JSON.stringify(core.getDesign()), res;
      try { res = await api.saveDraft(JSON.parse(snapshot), baseRev); } catch (e) { res = { ok: false, status: 0, json: { message: 'لا يوجد اتصال' } }; }
      saving = false;
      if (res.ok && res.json && res.json.success) {
        baseRev = res.json.rev; lastSaveErr = '';
        if (saveAgain || JSON.stringify(core.getDesign()) !== snapshot) { saveAgain = false; scheduleSave(); } else setStatus('saved');
        return true;
      }
      if (res.status === 409 && res.json && res.json.error === 'conflict') { setStatus('conflict'); openConflict(res.json.currentRev); return false; }
      lastSaveErr = (res.json && res.json.message) || 'تعذر الاتصال'; setStatus('error');
      if (!destroyed) saveTimer = setTimeout(doSave, Math.max(SAVE_MS * 4, 4000));
      return false;
    }
    async function flush() { if (saveTimer || status === 'dirty' || saveAgain) { var ok = await doSave(); return ok; } while (saving) await new Promise(function (r) { setTimeout(r, 20); }); return status === 'saved'; }
    function modal(content) {
      var m = h('div', { class: 'bld-modal', role: 'dialog', 'aria-modal': 'true' }, [h('div', null, content)]); root.appendChild(m);
      return { el: m, close: function () { if (m.parentNode) m.parentNode.removeChild(m); } };
    }
    function openConflict(serverRev) {
      var m = modal([h('h3', { text: 'تغيّرت المسودة من مكان آخر' }), h('p', { text: 'يوجد تعديل أحدث على هذه المسودة (من تبويب أو جهاز آخر). اختاري كيف تتابعين.' }),
        h('div', { class: 'acts' }, [
          h('button', { class: 'bld-btn', 'data-r': 'conflict-load', text: 'تحميل نسخة السيرفر', onclick: async function () { m.close(); await loadFromServer(); } }),
          h('button', { class: 'bld-btn danger', 'data-r': 'conflict-overwrite', text: 'الكتابة فوقها بتعديلاتي', onclick: function () { baseRev = serverRev; m.close(); setStatus('dirty'); doSave(); } })])]);
    }
    async function openPublish() {
      var ok = await flush(); if (!ok) { toast('احفظي المسودة أولاً (تعذر الحفظ)'); return; }
      var note = h('input', { type: 'text', 'data-r': 'publish-note', maxlength: '60', placeholder: 'ملاحظة (اختياري) تظهر في السجل' });
      var go = h('button', { class: 'bld-btn primary', 'data-r': 'publish-confirm', text: 'نشر الآن', onclick: async function () {
        go.disabled = true; go.textContent = '⏳ جارٍ النشر…';
        var res; try { res = await api.publish(baseRev, note.value); } catch (e) { res = { ok: false, json: {} }; }
        m.close();
        if (res.ok && res.json && res.json.success) { publishedJson = JSON.stringify(core.getDesign()); publishedVer = res.json.version; renderTop(); await publishLookToo(); renderTop(); toast('تم النشر (نسخة ' + res.json.version + ')'); }
        else if (res.json && res.json.error === 'conflict') { setStatus('conflict'); openConflict(res.json.currentRev); }
        else toast((res.json && res.json.message) || 'تعذر النشر');
      } });
      var m = modal([h('h3', { text: 'نشر التصميم' }), h('p', { text: 'سيُحفظ هذا التصميم كنسخة منشورة جديدة ويُضاف إلى السجل.' }), note, h('div', { class: 'acts' }, [h('button', { class: 'bld-btn', text: 'إلغاء', onclick: function () { m.close(); } }), go])]);
    }
    async function openHistory() {
      var res; try { res = await api.history(); } catch (e) { res = { ok: false, json: {} }; }
      var items = res.ok && res.json && res.json.items ? res.json.items : [];
      var list = h('div', { 'data-r': 'history-list' });
      if (!items.length) list.appendChild(h('div', { class: 'bld-empty', text: 'لا توجد نسخ منشورة بعد.' }));
      items.forEach(function (it) {
        list.appendChild(h('div', { class: 'bld-hist', 'data-version': it.version }, [h('div', { style: 'flex:1' }, [h('b', { text: 'نسخة ' + it.version }), h('div', { class: 'src', text: new Date(it.at).toLocaleString('ar') + (it.note ? ' — ' + it.note : '') })]),
          h('button', { class: 'bld-btn', 'data-restore': it.version, text: 'استرجاع إلى المسودة', onclick: async function () {
            var r; try { r = await api.restore(it.version); } catch (e) { r = { ok: false, json: {} }; }
            m.close();
            if (r.ok && r.json && r.json.success) { baseRev = r.json.rev; core.replaceDesign(r.json.design, true); setStatus('saved'); toast('تم الاسترجاع إلى المسودة — انشريها لاعتمادها'); } else toast((r.json && r.json.message) || 'تعذر الاسترجاع');
          } })]));
      });
      var m = modal([h('h3', { text: 'سجل النسخ المنشورة' }), list, h('div', { class: 'acts' }, [h('button', { class: 'bld-btn', text: 'إغلاق', onclick: function () { m.close(); } })])]);
    }
    async function loadFromServer() {
      var res = await api.load();
      if (!res.ok || !res.json || !res.json.success) { toast('تعذر تحميل التصميم'); return false; }
      var j = res.json, d = (j.draft && j.draft.design) || (j.published && j.published.design) || (j.seed && j.seed.design) || null;
      baseRev = j.draft ? j.draft.rev : 0; publishedJson = null; publishedVer = 0;
      if (j.published && j.published.design) { try { publishedJson = JSON.stringify(S.normalizeDesign(j.published.design).design); publishedVer = j.published.version; } catch (e) { publishedJson = null; } }
      if (core) core.replaceDesign(d, true); else core = BC.create(S, d, { mode: 'free' });
      return true;
    }
    function close() {
      flush().then(function (ok) { if (!ok && core.getState().dirty && !confirm('لم تُحفظ آخر التعديلات. إغلاق على أي حال؟')) return; destroy(); if (o.onClose) o.onClose(); });
    }

    // ---------- اختصارات لوحة المفاتيح ----------
    function onKey(e) {
      if (destroyed) return;
      var tag = (e.target && e.target.tagName || '').toLowerCase(), typing = tag === 'input' || tag === 'textarea' || tag === 'select' || (e.target && e.target.isContentEditable);
      var mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); if (e.shiftKey) core.redo(); else core.undo(); }
      else if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); core.redo(); }
      else if (!typing && mod && e.key.toLowerCase() === 'd') { e.preventDefault(); var id = core.getState().selectedId; if (id) doOp(core.duplicate(id)); }
      else if (!typing && (e.key === 'Delete' || e.key === 'Backspace')) { var sid = core.getState().selectedId; if (sid && core.find(sid) && !core.find(sid).isPage) { e.preventDefault(); doOp(core.remove(sid)); } }
      else if (!typing && e.key === 'Escape') core.select(null);
    }
    document.addEventListener('keydown', onKey); window.addEventListener('resize', positionToolbar);

    // ---------- ربط الحالة ----------
    function wireCore() {
      core.subscribe(function (e) {
        if (destroyed) return;
        if (e.type === 'change') {
          if (e.reason === 'load') { renderAll(); return; }
          renderCanvas(); renderNav(); if (e.reason === 'prop' || e.reason === 'rename' || e.reason === 'reset' || e.reason === 'page-update') renderInspectorValues(); else renderInspector();
          renderTop(); scheduleSave(); schedulePush();
        } else if (e.type === 'select') { if (core.getState().selectedId) { inspMode = 'element'; if (previewMode === 'real') revealInReal(core.getState().selectedId); } markSelection(); revealSelected(); renderToolbar(); renderNav(); renderInspector(); renderTop(); if (root.getAttribute('data-tab') === 'nav' && false) { /* لا شيء */ } }
        else if (e.type === 'view') { renderCanvas(); renderNav(); renderInspector(); renderTop(); setTimeout(positionToolbar, 260); syncRealDevice(); }
        else if (e.type === 'history') renderTop();
      });
    }

    // ---------- دمج الاستوديو الاعتيادي: إعدادات الموقع + معاينة المتجر الحقيقي داخل هذا المحرر ----------
    var legacy = { adopted: [] }, sideTab = 'page', previewMode = 'edit', lookObs = null;
    function adopt(node, to) { if (node && to && node.parentNode !== to) { legacy.adopted.push({ node: node, parent: node.parentNode, next: node.nextSibling }); to.appendChild(node); } }
    function releaseLegacy() { legacy.adopted.reverse().forEach(function (a) { try { if (a.parent) a.parent.insertBefore(a.node, a.next && a.next.parentNode === a.parent ? a.next : null); } catch (e) { /* لا شيء */ } }); legacy.adopted = []; if (lookObs) { lookObs.disconnect(); lookObs = null; } }
    function lookDirty() { var d = document.getElementById('studioDirty'); return !!(d && d.style.display !== 'none' && getComputedStyle(d).display !== 'none'); }
    function adoptLegacy() {
      var ctl = document.getElementById('studioControls'), wrap = document.getElementById('studioFrameWrap');
      if (ctl) adopt(ctl, el.siteBox); else el.siteBox.appendChild(h('div', { class: 'bld-empty', text: 'إعدادات المظهر تظهر هنا داخل لوحة الأدمن.' }));
      if (wrap) adopt(wrap, el.realBox);
      hasLegacy = !!wrap; if (hasLegacy) { el.pmode.style.display = 'none'; }
      var dirty = document.getElementById('studioDirty'); if (dirty && window.MutationObserver) { lookObs = new MutationObserver(function () { renderTop(); }); lookObs.observe(dirty, { attributes: true, attributeFilter: ['style', 'class'] }); }
    }
    var hasLegacy = false, built = {};
    function setSideTab(t) {
      sideTab = t; var boxes = { page: el.pageBox, site: el.siteBox, products: el.prodBox, templates: el.tplBox, identity: el.idBox };
      Object.keys(boxes).forEach(function (k) { boxes[k].style.display = k === t ? '' : 'none'; });
      Array.prototype.forEach.call(el.sideTabs.children, function (b) { b.classList.toggle('on', b.getAttribute('data-stab') === t); });
      if (t === 'products') { if (!built.products) { renderProducts(); built.products = true; } refreshProdSel(); navForArea(); }
      if (t === 'templates' && !built.templates) { renderTemplates(); built.templates = true; }
      if (t === 'identity') renderIdentity();
      // المتجر الحقيقي هو المعاينة الوحيدة داخل لوحة الأدمن؛ «تحرير» يبقى فقط حين لا تتوفر أدوات الاستوديو (بيئة الاختبار)
      if (hasLegacy) setPreviewMode('real'); else setPreviewMode(t === 'site' ? 'real' : 'edit');
    }
    // ---------- تبويب المنتجات: أشكال بطاقات حقيقية لكل منطقة، تُطبَّق على المتجر الحقيقي فوراً ----------
    var AREAS = [['*', 'كل المناطق'], ['best-sellers', 'الأكثر مبيعاً'], ['new-arrivals', 'وصل حديثاً'], ['offers', 'العروض'], ['related', 'المنتجات المشابهة'], ['listing', 'صفحة المنتجات'], ['search', 'نتائج البحث'], ['wishlist', 'المفضلة']], prodArea = '*';
    function layoutOfRole(r) { var d = core.getDesign(), id = d.roles && d.roles[r], c = id && d.cards.filter(function (x) { return x.id === id; })[0]; return c ? c.layout : 'classic'; }
    function layoutOfArea(a) { if (a !== '*') return layoutOfRole(a); var all = S.CARD_ROLES.map(layoutOfRole); return all.every(function (x) { return x === all[0]; }) ? all[0] : null; }
    function refreshProdSel() {
      var cur = layoutOfArea(prodArea);
      Array.prototype.forEach.call(el.prodBox.querySelectorAll('[data-area]'), function (b) { b.classList.toggle('on', b.getAttribute('data-area') === prodArea); });
      Array.prototype.forEach.call(el.prodBox.querySelectorAll('[data-pcard]'), function (b) { b.classList.toggle('on', b.getAttribute('data-pcard') === cur); });
      var hint = el.prodBox.querySelector('[data-r=prod-hint]'); if (hint) hint.textContent = cur === null ? 'المناطق تستعمل أشكالاً مختلفة الآن؛ اختيار شكل يوحّدها كلها.' : 'الشكل الحالي: ' + ((S.CARD_LAYOUTS[cur] && S.CARD_LAYOUTS[cur].label) || 'الافتراضي');
    }
    function navReal(fn) { var f = document.getElementById('studioFrame'); try { var w = f && f.contentWindow; if (w) fn(w); } catch (e) { /* لا شيء */ } }
    function navForArea() {   // يفتح في المتجر الحقيقي الصفحة التي تظهر فيها المنطقة المختارة
      if (previewMode !== 'real' && hasLegacy === false) return;
      navReal(function (w) {
        if (prodArea === 'listing' && w.showView) w.showView('products'); else if (prodArea === 'wishlist' && w.showView) w.showView('wishlist');
        else if (prodArea === 'related' && w.openProduct && w.products && w.products[0]) w.openProduct(w.products[0].id); else if (w.showView && prodArea !== 'search') w.showView('home');
      });
    }
    function renderProducts() {
      var box = el.prodBox; box.innerHTML = '';
      box.appendChild(h('div', { class: 'bld-note', text: 'اختاري المنطقة ثم شكل البطاقة، ويتغير متجرك الحقيقي فوراً.' }));
      box.appendChild(h('div', { class: 'bld-areas', 'data-r': 'prod-areas' }, AREAS.map(function (a) { return h('button', { 'data-area': a[0], text: a[1], onclick: function () { prodArea = a[0]; refreshProdSel(); navForArea(); } }); })));
      box.appendChild(h('div', { class: 'src', 'data-r': 'prod-hint', style: 'padding:0 14px 6px' }));
      var grid = h('div', { class: 'bld-pgrid', 'data-r': 'prod-gallery' });
      Object.keys(S.CARD_LAYOUTS).forEach(function (lay) {
        var th = thumbEl({ id: 'x', t: 'collection', p: { layout: 'grid', cols: 2, bind: { src: 'bestsellers', sort: 'default', limit: 2 }, card: 'th-card', padY: '0', gap: 's' } }, function (n, dd) {
          dd.cards.push({ id: 'th-card', name: 'x', layout: lay, p: {}, comps: S.CARD_LAYOUTS[lay].comps.map(function (c) { return { c: c, on: true, p: {} }; }) });
        });
        grid.appendChild(pickBtn({ 'data-pcard': lay }, th, S.CARD_LAYOUTS[lay].label, false, function () { var r = core.setRoleLayout(prodArea, lay); if (!r.ok) { toast(errText(r)); return; } refreshProdSel(); }));
      });
      box.appendChild(grid);
      box.appendChild(h('div', { class: 'bld-f' }, [h('button', { class: 'bld-btn', 'data-r': 'cards', text: 'ترتيب تفاصيل البطاقة (السعر والأزرار والصورة)', onclick: function () { openCards(); } })]));
      box.appendChild(h('div', { class: 'bld-f' }, [h('button', { class: 'bld-btn', 'data-r': 'shop', text: 'أدوات التسوق (التصنيف والترتيب والترقيم وشريط السلة)', onclick: function () { openShop(); } })]));
    }
    function revealInReal(id) {   // عند اختيار قسم من القائمة يمرّر المتجر الحقيقي إليه ويضيئه لحظة
      var loc = id && core.find(id); if (!loc || loc.isPage) return;
      navReal(function (w) {
        var d = w.document, sel = loc.node.t === 'block' ? '[data-home-section="' + (loc.node.p && loc.node.p.block) + '"]' : '[data-v2-sec="' + id + '"]', n = d.querySelector(sel); if (!n) return;
        n.scrollIntoView({ behavior: 'smooth', block: 'center' }); var old = n.style.outline; n.style.outline = '3px solid #16a34a'; n.style.outlineOffset = '-3px'; setTimeout(function () { n.style.outline = old; n.style.outlineOffset = ''; }, 1400);
      });
    }
    function pushDesign() { var f = document.getElementById('studioFrame'); if (!f || !f.contentWindow || previewMode !== 'real') return; try { f.contentWindow.postMessage({ type: 'design-preview', design: core.getDesign() }, location.origin); } catch (e) { /* لا شيء */ } }
    var pushTimer = null; function schedulePush() { clearTimeout(pushTimer); pushTimer = setTimeout(pushDesign, 160); }
    function syncRealDevice() { var w = document.getElementById('studioFrameWrap'); if (w) { w.setAttribute('data-dev', { desktop: 'laptop', tablet: 'tablet', mobile: 'mobile' }[core.getState().device] || 'laptop'); if (typeof window.stuFit === 'function') setTimeout(window.stuFit, 60); } }
    function setPreviewMode(m) {
      if (m === 'real' && !document.getElementById('studioFrameWrap')) { toast('معاينة المتجر الحقيقي متاحة من لوحة الأدمن'); m = 'edit'; }
      previewMode = m; el.stage.style.display = m === 'edit' ? '' : 'none'; el.realBox.style.display = m === 'real' ? '' : 'none';
      if (m !== 'edit') el.ftb.classList.remove('on'); else renderToolbar();
      Array.prototype.forEach.call(el.pmode.children, function (b) { b.classList.toggle('on', b.getAttribute('data-pmode') === m); });
      if (m === 'real') { syncRealDevice(); schedulePush(); }
    }
    window.addEventListener('message', onRealMsg); function onRealMsg(e) { if (e.origin === location.origin && e.data && e.data.type === 'look-preview-ready') { schedulePush(); } }
    async function publishLookToo() { if (lookDirty() && typeof window.studioPublish === 'function') { try { await window.studioPublish(); } catch (e) { toast('تعذر نشر إعدادات المظهر'); } } }
    function renderAll() { renderTop(); renderNav(); renderInspector(); renderCanvas(); }
    function destroy() { destroyed = true; clearTimeout(saveTimer); clearTimeout(pushTimer); window.removeEventListener('message', onRealMsg); releaseLegacy(); document.removeEventListener('keydown', onKey); window.removeEventListener('resize', positionToolbar); if (root.parentNode) root.parentNode.removeChild(root); }

    var DC = o.DC || (GLOBAL.DesignCards ? GLOBAL.DesignCards.create(S, {}) : null);
    // معاينة الصفحة تعرض بطاقات الأقسام بتصميمها الفعلي (منتجات عيّنة) لا نائبات رمادية
    renderer = DR.create(S, { blockLabel: function (id) { return R.BLOCK_DEFS && R.BLOCK_DEFS[id] ? R.BLOCK_DEFS[id].label : id; }, fontFamily: function (id) { return (R.FONTS[id] && R.FONTS[id].fam) || 'system-ui, sans-serif'; },
      extraCss: function (d) { return DC ? DC.css(d) : ''; },
      renderSample: function (cardId, bind, node, ctx) {
        if (!DC || !ctx.design) return null;
        var card = null; ctx.design.cards.forEach(function (x) { if (x.id === cardId) card = x; }); if (!card) card = ctx.design.cards[0];
        var n = Math.max(2, Math.min(6, (bind && bind.limit) || 4)), list = []; for (var i = 0; i < n; i++) list.push(DC.SAMPLE[i % DC.SAMPLE.length]);
        return DC.renderList(card, list, {});
      } });
    adoptLegacy();
    var ready = loadFromServer().then(function (ok) { if (!ok) { root.querySelector('.bld-main').appendChild(h('div', { class: 'bld-empty', text: 'تعذر تحميل المحرر. حدّثي الصفحة.' })); return; } wireCore(); renderAll(); syncTabs(); if (hasLegacy) setSideTab('site'); });
    return { root: root, ready: ready, destroy: destroy, flush: flush, get core() { return core; }, get baseRev() { return baseRev; }, toast: toast };
  }

  // ---------- زر لوحة الأدمن ----------
  async function adminCall(path, method, body) {
    var user = (typeof auth !== 'undefined' && auth) ? auth.currentUser : (typeof currentUser !== 'undefined' ? currentUser : null);
    if (!user) return { ok: false, status: 401, json: { message: 'سجّلي الدخول أولاً' } };
    var token = await user.getIdToken();
    var pid = (typeof stuPid === 'function') ? stuPid() : '';
    var res = await fetch(WORKER_API_BASE + path, { method: method, headers: { 'Content-Type': 'application/json', 'X-Pharmacy-Id': pid, 'Authorization': 'Bearer ' + token }, body: body ? JSON.stringify(body) : undefined });
    var json = await res.json().catch(function () { return {}; });
    return { ok: res.ok, status: res.status, json: json };
  }
  var adminApi = {
    load: function () { return adminCall('/api/admin/design', 'GET'); },
    saveDraft: function (design, baseRev) { return adminCall('/api/admin/design/draft', 'POST', { design: design, baseRev: baseRev }); },
    publish: function (expectRev, note) { return adminCall('/api/admin/design/publish', 'POST', { expectRev: expectRev, note: note }); },
    history: function () { return adminCall('/api/admin/design/history', 'GET'); },
    restore: function (version) { return adminCall('/api/admin/design/restore', 'POST', { version: version }); }
  };
  var current = null;
  function openDesignBuilder() {
    if (current) return;
    if (!root.DesignSchema || !root.BuilderCore || !root.DesignRenderer || !root.LookRegistry) { alert('ملفات المحرر غير محمَّلة'); return; }
    current = mount(document.body, { S: root.DesignSchema, BC: root.BuilderCore, DR: root.DesignRenderer, R: root.LookRegistry, api: adminApi, onClose: function () { current = null; } });
  }

  var api = { mount: mount, open: openDesignBuilder };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.BuilderUI = api;
  if (typeof window !== 'undefined') window.openDesignBuilder = openDesignBuilder; // يُستدعى من زر الاستوديو بالأدمن
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {}));
