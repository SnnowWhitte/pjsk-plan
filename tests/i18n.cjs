// 多语言词典完整性检查：app.js / engine.js / index.html 里出现的每一条中文文案，
// 都要在 i18n/<语言>.js 里有对应译文，且占位符 {xxx} 与原句一致。
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const engine = fs.readFileSync(path.join(root, 'engine.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const feedback = fs.readFileSync(path.join(root, 'feedback.js'), 'utf8');

const keys = new Set();
function add(s) { if (s) keys.add(s); }
function cjk(s) { return /[\u4e00-\u9fff]/.test(s) || s === '、' || /\{\w+\}/.test(s); }

let m;
const litRe = /'((?:[^'\\\n]|\\.)*)'/g;
while ((m = litRe.exec(app))) {
  const s = m[1].replace(/\\'/g, "'");
  if (cjk(s)) add(s);
}
while ((m = litRe.exec(engine))) {
  const s = m[1].replace(/\\'/g, "'");
  if (cjk(s)) add(s);
}
while ((m = litRe.exec(feedback))) {
  const s = m[1].replace(/\\'/g, "'");
  if (cjk(s)) add(s);
}
const htmlRe = /data-i18n(?:-aria="([^"]*)")?[^>]*>([^<]*)</g;
while ((m = htmlRe.exec(html))) {
  if (m[2] && m[2].trim()) add(m[2].trim());
  if (m[1]) add(m[1]);
}
const meta = /<meta name="description" content="([^"]*)"/.exec(html);
if (meta) add(meta[1]);

global.window = global;
const langs = ['zh-TW', 'ja', 'en', 'ko'];
const dicts = {};
for (const lang of langs) {
  require(path.join(root, 'i18n', lang + '.js'));
  dicts[lang] = (global.PJSK_I18N_DICTS || {})[lang];
}

function placeholders(s) {
  return [...String(s).matchAll(/\{(\w+)\}/g)].map(x => x[1]).sort().join(',');
}

let fails = 0;
for (const lang of langs) {
  const d = dicts[lang];
  if (!d) { console.log('MISSING DICT', lang); fails++; continue; }
  for (const k of keys) {
    if (!Object.prototype.hasOwnProperty.call(d, k)) {
      console.log('MISSING', lang, JSON.stringify(k));
      fails++;
      continue;
    }
    if (placeholders(k) !== placeholders(d[k])) {
      console.log('PLACEHOLDER MISMATCH', lang, JSON.stringify(k), '->', JSON.stringify(d[k]));
      fails++;
    }
  }
}
console.log(`keys=${keys.size} langs=${langs.length}`);
console.log(fails ? `FAILED: ${fails}` : 'ALL OK');
process.exit(fails ? 1 : 0);
