// 🔁 أعد الطلب من صفحة طلباتي
// (ملف مستقل: يُحمَّل في index.html بعد script.js)

function _reorderResolve(it) {
  const rawId = String(it.id || '');
  const isBundle = !!it.isBundle || rawId.startsWith('bundle_');
  const item = isBundle ? findBundle(rawId.replace('bundle_', '')) : findProduct(rawId);
  const stock = (!isBundle && item && item.stockQuantity !== undefined && item.stockQuantity !== null && !isNaN(Number(item.stockQuantity))) ? Number(item.stockQuantity) : null;
  const available = !!item && (isBundle || (item.inStock !== false && (stock === null || stock > 0)));
  const key = isBundle ? (rawId.startsWith('bundle_') ? rawId : 'bundle_' + rawId) : rawId;
  return { rawId, isBundle, item, stock, available, key, qty: Math.max(1, Math.min(99, Number(it.quantity || 1))) };
}

// ================= 🔁 أعد الطلب (يضيف المتوفر حالياً للسلة بأسعار اليوم، ويلتزم بالمخزون الحالي) =================
function reorderMyOrder(orderId) {
  const ord = myOrders.find(o => String(o.id) === String(orderId));
  if (!ord) return;
  let added = 0, reduced = 0; const skippedNames = [];
  (ord.items || []).forEach(it => {
    const r = _reorderResolve(it);
    if (!r.available) { skippedNames.push(it.name || 'منتج'); return; }
    let want = Math.min(99, (cart[r.key] || 0) + r.qty);
    if (r.stock !== null && want > r.stock) { want = r.stock; reduced++; }
    cart[r.key] = want;
    added++;
  });
  updateCartBadge();
  saveLocalState();
  if (!added) { showToast('⚠️ منتجات هذا الطلب غير متوفرة حالياً'); return; }
  const notes = [];
  if (skippedNames.length) notes.push(`غير متوفر: ${skippedNames.slice(0, 2).join('، ')}${skippedNames.length > 2 ? ' …' : ''}`);
  if (reduced) notes.push('عُدّلت كمية ' + reduced + ' منتج حسب المخزون');
  showToast(notes.length ? `🔁 أُضيف ${added} منتج للسلة (${notes.join(' · ')})` : '🔁 أُضيفت منتجات الطلب للسلة');
  showView('cart');
}

// 🔁 إعادة منتج واحد من طلب سابق (بدون فتح السلة)
function reorderOneItem(orderId, idx) {
  const ord = myOrders.find(o => String(o.id) === String(orderId));
  const it = ord && (ord.items || [])[Number(idx)];
  if (!it) return;
  const r = _reorderResolve(it);
  if (!r.available) { showToast('⚠️ «' + (it.name || 'المنتج') + '» غير متوفر حالياً'); return; }
  if (r.isBundle) { cart[r.key] = Math.min(99, (cart[r.key] || 0) + r.qty); updateCartBadge(); saveLocalState(); showToast('🔁 أُضيف البكج للسلة'); return; }
  addToCart(r.rawId, false, r.stock !== null ? Math.min(r.qty, r.stock) : r.qty);
}

// 🔗 رابط تتبّع طلب (#order=ID): يفتح «طلباتي» ويبرز الطلب على نفس الجهاز/الحساب (يعالجه checkout.js)
function copyOrderTrackLink(id) {
  const url = `${window.location.origin}${window.location.pathname}?pharmacy=${encodeURIComponent(currentPharmacyId)}#order=${encodeURIComponent(id)}`;
  const done = () => showToast('📋 تم نسخ رابط تتبّع الطلب (يعمل على هذا الجهاز/الحساب)');
  try { navigator.clipboard.writeText(url).then(done, () => showToast(url)); } catch (e) { showToast(url); }
}
