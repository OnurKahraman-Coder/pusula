'use strict';
/* Pusula web — sol maç listesi + tek sayfa bwin benzer maç analizi */

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const o2 = (x) => (x > 1 ? (+x).toFixed(2) : '—');
const P1 = (x) => (x == null || !isFinite(x) ? '—' : '%' + (Math.round(x * 1000) / 10).toString().replace(/\.0$/, ''));
const fair = (p) => (p > 0.001 ? (1 / p).toFixed(2) : '—');
const pad = (n) => String(n).padStart(2, '0');
const dnum = (d) => d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
const addDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return dnum(d); };
const dTxt = (n) => `${pad(n % 100)}.${pad(Math.floor((n % 10000) / 100))}.${Math.floor(n / 10000)}`;
const GUN = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
// Canlı verinin en son çekilme zamanını (ESPN oranları) Türkiye saatiyle göster.
function setFoot(iso) {
  const el = document.querySelector('#sfoot'); if (!el) return;
  let txt = 'canlı veri';
  try {
    const d = new Date(iso); const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    const hh = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
    const gun = sameDay ? 'bugün' : `${pad(d.getDate())}.${pad(d.getMonth() + 1)}`;
    txt = `güncel · son çekim ${gun} ${hh}`;
  } catch (_) { /* yoksa düz metin */ }
  el.textContent = `${txt} · her 3 saatte yenilenir`;
}

// CANLI DÖNÜŞ SİNYALİ: ağır favori şu an geride mi? (120b maç kanıtı, İY'de geride
// kalan favorinin dönüp-KAZANMA oranı; gol farkına göre). Oran<=1.65 = izleme adayı.
function favBehind(m) {
  if (m.status !== 'live' || m.hg == null || m.ag == null || !(m.h > 1 && m.a > 1)) return null;
  const homeFav = m.h < m.a, favOdds = Math.min(m.h, m.a);
  if (favOdds > 1.65) return null;
  const favG = homeFav ? m.hg : m.ag, oppG = homeFav ? m.ag : m.hg;
  if (favG >= oppG) return null;                 // favori geride değil
  const deficit = oppG - favG;
  const band = favOdds < 1.30 ? 0 : favOdds < 1.50 ? 1 : 2;
  // İY'de geride favori kazanma % (football-data 120b + Maçkolik 34b ortalaması, curutucu 2026-11-27)
  let rate = [[38, 17], [27, 11], [21, 8]][band][deficit >= 2 ? 1 : 0];
  // dakika etkisi (ESPN n=447): hâlâ gerideyse İY'ye göre 60' ×0.73, 75' ×0.54, 85' ×0.22
  const mm = String(m.clock || '').match(/^(\d+)/);
  const min = mm ? +mm[1] : 45;
  const pts = [[45, 1], [60, 0.73], [75, 0.54], [85, 0.22], [90, 0.05]];
  let f = 1;
  for (let k = 1; k < pts.length; k++) {
    if (min <= pts[k][0]) { const [a0, f0] = pts[k - 1], [a1, f1] = pts[k]; f = f0 + (f1 - f0) * Math.max(0, min - a0) / (a1 - a0); break; }
    f = pts[k][1];
  }
  // kırmızı kart (favori gerideyken gelen): rakip kırmızı → ~%28 (×1.6), favori kırmızı → ~%3 (×0.2)
  const favRed = homeFav ? (m.rh || 0) : (m.ra || 0), oppRed = homeFav ? (m.ra || 0) : (m.rh || 0);
  let red = '';
  if (oppRed > favRed) { f *= 1.6; red = 'rakip 10 kişi'; } else if (favRed > oppRed) { f *= 0.2; red = 'favori 10 kişi'; }
  rate = Math.max(1, Math.min(70, Math.round(rate * f)));
  return { rate, dir: homeFav ? '2/1' : '1/2', favName: homeFav ? m.homeName : m.awayName, favOdds, deficit, min, red };
}
const dShort = (n) => { const d = new Date(Math.floor(n / 10000), Math.floor((n % 10000) / 100) - 1, n % 100); return `${GUN[d.getDay()]} ${pad(n % 100)}.${pad(Math.floor((n % 10000) / 100))}`; };

const S = { meta: null, items: [], tab: 'today', sel: null, q: '', last: null, fxAt: null };

function toast(m, ms = 2600) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), ms); }
const store = { get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (_) {} } };
const api = (url, opts) => window.LocalAPI.handle(url, opts || {});
const post = (url, body) => api(url, { method: 'POST', body: JSON.stringify(body) });

/* ------------------------------------------------------------------ */
/*  Maç listesi: bwin fikstür + günün bülteni + ESPN canlı skorları      */
/* ------------------------------------------------------------------ */

// ESPN'den gelen, yerel arşivde ligi olmayan kupalar (isim/ülke DB'de yok)
const EXTRA_LEAGUES = {
  EL: { name: 'UEFA Avrupa Ligi', country: 'Avrupa' },
  ECL: { name: 'UEFA Avrupa Konferans Ligi', country: 'Avrupa' },
  CL: { name: 'UEFA Şampiyonlar Ligi', country: 'Avrupa' },
};
function leagueInfo(code) {
  const l = (S.meta.leagues || []).find((x) => x.code === code);
  if (l) return { name: l.name, country: l.country || '' };
  if (EXTRA_LEAGUES[code]) return EXTRA_LEAGUES[code];
  return { name: code, country: '' };
}
const keyOf = (m) => (m.home >= 0 && m.away >= 0 ? `${m.home}|${m.away}` : `${String(m.homeName).toLowerCase()}|${String(m.awayName).toLowerCase()}`);

function upsert(map, m) {
  const k = keyOf(m);
  const list = map.get(k) || [];
  const hit = list.find((x) => Math.abs(x.date - m.date) <= 1);
  if (hit) {
    for (const f of ['status', 'hg', 'ag', 'clock', 'time']) if (m[f] != null && m[f] !== '') hit[f] = m[f];
    if (!(hit.h > 1) && m.h > 1) Object.assign(hit, { h: m.h, d: m.d, a: m.a, o: m.o, u: m.u });
  } else {
    list.push(m);
    map.set(k, list);
  }
}

