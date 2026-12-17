/* mx-studio.js — Animation & Interactions: يقرأ data-lk-mx-* على <html> (من look-registry) ويحرّك عناصر المتجر. */
(function () {
  if (typeof document === 'undefined') return;
  var T = { sections: '.section,.ds-block', cards: '.product-card,.dnc,.modern-cat-card', banners: '.hero-wrap,.double-banner-card,.qutn-hybrid-banner',
    buttons: '.hero-cta-btn,.double-banner-btn,.ds-btn,.product-card button,.dnc-btn' };
  var IN = { fade: 'opacity:0', up: 'opacity:0;translate:0 24px', down: 'opacity:0;translate:0 -24px', slide: 'opacity:0;translate:40px 0',
    scale: 'opacity:0;scale:.92', zoom: 'opacity:0;scale:1.12', blur: 'opacity:0;filter:blur(10px)', stagger: 'opacity:0;translate:0 18px' };
  var HOVER = { smooth: 'translate:0 -2px', lift: 'translate:0 -6px;box-shadow:0 12px 26px rgba(0,0,0,.12)', scale: 'scale:1.04', glow: 'box-shadow:0 0 0 4px rgba(22,163,74,.25)' };
  var SPEED = { fast: '.25s', normal: '.5s', slow: '.9s' }, DELAY = { none: '0s', short: '.15s', long: '.4s' };
  var css = '';
  Object.keys(IN).forEach(function (k) { css += '@keyframes mx-' + k + '{from{' + IN[k] + '}}'; });
  Object.keys(T).forEach(function (t) {
    var S = ':is(' + T[t] + ')';
    function h(key, v) { return 'html[data-lk-mx-' + t + '-' + key + '="' + v + '"]:not([data-lk-motion=off]):not([data-mo-off]) ' + S; }
    Object.keys(IN).forEach(function (k) { css += h('in', k) + '{animation:mx-' + k + ' var(--mx-s,.5s) ease var(--mx-d,0s) backwards}'; });
    Object.keys(SPEED).forEach(function (k) { css += h('speed', k) + '{--mx-s:' + SPEED[k] + ';transition:translate ' + SPEED[k] + ',scale ' + SPEED[k] + ',box-shadow ' + SPEED[k] + '}'; });
    Object.keys(DELAY).forEach(function (k) { css += h('delay', k) + '{--mx-d:' + DELAY[k] + '}'; });
    for (var i = 2; i <= 8; i++) css += h('in', 'stagger') + ':nth-child(' + i + '){animation-delay:calc(var(--mx-d,0s) + ' + (i - 1) * 70 + 'ms)}';
    css += '@supports (animation-timeline:view()){' + h('when', 'scroll') + '{animation-timeline:view();animation-range:entry 0% entry 80%}}';
    css += '@media (hover:hover){';
    Object.keys(HOVER).forEach(function (k) { css += h('hover', k) + ':hover{' + HOVER[k] + '}'; });
    css += '}' + h('press', 'press') + ':active{scale:.95}' + h('press', 'bounce') + ':active{scale:.9}';
    [['desktop', '(max-width:768px)'], ['mobile', '(min-width:769px)']].forEach(function (d) {
      css += '@media ' + d[1] + '{html[data-lk-mx-' + t + '-dev="' + d[0] + '"] ' + S + '{animation:none!important;translate:none!important;scale:none!important}}';
    });
  });
  var st = document.createElement('style'); st.id = 'mx-studio-css';
  st.textContent = '@media (prefers-reduced-motion:no-preference){' + css + '}';
  document.head.appendChild(st);
  // زر «إعادة الحركة» في المعاينة
  window.addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'mx-replay' || !document.getAnimations) return;
    document.getAnimations().forEach(function (a) { if (/^mx-/.test(a.animationName || '')) { a.cancel(); a.play(); } });
  });
})();
