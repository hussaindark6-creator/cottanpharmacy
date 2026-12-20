/* run-palette-tests.cjs — مكتبة اللوحات: جودة البيانات، تباين كل لوحة على قيم المحرك الفعلية، وتطبيقها على المتجر الحقيقي */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert'), vm = require('vm');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);
const c = {}; vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(__dirname, 'palettes.js'), 'utf8'), c); const P = c.Palettes;
const HEX = /^#[0-9A-F]{6}$/i;
t('المكتبة: 40 لوحة فأكثر، معرّفات وأسماء فريدة، ألوان صحيحة، بلا تكرار فعلي', () => {
  assert(P.list.length >= 40, 'العدد ' + P.list.length);
  assert.strictEqual(new Set(P.list.map((x) => x.id)).size, P.list.length); assert.strictEqual(new Set(P.list.map((x) => x.name)).size, P.list.length);
  P.list.forEach((x) => ['p', 's', 'bg', 'card', 'text'].forEach((k) => assert(HEX.test(x[k]), x.id + '.' + k)));
  assert.strictEqual(new Set(P.list.map((x) => [x.p, x.s, x.bg, x.card, x.text].join())).size, P.list.length);
});
t('التغطية: كل مجموعة ≥5 لوحات والداكنة ≥8، وفاتحة وداكنة معاً', () => {
  Object.keys(P.groups).forEach((g) => assert(P.list.filter((x) => x.group === g).length >= (g === 'dark' ? 8 : 5), g));
  assert(P.list.some((x) => x.dark) && P.list.some((x) => !x.dark)); P.list.forEach((x) => assert.strictEqual(x.dark, x.group === 'dark', x.id + ' تصنيف داكن/فاتح'));
});
t('التباين: لا لوحة تفشل في أي فحص (نص/خلفية، نص/بطاقة، زر، أساسي، ثانوي)', () => { const bad = P.list.map((x) => [x.id, P.check(x)]).filter((r) => r[1].length); assert.strictEqual(JSON.stringify(bad), '[]'); });
t('ربط الأدمن: الملف محمّل قبل admin-page.js، والتطبيق يضبط الألوان الخمسة', () => {
  const h = fs.readFileSync(path.join(__dirname, 'admin.html'), 'utf8'), a = fs.readFileSync(path.join(__dirname, 'admin-page.js'), 'utf8');
  assert(h.indexOf('palettes.js') > -1 && h.indexOf('palettes.js') < h.indexOf('src="admin-page.js"')); assert(/id="paletteFilters"/.test(h) && /id="palettePresetGrid"/.test(h));
  const fn = a.slice(a.indexOf('function applyPalettePreset'), a.indexOf('function loadThemeColorInputs')); ['adminPrimaryColorPicker', "'sec'", "'bg'", "'card'", "'text'"].forEach((k) => assert(fn.includes(k), 'لا يضبط ' + k));
  assert(/palettes\.js/.test(fs.readFileSync(path.join(__dirname, 'vite.config.js'), 'utf8')));
});
const ROOT = __dirname, MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = [path.join(ROOT, u), path.join(ROOT, 'public', u)].find((q) => q.startsWith(ROOT) && fs.existsSync(q) && fs.statSync(q).isFile()); if (!f) { res.writeHead(404); return res.end('nf'); } let b = fs.readFileSync(f); if (path.basename(f) === 'app-config.js') b = Buffer.from(b.toString('utf8').replace('SPLASH_MIN_MS: 3500', 'SPLASH_MIN_MS: 0')); res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); });
const FB = "(function(){var a=new Proxy({},{get:function(t,k){if(k==='currentUser')return null;if(k==='onAuthStateChanged')return function(cb){setTimeout(function(){cb(null)},0);return function(){}};return function(){return Promise.resolve({user:null})}}});window.firebase={initializeApp:function(){},auth:Object.assign(function(){return a},{GoogleAuthProvider:function(){}}),apps:[]};})();";
(async () => {
  if (!pw || !fs.existsSync(pw.chromium.executablePath())) console.log('(تخطّي اختبارات المتصفح: Playwright/Chromium غير متوفر)');
  else {
    await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
    const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
    t('المحرك الفعلي: كل لوحة تنتج رموزاً مقروءة (نص/خلفية، نص/بطاقة، نص الزر، اسم المنتج) ويُطبَّق لونها على الصفحة', async () => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, locale: 'ar' }), page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
      await page.route('https://www.gstatic.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FB }));
      await page.route(/\/api\//, (r) => { const u = r.request().url(), j = (x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) }); if (/api\/storefront/.test(u)) return j({ pharmacy: { name: 'صيدلية', primaryColor: '#445566' }, categories: [] }); if (/api\/catalog/.test(u)) return j([]); return j({}); });
      await page.goto(base + '/index.html?pharmacy=cottanpharmacy'); await page.waitForFunction(() => typeof computeThemeTokens === 'function' && document.documentElement.classList.contains('ds-ready'), null, { timeout: 15000 });
      const res = await page.evaluate((list) => {
        const rl = (h) => { const c = [1, 3, 5].map((i) => parseInt(h.substr(i, 2), 16) / 255).map((v) => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)); return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; };
        const cr = (a, b) => { const x = rl(a), y = rl(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
        const bad = [];
        list.forEach((x) => {
          const v = computeThemeTokens({ primaryColor: x.p, secondaryColor: x.s, pageBgColor: x.bg, cardColor: x.card, textColor: x.text });
          const f = (n, a, b, m) => { if (cr(a, b) < m) bad.push(x.id + ' ' + n + ' ' + cr(a, b).toFixed(2)); };
          f('ink/paper', v['--ink'], v['--paper'], 4.5); f('ink/card', v['--ink'], v['--card'], 4.5); f('on-accent/primary', v['--on-accent'], x.p, 4.5); f('on-accent-2/secondary', v['--on-accent-2'], v['--accent-2'], 4.5); f('name/card', v['--name-color'], v['--card'], 4.5);
          f('soft/card', v['--text-soft'], v['--card'], 3);
        });
        const x = list.find((q) => q.dark), l = list.find((q) => !q.dark); const got = [];
        [l, x].forEach((q) => { applyThemeColors({ primaryColor: q.p, secondaryColor: q.s, pageBgColor: q.bg, cardColor: q.card, textColor: q.text }); got.push([getComputedStyle(document.documentElement).getPropertyValue('--paper').trim().toLowerCase(), q.bg.toLowerCase()]); });
        return { bad, got };
      }, P.list);
      assert.strictEqual(JSON.stringify(res.bad), '[]'); res.got.forEach((g) => assert.strictEqual(g[0], g[1])); assert.deepStrictEqual(errors, []); await ctx.close();
    });
    tests.push(['__close', async () => { await browser.close(); server.close(); }]);
  }
  for (const [n, f] of tests) { if (n === '__close') { await f(); continue; } try { await f(); pass++; console.log('PASS ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + (e && e.message)); } }
  console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
