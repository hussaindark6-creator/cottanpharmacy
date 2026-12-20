/* ==========================================================
   design-cards.js — محرك بطاقات المنتجات (13 تصميماً ببنية مختلفة فعلاً) يُستخدم في المتجر ومعاينة المحرر بنفس الشيفرة.
   ----------------------------------------------------------
   • كل تصميم = بنية HTML مختلفة (مواضع الصورة/الاسم/الماركة/السعر/الخصم/الزر) + CSS للبطاقة + CSS للحاوية (شبكة/شريط/قائمة/خطوط/تدرّج/بينتو).
   • المكونات (image, badge, name, brand, desc, price, oldPrice, discount, stock, size, rating, addToCart, wishlist) تُفعَّل/تُخفى/تُرتَّب
     وتأخذ خصائص محددة من المخطط فقط؛ لا HTML ولا CSS حر. كل قيمة تُهرَّب أو تُحوَّل عبر جداول ثابتة.
   • التفاعل بسمات data-dnc-act (open/add/wish/alert) تُعالَج بمستمع واحد في المتجر (design-storefront.js)، فتعمل السلة والمفضلة كما هي.
   • الألوان من ثيم المتجر (--accent/--ink/--card…) مع بدائل من هوية v2، ويمكن تجاوزها لكل بطاقة (bg/fg/accent).
   ========================================================== */
