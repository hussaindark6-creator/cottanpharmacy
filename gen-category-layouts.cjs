/* gen-category-layouts.cjs — يولّد category-layouts.css من category-layouts.js. شغّليه بعد أي تعديل: node gen-category-layouts.cjs  (و --check للتحقق) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, 'category-layouts.js'), 'utf8'), ctx);
const out = ctx.CategoryLayouts.css(), f = path.join(__dirname, 'category-layouts.css');
if (process.argv.includes('--check')) { const cur = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; if (cur !== out) { console.error('category-layouts.css قديم: شغّلي node gen-category-layouts.cjs'); process.exit(1); } console.log('category-layouts.css مطابق للمولّد'); }
else { fs.writeFileSync(f, out); console.log('تم توليد category-layouts.css (' + out.length + ' حرفاً)'); }
