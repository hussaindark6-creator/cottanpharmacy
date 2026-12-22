/* gen-header-layouts.cjs — يولّد header-layouts.css من header-layouts.js. شغّليه بعد أي تعديل: node gen-header-layouts.cjs  (و --check للتحقق) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, 'header-layouts.js'), 'utf8'), ctx);
const out = ctx.HeaderLayouts.css(), f = path.join(__dirname, 'header-layouts.css');
if (process.argv.includes('--check')) { const cur = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; if (cur !== out) { console.error('header-layouts.css قديم: شغّلي node gen-header-layouts.cjs'); process.exit(1); } console.log('header-layouts.css مطابق للمولّد'); }
else { fs.writeFileSync(f, out); console.log('تم توليد header-layouts.css (' + out.length + ' حرفاً)'); }
