/* run-cardlib-tests.cjs — مكتبة تصاميم البطاقات: كل تصميم يُرسم ببيانات قاسية (اسم طويل، سعر 10 خانات، خصم، نافد، بلا صورة)
   بثلاثة عروض: لا فيض خارج البطاقة، لا تداخل بين العناصر، الزر ظاهر وداخل البطاقة، ولا تمرير أفقي. + خاصية الحدّ الجديدة تعمل فعلاً. */
const http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
let pw; try { pw = require(process.env.PLAYWRIGHT_PATH || 'playwright'); } catch (e) { try { pw = require('/opt/npm-tools/node_modules/playwright'); } catch (e2) { pw = null; } }
if (!pw || !fs.existsSync(pw.chromium.executablePath())) { console.log('(تخطّي: Playwright/Chromium غير متوفر)\n\nالنتيجة: 0 نجح | 0 فشل'); process.exit(0); }
const ROOT = __dirname, MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => { const u = decodeURIComponent(req.url.split('?')[0]); const f = [path.join(ROOT, u), path.join(ROOT, 'public', u)].find((q) => q.startsWith(ROOT) && fs.existsSync(q) && fs.statSync(q).isFile()); if (!f) { res.writeHead(404); return res.end('nf'); } let b = fs.readFileSync(f); if (path.basename(f) === 'app-config.js') b = Buffer.from(b.toString('utf8').replace('SPLASH_MIN_MS: 3500', 'SPLASH_MIN_MS: 0')); res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); res.end(b); });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const FB = "(function(){var a=new Proxy({},{get:function(t,k){if(k==='currentUser')return null;if(k==='onAuthStateChanged')return function(cb){setTimeout(function(){cb(null)},0);return function(){}};return function(){return Promise.resolve({user:null})}}});window.firebase={initializeApp:function(){},auth:Object.assign(function(){return a},{GoogleAuthProvider:function(){}}),apps:[]};})();";
let pass = 0, fail = 0; const tests = []; const t = (n, f) => tests.push([n, f]);
(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r)); const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await pw.chromium.launch({ args: ['--no-sandbox'] });
  async function open(width) {
    const ctx = await browser.newContext({ viewport: { width, height: 900 }, locale: 'ar' }), page = await ctx.newPage(), errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.route('https://www.gstatic.com/**', (r) => r.fulfill({ contentType: 'text/javascript', body: FB })); await page.route('https://img.test/**', (r) => r.fulfill({ contentType: 'image/png', body: PNG }));
    await page.route(/\/api\//, (r) => { const u = r.request().url(), j = (x) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(x) }); if (/api\/storefront/.test(u)) return j({ pharmacy: { name: 'صيدلية', primaryColor: '#445566' }, categories: [] }); if (/api\/catalog/.test(u)) return j([]); return j({}); });
    await page.goto(base + '/index.html?pharmacy=cottanpharmacy'); await page.waitForFunction(() => window.DesignCards && document.documentElement.classList.contains('ds-ready'), null, { timeout: 15000 });
    await page.addStyleTag({ content: '#welcomeOfferModal{display:none!important}' }); return { ctx, page, errors };
  }
  const LAYOUTS = (() => { const vm = require('vm'), c = {}; vm.createContext(c); vm.runInContext(fs.readFileSync(path.join(ROOT, 'look-registry.js'), 'utf8'), c); vm.runInContext(fs.readFileSync(path.join(ROOT, 'design-schema.js'), 'utf8'), c); return Object.keys(c.DesignSchema.CARD_LAYOUTS); })();
  const NEW = ['overlay-info', 'line-price', 'catalog-plain', 'ticket-dotted', 'price-focus'];
  t('المكتبة: 21 تصميم بطاقة على الأقل والخمسة الجديدة موجودة', () => { assert(LAYOUTS.length >= 21, 'العدد ' + LAYOUTS.length); NEW.forEach((n) => assert(LAYOUTS.includes(n), n)); });
  for (const w of [360, 1280]) t('كل تصاميم البطاقات عند ' + w + 'px ببيانات قاسية: بلا فيض ولا تداخل ولا تمرير أفقي والزر داخل البطاقة', async () => {
    const s = await open(w);
    const res = await s.page.evaluate((layouts) => {
      const LONG = 'كريم مرطب مكثف للوجه والجسم بخلاصة الألوفيرا وفيتامين E للبشرة الجافة والحساسة جداً 500 مل عبوة اقتصادية';
      const vms = [
        { id: 'a', name: LONG, brand: 'Cetaphil Gentle Skin Cleanser Extra Long Brand', desc: LONG + ' ' + LONG, size: '500 مل', price: '1,234,567,890 د.ع', oldPrice: '2,234,567,890 د.ع', discount: 45, badge: 'الأكثر مبيعاً', inStock: true, low: 3, rating: 4.5, reviews: 120, img: 'https://img.test/a.png' },
        { id: 'b', name: 'ق', price: '1 د.ع', inStock: false, img: '' },
        { id: 'c', name: 'Panadol Extra Advance 500mg 24 Tablets Strip Pack', price: '12,000 د.ع', oldPrice: '15,000 د.ع', discount: 20, inStock: true, img: 'https://img.test/c.png' }];
      const out = []; const DC = window.DesignCards.create(window.DesignSchema, {});
      layouts.forEach((lay) => {
        const card = { id: 'k1', name: 'x', layout: lay, p: {}, comps: window.DesignSchema.CARD_LAYOUTS[lay].comps.map((c) => ({ c, on: true, p: {} })) };
        const css = DC.css({ cards: [card] }), r = DC.renderList(card, vms, {});
        const host = document.createElement('div'); host.style.cssText = 'width:' + (innerWidth - 24) + 'px;margin:0 auto;position:relative'; host.innerHTML = '<style>' + css + '</style><div class="' + r.cls + '" style="' + r.style + '">' + r.html + '</div>'; document.body.appendChild(host);
        const g = host.lastElementChild, cards = [...g.querySelectorAll(':scope > .dnc')], issues = [], gr = g.getBoundingClientRect();
        cards.forEach((c, i) => { const cr = c.getBoundingClientRect(); if ((cr.right > gr.right + 2 || cr.left < gr.left - 2) && getComputedStyle(g).overflowX === 'visible') issues.push('بطاقة ' + i + ' خارج الحاوية'); // الأشرطة الأفقية تتجاوز حاويتها عمداً
          c.querySelectorAll('button,.dnc-price,.dnc-name,.dnc-img').forEach((e) => { const er = e.getBoundingClientRect(); if (er.width && (er.right > cr.right + 2 || er.left < cr.left - 2 || er.bottom > cr.bottom + 2 || er.top < cr.top - 2)) issues.push('عنصر ' + e.className + ' خارج بطاقة ' + i); });
          if (c.scrollWidth > c.clientWidth + 2) issues.push('فيض أفقي ببطاقة ' + i);
          const btn = c.querySelector('.dnc-btn'); if (btn) { const br = btn.getBoundingClientRect(); if (br.width < 20 || br.height < 20) issues.push('زر صغير/مخفي ببطاقة ' + i + ' [' + Math.round(br.width) + 'x' + Math.round(br.height) + ' ' + btn.className + ' op=' + getComputedStyle(btn).opacity + ']'); } else if (card.comps.some((x) => x.c === 'addToCart')) issues.push('لا زر ببطاقة ' + i);
          for (let j = i + 1; j < cards.length; j++) { const a = cr, b = cards[j].getBoundingClientRect(); if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3) issues.push('تداخل ' + i + '/' + j); } });
        const pageOver = document.documentElement.scrollWidth - innerWidth; if (pageOver > 1) issues.push('تمرير أفقي للصفحة ' + pageOver);
        out.push([lay, cards.length, issues]); host.remove();
      });
      return out;
    }, LAYOUTS);
    const bad = res.filter((r) => r[2].length || r[1] !== 3).map((r) => r[0] + ': ' + (r[1] !== 3 ? 'عدد البطاقات ' + r[1] : r[2].slice(0, 3).join(' | ')));
    assert.strictEqual(bad.join('\n'), '', 'تصاميم بها مشاكل'); assert.deepStrictEqual(s.errors, []); await s.ctx.close();
  });
  t('خاصية «الحد» تعمل فعلاً: none/thin/strong/accent تغيّر حدّ البطاقة المحسوب لكل تصميم', async () => {
    const s = await open(390);
    const r = await s.page.evaluate((layouts) => { const bad = []; const DC = window.DesignCards.create(window.DesignSchema, {});
      layouts.forEach((lay) => { const seen = {}; ['none', 'thin', 'strong', 'accent'].forEach((b) => { const card = { id: 'k1', name: 'x', layout: lay, p: { border: b }, comps: window.DesignSchema.CARD_LAYOUTS[lay].comps.map((c) => ({ c, on: true, p: {} })) };
        const out = window.DesignSchema.normalizeDesign ? 1 : 0; void out; const css = DC.css({ cards: [card] }), rr = DC.renderList(card, [{ id: 'a', name: 'n', price: '1', inStock: true }], {});
        const host = document.createElement('div'); host.innerHTML = '<style>' + css + '</style><div class="' + rr.cls + '">' + rr.html + '</div>'; document.body.appendChild(host);
        const el = host.querySelector('.dnc'); const cs = getComputedStyle(el); seen[b] = cs.borderTopWidth + '|' + cs.borderTopStyle + '|' + cs.borderTopColor; host.remove(); });
        if (seen.none.indexOf('0px|none') !== 0 || seen.thin === seen.strong || seen.strong === seen.none || seen.accent === seen.thin) bad.push(lay + ' ' + JSON.stringify(seen)); });
      return bad; }, LAYOUTS);
    assert.strictEqual(r.join('\n'), ''); await s.ctx.close();
  });
  for (const [n, f] of tests) { try { await f(); pass++; console.log('PASS ' + n); } catch (e) { fail++; console.log('FAIL ' + n + '\n  ' + (e && e.message)); } }
  await browser.close(); server.close(); console.log('\nالنتيجة: ' + pass + ' نجح | ' + fail + ' فشل'); process.exit(fail ? 1 : 0);
})();
