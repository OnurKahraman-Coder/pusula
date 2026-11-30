/**
 * Ayna fikstür: yaklaşan A (ev) – B (dep) maçında iki takımın ligdeki son 2 rakibi aynı, sırası ters.
 *   A: önce X, sonra Y ile oynamış · B: önce Y, sonra X ile oynamış · şimdi A–B karşılaşıyor.
 * Örnek (Sami): Internacional–Bragantino; Inter: Vasco → Vitória, Bragantino: Vitória → Vasco.
 *
 * TEST (Maçkolik arşivi, 126.545 lig maçı içinde 818 ayna maçı; curutucu: Doğrulandı, 30.11.2026):
 *   1/2 %1,71 (benzer oranlı maçlarda %2,11), 2/1 %2,44 (beklenti ~%2,55), ev %43,3 (%42,8), dep %32,0 (%30,8).
 *   → Desen İY/MS dönüşünü ya da ev yenilgisini ARTIRMAZ. Yalnızca takip/merak listesi; sinyal değil.
 *
 * db.matches satırı: [tarih, lig, ev, dep, evGol, depGol, iyEv, iyDep, ...]
 */
function lastLeagueGames(db) {
  const by = new Map(); // takım -> [{d, opp, home, gf, ga, hf, ha}] (tarihe göre artan)
  for (const m of db.matches) {
    if (m[4] < 0) continue;
    const push = (t, rec) => { if (!by.has(t)) by.set(t, []); by.get(t).push(rec); };
    push(m[2], { d: m[0], lg: m[1], opp: m[3], home: true, gf: m[4], ga: m[5], hf: m[6], ha: m[7] });
    push(m[3], { d: m[0], lg: m[1], opp: m[2], home: false, gf: m[5], ga: m[4], hf: m[7], ha: m[6] });
  }
  for (const L of by.values()) L.sort((a, b) => a.d - b.d);
  return by;
}

function prev2(by, team, lg, date) {
  const L = by.get(team) || [];
  const out = [];
  for (let i = L.length - 1; i >= 0 && out.length < 2; i--) if (L[i].lg === lg && L[i].d < date) out.unshift(L[i]);
  return out;
}

/** upcoming: [{date:yyyymmdd, lg, home, away, ...ekstra}] → ayna olanlar (son maç ayrıntılarıyla). */
function scan(db, upcoming, by = lastLeagueGames(db)) {
  const name = (id) => (db.teams[id] && db.teams[id].n) || String(id);
  const res = (g) => ({ d: g.d, opp: name(g.opp), home: g.home, skor: `${g.gf}-${g.ga}`, iy: g.hf >= 0 ? `${g.hf}-${g.ha}` : '', r: g.gf > g.ga ? 'G' : g.gf < g.ga ? 'M' : 'B' });
  const seen = new Set(), out = [];
  for (const u of upcoming) {
    if (u.home == null || u.away == null || u.home === u.away) continue;
    const k = `${u.date}|${u.home}|${u.away}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const H = prev2(by, u.home, u.lg, u.date), A = prev2(by, u.away, u.lg, u.date);
    if (H.length < 2 || A.length < 2) continue;
    const [x, y] = [H[0].opp, H[1].opp];
    if (x === y || A[0].opp !== y || A[1].opp !== x) continue;
    if (x === u.away || y === u.away || x === u.home || y === u.home) continue;
    out.push({ ...u, homeName: name(u.home), awayName: name(u.away), lig: (db.leagues[u.lg] || {}).name || '', evSon: H.map(res), depSon: A.map(res) });
  }
  return out.sort((a, b) => a.date - b.date || String(a.t || '').localeCompare(String(b.t || '')));
}

module.exports = { scan, lastLeagueGames, prev2 };
