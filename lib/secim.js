/**
 * Pusula SEÇİM motoru (08.12.2026) — Onur'un 6 seçeneği: 3.5 Üst · 6+ Gol · Evet/Evet · İY KG Var · 2/1 · 1/2.
 *
 * Kaynak: iddaa resmi bülteni (Nesine ile aynı oranlar). Liste: /sportsbook/events, maç başına tüm marketler:
 * /sportsbook/event/{id}. Market adları /sportsbook/get_market_config?sportId=1 ile doğrulandı:
 *   2_101 sov 3.5 "Alt/Üst" · 2_4 "Toplam Gol" (6+ gol) · 2_866 "1. Yarı ve 2. Yarıda Karşılıklı Gol Olur" (Evet / Evet)
 *   2_720 "1. Yarı Karşılıklı Gol" · 2_90 "1. Yarı / Maç Sonucu" (2/1, 1/2) · 2_821 "2. Yarı Karşılıklı Gol"
 *
 * (Eski not, 08.12 öğlen) Olasılık = marketin kendi içinde marjı temizlenmiş oranı. ŞİMDİ: aşağıdaki GERÇEKÇİ İHTİMAL bölümüne bak. Arşiv testlerinde (benzer maç, fikstür, eğilim, arşiv modeli)
 * hiçbiri piyasadan iyi tahmin etmedi; bu yüzden SIRALAMA piyasa olasılığıyla yapılır, takım geçmişi bağlam olarak eklenir.
 * Eşit marj dağıtımı uç ihtimalleri (2/1, 1/2, 6+) bir miktar şişirir: gerçek olasılık gösterilenden biraz düşük olabilir.
 */
const API = 'https://sportsbookv2.iddaa.com/sportsbook';
const UA = { 'User-Agent': 'Mozilla/5.0 (Pusula)', Accept: 'application/json' };

const SECENEK = [
  { k: 'ust35', ad: '3.5 Üst', taban: 0.43, bul: (M) => out(M, 2, 101, '3.5', 'Üst') },
  { k: 'gol6', ad: '6+ Gol', taban: 0.12, bul: (M) => out(M, 2, 4, null, '6+ gol') },
  { k: 'evev', ad: 'Evet / Evet', taban: 0.08, bul: (M) => out(M, 2, 866, null, 'Evet / Evet') },
  { k: 'iykg', ad: 'İY KG Var', taban: 0.235, bul: (M) => out(M, 2, 720, null, 'Var') },
  { k: 'd21', ad: 'İY/MS 2/1', taban: 0.040, bul: (M) => out(M, 2, 90, null, '2/1') },
  { k: 'd12', ad: 'İY/MS 1/2', taban: 0.035, bul: (M) => out(M, 2, 90, null, '1/2') },
  { k: 'iy22', ad: 'İY 2-2', taban: 0.015, bul: (M) => out(M, 2, 717, null, '2:2') },
  { k: 'ms22', ad: 'MS 2-2', taban: 0.072, bul: (M) => out(M, 2, 86, null, '2:2') },
  { k: 'ms33', ad: 'MS 3-3', taban: 0.020, bul: (M) => out(M, 2, 86, null, '3:3') },
];

/* Marj temizleme: ÜS (power) yöntemi — Σ(1/oran)^k = 1 olacak k bulunur, p = (1/oran)^k.
 * Oransal yöntem sürprizleri şişiriyor, favorileri küçültüyordu (favori–sürpriz yanlılığı). Test (analiz/derin-tarama/marj.py,
 * 139.338 maç 1X2): ihtimal ≤%20 dilimde oransal %14,7 / üs %14,0 / gerçek %13,2–13,9; iddaa oranlı T2'de (marj %21)
 * oransal %15,6 / üs %13,9 / gerçek %14,1 (T2'de fark anlamlı değil).
 * AMA çürütücü (08.12): İY/MS'te üs yöntemi 2/1'i %2,27 veriyor, geçmişte eşlenen gerçek %2,85, oransal %3,05 → İY/MS ve skor
 * marketlerinde oransal daha yakın. Bu yüzden seçenek marketlerinde KULLANILMIYOR (oransal + geçmiş harmanı kullanılır).
 * usP yalnız ileride 1X2 için saklandı; eksik markette ΣP≠1 olabilir. */
