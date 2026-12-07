/**
 * Fikstür takibi (İY/MS dönüşleri 1/2 · 2/1): yaklaşan her maç için iki takımın son 10 sezon dönüş geçmişi,
 * dönüşlerin hangi haftada ve hangi maçtan sonra geldiği, H2H, bu sezon ortak rakip zinciri (aynı skor / dönüş),
 * son maç skor yankısı ve iddaa/Nesine İY/MS oranından marjı temizlenmiş olasılık.
 *
 * TEST (08.12.2026, db.json 19 lig, 2019/20+ 45.719 maç, yalnız geçmiş bilgi; analiz/fikstur-takibi/):
 *   temel dönüş %4,97 · son maçta dönüş %5,35 · H2H'de dönüş %5,31 · önceki sezonlarda aynı hafta ±1 %5,12
 *   · ortak rakip zinciri %5,79 [4,93–6,78] · skor yankısı %4,42 · eğilim ≥%8 %5,04
 *   → Hiçbiri anlamlı fark yaratmıyor. Bu ekran TAKİP içindir; sıralama oranın (piyasanın) olasılığına göre yapılır.
 *
 * db.matches satırı: [tarih, lig, ev, dep, evGol, depGol, iyEv, iyDep, ...]
 */
const SEZON_SAYISI = 10;
const sezon = (d) => { const y = Math.floor(d / 10000), m = Math.floor(d / 100) % 100; return m >= 7 ? y : y - 1; };
const r = (a, b) => (a > b ? '1' : a < b ? '2' : 'X');

function build(db, today) {
  const ilk = sezon(today) - SEZON_SAYISI + 1;
  const M = [];
  for (const m of db.matches) {
    if (m[4] < 0 || m[6] < 0 || m[0] >= today) continue;
    const s = sezon(m[0]);
    if (s < ilk) continue;
    const iyms = r(m[6], m[7]) + '/' + r(m[4], m[5]);
    M.push({ d: m[0], lg: m[1], h: m[2], a: m[3], hg: m[4], ag: m[5], hh: m[6], ha: m[7], s, iyms, don: iyms === '1/2' || iyms === '2/1' });
  }
  M.sort((x, y) => x.d - y.d);
  const seq = new Map();
  const hafta = new Map();
  M.forEach((x, i) => {
    for (const t of [x.h, x.a]) {
      if (!seq.has(t)) seq.set(t, []);
      const L = seq.get(t);
      L.push(i);
      hafta.set(t + ':' + i, L.filter((j) => M[j].s === x.s).length);
    }
  });
  return { M, seq, hafta };
}

function scan(db, upcoming, today) {
  today = today || Number(new Date().toISOString().slice(0, 10).replace(/-/g, ''));
  const { M, seq, hafta } = build(db, today);
  const S = sezon(today);
  const name = (id) => (db.teams[id] && db.teams[id].n) || String(id);
  const mac = (x, t) => ({ d: x.d, yer: x.h === t ? 'E' : 'D', rakip: name(x.h === t ? x.a : x.h), iy: `${x.hh}-${x.ha}`, ms: `${x.hg}-${x.ag}`, iyms: x.iyms });
  const out = [], seen = new Set();
  for (const u of upcoming) {
    if (u.home == null || u.away == null || u.home === u.away || u.date < today) continue;
    const k = `${u.date}|${u.home}|${u.away}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const takim = {};
    for (const [t, rol] of [[u.home, 'ev'], [u.away, 'dep']]) {
      const ids = seq.get(t) || [];
      const dn = [];
      ids.forEach((j, n) => {
        const x = M[j];
        if (!x.don) return;
        const cevirdi = (x.iyms === '2/1' && x.h === t) || (x.iyms === '1/2' && x.a === t);
        dn.push({ sezon: `${x.s}/${String((x.s + 1) % 100).padStart(2, '0')}`, hafta: hafta.get(t + ':' + j), mac: mac(x, t),
          sonuc: cevirdi ? 'çevirdi' : 'çevrildi', onceki: n > 0 ? mac(M[ids[n - 1]], t) : null });
      });
      const hc = {};
      for (const x of dn) hc[x.hafta] = (hc[x.hafta] || 0) + 1;
      const buSezon = ids.filter((j) => M[j].s === S);
      takim[rol] = { ad: name(t), mac: ids.length, donus: dn.length, oran: ids.length ? dn.length / ids.length : 0,
        cevirdi: dn.filter((x) => x.sonuc === 'çevirdi').length, siradakiHafta: buSezon.length + 1,
        haftalar: Object.entries(hc).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([w, c]) => [Number(w), c]),
        son5: ids.slice(-5).map((j) => mac(M[j], t)), donusler: dn.slice(-4), sonMacDonus: ids.length ? M[ids[ids.length - 1]].don : false };
    }
    const h2h = (seq.get(u.home) || []).filter((j) => (M[j].h === u.away || M[j].a === u.away)).map((j) => mac(M[j], u.home));
    const rk = (t) => {
      const o = new Map();
      for (const j of seq.get(t) || []) { const x = M[j]; if (x.s !== S) continue; const op = x.h === t ? x.a : x.h; if (!o.has(op)) o.set(op, []); o.get(op).push(x); }
      return o;
    };
    const A = rk(u.home), B = rk(u.away), zincir = [];
    for (const [op, xs] of A) {
      if (!B.has(op)) continue;
      for (const x of xs) for (const y of B.get(op)) {
        const ayni = [x.hg, x.ag].sort().join('-') === [y.hg, y.ag].sort().join('-');
        if (ayni || x.don || y.don) zincir.push({ rakip: name(op), ev: mac(x, u.home), dep: mac(y, u.away), ayniSkor: ayni, donus: [x.don, y.don] });
      }
    }
    const sonSkor = (t) => { const L = seq.get(t) || []; if (!L.length) return null; const x = M[L[L.length - 1]]; return [x.hg, x.ag].sort().join('-'); };
    let p12 = null, p21 = null, marj = null;
    if (Array.isArray(u.iyms) && u.iyms.length === 9 && u.iyms.every((v) => v > 1)) {
      const s = u.iyms.reduce((a, v) => a + 1 / v, 0);
      p12 = (1 / u.iyms[2]) / s; p21 = (1 / u.iyms[6]) / s; marj = s - 1;
    }
    out.push({ date: u.date, t: u.t, lig: u.ligAd || '', homeName: u.nHome || name(u.home), awayName: u.nAway || name(u.away), ms: u.ms || null,
      o12: u.o12, o21: u.o21, p12, p21, marj, takim, h2h: h2h.slice(-6), h2hDonus: h2h.some((x) => x.iyms === '1/2' || x.iyms === '2/1'),
      zincir, skorYankisi: !!(sonSkor(u.home) && sonSkor(u.home) === sonSkor(u.away)) });
  }
  out.sort((a, b) => Math.max(b.p12 || 0, b.p21 || 0) - Math.max(a.p12 || 0, a.p21 || 0));
  return out;
}

module.exports = { scan, build, sezon };
