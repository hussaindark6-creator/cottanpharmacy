// اختبارات المراحل 1-6: توافق البيانات القديمة، منقّيات الإعدادات الجديدة، وعدم عودة الميزات المحذوفة.
const fs = require('fs'), assert = require('assert');
require('./look-registry.js'); const R = globalThis.LookRegistry;
let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('PASS ' + name); } catch (e) { fail++; console.log('FAIL ' + name + '\n      ' + String(e.message).split('\n')[0]); } };

t('بيانات قديمة بلا الحقول الجديدة: لا splash ولا btns ولا dark، والخيارات الجديدة افتراضية', () => {
  const l = R.normalizeLook({ card: 'plain' });
  ['splash', 'btns', 'dark'].forEach(k => assert(!(k in l), k));
  assert.strictEqual(l.dark_mode, 'off'); assert.strictEqual(l.bundle_style, 'strip'); assert.strictEqual(l.btn_style, 'theme'); assert.strictEqual(l.btn_products, 'inherit');
});
t('شاشة التحميل: قيم خاطئة ترجع للافتراضي، والمدة 0..4000، والشعار https فقط', () => {
  const s = R.normalizeLook({ splash: { style: 'x', anim: 'y', bg: 'red', ms: 99999, logo: 'javascript:1' } }).splash;
  assert.strictEqual(s.style, 'minimal'); assert.strictEqual(s.anim, 'fade'); assert.strictEqual(s.bg, '#ffffff'); assert.strictEqual(s.ms, 1500); assert.strictEqual(s.logo, '');
  const g = R.normalizeLook({ splash: { style: 'app', ms: 0, logo: 'https://x.com/a.png' } }).splash; assert.strictEqual(g.ms, 0); assert.strictEqual(g.style, 'app'); assert(g.logo);
});
t('الأزرار: ألوان hex وقيم مقاسات من القائمة فقط، والفئات المجهولة تُهمل', () => {
  const b = R.normalizeLook({ btns: { all: { bg: '#112233', h: 48, r: 7, fg: 'red' }, evil: { bg: '#000000' } } }).btns;
  assert.deepStrictEqual(b, { all: { bg: '#112233', h: 48 } });
});
t('الوضع الليلي: قيمة خاطئة = معطّل، وألوان hex فقط', () => {
  assert.strictEqual(R.normalizeLook({ dark_mode: 'zzz' }).dark_mode, 'off');
  assert.deepStrictEqual(R.normalizeLook({ dark: { bg: '#101010', ink: 'x' } }).dark, { bg: '#101010' });
  assert.strictEqual(R.normalizeLook({ dark_mode: 'toggle' }).dark_mode, 'toggle');
});
t('الهيرو: وضع الشبكة موجود وقوالب الهاتف الأربعة', () => {
  assert(R.HERO_MODES.includes('mosaic'));
  const h = R.normalizeHeroDesign({ mode: 'mosaic', mtpl: 'swipe', tpl: 'free' }); assert.strictEqual(h.mtpl, 'swipe'); assert.strictEqual(h.tpl, 'free');
});
const shipped = fs.readdirSync('.').filter(f => /\.(js|html)$/.test(f) && !/^run-|^worker\.js$|^gen-/.test(f));
const all = shipped.map(f => [f, fs.readFileSync(f, 'utf8')]);
const banned = [['Shop.compare', 'مقارنة المنتجات'], ['sh-cmp', 'مقارنة المنتجات'], ['shTray', 'مقارنة المنتجات'], ['careFinder', 'المساعد الذكي'], ['cfSheet', 'المساعد الذكي'], ['smMenuCare', 'المساعد الذكي'], ['reorderMyOrder', 'إعادة الطلب'], ['reorderOneItem', 'إعادة الطلب'], ['whatsappOrderStatus', 'واتساب الطلبات'], ['printOrderThermal', 'الطباعة المكررة']];
banned.forEach(([k, why]) => t('لا أثر لـ ' + k + ' (' + why + ')', () => { const hit = all.filter(([f, s]) => s.includes(k)).map(x => x[0]); assert.deepStrictEqual(hit, []); }));
t('ما يجب أن يبقى: رابط التتبّع وإلغاء الطلب والبحث الذكي (وابنِ بكجك محذوفة نهائياً)', () => {
  const j = Object.fromEntries(all);
  assert(j['reorder.js'].includes('copyOrderTrackLink')); assert(j['storefront.js'].includes('cancelMyOrder')); assert(j['smart-search.js']); assert(!/Smart\.bundle|bundleBuilder|bbSheet/.test(j['smart.js']), 'ابنِ بكجك يجب ألا تعود');
});
t('ملف مخصص: admin-order-tools.js محذوف ولا يُحمَّل', () => {
  assert(!fs.existsSync('admin-order-tools.js')); assert(!fs.readFileSync('admin.html', 'utf8').includes('admin-order-tools'));
});
console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