function usP(odds) {
  const q = odds.map((o) => 1 / o);
  let lo = 0.5, hi = 4;
  for (let i = 0; i < 60; i++) { const k = (lo + hi) / 2; if (q.reduce((a, v) => a + v ** k, 0) > 1) lo = k; else hi = k; }
  const k = (lo + hi) / 2;
  return q.map((v) => v ** k);
}
function out(M, t, st, sov, name) {
  const m = M.find((x) => x.t === t && x.st === st && (sov == null || String(x.sov) === sov));
  if (!m || !m.o || (m.s != null && m.s !== 1) || m.o.some((o) => !(o.odd > 1))) return null; // s≠1: askıda/kapalı
  const i = m.o.findIndex((x) => x.n === name);
  if (i < 0) return null;
  const s = m.o.reduce((a, x) => a + 1 / x.odd, 0);
  return { oran: m.o[i].odd, p: (1 / m.o[i].odd) / s, marj: s - 1 };
}

async function getJson(url, ms = 25000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    const r = await fetch(url, { headers: UA, signal: c.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    if (!j.isSuccess) throw new Error('isSuccess=false');
    return j.data;
  } finally { clearTimeout(t); }
}

const trDate = (ms) => { const d = new Date(ms + 3 * 3600e3); return d.toISOString().slice(0, 10); };
const trTime = (ms) => new Date(ms + 3 * 3600e3).toISOString().slice(11, 16);

/** Önümüzdeki `saat` saat içinde başlayacak futbol maçlarını tüm marketleriyle çeker. */
async function fetchBulten({ saat = 24, now = Date.now(), paralel = 4 } = {}) {
  const [list, comp] = await Promise.all([
    getJson(`${API}/events?st=1&type=0&version=0`),
    getJson(`${API}/competitions`).catch(() => []),
  ]);
  const lig = new Map((comp || []).map((c) => [c.i, c.n]));
  const ev = (list.events || []).filter((e) => e.sid === 1 && e.d * 1000 > now && e.d * 1000 < now + saat * 3600e3);
  const res = [];
  let i = 0;
  async function isci() {
    while (i < ev.length) {
      const e = ev[i++];
      try {
        const d = await getJson(`${API}/event/${e.i}`);
        res.push({ id: e.i, ev: e.hn, dep: e.an, lig: lig.get(e.ci) || '', esd: e.d * 1000, m: d.m || [] });
      } catch (_) { res.push({ id: e.i, ev: e.hn, dep: e.an, lig: lig.get(e.ci) || '', esd: e.d * 1000, m: e.m || [] }); }
    }
  }
  await Promise.all(Array.from({ length: paralel }, isci));
  return { fetchedAt: new Date(now).toISOString(), taranan: ev.length, maclar: res };
}

/* ---------------- GERÇEKÇİ İHTİMAL (08.12.2026) ----------------
 * Oran tek başına yanıltıcı: eşit marj dağıtımı sürpriz sonuçları (2/1, 1/2, skorlar, Evet/Evet) şişirir.
 * Bu yüzden her maç için ikinci bir tahmin yapılır: o maçın 1X2 ve 2.5 Alt/Üst oranından, geçmişte (db.json, 49.139 maç,
 * 2019+) bu profildeki maçlarda seçeneğin GERÇEKTE ne sıklıkla geldiği (lib/gercek.json, analiz/donus-model/gercek.py;
 * logistic puanı eğitim ≤2021; puan → 2022+ döneminde o puan diliminin gerçekleşen oranı; 2022-23 haritası 2024+'ta sınandı).
 * Nihai ihtimal = piyasa ve geçmiş tahmininin logit ortalaması.
 * Ağırlık (W_PIYASA) şimdilik 0,5: geçmiş seçenek oranı arşivi olmadığından ölçülemedi; kayıtta ikisi de tutulur. */
const G = require('./gercek.json');
const W_PIYASA = 0.5;
const lgt = (p) => Math.log(p / (1 - p));
const sig = (z) => 1 / (1 + Math.exp(-z));
const kis = (v, [a, b]) => Math.min(b, Math.max(a, v));
function profil(M) {
  const m1 = M.find((x) => x.t === 1 && x.st === 1), m2 = M.find((x) => x.t === 2 && x.st === 101 && String(x.sov) === '2.5');
  const ok = (m) => m && m.o && (m.s == null || m.s === 1) && m.o.every((o) => o.odd > 1);
  if (!ok(m1) || !ok(m2)) return null;
  const s1 = m1.o.reduce((a, o) => a + 1 / o.odd, 0), s2 = m2.o.reduce((a, o) => a + 1 / o.odd, 0);
  const q = (m, n, s) => { const o = m.o.find((x) => x.n === n); return o ? (1 / o.odd) / s : null; };
  const ph = q(m1, '1', s1), pd = q(m1, '0', s1), pa = q(m1, '2', s1), po = q(m2, 'Üst', s2);
  if (![ph, pd, pa, po].every((v) => v > 0)) return null;
  return { ph: kis(ph, G.aralik.ph), pd: kis(pd, G.aralik.pd), pa: kis(pa, G.aralik.pa), po: kis(po, G.aralik.po) };
}
function tarihP(k, pr) {
  const w = G.w[k];
  if (!w || !pr) return null;
  const a = lgt(pr.ph), b = lgt(pr.pa), c = lgt(pr.po);
  const f = [1, a, b, c, a * a, b * b, c * c, a * c, b * c, lgt(pr.pd)];
  // Puan doğrudan ihtimal sayılmaz (uçlarda dış değerleme yapıyordu). Puan, 2022+ döneminde aynı puan diliminin
  // GERÇEKLEŞEN oranına çevrilir (G.kenar/G.oran, monoton). En yüksek değer = geçmişte en iyi %5 maçların gerçek oranı.
  const z = f.reduce((t, v, i) => t + v * w[i], 0), K = G.kenar[k];
  let j = 0; while (j < K.length && z > K[j]) j++;
  return G.oran[k][j];
}
function gercekP(pPiy, pTar) {
  if (pTar == null) return null; // profil yoksa (1X2 / 2.5 kapalı) gerçekçi ihtimal hesaplanamaz → seçilmez
  return sig(W_PIYASA * lgt(pPiy) + (1 - W_PIYASA) * lgt(pTar));
}

const GENC = /(\(k\)|\(w\)|\bu-?\d{2}\b|\bii\b|\bb\b(?!\.)|\bkadın\b|\bwomen\b|\breserves?\b|\bjong\b|\bcastilla\b|\s[wk]$)/i;

/** Her seçenek için en olası maçlar (ilk = günün seçimi). baglam(mac, secenekKey) → ek bilgi (isteğe bağlı). */
function sec(bulten, { ilk = 5, baglam = null } = {}) {
  const sonuc = {};
  for (const S of SECENEK) {
    const L = [];
    for (const m of bulten.maclar) {
      if (GENC.test(m.ev) || GENC.test(m.dep)) continue; // genç/rezerv takımlar: oran güvenilmez, arşiv eşleşmez
      const x = S.bul(m.m);
      if (!x) continue;
      const pTar = tarihP(S.k, profil(m.m)), p = gercekP(x.p, pTar);
      if (p == null) continue;
      L.push({ id: m.id, ev: m.ev, dep: m.dep, lig: m.lig, esd: m.esd, tarih: trDate(m.esd), saat: trTime(m.esd),
        oran: x.oran, p: +p.toFixed(4), pPiyasa: +x.p.toFixed(4), pTarih: +pTar.toFixed(4), marj: +x.marj.toFixed(3), adil: +(1 / p).toFixed(2), tabanUstu: p >= S.taban,
        ek: baglam ? baglam(m, S.k) : null });
    }
    L.sort((a, b) => b.p - a.p || a.esd - b.esd);
    sonuc[S.k] = { ad: S.ad, taban: S.taban, aday: L.length, liste: L.slice(0, ilk) };
  }
  return sonuc;
}

/** Bir marketin olasılıkları (marj temizlenmiş), 'diğer' / '4+' gibi belirsiz çıktılar listede ayrı tutulur. */
function dagilim(M, t, st) {
  const m = M.find((x) => x.t === t && x.st === st);
  if (!m || !m.o || m.o.some((o) => !(o.odd > 1))) return null;
  const s = m.o.reduce((a, x) => a + 1 / x.odd, 0);
  return m.o.map((o) => ({ s: o.n.replace(/:/g, '-'), p: (1 / o.odd) / s, oran: o.odd }))
    .filter((x) => !/diğer|\+/i.test(x.s)).sort((a, b) => b.p - a.p);
}

/** Bir marketin oranları, verilen çıktı sırasıyla (askıda/eksikse null). */
function oranlar(M, t, st, sov, adlar) {
  const m = M.find((x) => x.t === t && x.st === st && (sov == null || String(x.sov) === sov));
  if (!m || !m.o) return null;
  const v = adlar.map((a) => { const o = m.o.find((x) => x.n === a); return o && o.odd > 1 ? o.odd : null; });
  return v.every((x) => x) ? v : null;
}

/** Günlük fikstür: bültendeki BÜTÜN maçlar (lig süzgeci yok) — MS 1X2, Çifte Şans, 2.5 Alt/Üst, KG oranları,
 *  aynı oranlı geçmiş maçların sonuç yüzdeleri (oran arşivi) ve varsa en olası İY / MS skorları. */
function fikstur(bulten) {
  const OA = require('./oranarsiv');
  const L = [];
  for (const m of bulten.maclar) {
    const iy = dagilim(m.m, 2, 717), ms = dagilim(m.m, 2, 86), ik = dagilim(m.m, 2, 718);
    const o = { ms: oranlar(m.m, 1, 1, null, ['1', '0', '2']), cs: oranlar(m.m, 2, 92, null, ['1 ve 0', '1 ve 2', '0 ve 2']),
      au: oranlar(m.m, 2, 101, '2.5', ['Alt', 'Üst']), kg: oranlar(m.m, 2, 89, null, ['Var', 'Yok']) };
    if (!o.ms && !iy && !ms) continue;
    const kisa = (d) => (d ? d.slice(0, 3).map((x) => ({ s: x.s, p: +x.p.toFixed(4), oran: x.oran })) : null);
    L.push({ id: m.id, ev: m.ev, dep: m.dep, lig: m.lig, esd: m.esd, tarih: trDate(m.esd), saat: trTime(m.esd), o,
      gecmis: o.ms ? OA.ara(...o.ms) : null, iy: kisa(iy), ms: kisa(ms), iyms: kisa(ik) });
  }
  return L.sort((a, b) => a.esd - b.esd);
}

/* ---------------- sonuç (ESPN 'all' skor tablosu, gol dakikası → İY ve 90 dk skoru) ---------------- */
const TRC = { 'ı': 'i', 'İ': 'i', 'ş': 's', 'ğ': 'g', 'ü': 'u', 'ö': 'o', 'ç': 'c' };
const STOP = new Set(['fc', 'sk', 'if', 'bk', 'fk', 'sc', 'cf', 'ac', 'as', 'afc', 'cd', 'club', 'de', 'the', 'united', 'city', 'spor', 'kulubu', 'sv', 'vfl', 'vfb', 'tsv', 'us', 'ss', 'calcio']);
const toks = (s) => String(s || '').replace(/[ıİşğüöç]/gi, (c) => TRC[c.toLowerCase()] || c).normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter((t) => t.length >= 3 && !STOP.has(t));
const sim = (a, b) => { const A = toks(a), B = toks(b); return A.some((x) => B.some((y) => x === y || (x.length >= 5 && y.length >= 5 && x.slice(0, 5) === y.slice(0, 5)))); };

async function espnSkor(ymd) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), 40000);
  let j;
  try { const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?dates=${ymd}&limit=1000`, { signal: c.signal }); j = await r.json(); }
  catch (_) { return []; } finally { clearTimeout(t); }
  const res = [];
  for (const e of j.events || []) {
    const cp = e.competitions[0];
    if (!cp.status.type.completed) continue;
    const T = {}; for (const x of cp.competitors) T[x.homeAway] = x;
    const hid = T.home.team.id;
    let iy = [0, 0], ft = [0, 0], n = 0, ok = true;
    for (const x of cp.details || []) {
      if (!x.scoringPlay || x.shootout) continue; // penaltı atışları skora dahil değil
      n++;
      const m = /^(\d+)'/.exec((x.clock && x.clock.displayValue) || '');
      if (!m) { ok = false; continue; }
      const dk = +m[1], yan = x.team.id === hid ? 0 : 1;
      if (dk <= 45) iy[yan]++;
      if (dk <= 90) ft[yan]++; // 90'+x uzatma dahil, 91+ (uzatma devreleri) hariç: bahis 90 dakikaya göre
    }
    if (!ok || n !== +T.home.score + +T.away.score) continue; // gol listesi eksikse sonuçlandırma
    res.push({ ev: T.home.team.displayName, dep: T.away.team.displayName, t: Date.parse(e.date), iy, ft });
  }
  return res;
}

function tuttuMu(k, r) {
  const [h, a] = r.ft, [ih, ia] = r.iy, ikiH = h - ih, ikiA = a - ia;
  const w = (x, y) => (x > y ? '1' : x < y ? '2' : 'X');
  switch (k) {
    case 'ust35': return h + a >= 4;
    case 'gol6': return h + a >= 6;
    case 'evev': return ih > 0 && ia > 0 && ikiH > 0 && ikiA > 0;
    case 'iykg': return ih > 0 && ia > 0;
    case 'd21': return w(ih, ia) === '2' && w(h, a) === '1';
    case 'd12': return w(ih, ia) === '1' && w(h, a) === '2';
    case 'iy22': return ih === 2 && ia === 2;
    case 'ms22': return h === 2 && a === 2;
    case 'ms33': return h === 3 && a === 3;
    default: return null;
  }
}

/** kayit: { 'YYYY-MM-DD': { secenek: {pick..., kilit, sonuc} } } — sonucu olmayan geçmiş seçimleri ESPN'den işler. */
async function sonuclandir(kayit, now = Date.now()) {
  const gunler = new Map();
  for (const [gun, S] of Object.entries(kayit)) {
    for (const p of Object.values(S)) {
      if (p.sonuc != null || p.esd > now - 2.5 * 3600e3) continue;
      // ESPN günü ABD saatine göre (~05:00Z–05:00Z): UTC gününü ve bir önceki günü birlikte sorgula
      const ymds = [p.esd, p.esd - 86400e3].map((t) => new Date(t).toISOString().slice(0, 10).replace(/-/g, ''));
      for (const y of ymds) if (!gunler.has(y)) gunler.set(y, await espnSkor(y));
      const hepsi = new Map();
      for (const y of ymds) for (const r of gunler.get(y)) hepsi.set(r.ev + '|' + r.dep + '|' + r.t, r);
      const c = [...hepsi.values()].filter((r) => Math.abs(r.t - p.esd) < 3 * 3600e3 && sim(r.ev, p.ev) && sim(r.dep, p.dep));
      if (c.length === 1) { p.sonuc = tuttuMu(p.k, c[0]) ? 1 : 0; p.skor = `İY ${c[0].iy.join('-')} MS ${c[0].ft.join('-')}`; }
      else if (p.esd < now - 4 * 86400e3) p.sonuc = -1; // 4 gün sonra hâlâ bulunamadı: değerlendirme dışı
    }
  }
  return kayit;
}

/** Günün seçimini kaydet: seçilen maç başlayınca kilitlenir, başlamadıysa güncel en olasıyla değişebilir. */
function kaydet(kayit, secim, now = Date.now()) {
  for (const [k, v] of Object.entries(secim)) {
    const top = v.liste[0];
    if (!top) continue;
    const gun = top.tarih;
    kayit[gun] = kayit[gun] || {};
    const eski = kayit[gun][k];
    if (eski && (eski.esd <= now || eski.sonuc != null)) continue; // kilitli
    kayit[gun][k] = { k, ev: top.ev, dep: top.dep, lig: top.lig, esd: top.esd, saat: top.saat, oran: top.oran, p: top.p, pPiyasa: top.pPiyasa, pTarih: top.pTarih, sonuc: null };
  }
  return kayit;
}

function karne(kayit) {
  const K = {};
  for (const S of SECENEK) K[S.k] = { ad: S.ad, n: 0, tuttu: 0, beklenen: 0, bekPiyasa: 0, getiri: 0, son: [] };
  const gunler = Object.keys(kayit).sort();
  for (const g of gunler) for (const p of Object.values(kayit[g])) {
    if (p.sonuc == null || p.sonuc < 0 || !K[p.k]) continue;
    const x = K[p.k];
    x.n++; x.tuttu += p.sonuc; x.beklenen += p.p; x.bekPiyasa += p.pPiyasa != null ? p.pPiyasa : p.p; x.getiri += p.sonuc ? p.oran - 1 : -1;
    x.son.push({ gun: g, mac: `${p.ev} – ${p.dep}`, oran: p.oran, sonuc: p.sonuc, skor: p.skor || '' });
  }
  for (const x of Object.values(K)) x.son = x.son.slice(-10).reverse();
  return K;
}

/** Arşiv bağlamı: takımın son 2 sezondaki lig maçlarında her seçeneğin gerçekleşme oranı (db.json, football-data). */
function takimIstat(db, today) {
  const y = Math.floor(today / 10000), mo = Math.floor(today / 100) % 100;
  const bas = ((mo >= 7 ? y : y - 1) - 1) * 10000 + 701; // önceki sezonun başı
  const T = new Map();
  for (const m of db.matches) {
    if (m[0] < bas || m[4] < 0 || m[6] < 0) continue;
    const r = { ft: [m[4], m[5]], iy: [m[6], m[7]] };
    for (const t of [m[2], m[3]]) {
      if (!T.has(t)) T.set(t, { n: 0, ust35: 0, gol6: 0, evev: 0, iykg: 0, d21: 0, d12: 0, iy22: 0, ms22: 0, ms33: 0 });
      const x = T.get(t); x.n++;
      for (const S of SECENEK) if (tuttuMu(S.k, r)) x[S.k]++;
    }
  }
  return T;
}

/* ---------------- GÜNLÜK KUPON (takip amaçlı, sanal 100 TL) ----------------
 * Kural: her seçenekten en fazla 1 maç, her maç kuponda en fazla 1 kez, 2–4 maç.
 * "Potansiyel" = maçın ihtimali / o seçeneğin gerçekçi alt sınırı (taban). Böylece 3.5 Üst gibi kolay seçenekler
 * zor seçenekleri (2/1, MS 3-3) ezmez; o gün kendi türünde en güçlü olan maçlar kupona girer.
 * Alt sınırı geçen bacak 4'ten azsa kupon en az 2 maçla, potansiyeli en yüksek olanlardan tamamlanır. */
const KUPON_TUTAR = 100;
function kuponYap(secim, { enAz = 2, enCok = 4, now = Date.now() } = {}) {
  const aday = [];
  for (const S of SECENEK) {
    const v = secim[S.k];
    if (!v) continue;
    for (const x of v.liste) if (x.esd > now) aday.push({ k: S.k, ad: S.ad, ev: x.ev, dep: x.dep, lig: x.lig, esd: x.esd, saat: x.saat, tarih: x.tarih, oran: x.oran, p: x.p, pPiyasa: x.pPiyasa, pTarih: x.pTarih, guc: x.p / S.taban, tabanUstu: x.tabanUstu });
  }
  aday.sort((a, b) => b.guc - a.guc);
  const sec = [], kUsed = new Set(), mUsed = new Set();
  const ekle = (sart) => {
    for (const x of aday) {
      if (sec.length >= enCok) break;
      const mk = x.ev + '|' + x.dep;
      if (kUsed.has(x.k) || mUsed.has(mk) || !sart(x)) continue;
      sec.push(x); kUsed.add(x.k); mUsed.add(mk);
    }
  };
  ekle((x) => x.tabanUstu);
  if (sec.length < enAz) ekle(() => true);
  if (sec.length < enAz) return null;
  sec.sort((a, b) => a.esd - b.esd);
  const oran = sec.reduce((a, x) => a * x.oran, 1), p = sec.reduce((a, x) => a * x.p, 1);
  return { tarih: sec[0].tarih, tutar: KUPON_TUTAR, oran: +oran.toFixed(2), p: +p.toFixed(6), olasiKazanc: Math.round(KUPON_TUTAR * oran), bacak: sec.map(({ guc, ...x }) => ({ ...x, guc: +guc.toFixed(2), sonuc: null })) };
}

/** Günde 1 kupon: ilk maçı başlayınca kilitlenir; başlamadıysa güncel en iyi kuponla yenilenebilir. */
function kuponKaydet(kayit, kupon, now = Date.now()) {
  if (!kupon) return kayit;
  const eski = kayit[kupon.tarih];
  if (eski && (eski.bacak.some((b) => b.esd <= now) || eski.sonuc != null)) return kayit;
  // aynı gün için zaten kilitli kupon yoksa yaz; başka bir günün kilitli kuponu varsa bu gün için ayrıca yazılır
  kayit[kupon.tarih] = { ...kupon, sonuc: null, kazanc: null, olusturma: new Date(now).toISOString() };
  return kayit;
}

async function kuponSonuclandir(kayit, now = Date.now()) {
  const tmp = {};
  for (const [g, K] of Object.entries(kayit)) {
    if (K.sonuc != null) continue;
    tmp[g] = {};
    K.bacak.forEach((b, i) => { if (b.sonuc == null) tmp[g][i] = b; });
  }
  await sonuclandir(tmp, now); // bacak nesneleri yerinde güncellenir
  for (const K of Object.values(kayit)) {
    if (K.sonuc != null || K.bacak.some((b) => b.sonuc == null)) continue;
    if (K.bacak.some((b) => b.sonuc === 0)) { K.sonuc = 0; K.kazanc = -K.tutar; continue; }
    const gecerli = K.bacak.filter((b) => b.sonuc === 1); // -1 = sonuç bulunamadı → iddaa'daki gibi oran 1 sayılır
    if (!gecerli.length) { K.sonuc = -1; K.kazanc = 0; continue; }
    const o = gecerli.reduce((a, b) => a * b.oran, 1);
    K.sonuc = 1; K.kazanc = Math.round(K.tutar * o - K.tutar);
  }
  return kayit;
}

function kuponKarne(kayit) {
  const L = Object.values(kayit).filter((K) => K.sonuc === 0 || K.sonuc === 1);
  const bacak = L.flatMap((K) => K.bacak.filter((b) => b.sonuc === 0 || b.sonuc === 1));
  return { kupon: L.length, tutan: L.filter((K) => K.sonuc === 1).length, yatan: L.length * KUPON_TUTAR, net: L.reduce((a, K) => a + K.kazanc, 0),
    bacak: bacak.length, bacakTutan: bacak.filter((b) => b.sonuc === 1).length, bacakBeklenen: +bacak.reduce((a, b) => a + b.p, 0).toFixed(2),
    beklenenKupon: +L.reduce((a, K) => a + K.p, 0).toFixed(3) };
}

module.exports = { profil, tarihP, gercekP, W_PIYASA, kuponYap, kuponKaydet, kuponSonuclandir, kuponKarne, KUPON_TUTAR, fikstur, dagilim, takimIstat, SECENEK, fetchBulten, sec, sonuclandir, kaydet, karne, tuttuMu, espnSkor, out };
