// 🔔 أبلغيني عند توفر المنتج (واجهة الزبون)
// (ملف مستقل: يُحمَّل في index.html بعد script.js)

// ================= 🔔 أبلغيني عند توفر المنتج =================
function closeStockAlertModal() {
  const m = document.getElementById('stockAlertModal');
  if (m) m.remove();
}

function openStockAlertModal(productId) {
  const p = findProduct(productId);
  if (!p) return;
  closeStockAlertModal();
  const already = !!(window.Smart && Smart.stockSubs && Smart.stockSubs.has(productId));
  const similar = (window.Smart && Smart.stockSubs) ? Smart.stockSubs.similar(productId) : [];
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem('saas_customer_saved_profile') || '{}') || {}; } catch (e) { /* فارغ */ }
  const wrap = document.createElement('div');
  wrap.id = 'stockAlertModal';
  wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true'); wrap.setAttribute('aria-label', 'أبلغيني عند التوفر');
  wrap.style.cssText = 'position:fixed;inset:0;z-index:99998;background:rgba(0,0,0,.55);display:flex;align-items:flex-end;justify-content:center;';
  wrap.innerHTML = `
    <div style="background:#fff;width:100%;max-width:480px;border-radius:22px 22px 0 0;padding:20px 18px 26px;">
      <div style="font-weight:900;font-size:16px;margin-bottom:6px;">🔔 أبلغيني عند التوفر</div>
      <div style="font-size:12.5px;color:#6b7280;margin-bottom:12px;line-height:1.7;">${sanitizeText(p.name)}<br>${already ? '<b style="color:#16a34a;">✓ سبق أن سجّلتِ طلب إشعار لهذا المنتج.</b> يمكنكِ تسجيل رقم آخر.' : 'اكتبي رقمكِ وستتواصل معكِ الصيدلية فور توفر المنتج.'}</div>
      <input type="tel" id="stockAlertPhone" inputmode="numeric" placeholder="07xxxxxxxxx" value="${sanitizeText(saved.phone || '')}" style="width:100%;padding:12px;border:1.5px solid var(--line);border-radius:12px;font-size:15px;margin-bottom:10px;box-sizing:border-box;">
      <div id="stockAlertErr" role="alert" style="color:#dc2626;font-size:12px;font-weight:700;min-height:0;margin:-4px 0 8px;"></div>
      <div id="turnstileStockBox" style="display:flex;justify-content:center;margin-bottom:8px;"></div>
      <div style="display:flex;gap:8px;">
        <button type="button" id="stockAlertSubmit" style="flex:1;background:var(--accent);color:#fff;border:0;border-radius:12px;padding:12px;font-weight:900;font-size:14px;">تأكيد</button>
        <button type="button" onclick="closeStockAlertModal()" style="flex:0 0 auto;background:var(--surface);border:0;border-radius:12px;padding:12px 18px;font-weight:800;font-size:14px;">إغلاق</button>
      </div>
      ${similar.length ? `<div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--line);"><div style="font-weight:900;font-size:13px;margin-bottom:8px;">بدائل متوفرة الآن من نفس القسم</div>${similar.map(s => `<div role="button" tabindex="0" onclick="closeStockAlertModal(); openProduct('${sanitizeText(s.id)}', true)" style="display:flex;justify-content:space-between;gap:8px;padding:9px 4px;cursor:pointer;font-size:13px;"><span>${sanitizeText(s.name)}</span><b>${fmtPrice(s.price)}</b></div>`).join('')}</div>` : ''}
    </div>`;
  wrap.addEventListener('click', (e) => { if (e.target === wrap) closeStockAlertModal(); });
  document.body.appendChild(wrap);
  document.getElementById('stockAlertSubmit').onclick = () => submitStockAlert(productId);
  const escClose = (e) => { if (e.key === 'Escape') { closeStockAlertModal(); document.removeEventListener('keydown', escClose, true); } };
  document.addEventListener('keydown', escClose, true);
  const ph = document.getElementById('stockAlertPhone'); if (ph) ph.focus();
}

async function submitStockAlert(productId) {
  const btn = document.getElementById('stockAlertSubmit');
  const phone = String((document.getElementById('stockAlertPhone') || {}).value || '').replace(/[^0-9]/g, '');
  if (!/^\d{8,15}$/.test(phone)) { const er = document.getElementById('stockAlertErr'); if (er) er.textContent = 'اكتبي رقم هاتف صحيح (مثال: 07xxxxxxxxx).'; else showToast('⚠️ اكتبي رقم هاتف صحيح'); return; }
  if (btn) { btn.disabled = true; btn.textContent = '⏳ جاري الإرسال...'; }
  try {
    const cfToken = TURNSTILE_SITE_KEY ? await getTurnstileToken('turnstileStockBox') : '';
    if (TURNSTILE_SITE_KEY && !cfToken) { showToast('⚠️ تعذر التحقق الأمني، حدّثي الصفحة وحاولي مجدداً.'); return; }
    const res = await fetch(`${WORKER_API_BASE}/api/stock-alerts`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Pharmacy-Id': currentPharmacyId },
      body: JSON.stringify({ productId: String(productId), phone, cfToken })
    });
    const data = await res.json();
    showToast(data && data.message ? data.message : (data && data.success ? '✅ تم تسجيل طلبكِ' : '⚠️ تعذر التسجيل'));
    if (data && data.success) { if (window.Smart && Smart.stockSubs) Smart.stockSubs.add(productId); closeStockAlertModal(); }
  } catch (e) {
    showToast('⚠️ تعذر الاتصال بالسيرفر، حاولي لاحقاً.');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'تأكيد'; }
  }
}
