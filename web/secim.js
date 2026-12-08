'use strict';
/* Pusula — Günün Seçimleri: 3.5 Üst · 6+ Gol · Evet/Evet · İY KG Var · 2/1 · 1/2 (data/secim.json) */
(function () {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const P = (x) => '%' + (100 * x).toFixed(1).replace('.', ',');
  const BIR = (x) => (x > 0 ? (x >= 0.5 ? '' : `${Math.round(1 / x)} maçta 1`) : '');
  const SIRA = ['ust35', 'gol6', 'evev', 'iykg', 'd21', 'd12', 'iy22', 'ms22', 'ms33'];
  let ara = '';
  let J = null, aktif = 'hepsi';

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
      (L.length ? L.map((m) => `<div class="kutu"><div class="mac" style="font-size:15.5px">${esc(m.ev)} – ${esc(m.dep)}</div><div class="lig">${esc(m.saat)} · ${esc(m.lig)}</div>
        <div class="ek" style="color:var(--yazi)">İY en olası: ${sk(m.iy)}</div>
        <div class="ek" style="color:var(--yazi)">MS en olası: ${sk(m.ms)}</div>
        ${m.iyms ? `<div class="ek">İY + MS birlikte: ${sk(m.iyms)}</div>` : ''}</div>`).join('') : '<div class="bos">Eşleşen maç yok.</div>') +
      `<div class="not">Skor ihtimalleri iddaa'nın İY Skoru, Maç Skoru ve İY/MS Skorları oranlarından (marj temizlenmiş) hesaplanır. En olası skor bile genellikle %8–12 (MS) ve %15–30 (İY) civarındadır.</div>`;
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

  function ciz() {
    const sek = [['hepsi', 'Günün seçimleri']].concat(SIRA.map((k) => [k, J.secim[k] ? J.secim[k].ad : k])).concat([['kupon', '🎟️ Kupon'], ['fikstur', '📋 Fikstür'], ['karne', '🧾 Karne']]);
    $('#sek').innerHTML = sek.map(([k, a]) => `<button data-k="${k}" class="${k === aktif ? 'on' : ''}">${esc(a)}</button>`).join('');
    let h = '';
    if (aktif === 'karne') h = karneTablo();
    else if (aktif === 'fikstur') h = fiksturCiz();
    else if (aktif === 'kupon') h = kuponCiz();
    else if (aktif === 'hepsi') {
      const kp = (J.kuponlar || [])[0];
      h = (kp ? `<div class="kutu gun" data-git="kupon"><div class="etk">🎟️ Günün kuponu · ${kp.bacak.length} maç · oran ${kp.oran.toLocaleString('tr-TR')}</div>${kp.bacak.map((b) => `<div class="lig" style="color:var(--yazi);margin-top:4px">${esc(b.ad)}: ${esc(b.ev)} – ${esc(b.dep)} <b>${b.oran.toFixed(2)}</b></div>`).join('')}</div>` : '') + SIRA.map((k) => { const v = J.secim[k]; const g = v && v.liste[0]; if (!g) return ''; return `<div class="kutu ${g.tabanUstu ? 'gun' : ''}" data-git="${k}"><div class="etk">${esc(v.ad)}</div><div class="mac">${esc(g.ev)} – ${esc(g.dep)}</div><div class="lig">${esc(g.saat)} · ${esc(g.lig)}</div><div class="sayi"><div>Oran<b>${g.oran.toFixed(2)}</b></div><div>Gerçekçi<b>${P(g.p)}</b></div>${BIR(g.p) ? `<div>Sıklık<b>${BIR(g.p)}</b></div>` : ''}</div></div>`; }).join('') || '<div class="bos">Önümüzdeki 24 saatte oranı açık maç yok.</div>';
    } else h = kart(aktif, J.secim[aktif]);
    $('#icerik').innerHTML = h;
  }

  document.addEventListener('input', (e) => {
    if (e.target.id !== 'ara') return;
    ara = e.target.value.toLocaleLowerCase('tr'); const pos = e.target.selectionStart; ciz();
    const i = $('#ara'); if (i) { i.focus(); i.setSelectionRange(pos, pos); }
  });
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-k],[data-git]');
    if (!b) return;
    aktif = b.dataset.k || b.dataset.git; ciz(); window.scrollTo(0, 0);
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
