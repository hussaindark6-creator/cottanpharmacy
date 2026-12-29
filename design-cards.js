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

    function simple(id, o) {
      var k = '.dnc-L-' + id;
      L[id] = { cols: o.cols || [2, 3, 4], html: function (cx) {
        return '<div class="dnc-stage">' + (o.tag ? '<div class="dnc-corner">' + fBadge(cx, 'pill') + '</div>' : '') + (o.wish ? fWish(cx) : '') + fImage(cx, { ratio: '1:1', fit: 'contain' }) + '</div><div class="dnc-body">' + body(cx, ['image', 'badge', 'wishlist', 'addToCart', 'price', 'oldPrice'], {}) + '<div class="dnc-foot">' + fPrices(cx, '') + (o.cta ? fCta(cx, o.cta) : '') + '</div></div>';
      }, css: k + '{display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:var(--dnc-r,16px);' + o.css + '}' + k + ' .dnc-stage{position:relative}' + k + ' .dnc-corner{position:absolute;top:4px;inset-inline-start:4px;z-index:2}' + k + ' .dnc-body{display:flex;flex-direction:column;gap:5px;flex:1;min-width:0}' + k + ' .dnc-foot{margin-top:auto;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px}' + (o.more ? o.more(k) : '') };
    }
    simple('clean', { cta: 'outline', css: 'background:var(--dnc-bg-o,#fff)', more: function (k) { return k + ' .dnc-foot>.dnc-btn{width:100%}'; } });
    simple('quiet', { cta: 'link', css: 'background:transparent' });
    simple('ticket-wave', { tag: 1, wish: 1, cta: 'cart', css: 'background:var(--dnc-bg-o,#e8ddc9);padding-bottom:20px;-webkit-mask:radial-gradient(9px at 50% 100%,#0000 98%,#000) 50% 100%/24px 100%;mask:radial-gradient(9px at 50% 100%,#0000 98%,#000) 50% 100%/24px 100%', more: function (k) { return k + ' .dnc-body{border-top:1px dashed rgba(0,0,0,.25);padding-top:7px}'; } });
    simple('side', { cols: [1, 2, 3], wish: 1, cta: 'plus', css: 'background:var(--dnc-bg-o,#f6f6f4)', more: function (k) { return k + '{display:grid;grid-template-columns:38% minmax(0,1fr);align-items:center}'; } });
    simple('compact', { tag: 1, wish: 1, cta: 'plus', css: 'background:var(--dnc-bg-o,#fff);box-shadow:var(--dnc-sh,0 4px 14px rgba(0,0,0,.08))' });
    L['price-button'] = { cols: [2, 3, 4], html: function (cx) {
      var out = !cx.vm.inStock, price = on(cx, 'price') ? cx.vm.price : '', old = on(cx, 'oldPrice') ? cx.vm.oldPrice : '';
      var btn = on(cx, 'addToCart') ? '<button type="button" class="dnc-btn dnc-pb' + (out ? ' is-alert' : '') + '" data-dnc-act="' + (out ? 'alert' : 'add') + '"><span>' + (out ? 'أبلغيني عند التوفر' : 'أضف') + '</span>' + (price ? '<b>' + esc(price) + '</b>' : '') + (old ? '<s>' + esc(old) + '</s>' : '') + '</button>' : fPrices(cx, '');
      return '<div class="dnc-stage"><div class="dnc-corner">' + fBadge(cx, 'pill') + '</div>' + fWish(cx) + fImage(cx, { ratio: '1:1', fit: 'contain' }) + '</div><div class="dnc-body">' + body(cx, ['image', 'badge', 'wishlist', 'addToCart', 'price', 'oldPrice'], {}) + btn + '</div>';
    }, css: '.dnc-L-price-button{background:var(--dnc-bg-o,#f5f3ef);border-radius:var(--dnc-r,22px);padding:10px;display:flex;flex-direction:column;gap:8px;text-align:center;box-shadow:var(--dnc-sh)}.dnc-L-price-button .dnc-stage{position:relative}.dnc-L-price-button .dnc-corner{position:absolute;inset-block-start:4px;inset-inline-start:4px;z-index:2}.dnc-L-price-button .dnc-body{display:flex;flex-direction:column;align-items:center;gap:6px;flex:1}.dnc-L-price-button .dnc-pb{margin-top:auto;width:100%;min-height:42px;border:0;border-radius:999px;background:var(--dnc-accent);color:var(--dnc-on);font:inherit;font-weight:700;display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:6px;padding:6px 10px;cursor:pointer}.dnc-L-price-button .dnc-pb s{opacity:.65;font-size:.8em}' };
    L['spec-chips'] = { cols: [2, 3, 4], html: function (cx) {
      var chips = on(cx, 'desc') && cx.vm.desc ? String(cx.vm.desc).split(/\n|•|؛|;|،|,/).map(function (x) { return x.trim(); }).filter(function (x) { return x && x.length <= 24; }).slice(0, 3) : [];
      return '<div class="dnc-stage">' + fWish(cx) + fImage(cx, { ratio: '1:1', fit: 'contain' }) + '</div><div class="dnc-body">' + body(cx, ['image', 'wishlist', 'desc', 'addToCart', 'price', 'oldPrice'], {}) + fPrices(cx, '') + (chips.length ? '<div class="dnc-chips">' + chips.map(function (c) { return '<i>' + esc(c) + '</i>'; }).join('') + '</div>' : '') + '<div class="dnc-act">' + fCta(cx, 'wide') + '</div></div>';
    }, css: '.dnc-L-spec-chips{background:var(--dnc-bg-o,#fff);border-radius:var(--dnc-r,14px);padding:10px;display:flex;flex-direction:column;gap:8px;box-shadow:var(--dnc-sh,0 6px 18px rgba(0,0,0,.07))}.dnc-L-spec-chips .dnc-stage{position:relative}.dnc-L-spec-chips .dnc-body{display:flex;flex-direction:column;gap:6px;flex:1}.dnc-L-spec-chips .dnc-prices{border-bottom:1px solid rgba(128,128,128,.25);padding-bottom:6px}.dnc-L-spec-chips .dnc-chips{display:flex;flex-wrap:wrap;gap:4px}.dnc-L-spec-chips .dnc-chips i{font-style:normal;font-size:.68em;padding:3px 7px;border-radius:6px;background:rgba(128,128,128,.12)}.dnc-L-spec-chips .dnc-act{margin-top:auto;display:grid}' };
    // ===== تصاميم مستوحاة من أنماط المتاجر العالمية (إعادة بناء أصلية: لا نسخ لأصول أو تصاميم) =====
    // نص فوق الصورة: صورة كاملة وتدرّج داكن تعلوه المعلومات (أسلوب مجلات الجمال)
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