(function (root) {
  var RAD = { none: '0', sm: '8px', md: '14px', lg: '22px', pill: '999px' };
  var SHAD = { none: 'none', soft: '0 2px 12px rgba(0,0,0,.08)', lift: '0 12px 32px rgba(0,0,0,.18)' };
  var PAD = { '0': '0', s: '.5rem', m: '1rem', l: '1.5rem', xl: '2rem' };
  var FS = { s: '.85em', m: '1em', l: '1.15em', xl: '1.35em' };
  var ALIGN = { start: 'start', center: 'center', end: 'end' };
  var HEX = /^#[0-9A-F]{6}$/;
  var BP = { tablet: 900, mobile: 600 };

  function esc(s) { return String(s === undefined || s === null ? '' : s).replace(/[&<>"'`]/g, function (m) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[m]; }); }
  function has(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }

  var ICON = {
    heart: function (on) { return '<svg viewBox="0 0 24 24" width="17" height="17" fill="' + (on ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7.5-4.9-10-9.5C.5 7.8 2.7 4 6.5 4 9 4 11 5.5 12 7c1-1.5 3-3 5.5-3 3.8 0 6 3.8 4.5 7.5C19.500 16.1 12 21 12 21Z"/></svg>'; },
    cart: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3h2l2.4 12.4a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.6L21 7H6"/><circle cx="10" cy="20.5" r="1.3"/><circle cx="17" cy="20.5" r="1.3"/></svg>',
    bag: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
    plus: '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 7L7 17M9 7h8v8"/></svg>',
    bell: '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0"/></svg>',
    ph: '<svg class="dnc-ph" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="22" y="6" width="20" height="9" rx="2"/><path d="M26 15v6c-6 3-9 7-9 13v20a4 4 0 0 0 4 4h22a4 4 0 0 0 4-4V34c0-6-3-10-9-13v-6"/><path d="M17 38h30"/></svg>'
  };

  // منتجات عيّنة لمعاينة المحرر (بلا اتصال بالمتجر)
  var SAMPLE = [
    { id: 's1', name: 'سيروم فيتامين سي المضيء 30 مل', brand: 'Typology', category: 'سيروم', desc: 'يوحّد لون البشرة ويمنحها إشراقة\nخفيف وسريع الامتصاص\nمناسب لجميع أنواع البشرة', size: '30 مل', price: '45,000 د.ع', oldPrice: '60,000 د.ع', discount: 25, inStock: true, low: null, img: '', rating: 4.8, reviews: 128, wished: false },
    { id: 's2', name: 'كريم مرطب للبشرة الجافة', brand: 'CeraVe', category: 'مرطبات', desc: 'ترطيب عميق لمدة 24 ساعة بتركيبة خالية من العطور', size: '50 مل', price: '22,500 د.ع', oldPrice: '', discount: null, inStock: true, low: null, img: '', rating: 4.5, reviews: 86, wished: true },
    { id: 's3', name: 'غسول وجه لطيف للبشرة الحساسة', brand: 'Cetaphil', category: 'غسولات', desc: 'ينظّف بلطف دون أن يجفف البشرة', size: '250 مل', price: '18,000 د.ع', oldPrice: '24,000 د.ع', discount: 25, inStock: true, low: 3, img: '', rating: 4.2, reviews: 41, wished: false },
    { id: 's4', name: 'واقي شمس SPF50 خفيف', brand: 'La Roche-Posay', category: 'واقيات الشمس', desc: 'حماية عالية بقوام مائي لا يترك أثراً أبيض', size: '50 مل', price: '38,000 د.ع', oldPrice: '', discount: null, inStock: false, low: null, img: '', rating: null, reviews: null, wished: false }
  ];

  function createCards(S, host) {
    host = host || {};

    // ---------- الشظايا (fragments) ----------
    function Ctx(card, vm, o) {
      var comps = {}, order = [];
      (card.comps || []).forEach(function (c) { if (c.on !== false) { comps[c.c] = c.p || {}; order.push(c.c); } });
      return { card: card, vm: vm, comps: comps, order: order, o: o || {} };
    }
    function on(cx, k) { return has(cx.comps, k); }
    function P(cx, k) { return cx.comps[k] || {}; }
    // الخيار العام من «المظهر»: يسري فقط حين لا تحدد البطاقة قيمة، وحين يختلف عن الافتراضي.
    function general(name, def) { var d = typeof document !== 'undefined' && document.documentElement, v = d && d.getAttribute('data-lk-' + name); return v && v !== def ? v : ''; }
    function overrides(card, cx) {
      var p = card.p || {}, o = [];
      if (p.shadow) o.push('shadow');
      if (p.align || P(cx, 'name').align) o.push('align');
      if (P(cx, 'price').style) o.push('price');
      return o.length ? ' data-ov="' + o.join(' ') + '"' : '';
    }

    function fImage(cx, def) {
      if (!on(cx, 'image')) return '';
      var p = P(cx, 'image'), vm = cx.vm, ratio = /^\d{1,2}:\d{1,2}$/.test(p.ratio || '') ? p.ratio : (def.ratio || '1:1'), st = ['aspect-ratio:' + ratio.replace(':', '/')];
      if (p.radius && has(RAD, p.radius)) st.push('border-radius:' + RAD[p.radius]);
      var fit = p.fit === 'contain' ? 'contain' : (p.fit === 'cover' ? 'cover' : (def.fit || 'cover'));
      var img = vm.img ? '<img src="' + esc(vm.img) + '" alt="' + esc(vm.name) + '" loading="lazy" decoding="async" style="object-fit:' + fit + '">' : ICON.ph;
      return '<div class="dnc-img" style="' + st.join(';') + '">' + img + '</div>';
    }
    function discountText(vm, style) { return style === 'tag' ? '−' + vm.discount + '%' : (style === 'round' ? vm.discount + '%' : 'خصم ' + vm.discount + '%'); }
    function fDiscount(cx, def) {
      if (!on(cx, 'discount') || !cx.vm.discount) return '';
      var st = P(cx, 'discount').style || def || 'pill';
      return '<span class="dnc-chip dnc-chip-disc dnc-chip-' + (['pill', 'tag', 'round'].indexOf(st) !== -1 ? st : 'pill') + '">' + esc(discountText(cx.vm, st)) + '</span>';
    }
    function fBadge(cx, def) {
      if (!on(cx, 'badge')) return '';
      var vm = cx.vm, st = P(cx, 'badge').style || general('badge', 'pill') || def || 'pill', cls = 'dnc-chip dnc-chip-badge dnc-chip-' + (['pill', 'tag', 'round'].indexOf(st) !== -1 ? st : 'pill');
      if (!vm.inStock) return '<span class="' + cls + ' is-out">نفذت الكمية</span>';
      if (vm.discount) return '<span class="' + cls + '">عرض</span>';
      return '';
    }
    function fStock(cx) {
      if (!on(cx, 'stock')) return '';
      var vm = cx.vm;
      if (!vm.inStock) return '<div class="dnc-stock is-out">نفذت الكمية</div>';
      if (vm.low) return '<div class="dnc-stock is-low">بقي ' + esc(vm.low) + ' فقط</div>';
      return '';
    }
    function textStyle(p) {
      var st = [];
      if (p.fontSize && has(FS, p.fontSize)) st.push('font-size:' + FS[p.fontSize]);
      if (p.align && has(ALIGN, p.align)) st.push('text-align:' + ALIGN[p.align]);
      if (p.lines && /^[123]$/.test(p.lines)) st.push('-webkit-line-clamp:' + p.lines);
      return st.length ? ' style="' + st.join(';') + '"' : '';
    }
    function fName(cx) { if (!on(cx, 'name')) return ''; var p = P(cx, 'name'); return '<h3 class="dnc-name"' + textStyle(p) + '>' + esc(cx.vm.name) + '</h3>'; }
    function fBrand(cx) {
      if (!on(cx, 'brand')) return ''; var vm = cx.vm, p = P(cx, 'brand');
      if (!vm.brand && !vm.category) return '';
      return '<div class="dnc-brand"' + textStyle(p) + '>' + (vm.brand ? '<b>' + esc(vm.brand) + '</b>' : '') + (vm.brand && vm.category ? '<i>·</i>' : '') + (vm.category ? '<span>' + esc(vm.category) + '</span>' : '') + '</div>';
    }
    function fSize(cx) { if (!on(cx, 'size') || !cx.vm.size) return ''; return '<span class="dnc-size">' + esc(cx.vm.size) + '</span>'; }
    function fDesc(cx) { if (!on(cx, 'desc') || !cx.vm.desc) return ''; var p = P(cx, 'desc'); return '<p class="dnc-desc"' + (p.lines ? ' style="-webkit-line-clamp:' + (/^[123]$/.test(p.lines) ? p.lines : 2) + '"' : '') + '>' + esc(String(cx.vm.desc).replace(/\s*\n\s*/g, ' ')) + '</p>'; }
    function fDescList(cx) {
      if (!on(cx, 'desc') || !cx.vm.desc) return '';
      var parts = String(cx.vm.desc).split(/\n|•|؛|;|\s-\s/).map(function (x) { return x.trim(); }).filter(Boolean).slice(0, 4);
      if (parts.length < 2) return '<p class="dnc-desc">' + esc(parts[0] || '') + '</p>';
      return '<ul class="dnc-points">' + parts.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
    }
    function fPrice(cx) { if (!on(cx, 'price')) return ''; var p = P(cx, 'price'); return '<span class="dnc-price dnc-price-' + (['bold', 'accent', 'pill'].indexOf(p.style) !== -1 ? p.style : 'bold') + '"' + textStyle({ fontSize: p.fontSize }) + '>' + esc(cx.vm.price) + '</span>'; }
    function fOld(cx) { if (!on(cx, 'oldPrice') || !cx.vm.oldPrice) return ''; return '<s class="dnc-old">' + esc(cx.vm.oldPrice) + '</s>'; }
    function fPrices(cx, cls) { var a = fPrice(cx), b = fOld(cx); return (a || b) ? '<div class="dnc-prices' + (cls ? ' ' + cls : '') + '">' + a + b + '</div>' : ''; }
    function fRating(cx) {
      if (!on(cx, 'rating') || cx.vm.rating === null || cx.vm.rating === undefined) return '';
      var r = Math.max(0, Math.min(5, Number(cx.vm.rating) || 0));
      return '<div class="dnc-rating" aria-label="' + esc(r) + ' من 5"><span class="dnc-stars" style="--r:' + (r / 5 * 100).toFixed(0) + '%">★★★★★</span>' + (cx.vm.reviews ? '<small>(' + esc(cx.vm.reviews) + ')</small>' : '') + '</div>';
    }
    function fWish(cx) {
      if (!on(cx, 'wishlist')) return '';
      return '<button type="button" class="dnc-wish' + (cx.vm.wished ? ' is-on' : '') + '" data-dnc-act="wish" aria-label="المفضلة" aria-pressed="' + (cx.vm.wished ? 'true' : 'false') + '">' + ICON.heart(cx.vm.wished) + '</button>';
    }
    // زر السلة: cart/bag/plus (أيقونة دائرية) — text (شريحة) — wide (عريض) — link (رابط بخط سفلي)
    function fCta(cx, defStyle) {
      if (!on(cx, 'addToCart')) return '';
      var p = P(cx, 'addToCart'), st = ['cart', 'bag', 'plus', 'text', 'wide', 'link', 'outline', 'flat'].indexOf(p.style) !== -1 ? p.style : (general('add-btn', 'cart') || defStyle || 'cart'), vm = cx.vm, label = p.label || 'أضيفي للسلة';
      var out = !vm.inStock, act = out ? 'alert' : 'add', aria = out ? 'أبلغيني عند التوفر' : 'أضف إلى السلة';
      var icon = out ? ICON.bell : (st === 'bag' ? ICON.bag : (st === 'plus' ? ICON.plus : ICON.cart));
      var txt = out ? 'أبلغيني عند التوفر' : label;
      var inner = (st === 'cart' || st === 'bag' || st === 'plus') ? icon : (st === 'link' ? '<span>' + esc(txt) + '</span>' + ICON.arrow : icon + '<span>' + esc(txt) + '</span>');
      return '<button type="button" class="dnc-btn dnc-btn-' + st + (out ? ' is-alert' : '') + '" data-dnc-act="' + act + '" aria-label="' + esc(aria) + '">' + inner + '</button>';
    }

    // ---------- تجميع جسم البطاقة بحسب ترتيب المكونات ----------
    function body(cx, skip, o) {
      o = o || {}; var out = '', done = {};
      cx.order.forEach(function (k) {
        if (skip.indexOf(k) !== -1 || done[k]) return;
        var h = '';
        if (k === 'name') h = fName(cx); else if (k === 'brand') h = fBrand(cx); else if (k === 'desc') h = o.points ? fDescList(cx) : fDesc(cx);
        else if (k === 'price' || k === 'oldPrice') { done.price = done.oldPrice = 1; h = fPrices(cx, o.pricesCls); }
        else if (k === 'rating') h = fRating(cx); else if (k === 'size') h = fSize(cx); else if (k === 'stock') h = fStock(cx);
        else if (k === 'discount') h = o.discountInBody ? fDiscount(cx) : ''; else if (k === 'addToCart') h = o.cta ? fCta(cx, o.cta) : '';
        out += h;
      });
      return out;
    }
    function chips(cx, defs) { return fBadge(cx, defs) + fDiscount(cx, defs); }

    // ---------- التصاميم: بنية + CSS للبطاقة + CSS/افتراضيات الحاوية ----------
    var L = {};

    L.classic = { cols: [2, 3, 4], html: function (cx) {
      return '<div class="dnc-media">' + fWish(cx) + '<div class="dnc-corner">' + fDiscount(cx) + fBadge(cx) + '</div>' + fImage(cx, { ratio: '1:1' }) + '</div>' +
        '<div class="dnc-body">' + body(cx, ['image', 'wishlist', 'discount', 'badge'], { cta: 'wide', pricesCls: '' }) + '</div>';
    }, css: '.dnc-L-classic{background:var(--dnc-bg);border:1px solid var(--dnc-line);border-radius:var(--dnc-r,22px);overflow:hidden;display:flex;flex-direction:column;box-shadow:var(--dnc-sh)}' +
      '.dnc-L-classic .dnc-media{position:relative}.dnc-L-classic .dnc-corner{position:absolute;inset-block-start:12px;inset-inline-start:12px;display:flex;gap:6px;z-index:2}' +
      '.dnc-L-classic .dnc-wish{position:absolute;inset-block-start:12px;inset-inline-end:12px;z-index:2}.dnc-L-classic .dnc-chip{background:#fde8e4;color:#c2543f}.dnc-L-classic .dnc-chip.is-out{background:#e5e7eb;color:#374151}' +
      '.dnc-L-classic .dnc-body{padding:var(--dnc-py,14px) var(--dnc-px,14px);display:flex;flex-direction:column;gap:6px;flex:1}.dnc-L-classic .dnc-brand{font-size:.78em;color:var(--dnc-soft)}.dnc-L-classic .dnc-brand b{color:#a9824a;font-weight:700;margin-inline-end:4px}.dnc-L-classic .dnc-brand i{margin-inline:4px;font-style:normal}' +
      '.dnc-L-classic .dnc-prices{margin-top:auto;padding-top:6px}.dnc-L-classic .dnc-btn-wide{margin-top:8px}' };

    L['minimal-lux'] = { cols: [2, 3, 4], html: function (cx) {
      return '<div class="dnc-tile">' + '<div class="dnc-corner">' + fBadge(cx, 'tag') + fDiscount(cx, 'tag') + '</div>' + fWish(cx) + fImage(cx, { ratio: '4:5', fit: 'contain' }) + (on(cx, 'addToCart') ? '<div class="dnc-reveal">' + fCta(cx, 'link') + '</div>' : '') + '</div>' +
        '<div class="dnc-row"><div class="dnc-col">' + fName(cx) + fBrand(cx) + fSize(cx) + '</div>' + fPrices(cx, 'is-end') + '</div>';
    }, css: '.dnc-L-minimal-lux{background:transparent;display:flex;flex-direction:column;gap:10px}.dnc-L-minimal-lux .dnc-tile{position:relative;background:var(--dnc-bg-o,#f6f6f4);border-radius:var(--dnc-r,0);overflow:hidden;padding:var(--dnc-py,0);box-shadow:var(--dnc-sh)}' +
      '.dnc-L-minimal-lux .dnc-img{background:transparent;padding:14%}.dnc-L-minimal-lux .dnc-img img{mix-blend-mode:multiply}.dnc-L-minimal-lux .dnc-corner{position:absolute;inset-block-start:10px;inset-inline-start:12px;z-index:2;display:flex;gap:6px}' +
      '.dnc-L-minimal-lux .dnc-chip{background:transparent;padding:0;font-size:.68em;letter-spacing:.06em;text-transform:uppercase;color:var(--dnc-soft);font-weight:700}.dnc-L-minimal-lux .dnc-wish{position:absolute;inset-block-start:6px;inset-inline-end:6px;z-index:2;background:transparent;border:0;width:32px;height:32px}' +
      '.dnc-L-minimal-lux .dnc-reveal{position:absolute;inset-inline:0;inset-block-end:10px;display:flex;justify-content:center;z-index:2}.dnc-L-minimal-lux .dnc-btn-link{background:#fff;padding:7px 14px;border-radius:999px;box-shadow:0 2px 10px rgba(0,0,0,.1)}' +
      '.dnc-L-minimal-lux .dnc-row{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;padding:0 2px}.dnc-L-minimal-lux .dnc-col{min-width:0;display:flex;flex-direction:column;gap:2px}.dnc-L-minimal-lux .dnc-name{font-size:.88em}.dnc-L-minimal-lux .dnc-brand{font-size:.74em;color:var(--dnc-soft)}.dnc-L-minimal-lux .dnc-brand b{font-weight:500}' +
      '.dnc-L-minimal-lux .dnc-prices.is-end{flex-direction:column;align-items:flex-end;gap:0}.dnc-L-minimal-lux .dnc-price{font-size:.84em;font-weight:600}.dnc-L-minimal-lux .dnc-old{font-size:.72em}' +
      '@media (hover:hover){.dnc-L-minimal-lux .dnc-reveal{opacity:0;transform:translateY(8px);transition:.25s}.dnc-L-minimal-lux:hover .dnc-reveal{opacity:1;transform:none}}' };

    L['editorial-row'] = { cols: [1, 1, 2], html: function (cx) {
      return '<div class="dnc-media">' + '<div class="dnc-corner">' + fBadge(cx, 'tag') + '</div>' + fImage(cx, { ratio: '3:4', fit: 'contain' }) + '</div>' +
        '<div class="dnc-copy">' + body(cx, ['image', 'badge', 'wishlist', 'discount'], { points: true, cta: 'link', pricesCls: 'is-inline' }) + '</div>';
    }, css: '.dnc-L-editorial-row{display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);gap:18px;align-items:center;padding:var(--dnc-py,14px) var(--dnc-px,0);border-block-end:1px solid var(--dnc-line);background:transparent}' +
      '.dnc-L-editorial-row .dnc-media{align-self:center;position:relative;background:var(--dnc-bg-o,#faf6f1);border-radius:var(--dnc-r,4px);overflow:hidden}.dnc-L-editorial-row .dnc-img{background:transparent;padding:10%}.dnc-L-editorial-row .dnc-corner{position:absolute;inset-block-start:8px;inset-inline-start:10px;z-index:2}' +
      '.dnc-L-editorial-row .dnc-chip{background:transparent;padding:0;font-size:.7em;letter-spacing:.08em;text-transform:uppercase;color:var(--dnc-accent);font-weight:800}.dnc-L-editorial-row .dnc-copy{display:flex;flex-direction:column;gap:9px;min-width:0}' +
      '.dnc-L-editorial-row .dnc-brand{font-size:.72em;letter-spacing:.1em;text-transform:uppercase;color:var(--dnc-soft)}.dnc-L-editorial-row .dnc-name{font-family:Georgia,"Amiri","Times New Roman",serif;font-size:1.35em;font-weight:500;line-height:1.3;-webkit-line-clamp:3}' +
      '.dnc-L-editorial-row .dnc-points{margin:0;padding-inline-start:1.1em;font-size:.88em;line-height:1.7;color:var(--dnc-ink)}.dnc-L-editorial-row .dnc-desc{font-size:.88em;line-height:1.7;color:var(--dnc-soft);-webkit-line-clamp:4}' +
      '.dnc-L-editorial-row .dnc-prices.is-inline{flex-direction:row;align-items:baseline;gap:10px}.dnc-L-editorial-row .dnc-btn-link{align-self:flex-start;margin-top:2px}' +
      '@media (max-width:480px){.dnc-L-editorial-row{grid-template-columns:minmax(0,.8fr) minmax(0,1.2fr);gap:12px}}' };

    L['modern-shop'] = { cols: [2, 3, 4], html: function (cx) {
      return '<div class="dnc-stage"><div class="dnc-corner">' + fBadge(cx, 'pill') + '</div>' + fWish(cx) + fImage(cx, { ratio: '1:1', fit: 'contain' }) + '</div>' +
        '<div class="dnc-body">' + body(cx, ['image', 'badge', 'wishlist', 'discount', 'addToCart', 'price', 'oldPrice'], {}) +
        '<div class="dnc-foot">' + fPrices(cx, '') + fCta(cx, 'cart') + '</div></div>';
    }, css: '.dnc-L-modern-shop{background:var(--dnc-bg-o,#f7f7f9);border-radius:var(--dnc-r,20px);padding:var(--dnc-py,10px) var(--dnc-px,10px);display:flex;flex-direction:column;gap:10px;box-shadow:var(--dnc-sh)}' +
      '.dnc-L-modern-shop .dnc-stage{position:relative;background:#fff;border-radius:calc(var(--dnc-r,20px) - 6px);overflow:hidden}.dnc-L-modern-shop .dnc-img{background:transparent;padding:8%}.dnc-L-modern-shop .dnc-corner{position:absolute;inset-block-start:10px;inset-inline-start:10px;z-index:2;display:flex;gap:6px}' +
      '.dnc-L-modern-shop .dnc-chip{background:var(--dnc-accent);color:var(--dnc-on);font-size:.7em;padding:4px 10px;border-radius:7px}.dnc-L-modern-shop .dnc-chip.is-out{background:#6b7280}.dnc-L-modern-shop .dnc-wish{position:absolute;inset-block-start:8px;inset-inline-end:8px;z-index:2;background:#fff}' +
      '.dnc-L-modern-shop .dnc-body{display:flex;flex-direction:column;gap:5px;padding:2px 4px 4px;flex:1}.dnc-L-modern-shop .dnc-brand{font-size:.68em;letter-spacing:.07em;text-transform:uppercase;color:var(--dnc-soft)}.dnc-L-modern-shop .dnc-brand i{display:none}.dnc-L-modern-shop .dnc-brand span{margin-inline-start:6px}' +
      '.dnc-L-modern-shop .dnc-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:auto;padding-top:6px}.dnc-L-modern-shop .dnc-prices{flex-direction:column;align-items:flex-start;gap:0}.dnc-L-modern-shop .dnc-btn-cart,.dnc-L-modern-shop .dnc-btn-bag,.dnc-L-modern-shop .dnc-btn-plus{background:color-mix(in srgb,var(--dnc-accent) 14%,#fff);color:var(--dnc-accent)}' };

    L['compact-slider'] = { cols: [0, 0, 0], slider: true, html: function (cx) {
      return '<div class="dnc-stage"><div class="dnc-corner">' + chips(cx, 'pill') + '</div>' + fWish(cx) + fImage(cx, { ratio: '1:1', fit: 'contain' }) + (on(cx, 'addToCart') ? '<div class="dnc-fab">' + fCta(cx, 'cart') + '</div>' : '') + '</div>' +
        '<div class="dnc-body">' + body(cx, ['image', 'badge', 'discount', 'wishlist', 'addToCart'], {}) + '</div>';
    }, css: '.dnc-L-compact-slider{display:flex;flex-direction:column;gap:8px;background:transparent}.dnc-L-compact-slider .dnc-stage{position:relative;background:var(--dnc-bg-o,#f3f3f3);border-radius:var(--dnc-r,14px);overflow:hidden;box-shadow:var(--dnc-sh)}' +
      '.dnc-L-compact-slider .dnc-img{background:transparent;padding:10%}.dnc-L-compact-slider .dnc-corner{position:absolute;inset-block-start:8px;inset-inline-start:8px;display:flex;flex-wrap:wrap;gap:4px;z-index:2}.dnc-L-compact-slider .dnc-chip{background:#fff;color:var(--dnc-ink);border:1px solid var(--dnc-line);font-size:.66em;padding:2px 8px;border-radius:999px}' +
      '.dnc-L-compact-slider .dnc-chip-disc{color:#dc2626;border-color:#fecaca}.dnc-L-compact-slider .dnc-wish{position:absolute;inset-block-start:6px;inset-inline-end:6px;z-index:2;background:transparent;border:0;width:28px;height:28px;color:#6b7280}' +
      '.dnc-L-compact-slider .dnc-fab{position:absolute;inset-block-end:8px;inset-inline-end:8px;z-index:2}.dnc-L-compact-slider .dnc-btn-cart,.dnc-L-compact-slider .dnc-btn-bag,.dnc-L-compact-slider .dnc-btn-plus{width:34px;height:34px;background:#2b2b2b;color:#fff}' +
      '.dnc-L-compact-slider .dnc-body{display:flex;flex-direction:column;gap:3px;padding:0 2px}.dnc-L-compact-slider .dnc-brand{font-size:.68em;color:var(--dnc-soft)}.dnc-L-compact-slider .dnc-brand b{font-weight:500;color:inherit}.dnc-L-compact-slider .dnc-name{font-size:.86em;font-weight:600}.dnc-L-compact-slider .dnc-rating{font-size:.7em}' +
      '.dnc-L-compact-slider .dnc-prices{gap:6px;margin-top:2px}.dnc-L-compact-slider .dnc-price{font-size:.95em}' +
      '@media (hover:hover){.dnc-L-compact-slider .dnc-fab{opacity:0;transform:translateY(6px);transition:.2s}.dnc-L-compact-slider:hover .dnc-fab{opacity:1;transform:none}}' };

    L['horizontal-list'] = { cols: [1, 1, 2], html: function (cx) {
      return '<div class="dnc-thumb">' + fImage(cx, { ratio: '1:1' }) + '</div>' +
        '<div class="dnc-main">' + fName(cx) + '<div class="dnc-tags">' + (on(cx, 'brand') && cx.vm.brand ? '<span class="dnc-tag">' + esc(cx.vm.brand) + '</span>' : '') + fSize(cx) + fDiscount(cx, 'tag') + fBadge(cx, 'tag') + '</div>' + fRating(cx) + fPrices(cx, '') + '</div>' +
        '<div class="dnc-side">' + fWish(cx) + fCta(cx, 'cart') + '</div>';
    }, css: '.dnc-L-horizontal-list{display:grid;grid-template-columns:84px minmax(0,1fr) auto;gap:12px;align-items:center;background:var(--dnc-bg);border-radius:var(--dnc-r,16px);padding:var(--dnc-py,10px) var(--dnc-px,10px);box-shadow:var(--dnc-sh,0 1px 6px rgba(0,0,0,.06))}' +
      '.dnc-L-horizontal-list .dnc-thumb .dnc-img{border-radius:12px;background:var(--dnc-imgbg,#eef6f3)}.dnc-L-horizontal-list .dnc-main{display:flex;flex-direction:column;gap:5px;min-width:0}.dnc-L-horizontal-list .dnc-name{font-size:.92em;-webkit-line-clamp:2}' +
      '.dnc-L-horizontal-list .dnc-tags{display:flex;gap:5px;flex-wrap:wrap}.dnc-L-horizontal-list .dnc-tag,.dnc-L-horizontal-list .dnc-size,.dnc-L-horizontal-list .dnc-chip{font-size:.68em;padding:2px 8px;border-radius:6px;background:color-mix(in srgb,var(--dnc-accent) 12%,#fff);color:var(--dnc-accent);font-weight:700}' +
      '.dnc-L-horizontal-list .dnc-price{color:var(--dnc-accent);font-size:1.02em}.dnc-L-horizontal-list .dnc-side{display:flex;flex-direction:column;align-items:center;gap:8px}.dnc-L-horizontal-list .dnc-wish{width:28px;height:28px;border:0;background:transparent}' +
      '.dnc-L-horizontal-list .dnc-btn-cart,.dnc-L-horizontal-list .dnc-btn-bag,.dnc-L-horizontal-list .dnc-btn-plus{background:var(--dnc-accent);color:var(--dnc-on);width:38px;height:38px}' };

    L.floating = { cols: [2, 3, 4], html: function (cx) {
      return '<div class="dnc-stage">' + fImage(cx, { ratio: '1:1', fit: 'contain' }) + '<div class="dnc-fl dnc-fl-a">' + fDiscount(cx, 'pill') + '</div><div class="dnc-fl dnc-fl-b">' + fRating(cx) + '</div><div class="dnc-fl dnc-fl-c">' + fCta(cx, 'text') + '</div></div>' +
        '<div class="dnc-body">' + body(cx, ['image', 'discount', 'rating', 'addToCart', 'badge', 'wishlist'], { pricesCls: 'is-center' }) + '</div>';
    }, css: '.dnc-L-floating{display:flex;flex-direction:column;gap:0;background:transparent;text-align:center}.dnc-L-floating .dnc-stage{position:relative;margin-bottom:20px}.dnc-L-floating .dnc-img{background:radial-gradient(circle at 50% 40%,#fff,var(--dnc-bg-o,#efece6));border-radius:var(--dnc-r,22px);padding:10%}' +
      '.dnc-L-floating .dnc-fl{position:absolute;z-index:2}.dnc-L-floating .dnc-fl-a{inset-block-start:10px;inset-inline-start:10px}.dnc-L-floating .dnc-fl-b{inset-block-start:10px;inset-inline-end:10px}.dnc-L-floating .dnc-fl-c{inset-inline:0;inset-block-end:-18px;display:flex;justify-content:center}' +
      '.dnc-L-floating .dnc-rating{background:#fff;box-shadow:0 3px 14px rgba(0,0,0,.12);border-radius:10px;padding:5px 9px;font-size:.72em}.dnc-L-floating .dnc-chip{background:var(--dnc-accent);color:var(--dnc-on);padding:4px 11px;font-size:.7em}' +
      '.dnc-L-floating .dnc-btn-text,.dnc-L-floating .dnc-btn-wide{background:#fff;border:1.5px solid var(--dnc-ink);color:var(--dnc-ink);border-radius:999px;padding:7px 16px;font-size:.78em;box-shadow:0 3px 12px rgba(0,0,0,.08)}.dnc-L-floating .dnc-btn-cart,.dnc-L-floating .dnc-btn-bag,.dnc-L-floating .dnc-btn-plus{background:#fff;border:1.5px solid var(--dnc-ink);color:var(--dnc-ink)}' +
      '.dnc-L-floating .dnc-body{display:flex;flex-direction:column;gap:4px;align-items:center;padding-top:6px}.dnc-L-floating .dnc-name{font-size:.86em;font-weight:600;letter-spacing:.02em}.dnc-L-floating .dnc-prices.is-center{justify-content:center}' };

    L['promo-banner'] = { cols: [1, 1, 2], html: function (cx) {
      return '<div class="dnc-inner"><div class="dnc-pane"><div class="dnc-hex">' + fBadge(cx, 'tag') + '</div>' + fImage(cx, { ratio: '1:1', fit: 'contain' }) + '</div>' +
        '<div class="dnc-info">' + fName(cx) + fDesc(cx) + '<div class="dnc-big">' + fOld(cx) + fPrice(cx) + '</div>' + fCta(cx, 'text') + '</div></div>' + (on(cx, 'discount') && cx.vm.discount ? '<div class="dnc-seal"><b>' + esc(cx.vm.discount) + '</b><small>%</small><span>خصم</span></div>' : '');
    }, css: '.dnc-L-promo-banner{position:relative;background:linear-gradient(135deg,var(--dnc-accent),color-mix(in srgb,var(--dnc-accent) 55%,#000));border-radius:var(--dnc-r,24px);padding:10px 10px 26px;overflow:visible;box-shadow:var(--dnc-sh)}' +
      '.dnc-L-promo-banner .dnc-inner{display:grid;grid-template-columns:minmax(0,.9fr) minmax(0,1.1fr);background:var(--dnc-bg-o,#f3f3f3);border-radius:calc(var(--dnc-r,24px) - 6px);overflow:hidden;color:#1f2937}.dnc-L-promo-banner .dnc-pane{position:relative;background:#ececec;display:flex;align-items:center}.dnc-L-promo-banner .dnc-img{background:transparent;padding:8%;width:100%}' +
      '.dnc-L-promo-banner .dnc-hex{position:absolute;inset-block-start:8px;inset-inline-start:8px;z-index:2}.dnc-L-promo-banner .dnc-chip{background:#facc15;color:#1f2937;font-size:.66em;font-weight:900;padding:6px 9px;border-radius:8px}' +
      '.dnc-L-promo-banner .dnc-info{padding:14px;display:flex;flex-direction:column;gap:7px;justify-content:center;min-width:0}.dnc-L-promo-banner .dnc-name{font-size:1.05em;font-weight:800;-webkit-line-clamp:3}.dnc-L-promo-banner .dnc-desc{font-size:.78em;color:#4b5563;-webkit-line-clamp:2}' +
      '.dnc-L-promo-banner .dnc-big{display:flex;flex-direction:column;gap:0}.dnc-L-promo-banner .dnc-old{font-size:.95em;color:#6b7280}.dnc-L-promo-banner .dnc-price{font-size:1.7em;font-weight:900;color:var(--dnc-accent);line-height:1.1}' +
      '.dnc-L-promo-banner .dnc-btn-text,.dnc-L-promo-banner .dnc-btn-wide{background:#1f1f1f;color:#fff;border-radius:999px;padding:8px 16px;font-size:.78em;align-self:flex-start}.dnc-L-promo-banner .dnc-btn-cart,.dnc-L-promo-banner .dnc-btn-bag,.dnc-L-promo-banner .dnc-btn-plus{background:#1f1f1f;color:#fff;align-self:flex-start}' +
      '.dnc-L-promo-banner .dnc-seal{position:absolute;inset-block-end:-6px;inset-inline-start:14px;width:74px;height:74px;border-radius:50%;background:#dc2626;color:#fff;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1;box-shadow:0 6px 18px rgba(0,0,0,.28);transform:rotate(-8deg)}' +
      '.dnc-L-promo-banner .dnc-seal b{font-size:1.5em;font-weight:900;display:inline}.dnc-L-promo-banner .dnc-seal small{font-size:.8em;font-weight:900}.dnc-L-promo-banner .dnc-seal span{font-size:.62em;font-weight:700;margin-top:2px}' };

    L['grid-lines'] = { cols: [2, 3, 4], lines: true, html: function (cx) {
      return fWish(cx) + fImage(cx, { ratio: '1:1', fit: 'contain' }) + '<div class="dnc-cap">' + fName(cx) + fPrices(cx, 'is-center') + (on(cx, 'addToCart') ? '<div class="dnc-reveal">' + fCta(cx, 'link') + '</div>' : '') + '</div>';
    }, css: '.dnc-L-grid-lines{position:relative;background:var(--dnc-bg-o,var(--dnc-bg));padding:var(--dnc-py,18px) var(--dnc-px,14px);display:flex;flex-direction:column;gap:10px;text-align:center;border-radius:0}.dnc-L-grid-lines .dnc-img{background:transparent;padding:6%}' +
      '.dnc-L-grid-lines .dnc-wish{position:absolute;inset-block-start:8px;inset-inline-end:8px;z-index:2;background:transparent;border:0;width:28px;height:28px}.dnc-L-grid-lines .dnc-cap{display:flex;flex-direction:column;gap:5px;align-items:center}.dnc-L-grid-lines .dnc-name{font-size:.74em;letter-spacing:.07em;text-transform:uppercase;font-weight:500;-webkit-line-clamp:2}' +
      '.dnc-L-grid-lines .dnc-prices.is-center{justify-content:center}.dnc-L-grid-lines .dnc-price{font-size:.8em;font-weight:500}.dnc-L-grid-lines .dnc-old{font-size:.7em}.dnc-L-grid-lines .dnc-reveal{min-height:22px;display:flex;justify-content:center}.dnc-L-grid-lines .dnc-btn-link{font-size:.72em}' +
      '@media (hover:hover){.dnc-L-grid-lines .dnc-reveal{opacity:0;transition:.2s}.dnc-L-grid-lines:hover .dnc-reveal{opacity:1}}' };

    L.asymmetric = { cols: [2, 2, 3], stagger: true, html: function (cx) {
      return '<div class="dnc-tile">' + fWish(cx) + fImage(cx, { ratio: '4:5', fit: 'contain' }) + '</div><div class="dnc-row"><div class="dnc-col">' + fName(cx) + fBrand(cx) + '</div>' + fPrices(cx, 'is-end') + '</div>';
    }, css: '.dnc-L-asymmetric{display:flex;flex-direction:column;gap:8px;background:transparent}.dnc-L-asymmetric .dnc-tile{position:relative;background:var(--dnc-bg-o,#eef0f2);border-radius:var(--dnc-r,0);overflow:hidden;box-shadow:var(--dnc-sh)}.dnc-L-asymmetric .dnc-img{background:transparent;padding:12%}' +
      '.dnc-L-asymmetric .dnc-wish{position:absolute;inset-block-start:6px;inset-inline-end:6px;z-index:2;background:transparent;border:0}.dnc-L-asymmetric .dnc-row{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}.dnc-L-asymmetric .dnc-col{min-width:0;display:flex;flex-direction:column;gap:1px}' +
      '.dnc-L-asymmetric .dnc-name{font-size:.84em;font-weight:500}.dnc-L-asymmetric .dnc-brand{font-size:.62em;letter-spacing:.08em;text-transform:uppercase;color:var(--dnc-soft)}.dnc-L-asymmetric .dnc-brand i,.dnc-L-asymmetric .dnc-brand span{display:none}.dnc-L-asymmetric .dnc-prices.is-end{flex-direction:column;align-items:flex-end;gap:0}.dnc-L-asymmetric .dnc-price{font-size:.84em;font-weight:500}' };

    L['boutique-center'] = { cols: [2, 3, 4], html: function (cx) {
      return '<div class="dnc-frame">' + fWish(cx) + fImage(cx, { ratio: '1:1', fit: 'contain' }) + '</div><div class="dnc-body">' + body(cx, ['image', 'wishlist', 'badge', 'discount'], { cta: 'wide', pricesCls: 'is-center' }) + '</div>';
    }, css: '.dnc-L-boutique-center{background:var(--dnc-bg);border:1px solid var(--dnc-line);border-radius:var(--dnc-r,4px);padding:var(--dnc-py,12px) var(--dnc-px,12px);display:flex;flex-direction:column;gap:10px;text-align:center;box-shadow:var(--dnc-sh,0 8px 30px rgba(0,0,0,.08))}' +
      '.dnc-L-boutique-center .dnc-frame{position:relative}.dnc-L-boutique-center .dnc-img{background:#faf9f7;padding:6%}.dnc-L-boutique-center .dnc-wish{position:absolute;inset-block-start:6px;inset-inline-end:6px;z-index:2;border-radius:4px;background:#f1f1f1;border:0;width:30px;height:30px}.dnc-L-boutique-center .dnc-wish.is-on{color:#f43f5e}' +
      '.dnc-L-boutique-center .dnc-body{display:flex;flex-direction:column;gap:6px;align-items:stretch;flex:1}.dnc-L-boutique-center .dnc-name{font-family:Georgia,"Amiri",serif;font-size:1.12em;font-weight:500;-webkit-line-clamp:2}.dnc-L-boutique-center .dnc-prices.is-center{justify-content:center}.dnc-L-boutique-center .dnc-price{font-family:Georgia,"Amiri",serif;font-size:1.15em;font-weight:800}' +
      '.dnc-L-boutique-center .dnc-desc{font-size:.8em;color:var(--dnc-soft);-webkit-line-clamp:3}.dnc-L-boutique-center .dnc-btn-wide{margin-top:auto;border:1.5px solid #111;background:var(--dnc-accent);color:var(--dnc-on);border-radius:3px;box-shadow:4px 4px 0 #111;transition:transform .15s,box-shadow .15s}' +
      '.dnc-L-boutique-center .dnc-btn-wide:hover,.dnc-L-boutique-center:hover .dnc-btn-wide{transform:translate(2px,2px);box-shadow:2px 2px 0 #111}' };

    L['bento-feature'] = { cols: [2, 3, 4], bento: true, html: function (cx) {
      return '<div class="dnc-tile">' + fImage(cx, { ratio: '3:4' }) + '<div class="dnc-corner">' + fBadge(cx, 'tag') + '</div>' + fWish(cx) + '<div class="dnc-over">' + fName(cx) + '</div></div>' +
        '<div class="dnc-actions">' + fCta(cx, 'plus') + fPrices(cx, 'is-chip') + '</div>';
    }, css: '.dnc-L-bento-feature{display:flex;flex-direction:column;gap:8px;background:transparent}.dnc-L-bento-feature .dnc-tile{position:relative;border-radius:var(--dnc-r,6px);overflow:hidden;flex:1;min-height:0;box-shadow:var(--dnc-sh)}.dnc-L-bento-feature .dnc-img{height:100%;aspect-ratio:auto!important;min-height:180px}' +
      '.dnc-L-bento-feature .dnc-corner{position:absolute;inset-block-start:8px;inset-inline-start:8px;z-index:2}.dnc-L-bento-feature .dnc-chip{background:#111;color:#fff;font-size:.66em;padding:3px 8px}.dnc-L-bento-feature .dnc-wish{position:absolute;inset-block-start:8px;inset-inline-end:8px;z-index:2;width:28px;height:28px;background:#fff}' +
      '.dnc-L-bento-feature .dnc-over{position:absolute;inset-inline:0;inset-block-end:0;padding:28px 10px 8px;background:linear-gradient(transparent,rgba(0,0,0,.6));color:#fff;z-index:1}.dnc-L-bento-feature .dnc-name{font-size:.82em;font-weight:700;-webkit-line-clamp:2;color:#fff}' +
      '.dnc-L-bento-feature .dnc-actions{display:flex;gap:0;align-items:stretch}.dnc-L-bento-feature .dnc-btn{background:#17262a;color:#fff;border-radius:3px 0 0 3px;min-height:34px;width:38px;flex:none}.dnc-L-bento-feature .dnc-btn-text,.dnc-L-bento-feature .dnc-btn-wide{flex:1;width:auto;padding:0 12px;font-size:.78em;justify-content:space-between}' +
      '.dnc-L-bento-feature .dnc-prices.is-chip{flex:1;border:1px solid var(--dnc-line);border-inline-start:0;justify-content:center;align-items:center;padding:0 8px;background:var(--dnc-bg);border-radius:0 3px 3px 0;flex-direction:row;gap:6px}.dnc-L-bento-feature .dnc-price{font-size:.8em;font-weight:600}.dnc-L-bento-feature .dnc-old{font-size:.68em}' };

    L['glass-layered'] = { cols: [2, 3, 4], html: function (cx) {
      return '<div class="dnc-stage">' + fImage(cx, { ratio: '4:5' }) + '<div class="dnc-corner">' + fBadge(cx, 'pill') + fDiscount(cx, 'pill') + '</div>' + fWish(cx) +
        '<div class="dnc-glass"><div class="dnc-gl-t">' + body(cx, ['image', 'badge', 'discount', 'wishlist', 'addToCart', 'price', 'oldPrice'], {}) + '</div><div class="dnc-gl-b">' + fPrices(cx, '') + fCta(cx, 'cart') + '</div></div></div>';
    }, css: '.dnc-L-glass-layered{background:transparent}.dnc-L-glass-layered .dnc-stage{position:relative;border-radius:var(--dnc-r,24px);overflow:hidden;box-shadow:var(--dnc-sh,0 10px 30px rgba(0,0,0,.14))}.dnc-L-glass-layered .dnc-img{background:linear-gradient(160deg,#e9e4f5,#f6e6ea)}' +
      '.dnc-L-glass-layered .dnc-corner{position:absolute;inset-block-start:10px;inset-inline-start:10px;display:flex;gap:6px;z-index:2}.dnc-L-glass-layered .dnc-chip{background:rgba(255,255,255,.7);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);color:var(--dnc-ink);font-size:.68em;padding:4px 10px}' +
      '.dnc-L-glass-layered .dnc-wish{position:absolute;inset-block-start:10px;inset-inline-end:10px;z-index:2;background:rgba(255,255,255,.7);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);border:0}' +
      '.dnc-L-glass-layered .dnc-glass{position:absolute;inset-inline:8px;inset-block-end:8px;z-index:2;background:rgba(255,255,255,.62);backdrop-filter:blur(14px) saturate(1.3);-webkit-backdrop-filter:blur(14px) saturate(1.3);border:1px solid rgba(255,255,255,.7);border-radius:calc(var(--dnc-r,24px) - 8px);padding:9px 11px;display:flex;flex-direction:column;gap:4px;color:#1f2937}' +
      '.dnc-L-glass-layered .dnc-gl-t{display:flex;flex-direction:column;gap:1px}.dnc-L-glass-layered .dnc-gl-b{display:flex;align-items:center;justify-content:space-between;gap:8px}.dnc-L-glass-layered .dnc-brand{font-size:.64em;letter-spacing:.07em;text-transform:uppercase;color:#4b5563}.dnc-L-glass-layered .dnc-brand i,.dnc-L-glass-layered .dnc-brand span{display:none}' +
      '.dnc-L-glass-layered .dnc-name{font-size:.82em;-webkit-line-clamp:1}.dnc-L-glass-layered .dnc-prices{gap:6px;align-items:baseline}.dnc-L-glass-layered .dnc-btn-cart,.dnc-L-glass-layered .dnc-btn-bag,.dnc-L-glass-layered .dnc-btn-plus{width:34px;height:34px;background:var(--dnc-accent);color:var(--dnc-on)}' };


    L['bordered-action'] = { cols: [2, 3, 3], bordered: true, html: function (cx) {
      return '<div class="dnc-cell">' + fImage(cx, { ratio: '3:4', fit: 'contain' }) + '<div class="dnc-cap">' + fName(cx) + '<div class="dnc-pw">' + fPrices(cx, 'is-center') + '</div></div>' + fWish(cx) + '</div>' +
        '<div class="dnc-actionbar">' + fCta(cx, 'flat') + '<span class="dnc-arrow" aria-hidden="true">' + ICON.arrow + '</span></div>';
    }, css: '.dnc-L-bordered-action{display:flex;flex-direction:column;background:var(--dnc-bg-o,transparent);border:1px solid var(--dnc-ink);border-radius:var(--dnc-r,0);box-shadow:var(--dnc-sh)}.dnc-L-bordered-action .dnc-cell{flex:1;padding:var(--dnc-py,16px) var(--dnc-px,14px) 8px;display:flex;flex-direction:column;gap:12px}' +
      '.dnc-L-bordered-action .dnc-img{background:transparent;padding:6%}.dnc-L-bordered-action .dnc-cap{display:flex;flex-direction:column;gap:6px;text-align:center}.dnc-L-bordered-action .dnc-name{font-size:.76em;letter-spacing:.04em;text-transform:uppercase;font-weight:400;-webkit-line-clamp:3}' +
      '.dnc-L-bordered-action .dnc-pw{position:relative;display:flex;justify-content:center;align-items:center;min-height:32px}.dnc-L-bordered-action .dnc-prices{justify-content:center}.dnc-L-bordered-action .dnc-price{font-size:1.05em;font-weight:800}' +
      '.dnc-L-bordered-action .dnc-cell{position:relative}.dnc-L-bordered-action .dnc-wish{position:absolute;inset-inline-end:8px;inset-block-start:8px;border:0;background:transparent;width:30px;height:30px}' +
      '.dnc-L-bordered-action .dnc-actionbar{display:grid;grid-template-columns:minmax(0,1fr) 52px;border-top:1px solid var(--dnc-ink)}.dnc-L-bordered-action .dnc-btn-flat{padding:13px 8px;font-size:.78em;border-radius:0}.dnc-L-bordered-action .dnc-btn{background:transparent;color:var(--dnc-ink)}' +
      '.dnc-L-bordered-action .dnc-arrow{display:flex;align-items:center;justify-content:center;border-inline-start:1px solid var(--dnc-ink)}.dnc-L-bordered-action .dnc-btn-flat:hover{background:var(--dnc-ink);color:var(--dnc-bg)}' };

    L['panel-footer'] = { cols: [2, 3, 4], html: function (cx) {
      return '<div class="dnc-top"><div class="dnc-corner">' + fBadge(cx, 'tag') + fDiscount(cx, 'tag') + '</div>' + fImage(cx, { ratio: '1:1', fit: 'contain' }) + '</div>' +
        '<div class="dnc-panel"><div class="dnc-pl">' + body(cx, ['image', 'badge', 'discount', 'wishlist', 'addToCart', 'price', 'oldPrice'], {}) + fPrices(cx, '') + '</div><div class="dnc-pa">' + fWish(cx) + fCta(cx, 'bag') + '</div></div>';
    }, css: '.dnc-L-panel-footer{display:flex;flex-direction:column;border-radius:var(--dnc-r,18px);overflow:hidden;background:var(--dnc-bg-o,color-mix(in srgb,var(--dnc-accent) 12%,#f3ece3));box-shadow:var(--dnc-sh)}.dnc-L-panel-footer .dnc-top{position:relative;background:#fbfaf8}.dnc-L-panel-footer .dnc-img{background:transparent;padding:8%}' +
      '.dnc-L-panel-footer .dnc-corner{position:absolute;inset-block-start:10px;inset-inline-end:10px;display:flex;gap:4px;z-index:2}.dnc-L-panel-footer .dnc-chip{background:#fff;border:1px solid #cfc7bd;color:#5b5348;font-size:.64em;padding:2px 8px;border-radius:7px}' +
      '.dnc-L-panel-footer .dnc-panel{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:8px;align-items:end;padding:var(--dnc-py,10px) var(--dnc-px,12px) 12px;flex:1}.dnc-L-panel-footer .dnc-pl{display:flex;flex-direction:column;gap:3px;min-width:0}.dnc-L-panel-footer .dnc-brand{font-size:.7em}.dnc-L-panel-footer .dnc-brand i,.dnc-L-panel-footer .dnc-brand b{display:none}' +
      '.dnc-L-panel-footer .dnc-name{font-size:.88em;-webkit-line-clamp:2}.dnc-L-panel-footer .dnc-prices{gap:6px;margin-top:2px}.dnc-L-panel-footer .dnc-pa{display:flex;gap:4px;align-items:center}.dnc-L-panel-footer .dnc-wish{border:0;background:transparent;width:30px;height:30px;color:var(--dnc-accent)}' +
      '.dnc-L-panel-footer .dnc-btn-bag,.dnc-L-panel-footer .dnc-btn-cart,.dnc-L-panel-footer .dnc-btn-plus{background:transparent;color:var(--dnc-accent);width:30px;height:30px}' };

    L['image-actions'] = { cols: [2, 3, 4], html: function (cx) {
      return '<div class="dnc-stage"><div class="dnc-corner">' + fDiscount(cx, 'pill') + '</div>' + fImage(cx, { ratio: '4:5' }) + '<div class="dnc-rail">' + fWish(cx) + '<span class="dnc-eye" data-dnc-act="open" aria-label="عرض سريع"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></span>' + fCta(cx, 'bag') + '</div></div>' +
        '<div class="dnc-body"><div class="dnc-meta">' + fBrand(cx) + fRating(cx) + '</div>' + body(cx, ['image', 'discount', 'wishlist', 'addToCart', 'brand', 'rating', 'badge'], { pricesCls: 'is-gold' }) + '</div>';
    }, css: '.dnc-L-image-actions{display:flex;flex-direction:column;gap:9px;background:transparent}.dnc-L-image-actions .dnc-stage{position:relative;border-radius:var(--dnc-r,20px);overflow:hidden;box-shadow:var(--dnc-sh)}.dnc-L-image-actions .dnc-img{background:linear-gradient(160deg,#efe6d8,#e5d3bf)}' +
      '.dnc-L-image-actions .dnc-corner{position:absolute;inset-block-start:10px;inset-inline-start:10px;z-index:2}.dnc-L-image-actions .dnc-chip{background:var(--dnc-accent);color:var(--dnc-on);font-size:.7em;padding:5px 13px}' +
      '.dnc-L-image-actions .dnc-rail{position:absolute;inset-block-start:10px;inset-inline-end:10px;z-index:2;display:flex;flex-direction:column;gap:7px}.dnc-L-image-actions .dnc-rail>*{width:34px;height:34px;border-radius:50%;background:#fff;color:var(--dnc-ink);border:0;display:inline-flex;align-items:center;justify-content:center;box-shadow:0 2px 8px rgba(0,0,0,.12)}.dnc-L-image-actions .dnc-rail .dnc-btn{background:#fff;color:var(--dnc-ink)}.dnc-L-image-actions .dnc-wish.is-on{color:#e11d48}' +
      '.dnc-L-image-actions .dnc-body{display:flex;flex-direction:column;gap:3px;padding:0 3px}.dnc-L-image-actions .dnc-meta{display:flex;justify-content:space-between;align-items:center;gap:8px}.dnc-L-image-actions .dnc-brand{font-size:.74em}.dnc-L-image-actions .dnc-brand i,.dnc-L-image-actions .dnc-brand span{display:none}.dnc-L-image-actions .dnc-name{font-size:.98em;font-weight:600;-webkit-line-clamp:1}' +
      '.dnc-L-image-actions .dnc-prices.is-gold .dnc-price{color:var(--dnc-accent);font-size:1.05em;font-weight:700}@media (hover:hover){.dnc-L-image-actions .dnc-rail{opacity:0;transform:translateX(8px);transition:.22s}.dnc-L-image-actions:hover .dnc-rail{opacity:1;transform:none}}' };

    L['fade-tag'] = { cols: [2, 3, 4], html: function (cx) {
      return '<div class="dnc-tile">' + fImage(cx, { ratio: '3:4' }) + '<div class="dnc-fade"></div>' + fWish(cx) + '<div class="dnc-tag">' + fBadge(cx, 'tag') + '</div></div><div class="dnc-body">' + body(cx, ['image', 'badge', 'wishlist'], { pricesCls: '' }) + '</div>';
    }, css: '.dnc-L-fade-tag{display:flex;flex-direction:column;background:var(--dnc-bg-o,#f1efee);border-radius:var(--dnc-r,22px);overflow:hidden;box-shadow:var(--dnc-sh)}.dnc-L-fade-tag .dnc-tile{position:relative}.dnc-L-fade-tag .dnc-img{background:transparent}.dnc-L-fade-tag .dnc-img img{object-position:top}' +
      '.dnc-L-fade-tag .dnc-fade{position:absolute;inset-inline:0;inset-block-end:0;height:42%;background:linear-gradient(transparent,var(--dnc-bg-o,#f1efee));pointer-events:none}.dnc-L-fade-tag .dnc-wish{position:absolute;inset-block-start:10px;inset-inline-end:10px;z-index:2;border-radius:12px;width:38px;height:38px;background:#fff;border:0}' +
      '.dnc-L-fade-tag .dnc-tag{position:absolute;inset-block-end:10px;inset-inline-start:10px;z-index:2}.dnc-L-fade-tag .dnc-chip{background:#fff;color:var(--dnc-ink);font-size:.66em;padding:3px 9px;border-radius:7px;box-shadow:0 1px 6px rgba(0,0,0,.08)}' +
      '.dnc-L-fade-tag .dnc-body{padding:2px 12px 12px;display:flex;flex-direction:column;gap:2px;align-items:flex-start}.dnc-L-fade-tag .dnc-name{font-size:.82em;font-weight:500;color:var(--dnc-soft);-webkit-line-clamp:1}.dnc-L-fade-tag .dnc-price{font-size:1em;font-weight:800}' };

    // ===== تصاميم مستوحاة من أنماط المتاجر العالمية (إعادة بناء أصلية: لا نسخ لأصول أو تصاميم) =====
    // نص فوق الصورة: صورة كاملة وتدرّج داكن تعلوه المعلومات (أسلوب مجلات الجمال)
    L['overlay-info'] = { cols: [2, 3, 4], html: function (cx) {
      return '<div class="dnc-tile">' + fImage(cx, { ratio: '4:5' }) + '<div class="dnc-corner">' + chips(cx, 'pill') + '</div>' + fWish(cx) +
        '<div class="dnc-over">' + body(cx, ['image', 'badge', 'discount', 'wishlist', 'addToCart'], { pricesCls: 'is-light' }) + (on(cx, 'addToCart') ? '<div class="dnc-cta-row">' + fCta(cx, 'cart') + '</div>' : '') + '</div></div>';
    }, css: '.dnc-L-overlay-info{background:var(--dnc-bg);border-radius:var(--dnc-r,20px);overflow:hidden;box-shadow:var(--dnc-sh)}.dnc-L-overlay-info .dnc-tile{position:relative}.dnc-L-overlay-info .dnc-img{border-radius:0}' +
      '.dnc-L-overlay-info .dnc-corner{position:absolute;inset-block-start:10px;inset-inline-start:10px;display:flex;gap:6px;z-index:2}.dnc-L-overlay-info .dnc-chip{background:rgba(255,255,255,.92);color:#1f2937}.dnc-L-overlay-info .dnc-wish{position:absolute;inset-block-start:10px;inset-inline-end:10px;z-index:2}' +
      '.dnc-L-overlay-info .dnc-over{position:absolute;inset-inline:0;inset-block-end:0;padding:54px 12px 12px;background:linear-gradient(transparent,rgba(10,10,10,.8));color:#fff;display:flex;flex-direction:column;gap:3px}' +
      '.dnc-L-overlay-info .dnc-name{color:#fff;font-size:.9em}.dnc-L-overlay-info .dnc-brand,.dnc-L-overlay-info .dnc-old,.dnc-L-overlay-info .dnc-rating{color:rgba(255,255,255,.78)}.dnc-L-overlay-info .dnc-price{color:#fff;font-size:1em}.dnc-L-overlay-info .dnc-cta-row{display:flex;justify-content:flex-end;margin-top:4px}' };

    // سطر الاسم والسعر: صورة نظيفة ثم الاسم والسعر بسطر واحد وزر بحدّ رفيع (أسلوب العلامات الطبيعية)
    L['line-price'] = { cols: [2, 3, 3], html: function (cx) {
      return '<div class="dnc-tile"><div class="dnc-corner">' + chips(cx, 'tag') + '</div>' + fWish(cx) + fImage(cx, { ratio: '4:5', fit: 'contain' }) + '</div>' +
        '<div class="dnc-line"><div class="dnc-lh"><div class="dnc-col">' + fName(cx) + fBrand(cx) + fSize(cx) + '</div>' + fPrices(cx, 'is-end') + '</div>' + fCta(cx, 'outline') + '</div>';
    }, css: '.dnc-L-line-price{background:transparent;display:flex;flex-direction:column;gap:12px}.dnc-L-line-price .dnc-tile{position:relative;background:var(--dnc-bg-o,#f7f6f3);border-radius:var(--dnc-r,0);overflow:hidden;box-shadow:var(--dnc-sh)}.dnc-L-line-price .dnc-img{background:transparent;padding:10%}.dnc-L-line-price .dnc-img img{mix-blend-mode:multiply}' +
      '.dnc-L-line-price .dnc-corner{position:absolute;inset-block-start:8px;inset-inline-start:8px;z-index:2;display:flex;gap:5px}.dnc-L-line-price .dnc-chip{background:#fff;color:var(--dnc-ink);font-size:.64em;box-shadow:0 1px 6px rgba(0,0,0,.08)}.dnc-L-line-price .dnc-wish{position:absolute;inset-block-start:6px;inset-inline-end:6px;z-index:2;background:transparent;border:0}' +
      '.dnc-L-line-price .dnc-line{display:flex;flex-direction:column;gap:10px;padding:0 2px}.dnc-L-line-price .dnc-lh{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}.dnc-L-line-price .dnc-col{min-width:0;display:flex;flex-direction:column;gap:2px}.dnc-L-line-price .dnc-name{font-size:.86em;font-weight:500}.dnc-L-line-price .dnc-brand{font-size:.72em;color:var(--dnc-soft)}' +
      '.dnc-L-line-price .dnc-prices.is-end{flex-direction:column;align-items:flex-end;gap:0}.dnc-L-line-price .dnc-price{font-size:.86em;font-weight:600}.dnc-L-line-price .dnc-btn-outline{font-weight:500}' };

    // كتالوج بسيط: بلا إطار وبلا زر ظاهر؛ علامة + تظهر على الصورة (للجوال دائماً وللمؤشر عند المرور)
    L['catalog-plain'] = { cols: [2, 3, 4], html: function (cx) {
      return '<div class="dnc-tile"><div class="dnc-corner">' + chips(cx, 'tag') + '</div>' + fWish(cx) + fImage(cx, { ratio: '3:4' }) + (on(cx, 'addToCart') ? '<div class="dnc-plus">' + fCta(cx, 'plus') + '</div>' : '') + '</div>' +
        '<div class="dnc-body">' + body(cx, ['image', 'badge', 'discount', 'wishlist', 'addToCart'], { pricesCls: '' }) + '</div>';
    }, css: '.dnc-L-catalog-plain{background:transparent;display:flex;flex-direction:column;gap:9px}.dnc-L-catalog-plain .dnc-tile{position:relative;background:var(--dnc-bg-o,#f4f2ee);border-radius:var(--dnc-r,2px);overflow:hidden;box-shadow:var(--dnc-sh)}' +
      '.dnc-L-catalog-plain .dnc-corner{position:absolute;inset-block-start:8px;inset-inline-start:8px;z-index:2;display:flex;gap:5px}.dnc-L-catalog-plain .dnc-chip{background:#fff;color:var(--dnc-ink);font-size:.6em;letter-spacing:.06em;border-radius:3px;padding:3px 7px}.dnc-L-catalog-plain .dnc-wish{position:absolute;inset-block-start:6px;inset-inline-end:6px;z-index:2;background:transparent;border:0}' +
      '.dnc-L-catalog-plain .dnc-plus{position:absolute;inset-block-end:8px;inset-inline-end:8px;z-index:2}.dnc-L-catalog-plain .dnc-plus .dnc-btn{width:34px;height:34px;box-shadow:0 2px 10px rgba(0,0,0,.15)}.dnc-L-catalog-plain .dnc-body{display:flex;flex-direction:column;gap:2px;padding:0 2px}.dnc-L-catalog-plain .dnc-name{font-size:.86em;font-weight:600;-webkit-line-clamp:1}.dnc-L-catalog-plain .dnc-desc{font-size:.74em;-webkit-line-clamp:1}.dnc-L-catalog-plain .dnc-price{font-size:.84em;font-weight:600}' +
      '@media (hover:hover){.dnc-L-catalog-plain .dnc-plus{opacity:0;transform:translateY(6px);transition:.22s}.dnc-L-catalog-plain:hover .dnc-plus{opacity:1;transform:none}}' };

    // تذكرة منقّطة: بطاقة ملوّنة بحواف مسنّنة وفاصل منقّط وزر دائري بجانب السعر
    L['ticket-dotted'] = { cols: [2, 3, 4], html: function (cx) {
      return '<div class="dnc-tile"><div class="dnc-corner">' + chips(cx, 'pill') + '</div>' + fWish(cx) + fImage(cx, { ratio: '1:1', fit: 'contain' }) + '</div><div class="dnc-dots"></div>' +
        '<div class="dnc-body">' + body(cx, ['image', 'badge', 'discount', 'wishlist', 'addToCart', 'price', 'oldPrice'], {}) + '<div class="dnc-foot">' + fPrices(cx, '') + fCta(cx, 'cart') + '</div></div>';
    }, css: '.dnc-L-ticket-dotted{background:var(--dnc-bg-o,#ebe3d1);border-radius:var(--dnc-r,6px);padding:10px 10px 0;display:flex;flex-direction:column;box-shadow:var(--dnc-sh);overflow:hidden}.dnc-L-ticket-dotted .dnc-tile{position:relative}.dnc-L-ticket-dotted .dnc-img{background:transparent;padding:8%}.dnc-L-ticket-dotted .dnc-img img{mix-blend-mode:multiply}' +
      '.dnc-L-ticket-dotted .dnc-corner{position:absolute;inset-block-start:0;inset-inline-start:0;z-index:2;display:flex;gap:5px}.dnc-L-ticket-dotted .dnc-chip{background:#f6f0a8;color:#3a3a1a;font-size:.62em;letter-spacing:.05em}.dnc-L-ticket-dotted .dnc-wish{position:absolute;inset-block-start:0;inset-inline-end:0;z-index:2;background:transparent;border:0}' +
      '.dnc-L-ticket-dotted .dnc-dots{border-top:2px dotted rgba(0,0,0,.28);margin:6px 0 10px}.dnc-L-ticket-dotted .dnc-body{display:flex;flex-direction:column;gap:3px;flex:1}.dnc-L-ticket-dotted .dnc-name{font-size:.9em;font-weight:500}.dnc-L-ticket-dotted .dnc-brand{font-size:.7em;color:var(--dnc-soft);text-transform:uppercase;letter-spacing:.05em}.dnc-L-ticket-dotted .dnc-foot{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:auto;padding-top:8px}.dnc-L-ticket-dotted .dnc-btn-cart{background:var(--dnc-ink);color:var(--dnc-bg-o,#fff);width:38px;height:30px;border-radius:999px}' +
      '.dnc-L-ticket-dotted:after{content:"";display:block;height:10px;margin:10px -10px 0;background:radial-gradient(circle at 8px 10px,var(--paper,#fff) 6px,transparent 6.5px) 0 0/16px 10px repeat-x}' };

    // سعر بارز: السعر وخصم التوفير أولاً، مع التوفر وزر عريض (للعروض وحملات الخصم)
    L['price-focus'] = { cols: [2, 3, 3], html: function (cx) {
      return '<div class="dnc-tile"><div class="dnc-corner">' + fBadge(cx, 'tag') + '</div>' + fWish(cx) + fImage(cx, { ratio: '1:1' }) + '</div>' +
        '<div class="dnc-body">' + body(cx, ['image', 'badge', 'discount', 'wishlist', 'addToCart', 'price', 'oldPrice', 'stock'], {}) + '<div class="dnc-pf">' + fPrices(cx, 'is-big') + fDiscount(cx, 'tag') + '</div>' + fStock(cx) + fCta(cx, 'wide') + '</div>';
    }, css: '.dnc-L-price-focus{background:var(--dnc-bg);border:1px solid var(--dnc-line);border-radius:var(--dnc-r,16px);overflow:hidden;display:flex;flex-direction:column;box-shadow:var(--dnc-sh)}.dnc-L-price-focus .dnc-tile{position:relative}.dnc-L-price-focus .dnc-img{border-radius:0}' +
      '.dnc-L-price-focus .dnc-corner{position:absolute;inset-block-start:10px;inset-inline-start:10px;z-index:2}.dnc-L-price-focus .dnc-wish{position:absolute;inset-block-start:10px;inset-inline-end:10px;z-index:2}.dnc-L-price-focus .dnc-body{display:flex;flex-direction:column;gap:6px;padding:var(--dnc-py,12px) var(--dnc-px,12px);flex:1}' +
      '.dnc-L-price-focus .dnc-pf{display:flex;align-items:center;flex-wrap:wrap;gap:8px}.dnc-L-price-focus .dnc-prices.is-big .dnc-price{font-size:clamp(1rem,5.4vw,1.4em);color:var(--dnc-accent);white-space:normal;overflow-wrap:anywhere}.dnc-L-price-focus .dnc-body{min-width:0}.dnc-L-price-focus .dnc-chip{background:#e7f6ec;color:#166534}.dnc-L-price-focus .dnc-btn-wide{margin-top:auto}' };

    // ---------- CSS العام + الحاويات ----------
    var BASE = '.dnc{--dnc-accent:var(--dnc-accent-o,var(--accent,var(--c-primary,#B76E79)));--dnc-ink:var(--dnc-fg-o,var(--ink,var(--c-text,#1F2937)));--dnc-soft:var(--text-soft,var(--c-muted,#6B7280));--dnc-bg:var(--dnc-bg-o,var(--card,#fff));--dnc-line:var(--line,var(--c-border,#E5E7EB));--dnc-on:var(--on-accent,#fff);position:relative;box-sizing:border-box;color:var(--dnc-ink);font-family:inherit;font-size:14px;line-height:1.5;text-align:var(--dnc-al,start);cursor:pointer;min-width:0;direction:rtl;-webkit-tap-highlight-color:transparent;transition:transform .25s,box-shadow .25s}' +
      '.dnc *{box-sizing:border-box}.dnc button{font:inherit;cursor:pointer}.dnc-img{position:relative;overflow:hidden;background:var(--dnc-imgbg,#f4f4f2);width:100%}.dnc-img img{width:100%;height:100%;display:block;transition:transform .35s}.dnc-ph{position:absolute;inset:0;margin:auto;width:42%;height:42%;color:var(--dnc-soft);opacity:.45}' +
      '.dnc-name{margin:0;font-size:1em;font-weight:700;line-height:1.45;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.dnc-desc{margin:0;font-size:.82em;color:var(--dnc-soft);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden}.dnc-brand{font-size:.78em;color:var(--dnc-soft)}' +
      '.dnc-prices{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}.dnc-price{font-weight:800;color:var(--dnc-ink);overflow-wrap:anywhere}.dnc-price-accent{color:var(--dnc-accent)}.dnc-price-pill{background:var(--dnc-accent);color:var(--dnc-on);padding:2px 10px;border-radius:999px}.dnc-old{font-size:.8em;color:var(--dnc-soft);font-weight:500;overflow-wrap:anywhere}' +
      '.dnc-chip{display:inline-block;font-weight:700;font-size:.74em;line-height:1.2;padding:4px 10px;border-radius:999px;white-space:nowrap}.dnc-chip-tag{border-radius:4px}.dnc-chip-round{border-radius:50%;min-width:38px;height:38px;display:inline-flex;align-items:center;justify-content:center;padding:0}.dnc-chip.is-out{background:#e5e7eb;color:#374151}' +
      '.dnc-stock{font-size:.74em;font-weight:700}.dnc-stock.is-low{color:#b45309}.dnc-stock.is-out{color:#b91c1c}.dnc-size{font-size:.74em;color:var(--dnc-soft)}.dnc-points li{margin:0}' +
      '.dnc-rating{display:flex;align-items:center;gap:4px;font-size:.78em}.dnc-stars{--r:100%;background:linear-gradient(90deg,#f59e0b var(--r),#d1d5db 0);-webkit-background-clip:text;background-clip:text;-webkit-text-fill-color:transparent;letter-spacing:1px;font-size:1.05em}.dnc-rating small{color:var(--dnc-soft)}' +
      '.dnc-wish{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:50%;background:var(--dnc-bg);border:1px solid var(--dnc-line);color:var(--dnc-ink);padding:0}.dnc-wish.is-on{color:#e11d48}' +
      '.dnc-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:0;font-weight:700;transition:transform .15s,opacity .15s,background .15s;padding:0;background:var(--dnc-accent);color:var(--dnc-on)}' +
      '.dnc-btn-cart,.dnc-btn-bag,.dnc-btn-plus{width:38px;height:38px;border-radius:50%;flex:0 0 auto}.dnc-foot,.dnc-gl-b{flex-wrap:wrap;row-gap:6px}.dnc-prices{min-width:0}.dnc-btn-text{padding:8px 16px;border-radius:999px;font-size:.84em}.dnc-btn-wide{width:100%;padding:11px 14px;border-radius:999px;font-size:.9em}.dnc-btn-outline{width:100%;padding:9px 12px;border-radius:8px;font-size:.85em;background:transparent;color:var(--dnc-ink);border:1px solid var(--dnc-line)}.dnc-btn-flat{width:100%;padding:12px;border-radius:0;font-size:.8em;background:transparent;color:var(--dnc-ink);letter-spacing:.06em;text-transform:uppercase}.dnc-btn-link{background:transparent;color:var(--dnc-ink);padding:2px 0;font-size:.84em;text-decoration:underline;text-underline-offset:4px}' +
      '.dnc-btn.is-alert{background:#f3f4f6;color:#374151}.dnc-btn:active{transform:scale(.94)}.dnc-btn-wide.is-alert,.dnc-btn-text.is-alert{border:1px dashed #9ca3af}' +
      '.dnc[data-hover=lift]:hover{transform:translateY(-4px);box-shadow:0 14px 30px rgba(0,0,0,.14)}.dnc[data-hover=zoom]:hover .dnc-img img{transform:scale(1.07)}@media (hover:hover){.dnc[data-hover=reveal] .dnc-btn{opacity:0;transform:translateY(6px)}.dnc[data-hover=reveal]:hover .dnc-btn{opacity:1;transform:none}}' +
      '.dnc-empty{padding:24px;text-align:center;color:var(--dnc-soft,#6b7280);grid-column:1/-1}' +
      // حاوية عامة
      '.dnc-host{display:grid;grid-template-columns:repeat(var(--dnc-cols,2),minmax(0,1fr));gap:var(--dnc-gap,12px);align-items:stretch}.dnc-host.dn-hascols{grid-template-columns:repeat(var(--cols),minmax(0,1fr))}' +
      '.dnc-host.dn-slider-x,.dnc-C-compact-slider{display:flex;overflow-x:auto;scroll-snap-type:x proximity;gap:10px;padding-bottom:6px;scrollbar-width:none}.dnc-host.dn-slider-x::-webkit-scrollbar,.dnc-C-compact-slider::-webkit-scrollbar{display:none}.dnc-host.dn-slider-x>*,.dnc-C-compact-slider>*{flex:0 0 min(46%,180px);scroll-snap-align:start}' +
      '.dnc-host.dn-list-x{display:flex;flex-direction:column}.dnc-host.ds-slider{display:flex;overflow-x:auto;scroll-snap-type:x proximity}.dnc-host.ds-slider>*{flex:0 0 min(46%,190px)}' +
      // حاويات خاصة
      '.dnc-C-grid-lines{gap:1px;background:var(--dnc-line,#E5E7EB);border:1px solid var(--dnc-line,#E5E7EB)}' +
      '.dnc-C-asymmetric{align-items:start;gap:26px 14px}.dnc-C-asymmetric>:nth-child(even){margin-top:44px}.dnc-C-asymmetric>:nth-child(3n+1) .dnc-img{aspect-ratio:4/5!important}.dnc-C-asymmetric>:nth-child(3n+2) .dnc-img{aspect-ratio:1/1!important}.dnc-C-asymmetric>:nth-child(3n) .dnc-img{aspect-ratio:5/6!important}.dnc-C-asymmetric>:nth-child(3n+2){width:88%;justify-self:end}' +
      '.dnc-C-bento-feature{grid-auto-rows:minmax(150px,auto)}.dnc-C-bento-feature>:first-child{grid-column:span 2;grid-row:span 2}.dnc-C-bento-feature>:first-child .dnc-over{padding:48px 16px 14px}.dnc-C-bento-feature>:first-child .dnc-name{font-size:1.15em}' +
      '.dnc-C-bento-feature>:not(:first-child) .dnc-tile{display:flex;flex-direction:column;overflow:visible;border-radius:0}.dnc-C-bento-feature>:not(:first-child) .dnc-img{border-radius:var(--dnc-r,6px)}.dnc-C-bento-feature>:not(:first-child) .dnc-over{position:static;background:none;padding:6px 2px 0;color:var(--dnc-ink)}.dnc-C-bento-feature>:not(:first-child) .dnc-name{color:var(--dnc-ink)}' +
      '.dnc-C-horizontal-list,.dnc-C-editorial-row,.dnc-C-promo-banner{gap:14px}.dnc-C-bordered-action{align-items:start;gap:14px}.dnc-C-bordered-action>:nth-child(3n+2) .dnc-img{aspect-ratio:1/1!important}.dnc-C-bordered-action>:nth-child(3n) .dnc-img{aspect-ratio:4/5!important}' +
      '@media (min-width:700px){.dnc-host{grid-template-columns:repeat(var(--dnc-cols-t,3),minmax(0,1fr))}.dnc-host.dn-hascols{grid-template-columns:repeat(var(--cols),minmax(0,1fr))}.dnc-L-promo-banner .dnc-info{padding:20px}}' +
      '@media (min-width:1000px){.dnc-host{grid-template-columns:repeat(var(--dnc-cols-d,4),minmax(0,1fr));gap:var(--dnc-gap-d,18px)}.dnc-host.dn-hascols{grid-template-columns:repeat(var(--cols),minmax(0,1fr))}}' +
      '@media (prefers-reduced-motion:reduce){.dnc,.dnc *{transition:none!important}}';

    function containerStyleVars(layout) {
      var d = L[layout] || L.classic, c = d.cols || [2, 3, 4];
      return c[0] ? '--dnc-cols:' + c[0] + ';--dnc-cols-t:' + c[1] + ';--dnc-cols-d:' + c[2] : '';
    }

    // ---------- CSS لكل بطاقة (خصائصها + تجاوزاتها حسب الجهاز) ----------
    var BORDER = { none: '0', thin: '1px solid var(--dnc-line)', strong: '2px solid var(--dnc-ink)', accent: '1.5px solid var(--dnc-accent)' };
    function cardVars(p) {
      var v = [];
      if (p.bg && HEX.test(p.bg)) v.push('--dnc-bg-o:' + p.bg);
      if (p.fg && HEX.test(p.fg)) v.push('--dnc-fg-o:' + p.fg);
      if (p.accent && HEX.test(p.accent)) v.push('--dnc-accent-o:' + p.accent);
      if (p.radius && has(RAD, p.radius)) v.push('--dnc-r:' + RAD[p.radius]);
      if (p.shadow && has(SHAD, p.shadow)) v.push('--dnc-sh:' + SHAD[p.shadow]);
      if (p.padX && has(PAD, p.padX)) v.push('--dnc-px:' + PAD[p.padX]);
      if (p.padY && has(PAD, p.padY)) v.push('--dnc-py:' + PAD[p.padY]);
      if (p.align && has(ALIGN, p.align)) v.push('--dnc-al:' + ALIGN[p.align]);
      return v.join(';');
    }
    // خصائص البطاقة التي يحددها المدير تُطبَّق على الحاوية مباشرة، مهما كان تنسيق الشكل نفسه.
    function direct(sel, p) {
      var d = [], out = '';
      if (p.bg && HEX.test(p.bg)) d.push('background:' + p.bg);
      if (p.radius && has(RAD, p.radius)) d.push('border-radius:' + RAD[p.radius]);
      if (p.shadow && has(SHAD, p.shadow)) d.push('box-shadow:' + SHAD[p.shadow]);
      if (p.padX && has(PAD, p.padX)) d.push('padding-inline:' + PAD[p.padX]);
      if (p.padY && has(PAD, p.padY)) d.push('padding-block:' + PAD[p.padY]);
      if (p.accent && HEX.test(p.accent)) d.push('--accent:' + p.accent, '--dnc-accent:' + p.accent);
      if (p.align && has(ALIGN, p.align)) d.push('text-align:' + ALIGN[p.align]);
      if (p.border && has(BORDER, p.border)) d.push('border:' + BORDER[p.border]);
      var acc = p.accent && HEX.test(p.accent) ? p.accent : '';
      if (d.length) out = sel.replace('.dnc-k-', '.dnc.dnc-k-') + '{' + d.join(';') + '}';
      if (acc) { var b = sel.replace('.dnc-k-', '.dnc.dnc-k-') + ' .dnc-btn';
        out += b + '{background:' + acc + ';border-color:' + acc + ';color:#fff}' + b + ':is(.dnc-btn-outline,.dnc-btn-link,.dnc-btn-text){background:transparent;color:' + acc + '}'; }
      if (p.align && has(ALIGN, p.align)) out += sel + ' .dnc-prices{justify-content:' + ALIGN[p.align] + '}';
      return out;
    }
    // ما يدعمه الشكل فعلاً: يُرسَم مع الخيار وبدونه، فإن لم يتغير الناتج فالخيار بلا أثر.
    function supports(card) {
      var S0 = S.CARD_COMPONENTS, names = Object.keys(S0), res = {};
      var base = { img: 'x.png', name: 'n', price: '1', oldPrice: '2', discount: 10, badge: 'b', desc: 'd', brand: 'b', size: 's', rating: 5, low: 2, inStock: true, id: '1' };
      var vms = [Object.assign({}, window.DesignCards.SAMPLE[0], base), Object.assign({}, window.DesignCards.SAMPLE[0], base, { inStock: false })];
      var mine = {}; (card.comps || []).forEach(function (x) { mine[x.c] = x.p || {}; });
      function html(name, on, p) {
        var comps = names.map(function (c) { return { c: c, on: c === name ? on : true, p: c === name ? p : (mine[c] || {}) }; });
        return vms.map(function (v) { return renderCard({ id: 's', layout: card.layout, p: {}, comps: comps }, v, {}); }).join('');
      }
      names.forEach(function (n) {
        var cur = mine[n] || {};
        if (html(n, true, cur) === html(n, false, cur)) return;
        res[n] = Object.keys(S0[n].props).filter(function (k) {
          var d = S0[n].props[k], values = d.v || ['zz'], seen = {};
          [undefined].concat(values).forEach(function (v) { var p = Object.assign({}, cur); if (v === undefined) delete p[k]; else p[k] = v; seen[html(n, true, p)] = 1; });
          return Object.keys(seen).length > 1;
        });
      });
      if (res.image && L[card.layout] && /aspect-ratio:auto!important/.test(L[card.layout].css)) res.image = res.image.filter(function (k) { return k !== 'ratio'; });
      return res;
    }
    function cardCss(card) {
      var sel = '.dnc-k-' + card.id, p = card.p || {}, r = card.r || {}, out = '', base = cardVars(p);
      if (base || direct(sel, p)) out += (base ? sel + '{' + base + '}' : '') + direct(sel, p);
      var tab = Object.assign({}, p, r.tablet || {}), mob = Object.assign({}, tab, r.mobile || {});
      if (r.tablet) { var t = cardVars(r.tablet), dt = direct(sel, r.tablet); if (t || dt) out += '@media (max-width:' + BP.tablet + 'px){' + (t ? sel + '{' + t + '}' : '') + dt + '}'; }
      if (r.mobile) { var m = cardVars(r.mobile), dm = direct(sel, r.mobile); if (m || dm) out += '@media (max-width:' + BP.mobile + 'px){' + (m ? sel + '{' + m + '}' : '') + dm + '}'; }
      void mob; return out;
    }
    function css(design, onlyLayouts) {
      var used = {}, out = BASE;
      (design.cards || []).forEach(function (c) { if (!onlyLayouts || onlyLayouts.indexOf(c.layout) !== -1) { used[c.layout] = 1; out += cardCss(c); } });
      Object.keys(used).forEach(function (k) { if (L[k]) out += L[k].css; });
      return out;
    }

    // ---------- الرسم ----------
    function renderCard(card, vm, o) {
      o = o || {};
      var def = L[card.layout] || L.classic, cx = Ctx(card, vm, o), hover = (card.p && ['none', 'lift', 'zoom', 'reveal'].indexOf(card.p.hover) !== -1) ? card.p.hover : 'none';
      return '<article class="dnc dnc-L-' + esc(card.layout) + ' dnc-k-' + esc(card.id) + '" data-dnc-act="open" data-pid="' + esc(vm.id) + '"' + (hover !== 'none' ? ' data-hover="' + hover + '"' : '') + overrides(card, cx) + ' id="dnc-' + esc(vm.id) + '">' + def.html(cx) + '</article>';
    }
    // يعيد { cls, html, style }: الصف الحاوي (class + متغيرات الأعمدة) + بطاقاته. cls يُلحَق بعنصر الحاوية (renderer أو المتجر).
    function renderList(card, vms, o) {
      o = o || {};
      var cls = 'dnc-host dnc-C-' + card.layout + (L[card.layout] && L[card.layout].slider ? '' : '');
      if (!vms || !vms.length) return { cls: 'dnc-host', style: '', html: '<div class="dnc-empty">لا توجد منتجات مطابقة حالياً.</div>' };
      return { cls: cls, style: containerStyleVars(card.layout), html: vms.map(function (vm) { return renderCard(card, vm, o); }).join('') };
    }
    return { supports: supports, renderCard: renderCard, renderList: renderList, css: css, layouts: Object.keys(L), SAMPLE: SAMPLE, esc: esc, LAYOUT_DEFS: L };
  }

  var api = { create: createCards, SAMPLE: SAMPLE, esc: esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.DesignCards = api;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : {}));
