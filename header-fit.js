/* header-fit.js — يحسب حدود حاوية الصفحة لتتطابق أطراف الترويسة (تخطيطات الشبكة بـ header-layouts.css) مع أطراف المحتوى بكل عرض.
   يضبط على <html>: --hd-s (طرف البداية) و --hd-e (طرف النهاية) بالبكسل. لا يعمل شيئاً ثقيلاً: قياس واحد عند التحميل وعند تغيّر العرض (rAF). */
(function () {
  'use strict';
  var raf = 0, root = document.documentElement;
  function measure() {
    raf = 0;
    var m = document.querySelector('main.wrap') || document.querySelector('.wrap'); if (!m) return;
    var r = m.getBoundingClientRect(), cs = getComputedStyle(m), cw = root.clientWidth;
    var left = Math.max(0, Math.round(r.left + (parseFloat(cs.paddingLeft) || 0))), right = Math.max(0, Math.round(cw - r.right + (parseFloat(cs.paddingRight) || 0)));
    var rtl = (getComputedStyle(root).direction || document.dir) === 'rtl';
    root.style.setProperty('--hd-s', (rtl ? right : left) + 'px'); root.style.setProperty('--hd-e', (rtl ? left : right) + 'px');
  }
  function update() { if (!raf) raf = requestAnimationFrame(measure); }
  window.addEventListener('resize', update, { passive: true });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', measure); else measure();
  window.HeaderFit = { update: update, measure: measure };
})();
