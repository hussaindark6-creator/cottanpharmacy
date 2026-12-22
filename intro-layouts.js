/* intro-layouts.js — تخطيطات قسم «تعريف الصيدلية» (كتلة story بالرئيسية): سجلّ + مولّد CSS (intro-layouts.css عبر gen-intro-layouts.cjs).
   DOM واحد موحّد يرسمه design-system.js (.dsx-media / .dsx-body / .dsx-cards / .dsx-items) وكل تخطيط يرتّبه ويُظهر أجزاءه فعلاً:
   data-ds-style (كمبيوتر ≥768) · data-ds-style-m (جوال <768) · data-align · data-bg · data-space. */
(function (root) {
  'use strict';
  var LIST = [
    ['side', 'صورة بجانب النص', 'صورة ونص بعمودين'],
    ['center', 'بالمنتصف', 'صورة ونص متوسّطان'],
    ['intro', 'صورة بمقدمة قصيرة', 'صورة كاملة والنص فوقها'],
    ['mission', 'الرسالة والرؤية', 'نص وبطاقتا رسالة ورؤية'],
    ['services', 'خدماتنا ومميزاتنا', 'شبكة مميزات بعنوان ووصف'],
    ['stats', 'أرقام وإحصاءات', 'أرقام كبيرة بتسميات'],
    ['gallery', 'معرض صور تحريري', 'ثلاث صور بجانب النص'],
    ['compact', 'مقدمة مضغوطة', 'سطر واحد برابط']
  ];
  var IDS = LIST.map(function (x) { return x[0]; });
  var IMG = ' .dsx-media img', B = ' .dsx-body', C = ' .dsx-cards', I = ' .dsx-items', IT = ' .dsx-it';
  function rules(id, dv, S) {
    var M = dv === 'm';
    switch (id) {
      case 'side': return S + '{grid-template-columns:' + (M ? '1fr' : '1fr 1.2fr') + ';align-items:center}' + S + IMG + '{width:100%;max-height:' + (M ? '240px' : '340px') + ';object-fit:cover;border-radius:var(--lk-r-media,18px);display:block}';
      case 'center': return S + '{grid-template-columns:1fr;text-align:center;justify-items:center}' + S + IMG + '{width:min(100%,520px);max-height:240px;object-fit:cover;border-radius:var(--lk-r-media,18px);display:block}' + S + B + '{max-width:640px}';
      case 'intro': return S + '{position:relative;padding:0;overflow:hidden;min-height:' + (M ? '300px' : '360px') + ';align-content:end;border:0;color:#fff}' + S + ' .dsx-media{position:absolute;inset:0}' + S + IMG + '{width:100%;height:100%;object-fit:cover;display:block}' + S + '::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,transparent 25%,rgba(0,0,0,.74))}' + S + B + '{position:relative;z-index:2;padding:' + (M ? '18px' : '28px 32px') + ';max-width:640px}' + S + ' h2,' + S + ' p{color:#fff!important}' + S + ' .dsx-txt{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}';
      case 'mission': return S + '{grid-template-columns:' + (M ? '1fr' : '1.1fr 1fr') + ';align-items:center}' + S + ' .dsx-media{display:none}' + S + C + '{display:grid;gap:10px}' + S + ' .dsx-card{padding:14px 16px;border-radius:16px;background:color-mix(in srgb,var(--accent) 9%,var(--card,#fff));border:1px solid color-mix(in srgb,var(--accent) 22%,var(--line))}' + S + ' .dsx-card b{display:block;margin-bottom:4px;color:var(--accent);font-size:13px}' + S + ' .dsx-card p{margin:0;font-size:13px;line-height:1.85}';
      case 'services': return S + '{grid-template-columns:1fr}' + S + ' .dsx-media{display:none}' + S + I + '{display:grid;grid-template-columns:repeat(' + (M ? 2 : 4) + ',minmax(0,1fr));gap:10px}' + S + IT + '{padding:14px;border-radius:16px;border:1px solid var(--line);background:var(--card,#fff);display:flex;flex-direction:column;gap:4px}' + S + IT + ' b{font-size:13.5px}' + S + IT + ' b::before{content:"✓";display:inline-grid;place-items:center;width:20px;height:20px;margin-inline-end:6px;border-radius:50%;background:var(--accent);color:var(--on-accent,#fff);font-size:11px}' + S + IT + ' span{font-size:12px;color:var(--text-soft);line-height:1.7}';
      case 'stats': return S + '{grid-template-columns:1fr;text-align:center}' + S + ' .dsx-media{display:none}' + S + I + '{display:grid;grid-template-columns:repeat(' + (M ? 2 : 4) + ',minmax(0,1fr));gap:12px;justify-items:center}' + S + IT + '{display:flex;flex-direction:column;gap:2px;padding:10px 6px}' + S + IT + ' b{font-size:' + (M ? '1.9em' : '2.4em') + ';font-weight:900;color:var(--accent);line-height:1.1;overflow-wrap:anywhere}' + S + IT + ' span{font-size:12px;color:var(--text-soft)}';
      case 'gallery': return S + '{grid-template-columns:' + (M ? '1fr' : '1.1fr 1fr') + ';align-items:center}' + S + ' .dsx-media{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:' + (M ? '120px' : '160px') + ';gap:8px}' + S + IMG + '{width:100%;height:100%;object-fit:cover;border-radius:var(--lk-r-media,16px);display:block}' + S + IMG + ':first-child{grid-row:span 2}' + S + ' .dsx-media[data-n="1"]{grid-template-columns:1fr}' + S + ' .dsx-media[data-n="1"] img{grid-row:span 2}' + S + ' .dsx-media[data-n="2"] img{grid-row:span 2}';
      case 'compact': return S + '{grid-template-columns:' + (M ? 'auto 1fr' : 'auto 1fr') + ';align-items:center;gap:12px;padding:12px 14px}' + S + IMG + '{width:64px;height:64px;object-fit:cover;border-radius:14px;display:block}' + S + IMG + ':not(:first-child){display:none}' + S + ' h2{font-size:15px;margin:0 0 2px}' + S + ' .dsx-txt{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;font-size:12.5px}' + S + ' .dsx-btn{margin-top:6px}';
    }
    return '';
  }
  var BASE = '.ds-story{display:grid;gap:14px;margin:var(--sp-m,14px) 0;padding:var(--sp-p,16px);background:var(--card,#fff);border:1px solid var(--line);border-radius:var(--lk-r-card,22px);align-items:center}' +
    '.ds-story .dsx-cards,.ds-story .dsx-items{display:none}.ds-story .dsx-media img{display:block}.ds-story h2{margin:0 0 8px;font-size:17px;font-weight:900;color:var(--ink)}.ds-story p{margin:0;font-size:13.5px;line-height:1.95;color:var(--text-soft);white-space:pre-line}.ds-story .dsx-sub{font-weight:700;color:var(--ink);margin-bottom:6px}' +
    '.ds-story .dsx-btn{margin-top:12px;border:0;border-radius:999px;padding:9px 18px;background:var(--accent);color:var(--on-accent,#fff);font:inherit;font-weight:800;font-size:13px;cursor:pointer}' +
    '.ds-story[data-space="s"]{--sp-m:8px;--sp-p:12px}.ds-story[data-space="l"]{--sp-m:24px;--sp-p:26px}' +
    '.ds-story[data-bg="soft"]{background:color-mix(in srgb,var(--accent) 8%,var(--paper,#fff));border-color:transparent}.ds-story[data-bg="accent"]{background:var(--accent);border-color:transparent}.ds-story[data-bg="accent"] h2,.ds-story[data-bg="accent"] p,.ds-story[data-bg="accent"] .dsx-it b,.ds-story[data-bg="accent"] .dsx-it span{color:var(--on-accent,#fff)}.ds-story[data-bg="accent"] .dsx-btn{background:var(--on-accent,#fff);color:var(--accent)}.ds-story[data-bg="none"]{background:transparent;border-color:transparent;padding-inline:0}' +
    '.ds-story[data-align="start"]{text-align:start}.ds-story[data-align="center"]{text-align:center}.ds-story[data-align="end"]{text-align:end}.ds-story[data-align="center"] .dsx-body{margin-inline:auto}.ds-story[data-align="end"] .dsx-body{margin-inline-start:auto}';
  function css() {
    var out = '/* مولَّد آلياً من intro-layouts.js بواسطة gen-intro-layouts.cjs — لا تعدّليه يدوياً */\n' + BASE + '\n';
    [['d', '(min-width:768px)'], ['m', '(max-width:767px)']].forEach(function (D) {
      var body = '';
      LIST.forEach(function (l) { body += rules(l[0], D[0], D[0] === 'd' ? '.ds-story[data-ds-style="' + l[0] + '"]' : '.ds-story[data-ds-style-m="' + l[0] + '"]'); });
      out += '@media ' + D[1] + '{\n' + body + '\n}\n';
    });
    return out;
  }
  root.IntroLayouts = { LIST: LIST, IDS: IDS, css: css };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.IntroLayouts;
})(typeof window !== 'undefined' ? window : globalThis);
