/* تخصيص الأزرار: CSS من الإعدادات المحفوظة، حالة «نجاح» عند الإضافة، ولوحة المحرر مع معاينة الحالات. */
(function () {
  'use strict';
  var SEL = { all: '.p-bag-btn,.dnc .dnc-btn,.bundle-strip-add,.checkout-btn,.hero-cta-btn,.pd-add-btn', products: '.p-bag-btn,.dnc .dnc-btn', bundles: '.bundle-strip-add', primary: '.checkout-btn,.hero-cta-btn,.pd-add-btn' };
  var PROPS = { bg: ['اللون', 'background'], fg: ['لون النص', 'color'], bc: ['لون الحدود', 'border-color'], bw: ['سماكة الحدود', 'border-width', [0, 1, 2, 3]], h: ['الارتفاع', 'min-height', [32, 40, 48, 56]], px: ['المسافة الداخلية', 'padding-inline', [8, 14, 22, 32]], r: ['الاستدارة', 'border-radius', [0, 6, 12, 999]], fs: ['حجم الخط', 'font-size', [12, 14, 16, 18]], fw: ['وزن الخط', 'font-weight', [400, 600, 800]], gap: ['بُعد الأيقونة', 'gap', [2, 6, 12]] };
  function css(btns, scope) {
    return Object.keys(SEL).map(function (t) { // الترتيب مقصود: «العام» أولاً ثم الفئة تغلبه
      var v = (btns || {})[t]; if (!v) return '';
      var d = Object.keys(PROPS).filter(function (k) { return v[k] !== undefined && v[k] !== ''; }).map(function (k) { return PROPS[k][1] + ':' + v[k] + (PROPS[k][2] && k !== 'fw' ? 'px' : '') + '!important'; });
      if (v.bw) d.push('border-style:solid!important');
      return d.length ? SEL[t].split(',').map(function (s) { return (scope || 'html') + ' ' + s; }).join(',') + '{' + d.join(';') + '}' : '';
    }).join('\n');
  }
  function apply(btns) {
    var el = document.getElementById('btnLookCss') || document.head.appendChild(Object.assign(document.createElement('style'), { id: 'btnLookCss' }));
    el.textContent = css(btns);
  }
  var last = null;
  document.addEventListener('click', function (e) { last = e.target.closest && e.target.closest('button'); }, true);
  function watch(name) {
    var fn = window[name]; if (typeof fn !== 'function') return;
    window[name] = function () {
      var snap = function () { try { return JSON.stringify(cart); } catch (e) { return ''; } }, before = snap(), btn = last, r = fn.apply(this, arguments);
      if (btn && snap() !== before) { btn.classList.add('is-success'); setTimeout(function () { btn.classList.remove('is-success'); }, 1200); }
      return r;
    };
  }
  window.addEventListener('DOMContentLoaded', function () { watch('addToCart'); watch('addBundleToCart'); });
  window.BtnLook = { css: css, apply: apply, PROPS: PROPS };
})();
