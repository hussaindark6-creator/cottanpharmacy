/* palettes.js — مكتبة لوحات ألوان جاهزة للمتجر (مستقلة تماماً عن Smooth Mode).
   كل لوحة تحدّد الألوان الخمسة التي يعتمدها محرك الثيم (p الأساسي، s الثانوي، bg الخلفية، card البطاقات، text النص)؛
   وبقية الرموز (الحدود، النص الثانوي، الأسطح الخافتة، حالات hover/active، ولون النص فوق الزر) يشتقها المحرك من هذه الخمسة بالضبط
   كما في computeThemeTokens بـ script.js. لذلك نفحص هنا التباين على القيم المشتقة نفسها (انظر check()). */
(function (root) {
  'use strict';
  var G = { medical: 'صيدلة وطب', skin: 'عناية بالبشرة', beauty: 'تجميل', well: 'عافية وطبيعة', modern: 'تجارة حديثة', dark: 'ليلية' };
  // [id, الاسم, المجموعة, الأساسي, الثانوي, الخلفية, البطاقات, النص]
  var RAW = [
    ['emerald-gold', 'زمرد وذهب', 'medical', '#1F5D46', '#8A6A1C', '#F4F1EA', '#FFFFFF', '#1F2A24'],
    ['clinic-teal', 'تيل طبي', 'medical', '#0F766E', '#B4532A', '#F2F8F7', '#FFFFFF', '#17302E'],
    ['clinical-blue', 'أزرق سريري', 'medical', '#1D6FA3', '#0B7F8A', '#F1F6FA', '#FFFFFF', '#16293A'],
    ['navy-champagne', 'كحلي وشامبين', 'medical', '#1E3A5F', '#8A6A33', '#F5F2EC', '#FFFFFF', '#1A2536'],
    ['sky-care', 'سماوي هادئ', 'medical', '#0B6FB0', '#B35F10', '#EEF7FC', '#FFFFFF', '#10283A'],
    ['royal-blue', 'أزرق ملكي', 'medical', '#2B4DA3', '#8A6A1C', '#F2F4FA', '#FFFFFF', '#172140'],
    ['pure-white', 'أبيض نقي طبي', 'medical', '#0A7D8C', '#52606D', '#FFFFFF', '#F5F9FA', '#12313A'],
    ['mint-fresh', 'نعناع منعش', 'medical', '#1F7A5C', '#A8561A', '#F0F8F4', '#FFFFFF', '#173228'],
    ['healing-green', 'أخضر الشفاء', 'medical', '#3A7335', '#8A5E12', '#F3F7EE', '#FFFFFF', '#1F2E1B'],
    ['slate-pro', 'رمادي مهني', 'medical', '#374151', '#0E7490', '#F5F6F7', '#FFFFFF', '#111827'],

    ['rose-gold-skin', 'وردي وذهب', 'skin', '#B03A5F', '#8A6410', '#FFF6F8', '#FFFFFF', '#3A1F29'],
    ['powder-rose', 'وردي بودرة', 'skin', '#A8456F', '#5E7352', '#FBF1F3', '#FFFFFF', '#3B2530'],
    ['peach-glow', 'خوخي مشرق', 'skin', '#B8532F', '#6B5320', '#FFF4EE', '#FFFFFF', '#3B2418'],
    ['cream-latte', 'كريمي ولاتيه', 'skin', '#7A5238', '#3F6F6B', '#F8F2EA', '#FFFFFF', '#2E2016'],
    ['aloe-clean', 'ألوفيرا نقي', 'skin', '#2F7D5B', '#9C5A1B', '#F1F8F3', '#FFFFFF', '#1B2F25'],
    ['serum-lilac', 'ليلكي سيروم', 'skin', '#6D4BA8', '#9A6A10', '#F6F2FA', '#FFFFFF', '#2A2040'],
    ['minimal-stone', 'حجري بسيط', 'skin', '#3F4A52', '#8C5A3C', '#F4F3F1', '#FFFFFF', '#1D2327'],

    ['burgundy-gold', 'عنابي وذهب', 'beauty', '#7A1F3D', '#8A6A33', '#FBF5F2', '#FFFFFF', '#341520'],
    ['wine-cream', 'برغندي وكريمي', 'beauty', '#8C2F39', '#566A45', '#FAF3EC', '#FFFFFF', '#331A1D'],
    ['orchid', 'أوركيد', 'beauty', '#8E2F86', '#7A5A10', '#FAF2FA', '#FFFFFF', '#321530'],
    ['coral-chic', 'مرجان أنيق', 'beauty', '#C2410C', '#0F6E6E', '#FFF7F2', '#FFFFFF', '#3A1A0A'],
    ['plum-noir', 'برقوقي', 'beauty', '#5B2A5E', '#A0601A', '#F8F2F8', '#FFFFFF', '#2A122C'],
    ['black-gold', 'أسود وذهبي فاخر', 'beauty', '#1A1A1A', '#8A6A1C', '#FAF8F3', '#FFFFFF', '#1A1A1A'],

    ['sage-calm', 'مريمية هادئة', 'well', '#4F7A5A', '#8A5A3A', '#F4F6F1', '#FFFFFF', '#26332A'],
    ['olive-bronze', 'زيتوني وبرونز', 'well', '#4F6B3A', '#8F5A2A', '#F6F3EA', '#FFFFFF', '#252E1B'],
    ['desert-sand', 'رمل صحراوي', 'well', '#8A5A2F', '#2F6B66', '#F7F1E8', '#FFFFFF', '#33261A'],
    ['terracotta', 'طيني ترابي', 'well', '#9A4A26', '#3F6E5E', '#F7EFE6', '#FFFFFF', '#3A2314'],
    ['ocean-breeze', 'نسيم بحري', 'well', '#2F6A9E', '#9A5A1A', '#EFF5FA', '#FFFFFF', '#14283A'],
    ['herbal-tea', 'شاي أعشاب', 'well', '#5C7A2F', '#8A4A5A', '#F5F7EC', '#FFFFFF', '#222D14'],

    ['electric-blue', 'أزرق عصري', 'modern', '#2563EB', '#B45309', '#F8FAFC', '#FFFFFF', '#0F172A'],
    ['violet-pop', 'بنفسجي حديث', 'modern', '#6D28D9', '#BE185D', '#FAF8FF', '#FFFFFF', '#1E1B2E'],
    ['fresh-green', 'أخضر حديث', 'modern', '#15803D', '#0369A1', '#F6FAF7', '#FFFFFF', '#0F2A1A'],
    ['bold-red', 'أحمر جريء', 'modern', '#B91C1C', '#1F2937', '#FFF7F7', '#FFFFFF', '#2A1212'],
    ['sunset-orange', 'برتقالي نشيط', 'modern', '#C2410C', '#0F766E', '#FFF8F3', '#FFFFFF', '#2E1A0F'],
    ['graphite-lime', 'غرافيت وليموني', 'modern', '#27272A', '#4D7C0F', '#F7F7F5', '#FFFFFF', '#18181B'],

    ['night-emerald', 'ليلي زمردي ذهبي', 'dark', '#C9A24B', '#7FC8A0', '#14211C', '#1C2D26', '#F1EFE6'],
    ['night-navy', 'ليلي كحلي', 'dark', '#5AA9E6', '#F2C078', '#0F1B2D', '#172A44', '#EDF3FA'],
    ['night-teal', 'ليلي تيل', 'dark', '#2DD4BF', '#F5B13D', '#0F1F1E', '#16302E', '#E8F5F3'],
    ['night-violet', 'ليلي بنفسجي', 'dark', '#A78BFA', '#F0B429', '#17132A', '#221C3D', '#EFEBFA'],
    ['night-rose', 'ليلي وردي', 'dark', '#F472B6', '#E8C27A', '#1F141B', '#2D1D27', '#FBEFF5'],
    ['night-wine', 'ليلي عنابي', 'dark', '#E0707F', '#D4B06A', '#1E1215', '#2C1B1F', '#F8ECEE'],
    ['night-charcoal', 'ليلي فحمي', 'dark', '#60A5FA', '#34D399', '#111418', '#1A1F26', '#E8EBEF'],
    ['night-olive', 'ليلي زيتي', 'dark', '#A3C77C', '#D9A25B', '#161B12', '#212A1A', '#EEF2E6'],
    ['night-ember', 'ليلي جمري', 'dark', '#FB923C', '#5EEAD4', '#1B1410', '#2A1F18', '#FBF1E8'],
    ['night-gold', 'ليلي أسود وذهب', 'dark', '#D4AF37', '#9CA3AF', '#0D0D0D', '#1A1A1A', '#F5F0E1'],
    ['night-ice', 'ليلي ثلجي', 'dark', '#7DD3FC', '#C4B5FD', '#0B1522', '#13233A', '#EAF4FC'],
    ['night-sage', 'ليلي مريمية', 'dark', '#8FBF9F', '#D8B07A', '#121A16', '#1C2923', '#E9F1EC']
  ];

  function hexRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function relLum(h) { var c = hexRgb(h).map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; }
  function contrast(a, b) { var x = relLum(a), y = relLum(b), hi = Math.max(x, y), lo = Math.min(x, y); return (hi + 0.05) / (lo + 0.05); }
  function luma(h) { var c = hexRgb(h); return (0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]) / 255; } // نفس lumOf بالمحرك
  function isDark(bg) { return luma(bg) < 0.45; }

  var LIST = RAW.map(function (r) { return { id: r[0], name: r[1], group: r[2], dark: isDark(r[5]), p: r[3], s: r[4], bg: r[5], card: r[6], text: r[7] }; });

  // فحص قابلية القراءة على القيم كما سيعرضها المتجر فعلاً: النص على الخلفية والبطاقة، لون النص فوق الزر الأساسي (يختاره المحرك بأعلى تباين بين الداكن #1F2937 والأبيض)،
  // الأساسي والثانوي ككتل/عناصر على الخلفية. أي إخفاق يُرجَع كنص ليظهر بالاختبار والأدوات.
  function check(x) {
    var out = [], on = contrast('#1F2937', x.p) >= contrast('#FFFFFF', x.p) ? '#1F2937' : '#FFFFFF'; // نفس thOnColor بـ script.js
    if (contrast(x.text, x.bg) < 4.5) out.push('النص/الخلفية ' + contrast(x.text, x.bg).toFixed(2));
    if (contrast(x.text, x.card) < 4.5) out.push('النص/البطاقة ' + contrast(x.text, x.card).toFixed(2));
    if (contrast(on, x.p) < 4.5) out.push('نص الزر/الأساسي ' + contrast(on, x.p).toFixed(2));
    if (contrast(x.p, x.bg) < 3) out.push('الأساسي/الخلفية ' + contrast(x.p, x.bg).toFixed(2));
    if (contrast(x.p, x.card) < 3) out.push('الأساسي/البطاقة ' + contrast(x.p, x.card).toFixed(2));
    if (contrast(x.s, x.bg) < 3) out.push('الثانوي/الخلفية ' + contrast(x.s, x.bg).toFixed(2));
    if (contrast(x.s, x.card) < 3) out.push('الثانوي/البطاقة ' + contrast(x.s, x.card).toFixed(2));
    return out;
  }
  root.Palettes = { list: LIST, groups: G, contrast: contrast, luma: luma, check: check, byId: function (id) { return LIST.filter(function (x) { return x.id === id; })[0] || null; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Palettes;
})(typeof window !== 'undefined' ? window : globalThis);
