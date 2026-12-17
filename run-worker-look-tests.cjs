// يحمي من ضياع حفظ شاشة التحميل والأزرار عند إعادة توليد worker.js
const w = require('fs').readFileSync('worker.js', 'utf8');
const a = w.indexOf('const DESIGN_LOOK_ALLOWED'), s = w.indexOf('function sanitizeLookInput'), e = w.indexOf('\n}', s) + 2;
const f = new Function(w.slice(a, e) + ';return sanitizeLookInput')();
const r = f({ splash: { style: 'app' }, btns: { all: { bg: '#112233', h: 48, fg: 'red' } }, btn_style: 'split', bundle_style: 'grid', dark_mode: 'toggle', dark: { bg: '#101010', ink: 'red' } });
const ok = r.splash && r.splash.style === 'app' && r.btns.all.bg === '#112233' && r.btns.all.h === 48 && !r.btns.all.fg && r.btn_style === 'split' && r.bundle_style === 'grid' && r.dark_mode === 'toggle' && r.dark.bg === '#101010' && !r.dark.ink;
console.log(ok ? 'PASS حفظ الشاشة والأزرار والبكجات' : 'FAIL ' + JSON.stringify(r)); process.exit(ok ? 0 : 1);
