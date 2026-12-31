/* شاشة التحميل المخصصة: نفس الدالة ترسم المتجر ومعاينة الأدمن. بلا إعداد محفوظ تبقى الشاشة القديمة. */
(function () {
  'use strict';
  var CSS = '.spx{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:var(--bg)!important;color:var(--tx);overflow:hidden;position:relative;text-align:center}' +
    '#dsLoader.spx{position:fixed}.spx-logo{width:88px;height:88px;border-radius:26px;background:var(--pr);color:var(--bg);display:grid;place-items:center;font:900 36px sans-serif;overflow:hidden;z-index:1}.spx-logo img{width:100%;height:100%;object-fit:cover}' +
    '.spx .spx-logo.has-img{display:block!important;width:var(--lw,96px)!important;height:auto!important;min-height:0!important;background:transparent!important;border-radius:var(--lr,0)!important;box-shadow:none!important;overflow:hidden}.spx .spx-logo.has-img:before{display:none!important}.spx .spx-logo.has-img img{display:block;width:100%;height:auto;max-height:46vh;object-fit:contain}' +
    '.spx-pos-top{justify-content:flex-start!important;padding-top:12%}.spx-pos-bottom{justify-content:flex-end!important;padding-bottom:12%}' +
    '.spx-name{font-weight:900;font-size:20px;z-index:1}.spx-bar{width:160px;height:4px;border-radius:4px;background:color-mix(in srgb,var(--br) 20%,transparent);overflow:hidden;z-index:1}.spx-bar:after{content:"";display:block;height:100%;background:var(--br);animation:spxBar var(--ms) ease-out both}' +
    '.spx-deco{position:absolute;inset:0;pointer-events:none}.spx-deco i{position:absolute;display:none}' +
    '.spx-minimal .spx-logo,.spx-minimal .spx-bar{display:none}.spx-minimal .spx-name{font-size:30px;font-weight:300;letter-spacing:.04em}' +
    '.spx-reveal .spx-bar{display:none}.spx-reveal .spx-logo{border-radius:50%;width:110px;height:110px}' +
    '.spx-progress{justify-content:flex-end!important;padding-bottom:14%}.spx-progress .spx-bar{width:76%;height:6px}' +
    '.spx-gradient{background:linear-gradient(135deg,var(--bg),color-mix(in srgb,var(--mo) 45%,var(--bg)),var(--bg))!important;background-size:250% 250%!important;animation:spxGrad 3s ease infinite}' +
    '.spx-product .spx-logo{width:66px;height:112px;border-radius:18px;background:linear-gradient(to top,var(--pr) 60%,var(--mo) 60%);box-shadow:0 14px 0 -6px color-mix(in srgb,var(--mo) 30%,transparent)}.spx-product .spx-logo:before{content:"";position:absolute}' +
    '.spx-geometric .spx-logo{border-radius:14px}.spx-geometric .spx-deco i{display:block;width:150px;height:150px;border:2px solid var(--mo);top:calc(50% - 120px);left:calc(50% - 75px);animation:spxSpin 6s linear infinite}.spx-geometric .spx-deco i+i{animation-direction:reverse;opacity:.4}' +
    '.spx-app .spx-name,.spx-app .spx-bar{display:none}.spx-app .spx-logo{width:120px;height:120px;border-radius:32px;box-shadow:0 18px 40px color-mix(in srgb,var(--pr) 35%,transparent)}' +
    '.spx-pharmacy .spx-deco i{display:block;background:color-mix(in srgb,var(--mo) 22%,transparent);border-radius:8px;width:44px;height:130px;top:-30px;right:30px}.spx-pharmacy .spx-deco i+i{width:130px;height:44px;top:13px;right:-13px}.spx-pharmacy .spx-logo{border-radius:50% 50% 50% 8px}' +
    '.spx-a-fade .spx-logo{animation:spxFade .9s both}.spx-a-rise .spx-logo{animation:spxRise .9s both}.spx-a-zoom .spx-logo{animation:spxZoom .9s both}.spx-a-pulse .spx-logo{animation:spxPulse 1.4s ease-in-out infinite}' +
    '.spx-olive,.spx-arch,.spx-wave{background:color-mix(in srgb,var(--pr) 78%,#000)!important;color:#f1e9d8!important}.spx-olive .spx-logo:not(.has-img),.spx-arch .spx-logo:not(.has-img),.spx-wave .spx-logo:not(.has-img){background:transparent;border:1.5px solid #f1e9d8;color:#f1e9d8;border-radius:50%}.spx-olive .spx-name,.spx-arch .spx-name,.spx-wave .spx-name{font-size:30px;font-weight:500;animation:spxRise .9s .35s both}.spx-olive .spx-bar{position:absolute;bottom:9%;width:72%;height:3px;background:rgba(241,233,216,.22)}.spx-olive .spx-bar:after{background:#f1e9d8!important}.spx-olive .spx-deco i{display:block;width:90px;height:170px;bottom:14%;right:-10px;border:1px solid rgba(241,233,216,.18);border-radius:100% 0 100% 0;transform:rotate(14deg);animation:spxFade 1.6s .5s both}.spx-olive .spx-deco i+i{width:64px;height:120px;right:66px;bottom:12%;transform:rotate(-28deg)}.spx-olive .spx-name:after{content:"";display:block;width:34px;height:1px;background:currentColor;margin:14px auto 0}.spx-arch .spx-bar{width:120px;height:2px}.spx-arch .spx-bar:after{background:#f1e9d8!important}.spx-arch .spx-deco i:first-child{display:block;width:230px;height:340px;left:calc(50% - 115px);top:calc(50% - 190px);border:1px solid rgba(241,233,216,.55);border-radius:999px 999px 14px 14px;animation:spxRise 1.2s both}.spx-wave .spx-bar{width:46%;height:3px}.spx-wave .spx-bar:after{background:#f1e9d8!important}.spx-wave .spx-deco i:first-child{display:block;width:220%;height:60%;left:-60%;bottom:-38%;border-radius:45%;background:rgba(241,233,216,.14);animation:spxRise 1.4s both,spxSpin 14s linear infinite}' +
    '@keyframes spxBar{from{width:0}to{width:100%}}@keyframes spxGrad{50%{background-position:100% 100%}}@keyframes spxSpin{to{transform:rotate(360deg)}}@keyframes spxFade{from{opacity:0}}@keyframes spxRise{from{opacity:0;transform:translateY(24px)}}@keyframes spxZoom{from{opacity:0;transform:scale(.5)}}@keyframes spxPulse{50%{transform:scale(1.08)}}' +
    '@media(prefers-reduced-motion:reduce){.spx,.spx *{animation:none!important}}';
  function apply(el, c, opts) {
    if (!el || !c) return;
    var name = (opts && opts.name) || (window.__preloadedStoreSettings || {}).name || '';
    var logo = c.logo || (window.__preloadedStoreSettings || {}).logoUrl || '';
    if (!opts) window.__splashMs = c.style === 'off' ? 0 : c.ms;
    if (c.style === 'off') { el.style.display = 'none'; return; }
    if (!document.getElementById('spxCss')) { var s = document.createElement('style'); s.id = 'spxCss'; s.textContent = CSS; document.head.appendChild(s); }
    el.style.display = '';
    el.className = 'spx spx-' + c.style + ' spx-a-' + c.anim + ' spx-pos-' + (c.pos || 'center');
    var hasImg = /^https:\/\//.test(logo);
    var lw = c.logoW || (c.style === 'app' ? 120 : c.style === 'reveal' ? 110 : 96);
    var lr = { none: '0', soft: '18px', round: '50%' }[c.logoR] || (c.style === 'app' ? '28px' : '0');
    [['--bg', c.bg], ['--pr', c.primary], ['--mo', c.motion], ['--tx', c.text], ['--br', c.bar], ['--ms', (c.ms || 300) + 'ms'], ['--lw', lw + 'px'], ['--lr', lr]].forEach(function (v) { el.style.setProperty(v[0], v[1]); });
    el.innerHTML = '<div class="spx-deco"><i></i><i></i></div><div class="spx-logo"></div><div class="spx-name"></div><div class="spx-bar"></div>';
    el.querySelector('.spx-name').textContent = name;
    if (c.bgimg) { el.style.setProperty('background-image', 'linear-gradient(rgba(0,0,0,.45),rgba(0,0,0,.45)),url("' + String(c.bgimg).replace(/["\\]/g, '') + '")', 'important'); el.style.backgroundSize = 'cover'; el.style.backgroundPosition = 'center'; el.style.color = '#fff'; }
    [['tagline', 'margin-top:-8px;font-size:13px;letter-spacing:.06em;opacity:.85;z-index:1', '.spx-name'], ['footer', 'position:absolute;bottom:14%;inset-inline:24px;font-size:12px;opacity:.8;z-index:1', '.spx-bar']].forEach(function (f) {
      if (!c[f[0]]) return; var d = document.createElement('div'); d.className = 'spx-' + f[0]; d.style.cssText = f[1]; d.textContent = c[f[0]]; el.querySelector(f[2]).insertAdjacentElement('afterend', d);
    });
    var box = el.querySelector('.spx-logo');
    var letter = String(name).replace(/^صيدلية\s*(ال)?/, '').charAt(0);
    if (hasImg) {
      var im = document.createElement('img'); im.alt = ''; im.decoding = 'async'; im.draggable = false;
      // إن تعذّر تحميل الصورة نرجع للحرف الأول بدل مربع فارغ
      im.onerror = function () { box.className = 'spx-logo'; box.textContent = letter; };
      box.className = 'spx-logo has-img'; box.appendChild(im); im.src = logo;
    } else box.textContent = letter;
  }
  window.Splash = { apply: apply };
})();
