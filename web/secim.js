'use strict';
/* Pusula — Günün Seçimleri: 3.5 Üst · 6+ Gol · Evet/Evet · İY KG Var · 2/1 · 1/2 (data/secim.json) */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const P = (x) => '%' + (100 * x).toFixed(1).replace('.', ',');
  const BIR = (x) => (x > 0 ? (x >= 0.5 ? '' : `${Math.round(1 / x)} maçta 1`) : '');
  const SIRA = ['ust35', 'gol6', 'evev', 'iykg', 'd21', 'd12', 'iy22', 'ms22', 'ms33'];
  let ara = '';
  let J = null, aktif = 'hepsi', menuAcik = false;

  function baglam(e) {
    if (!e) return '';
    const t = (x) => (x ? `${esc(x.ad)} son 2 sezon ${x.tuttu}/${x.n} (${P(x.tuttu / x.n)})` : null);
    const s = [t(e.ev), t(e.dep)].filter(Boolean);
    return s.length ? `<div class="ek">📚 Arşiv: ${s.join(' · ')}</div>` : '';
  }

  function kart(k, v) {
    const g = v.liste[0];
    if (!g) return `<div class="kutu"><div class="etk">${esc(v.ad)}</div><div class="bos">Önümüzdeki 24 saatte bu seçenek için oran açılmış maç yok.</div></div>`;
    const kr = J.karne[k];
    let h = `<div class="kutu gun"><div class="etk">${esc(v.ad)} · günün seçimi</div>
      <div class="mac">${esc(g.ev)} – ${esc(g.dep)}</div>
      <div class="lig">${esc(g.saat)} · ${esc(g.lig)}</div>
      <div class="sayi"><div>Oran<b>${g.oran.toFixed(2)}</b></div><div>Gerçekçi ihtimal<b>${P(g.p)}</b></div><div>Adil oran<b>${g.adil.toFixed(2)}</b></div><div>Taranan<b>${v.aday} maç</b></div></div>
      ${g.pTarih != null ? `<div class="ek">📊 Oranın söylediği ${P(g.pPiyasa)} · geçmişte bu profildeki maçlar ${P(g.pTarih)} · birleşik ${P(g.p)}${BIR(g.p) ? ' (' + BIR(g.p) + ')' : ''}</div>` : ''}
      ${baglam(g.ek)}
      ${g.tabanUstu ? '' : `<div class="uyari">⚠️ Bugünün en iyisi bile gerçekçi alt sınırın (${P(v.taban)}) altında.</div>`}
      ${kr && kr.n ? `<div class="ek">🧾 Karne: ${kr.tuttu}/${kr.n} tuttu (beklenen ${kr.beklenen.toFixed(1)}) · getiri ${kr.getiri >= 0 ? '+' : ''}${kr.getiri.toFixed(1)} birim</div>` : ''}
    </div>`;
    if (v.liste.length > 1) {
      h += `<div class="kutu liste"><div class="etk">Sıradaki en olası ${v.liste.length - 1} maç</div>` + v.liste.slice(1).map((x) =>
        `<div class="satir"><div>${esc(x.ev)} – ${esc(x.dep)}<div class="lig">${esc(x.saat)} · ${esc(x.lig)}</div></div><div class="sag"><b>${x.oran.toFixed(2)}</b><br>${P(x.p)}<div class="lig">oran ${P(x.pPiyasa != null ? x.pPiyasa : x.p)} · geçmiş ${x.pTarih != null ? P(x.pTarih) : '—'}</div></div></div>`).join('') + '</div>';
    }
    return h;
  }

  function karneTablo() {
    const satir = SIRA.map((k) => { const x = J.karne[k]; return x ? `<tr><td>${esc(x.ad)}</td><td>${x.n ? `${x.tuttu}/${x.n} (${P(x.tuttu / x.n)})` : '—'}</td><td>${x.n ? x.beklenen.toFixed(1) : '—'}</td><td class="${x.getiri >= 0 ? 'ok' : 'no'}">${x.n ? (x.getiri >= 0 ? '+' : '') + x.getiri.toFixed(1) : '—'}</td></tr>` : ''; }).join('');
    const son = SIRA.flatMap((k) => (J.karne[k] ? J.karne[k].son.map((s) => ({ ...s, ad: J.karne[k].ad })) : [])).sort((a, b) => (a.gun < b.gun ? 1 : -1)).slice(0, 15)
      .map((s) => `<tr><td>${esc(s.gun.slice(5))}</td><td>${esc(s.ad)}</td><td>${esc(s.mac)}<div class="lig">${esc(s.skor)}</div></td><td class="${s.sonuc ? 'ok' : 'no'}">${s.sonuc ? '✔' : '✘'} ${s.oran.toFixed(2)}</td></tr>`).join('');
    return `<div class="kutu"><div class="etk">Karne — günün seçimleri (otomatik sonuçlanır)</div>
      <table><tr><th>Seçenek</th><th>Tuttu</th><th>Beklenen</th><th>Getiri</th></tr>${satir}</table>
      <div class="not" style="margin-top:6px">Getiri: her seçime 1 birim. Beklenen: seçimlerin ihtimallerinin toplamı. "Tuttu" beklenenin belirgin üstüne çıkmadıkça sistemin piyasadan iyi olduğu söylenemez.</div></div>
      ${son ? `<div class="kutu"><div class="etk">Son sonuçlar</div><table>${son}</table></div>` : '<div class="kutu bos">Henüz sonuçlanan seçim yok.</div>'}`;
  }

  function fiksturCiz() {
    const L = (J.fikstur || []).filter((m) => !ara || (m.ev + ' ' + m.dep + ' ' + m.lig).toLocaleLowerCase('tr').includes(ara));
    const sk = (d) => (d ? d.map((x, i) => `${i === 0 ? '<b>' : ''}${esc(x.s)}${i === 0 ? '</b>' : ''} <span class="lig">${P(x.p)}</span>`).join(' · ') : '—');
    return `<input id="ara" value="${esc(ara)}" placeholder="Takım ya da lig ara…" style="width:100%;padding:9px 12px;border-radius:10px;border:1px solid var(--cizgi);background:var(--kart);color:var(--yazi);font-size:15px;margin-bottom:8px">` +
      `<div class="ek" style="margin:0 0 8px">${L.length} maç · önümüzdeki 24 saat, iddaa bülteninin tamamı</div>` +
      (L.length ? L.map((m) => {
        const o = m.o || {}, g = m.gecmis, f = (v) => (v ? v.map((x) => x.toFixed(2)) : ['–', '–', '–']);
        const ms = f(o.ms), cs = f(o.cs), au = f(o.au), kg = f(o.kg);
        const tab = `<table style="margin-top:6px;font-size:13px;text-align:center"><tr><th>1</th><th>X</th><th>2</th><th>1-X</th><th>1-2</th><th>X-2</th><th>2,5A</th><th>2,5Ü</th><th>KG V</th><th>KG Y</th></tr>
          <tr><td><b>${ms[0]}</b></td><td><b>${ms[1]}</b></td><td><b>${ms[2]}</b></td><td>${cs[0]}</td><td>${cs[1]}</td><td>${cs[2]}</td><td>${au[0]}</td><td>${au[1]}</td><td>${kg[0]}</td><td>${kg[1]}</td></tr></table>`;
        const gs = g && g.n ? `<div class="ek" style="color:var(--yazi)">📚 Aynı oranlı ${g.n} geçmiş maç: MS 1 <b>${P(g.ms1)}</b> · X <b>${P(g.msx)}</b> · 2 <b>${P(g.ms2)}</b> · 2,5 Üst <b>${P(g.ust)}</b> · KG Var <b>${P(g.kg)}</b></div>`
          : (o.ms ? '<div class="ek">📚 Bu oranlarla geçmişte maç yok.</div>' : '');
        return `<div class="kutu"><div class="mac" style="font-size:15.5px">${esc(m.ev)} – ${esc(m.dep)}</div><div class="lig">${esc(m.saat)} · ${esc(m.lig)}</div>${tab}${gs}
          ${m.iy ? `<div class="ek">İY en olası: ${sk(m.iy)}</div>` : ''}${m.ms ? `<div class="ek">MS en olası: ${sk(m.ms)}</div>` : ''}${m.iyms ? `<div class="ek">İY + MS birlikte: ${sk(m.iyms)}</div>` : ''}</div>`;
      }).join('') : '<div class="bos">Eşleşen maç yok.</div>') +
      `<div class="not">Oranlar iddaa resmi bülteninden. "Aynı oranlı geçmiş maç": en az bir MS oranı birebir aynı, diğer ikisi ±0,10 olan maçlar (Maçkolik iddaa arşivi, 2020+); geçmiş dağılımdır, tahmin değildir. Skor ihtimalleri iddaa'nın skor oranlarından (marj temizlenmiş) hesaplanır.</div>`;
  }

  function kuponCiz() {
    const L = J.kuponlar || [], K = J.kuponKarne || {};
    const tl = (x) => x.toLocaleString('tr-TR') + ' TL';
    const durum = (K) => (K.sonuc === 1 ? `<span class="ok">✔ KAZANDI +${tl(K.kazanc)}</span>` : K.sonuc === 0 ? '<span class="no">✘ yattı −100 TL</span>' : K.sonuc === -1 ? 'iptal' : '⏳ bekliyor');
    const bs = (b) => (b.sonuc === 1 ? '<span class="ok">✔</span>' : b.sonuc === 0 ? '<span class="no">✘</span>' : b.sonuc === -1 ? '–' : '⏳');
    let h = `<div class="kutu"><div class="etk">Kupon karnesi (sanal, her kupon 100 TL)</div>
      <div class="sayi"><div>Kupon<b>${K.tutan || 0}/${K.kupon || 0}</b></div><div>Yatan<b>${tl(K.yatan || 0)}</b></div><div>Net<b class="${(K.net || 0) >= 0 ? 'ok' : 'no'}">${(K.net || 0) >= 0 ? '+' : ''}${tl(K.net || 0)}</b></div><div>Tutan maç<b>${K.bacakTutan || 0}/${K.bacak || 0}</b></div></div>
      <div class="ek">Beklenen tutan maç: ${K.bacakBeklenen || 0}. Tutan maç sayısı beklenenin belirgin üstüne çıkarsa sistem piyasadan iyi demektir.</div></div>`;
    if (!L.length) return h + '<div class="kutu bos">Henüz kupon yok.</div>';
    h += L.map((K, i) => `<div class="kutu ${i === 0 && K.sonuc == null ? 'gun' : ''}"><div class="etk">${esc(K.tarih)} · ${K.bacak.length} maç · toplam oran ${K.oran.toLocaleString('tr-TR')} · ${durum(K)}</div>
      ${K.bacak.map((b) => `<div class="satir" style="display:flex;justify-content:space-between;gap:8px;padding:7px 0;border-top:1px solid var(--cizgi)"><div>${bs(b)} <b>${esc(b.ad)}</b><br>${esc(b.ev)} – ${esc(b.dep)}<div class="lig">${esc(b.saat)} · ${esc(b.lig)}${b.skor ? ' · ' + esc(b.skor) : ''}</div></div><div class="sag" style="text-align:right;white-space:nowrap"><b>${b.oran.toFixed(2)}</b><br><span class="lig">${P(b.p)}</span></div></div>`).join('')}
      <div class="ek">100 TL → tutarsa ${tl(K.olasiKazanc)} · kuponun tutma ihtimali yaklaşık ${K.p >= 0.001 ? P(K.p) : '1/' + Math.round(1 / K.p).toLocaleString('tr-TR')}</div></div>`).join('');
    return h + `<div class="not">Kural: her gün 1 kupon, 2–4 maç; her maç farklı bir seçenekten ve farklı bir karşılaşmadan. Maçlar, o seçeneğin gerçekçi alt sınırına göre en güçlü olanlardan seçilir. Kupon ilk maç başlayınca kilitlenir, sonuç otomatik işlenir. Sonucu bulunamayan maç iddaa'daki gibi oran 1 sayılır. Para yatırılmaz, takip amaçlıdır.</div>`;
  }

  /* ---- Oran arama: verilen MS 1-X-2'ye yakın geçmiş maçlar (yalnız Maçkolik/iddaa oran arşivi) ---- */
  const KOVA = {};
  let oa = { q: ['', '', ''], sonuc: null, yuk: false };
  const kova = (b) => KOVA[b] || (KOVA[b] = fetch(`data/oran/b${b}.json`).then((r) => (r.ok ? r.json() : { a: [], r: [] })).catch(() => ({ a: [], r: [] })));
  const sn = (a, b) => (a > b ? '1' : a === b ? 'X' : '2');
  async function oranAra() {
    const q = oa.q.map((x) => parseFloat(String(x).replace(',', '.')));
    if (q.some((x) => !(x > 1))) { oa.sonuc = { hata: 'Üç oranı da girin (ör. 1,96 · 2,62 · 2,80).' }; return ciz(); }
    oa.yuk = true; ciz();
    const T = 10, Q = q.map((x) => Math.round(x * 100));
    const bs = []; for (let b = Math.floor((q[0] - 0.1) * 10 + 1e-9); b <= Math.floor((q[0] + 0.1) * 10 + 1e-9); b++) bs.push(Math.min(Math.max(b, 10), 100));
    const dosyalar = await Promise.all([...new Set(bs)].map(kova));
    const L = [];
    for (const f of dosyalar) for (const r of f.r) {
      const fark = [Math.abs(r[0] - Q[0]), Math.abs(r[1] - Q[1]), Math.abs(r[2] - Q[2])];
      const esit = fark.filter((x) => x === 0).length;
      if (esit && fark.every((x) => x <= T)) L.push({ r, a: f.a, esit, uz: fark[0] + fark[1] + fark[2] });
    }
    L.sort((x, y) => y.esit - x.esit || x.uz - y.uz || y.r[7] - x.r[7]);
    const n = L.length, say = (f) => L.filter(f).length;
    oa.sonuc = n ? { n, liste: L.slice(0, 20),
      ms1: say((x) => x.r[3] > x.r[4]), msx: say((x) => x.r[3] === x.r[4]), ms2: say((x) => x.r[3] < x.r[4]),
      ust: say((x) => x.r[3] + x.r[4] > 2), kg: say((x) => x.r[3] > 0 && x.r[4] > 0) } : { n: 0 };
    oa.yuk = false; ciz();
  }
  function oranAraCiz() {
    const inp = (i, ph) => `<input class="oa" data-i="${i}" inputmode="decimal" value="${esc(oa.q[i])}" placeholder="${ph}" style="width:100%;padding:9px 6px;border-radius:10px;border:1px solid var(--cizgi);background:var(--bg);color:var(--yazi);font-size:16px;text-align:center">`;
    let h = `<div class="kutu" id="oranara"><div class="etk">🔎 Oran arama</div>
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr auto;gap:6px;margin-top:8px;align-items:end">
        <label class="lig">MS 1${inp(0, '1,96')}</label><label class="lig">MS X${inp(1, '2,62')}</label><label class="lig">MS 2${inp(2, '2,80')}</label>
        <button id="oa-btn" style="padding:10px 14px;border-radius:10px;border:0;background:var(--vurgu);color:#111;font-weight:700;font-size:15px">Ara</button></div>`;
    const s = oa.sonuc;
    if (oa.yuk) h += '<div class="ek">aranıyor…</div>';
    else if (s && s.hata) h += `<div class="uyari">${esc(s.hata)}</div>`;
    else if (s && !s.n) h += '<div class="ek">Bu oranlara yakın geçmiş maç bulunamadı (en az bir oran birebir aynı, diğerleri ±0,10).</div>';
    else if (s) {
      const yz = (k) => P(k / s.n);
      h += `<div class="ek">${s.n} geçmiş maç · en az bir oran birebir aynı, diğer ikisi ±0,10</div>
        <table style="margin-top:6px"><tr><th>MS 1</th><th>MS X</th><th>MS 2</th><th>2,5 Alt</th><th>2,5 Üst</th><th>KG Var</th></tr>
        <tr><td><b>${yz(s.ms1)}</b></td><td><b>${yz(s.msx)}</b></td><td><b>${yz(s.ms2)}</b></td><td><b>${yz(s.n - s.ust)}</b></td><td><b>${yz(s.ust)}</b></td><td><b>${yz(s.kg)}</b></td></tr></table>
        <div class="etk" style="margin-top:10px">En yakın ${s.liste.length} maç</div><table>` +
        s.liste.map(({ r, a }) => { const d = String(r[7]); const iy = r[5] >= 0 ? `${r[5]}-${r[6]}` : '–';
          return `<tr><td class="lig">${d.slice(6)}.${d.slice(4, 6)}.${d.slice(2, 4)}</td><td>${esc(a[r[8]])} – ${esc(a[r[9]])}<div class="lig">${esc(a[r[10]])} · ${(r[0] / 100).toFixed(2)} ${(r[1] / 100).toFixed(2)} ${(r[2] / 100).toFixed(2)}</div></td><td style="white-space:nowrap">İY ${iy}<br><b>MS ${r[3]}-${r[4]}</b></td><td>${r[5] >= 0 ? sn(r[5], r[6]) + '/' : ''}${sn(r[3], r[4])}</td></tr>`; }).join('') + '</table>';
    }
    return h + `<div class="not" style="margin-top:6px">Kaynak yalnız Maçkolik/Nesine iddaa oranları arşivi (2020+). Geçmiş dağılımdır, tahmin değildir.</div></div>`;
  }

  function ciz() {
    const sek = [['hepsi', 'Günün seçimleri']].concat(SIRA.map((k) => [k, J.secim[k] ? J.secim[k].ad : k])).concat([['kupon', '🎟️ Kupon'], ['fikstur', '📋 Fikstür'], ['karne', '🧾 Karne']]);
    const akAd = (sek.find(([k]) => k === aktif) || sek[0])[1];
    $('#sek').innerHTML = `<button id="menu-btn" class="on" style="width:100%;text-align:left;display:flex;justify-content:space-between">☰ ${esc(akAd)}<span>${menuAcik ? '▴' : '▾'}</span></button>` +
      (menuAcik ? `<div class="menu">${sek.map(([k, a]) => `<button data-k="${k}" class="${k === aktif ? 'sec' : ''}">${esc(a)}</button>`).join('')}</div>` : '');
    let h = '';
    if (aktif === 'karne') h = karneTablo();
    else if (aktif === 'fikstur') h = fiksturCiz();
    else if (aktif === 'kupon') h = kuponCiz();
    else if (aktif === 'hepsi') {
      const kp = (J.kuponlar || [])[0];
      h = oranAraCiz() + (kp ? `<div class="kutu gun" data-git="kupon"><div class="etk">🎟️ Günün kuponu · ${kp.bacak.length} maç · oran ${kp.oran.toLocaleString('tr-TR')}</div>${kp.bacak.map((b) => `<div class="lig" style="color:var(--yazi);margin-top:4px">${esc(b.ad)}: ${esc(b.ev)} – ${esc(b.dep)} <b>${b.oran.toFixed(2)}</b></div>`).join('')}</div>` : '') + SIRA.map((k) => { const v = J.secim[k]; const g = v && v.liste[0]; if (!g) return ''; return `<div class="kutu ${g.tabanUstu ? 'gun' : ''}" data-git="${k}"><div class="etk">${esc(v.ad)}</div><div class="mac">${esc(g.ev)} – ${esc(g.dep)}</div><div class="lig">${esc(g.saat)} · ${esc(g.lig)}</div><div class="sayi"><div>Oran<b>${g.oran.toFixed(2)}</b></div><div>Gerçekçi<b>${P(g.p)}</b></div>${BIR(g.p) ? `<div>Sıklık<b>${BIR(g.p)}</b></div>` : ''}</div></div>`; }).join('') || '<div class="bos">Önümüzdeki 24 saatte oranı açık maç yok.</div>';
    } else h = kart(aktif, J.secim[aktif]);
    $('#icerik').innerHTML = h;
  }

  document.addEventListener('input', (e) => {
    if (e.target.classList.contains('oa')) { oa.q[+e.target.dataset.i] = e.target.value; return; }
    if (e.target.id !== 'ara') return;
    ara = e.target.value.toLocaleLowerCase('tr'); const pos = e.target.selectionStart; ciz();
    const i = $('#ara'); if (i) { i.focus(); i.setSelectionRange(pos, pos); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.classList.contains('oa')) oranAra(); });
  document.addEventListener('click', (e) => {
    if (e.target.closest('#oa-btn')) { oranAra(); return; }
    if (e.target.closest('#menu-btn')) { menuAcik = !menuAcik; ciz(); return; }
    if (e.target.closest('#oranara')) return;
    const b = e.target.closest('[data-k],[data-git]');
    if (!b) { if (menuAcik && !e.target.closest('#sek')) { menuAcik = false; ciz(); } return; }
    aktif = b.dataset.k || b.dataset.git; menuAcik = false; ciz(); window.scrollTo(0, 0);
  });

  fetch('data/secim.json?t=' + Date.now(), { cache: 'no-store' }).then((r) => r.json()).then((j) => {
    J = j;
    const d = new Date(j.fetchedAt);
    $('#zaman').textContent = `güncelleme ${d.toLocaleDateString('tr-TR')} ${d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })} · ${j.taranan} maç`;
    $('#not').innerHTML = `<b>Nasıl seçiliyor?</b> İddaa'nın resmi bülteninde önümüzdeki 24 saatin bütün futbol maçları taranır. Her maç için iki ihtimal hesaplanır: <b>oranın söylediği</b> (marj temizlenmiş) ve <b>geçmişin söylediği</b> — o maçın 1X2 ve 2.5 gol oranı profiline benzeyen geçmiş maçlarda (49.139 maç, 2019+) bu sonucun gerçekte ne sıklıkla geldiği; formül tahmini değil, gerçekleşmiş oran (2024+ döneminde sınandı). İkisi birleştirilip <b>gerçekçi ihtimal</b> bulunur ve sıralama buna göre yapılır; böylece oranın sürprizleri şişirmesi düzeltilir. Fikstür takibi derin tarandı (5 sezon, 2/1 · 1/2 · Evet/Evet · 6+; 15 tetikleyici: önceki maç 2-2, önceki rakip, ortak rakip zinciri, hafta, H2H, seçenek tekrarı, takım×rakip, takım×hafta). Oran etkisi çıkarılınca 2022-24'te görünen hiçbir desen 2025-26'da tekrar etmedi; bu yüzden sıralamaya girmez, 📋 Fikstür'de bağlam olarak durur.<br>
      <b>Gerçekçi beklenti:</b> Bu seçeneklerin hiçbiri %70'e ulaşmaz. Geçmişte en iyi %5'lik maç grubunda gerçekleşen oranlar (2022+): 3.5 Üst %49, 6+ %16, İY KG %26, Evet/Evet %8,4, 2/1 %4,3, 1/2 %3,5, MS 2-2 %8,5, MS 3-3 %2,0, İY 2-2 %1,3. Oranın söylediği bunun üstündeyse fark çoğunlukla marjın sürprizlere yüklenmesidir. Oranlarda %6–30 marj olduğu için uzun vadede kâr kanıtlanmış değildir. Bahis önerisi değildir.`;
    ciz();
  }).catch((e) => { $('#icerik').innerHTML = `<div class="bos">Veri yüklenemedi: ${esc(e.message || e)}</div>`; });
})();
