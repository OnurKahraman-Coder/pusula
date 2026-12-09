/**
 * Oran arşivi araması (sunucu tarafı): verilen MS 1-X-2'ye yakın geçmiş maçlar.
 * Kural sitedeki 🔎 Oran arama ile aynı: en az bir oran birebir aynı, diğer ikisi ±0,10.
 * Veri: data/oran/b<NN>.json (tools/oran-arsiv.py; yalnız Maçkolik/iddaa oranları).
 * Satır: [ms1*100, msx*100, ms2*100, msEv, msDep, iyEv, iyDep, yyyymmdd, evIdx, depIdx, ligIdx]
 */
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..', 'data', 'oran');
const cache = new Map();
function kova(b) {
  if (!cache.has(b)) {
    let j = { a: [], r: [] };
    try { j = JSON.parse(fs.readFileSync(path.join(DIR, `b${b}.json`), 'utf8')); } catch (_) { /* kova yok */ }
    cache.set(b, j);
  }
  return cache.get(b);
}

function ara(o1, ox, o2, { tol = 10 } = {}) {
  if (!(o1 > 1 && ox > 1 && o2 > 1)) return null;
  const Q = [o1, ox, o2].map((x) => Math.round(x * 100));
  const bs = new Set();
  for (let b = Math.floor((o1 - 0.1) * 10 + 1e-9); b <= Math.floor((o1 + 0.1) * 10 + 1e-9); b++) bs.add(Math.min(Math.max(b, 10), 100));
  let n = 0, ms1 = 0, msx = 0, ms2 = 0, ust = 0, kg = 0;
  for (const b of bs) for (const r of kova(b).r) {
    const f0 = Math.abs(r[0] - Q[0]), f1 = Math.abs(r[1] - Q[1]), f2 = Math.abs(r[2] - Q[2]);
    if (f0 > tol || f1 > tol || f2 > tol || (f0 && f1 && f2)) continue;
    n++;
    if (r[3] > r[4]) ms1++; else if (r[3] === r[4]) msx++; else ms2++;
    if (r[3] + r[4] > 2) ust++;
    if (r[3] > 0 && r[4] > 0) kg++;
  }
  if (!n) return { n: 0 };
  const p = (x) => +(x / n).toFixed(3);
  return { n, ms1: p(ms1), msx: p(msx), ms2: p(ms2), ust: p(ust), kg: p(kg) };
}

module.exports = { ara };
