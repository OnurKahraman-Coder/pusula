# Oran arama için arşiv dosyaları: data/oran/b<NN>.json (NN = MS1 oranının 10 katının tam kısmı).
# Kaynak YALNIZ iddaa oranları: Maçkolik arşivi (pusula-veri/mackolik-arsiv.db) + Maçkolik'ten çekilen
# eksik ligler ve son haftalar (nesine-arsiv/ham-mk). Başka kaynaktan oran alınmaz.
# Satır: [ms1*100, msx*100, ms2*100, msEv, msDep, iyEv, iyDep (yoksa -1), yyyymmdd, evIdx, depIdx, ligIdx]
import json, sqlite3, glob
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'data' / 'oran'; OUT.mkdir(parents=True, exist_ok=True)
DB = ROOT.parent / 'pusula-veri' / 'mackolik-arsiv.db'
MK = ROOT.parent / 'nesine-arsiv' / 'ham-mk'
GUNLUK = ROOT / 'data' / 'oran-gunluk'   # tools/oran-gunluk.js (CI, günde 4 kez)

satir = {}  # anahtar -> kayıt; aynı maç iki kaynakta (farklı takım yazımıyla) varsa bir kez
def anahtar(d, p1, px, p2, hg, ag):  # oran-gunluk.js ile aynı: tarih + 1X2 + skor
    return (d.replace('-', ''), round(p1 * 100), round(px * 100), round(p2 * 100), hg, ag)
con = sqlite3.connect(f'file:{DB}?mode=ro', uri=True)
for d, ulke, lig, ev, dep, hh, ha, hg, ag, p1, px, p2 in con.execute(
        "select date,country,league,home,away,hthg,htag,hg,ag,p1,px,p2 from maclar2 "
        "where hg is not null and p1>1 and px>1 and p2>1"):
    satir[anahtar(d, p1, px, p2, hg, ag)] = (p1, px, p2, hg, ag, hh, ha, d, ev, dep, f'{ulke} {lig}')
for f in glob.glob(str(MK / '*.json')) + sorted(glob.glob(str(GUNLUK / '*.json'))):
    for r in json.load(open(f)):
        if not (r['ms1'] and r['msx'] and r['ms2']) or r['ms_ev'] is None: continue
        k = anahtar(r['tarih'], r['ms1'], r['msx'], r['ms2'], r['ms_ev'], r['ms_dep'])
        if k in satir: continue
        satir[k] = (r['ms1'], r['msx'], r['ms2'], r['ms_ev'], r['ms_dep'], r['iy_ev'], r['iy_dep'], r['tarih'], r['ev'], r['dep'], r['lig'])

kova = {}
for p1, px, p2, hg, ag, hh, ha, d, ev, dep, lig in satir.values():
    b = min(int(p1 * 10 + 1e-9), 100)
    kova.setdefault(b, []).append((p1, px, p2, hg, ag, hh, ha, d, ev, dep, lig))
for f in OUT.glob('b*.json'): f.unlink()
toplam = 0
for b, L in kova.items():
    ad = {}; idx = lambda s: ad.setdefault(s, len(ad))
    rows = [[round(p1 * 100), round(px * 100), round(p2 * 100), hg, ag, -1 if hh is None else hh, -1 if ha is None else ha,
             int(d.replace('-', '')), idx(ev), idx(dep), idx(lig)] for p1, px, p2, hg, ag, hh, ha, d, ev, dep, lig in L]
    json.dump({'a': list(ad), 'r': rows}, open(OUT / f'b{b}.json', 'w'), ensure_ascii=False, separators=(',', ':'))
    toplam += len(rows)
json.dump({'n': toplam, 'kova': sorted(kova), 'kaynak': 'Maçkolik iddaa oran arşivi', 'son': max(r[7] for r in satir.values())}, open(OUT / 'index.json', 'w'))
print(toplam, 'maç,', len(kova), 'kova,', round(sum(f.stat().st_size for f in OUT.glob('*.json')) / 1048576, 1), 'MB')
