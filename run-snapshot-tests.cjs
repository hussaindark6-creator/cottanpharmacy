const s = require('fs').readFileSync('script.js', 'utf8');
const cut = (a, b) => s.slice(s.indexOf(a), s.indexOf(b, s.indexOf(a)));
const code = cut('function applyStorefrontSnapshot', '// 🔐');
(async () => {
  const store = {}, seen = [];
  let online = true;
  const env = { localStorage: { getItem: k => store[k] || null, setItem: (k, v) => { store[k] = v; } }, getStorageKey: k => k,
    fetch: async () => { if (!online) throw new Error('offline'); return { ok: true, json: async () => ({ pharmacy: { name: 'x' }, design: { v: 2 } }) }; },
    WORKER_API_BASE: '', currentPharmacyId: 'p', window: { DSV2: { setDesign: d => seen.push(d) } }, console: { warn() {} },
    applyPharmacyDocData() {}, applyCategoriesData() {}, applyBundlesData() {}, applyNotificationsData() {} };
  const f = new Function(...Object.keys(env), code + ';return { load: loadStorefrontSnapshot, cached: applyCachedStorefrontSnapshot };')(...Object.values(env));
  const ok = (n, v) => { if (!v) { console.log('FAIL ' + n); process.exit(1); } console.log('ok ' + n); };
  ok('بلا لقطة محفوظة', f.cached() === false);
  ok('تحميل ناجح', await f.load());
  online = false;
  ok('فشل الشبكة', (await f.load()) === false);
  ok('اللقطة المحفوظة تعيد التصميم', f.cached() === true && seen.length === 2 && seen[1].v === 2);
})();
