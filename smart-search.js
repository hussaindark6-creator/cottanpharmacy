// 🔎 البحث الذكي: فهرس لكل منتج + تسامح بخطأ إملائي + ترتيب بالأقرب
// (ملف مستقل: يُحمَّل في index.html بعد script.js)

// ================= 🔎 فهرس البحث الذكي (يُحسب مرة لكل منتج) =================
const _searchIndexCache = new WeakMap();
function getSearchIndex(p) {
  let ix = _searchIndexCache.get(p);
  if (!ix) {
    const name = normalizeArabic(p.name || '');
    const brand = normalizeArabic(p.brand || '');
    const cat = normalizeArabic(((categories || []).find(c => c.id === p.category) || {}).label || '');
    const rest = normalizeArabic([p.description, p.ingredients, p.size].filter(Boolean).join(' '));
    // الاسم العلمي/المادة الفعالة: يُفهرَس فقط إن وُجد بالبيانات (لا نخترع شيئاً)
    const sci = normalizeArabic([p.scientificName, p.genericName, p.activeIngredient].filter(Boolean).join(' '));
    const barcode = String(p.barcode || '').trim();
    ix = { name, brand, cat, rest, sci, barcode, words: (name + ' ' + brand + ' ' + sci).split(' ').filter(w => w.length >= 3) };
    _searchIndexCache.set(p, ix);
  }
  return ix;
}

// هل المسافة بين الكلمتين ≤ max؟ (إضافة/حذف/استبدال حرف، أو تبديل حرفين متجاورين = خطأ واحد) للتسامح مع الأخطاء الإملائية
function withinEdits(a, b, max) {
  if (a === b) return true;
  const la = a.length, lb = b.length;
  if (Math.abs(la - lb) > max) return false;
  let prev2 = null, prev = [];
  for (let j = 0; j <= lb; j++) prev[j] = j;
  for (let i = 1; i <= la; i++) {
    const cur = [i];
    for (let j = 1; j <= lb; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
    }
    prev2 = prev; prev = cur;
  }
  return prev[lb] <= max;
}
function withinOneEdit(a, b) { return withinEdits(a, b, 1); }

function scoreProductForQuery(p, qNorm, tokens) {
  const ix = getSearchIndex(p);
  if (!tokens.length) return 0;
  if (ix.barcode && ix.barcode === qNorm.replace(/\s/g, '')) return 100;
  let total = 0;
  for (const t of tokens) {
    let s = 0;
    if (ix.name.includes(t)) s = 10;
    else if (ix.brand.includes(t)) s = 8;
    else if (ix.cat.includes(t)) s = 5;
    else if (ix.sci && ix.sci.includes(t)) s = 6;
    else if (ix.rest.includes(t) || (ix.barcode && ix.barcode.includes(t))) s = 3;
    else if (t.length >= 4 && ix.words.some(w => withinEdits(t, w, t.length >= 8 ? 2 : 1))) s = 2;
    if (!s) return 0; // كل كلمة بالبحث يجب أن تجد مطابقة
    total += s;
  }
  return total + (ix.name.startsWith(qNorm) ? 5 : 0);
}
