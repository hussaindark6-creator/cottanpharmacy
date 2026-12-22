/* gen-intro-layouts.cjs — يولّد intro-layouts.css من intro-layouts.js. شغّليه بعد أي تعديل: node gen-intro-layouts.cjs  (و --check للتحقق) */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, 'intro-layouts.js'), 'utf8'), ctx);
const out = ctx.IntroLayouts.css(), f = path.join(__dirname, 'intro-layouts.css');
if (process.argv.includes('--check')) { const cur = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; if (cur !== out) { console.error('intro-layouts.css قديم: شغّلي node gen-intro-layouts.cjs'); process.exit(1); } console.log('intro-layouts.css مطابق للمولّد'); }
else { fs.writeFileSync(f, out); console.log('تم توليد intro-layouts.css (' + out.length + ' حرفاً)'); }
