/* bg-remove.js — إزالة خلفية صورة المنتج داخل المتصفح (للخلفيات الموحّدة). اختيارية، وتبقى الأصلية عند الفشل. */
(function () {
  'use strict';
  var originals = new WeakMap(), skip = false;
  function isProduct(el) { return el && el.type === 'file' && /adminProdImgUrl|quickEditProdImg/.test(el.getAttribute('onchange') || ''); }
  async function cut(file) {
    var bmp = await createImageBitmap(file), k = Math.min(1, 1000 / Math.max(bmp.width, bmp.height));
    var c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
    var x = c.getContext('2d'); x.drawImage(bmp, 0, 0, c.width, c.height);
    var w = c.width, h = c.height, img = x.getImageData(0, 0, w, h), d = img.data, seen = new Uint8Array(w * h), q = [], removed = 0;
    var corners = [0, w - 1, (h - 1) * w, h * w - 1].map(function (p) { return [d[p * 4], d[p * 4 + 1], d[p * 4 + 2]]; });
    function bg(p) { var i = p * 4; return corners.some(function (c) { return Math.abs(d[i] - c[0]) + Math.abs(d[i + 1] - c[1]) + Math.abs(d[i + 2] - c[2]) < 36; }); }
    function push(p) { if (!seen[p] && bg(p)) { seen[p] = 1; q.push(p); } }
    for (var a = 0; a < w; a++) { push(a); push((h - 1) * w + a); }
    for (var b = 0; b < h; b++) { push(b * w); push(b * w + w - 1); }
    while (q.length) {
      var p = q.pop(), px = p % w; d[p * 4 + 3] = 0; removed++;
      if (px > 0) push(p - 1); if (px < w - 1) push(p + 1); if (p >= w) push(p - w); if (p < w * (h - 1)) push(p + w);
    }
    var ratio = removed / (w * h);
    if (ratio < 0.05 || ratio > 0.92) throw new Error('uncertain');
    x.putImageData(img, 0, 0);
    var blob = await new Promise(function (r) { c.toBlob(r, 'image/png'); });
    return new File([blob], 'cutout.png', { type: 'image/png' });
  }
  function send(input, file) {
    var dt = new DataTransfer(); dt.items.add(file); input.files = dt.files;
    skip = true; try { input.dispatchEvent(new Event('change', { bubbles: true })); } finally { skip = false; }
  }
  function ui(input) {
    if (input.dataset.bgr) return; input.dataset.bgr = '1';
    var box = document.createElement('div');
    box.style.cssText = 'display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:6px 0;font-size:.9rem';
    box.innerHTML = '<label><input type="checkbox" data-bgr-on> إزالة خلفية الصورة</label><button type="button" data-bgr-undo hidden>استعادة الأصل</button><span data-bgr-msg></span>';
    input.insertAdjacentElement('afterend', box);
    box.querySelector('[data-bgr-undo]').onclick = function () { var f = originals.get(input); if (f) { send(input, f); this.hidden = true; } };
  }
  document.addEventListener('change', function (e) {
    var input = e.target; if (skip || !isProduct(input)) return;
    ui(input);
    var box = input.nextElementSibling, file = input.files && input.files[0];
    if (!file || !box.querySelector('[data-bgr-on]').checked) return;
    e.stopImmediatePropagation(); originals.set(input, file);
    var msg = box.querySelector('[data-bgr-msg]'); msg.textContent = 'جارٍ العزل...';
    cut(file).then(function (out) { msg.textContent = 'تم العزل، دققي المعاينة'; box.querySelector('[data-bgr-undo]').hidden = false; send(input, out); })
      .catch(function () { msg.textContent = 'تعذّر العزل، رُفعت الأصلية'; send(input, file); });
  }, true);
  function scan() { document.querySelectorAll('input[type=file]').forEach(function (i) { if (isProduct(i)) ui(i); }); }
  new MutationObserver(scan).observe(document.documentElement, { childList: true, subtree: true });
  scan();
})();
