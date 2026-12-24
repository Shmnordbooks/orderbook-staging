// Usage: node extract.js <repo> <rev|WORK> <out.json>
const fs = require('fs'), cp = require('child_process'), vm = require('vm');
const [repo, rev, out] = process.argv.slice(2);
function src(file) {
  if (rev === 'WORK') return fs.readFileSync(`${repo}/${file}`, 'utf8');
  return cp.execSync(`git -C ${repo} show ${rev}:${file}`, { maxBuffer: 1 << 29 }).toString('utf8');
}
function grab(text, name) {
  const re = new RegExp(`(?:const|var|let)\\s+${name}\\s*=\\s*`);
  const m = re.exec(text); if (!m) return undefined;
  let i = m.index + m[0].length;
  const open = text[i], close = open === '[' ? ']' : open === '{' ? '}' : null;
  if (!close) { const j = text.indexOf(';', i); return vm.runInNewContext('(' + text.slice(i, j) + ')'); }
  let depth = 0, q = null, esc = false, j = i;
  for (; j < text.length; j++) {
    const c = text[j];
    if (q) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === q) q = null; continue; }
    if (c === '"' || c === "'" || c === '`') { q = c; continue; }
    if (c === '/' && text[j + 1] === '/') { j = text.indexOf('\n', j); continue; }
    if (c === '/' && text[j + 1] === '*') { j = text.indexOf('*/', j) + 1; continue; }
    if (c === open) depth++; else if (c === close) { depth--; if (depth === 0) { j++; break; } }
  }
  return vm.runInNewContext('(' + text.slice(i, j) + ')');
}
function normLazer(e) {
  if (e === 'available') return ['a', ''];
  if (!e || e === 'unavail') return ['u', ''];
  const m = /^(\d{4})(\d{2})(\d{2})$/.exec(e); if (!m) return ['u', ''];
  return ['e', `${m[1]}-${m[2]}-${m[3]}`];
}
const st = s => s === 'available' ? 'a' : s === 'etd' ? 'e' : 'u';
const res = { items: [], meta: {} };
const push = (cat, code, d1, d2, grp, s, etd, extra) => res.items.push(Object.assign({ cat, code, d1, d2, grp, s, etd: etd || '' }, extra || {}));
const safe = (f) => { try { f(); } catch (e) { console.error('warn', e.message); } };
safe(() => { const C = grab(src('hardgoods.html'), 'CATALOG');
  for (const [g, arr] of Object.entries(C)) for (const i of arr) push('hardgoods', i.code, i.desc1, i.desc2, g, st(i.status), i.etd); });
safe(() => { const t = src('shoes.html'); const D = grab(t, 'SHOE_DATA');
  for (const m of D) for (const i of m.items) push('shoes', i.code, i.desc1, i.desc2, m.group, st(i.status), i.etd, { name: m.name });
  res.meta.shoeNew = grab(t, 'NEW_GROUPS'); });
safe(() => { const t = src('pedals.html'); const D = grab(t, 'PEDAL_DATA');
  for (const m of D) for (const i of m.items) push('pedals', i.code, i.desc1, i.desc2, m.group, st(i.status), i.etd, { name: m.name });
  res.meta.pedalNew = grab(t, 'NEW_GROUPS'); });
safe(() => { const R = grab(src('lazer.html'), 'RAW');
  for (const [g, m] of Object.entries(R)) for (const i of m.items) { const [s, e] = normLazer(i.etd); push('lazer', i.sku, i.desc1, i.desc2, g, s, e); } });
safe(() => { const P = grab(src('pro.html'), 'PRO_DATA');
  for (const i of P) push('pro', i.s, i.d1, i.d2, i.sub || i.disc, i.st, i.ed, { nw: i.nw || 0 }); });
fs.writeFileSync(out, JSON.stringify(res));
console.log(rev, 'items', res.items.length, Object.entries(res.items.reduce((a, x) => (a[x.cat] = (a[x.cat] || 0) + 1, a), {})).join(' '));
