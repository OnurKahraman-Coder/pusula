/**
 * Günlük oran arşivi güncellemesi (GitHub Actions: 08:00 · 12:00 · 18:00 · 00:00, Türkiye saati).
 * Kaynak YALNIZ Maçkolik iddaa programı (arsiv.mackolik.com/Iddaa-Programi): bütün ligler, iddaa kodu, saat,
 * İY/MS skoru, MS 1-X-2, 2,5 Alt/Üst, Çifte Şans. Program yalnız içinde bulunulan haftayı verir; bu yüzden her
 * çalışmada son 4 gün (bugün dahil) çekilir, biten maçlar arşive eklenir.
 *
 *  data/oran-gunluk/YYYY-MM-DD.json : o günün bütün maçları (bitmemiş olanlar dahil, skor sonra dolar)
 *  data/oran/b<NN>.json             : oran arama kovaları; biten + 1X2 oranlı maçlar eklenir (tekrar eklenmez)
 * Kullanım: node tools/oran-gunluk.js [gün sayısı=4]
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const GDIR = path.join(ROOT, 'data', 'oran-gunluk');
const ODIR = path.join(ROOT, 'data', 'oran');
const H = { 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/156 Safari/537.36',
  'X-Requested-With': 'XMLHttpRequest', Referer: 'https://arsiv.mackolik.com/Iddaa-Programi' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pad = (n) => String(n).padStart(2, '0');
const trGun = (ofs) => { const d = new Date(Date.now() + 3 * 3600e3 + ofs * 864e5); return `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`; };

const ENT = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };
const txt = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&[#\w]+;/g, (e) => ENT[e] || (/^&#\d+;$/.test(e) ? String.fromCharCode(+e.slice(2, -1)) : ' ')).replace(/\s+/g, ' ').trim();
const num = (s) => { const v = parseFloat(s); return v > 1 ? v : null; };
const skor = (s) => { const m = /^(\d+)\s*-\s*(\d+)$/.exec(s || ''); return m ? [+m[1], +m[2]] : null; };

async function cek(gun) {
  const url = `https://arsiv.mackolik.com/AjaxHandlers/IddaaHandler.aspx?command=tab&type=1&st=Football&l=-1&d=${gun}&i=0&t=&ip=1&w=-1&g=7&np=0&srt=-1&srtd=1`;
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(url, { headers: H });
      const t = r.ok ? await r.text() : '';
      if (t.length > 1000) return t;
      if (t.length > 0 && t.length < 1000) return ''; // hafta dışı (boş program)
    } catch (_) { /* tekrar dene */ }
    await sleep(20000 * (i + 1)); // 0 bayt = kısa süreli sınır
  }
  throw new Error('Maçkolik yanıt vermedi: ' + gun);
}

