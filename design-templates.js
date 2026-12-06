/* design-templates.js — مكتبة القوالب الكاملة (10 قوالب بشخصيات مختلفة جذرياً).
   القالب بيانات فقط (لا HTML/CSS/JS): هوية (tokens) + بطاقات منتجات وأدوار عرضها + أدوات التسوق + ترتيب أقسام الرئيسية.
   كل شيء يمر عبر BuilderCore.applyTemplate ← DesignSchema (قوائم مسموحة وحدود)، فلا يوجد مسار موازٍ ولا يلزم تغيير الووركر.
   '@اسم-تصميم' داخل p.card يُحوَّل لبطاقة فعلية (تُنشأ إن لم توجد). كتل النظام (hero/footer…) تبقى حقيقية ببياناتها. */
(function (root) {
  'use strict';
  function blk(b) { return { t: 'block', p: { block: b } }; }
  function sec(t, p, c) { var n = { t: t, p: p || {} }; if (c) n.c = c; return n; }
  function col(title, src, layout, cols, card, extra) { return sec('collection', Object.assign({ title: title, bind: { src: src, sort: 'default', limit: 8 }, layout: layout, cols: cols, card: '@' + card }, extra || {})); }
  function ben(style, items, extra) { return sec('benefits', Object.assign({ style: style, items: items }, extra || {})); }
  var BEN3 = [{ icon: 'truck', title: 'توصيل سريع', text: 'لباب بيتك' }, { icon: 'shield', title: 'منتجات أصلية', text: 'مضمونة 100%' }, { icon: 'headset', title: 'استشارة صيدلاني', text: 'على مدار الساعة' }];
  var BEN4 = BEN3.concat([{ icon: 'refresh', title: 'استرجاع سهل', text: 'خلال 7 أيام' }]);
  function tl(title, variant, names, extra) { return sec('tiles', Object.assign({ title: title, variant: variant, cols: names.length > 4 ? 4 : names.length, items: names.map(function (n) { return { title: n }; }) }, extra || {})); }
  var REV = [{ name: 'سارة', role: 'عميلة', text: 'خدمة ممتازة وتوصيل سريع', rating: 5 }, { name: 'منى', role: 'عميلة', text: 'منتجات أصلية وأسعار مناسبة', rating: 5 }, { name: 'ريم', role: 'عميلة', text: 'ساعدني الصيدلاني باختيار المنتج المناسب', rating: 4 }];

  var LIST = [
    { id: 'tpl-clinic', name: 'نقاء', tag: 'عيادي نظيف', desc: 'أبيض وتيل هادئ، مزايا واضحة وبطاقات عصرية — مناسب لصيدلية عامة موثوقة.',
      site: { global: true },
      tokens: { 'motion.level': 'subtle', 'motion.reveal': 'rise', 'motion.hover': 'lift', 'motion.speed': 'normal', 'motion.stagger': 'off', 'motion.micro': 'on', 'color.primary': '#0F766E', 'color.secondary': '#CCFBF1', 'color.accent': '#F59E0B', 'color.bg': '#FFFFFF', 'color.surface': '#F8FAFC', 'color.text': '#0F172A', 'color.muted': '#64748B', 'color.border': '#E2E8F0', 'font.head': 'tajawal', 'font.body': 'tajawal', 'type.scale': 'm', 'type.weight': 'medium', 'shape.radius': 'md', 'shape.shadow': 'soft', 'shape.border': 'thin', 'space.density': 'cozy', 'space.container': 'normal', 'img.ratio': '1:1', 'img.fit': 'contain', 'btn.style': 'solid', 'btn.shape': 'rounded' },
      roles: { 'best-sellers': 'modern-shop', 'new-arrivals': 'modern-shop', offers: 'modern-shop', related: 'compact-slider' },
      listing: { on: true, chips: 'categories', style: 'pills', pager: 'pages', perPage: 12 }, cartBar: { on: false },
      home: [sec('announcement', { text: 'توصيل مجاني للطلبات فوق 100 ريال' }), blk('hero'), ben('boxed', BEN3), blk('categories'), col('الأكثر مبيعاً', 'bestsellers', 'grid', 4, 'modern-shop'),
        sec('banner', { title: 'استشارة صيدلانية مجانية', text: 'فريقنا بجانبك لاختيار الأنسب لك', btn: 'تسوّقي الآن', go: 'products', variant: 'split' }), col('وصل حديثاً', 'new', 'slider', 4, 'compact-slider'), sec('testimonials', { title: 'آراء عملائنا', style: 'cards', items: REV }), blk('footer')] },

    { id: 'tpl-beauty', name: 'دلع', tag: 'بوتيك تجميل', desc: 'وردي دافئ، دوائر تصنيفات وبطاقات فخمة مركزية — لمنتجات العناية والجمال.',
      site: { global: true },
      tokens: { 'motion.level': 'subtle', 'motion.reveal': 'fade', 'motion.hover': 'scale', 'motion.speed': 'slow', 'motion.stagger': 'on', 'motion.micro': 'off', 'color.primary': '#B76E79', 'color.secondary': '#F6E7EA', 'color.accent': '#C99A6B', 'color.bg': '#FFFBFB', 'color.surface': '#FFFFFF', 'color.text': '#3B2A2E', 'color.muted': '#8A7075', 'color.border': '#F0DDE0', 'font.head': 'almarai', 'font.body': 'almarai', 'type.scale': 'm', 'type.weight': 'regular', 'shape.radius': 'lg', 'shape.shadow': 'soft', 'shape.border': 'none', 'space.density': 'airy', 'space.container': 'normal', 'img.ratio': '4:5', 'img.fit': 'cover', 'btn.style': 'solid', 'btn.shape': 'pill' },
      roles: { 'best-sellers': 'boutique-center', 'new-arrivals': 'minimal-lux', offers: 'boutique-center', related: 'minimal-lux' },
      listing: { on: true, chips: 'categories', style: 'pills', pager: 'more', perPage: 12 }, cartBar: { on: false },
      home: [blk('hero'), tl('تسوّقي حسب التصنيف', 'circles', ['العناية بالبشرة', 'العناية بالشعر', 'المكياج', 'العطور']), col('اختياراتنا لكِ', 'bestsellers', 'grid', 3, 'boutique-center', { padY: 'l' }),
        sec('banner', { title: 'روتين بشرتك يبدأ هنا', text: 'منتجات أصلية بخبرة صيدلانية', btn: 'اكتشفي المزيد', go: 'products', variant: 'overlay' }), col('وصل حديثاً', 'new', 'grid', 3, 'minimal-lux'), sec('testimonials', { title: 'قالوا عنّا', style: 'plain', items: REV }), blk('contact'), blk('footer')] },

    { id: 'tpl-vital', name: 'حيوية', tag: 'فيتامينات ورياضة', desc: 'برتقالي وأخضر نشيط، أزرار دائرية وبطاقات بينتو — طاقة ومكمّلات غذائية.',
      site: { global: true },
      tokens: { 'motion.level': 'normal', 'motion.reveal': 'rise', 'motion.hover': 'lift', 'motion.speed': 'fast', 'motion.stagger': 'on', 'motion.micro': 'on', 'color.primary': '#EA580C', 'color.secondary': '#FFEDD5', 'color.accent': '#16A34A', 'color.bg': '#FFFFFF', 'color.surface': '#FFF7ED', 'color.text': '#1C1917', 'color.muted': '#78716C', 'color.border': '#FED7AA', 'font.head': 'cairo', 'font.body': 'cairo', 'type.scale': 'l', 'type.weight': 'bold', 'shape.radius': 'lg', 'shape.shadow': 'lift', 'shape.border': 'none', 'space.density': 'cozy', 'space.container': 'wide', 'img.ratio': '1:1', 'img.fit': 'contain', 'btn.style': 'solid', 'btn.shape': 'pill' },
      roles: { 'best-sellers': 'bento-feature', 'new-arrivals': 'image-actions', offers: 'promo-banner', related: 'compact-slider' },
      listing: { on: true, chips: 'brands', style: 'boxed', pager: 'more', perPage: 12 }, cartBar: { on: true, style: 'pill', label: 'عرض السلة', showTotal: true },
      home: [sec('announcement', { text: 'خصم 20% على الفيتامينات هذا الأسبوع', bg: '#16A34A', fg: '#FFFFFF' }), sec('banner', { title: 'طاقتك تبدأ من هنا', text: 'مكمّلات وفيتامينات بأفضل الأسعار', btn: 'تسوّقي الآن', go: 'products', variant: 'split' }),
        ben('plain', BEN4), col('الأكثر طلباً', 'bestsellers', 'grid', 3, 'bento-feature'), tl('اختاري هدفك', 'cards', ['المناعة', 'الطاقة', 'العظام', 'النوم']), col('عروض الأسبوع', 'offers', 'slider', 3, 'promo-banner'), col('جديدنا', 'new', 'grid', 2, 'image-actions'), blk('footer')] },

    { id: 'tpl-calm', name: 'هدوء', tag: 'طبيعي وعشبي', desc: 'أخضر مريمية هادئ ومساحات واسعة وبطاقات تحريرية — للمنتجات الطبيعية.',
      site: { global: true },
      tokens: { 'motion.level': 'subtle', 'motion.reveal': 'fade', 'motion.hover': 'none', 'motion.speed': 'slow', 'motion.stagger': 'off', 'motion.micro': 'off', 'color.primary': '#4D7C4F', 'color.secondary': '#E8F0E4', 'color.accent': '#A16207', 'color.bg': '#FAFBF7', 'color.surface': '#FFFFFF', 'color.text': '#26301F', 'color.muted': '#6B7560', 'color.border': '#DCE5D3', 'font.head': 'almarai', 'font.body': 'almarai', 'type.scale': 'm', 'type.weight': 'regular', 'shape.radius': 'lg', 'shape.shadow': 'none', 'shape.border': 'thin', 'space.density': 'airy', 'space.container': 'narrow', 'img.ratio': '4:5', 'img.fit': 'cover', 'btn.style': 'outline', 'btn.shape': 'rounded' },
      roles: { 'best-sellers': 'editorial-row', 'new-arrivals': 'horizontal-list', offers: 'editorial-row', related: 'minimal-lux' },
      listing: { on: true, chips: 'categories', style: 'underline', pager: 'more', perPage: 8 }, cartBar: { on: false },
      home: [blk('hero'), ben('divided', BEN3), col('من الطبيعة إليكِ', 'bestsellers', 'grid', 2, 'editorial-row', { padY: 'l' }), blk('story'), tl('تسوّقي حسب الحاجة', 'pastel', ['أعشاب', 'زيوت طبيعية', 'مكمّلات نباتية', 'عناية']), col('وصل حديثاً', 'new', 'list', 1, 'horizontal-list'), sec('testimonials', { title: 'تجارب عملائنا', style: 'plain', items: REV }), blk('contact'), blk('footer')] },

    { id: 'tpl-night', name: 'ليلي', tag: 'داكن عصري', desc: 'خلفية داكنة وألوان مضيئة وبطاقات زجاجية — مظهر تقني جريء.',
      site: { global: true },
      tokens: { 'motion.level': 'normal', 'motion.reveal': 'zoom', 'motion.hover': 'glow', 'motion.speed': 'normal', 'motion.stagger': 'on', 'motion.micro': 'on', 'color.primary': '#34D399', 'color.secondary': '#1F2937', 'color.accent': '#FBBF24', 'color.bg': '#0F172A', 'color.surface': '#1E293B', 'color.text': '#F1F5F9', 'color.muted': '#94A3B8', 'color.border': '#334155', 'font.head': 'plex', 'font.body': 'plex', 'type.scale': 'm', 'type.weight': 'semibold', 'shape.radius': 'sm', 'shape.shadow': 'lift', 'shape.border': 'thin', 'space.density': 'cozy', 'space.container': 'normal', 'img.ratio': '1:1', 'img.fit': 'contain', 'btn.style': 'solid', 'btn.shape': 'rounded' },
      roles: { 'best-sellers': 'glass-layered', 'new-arrivals': 'floating', offers: 'glass-layered', related: 'compact-slider' },
      listing: { on: true, chips: 'categories', style: 'boxed', pager: 'pages', perPage: 12 }, cartBar: { on: true, style: 'bar', label: 'عرض السلة', showTotal: true },
      home: [sec('announcement', { text: 'شحن مجاني فوق 150 ريال', bg: '#34D399', fg: '#0F172A' }), sec('banner', { title: 'صحتك أولاً', text: 'أحدث المنتجات الطبية والعناية الشخصية', btn: 'استكشفي', go: 'products', variant: 'overlay' }), col('الأكثر مبيعاً', 'bestsellers', 'slider', 4, 'glass-layered'), ben('boxed', BEN3), tl('الأقسام', 'overlay', ['العناية', 'الفيتامينات', 'الأجهزة', 'الأطفال']), col('عروض', 'offers', 'grid', 3, 'floating'), blk('footer')] },

    { id: 'tpl-mono', name: 'بسيط', tag: 'أحادي أنيق', desc: 'أبيض وأسود بلا زخرفة، حواف حادة وشبكة خطوط — تصميم تحريري ناصع.',
      site: { global: true },
      tokens: { 'motion.level': 'off', 'motion.reveal': 'off', 'motion.hover': 'none', 'motion.speed': 'normal', 'motion.stagger': 'off', 'motion.micro': 'off', 'color.primary': '#111827', 'color.secondary': '#F3F4F6', 'color.accent': '#111827', 'color.bg': '#FFFFFF', 'color.surface': '#FFFFFF', 'color.text': '#111827', 'color.muted': '#6B7280', 'color.border': '#E5E7EB', 'font.head': 'plex', 'font.body': 'plex', 'type.scale': 's', 'type.weight': 'medium', 'shape.radius': 'none', 'shape.shadow': 'none', 'shape.border': 'thin', 'space.density': 'compact', 'space.container': 'wide', 'img.ratio': '3:4', 'img.fit': 'cover', 'btn.style': 'outline', 'btn.shape': 'square' },
      roles: { 'best-sellers': 'grid-lines', 'new-arrivals': 'bordered-action', offers: 'grid-lines', related: 'grid-lines' },
      listing: { on: true, chips: 'categories', style: 'underline', pager: 'pages', perPage: 12 }, cartBar: { on: false },
      home: [blk('hero'), col('الأكثر مبيعاً', 'bestsellers', 'grid', 4, 'grid-lines'), sec('banner', { title: 'مجموعة الموسم', text: 'اختيارات منتقاة بعناية', btn: 'تصفّحي', go: 'products', variant: 'split' }), col('وصل حديثاً', 'new', 'grid', 4, 'bordered-action'), blk('footer')] },

    { id: 'tpl-family', name: 'عائلة', tag: 'ودود للأسرة', desc: 'أزرق دافئ، بلاطات تصنيفات كبيرة وآراء عملاء — لصيدلية الحي والأسرة.',
      site: { global: true },
      tokens: { 'motion.level': 'subtle', 'motion.reveal': 'rise', 'motion.hover': 'lift', 'motion.speed': 'normal', 'motion.stagger': 'on', 'motion.micro': 'on', 'color.primary': '#2563EB', 'color.secondary': '#DBEAFE', 'color.accent': '#F97316', 'color.bg': '#F8FAFF', 'color.surface': '#FFFFFF', 'color.text': '#1E293B', 'color.muted': '#64748B', 'color.border': '#DBE4F5', 'font.head': 'cairo', 'font.body': 'tajawal', 'type.scale': 'l', 'type.weight': 'medium', 'shape.radius': 'lg', 'shape.shadow': 'soft', 'shape.border': 'none', 'space.density': 'cozy', 'space.container': 'normal', 'img.ratio': '1:1', 'img.fit': 'contain', 'btn.style': 'solid', 'btn.shape': 'rounded' },
      roles: { 'best-sellers': 'modern-shop', 'new-arrivals': 'modern-shop', offers: 'promo-banner', related: 'compact-slider' },
      listing: { on: true, chips: 'categories', style: 'pills', pager: 'more', perPage: 12 }, cartBar: { on: true, style: 'bar', label: 'اذهبي للسلة', showTotal: true },
      home: [sec('announcement', { text: 'نخدم أسرتك بكل حب ♥' }), blk('hero'), tl('لكل فرد من العائلة', 'cards', ['الأطفال', 'الأمهات', 'كبار السن', 'الرياضيون']), ben('boxed', BEN4), col('الأكثر مبيعاً', 'bestsellers', 'grid', 3, 'modern-shop'), sec('testimonials', { title: 'عائلتنا تثق بنا', style: 'cards', items: REV }), col('عروض الأسرة', 'offers', 'slider', 3, 'promo-banner'), blk('story'), blk('footer')] },

    { id: 'tpl-deals', name: 'عروض', tag: 'سوق العروض', desc: 'أحمر وأصفر مزدحم بالعروض، عدّاد تنازلي وبكجات — لتخفيضات قوية وبيع كثيف.',
      site: { global: true },
      tokens: { 'motion.level': 'normal', 'motion.reveal': 'off', 'motion.hover': 'scale', 'motion.speed': 'fast', 'motion.stagger': 'off', 'motion.micro': 'on', 'color.primary': '#DC2626', 'color.secondary': '#FEF3C7', 'color.accent': '#F59E0B', 'color.bg': '#FFFFFF', 'color.surface': '#FFFBEB', 'color.text': '#1F2937', 'color.muted': '#6B7280', 'color.border': '#FDE68A', 'font.head': 'cairo', 'font.body': 'cairo', 'type.scale': 'm', 'type.weight': 'bold', 'shape.radius': 'md', 'shape.shadow': 'soft', 'shape.border': 'thin', 'space.density': 'compact', 'space.container': 'wide', 'img.ratio': '1:1', 'img.fit': 'contain', 'btn.style': 'solid', 'btn.shape': 'rounded' },
      roles: { 'best-sellers': 'image-actions', 'new-arrivals': 'compact-slider', offers: 'promo-banner', related: 'compact-slider' },
      listing: { on: true, chips: 'categories', style: 'boxed', pager: 'more', perPage: 16 }, cartBar: { on: true, style: 'pill', label: 'عرض السلة', showTotal: true },
      home: [sec('announcement', { text: '🔥 تخفيضات حتى 50% — لفترة محدودة', bg: '#DC2626', fg: '#FFFFFF' }), blk('offers'), col('أقوى العروض', 'offers', 'grid', 4, 'promo-banner'), tl('تسوّقي بسرعة', 'pastel', ['عروض اليوم', 'الأكثر مبيعاً', 'وصل حديثاً', 'البكجات']), col('الأكثر مبيعاً', 'bestsellers', 'slider', 4, 'compact-slider'), ben('plain', BEN4), col('وصل حديثاً', 'new', 'grid', 4, 'image-actions'), blk('bundles'), blk('footer')] },

    { id: 'tpl-lux', name: 'فاخر', tag: 'ذهبي راقٍ', desc: 'ذهبي على كريمي، ظلال بارزة ومساحات واسعة وبطاقات غير متماثلة — صيدلية متخصصة فاخرة.',
      site: { global: true },
      tokens: { 'motion.level': 'subtle', 'motion.reveal': 'fade', 'motion.hover': 'lift', 'motion.speed': 'slow', 'motion.stagger': 'off', 'motion.micro': 'off', 'color.primary': '#92400E', 'color.secondary': '#FEF3C7', 'color.accent': '#B45309', 'color.bg': '#FFFBF5', 'color.surface': '#FFFFFF', 'color.text': '#292524', 'color.muted': '#78716C', 'color.border': '#E7E0D5', 'font.head': 'almarai', 'font.body': 'almarai', 'type.scale': 'm', 'type.weight': 'regular', 'shape.radius': 'sm', 'shape.shadow': 'lift', 'shape.border': 'none', 'space.density': 'airy', 'space.container': 'normal', 'img.ratio': '4:5', 'img.fit': 'cover', 'btn.style': 'outline', 'btn.shape': 'rounded' },
      roles: { 'best-sellers': 'asymmetric', 'new-arrivals': 'boutique-center', offers: 'minimal-lux', related: 'minimal-lux' },
      listing: { on: true, chips: 'categories', style: 'underline', pager: 'more', perPage: 9 }, cartBar: { on: false },
      home: [blk('hero'), col('مختارات فاخرة', 'bestsellers', 'grid', 2, 'asymmetric', { padY: 'xl' }), sec('banner', { title: 'تشكيلة الموسم', text: 'عناية راقية بلمسة ذهبية', btn: 'اكتشفي', go: 'products', variant: 'overlay' }), col('وصل حديثاً', 'new', 'grid', 3, 'boutique-center', { padY: 'l' }), sec('testimonials', { title: 'تجارب راقية', style: 'plain', items: REV }), blk('contact'), blk('footer')] },

    { id: 'tpl-pro', name: 'طبي', tag: 'احترافي مدمج', desc: 'كحلي مدمج بمعلومات كثيفة، قوائم وأقسام واضحة — صيدلية تخصصية بمنتجات كثيرة.',
      site: { global: true },
      tokens: { 'motion.level': 'off', 'motion.reveal': 'off', 'motion.hover': 'none', 'motion.speed': 'normal', 'motion.stagger': 'off', 'motion.micro': 'off', 'color.primary': '#1E3A8A', 'color.secondary': '#E0E7FF', 'color.accent': '#0EA5E9', 'color.bg': '#FFFFFF', 'color.surface': '#F8FAFC', 'color.text': '#0F172A', 'color.muted': '#475569', 'color.border': '#CBD5E1', 'font.head': 'plex', 'font.body': 'tajawal', 'type.scale': 's', 'type.weight': 'medium', 'shape.radius': 'sm', 'shape.shadow': 'none', 'shape.border': 'thin', 'space.density': 'compact', 'space.container': 'wide', 'img.ratio': '1:1', 'img.fit': 'contain', 'btn.style': 'solid', 'btn.shape': 'square' },
      roles: { 'best-sellers': 'horizontal-list', 'new-arrivals': 'panel-footer', offers: 'panel-footer', related: 'compact-slider' },
      listing: { on: true, chips: 'brands', style: 'underline', pager: 'pages', perPage: 24 }, cartBar: { on: false },
      home: [blk('hero'), ben('divided', BEN4), blk('categories'), col('الأكثر مبيعاً', 'bestsellers', 'list', 1, 'horizontal-list'), col('عروض مختارة', 'offers', 'grid', 4, 'panel-footer'), blk('brands'), sec('testimonials', { title: 'ثقة مهنية', style: 'plain', items: REV }), blk('footer')] }
  ];

  // كتل الرئيسية القديمة التي لا يذكرها القالب تبقى ظاهرة في المتجر (تُلحَق بنهاية الصفحة) ما لم تُخفَ صراحةً؛
  // لذلك يُلحق كل قالب الكتل غير المستعملة مخفيّةً (off) فيصير القالب «استبدالاً» حقيقياً لتركيب الرئيسية لا إضافةً فوقها.
  var BLOCKS = ['hero', 'trust', 'categories', 'promo-cards', 'brands', 'best-sellers', 'new-arrivals', 'offers', 'bundles', 'story', 'contact', 'footer'];
  LIST.forEach(function (t) {
    var used = {}; t.home.forEach(function (n) { if (n.t === 'block') used[n.p.block] = true; });
    BLOCKS.forEach(function (b) { if (!used[b]) t.home.push({ t: 'block', p: { block: b }, off: true }); });
  });

  var API = { LIST: LIST, byId: function (id) { for (var i = 0; i < LIST.length; i++) if (LIST[i].id === id) return LIST[i]; return null; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.DesignTemplates = API;
})(typeof window !== 'undefined' ? window : globalThis);
