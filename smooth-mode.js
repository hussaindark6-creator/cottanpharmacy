/* smooth-mode.js — «اجعل الموقع سلساً»: خيار الزبون (يُحفظ محلياً) لتشغيل/إيقاف الحركات والانتقالات الناعمة.
   • لا نظام حركة موازٍ: عند الإيقاف نضع html[data-mo-off] الذي يحترمه motion.js وmx-studio.js أصلاً + قواعد CSS في style.css مرتبطة بـ html[data-smooth].
   • الأولوية: تقليل الحركة من نظام التشغيل (prefers-reduced-motion) ثم مستوى الحركة العام للمدير (look.motion=off) ثم اختيار الزبون ثم الافتراضي (مشغّل).
   • look.smooth_ui = show | hide يتحكم بظهور الزر فقط؛ الوضع نفسه يعمل بدونه (بالافتراضي أو باختيار سابق للزبون).
   • لا مستمعات تمرير ولا مكتبات: صفحة CSS + مبدّل صغير. */
(function () {
  'use strict';
  var KEY = 'qotn_smooth', BTN = 'smToggle', root = document.documentElement;
  var rm = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var cfg = { ui: 'show', adminOff: false };

  function pref() { try { var v = localStorage.getItem(KEY); return v === 'on' || v === 'off' ? v : ''; } catch (e) { return ''; } }
  function save(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* التخزين غير متاح: للجلسة فقط */ } }
  function osReduced() { return !!(rm && rm.matches); }
  function locked() { return osReduced() || cfg.adminOff; }
  function enabled() { return !locked() && (pref() || 'on') === 'on'; }

  function paint() {
    var on = enabled();
    root.setAttribute('data-smooth', on ? 'on' : 'off');
    if (on) root.removeAttribute('data-mo-off'); else root.setAttribute('data-mo-off', '1');
    var b = document.getElementById(BTN);
    if (b) {
      b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.disabled = locked();
      b.classList.toggle('on', on);
      b.title = osReduced() ? 'جهازك مضبوط على تقليل الحركة' : (cfg.adminOff ? 'الحركة معطّلة من إعدادات المتجر' : (on ? 'إيقاف السلاسة' : 'تشغيل السلاسة'));
      b.setAttribute('aria-label', b.title);
      b.querySelector('.sm-txt').textContent = on ? 'سلس ✓' : 'سلس';
    }
  }

  function ensureButton() {
    var b = document.getElementById(BTN);
    if (cfg.ui !== 'show') { if (b) b.remove(); return; }
    if (b) return;
    var mount = function () {
      if (document.getElementById(BTN) || !document.body) return;
      b = document.createElement('button'); b.type = 'button'; b.id = BTN; b.className = 'sm-toggle';
      b.innerHTML = '<span class="sm-ico" aria-hidden="true">✨</span><span class="sm-txt"></span>';
      b.addEventListener('click', function () { if (locked()) return; save(enabled() ? 'off' : 'on'); paint(); });
      document.body.appendChild(b); paint();
    };
    if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount, { once: true });
  }

  function apply(look) {
    look = look || {};
    cfg.ui = look.smooth_ui === 'hide' ? 'hide' : 'show';
    cfg.adminOff = look.motion === 'off';
    ensureButton(); paint();
  }

  // قبل وصول التصميم: طبّق الحالة فوراً لتجنّب وميض الحركة (الخيار المحفوظ + تقليل الحركة)
  paint();
  if (rm && rm.addEventListener) rm.addEventListener('change', paint);
  window.SmoothMode = { apply: apply, enabled: enabled, set: function (on) { if (locked()) return; save(on ? 'on' : 'off'); paint(); } };
})();
