// 🔗 أدوات طلباتي (ملف مستقل: يُحمَّل في index.html بعد script.js)

// 🔗 رابط تتبّع طلب (#order=ID): يفتح «طلباتي» ويبرز الطلب على نفس الجهاز/الحساب (يعالجه checkout.js)
function copyOrderTrackLink(id) {
  const url = `${window.location.origin}${window.location.pathname}?pharmacy=${encodeURIComponent(currentPharmacyId)}#order=${encodeURIComponent(id)}`;
  const done = () => showToast('📋 تم نسخ رابط تتبّع الطلب (يعمل على هذا الجهاز/الحساب)');
  try { navigator.clipboard.writeText(url).then(done, () => showToast(url)); } catch (e) { showToast(url); }
}
