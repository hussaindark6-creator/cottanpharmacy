/* run-splash-tests.cjs — شاشة التحميل: المعيار (normalizeSplash) + العرض الفعلي بالمتصفح (نسبة الشعار، الشفافية، الموضع، سقوط الصورة) */
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib'), assert = require('assert');
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);
const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, 'look-registry.js'), 'utf8'), ctx);
const R = ctx.LookRegistry;
const norm = (s) => R.normalizeLook({ splash: s }).splash;

t('المعيار: قيم الشعار والموضع المسموحة فقط وحدود الحجم', () => {
  const a = norm({ style: 'app', logo: 'https://x.test/a.png', logoW: '128', logoR: 'round', pos: 'top' });
  assert.deepStrictEqual([a.logoW, a.logoR, a.pos, a.logo], [128, 'round', 'top', 'https://x.test/a.png']);
  const b = norm({ style: 'app', logoW: 9999, logoR: 'x', pos: 'left', logo: 'javascript:alert(1)' });
  assert.deepStrictEqual([b.logoW, b.logoR, b.pos, b.logo], [0, 'auto', 'center', '']);
  assert.strictEqual(norm({ logo: 'data:image/png;base64,AAAA' }).logo, '', 'data: مرفوض');
  assert.strictEqual(norm({ logo: 'http://x.test/a.png' }).logo, '', 'http مرفوض');
});
t('الووركر المولَّد يحوي نفس المعيار', () => {
  const w = fs.readFileSync(path.join(__dirname, 'worker.js'), 'utf8');
  assert(/o\.logoW = lw >= 40 && lw <= 240/.test(w) && /SPLASH_POS = \['center', 'top', 'bottom'\]/.test(w) && /SPLASH_LOGO_R/.test(w));
});

function png(w, h) { // PNG شفاف بالكامل عدا مستطيل أحمر وسطي
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; for (let x = 0; x < w; x++) { const i = y * (w * 4 + 1) + 1 + x * 4, on = x > 10 && x < w - 10 && y > 10 && y < h - 10; raw[i] = 220; raw[i + 1] = 20; raw[i + 2] = 20; raw[i + 3] = on ? 255 : 0; } }
  const crc = (b) => { let c, crcv = ~0; for (let n = 0; n < b.length; n++) { c = (crcv ^ b[n]) & 255; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; crcv = (crcv >>> 8) ^ c; } return ~crcv >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
(async () => {
  if (pw && fs.existsSync(pw.chromium.executablePath())) {
    const browser = await pw.chromium.launch();
    const open = async (cfg, ok = true) => {
      const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
      await page.route('https://logo.test/**', (r) => ok ? r.fulfill({ status: 200, contentType: 'image/png', body: png(300, 100) }) : r.fulfill({ status: 404, body: '' }));
      await page.setContent('<div id="s" style="width:390px;height:700px"></div>');
      await page.addScriptTag({ content: fs.readFileSync(path.join(__dirname, 'splash.js'), 'utf8') });
      await page.evaluate((c) => window.Splash.apply(document.getElementById('s'), c, { name: 'صيدلية الاختبار' }), cfg);
      await page.waitForTimeout(400); return page;
    };
    const base = { style: 'minimal', anim: 'none', bg: '#ffffff', primary: '#2f6b4f', motion: '#7fae93', text: '#1f2a24', bar: '#2f6b4f', ms: 0 };
    t('الشعار العريض يحافظ على نسبته (300×100) بلا قصّ وبلا خلفية ملوّنة، ويظهر حتى بتصميم «اسم هادئ»', async () => {
      const p = await open(Object.assign({}, base, { logo: 'https://logo.test/l.png', logoW: 128, logoR: 'auto', pos: 'center' }));
      const m = await p.evaluate(() => { const b = document.querySelector('.spx-logo'), i = b.querySelector('img'), r = i.getBoundingClientRect(); return { cls: b.className, disp: getComputedStyle(b).display, bg: getComputedStyle(b).backgroundColor, w: r.width, h: r.height, fit: getComputedStyle(i).objectFit }; });
      assert(/has-img/.test(m.cls) && m.disp === 'block'); assert.strictEqual(m.bg, 'rgba(0, 0, 0, 0)'); assert.strictEqual(m.fit, 'contain');
      assert(Math.abs(m.w / m.h - 3) < 0.08, 'النسبة ' + m.w / m.h); assert(Math.abs(m.w - 128) < 2); await p.close();
    });
    t('الموضع: أعلى/أسفل يغيّران مكان الشعار فعلاً', async () => {
      const y = async (pos) => { const p = await open(Object.assign({}, base, { logo: 'https://logo.test/l.png', pos })); const v = await p.evaluate(() => document.querySelector('.spx-logo').getBoundingClientRect().top); await p.close(); return v; };
      const [top, mid, bot] = [await y('top'), await y('center'), await y('bottom')]; assert(top < mid && mid < bot, [top, mid, bot].join(','));
    });
    t('تعذّر تحميل الصورة: يرجع للحرف الأول بدل مربع فارغ', async () => {
      const p = await open(Object.assign({}, base, { style: 'app', logo: 'https://logo.test/missing.png' }), false);
      const m = await p.evaluate(() => { const b = document.querySelector('.spx-logo'); return { cls: b.className, txt: b.textContent, img: !!b.querySelector('img') }; });
      assert(!/has-img/.test(m.cls) && m.txt.length === 1 && !m.img, JSON.stringify(m)); await p.close();
    });
    t('بدون شعار: الحرف الأول داخل المربع الملوّن كما كان', async () => {
      const p = await open(Object.assign({}, base, { style: 'app' })); const m = await p.evaluate(() => getComputedStyle(document.querySelector('.spx-logo')).backgroundColor); assert.notStrictEqual(m, 'rgba(0, 0, 0, 0)'); await p.close();
    });
    tests.push(['__close', async () => browser.close()]);
  } else console.log('(تخطّي اختبارات المتصفح: Playwright/Chromium غير متوفر)');
  for (const [n, f] of tests) { if (n === '__close') { await f(); continue; } try { await f(); pass++; console.log('PASS ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + (e && e.message)); } }
  console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