function ayikla(html) {
  const out = []; let lig = '', tarih = '';
  for (const [, cls, ic] of html.matchAll(/<tr([^>]*)>([\s\S]*?)<\/tr>/g)) {
    const td = [...ic.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1]);
    if (/iddaa-oyna-title"/.test(cls) || (/iddaa-oyna-title[^2]/.test(cls) && !/title2/.test(cls))) { lig = txt(ic); continue; }
    const dm = /(\d\d)\.(\d\d)\.(\d{4})/.exec(txt(td[0] || ''));
    if (dm && !/popMatch/.test(ic)) { tarih = `${dm[3]}-${dm[2]}-${dm[1]}`; continue; }
    const mi = td.findIndex((c) => /popMatch/.test(c));
    if (mi < 0 || !tarih) continue;
    const id = (/popMatch\((\d+)/.exec(td[mi]) || [])[1];
    const [ev, dep] = txt(td[mi]).split(/\s+-\s+/);
    const c = td.slice(mi + 1).map(txt);
    // c: İY, MS, kod, 1, X, 2, kod, Alt, Üst, kod, 1-X, 1-2, X-2
    const iy = skor(c[0]), ms = skor(c[1]);
    out.push({ tarih, saat: txt(td[0]), lig, kod: c[2] || '', mid: +id, ev: (ev || '').trim(), dep: (dep || '').trim(),
      iy_ev: iy ? iy[0] : null, iy_dep: iy ? iy[1] : null, ms_ev: ms ? ms[0] : null, ms_dep: ms ? ms[1] : null,
      ms1: num(c[3]), msx: num(c[4]), ms2: num(c[5]), alt25: num(c[7]), ust25: num(c[8]), cs1x: num(c[10]), cs12: num(c[11]), csx2: num(c[12]) });
  }
  return out;
}

// aynı maçın iki kaynakta (farklı takım yazımıyla) tekrar girmesini önleyen anahtar
const anahtar = (d, p1, px, p2, hg, ag) => `${d}|${p1}|${px}|${p2}|${hg}-${ag}`;

async function main() {
  const gunSay = +(process.argv[2] || 4);
  fs.mkdirSync(GDIR, { recursive: true });
  const yeni = new Map();
  // her istek d ve d+1 günlerini döndürür: -gunSay+1 .. +1 aralığını ikişer günle tara
  for (let o = -gunSay + 1; o <= 0; o += 2) {
    const t = await cek(trGun(o));
    for (const r of ayikla(t)) yeni.set(r.mid, r);
    await sleep(15000);
  }
  // gün dosyalarına yaz (var olan kaydı yeni skor/oranla güncelle)
  const gunler = {};
  for (const r of yeni.values()) (gunler[r.tarih] = gunler[r.tarih] || []).push(r);
  let biten = 0;
  for (const [g, L] of Object.entries(gunler)) {
    const f = path.join(GDIR, g + '.json');
    const eski = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : [];
    const m = new Map(eski.map((r) => [r.mid, r]));
    for (const r of L) { const e = m.get(r.mid); m.set(r.mid, e && r.ms_ev == null && e.ms_ev != null ? e : r); }
    const out = [...m.values()].sort((a, b) => a.saat.localeCompare(b.saat) || a.lig.localeCompare(b.lig));
    biten += out.filter((r) => r.ms_ev != null).length;
    fs.writeFileSync(f, JSON.stringify(out));
  }
  // oran kovalarına ekle
  let eklendi = 0;
  const kovalar = new Map();
  const kova = (b) => {
    if (!kovalar.has(b)) {
      const f = path.join(ODIR, `b${b}.json`);
      const j = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { a: [], r: [] };
      const ad = new Map(j.a.map((s, i) => [s, i]));
      const set = new Set(j.r.map((r) => anahtar(String(r[7]), r[0], r[1], r[2], r[3], r[4])));
      kovalar.set(b, { j, ad, set, degisti: false });
    }
    return kovalar.get(b);
  };
  for (const r of yeni.values()) {
    if (r.ms_ev == null || !(r.ms1 && r.msx && r.ms2)) continue;
    const p = [r.ms1, r.msx, r.ms2].map((x) => Math.round(x * 100)), d = r.tarih.replace(/-/g, '');
    const K = kova(Math.min(Math.floor(r.ms1 * 10 + 1e-9), 100));
    const k = anahtar(d, p[0], p[1], p[2], r.ms_ev, r.ms_dep);
    if (K.set.has(k)) continue;
    const idx = (s) => { if (!K.ad.has(s)) { K.ad.set(s, K.j.a.length); K.j.a.push(s); } return K.ad.get(s); };
    K.j.r.push([p[0], p[1], p[2], r.ms_ev, r.ms_dep, r.iy_ev == null ? -1 : r.iy_ev, r.iy_dep == null ? -1 : r.iy_dep, +d, idx(r.ev), idx(r.dep), idx(r.lig)]);
    K.set.add(k); K.degisti = true; eklendi++;
  }
  for (const [b, K] of kovalar) if (K.degisti) fs.writeFileSync(path.join(ODIR, `b${b}.json`), JSON.stringify(K.j));
  const ix = path.join(ODIR, 'index.json');
  if (fs.existsSync(ix)) {
    const j = JSON.parse(fs.readFileSync(ix, 'utf8'));
    j.n += eklendi; j.guncelleme = new Date().toISOString();
    j.kova = [...new Set([...j.kova, ...kovalar.keys()])].sort((a, b) => a - b);
    fs.writeFileSync(ix, JSON.stringify(j));
  }
  const msg = `oran arşivi: ${yeni.size} maç okundu (${Object.keys(gunler).sort().join(', ')}), biten ${biten}, arşive yeni ${eklendi}`;
  console.log(msg);
  return msg;
}

if (require.main === module) main().catch((e) => { console.error('oran-gunluk HATA:', e.message); process.exit(1); });
module.exports = { main, ayikla, anahtar };
