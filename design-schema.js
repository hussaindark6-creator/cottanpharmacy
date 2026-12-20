/* ==========================================================
   design-schema.js — مخطط التصميم v2 (المصدر الوحيد لبنية الصفحات/الأقسام/المكونات/البطاقات/الهوية)
   ----------------------------------------------------------
   يُحمَّل بعد look-registry.js. يُستخدم بنفس الشيفرة في: لوحة الأدمن، واجهة المتجر، والووركر
   (يولّده gen-worker-design.cjs بين العلامتين @@SCHEMA-BEGIN/END) — فلا يختلف التحقق بين الواجهة والسيرفر.

   المبادئ:
   • التصميم بيانات غير موثوقة: كل قيمة تمر عبر normalizeDesign (قوائم مسموحة، ألوان HEX، نصوص منقّاة، روابط محدودة،
     حدود لعدد الصفحات/الأقسام/العناصر/العمق/الحجم). لا HTML ولا JS ولا CSS حر.
   • الوراثة: Global Tokens ← Page ← Section ← Element. غياب المفتاح = وراثة؛ resetProp يحذف التجاوز.
   • الاستجابة: node.p للقيم الأساسية (ديسكتوب)، وnode.r.tablet / node.r.mobile تجاوزات متفرقة (mobile يرث tablet).
   • التوافق: الحقول القديمة (look / homeBlocks / copy / heroDesign / الألوان) لا تُمسّ. fromLegacy تبني v2 منها دون حذف،
     والأقسام القديمة تُغلَّف بقسم من نوع «block» يشير لمعرّف الكتلة القديمة (محتواها يبقى بـhomeBlocks).
   • قابل للتوسعة: أضيفي نوعاً جديداً بإضافة تعريف إلى SECTIONS / COMPONENTS / CARD_COMPONENTS / CARD_LAYOUTS فقط.
   ========================================================== */