async function espnToday() {
  const FX = window.OranFixtures;
  if (!FX) return [];
  const idx = FX.buildIndex(S.meta.teams);
  const d = new Date();
  const ds = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  const jobs = Object.entries(FX.LEAGUE_IDS).map(async ([code, slug]) => {
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 9000);
      const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/soccer/${slug}/scoreboard?dates=${ds}`, { signal: ctrl.signal, cache: 'no-store' });
      clearTimeout(t);
      if (!r.ok) return [];
      const j = await r.json();
      return (j.events || []).map((e) => FX.mapEvent(e, idx, code)).filter(Boolean);
    } catch (_) { return []; }
  });
  return (await Promise.all(jobs)).flat();
}

async function loadList(withLive = true) {
  const today = addDays(0);
  const map = new Map();
  const norm = (m, extra) => {
    const li = leagueInfo(m.league);
    return {
      league: m.league, leagueName: li.name, country: li.country,
      date: m.date, time: m.time || '', home: m.home, away: m.away,
      homeName: m.home >= 0 && S.meta.teams[m.home] ? S.meta.teams[m.home].n : m.homeName,
      awayName: m.away >= 0 && S.meta.teams[m.away] ? S.meta.teams[m.away].n : m.awayName,
      h: m.h || 0, d: m.d || 0, a: m.a || 0, o: m.o || 0, u: m.u || 0, oddsSource: m.oddsSource || '',
      status: m.status || 'ns', hg: m.hg, ag: m.ag, clock: m.clock || '', ...extra,
    };
  };
  const [fx, bl] = await Promise.all([api('/api/bwfixtures').catch(() => null), api('/api/bulletin').catch(() => null)]);
  if (bl && bl.fetchedAt) { S.fxAt = bl.fetchedAt; setFoot(bl.fetchedAt); }
  if (fx && fx.matches) { fx.matches.filter((m) => m.date >= today).forEach((m) => upsert(map, norm(m))); }
  // bülten birkaç saat eski olabilir: durumunu kullanma, canlı bilgisi ESPN'den gelir
  // bültendeki ESPN oranlarını koru; sadece (eski olabilen) canlı durum/skoru sıfırla
  if (bl && bl.matches) bl.matches.filter((m) => m.date >= today && m.status !== 'ft').forEach((m) => upsert(map, norm(m, { status: 'ns', hg: null, ag: null, clock: '' })));
  if (withLive) (await espnToday()).forEach((m) => upsert(map, norm(m, { h: 0, d: 0, a: 0 })));
  S.items = [...map.values()].flat().filter((m) => m.status !== 'ft')
    .sort((x, y) => (x.status === 'live' ? 0 : 1) - (y.status === 'live' ? 0 : 1) || x.date - y.date || x.time.localeCompare(y.time));
  renderList();
}

function inTab(m) {
  const t = addDays(0);
  switch (S.tab) {
    case 'today': return m.date === t;
    case 'tomorrow': return m.date === addDays(1);
    case 'week': return m.date <= addDays(6);
    case 'live': return m.status === 'live';
    default: return true;
  }
}

function renderList() {
  const FXn = window.OranFixtures ? window.OranFixtures.norm : (s) => String(s).toLowerCase();
  const q = FXn(S.q || '');
  const items = S.items.filter((m) => inTab(m) && (!q || FXn(m.homeName + ' ' + m.awayName).includes(q)));
  // sayaçlar
  const cnt = { today: 0, tomorrow: 0, week: 0, all: S.items.length, live: 0 };
  const save = S.tab;
  for (const tb of ['today', 'tomorrow', 'week', 'live']) { S.tab = tb; cnt[tb] = S.items.filter(inTab).length; }
  S.tab = save;
  $$('#dtabs button').forEach((b) => {
    const n = cnt[b.dataset.d];
    b.innerHTML = b.textContent.replace(/\s*\d+$/, '') + (n ? ` <span class="n">${n}</span>` : '');
  });

  const box = $('#mlist');
  // CANLI DÖNÜŞ banner'ı — tüm maçlardan (sekme farketmez), en güçlü favori üstte
  const alerts = S.items.filter(favBehind).sort((a, b) => favBehind(b).rate - favBehind(a).rate);
  let banner = '';
  if (alerts.length) {
    banner = `<div class="cbkbar"><div class="cbkhead">🔴 CANLI DÖNÜŞ ADAYI · ${alerts.length}</div>`;
    alerts.forEach((m) => { const fb = favBehind(m); const i = S.items.indexOf(m);
      banner += `<div class="cbkrow" data-i="${i}"><b>${esc(fb.favName)}</b> geride · ${m.hg}-${m.ag} ${esc(m.clock)}${fb.red ? ' · ' + fb.red : ''} · bu durumda tarihsel <b>%${fb.rate}</b> → ${fb.dir}</div>`; });
    banner += `<div class="cbknote">Oran, favori gücü + gol farkı + dakika + kırmızı karta göre (155b maç, doğrulandı). Dakika ilerledikçe düşer. Canlı oranla kıyaslanmadı; garanti değil, bahis önerisi değil.</div></div>`;
  }
  if (!items.length) {
    box.innerHTML = banner + `<div class="empty">${S.tab === 'live' ? 'Şu an canlı maç yok.' : 'Bu aralıkta maç yok.'}<br>Oranları sağdan elle girebilirsin.</div>`;
    box.querySelectorAll('.cbkrow').forEach((el) => el.addEventListener('click', () => pick(S.items[+el.dataset.i])));
    return;
  }
  // ülke → lig → maç
  const groups = new Map();
  items.forEach((m) => {
    const c = m.country || 'Diğer';
    if (!groups.has(c)) groups.set(c, new Map());
    const lg = groups.get(c);
    if (!lg.has(m.leagueName)) lg.set(m.leagueName, []);
    lg.get(m.leagueName).push(m);
  });
  const closed = new Set(JSON.parse(store.get('om_closed') || '[]'));
  let html = '';
  for (const [c, lgs] of groups) {
    const n = [...lgs.values()].reduce((s, x) => s + x.length, 0);
    html += `<div class="cgroup${closed.has(c) ? ' closed' : ''}" data-c="${esc(c)}">
      <div class="country"><span class="ar">▼</span>${esc(c.toLocaleUpperCase('tr'))}<span class="c">${n}</span></div><div class="lgroup">`;
    for (const [lg, ms] of lgs) {
      html += `<div class="league">${esc(lg)}<span class="c">${ms.length}</span></div>`;
      ms.forEach((m) => {
        const i = S.items.indexOf(m);
        const on = S.sel === m ? ' on' : '';
        const left = m.status === 'live'
          ? `<span class="badge-live">CANLI</span>`
          : `<span class="badge-time">${S.tab === 'today' ? esc(m.time) : dShort(m.date) + '<br>' + esc(m.time)}</span>`;
        const sc = m.status === 'live' && m.hg != null ? `<small class="sc">${m.hg}-${m.ag} · ${esc(m.clock)}</small>` : '';
        const od = m.h > 1 ? `<span>${o2(m.h)}</span><span>${o2(m.d)}</span><span>${o2(m.a)}</span>` : '<span class="no">oran yok</span>';
        const fb = favBehind(m);
        const alert = fb ? `<div class="cbk">🔴 ${esc(fb.favName)} geride (favori ${o2(fb.favOdds)}${fb.red ? ', ' + fb.red : ''}) — bu durumda tarihsel <b>%${fb.rate}</b> dönüp kazanır → <b>${fb.dir}</b> adayı</div>` : '';
        html += `<div class="m${on}${fb ? ' cbkm' : ''}" data-i="${i}">${left}<div class="tm">${esc(m.homeName)}<br>${esc(m.awayName)}${sc}${alert}</div><div class="odds">${od}</div></div>`;
      });
    }
    html += '</div></div>';
  }
  box.innerHTML = banner + html;
  box.querySelectorAll('.cbkrow').forEach((el) => el.addEventListener('click', () => pick(S.items[+el.dataset.i])));
  box.querySelectorAll('.m').forEach((el) => el.addEventListener('click', () => pick(S.items[+el.dataset.i])));
  box.querySelectorAll('.country').forEach((el) => el.addEventListener('click', () => {
    const g = el.parentElement; g.classList.toggle('closed');
    const all = [...box.querySelectorAll('.cgroup.closed')].map((x) => x.dataset.c);
    store.set('om_closed', JSON.stringify(all));
  }));
}

function pick(m) {
  S.sel = m;
  $('#iH').value = m.h > 1 ? m.h : ''; $('#iD').value = m.d > 1 ? m.d : ''; $('#iA').value = m.a > 1 ? m.a : '';
  $('#iO').value = m.o > 1 ? m.o : ''; $('#iU').value = m.u > 1 ? m.u : '';
  renderList();
  $('#side').classList.remove('open');
  if (m.h > 1) run();
  else {
    $('#out').innerHTML = `<div class="res"><div class="rhead"><div><div class="t">${esc(m.homeName)} – ${esc(m.awayName)}</div>
      <div class="sub">${esc(m.leagueName)} · ${dTxt(m.date)} ${esc(m.time)}</div></div></div>
      <div class="verd"><div class="v">Bu maçın oranı listede yok</div><div class="s">Yukarıdaki kutulara kendi bahis sitendeki 1-X-2 (ve varsa 2.5 üst/alt) oranlarını yazıp <b>Analiz et</b>'e bas.</div></div></div>`;
    $('#iH').focus();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
}

/* ------------------------------------------------------------------ */
/*  Analiz                                                             */
/* ------------------------------------------------------------------ */

function opts() {
  return {
    count: +($('#oCount') ? $('#oCount').value : 20),
    match: $('#oMatch') ? $('#oMatch').value : 'exact',
    line: $('#oLine') ? $('#oLine').value : 'open',
    excludeLow: $('#oLow') ? $('#oLow').checked : false,
    useOU: true,
  };
}

/* ------------------------------ Gollü Maçlar ------------------------------ */
function switchView(v) {
  $$('#vnav button').forEach((x) => x.classList.toggle('on', x.dataset.v === v));
  $('#analizPane').hidden = v !== 'analiz';
  $('#golluPane').hidden = v !== 'gollu';
  $('#donusPane').hidden = v !== 'donus';
  if (v === 'donus' && window.PusulaDonus) window.PusulaDonus.show();
  if (v === 'gollu' && !S.golluLoaded) loadGollu();
}

const SORT_DT = (a, b) => (a.date - b.date) || String(a.time).localeCompare(String(b.time));
const COMP_AD = { CL: 'Şampiyonlar L.', EL: 'Avrupa L.', ECL: 'Konferans L.' };
function euroTag(m) { return m.euroRet ? '<span class="gbadge euro">🔬 AVRUPA DÖNÜŞÜ</span>' : ''; }
function euroStat(m) {
  if (!m.euroRet) return '';
  const e = m.euroRet; const who = [];
  if (e.home) who.push(`${esc(e.homeName)} (${COMP_AD[e.home] || e.home})`);
  if (e.away) who.push(`${esc(e.awayName)} (${COMP_AD[e.away] || e.away})`);
  return `<span class="geuro">🔬 son ~4 günde Avrupa: ${who.join(', ')} — deneysel</span>`;
}
const GVIEWS = {
  gollu: {
    warn: 'Sadece <b>güçlü işaretler</b>: benzer oran bandındaki geçmiş maçlarda çok gol (2.5 üst) ya da karşılıklı gol baskın çıkanlar. Tarih/saate göre sıralı. <b>Garanti değil, bahis önerisi değil</b> — geçmiş testte bu tür sapmalara bahis ortalama −%14 getirdi.',
    filter: (m) => !!m.kind,
    sort: SORT_DT,
    cap: 300,
  },
  g6: {
    warn: 'Yalnızca <b>6+ gol ihtimali en yüksek</b> maçlar (≥%20; model varsa gol beklentisinden Poisson ile, yoksa benzer maç sıklığından). Tarih/saate göre sıralı. 6+ gol <b>nadir</b> bir olaydır — en olasıda bile düşüktür. Bahis önerisi değil.',
    filter: (m) => m.p6 != null && m.p6 >= 0.20,
    sort: SORT_DT,
    cap: 60,
  },
  iy12: {
    warn: '<b>1/2 dönüş</b> = ilk yarı ev önde, maç sonu <b>deplasman</b> kazanır. Burada <b>deplasman favorisi</b> maçlar en güçlü favoriden sıralanır. Kanıt (120b maç): dönüşlerin %63\'ü favorinin geri dönüşüdür; maç öncesi ihtimal düşük (~%3-4, piyasa da öyle fiyatlar), ama <b>ağır favori (oran&lt;1.30) devrede geride kalırsa ~%40 geri döner</b> (zayıf favori ~%10). Yani bunlar <b>canlı izleme adayı</b>: favori İY\'de geride kalırsa 1/2 değer kazanır. Bahis önerisi değil.',
    filter: (m) => m.a > 1 && m.h > 1 && m.a < m.h && m.a <= 1.65,
    sort: (a, b) => (a.a - b.a) || SORT_DT(a, b),
    cap: 60,
  },
  iy21: {
    warn: '<b>2/1 dönüş</b> = ilk yarı deplasman önde, maç sonu <b>ev</b> kazanır. Burada <b>ev favorisi</b> maçlar en güçlü favoriden sıralanır. Kanıt (120b maç): dönüşlerin %63\'ü favorinin geri dönüşüdür; maç öncesi ihtimal düşük (~%3-4), ama <b>ağır favori (oran&lt;1.30) devrede geride kalırsa ~%40 geri döner</b> (zayıf favori ~%10). <b>Canlı izleme adayı</b>: favori İY\'de geride kalırsa 2/1 değer kazanır. Bahis önerisi değil.',
    filter: (m) => m.h > 1 && m.a > 1 && m.h < m.a && m.h <= 1.65,
    sort: (a, b) => (a.h - b.h) || SORT_DT(a, b),
    cap: 60,
  },
  iykg: {
    warn: 'Yalnızca <b>İY KG ihtimali en yüksek</b> maçlar (≥%35). İY KG = ilk yarıda <b>iki takım da gol atar</b>. Benzer oran bandındaki geçmiş maçların ilk yarı skorlarından. Tarih/saate göre sıralı. Garanti değil, bahis önerisi değil.',
    filter: (m) => m.iyKg != null && m.iyKg >= 0.35,
    sort: SORT_DT,
    cap: 60,
  },
  evev: {
    warn: 'Yalnızca <b>en sağlam Evet/Evet</b> maçları: Evet/Evet ≥%85 <b>ve</b> 3.5 üst ≥%50 <b>ve</b> İY 1.5 ≥%45 <b>ve</b> İY var ≥%65. Yani her iki yarıda gol + bol gollü + hareketli ilk yarı. Tarih/saate göre sıralı. Garanti değil, bahis önerisi değil.',
    filter: (m) => m.evEv != null && m.evEv >= 0.85 && m.o35 >= 0.50 && m.iy15 >= 0.45 && m.iy05 >= 0.65,
    sort: SORT_DT,
    cap: 80,
  },
};

async function loadGollu() {
  const out = $('#golluOut');
  out.innerHTML = '<div class="empty">maçlar taranıyor…</div>';
  try {
    const r = await fetch('data/gollu.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    S.golluLoaded = true;
    S.gollu = (j.matches || []).map((m) => { const li = leagueInfo(m.league); return { ...m, leagueName: li.name, country: li.country }; });
    renderGollu(S.gfilter || 'gollu');
  } catch (e) {
    out.innerHTML = '<div class="empty">Yüklenemedi: ' + esc(e.message || e) + '</div>';
  }
}

async function loadNesine() {
  if (S.nesine) return S.nesine;
  try {
    const r = await fetch('data/nesine-surpriz.json?t=' + Date.now(), { cache: 'no-store' });
    S.nesine = r.ok ? await r.json() : { matches: [] };
  } catch (_) { S.nesine = { matches: [] }; }
  return S.nesine;
}

// İY/MS tek harf → [1,X,2] dizisinde indeks
const NIX = { 1: 0, X: 1, 2: 2 };
const NIYMS = ['1/1', '1/X', '1/2', 'X/1', 'X/X', 'X/2', '2/1', '2/X', '2/2'];
// Çifte şans: 1X2 oranından marjsız (adil) hesap → [1-X, 1-2, X-2]
// Marj çıkarılmazsa iki çıktının marjı toplanır ve çok kısa favoride oran 1'in altına düşer.
function dblChance(o) {
  if (!o || !o[0] || !o[1] || !o[2]) return null;
  let p = [1 / o[0], 1 / o[1], 1 / o[2]];
  const s = p[0] + p[1] + p[2];
  p = p.map((x) => x / s);
  const r = (a, b) => +(1 / (p[a] + p[b])).toFixed(2);
  return [r(0, 1), r(0, 2), r(1, 2)];
}
// Nesine sürpriz kartının genişletilmiş marketleri (üçlü + 9 İY/MS + çifte şans + handikap)
function nesineMarkets(m) {
  const f2 = (x) => (x ? Number(x).toFixed(2) : '-');
  const fk = m.favKey || '2/1';
  const iyP = fk[0], msP = fk[2], y2P = msP; // dönüş: İY = ters, MS = favori, 2.Y = MS ile aynı
  const g = (arr, p) => (arr && arr[NIX[p]] ? f2(arr[NIX[p]]) : '-');
  const triple = `<div class="gtriple"><span class="tlbl">dönüş üçlüsü</span>` +
    `<span class="tcell"><i>MS</i>${msP} <b>${g(m.ms, msP)}</b></span>` +
    `<span class="tcell"><i>İY</i>${iyP} <b>${g(m.iy, iyP)}</b></span>` +
    `<span class="tcell"><i>2.Y</i>${y2P} <b>${g(m.i2, y2P)}</b></span></div>`;
  const grid = m.iyms ? '<div class="iymsg">' + NIYMS.map((k, i) => {
    const hot = k === fk ? ' fav' : (k === '1/2' || k === '2/1') ? ' rev' : '';
    return `<span class="ic${hot}">${k}<b>${f2(m.iyms[i])}</b></span>`;
  }).join('') + '</div>' : '—';
  const dcM = dblChance(m.ms), dcY = dblChance(m.iy);
  const dcLine = (d) => (d ? `1-X ${f2(d[0])} · 1-2 ${f2(d[1])} · X-2 ${f2(d[2])}` : '—');
  const hnd = (m.hnd && m.hnd.length)
    ? m.hnd.map((x) => `${x.sov > 0 ? '+' : ''}${x.sov}: ${x.o.map(f2).join('/')}`).join('   ·   ') : '—';
  const i2line = m.i2 ? `1 ${f2(m.i2[0])} · 0 ${f2(m.i2[1])} · 2 ${f2(m.i2[2])}` : '—';
  const more = `<details class="gmore"><summary>tüm marketler</summary>` +
    `<div class="mkt"><span class="mh">İY/MS (9)</span>${grid}</div>` +
    `<div class="mkt"><span class="mh">İkinci Yarı</span><span class="mv">${i2line}</span></div>` +
    `<div class="mkt"><span class="mh">Çifte Şans</span><span class="mv">${dcLine(dcM)}</span></div>` +
    `<div class="mkt"><span class="mh">İY Çifte Şans</span><span class="mv">${dcLine(dcY)}</span></div>` +
    `<div class="mkt"><span class="mh">Handikap MS</span><span class="mv">${hnd}</span></div>` +
    `<div class="mkt note">Çifte Şans = MS/İY'den marjsız (adil) hesap. Handikap, İkinci Yarı ve İY/MS Nesine oranları.</div></details>`;
  return triple + more;
}

async function renderNesine() {
  const out = $('#golluOut');
  out.innerHTML = '<div class="empty">Nesine bülteni yükleniyor…</div>';
  const j = await loadNesine();
  const now = Date.now();
  const list = (j.matches || []).filter((m) => !m.esd || m.esd > now - 2 * 3600e3)
    .sort((a, b) => b.pFavCb - a.pFavCb).slice(0, 60);
  const P = (x) => (x == null ? '—' : '%' + (x * 100).toFixed(1));
  const st = j.stats || {};
  let h = `<div class="guyar"><b>Nesine İY/MS sürpriz sıralaması.</b> Maçlar <b>favorinin geri dönüşü</b> (İY geride → maçı alır) ihtimaline göre sıralı. Model 172 bin maçtan (Nesine oranları): belirleyici olan favorinin gücü ve <b>2,5 üst</b> olasılığı; en üst dilim tabanın ~1,3 katı sık dönüyor (en fazla ~%4-5).<br>
  ⚠️ <b>Kanıt:</b> Nesine bu ihtimali zaten fiyatlıyor (model ile Nesine oranı korelasyonu ${st.kor || '0,95'}). Şu anki bültende dönüş oranı modelin başabaşını geçen maç: <b>${st.deger != null ? st.deger : 0}</b>/${j.count || list.length}; ortanca beklenen getiri ${st.evMed || '−%28'}. <b>🎯 Tavan kuralı</b> (bir taraf 34+, diğeri düşük): düşük taraf her zaman favorinin dönüşüdür; daha sık gelir ama daha az öder. Gerçek getirisi bundan sonra kaydedilen Nesine oranlarıyla ölçülüyor. Asıl fırsat <b>canlıda</b>: favori İY'de geride kalırsa Maçlar listesinde 🔴 uyarı çıkar. Bahis önerisi değil.</div>`;
  if (!list.length) { out.innerHTML = h + '<div class="empty">Nesine verisi yok (bülten çekilemedi).</div>'; return; }
  h += '<div class="glist">';
  for (const m of list) {
    const ev = m.oFav ? m.pFavCb * m.oFav - 1 : null;
    const kur = m.kural ? `<span class="gbadge kural">🎯 TAVAN ${m.kural.secim} @${m.kural.oran}</span>` : '';
    const f2 = (x) => (x ? x.toFixed(2) : '-');
    h += `<div class="gcard ncard">
      <div class="gtop"><span class="gtime">${esc((m.d || '').slice(0, 5))} ${esc(m.t || '')}</span><span class="gbadge don">${m.favKey} ADAYI</span>${kur}</div>
      <div class="gteams">${esc(m.home)} – ${esc(m.away)}</div>
      <div class="gleague">${esc(m.lig)} · MS ${(m.ms || []).map(f2).join(' / ')}${m.ou ? ' · 2,5 A/Ü ' + m.ou.map(f2).join(' / ') : ''}</div>
      <div class="gstats"><span>favori dönüşü <b>${P(m.pFavCb)}</b></span><span>Nesine ${m.favKey} <b>${m.oFav || '—'}</b></span><span>başabaş <b>${m.bbFav}</b></span><span>beklenen getiri <b>${ev == null ? '—' : (ev >= 0 ? '+' : '−') + Math.abs(Math.round(ev * 100)) + '%'}</b></span><span class="gsub">zayıf dönüşü ${P(m.pDogCb)} · ${m.dogKey} ${m.oDog || '—'}</span></div>
      ${nesineMarkets(m)}
    </div>`;
  }
  out.innerHTML = h + '</div>';
}

async function renderEvev() {
  const out = $('#golluOut');
  if (!S.evev) {
    out.innerHTML = '<div class="empty">Evet/Evet adayları yükleniyor…</div>';
    try {
      const r = await fetch('data/evev.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      S.evev = await r.json();
    } catch (e) { out.innerHTML = '<div class="empty">Yüklenemedi: ' + esc(e.message || e) + '</div>'; return; }
  }
  const j = S.evev;
  const now = Date.now();
  const list = (j.matches || []).filter((m) => !m.esd || m.esd > now - 2 * 3600e3).slice(0, 80);
  const P = (x) => (x == null ? '—' : '%' + (x * 100).toFixed(1).replace('.', ','));
  const f2 = (x) => (x ? x.toFixed(2) : '-');
  let h = `<div class="guyar"><b>Evet/Evet</b> = 1. yarıda <b>KG Var</b> ve 2. yarıda <b>KG Var</b> (iki takım her iki yarıda da gol atar).<br>
  <b>Daraltılmış liste (08.12):</b> Nesine'nin <b>İY KG Var</b> ve <b>2. Yarı KG Var</b> oranlarından hesaplanan olasılıkların çarpımı <b>≥%12</b> olan maçlar, en yüksekten. Oranı olmayan maçta arşiv olasılığı ≥%13 aranır.<br>
  ⚠️ <b>Gerçek sonuçlar (28.11–07.12, sonucu bulunan 73 tekil maç):</b> eski geniş liste 6/73 (%8, ~12'de 1) tuttu. Bu filtreyi geçenler 4/19 (%21, ~5'te 1), geçemeyenler 2/53 (%4). Örneklem çok küçük, eşik aynı veride seçildi, isabetlerin 3'ü Norveç ligi; doğrulayıcıya göre piyasanın kendi fiyatının üstünde isabet kanıtı yok. Filtre listeyi kısaltır ama 5 maçtan 4'ü yine yatar. Tutma oranı ileriye dönük izleniyor. <b>Adil oran</b> = 1 / olasılık; Nesine Evet/Evet oranı bunun altındaysa değer yok. Bahis önerisi değil. (Geniş liste: ${j.genis || '-'} maç.)</div>`;
  if (!list.length) { out.innerHTML = h + '<div class="empty">Şu an aday yok (' + (j.taranan || 0) + ' maç tarandı).</div>'; return; }
  h += '<div class="glist">';
  for (const m of list) {
    h += `<div class="gcard ncard">
      <div class="gtop"><span class="gtime">${esc((m.d || '').slice(0, 5))} ${esc(m.t || '')}</span><span class="gbadge evev">EVET / EVET</span></div>
      <div class="gteams">${esc(m.home)} – ${esc(m.away)}</div>
      <div class="gleague">${esc(m.lig)}${m.ms ? ' · MS ' + m.ms.map(f2).join(' / ') : ''} · KG Var ${f2(m.kg[0])} · 2,5 Üst ${f2(m.ou[1])}</div>
      <div class="gstats"><span>İY KG×2Y KG <b>${P(m.pp)}</b></span><span>adil oran <b>${m.pp ? (1 / m.pp).toFixed(2) : m.adil}</b></span><span class="gsub">(İY KG ${P(m.pIy)} · 2Y KG ${P(m.p2y)} · arşiv ${P(m.p)})</span></div>
    </div>`;
  }
  out.innerHTML = h + '</div>';
}

async function renderAyna() {
  const out = $('#golluOut');
  if (!S.ayna) {
    out.innerHTML = '<div class="empty">Ayna fikstürler yükleniyor…</div>';
    try {
      const r = await fetch('data/ayna.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      S.ayna = await r.json();
    } catch (e) { out.innerHTML = '<div class="empty">Yüklenemedi: ' + esc(e.message || e) + '</div>'; return; }
  }
  const j = S.ayna, today = addDays(0);
  const list = (j.matches || []).filter((m) => m.date >= today);
  const f2 = (x) => (x ? Number(x).toFixed(2) : '-');
  const son = (L) => L.map((g) => `${dShort(g.d)} ${esc(g.opp)} ${g.home ? '(e)' : '(d)'} <b>${esc(g.skor)}</b> ${g.r}${g.iy ? ' <small>İY ' + esc(g.iy) + '</small>' : ''}`).join(' → ');
  let h = `<div class="guyar"><b>Ayna fikstür</b> = iki takımın ligdeki <b>son 2 rakibi aynı, sırası ters</b> (ev: X → Y, deplasman: Y → X) ve şimdi karşılaşıyorlar.<br>
  ⚠️ <b>Test sonucu:</b> Maçkolik arşivindeki 818 ayna maçında 1/2 <b>%1,7</b> geldi (benzer oranlı maçlarda %2,1); ev sahibi de daha sık kaybetmedi. Doğrulayıcı onayladı: bu desen <b>dönüş ya da ev yenilgisi sinyali değil</b>, yalnızca takip listesi. Kapsam: sitenin 20 ligi (Brezilya yok). Bahis önerisi değil.</div>`;
  if (!list.length) { out.innerHTML = h + '<div class="empty">Şu an ayna fikstür yok (' + (j.taranan || 0) + ' yaklaşan maç tarandı).</div>'; return; }
  h += '<div class="glist">';
  for (const m of list) {
    const d = m.date === today ? 'Bugün ' + esc(m.t || '') : dShort(m.date) + ' ' + esc(m.t || '');
    h += `<div class="gcard">
      <div class="gtop"><span class="gtime">${d}</span><span class="gbadge don">AYNA</span></div>
      <div class="gteams">${esc(m.homeName)} – ${esc(m.awayName)}</div>
      <div class="gleague">${esc(m.lig)}${m.ms ? ' · MS ' + m.ms.map(f2).join(' / ') : ''}${m.o12 ? ' · 1/2 ' + f2(m.o12) + ' · 2/1 ' + f2(m.o21) : ''}</div>
      <div class="gstats" style="display:block"><div>${esc(m.homeName)}: ${son(m.evSon)}</div><div>${esc(m.awayName)}: ${son(m.depSon)}</div></div>
    </div>`;
  }
  out.innerHTML = h + '</div>';
}

async function renderFikstur() {
  const out = $('#golluOut');
  if (!S.fikstur) {
    out.innerHTML = '<div class="empty">Fikstür takibi yükleniyor…</div>';
    try {
      const r = await fetch('data/fikstur.json?t=' + Date.now(), { cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      S.fikstur = await r.json();
    } catch (e) { out.innerHTML = '<div class="empty">Yüklenemedi: ' + esc(e.message || e) + '</div>'; return; }
  }
  const j = S.fikstur, today = addDays(0);
  const list = (j.matches || []).filter((m) => m.date >= today);
  const f2 = (x) => (x ? Number(x).toFixed(2) : '-');
  const pc = (x) => (x == null ? '-' : '%' + (100 * x).toFixed(1).replace('.', ','));
  const mc = (x) => `${dShort(x.d)} ${x.yer} ${esc(x.rakip)} İY ${esc(x.iy)} MS <b>${esc(x.ms)}</b> <small>(${esc(x.iyms)})</small>`;
  let h = `<div class="guyar"><b>Fikstür takibi</b>: İY/MS oranı olan maçlarda iki takımın <b>son 10 sezon</b> dönüş (1/2 · 2/1) geçmişi, dönüşün geldiği <b>hafta</b> ve <b>önceki maç</b>, H2H, bu sezon <b>ortak rakip zinciri</b> (aynı skor ya da dönüş) ve skor yankısı.<br>
  ⚠️ <b>Test sonucu (45.719 maç):</b> temel dönüş %4,97; son maçta dönüş %5,35, H2H dönüşü %5,31, aynı hafta %5,12, ortak rakip zinciri %5,79, skor yankısı %4,42. Hiçbiri anlamlı fark yaratmıyor. Sıralama oranın marjı temizlenmiş olasılığına göre. Takip listesidir, bahis önerisi değil.</div>`;
  if (!list.length) { out.innerHTML = h + '<div class="empty">Şu an İY/MS oranlı, arşivde eşleşen maç yok.</div>'; return; }
  h += '<div class="glist">';
  for (const m of list.slice(0, 40)) {
    const d = m.date === today ? 'Bugün ' + esc(m.t || '') : dShort(m.date) + ' ' + esc(m.t || '');
    const tk = (t) => `<div><b>${esc(t.ad)}</b>: ${t.mac} maç, ${t.donus} dönüş (${pc(t.oran)}, ${t.cevirdi} çevirdi) · sıradaki hafta ${t.siradakiHafta}${t.sonMacDonus ? ' · <b>son maçı dönüş</b>' : ''}<br><small>dönüş haftaları: ${t.haftalar.map((w) => 'h' + w[0] + (w[1] > 1 ? '×' + w[1] : '')).join(', ') || '-'}</small>${t.donusler.map((x) => `<br><small>↳ ${esc(x.sezon)} h${x.hafta} ${mc(x.mac)} [${esc(x.sonuc)}] · önceki: ${x.onceki ? mc(x.onceki) : '-'}</small>`).join('')}</div>`;
    const zin = m.zincir.map((z) => `<div><small>🔗 ${esc(z.rakip)}: ${mc(z.ev)} ‖ ${mc(z.dep)}${z.ayniSkor ? ' · <b>aynı skor</b>' : ''}${z.donus[0] || z.donus[1] ? ' · <b>dönüş</b>' : ''}</small></div>`).join('');
    h += `<div class="gcard">
      <div class="gtop"><span class="gtime">${d}</span><span class="gbadge don">1/2 ${pc(m.p12)} · 2/1 ${pc(m.p21)}</span></div>
      <div class="gteams">${esc(m.homeName)} – ${esc(m.awayName)}</div>
      <div class="gleague">${esc(m.lig)}${m.ms ? ' · MS ' + m.ms.map(f2).join(' / ') : ''} · 1/2 ${f2(m.o12)} · 2/1 ${f2(m.o21)}${m.marj != null ? ' · marj %' + Math.round(100 * m.marj) : ''}${m.skorYankisi ? ' · skor yankısı' : ''}</div>
      <div class="gstats" style="display:block">${tk(m.takim.ev)}${tk(m.takim.dep)}
        <div><small>H2H${m.h2hDonus ? ' (dönüş var)' : ''}: ${m.h2h.map(mc).join(' · ') || '-'}</small></div>${zin}</div>
    </div>`;
  }
  out.innerHTML = h + '</div>';
}

function renderGollu(filter) {
  if (filter === 'fikstur') {
    S.gfilter = filter;
    $$('#fnav button').forEach((b) => b.classList.toggle('on', b.dataset.f === filter));
    renderFikstur();
    return;
  }
  if (filter === 'ayna') {
    S.gfilter = filter;
    $$('#fnav button').forEach((b) => b.classList.toggle('on', b.dataset.f === filter));
    renderAyna();
    return;
  }
  if (filter === 'evev') {
    S.gfilter = filter;
    $$('#fnav button').forEach((b) => b.classList.toggle('on', b.dataset.f === filter));
    renderEvev();
    return;
  }
  if (filter === 'nsurp') {
    S.gfilter = filter;
    $$('#fnav button').forEach((b) => b.classList.toggle('on', b.dataset.f === filter));
    renderNesine();
    return;
  }
  S.gfilter = filter;
  $$('#fnav button').forEach((b) => b.classList.toggle('on', b.dataset.f === filter));
  const v = GVIEWS[filter] || GVIEWS.gollu;
  const today = addDays(0);
  let list = (S.gollu || []).filter((m) => m.date >= today).filter(v.filter).sort(v.sort);
  if (v.cap) list = list.slice(0, v.cap);
  const P = (x) => (x == null ? '—' : '%' + Math.round(x * 100));
  let h = `<div class="guyar">${v.warn}</div>`;
  if (!list.length) { h += '<div class="empty">Bu taramada uygun maç yok.</div>'; $('#golluOut').innerHTML = h; return; }
  h += '<div class="glist">';
  list.forEach((m, i) => {
    const d = m.date === today ? 'Bugün ' + esc(m.time) : dShort(m.date) + ' ' + esc(m.time);
    let badge, stats;
    if (filter === 'g6') {
      badge = '<span class="gbadge g6">6+ GOL</span>';
      stats = `<span>6+ gol <b>${P(m.p6)}</b> <small>(${esc(m.p6s)})</small></span><span>benzer maç başı <b>${m.avgGoals.toFixed(2)}</b></span><span>çok gollü <b>${esc(m.g6)}</b></span>`;
    } else if (filter === 'iy12') {
      badge = '<span class="gbadge don">1/2 ADAYI</span>' + euroTag(m);
      stats = `<span>deplasman favori <b>${m.a.toFixed(2)}</b></span><span>İY\'de geride kalırsa izle → 1/2</span>${euroStat(m)}`;
    } else if (filter === 'iy21') {
      badge = '<span class="gbadge don">2/1 ADAYI</span>' + euroTag(m);
      stats = `<span>ev favori <b>${m.h.toFixed(2)}</b></span><span>İY\'de geride kalırsa izle → 2/1</span>${euroStat(m)}`;
    } else if (filter === 'iykg') {
      badge = '<span class="gbadge iykg">İY KG VAR</span>';
      stats = `<span>İY KG <b>${P(m.iyKg)}</b></span><span>İY 0.5 Üst <b>${P(m.iy05)}</b></span><span>KG Var <b>${P(m.kg)}</b></span>`;
    } else if (filter === 'evev') {
      badge = '<span class="gbadge evev">EVET / EVET</span>';
      stats = `<span>Evet/Evet <b>${P(m.evEv)}</b></span><span>3.5 Üst <b>${P(m.o35)}</b></span><span>İY 1.5 <b>${P(m.iy15)}</b></span><span>İY var <b>${P(m.iy05)}</b></span>`;
    } else {
      badge = m.kind === 'kg' ? '<span class="gbadge kg">KG VAR GÜÇLÜ</span>' : '<span class="gbadge strong">GÜÇLÜ GOLLÜ</span>';
      stats = `<span>2.5 Üst <b>${P(m.o25)}</b></span><span>KG Var <b>${P(m.kg)}</b></span><span>İY 0.5 Üst <b>${P(m.iy05)}</b></span><span>maç başı <b>${m.avgGoals.toFixed(2)}</b> gol</span>`;
    }
    h += `<div class="gcard" data-i="${i}">
      <div class="gtop"><span class="gtime">${d}</span>${badge}</div>
      <div class="gteams">${esc(m.homeName)} – ${esc(m.awayName)}</div>
      <div class="gleague">${esc(m.country || '')}${m.country ? ' · ' : ''}${esc(m.leagueName || m.league)} · oran ${o2(m.h)} / ${o2(m.d)} / ${o2(m.a)}</div>
      <div class="gstats">${stats}<span class="gsub">(${m.found} benzer maç)</span></div>
    </div>`;
  });
  h += '</div>';
  $('#golluOut').innerHTML = h;
  $('#golluOut').querySelectorAll('.gcard').forEach((el) => el.addEventListener('click', () => {
    const m = list[+el.dataset.i];
    switchView('analiz');
    pick(m);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }));
}

async function run() {
  const h = +$('#iH').value, d = +$('#iD').value, a = +$('#iA').value;
  if (!(h > 1 && d > 1 && a > 1)) { toast('1, X ve 2 oranlarını gir.'); return; }
  const m = S.sel; // seçili maçın takımları korunur (gol modeli için)
  const input = { h, d, a, o: +$('#iO').value || 0, u: +$('#iU').value || 0 };
  if (m) Object.assign(input, { home: m.home, away: m.away, homeName: m.homeName, awayName: m.awayName });
  const o = opts();
  store.set('om_web_opts', JSON.stringify(o));
  $('#out').innerHTML = '<div class="res"><div class="sub" style="color:#8a8579">Benzer maçlar aranıyor…</div></div>';
  try {
    const r = await post('/api/panel', { input, options: o });
    S.last = { r, m };
    $('#out').innerHTML = render(r, m);
    if (window.innerWidth < 900) $('#out').scrollIntoView({ behavior: 'smooth' });
  } catch (e) {
    $('#out').innerHTML = `<div class="res"><div class="verd"><div class="v">Hata</div><div class="s">${esc(e.message)}</div></div></div>`;
  }
}

function render(r, m) {
  const st = r.stats, md = r.model, I = r.input;
  const mk = I.h > 1 ? (() => { const s = 1 / I.h + 1 / I.d + 1 / I.a; return { h: 1 / I.h / s, d: 1 / I.d / s, a: 1 / I.a / s }; })() : null;
  const ouP = I.o > 1 && I.u > 1 ? (1 / I.o) / (1 / I.o + 1 / I.u) : (I.o > 1 ? Math.min(0.97, 1 / I.o / 1.05) : null);
  const home = (m && m.homeName) || I.homeName || (md && md.home) || 'Ev sahibi';
  const away = (m && m.awayName) || I.awayName || (md && md.away) || 'Deplasman';
  const live = m && m.status === 'live';

  /* kartlar: tarihsel % · adil oran · piyasa (bwin/2.5) ya da model ile kıyas */
  const ref = { o25: ouP != null ? { p: ouP, t: 'piyasa' } : null, u25: ouP != null ? { p: 1 - ouP, t: 'piyasa' } : null };
  const card = (k, title, c) => {
    let cmp = '';
    const rf = ref[k] || (md && md[k] != null ? { p: md[k], t: 'model' } : null);
    if (rf) {
      const diff = (c.p - rf.p) * 100;
      cmp = `${rf.t} ${P1(rf.p)} · <b class="${diff >= 0 ? 'u' : 'd'}">${diff >= 0 ? '+' : ''}${diff.toFixed(1)}</b> ${diff >= 0 ? 'tarihsel üstün' : rf.t + ' üstün'}`;
    } else cmp = `genel ${P1(r.base[k])}`;
    return `<div class="c4"><div class="k">${title}</div><div class="v">${P1(c.p)}</div>
      <div class="n">${c.k}/${c.n} maç · <b>${fair(c.p)}</b></div>
      <div class="bar"><i style="width:${Math.round(c.p * 100)}%"></i></div><div class="cmp">${cmp}</div></div>`;
  };

  /* değer fırsatları: bwin 1-X-2 ve 2.5 oranlarına göre tarihsel fazla */
  const val = [];
  const addV = (lbl, odd, hp, mp) => { if (odd > 1 && mp != null && hp - mp >= 0.05) val.push({ lbl, odd, hp, mp, e: hp - mp }); };
  if (mk) { addV('MS 1', I.h, st.res.h, mk.h); addV('MS X', I.d, st.res.d, mk.d); addV('MS 2', I.a, st.res.a, mk.a); }
  if (ouP != null) { addV('2.5 ÜST', I.o, st.o25.p, ouP); addV('2.5 ALT', I.u, st.u25.p, 1 - ouP); }
  val.sort((x, y) => y.e - x.e);

  const trend = (list, den, ml) => {
    const mx = Math.max(...list.map((x) => x.p), 0.01);
    return list.slice(0, 8).map((x) => {
      const mp = ml ? ml.find((y) => y.s === x.score) : null;
      return `<div class="trow"><span class="dot"></span><span class="s">${esc(x.score)}</span>
        <span class="tb"><i style="width:${(x.p / mx) * 100}%"></i></span><span class="p">${P1(x.p)}</span><span class="c">${x.count}</span>
        <span class="md">${mp ? 'model ' + P1(mp.p) : ''}</span></div>`;
    }).join('') || '<div class="hs">veri yok</div>';
  };

  const hf = [...r.htftAll].sort((x, y) => y.p - x.p);
  const hfMax = Math.max(...hf.map((x) => x.p), 0.01);
  const hfRows = hf.map((x) => `<div class="trow"><span class="dot"></span><span class="s">${x.k}</span>
      <span class="tb"><i style="width:${(x.p / hfMax) * 100}%"></i></span><span class="p">${P1(x.p)}</span><span class="c">${x.count}</span>
      <span class="md">${x.model != null ? 'model ' + P1(x.model) : ''}</span></div>`).join('');

  const x12 = (k, lbl, hp, odd, mp) => `<div class="x12"><b>${k}</b><span class="d">${lbl}${mp != null ? ` · piyasa ${P1(mp)}` : ''}${md ? ` · model ${P1(md.res[k === '1' ? 'h' : k === 'X' ? 'd' : 'a'])}` : ''}</span><span class="p">${P1(hp)}</span><b>${o2(odd)}</b></div>`;

  const hit = (v, t) => (Math.abs(v - t) < 0.005 ? ' class="eq"' : '');
  const rows = r.rows.map((x) => `<tr class="${x.rocket ? 'g6' : ''}"><td class="dt">${dTxt(x.date)}</td><td class="l">${esc(x.league)}</td>
      <td class="match">${esc(x.home)} - ${esc(x.away)}${x.rocket ? ' 🚀' : ''}</td><td><span class="pill">${esc(x.ht || '—')}</span></td>
      <td><span class="ms">${esc(x.ft)}</span></td><td>${esc(x.htft || '—')}</td>
      <td${hit(x.o1, I.h)}>${o2(x.o1)}</td><td${hit(x.oX, I.d)}>${o2(x.oX)}</td><td${hit(x.o2, I.a)}>${o2(x.o2)}</td>
      <td>${o2(x.under25)}</td><td>${o2(x.over25)}</td></tr>`).join('');
  const mrows = r.rows.map((x) => `<div class="hrow${x.rocket ? ' g6' : ''}"><div class="a"><span>${dTxt(x.date)}</span><span>${esc(x.league)}</span></div>
      <div class="b"><span class="h">${esc(x.home)}</span><span class="sc"><span class="ms">${esc(x.ft)}</span><small>İY ${esc(x.ht || '—')} · ${esc(x.htft || '')}</small></span><span>${esc(x.away)}${x.rocket ? ' 🚀' : ''}</span></div>
      <div class="c"><span${hit(x.o1, I.h)}>1 ${o2(x.o1)}</span><span${hit(x.oX, I.d)}>X ${o2(x.oX)}</span><span${hit(x.o2, I.a)}>2 ${o2(x.o2)}</span><span>A ${o2(x.under25)}</span><span>Ü ${o2(x.over25)}</span></div></div>`).join('');

  const v = r.verdict;
  const vtxt = v.label.split(' — ');
  return `<div class="res">
    <div class="rhead">
      <div>
        <div class="t">${live ? '<span class="badge-live">CANLI</span>' : ''}${esc(home)} – ${esc(away)}${live && m.hg != null ? ` <span class="lsc">${m.hg}-${m.ag} · ${esc(m.clock)}</span>` : ''}</div>
        <div class="sub">${m ? `${esc(m.country || '')} · ${esc(m.leagueName || '')} · ${dTxt(m.date)} ${esc(m.time || '')} · ` : ''}<b>${m && m.oddsSource ? esc(m.oddsSource) : 'oran'}</b></div>
      </div>
      <div class="rodds"><span><i>1</i>${o2(I.h)}</span><span><i>X</i>${o2(I.d)}</span><span><i>2</i>${o2(I.a)}</span>${I.o ? `<span><i>2.5 Ü</i>${o2(I.o)}</span>` : ''}${I.u ? `<span><i>2.5 A</i>${o2(I.u)}</span>` : ''}</div>
    </div>

    <div class="verd ${v.tone}"><div class="v">${esc(vtxt[0])}${vtxt[1] ? ` <span>— ${esc(vtxt[1])}</span>` : ''}</div>
      <div class="s">2.5 üst ${P1(st.o25.p)} — alt ${P1(st.u25.p)} (${r.found} benzer maç) · KG var ${P1(st.kg.p)} · İY 0.5 üst ${P1(st.iy05.p)} · maç başı ${st.avgGoals.toFixed(2)} gol${v.side ? ' · ' + esc(v.side) : ''}</div></div>

    <div class="sect"><h3>${r.found} Maçlık İstatistik Paneli</h3>
      <div class="hs">${r.found} benzer maç${mk ? ` · bwin: 1 ${P1(mk.h)} · X ${P1(mk.d)} · 2 ${P1(mk.a)}` : ''}${ouP != null ? ` · 2.5 üst ${P1(ouP)}` : ''} · % = benzer maçlarda gerçekleşme sıklığı · yanındaki oran = adil oran</div>
      <div class="cards">
        ${card('iy05', 'İY 0.5 Üst', st.iy05)}${card('iy15', 'İY 1.5 Üst', st.iy15)}${card('kg', 'KG Var', st.kg)}${card('o25', '2.5 Üst', st.o25)}
        ${card('o35', '3.5 Üst', st.o35)}${card('o15', '1.5 Üst', st.o15)}${card('u25', '2.5 Alt', st.u25)}${card('kg25', 'KG + 2.5 Üst', st.kg25)}
      </div></div>

    ${val.length ? `<div class="sect"><h3>Oran Bandında Tarihsel Sıklık</h3><div class="hs">aynı oran dizilimindeki geçmiş maçlarda ne sıklıkta gerçekleşti — bilgi amaçlı, bahis önerisi değil</div><div class="box">
      ${val.map((x) => `<div class="vrow"><b>${x.lbl}</b><span class="o">${o2(x.odd)}</span><span class="d">tarihsel ${P1(x.hp)} · piyasa ${P1(x.mp)}</span></div>`).join('')}
    </div>
    <div class="hs" style="margin-top:6px">Not: Bu sapmalara bahis, geçmiş walk-forward testte ortalama −%14 getirdi. Sıklık farkı tek başına kazanç anlamına gelmez.</div></div>` : ''}

    <div class="sect two">
      <div><h3>İlk Yarı Skor Trendi</h3><div class="box">${trend(st.htTrend, st.htN, md && md.htScores)}</div></div>
      <div><h3>Maç Sonu Skor Trendi</h3><div class="box">${trend(st.ftTrend, st.n, md && md.ftScores)}</div></div>
    </div>

    <div class="sect two">
      <div><h3>İY / MS Kombinasyonları</h3><div class="box">${hfRows}</div></div>
      <div><h3>1X2 ve Gol Beklentisi</h3><div class="box">
        ${x12('1', 'ev sahibi', st.res.h, I.h, mk && mk.h)}${x12('X', 'beraberlik', st.res.d, I.d, mk && mk.d)}${x12('2', 'deplasman', st.res.a, I.a, mk && mk.a)}
        <div class="hs" style="margin:10px 0 0">${ouP != null ? `Marj temizlenmiş 2.5 üst olasılığı: <b>${P1(ouP)}</b> · ` : ''}benzer maçlarda maç başı <b>${st.avgGoals.toFixed(2)}</b> gol${md ? ` · model beklenen gol <b>${md.lambda.home.toFixed(2)} – ${md.lambda.away.toFixed(2)}</b>` : ''} · 6+ gol 🚀 ${st.g6.k}/${st.g6.n}</div>
      </div></div>
    </div>

    ${md ? `<div class="sect"><h3>Model Adil Oranları</h3><div class="hs">takımların gol gücünden hesaplanır (bwin oranı değildir)</div>
      <div class="lbl2">İY/MS</div><div class="chips">${['1/1', '1/X', '1/2', 'X/1', 'X/X', 'X/2', '2/1', '2/X', '2/2'].map((k) => `<span>${k}<b>${fair(md.htft[k])}</b></span>`).join('')}</div>
      <div class="lbl2">Skor (en olası 12)</div><div class="chips">${md.ftScores.map((x) => `<span>${x.s}<b>${fair(x.p)}</b></span>`).join('')}</div>
      <div class="lbl2">İlk yarı skor</div><div class="chips">${md.htScores.map((x) => `<span>${x.s}<b>${fair(x.p)}</b></span>`).join('')}</div></div>` : ''}

    <div class="sect"><h3>Geçmiş Maçlar</h3>
      <div class="tbl"><table class="hist"><thead><tr><th>Tarih</th><th class="l">Lig</th><th class="l">Maç</th><th>İY</th><th>MS</th><th>İY/MS</th><th>1</th><th>X</th><th>2</th><th>2.5 Alt</th><th>2.5 Üst</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="cards-m">${mrows}</div>
    </div>

    <div class="rfoot"><b>Yöntem:</b> bwin 1-X-2 (ve 2.5) oranı aynı ya da en yakın geçmiş maçlar bulunur${r.options.match === 'exact' ? '; en az 2 oranı birebir aynı olanlar önce gelir' : ''}. Turuncu oran = birebir aynı.
      <b>Kaynak:</b> canlı oran DraftKings (ESPN) · geçmiş eşleşme bwin arşivi, ${(S.meta.matches || 0).toLocaleString('tr-TR')} maç (16 lig, 2004–). ${esc(r.notes.join(' '))}
      <b>Not:</b> geçmiş performans geleceğin garantisi değildir · 18+</div>
  </div>`;
}

/* ------------------------------------------------------------------ */

async function boot() {
  try {
    S.meta = await api('/api/meta');
    $('#eyebrow').textContent = `CANLI ORAN · ${S.meta.matches.toLocaleString('tr-TR')} MAÇLIK ARŞİV`;
    $('#splash').classList.add('off');
    $('#sfoot').textContent = 'canlı veri yükleniyor…';

    // ayarlar (küçük satır)
    const sv = JSON.parse(store.get('om_web_opts') || '{}');
    $('.manual').insertAdjacentHTML('beforeend', `<div class="opts">
      <label>Eşleşme <select id="oMatch"><option value="exact">Birebir (2 oran aynı)</option><option value="near">En yakın oran</option></select></label>
      <label>Maç sayısı <select id="oCount"><option>10</option><option selected>20</option><option>30</option><option>50</option></select></label>
      <label>bwin oranı <select id="oLine"><option value="open">Açılış</option><option value="close">Kapanış (2019–)</option></select></label>
      <label><input type="checkbox" id="oLow"> Düşük skorlu ligleri hariç tut</label></div>`);
    if (sv.match) $('#oMatch').value = sv.match;
    if (sv.count) $('#oCount').value = String(sv.count);
    if (sv.line) $('#oLine').value = sv.line;
    if (sv.excludeLow) $('#oLow').checked = true;

    $('#go').addEventListener('click', run);
    $$('#vnav button').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.v)));
    $$('#fnav button').forEach((b) => b.addEventListener('click', () => renderGollu(b.dataset.f)));
    ['#iH', '#iD', '#iA', '#iO', '#iU'].forEach((s) => $(s).addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); }));
    $$('#dtabs button').forEach((b) => b.addEventListener('click', () => {
      S.tab = b.dataset.d; $$('#dtabs button').forEach((x) => x.classList.toggle('on', x === b)); renderList();
    }));
    $('#q').addEventListener('input', (e) => { S.q = e.target.value; renderList(); });
    $('#sideToggle').addEventListener('click', () => $('#side').classList.add('open'));
    document.addEventListener('click', (e) => {
      if (window.innerWidth < 900 && $('#side').classList.contains('open') && !e.target.closest('#side') && !e.target.closest('#sideToggle')) $('#side').classList.remove('open');
    });

    if (window.PusulaDonus) window.PusulaDonus.start();
    await loadList(false);          // önce hızlı liste (bwin fikstür + bülten)
    loadList(true).then(() => {      // sonra canlı skorlar
      if (!S.items.some((m) => m.date === addDays(0)) && S.items.length) { S.tab = 'week'; $$('#dtabs button').forEach((x) => x.classList.toggle('on', x.dataset.d === 'week')); renderList(); }
    });
    // canlı skorları 90 sn'de bir yenile
    setInterval(async () => {
      if (document.hidden) return;
      const prevSel = S.sel ? keyOf(S.sel) : null;
      await loadList(true);
      if (prevSel) {
        const again = S.items.find((m) => keyOf(m) === prevSel);
        if (again) { S.sel = again; renderList(); if (S.last) { $('#out').innerHTML = render(S.last.r, again); } }
      }
    }, 90000);
  } catch (e) {
    $('#splashMsg').textContent = 'Yüklenemedi: ' + e.message;
  }
}

boot();
