/* gen-section-layouts.cjs — يولّد section-layouts.css من section-layouts.js (مصدر واحد للتعريفات). شغّليه بعد أي تعديل بالتخطيطات: node gen-section-layouts.cjs */
const fs = require('fs'), path = require('path'), vm = require('vm');
const ctx = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(__dirname, 'section-layouts.js'), 'utf8'), ctx);
const out = ctx.SectionLayouts.css();
const f = path.join(__dirname, 'section-layouts.css');
if (process.argv.includes('--check')) { const cur = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : ''; if (cur !== out) { console.error('section-layouts.css قديم: شغّلي node gen-section-layouts.cjs'); process.exit(1); } console.log('section-layouts.css مطابق للمولّد'); }
else { fs.writeFileSync(f, out); console.log('تم توليد section-layouts.css (' + out.length + ' حرفاً)'); }
