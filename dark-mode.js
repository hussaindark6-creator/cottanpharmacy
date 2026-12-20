/* dark-mode.js — الوضع الليلي للمتجر
   العقد (يتوافق مع بقية المشروع):
   • script.js يستدعي DarkMode.apply(look) بعد تحميل تصميم المتجر؛ look.dark_mode = off | toggle | default، و look.dark = { bg, card, ink } اختيارية.
   • الحالة على <html data-theme="light|dark"> و data-lk-dark-mode="<الوضع>"؛ قواعد style.css (html[data-theme="dark"] …) و.dm-toggle تعتمد عليهما.
   • خيار الزبون يُحفظ محلياً (localStorage) ويُقدَّم على الافتراضي؛ بدون ذلك يتبع «ليلي افتراضياً» الإعداد فقط.
   • عند off: لا زر ولا أثر، ويعود المتجر للفاتح. ملف المدير (admin.html) يحمّله لكنه لا يستدعي apply فلا يتأثر. */
(function () {
  'use strict';
  var KEY = 'qotn_dm_pref', STYLE_ID = 'dmStyle', BTN_ID = 'dmToggle';
  var root = document.documentElement;
  var HEX = /^#[0-9a-fA-F]{6}$/;
  var cur = { mode: 'off', dark: {} };

  function load() { try { var v = localStorage.getItem(KEY); return v === 'dark' || v === 'light' ? v : ''; } catch (e) { return ''; } }
  function save(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* التخزين غير متاح: يبقى للجلسة فقط */ } }

  // خلط لونين (للأسطح المشتقة من لون الخلفية الليلية المخصّص)
  function mix(a, b, t) {
    var p = function (h) { return [1, 3, 5].map(function (i) { return parseInt(h.substr(i, 2), 16); }); };
    var x = p(a), y = p(b);
    return '#' + x.map(function (c, i) { var v = Math.round(c + (y[i] - c) * t).toString(16); return v.length < 2 ? '0' + v : v; }).join('');
  }

  // !important لأن script.js يضع متغيرات الثيم inline على <html> وهي ستغلب أي قاعدة عادية
  function css() {
    var d = cur.dark, bg = HEX.test(d.bg) ? d.bg : '#0f1315';
    var card = HEX.test(d.card) ? d.card : mix(bg, '#ffffff', 0.06);
    var ink = HEX.test(d.ink) ? d.ink : '#e8ecef';
    var surface = mix(card, '#ffffff', 0.04), hover = mix(card, '#ffffff', 0.09), line = mix(card, '#ffffff', 0.14);
    var v = { '--paper': bg, '--card': card, '--surface': surface, '--surface-hover': hover, '--line': line, '--ink': ink, '--text': ink, '--name-color': ink, '--text-soft': mix(ink, bg, 0.38), '--media': surface, '--img-bg': surface, '--shadow-soft': '0 4px 20px rgba(0,0,0,.45)', '--shadow-hover': '0 10px 26px rgba(0,0,0,.55)' };
    var out = 'html[data-theme="dark"]{color-scheme:dark;' + Object.keys(v).map(function (k) { return k + ':' + v[k] + '!important'; }).join(';') + '}';
    return out;
  }

  function paintStyle() {
    var s = document.getElementById(STYLE_ID);
    if (cur.mode === 'off') { if (s) s.remove(); return; }
    if (!s) { s = document.createElement('style'); s.id = STYLE_ID; (document.head || root).appendChild(s); }
    s.textContent = css();
  }

  function setTheme(t) {
    root.setAttribute('data-theme', t);
    var b = document.getElementById(BTN_ID);
    if (b) { b.textContent = t === 'dark' ? '☀️' : '🌙'; b.setAttribute('aria-pressed', t === 'dark' ? 'true' : 'false'); b.setAttribute('aria-label', t === 'dark' ? 'التبديل إلى الوضع الفاتح' : 'التبديل إلى الوضع الليلي'); }
    var m = document.querySelector('meta[name="theme-color"]');
    if (m) { if (!m.__dmOrig) m.__dmOrig = m.getAttribute('content') || ''; m.setAttribute('content', t === 'dark' ? (HEX.test(cur.dark.bg) ? cur.dark.bg : '#0f1315') : m.__dmOrig); }
  }

  function ensureButton() {
    var b = document.getElementById(BTN_ID);
    if (cur.mode === 'off') { if (b) b.remove(); return; }
    if (b) return;
    var mount = function () {
      if (document.getElementById(BTN_ID) || !document.body) return;
      b = document.createElement('button'); b.type = 'button'; b.id = BTN_ID; b.className = 'dm-toggle';
      b.addEventListener('click', function () { var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark'; save(next); setTheme(next); });
      document.body.appendChild(b); setTheme(root.getAttribute('data-theme') || 'light');
    };
    if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount, { once: true });
  }

  function apply(look) {
    look = look || {};
    var mode = look.dark_mode === 'toggle' || look.dark_mode === 'default' ? look.dark_mode : 'off';
    cur = { mode: mode, dark: look.dark && typeof look.dark === 'object' ? look.dark : {} };
    root.setAttribute('data-lk-dark-mode', mode);
    paintStyle(); ensureButton();
    if (mode === 'off') { setTheme('light'); return; }
    setTheme(load() || (mode === 'default' ? 'dark' : 'light'));
  }

  window.DarkMode = { apply: apply, set: function (t) { if (cur.mode === 'off') return; t = t === 'dark' ? 'dark' : 'light'; save(t); setTheme(t); }, get: function () { return root.getAttribute('data-theme') || 'light'; } };
})();