(function (root) {
  // @@SCHEMA-BEGIN (تُنسخ حرفياً إلى الووركر — لا تضيفي اعتماداً على window/document. تعتمد على U فقط)
  function createDesignSchema(U) {
    'use strict';
    var VERSION = 2;
    var DEVICES = ['desktop', 'tablet', 'mobile'];
    var CASCADE = { desktop: [], tablet: ['tablet'], mobile: ['tablet', 'mobile'] };
    var LIMITS = { pages: 30, sectionsPerPage: 40, children: 30, depth: 3, nodes: 600, parts: 40, partNodes: 60, presets: 8, cards: 24,
      cardComps: 16, name: 40, title: 60, text: 600, label: 40, chars: 200000, ids: 24, goLen: 300, partsChars: 60000 };

    var ID_RE = /^[a-z0-9][a-z0-9_-]{0,31}$/;
    var SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    var SYSTEM_PAGES = ['home', 'products', 'categories', 'brands', 'bundles', 'offers', 'wishlist', 'cart', 'checkout', 'orders', 'account', 'product'];
    var RESERVED_SLUGS = SYSTEM_PAGES.concat(['admin', 'api', 'assets', 'static', 'search', 'login', 'p']);
    var ROUTES = ['home', 'products', 'categories', 'brands', 'bundles', 'offers', 'wishlist', 'cart', 'checkout', 'orders', 'account'];

    function isObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
    function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
    function fontIds() {
      var a = (U.allowed && U.allowed.font_body || []).concat(U.allowed && U.allowed.font_head || []), seen = {}, out = [];
      a.forEach(function (f) { if (f !== 'same' && !seen[f]) { seen[f] = 1; out.push(f); } });
      return out;
    }

    // ---------- الهوية العامة: Design Tokens (مسطّحة بمفاتيح منقّطة) ----------
    function E(list, def) { return { t: 'enum', v: list, def: def }; }
    function H(def) { return { t: 'hex', def: def }; }
    var TOKEN_DEFS = {
      'color.primary': H('#B76E79'), 'color.secondary': H('#F3E8EA'), 'color.accent': H('#D4A373'),
      'color.bg': H('#FFFFFF'), 'color.surface': H('#FFFFFF'), 'color.text': H('#1F2937'), 'color.muted': H('#6B7280'), 'color.border': H('#E5E7EB'),
      'font.head': { t: 'font', def: 'cairo' }, 'font.body': { t: 'font', def: 'cairo' },
      'type.scale': E(['s', 'm', 'l'], 'm'), 'type.weight': E(['regular', 'medium', 'semibold', 'bold'], 'medium'),
      'shape.radius': E(['none', 'sm', 'md', 'lg', 'pill'], 'md'), 'shape.shadow': E(['none', 'soft', 'lift'], 'soft'), 'shape.border': E(['none', 'thin', 'bold'], 'thin'),
      'space.density': E(['compact', 'cozy', 'airy'], 'cozy'), 'space.container': E(['narrow', 'normal', 'wide', 'full'], 'normal'),
      'img.ratio': E(['1:1', '4:5', '3:4', '16:9'], '1:1'), 'img.fit': E(['cover', 'contain'], 'cover'),
      'btn.style': E(['solid', 'outline', 'soft', 'ghost'], 'solid'), 'btn.shape': E(['square', 'rounded', 'pill'], 'rounded'),
      'icon.style': E(['line', 'bold', 'duo'], 'line'), 'motion.level': E(['off', 'subtle', 'normal'], 'subtle'),
      // استوديو الحركة: كلها معطّلة افتراضياً، و motion.level = off يوقفها جميعاً، وprefers-reduced-motion يوقفها عند الزائر
      'motion.reveal': E(['off', 'fade', 'rise', 'zoom'], 'off'), 'motion.hover': E(['none', 'lift', 'scale', 'glow'], 'none'), 'motion.speed': E(['fast', 'normal', 'slow'], 'normal'),
      'motion.stagger': E(['off', 'on'], 'off'), 'motion.micro': E(['off', 'on'], 'off')
    };

    // ---------- خصائص النمط المشتركة بين كل المستويات (كلها تقبل تجاوزاً حسب الجهاز) ----------
    var STYLE_PROPS = {
      bg: H(), fg: H(), padY: E(['0', 's', 'm', 'l', 'xl']), padX: E(['0', 's', 'm', 'l', 'xl']), gap: E(['s', 'm', 'l']),
      align: E(['start', 'center', 'end']), width: E(['narrow', 'normal', 'wide', 'full']), radius: E(['none', 'sm', 'md', 'lg', 'pill']),
      shadow: E(['none', 'soft', 'lift']), fontSize: E(['s', 'm', 'l', 'xl']), hidden: { t: 'bool' }
    };
    Object.keys(STYLE_PROPS).forEach(function (k) { STYLE_PROPS[k].rs = true; });
    // خصائص تُورَّث افتراضياً من الهوية العامة (غيرها بلا قيمة افتراضية من الهوية: bg شفاف، padding بلا..)
    var STYLE_INHERIT = { fg: 'color.text', radius: 'shape.radius', shadow: 'shape.shadow', width: 'space.container', fontSize: 'type.scale' };
    function pick(keys, extra) {
      var o = {};
      keys.forEach(function (k) { o[k] = STYLE_PROPS[k]; });
      if (extra) Object.keys(extra).forEach(function (k) { o[k] = extra[k]; });
      return o;
    }
    function TX(max) { return { t: 'text', max: max }; }
    function RS(def) { var o = {}; Object.keys(def).forEach(function (k) { o[k] = def[k]; }); o.rs = true; return o; }
    // تخطيطات قسم المنتجات (تطابق section-layouts.js): كل قسم/جهاز يختار تخطيطه مستقلاً عن تصميم البطاقة
    var SECTION_LAYOUTS = ['grid', 'slider', 'multirow', 'list', 'compact', 'bento', 'masonry', 'showcase', 'editorial', 'asymmetric', 'sidefeat', 'mosaic', 'large'];
    var SORTS = ['default', 'newest', 'price-asc', 'price-desc', 'discount'];
    var BIND_SOURCES = ['all', 'bestsellers', 'new', 'offers', 'bundles', 'brand', 'category', 'selected', 'related', 'search'];

    // ---------- عناصر (Components) ----------
    var COMPONENTS = {
      heading: { label: 'عنوان', props: pick(['align', 'fontSize', 'fg', 'padY', 'hidden'], { text: TX(120), level: E(['1', '2', '3']) }) },
      text: { label: 'نص', props: pick(['align', 'fontSize', 'fg', 'padY', 'hidden'], { text: { t: 'mtext', max: 600 } }) },
      image: { label: 'صورة', props: pick(['radius', 'align', 'width', 'hidden'], { src: { t: 'image' }, alt: TX(120), go: { t: 'go' },
        ratio: RS(E(['1:1', '4:5', '3:4', '16:9', '21:9'])), fit: E(['cover', 'contain']) }) },
      button: { label: 'زر', inherit: { bg: 'color.primary' }, props: pick(['align', 'bg', 'fg', 'radius', 'hidden'], { label: TX(40), go: { t: 'go' }, style: E(['solid', 'outline', 'soft', 'ghost']), shape: E(['square', 'rounded', 'pill']) }) },
      spacer: { label: 'مسافة', props: { h: RS(E(['xs', 's', 'm', 'l', 'xl'])), hidden: STYLE_PROPS.hidden } },
      divider: { label: 'فاصل', props: pick(['fg', 'hidden']) },
      'product-grid': { label: 'شبكة منتجات', props: pick(['gap', 'hidden'], { bind: { t: 'bind' }, card: { t: 'cardref' }, cols: RS({ t: 'int', min: 1, max: 6 }) }) }
    };

    // ---------- أقسام (Sections) ----------
    var SECTIONS = {
      block: { label: 'كتلة قديمة (محتواها من homeBlocks)', props: { block: { t: 'block' }, hidden: STYLE_PROPS.hidden } },
      collection: { label: 'مجموعة منتجات', props: pick(['bg', 'fg', 'padY', 'padX', 'gap', 'width', 'align', 'radius', 'hidden'], {
        title: TX(40), subtitle: TX(80), bind: { t: 'bind' }, card: { t: 'cardref' }, layout: RS(E(SECTION_LAYOUTS)), cols: RS({ t: 'int', min: 1, max: 6 }) }) },
      content: { label: 'محتوى حر', children: true, props: pick(['bg', 'fg', 'padY', 'padX', 'gap', 'width', 'align', 'radius', 'shadow', 'hidden'], {
        layout: RS(E(['stack', 'row', 'grid', 'split'])), cols: RS({ t: 'int', min: 1, max: 4 }) }) }
    };

    var ICONS = ['truck', 'shield', 'refresh', 'headset', 'leaf', 'star', 'gift', 'heart', 'clock', 'percent', 'pill', 'drop'];
    function IT(max, fields) { return { t: 'items', max: max, fields: fields }; }
    SECTIONS.announcement = { label: 'شريط إعلان', props: pick(['bg', 'fg', 'align', 'padY', 'hidden'], { text: TX(120), go: { t: 'go' } }) };
    SECTIONS.banner = { label: 'بانر ترويجي', props: pick(['bg', 'fg', 'align', 'padY', 'radius', 'width', 'hidden'], { title: TX(80), text: TX(160), btn: TX(30), go: { t: 'go' }, img: { t: 'image' }, variant: E(['split', 'overlay']) }) };
    SECTIONS.benefits = { label: 'شريط مزايا', props: pick(['bg', 'fg', 'align', 'padY', 'width', 'hidden'], { items: IT(6, { icon: E(ICONS), title: TX(30), text: TX(70) }), style: E(['plain', 'boxed', 'divided']) }) };
    SECTIONS.tiles = { label: 'بلاطات / تصنيفات', props: pick(['bg', 'fg', 'padY', 'width', 'gap', 'hidden'], { title: TX(40), items: IT(10, { title: TX(30), text: TX(60), img: { t: 'image' }, go: { t: 'go' }, btn: TX(20) }),
      variant: E(['circles', 'cards', 'overlay', 'pastel']), cols: RS({ t: 'int', min: 1, max: 6 }) }) };
    SECTIONS.testimonials = { label: 'آراء العملاء', props: pick(['bg', 'fg', 'padY', 'width', 'hidden'], { title: TX(40), items: IT(8, { name: TX(30), role: TX(30), text: TX(180), rating: { t: 'int', min: 1, max: 5 } }), style: E(['cards', 'plain']) }) };
    SECTIONS.gallery = { label: 'معرض صور', props: pick(['bg', 'padY', 'width', 'gap', 'hidden'], { title: TX(40), items: IT(12, { img: { t: 'image' }, alt: TX(80), go: { t: 'go' } }), variant: E(['strip', 'mosaic']), cols: RS({ t: 'int', min: 1, max: 6 }) }) };

    // ---------- بطاقة المنتج ----------
    // تصاميم بطاقة المنتج: كل واحد ببنية HTML/CSS مختلفة فعلياً (design-cards.js يرسمها). تصميم جديد = إضافته هنا + مُصيِّره في design-cards.js (اختبار يفرض التطابق).
    var CARD_LAYOUTS = {
      classic: { label: 'الحالي (من القالب)', comps: ['wishlist', 'discount', 'badge', 'image', 'brand', 'name', 'desc', 'price', 'oldPrice', 'addToCart'] },
      'minimal-lux': { label: 'فخامة بسيطة', comps: ['image', 'badge', 'wishlist', 'name', 'brand', 'price', 'oldPrice', 'addToCart'] },
      'editorial-row': { label: 'تحريري (مجلة)', comps: ['image', 'badge', 'brand', 'name', 'desc', 'price', 'oldPrice', 'addToCart'] },
      'modern-shop': { label: 'متجر عصري', comps: ['image', 'badge', 'wishlist', 'brand', 'name', 'rating', 'price', 'oldPrice', 'addToCart'] },
      'compact-slider': { label: 'مدمجة للشريط', comps: ['image', 'badge', 'discount', 'wishlist', 'addToCart', 'brand', 'name', 'rating', 'price', 'oldPrice'] },
      'horizontal-list': { label: 'قائمة أفقية', comps: ['image', 'name', 'brand', 'size', 'discount', 'price', 'oldPrice', 'addToCart', 'wishlist'] },
      floating: { label: 'عناصر عائمة', comps: ['image', 'discount', 'rating', 'addToCart', 'name', 'price', 'oldPrice'] },
      'promo-banner': { label: 'بانر ترويجي', comps: ['image', 'badge', 'name', 'desc', 'oldPrice', 'price', 'discount', 'addToCart'] },
      'grid-lines': { label: 'شبكة خطوط', comps: ['image', 'wishlist', 'name', 'price', 'oldPrice', 'addToCart'] },
      asymmetric: { label: 'غير متماثل', comps: ['image', 'name', 'brand', 'price', 'oldPrice', 'wishlist'] },
      'boutique-center': { label: 'بوتيك مركزي', comps: ['image', 'wishlist', 'name', 'price', 'oldPrice', 'desc', 'addToCart'] },
      'bento-feature': { label: 'بينتو (بطاقة مميزة)', comps: ['image', 'badge', 'wishlist', 'name', 'price', 'oldPrice', 'addToCart'] },
      'glass-layered': { label: 'زجاجي متراكب', comps: ['image', 'badge', 'wishlist', 'brand', 'name', 'price', 'oldPrice', 'addToCart'] },
      'bordered-action': { label: 'مربع بحد وزر مقسوم', comps: ['image', 'name', 'price', 'oldPrice', 'wishlist', 'addToCart'] },
      'panel-footer': { label: 'لوحة سفلية بأيقونات', comps: ['image', 'badge', 'discount', 'brand', 'name', 'price', 'oldPrice', 'wishlist', 'addToCart'] },
      'image-actions': { label: 'أيقونات جانبية على الصورة', comps: ['image', 'discount', 'wishlist', 'addToCart', 'brand', 'rating', 'name', 'price', 'oldPrice'] },
      'fade-tag': { label: 'صورة متلاشية بشارة', comps: ['image', 'badge', 'wishlist', 'name', 'price', 'oldPrice'] },
      'overlay-info': { label: 'نص فوق الصورة', comps: ['image', 'badge', 'discount', 'wishlist', 'brand', 'name', 'price', 'oldPrice', 'addToCart'] },
      'line-price': { label: 'سطر الاسم والسعر', comps: ['image', 'badge', 'wishlist', 'name', 'brand', 'size', 'price', 'oldPrice', 'addToCart'] },
      'catalog-plain': { label: 'كتالوج بسيط', comps: ['image', 'badge', 'wishlist', 'name', 'desc', 'price', 'oldPrice', 'addToCart'] },
      'ticket-dotted': { label: 'تذكرة منقّطة', comps: ['image', 'badge', 'wishlist', 'brand', 'name', 'price', 'oldPrice', 'addToCart'] },
      'price-focus': { label: 'سعر بارز', comps: ['image', 'badge', 'discount', 'wishlist', 'name', 'rating', 'price', 'oldPrice', 'stock', 'addToCart'] }
    };
    // أدوار عرض المنتجات بالمتجر (كل دور يأخذ تصميم بطاقة مستقلاً): تقابل شبكات المتجر الفعلية
    var CARD_ROLES = ['best-sellers', 'new-arrivals', 'offers', 'related', 'listing', 'search', 'wishlist'];
    var CARD_COMPONENTS = {
      image: { label: 'الصورة', props: { ratio: E(['1:1', '4:5', '3:4', '16:9']), fit: E(['cover', 'contain']), radius: STYLE_PROPS.radius } },
      badge: { label: 'شارة العرض', props: { style: E(['pill', 'tag', 'round']) } },
      name: { label: 'الاسم', props: { lines: E(['1', '2', '3']), fontSize: STYLE_PROPS.fontSize, align: STYLE_PROPS.align } },
      brand: { label: 'الماركة', props: { fontSize: STYLE_PROPS.fontSize, align: STYLE_PROPS.align } },
      desc: { label: 'الوصف المختصر', props: { lines: E(['1', '2', '3']) } },
      price: { label: 'السعر', props: { fontSize: STYLE_PROPS.fontSize, style: E(['bold', 'accent', 'pill']) } },
      oldPrice: { label: 'السعر السابق', props: {} },
      discount: { label: 'نسبة الخصم', props: { style: E(['pill', 'tag', 'round']) } },
      stock: { label: 'حالة التوفر', props: {} },
      size: { label: 'الحجم/السعة', props: {} },
      rating: { label: 'التقييم', props: {} },
      addToCart: { label: 'زر الإضافة للسلة', props: { style: E(['cart', 'bag', 'plus', 'text', 'wide', 'link', 'outline', 'flat']), label: TX(20) } },
      wishlist: { label: 'المفضلة', props: {} }
    };
    var DEFAULT_CARD_COMPS = ['image', 'badge', 'name', 'brand', 'price', 'oldPrice', 'discount', 'stock', 'addToCart', 'wishlist'];
    var CARD_PROPS = pick(['bg', 'fg', 'radius', 'shadow', 'padX', 'padY', 'align'], { accent: H(), hover: E(['none', 'lift', 'zoom', 'reveal']), border: RS(E(['none', 'thin', 'strong', 'accent'])) });
    var PAGE_PROPS = pick(['bg', 'fg', 'width', 'padY', 'fontSize']);

    // ---------- تنظيف القيم ----------
    function cleanGo(v) {
      if (typeof v !== 'string' || !v || v.length > LIMITS.goLen) return undefined;
      if (ROUTES.indexOf(v) !== -1) return v;
      if (/^(page|product):[A-Za-z0-9_-]{1,64}$/.test(v)) return v;
      if (/^(cat|brand):[\p{L}\p{N}_ .-]{1,64}$/u.test(v)) return v;
      if (/^tel:\+?[0-9]{6,15}$/.test(v)) return v;
      if (/^https:\/\/[^\s\/?#@\\]+(?:[\/?#][^\s<>"'`\\]*)?$/.test(v)) return v;
      return undefined;
    }
    function cleanIdList(v) {
      if (!Array.isArray(v)) return [];
      var out = [];
      v.forEach(function (x) { if (typeof x === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(x) && out.indexOf(x) === -1 && out.length < LIMITS.ids) out.push(x); });
      return out;
    }
    function cleanBinding(v) {
      if (!isObj(v) || BIND_SOURCES.indexOf(v.src) === -1) return undefined;
      var b = { src: v.src, sort: SORTS.indexOf(v.sort) !== -1 ? v.sort : 'default' };
      var n = Math.round(Number(v.limit));
      b.limit = isFinite(n) ? Math.min(48, Math.max(1, n)) : 12;
      if (v.src === 'brand' || v.src === 'category') {
        if (typeof v.ref !== 'string' || !/^[\p{L}\p{N}_ .-]{1,64}$/u.test(v.ref)) return undefined;
        b.ref = v.ref;
      }
      if (v.src === 'selected') { b.ids = cleanIdList(v.ids); if (!b.ids.length) return undefined; }
      return b;
    }
    function cleanVal(def, v, ctx) {
      switch (def.t) {
        case 'enum': return (typeof v === 'string' && def.v.indexOf(v) !== -1) ? v : undefined;
        case 'hex': return (typeof v === 'string' && /^#[0-9A-Fa-f]{6}$/.test(v)) ? v.toUpperCase() : undefined;
        case 'int': {
          if (typeof v === 'boolean' || v === null || v === '' || v === undefined) return undefined;
          var n = Number(v); if (!isFinite(n)) return undefined;
          return Math.min(def.max, Math.max(def.min, Math.round(n)));
        }
        case 'bool': return typeof v === 'boolean' ? v : undefined;
        case 'text': return typeof v === 'string' ? U.text(v, def.max || LIMITS.text) : undefined;
        case 'mtext': { // نص متعدد الأسطر: كل سطر يُنقّى على حدة (حد 12 سطراً)
          if (typeof v !== 'string') return undefined;
          var lines = v.split(/\r?\n/).slice(0, 12).map(function (l) { return U.text(l, def.max || LIMITS.text); });
          while (lines.length && !lines[lines.length - 1]) lines.pop();
          return lines.join('\n').slice(0, def.max || LIMITS.text);
        }
        case 'image': { if (typeof v !== 'string') return undefined; var u = U.imageUrl(v); return u ? u : undefined; }
        case 'go': return cleanGo(v);
        case 'bind': return cleanBinding(v);
        case 'font': return fontIds().indexOf(v) !== -1 ? v : undefined;
        case 'items': { // قائمة عناصر: كل عنصر يحمل الحقول المعلنة فقط وبنفس التحقق، بحد أقصى للعدد
          if (!Array.isArray(v)) return undefined;
          var items = [];
          v.slice(0, def.max || 12).forEach(function (it) {
            if (!isObj(it)) return; var o = {};
            Object.keys(def.fields).forEach(function (k) {
              if (!has(it, k)) return; var x = cleanVal(def.fields[k], it[k], ctx);
              if (x !== undefined && !(def.fields[k].t === 'text' && x === '')) o[k] = x;
            });
            if (Object.keys(o).length) items.push(o);
          });
          return items;
        }
        case 'cardref': return (ctx && ctx.cardIds && has(ctx.cardIds, v)) ? v : undefined;
        case 'block': return (ctx && ctx.blockIds && ctx.blockIds.indexOf(v) !== -1) ? v : undefined;
      }
      return undefined;
    }
    function cleanProps(defs, raw, ctx, path, responsiveOnly) {
      var out = {};
      if (!isObj(raw)) return out;
      Object.keys(raw).forEach(function (k) {
        var def = has(defs, k) ? defs[k] : null;
        if (!def || (responsiveOnly && !def.rs)) { ctx.issues.push({ path: path + '.' + k, code: 'unknown_prop' }); return; }
        var v = cleanVal(def, raw[k], ctx);
        if (v === undefined) ctx.issues.push({ path: path + '.' + k, code: 'invalid_value' }); else out[k] = v;
      });
      return out;
    }
    function cleanResponsive(defs, raw, ctx, path) {
      var out = {};
      if (!isObj(raw)) return out;
      ['tablet', 'mobile'].forEach(function (d) {
        if (!isObj(raw[d])) return;
        var o = cleanProps(defs, raw[d], ctx, path + '.' + d, true);
        if (Object.keys(o).length) out[d] = o;
      });
      return out;
    }
    function uniqueId(ctx, id, prefix) {
      var base = (typeof id === 'string' && ID_RE.test(id)) ? id : (prefix + '-' + (++ctx.seq));
      var cand = base, k = 1;
      while (has(ctx.ids, cand)) { k++; cand = base.slice(0, 28) + '-' + k; }
      ctx.ids[cand] = 1;
      return cand;
    }

    // ---------- العقد (أقسام وعناصر) ----------
    function normalizeNode(raw, ctx, path, depth, kinds) {
      if (!isObj(raw)) return null;
      var type = raw.t, sdef = has(SECTIONS, type) ? SECTIONS[type] : null, cdef = has(COMPONENTS, type) ? COMPONENTS[type] : null;
      var def = sdef || cdef, kind = sdef ? 'section' : 'component';
      if (!def) { ctx.issues.push({ path: path, code: 'unknown_type' }); return null; }
      if (kinds && kinds.indexOf(kind) === -1) { ctx.issues.push({ path: path, code: 'bad_kind' }); return null; }
      if (ctx.nodes >= (ctx.maxNodes || LIMITS.nodes)) { ctx.issues.push({ path: path, code: 'limit_nodes' }); return null; }
      ctx.nodes++;
      var node = { id: uniqueId(ctx, raw.id, type), t: type };
      if (typeof raw.name === 'string' && raw.name) node.name = U.text(raw.name, LIMITS.name);
      node.p = cleanProps(def.props, raw.p, ctx, path + '.p', false);
      var r = cleanResponsive(def.props, raw.r, ctx, path + '.r');
      if (Object.keys(r).length) node.r = r;
      if (raw.off === true) node.off = true;
      if (raw.locked === true) node.locked = true;
      if (def.children) {
        var kids = [];
        if (Array.isArray(raw.c)) {
          if (depth >= LIMITS.depth) { if (raw.c.length) ctx.issues.push({ path: path + '.c', code: 'limit_depth' }); }
          else raw.c.forEach(function (c, i) {
            if (kids.length >= LIMITS.children) { if (i === LIMITS.children) ctx.issues.push({ path: path + '.c', code: 'limit_children' }); return; }
            var n = normalizeNode(c, ctx, path + '.c[' + i + ']', depth + 1, null);
            if (n) kids.push(n);
          });
        }
        node.c = kids;
      }
      return node;
    }

    // ---------- البطاقة ----------
    function normalizeCard(raw, ctx, path) {
      if (!isObj(raw)) return null;
      var id = uniqueId(ctx, raw.id, 'card');
      var layout = (typeof raw.layout === 'string' && has(CARD_LAYOUTS, raw.layout)) ? raw.layout : 'classic';
      if (raw.layout !== undefined && layout !== raw.layout) ctx.issues.push({ path: path + '.layout', code: 'invalid_value' });
      var comps = [], seen = {};
      (Array.isArray(raw.comps) ? raw.comps : []).forEach(function (c, i) {
        if (!isObj(c) || !has(CARD_COMPONENTS, c.c) || seen[c.c]) { ctx.issues.push({ path: path + '.comps[' + i + ']', code: 'unknown_type' }); return; }
        if (comps.length >= LIMITS.cardComps) return;
        seen[c.c] = 1;
        comps.push({ c: c.c, on: c.on !== false, p: cleanProps(CARD_COMPONENTS[c.c].props, c.p, ctx, path + '.comps[' + i + '].p', false) });
      });
      if (!comps.length) comps = CARD_LAYOUTS[layout].comps.map(function (c) { return { c: c, on: true, p: {} }; });
      var card = { id: id, name: U.text(typeof raw.name === 'string' ? raw.name : '', LIMITS.name) || 'تصميم', layout: layout, comps: comps,
        p: cleanProps(CARD_PROPS, raw.p, ctx, path + '.p', false) };
      var r = cleanResponsive(CARD_PROPS, raw.r, ctx, path + '.r');
      if (Object.keys(r).length) card.r = r;
      return card;
    }

    // ---------- الهوية ----------
    function normalizeTokens(raw, ctx, path) {
      var out = {}, src = isObj(raw) ? raw : {};
      Object.keys(TOKEN_DEFS).forEach(function (k) {
        var v = has(src, k) ? cleanVal(TOKEN_DEFS[k], src[k], ctx) : undefined;
        if (has(src, k) && v === undefined && ctx) ctx.issues.push({ path: path + '.' + k, code: 'invalid_value' });
        out[k] = v === undefined ? TOKEN_DEFS[k].def : v;
      });
      if (ctx) Object.keys(src).forEach(function (k) { if (!has(TOKEN_DEFS, k)) ctx.issues.push({ path: path + '.' + k, code: 'unknown_token' }); });
      return out;
    }

    // ---------- الروابط (Slug) ----------
    function slugify(title) {
      var s = String(title || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/g, '');
      return s || 'page';
    }
    function validateSlug(slug, pages, selfId) {
      if (typeof slug !== 'string' || !SLUG_RE.test(slug) || slug.length > 48) return { ok: false, reason: 'format' };
      if (RESERVED_SLUGS.indexOf(slug) !== -1) return { ok: false, reason: 'reserved' };
      for (var i = 0; i < (pages || []).length; i++) if (pages[i].slug === slug && pages[i].id !== selfId) return { ok: false, reason: 'duplicate' };
      return { ok: true };
    }
    function uniqueSlug(base, taken) {
      var s = base, k = 1;
      while (RESERVED_SLUGS.indexOf(s) !== -1 || taken[s]) { k++; s = base.slice(0, 44) + '-' + k; }
      taken[s] = 1;
      return s;
    }

    // ---------- الصفحات ----------
    function normalizePage(raw, ctx, path) {
      if (!isObj(raw)) return null;
      var isSys = typeof raw.id === 'string' && SYSTEM_PAGES.indexOf(raw.id) !== -1 && raw.kind === 'system';
      var kind = isSys ? 'system' : (raw.kind === 'dynamic' ? 'dynamic' : 'editorial');
      var id = isSys ? raw.id : uniqueId(ctx, raw.id, 'page');
      if (isSys) { if (ctx.pageIds[id]) { ctx.issues.push({ path: path, code: 'dup_id' }); return null; } ctx.pageIds[id] = 1; ctx.ids[id] = 1; }
      var page = { id: id, kind: kind };
      if (isSys) { page.slug = id; ctx.slugs[id] = 1; }
      else {
        var want = (typeof raw.slug === 'string' && validateSlug(raw.slug, [], '').ok) ? raw.slug : slugify(raw.title || id);
        var slug = uniqueSlug(want, ctx.slugs);
        if (slug !== raw.slug) ctx.issues.push({ path: path + '.slug', code: 'slug_changed' });
        page.slug = slug;
      }
      page.title = U.text(typeof raw.title === 'string' ? raw.title : '', LIMITS.title) || (isSys ? id : 'صفحة');
      page.visible = isSys ? true : raw.visible !== false;
      var nav = isObj(raw.nav) ? raw.nav : {};
      var ord = Math.round(Number(nav.order));
      page.nav = { on: nav.on === true, label: U.text(typeof nav.label === 'string' ? nav.label : '', 24), order: isFinite(ord) ? Math.min(99, Math.max(0, ord)) : 50 };
      if (kind === 'dynamic') {
        var b = cleanBinding(raw.bind);
        if (!b) { ctx.issues.push({ path: path + '.bind', code: 'invalid_value' }); b = { src: 'all', sort: 'default', limit: 12 }; }
        page.bind = b;
      }
      page.p = cleanProps(PAGE_PROPS, raw.p, ctx, path + '.p', false);
      var r = cleanResponsive(PAGE_PROPS, raw.r, ctx, path + '.r');
      if (Object.keys(r).length) page.r = r;
      var secs = [];
      (Array.isArray(raw.sections) ? raw.sections : []).forEach(function (s, i) {
        if (secs.length >= LIMITS.sectionsPerPage) { if (i === LIMITS.sectionsPerPage) ctx.issues.push({ path: path + '.sections', code: 'limit_sections' }); return; }
        var n = normalizeNode(s, ctx, path + '.sections[' + i + ']', 1, ['section']);
        if (n) secs.push(n);
      });
      page.sections = secs;
      return page;
    }

    function newCtx() { return { issues: [], ids: {}, seq: 0, nodes: 0, cardIds: {}, blockIds: (U.legacy && U.legacy.blockIds) || [], slugs: {}, pageIds: {} }; }

    // ---------- التصميم الكامل ----------
    function normalizeDesign(raw) {
      var ctx = newCtx(), src = isObj(raw) ? raw : {};
      var tokens = normalizeTokens(src.tokens, ctx, 'tokens');

      var presets = [];
      (Array.isArray(src.presets) ? src.presets : []).forEach(function (p, i) {
        if (!isObj(p) || presets.length >= LIMITS.presets) return;
        presets.push({ id: uniqueId(ctx, p.id, 'preset'), name: U.text(typeof p.name === 'string' ? p.name : '', LIMITS.name) || 'هوية', tokens: normalizeTokens(p.tokens, ctx, 'presets[' + i + '].tokens') });
      });

      var cards = [], hasClassic = false;
      (Array.isArray(src.cards) ? src.cards : []).forEach(function (c, i) {
        if (cards.length >= LIMITS.cards) { if (i === LIMITS.cards) ctx.issues.push({ path: 'cards', code: 'limit_cards' }); return; }
        var card = normalizeCard(c, ctx, 'cards[' + i + ']');
        if (card) { cards.push(card); if (card.id === 'classic') hasClassic = true; ctx.cardIds[card.id] = 1; }
      });
      if (!hasClassic) {
        ctx.ids.classic = ctx.ids.classic || 1;
        cards.unshift({ id: 'classic', name: 'الافتراضي', layout: 'classic', p: {}, comps: DEFAULT_CARD_COMPS.map(function (c) { return { c: c, on: true, p: {} }; }) });
        ctx.cardIds.classic = 1;
      }

      var pages = [];
      (Array.isArray(src.pages) ? src.pages : []).forEach(function (p, i) {
        if (pages.length >= LIMITS.pages) { if (i === LIMITS.pages) ctx.issues.push({ path: 'pages', code: 'limit_pages' }); return; }
        var page = normalizePage(p, ctx, 'pages[' + i + ']');
        if (page) pages.push(page);
      });
      SYSTEM_PAGES.forEach(function (id) {
        if (!ctx.pageIds[id]) {
          ctx.pageIds[id] = 1; ctx.ids[id] = 1; ctx.slugs[id] = 1;
          pages.push({ id: id, kind: 'system', slug: id, title: id, visible: true, nav: { on: false, label: '', order: 50 }, p: {}, sections: [] });
          if (Array.isArray(src.pages) && src.pages.some(function (p) { return isObj(p) && p.id === id; })) ctx.issues.push({ path: 'pages.' + id, code: 'system_page_restored' });
        }
      });

      var parts = [];
      (Array.isArray(src.parts) ? src.parts : []).forEach(function (p, i) {
        if (!isObj(p) || parts.length >= LIMITS.parts) return;
        var kind = p.kind === 'card' ? 'card' : (p.kind === 'component' ? 'component' : 'section');
        var pctx = newCtx(); pctx.cardIds = ctx.cardIds; pctx.maxNodes = LIMITS.partNodes; pctx.issues = ctx.issues;
        var entry = { id: uniqueId(ctx, p.id, 'part'), name: U.text(typeof p.name === 'string' ? p.name : '', LIMITS.name) || 'جزء', kind: kind };
        if (kind === 'card') { var cd = normalizeCard(p.card, pctx, 'parts[' + i + '].card'); if (!cd) return; entry.card = cd; }
        else { var nd = normalizeNode(p.node, pctx, 'parts[' + i + '].node', 1, [kind]); if (!nd) return; entry.node = nd; }
        parts.push(entry);
      });

      var roles = {};
      if (isObj(src.roles)) Object.keys(src.roles).forEach(function (k) {
        if (CARD_ROLES.indexOf(k) === -1) { ctx.issues.push({ path: 'roles.' + k, code: 'unknown_role' }); return; }
        if (typeof src.roles[k] === 'string' && has(ctx.cardIds, src.roles[k]) && src.roles[k] !== 'classic') roles[k] = src.roles[k];
        else if (src.roles[k] !== 'classic') ctx.issues.push({ path: 'roles.' + k, code: 'invalid_value' });
      });
      var design = { v: VERSION, tokens: tokens, presets: presets, cards: cards, roles: roles, site: normalizeBlock(SITE_DEF, src.site, ctx, 'site'), listing: normalizeBlock(LISTING_DEF, src.listing, ctx, 'listing'), cartBar: normalizeBlock(CARTBAR_DEF, src.cartBar, ctx, 'cartBar'), pages: pages, parts: parts };
      var size = JSON.stringify(design).length;
      var ok = size <= LIMITS.chars;
      if (!ok) ctx.issues.push({ path: '', code: 'too_large' });
      return { ok: ok, design: ok ? design : null, issues: ctx.issues, size: size };
    }

    // ---------- الوراثة والتجاوزات ----------
    // chain: [{ level: 'page'|'section'|'element', node }] من الأعلى للأدنى. inheritMap: { خاصية: مفتاح هوية } للقيم الأصلية من الهوية العامة.
    function resolveProps(tokens, chain, device, inheritMap) {
      var out = {}, source = {}, cas = CASCADE[device] || [];
      Object.keys(inheritMap || {}).forEach(function (k) {
        var tk = inheritMap[k];
        if (tokens && has(tokens, tk)) { out[k] = tokens[tk]; source[k] = 'global'; }
      });
      (chain || []).forEach(function (lv) {
        var n = (lv && lv.node) || {};
        function apply(o) { if (!o) return; Object.keys(o).forEach(function (k) { out[k] = o[k]; source[k] = lv.level; }); }
        apply(n.p);
        cas.forEach(function (d) { apply(n.r && n.r[d]); });
      });
      return { value: out, source: source };
    }
    function slot(node, device, create) {
      if (device === 'desktop' || !device) { if (create && !node.p) node.p = {}; return node.p; }
      if (create) { if (!node.r) node.r = {}; if (!node.r[device]) node.r[device] = {}; }
      return node.r && node.r[device];
    }
    function setProp(node, key, value, device) { slot(node, device, true)[key] = value; return node; }
    function isOverridden(node, key, device) { var s = slot(node, device, false); return !!s && has(s, key); }
    function resetProp(node, key, device) {
      var s = slot(node, device, false);
      if (s && has(s, key)) delete s[key];
      if (device && device !== 'desktop' && node.r) {
        if (node.r[device] && !Object.keys(node.r[device]).length) delete node.r[device];
        if (!Object.keys(node.r).length) delete node.r;
      }
      return node;
    }

    // ---------- الترحيل من النظام القديم (بلا حذف ولا مساس بالحقول القديمة) ----------
    var LEGACY_RADIUS = { sharp: 'none', soft: 'md', round: 'lg', pill: 'pill' };
    var LEGACY_DENSITY = { normal: 'cozy', comfy: 'airy', compact: 'compact' };
    var LEGACY_MOTION = { full: 'normal', subtle: 'subtle', off: 'off' };
    var LEGACY_SHADOW = { auto: 'soft', none: 'none', lift: 'lift', glow: 'lift' };
    var LEGACY_BTN_FILL = { gradient: 'solid', solid: 'solid', outline: 'outline' };
    function fromLegacy(profile) {
      var p = isObj(profile) ? profile : {}, look = isObj(p.look) ? p.look : {};
      var t = {};
      [['primaryColor', 'color.primary'], ['secondaryColor', 'color.secondary'], ['pageBgColor', 'color.bg'], ['cardColor', 'color.surface'], ['textColor', 'color.text']].forEach(function (m) {
        if (typeof p[m[0]] === 'string' && p[m[0]]) t[m[1]] = p[m[0]];
      });
      if (look.radius && has(LEGACY_RADIUS, look.radius)) t['shape.radius'] = LEGACY_RADIUS[look.radius];
      if (look.font_body) t['font.body'] = look.font_body;
      if (look.font_head) t['font.head'] = look.font_head === 'same' ? (look.font_body || 'cairo') : look.font_head;
      if (look.font_size) t['type.scale'] = look.font_size;
      if (look.btn_shape) t['btn.shape'] = look.btn_shape;
      if (look.btn_fill && has(LEGACY_BTN_FILL, look.btn_fill)) t['btn.style'] = LEGACY_BTN_FILL[look.btn_fill];
      if (look.density && has(LEGACY_DENSITY, look.density)) t['space.density'] = LEGACY_DENSITY[look.density];
      if (look.container) t['space.container'] = look.container;
      if (look.motion && has(LEGACY_MOTION, look.motion)) t['motion.level'] = LEGACY_MOTION[look.motion];
      if (look.card_shadow && has(LEGACY_SHADOW, look.card_shadow)) t['shape.shadow'] = LEGACY_SHADOW[look.card_shadow];
      if (look.icons) t['icon.style'] = look.icons;

      var L = U.legacy || {};
      var blocks = Array.isArray(p.homeBlocks) && L.normalizeHomeBlocks ? L.normalizeHomeBlocks(p.homeBlocks) : (L.defaultHomeBlocks ? L.defaultHomeBlocks() : []);
      var sections = blocks.map(function (b) { var s = { id: 'b-' + b.id, t: 'block', p: { block: b.id } }; if (b.on === false) s.off = true; return s; });

      var comps = DEFAULT_CARD_COMPS.map(function (c) { return { c: c, on: true, p: {} }; });
      var hide = { desc: look.card_desc === 'hidden', oldPrice: look.card_oldprice === 'hidden', stock: look.card_stock === 'hidden', wishlist: look.card_wish === 'hidden' };
      comps.forEach(function (c) { if (hide[c.c]) c.on = false; });
      if (look.card_desc === 'shown') comps.splice(4, 0, { c: 'desc', on: true, p: {} });
      var card = { id: 'classic', name: 'الافتراضي', layout: 'classic', comps: comps, p: {} };

      return normalizeDesign({ v: VERSION, tokens: t, cards: [card], pages: [{ id: 'home', kind: 'system', sections: sections }] });
    }

    function inheritFor(type) {
      var def = has(SECTIONS, type) ? SECTIONS[type] : (has(COMPONENTS, type) ? COMPONENTS[type] : null), out = {};
      Object.keys(STYLE_INHERIT).forEach(function (k) { out[k] = STYLE_INHERIT[k]; });
      if (def && def.inherit) Object.keys(def.inherit).forEach(function (k) { out[k] = def.inherit[k]; });
      return out;
    }

    // ---------- أدوات التسوق: تصفية/ترتيب/ترقيم صفحة المنتجات + شريط السلة الثابت ----------
    var LISTING_DEF = { on: { t: 'bool', def: false }, chips: E(['off', 'categories', 'brands'], 'categories'), style: E(['pills', 'underline', 'boxed'], 'pills'), counts: { t: 'bool', def: true },
      sort: { t: 'bool', def: true }, pager: E(['off', 'pages', 'more'], 'pages'), perPage: { t: 'int', min: 4, max: 48, def: 12 } };
    // site.global: تطبيق هوية التصميم (tokens) على المتجر كله (الهيدر/الفوتر/الكتل القديمة) لا على أقسام v2 فقط — معطّل افتراضياً
    var SITE_DEF = { global: { t: 'bool', def: false } };
    var CARTBAR_DEF = { on: { t: 'bool', def: false }, style: E(['bar', 'pill', 'compact'], 'bar'), label: { t: 'text', max: 20, def: 'عرض السلة' }, showTotal: { t: 'bool', def: true } };
    function normalizeBlock(defs, raw, ctx, path) {
      var out = {}, src = isObj(raw) ? raw : {};
      Object.keys(defs).forEach(function (k) {
        var v = has(src, k) ? cleanVal(defs[k], src[k], ctx) : undefined;
        if (has(src, k) && v === undefined) ctx.issues.push({ path: path + '.' + k, code: 'invalid_value' });
        out[k] = (v === undefined || (defs[k].t === 'text' && !v)) ? defs[k].def : v;
      });
      Object.keys(src).forEach(function (k) { if (!has(defs, k)) ctx.issues.push({ path: path + '.' + k, code: 'unknown_prop' }); });
      return out;
    }

    // سلسلة ترحيل مستقبلية: MIGRATIONS[n] تحوّل من النسخة n إلى n+1
    var MIGRATIONS = {};
    function migrate(rawDesign, profile) {
      if (!isObj(rawDesign) || rawDesign.v === undefined || rawDesign.v === null) {
        var r0 = fromLegacy(profile); r0.from = 'legacy'; return r0;
      }
      var v = Number(rawDesign.v), cur = rawDesign;
      if (!isFinite(v) || v < 1) { var r1 = fromLegacy(profile); r1.from = 'legacy'; return r1; }
      if (v > VERSION) return { ok: false, design: null, issues: [{ path: 'v', code: 'too_new' }], from: 'future' };
      while (v < VERSION) { var fn = MIGRATIONS[v]; if (!fn) return { ok: false, design: null, issues: [{ path: 'v', code: 'no_migration' }], from: 'v' + v }; cur = fn(cur); v++; }
      var r2 = normalizeDesign(cur); r2.from = 'v' + VERSION; return r2;
    }

    return {
      VERSION: VERSION, DEVICES: DEVICES, LIMITS: LIMITS, TOKEN_DEFS: TOKEN_DEFS, STYLE_PROPS: STYLE_PROPS, COMPONENTS: COMPONENTS, SECTIONS: SECTIONS,
      SYSTEM_PAGES: SYSTEM_PAGES, SECTION_LAYOUTS: SECTION_LAYOUTS, RESERVED_SLUGS: RESERVED_SLUGS, CARD_COMPONENTS: CARD_COMPONENTS, CARD_LAYOUTS: CARD_LAYOUTS, CARD_ROLES: CARD_ROLES, ICONS: ICONS, LISTING_DEF: LISTING_DEF, CARTBAR_DEF: CARTBAR_DEF, SITE_DEF: SITE_DEF, BIND_SOURCES: BIND_SOURCES,
      normalizeDesign: normalizeDesign, normalizeTokens: function (r) { return normalizeTokens(r, null, ''); }, cleanGo: cleanGo, cleanBinding: cleanBinding,
      STYLE_INHERIT: STYLE_INHERIT, inheritFor: inheritFor, PAGE_PROPS: PAGE_PROPS, CARD_PROPS: CARD_PROPS, resolveProps: resolveProps, setProp: setProp, resetProp: resetProp, isOverridden: isOverridden,
      validateSlug: validateSlug, slugify: slugify, fromLegacy: fromLegacy, migrate: migrate, MIGRATIONS: MIGRATIONS,
      defaultDesign: function () { return normalizeDesign({}).design; }
    };
  }
  // @@SCHEMA-END

  var R = root.LookRegistry;
  if (!R) return;
  var api = createDesignSchema({
    text: R.sanitizeText, imageUrl: R.safeImageUrl, allowed: R.ALLOWED,
    legacy: { normalizeHomeBlocks: R.normalizeHomeBlocks, defaultHomeBlocks: R.defaultHomeBlocks, blockIds: Object.keys(R.BLOCK_DEFS) }
  });
  api.create = createDesignSchema;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DesignSchema = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {}));
