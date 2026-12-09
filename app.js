(() => {
  'use strict';
  const STORAGE_KEY = 'renditabreve_v1';
  const SAMPLE_AIRBNB = [
    'Data,Tipo,Codice di conferma,Data di inizio,Notti,Ospite,Annuncio,Valuta,Importo,Costi del servizio,Spese di pulizia,Guadagni lordi,Tasse di soggiorno,Imposte trattenute',
    '2026-11-02,Prenotazione,HMAB9102K1,2026-11-01,3,Laura Bianchi,Bilocale Brera Milano,EUR,"249,60","58,50","45,00","390,00","18,00","81,90"',
    '2026-11-07,Prenotazione,HMAB9104Q9,2026-11-06,4,Thomas Weber,Bilocale Brera Milano,EUR,"327,68","76,80","45,00","512,00","24,00","107,52"',
    '2026-11-12,Prenotazione,HMAB9109X3,2026-11-11,2,Claire Dupont,Bilocale Brera Milano,EUR,"176,00","41,25","45,00","275,00","12,00","57,75"',
    '2026-11-18,Prenotazione,HMAB9112M7,2026-11-17,5,Marco Conti,Bilocale Brera Milano,EUR,"400,00","93,75","45,00","625,00","30,00","131,25"',
    '2026-11-24,Prenotazione,HMAB9118P2,2026-11-23,3,Elena Russo,Suite Navigli Milano,EUR,"268,80","63,00","50,00","420,00","18,00","88,20"',
    '2026-11-28,Prenotazione,HMAB9122Z8,2026-11-27,2,David Smith,Suite Navigli Milano,EUR,"195,20","45,75","50,00","305,00","12,00","64,05"',
    '2026-11-29,Cancellata,HMAB9125C0,2026-11-29,2,Test Cancel,Bilocale Brera Milano,EUR,"0,00","0,00","0,00","0,00","0,00","0,00"'
  ].join('\n');
  const SAMPLE_BOOKING = [
    'Numero prenotazione;Check-in;Check-out;Notti;Ospite;Struttura;Stato;Importo originale;Commissione;Tassa di soggiorno;Spese di pulizia',
    '4510928311;2026-11-03;2026-11-06;3;Giulia Ferraro;Bilocale Brera Milano;OK;360,00;54,00;18,00;40,00',
    '4510931044;2026-11-09;2026-11-11;2;Hans Mueller;Bilocale Brera Milano;OK;260,00;39,00;12,00;40,00',
    '4510938820;2026-11-14;2026-11-17;3;Sofia Romano;Bilocale Brera Milano;OK;410,00;61,50;18,00;40,00',
    '4510945102;2026-11-20;2026-11-22;2;Anna Novak;Suite Navigli Milano;OK;295,00;44,25;12,00;45,00',
    '4510949915;2026-11-25;2026-11-28;3;Luca Moretti;Suite Navigli Milano;OK;390,00;58,50;18,00;45,00',
    '4510950011;2026-11-29;2026-12-01;2;Annullata Ospite;Suite Navigli Milano;cancelled_by_guest;250,00;0,00;0,00;0,00'
  ].join('\n');

  const ALIASES = {
    code: ['codice di conferma','confirmation code','numero prenotazione','reservation number','booking number','id'],
    date: ['data di inizio','start date','check-in','checkin','arrivo','data'],
    prop: ['annuncio','listing','struttura','property','immobile','unit'],
    guest: ['ospite','guest','guest name','nome ospite','booker'],
    nights: ['notti','nights','durata'],
    status: ['stato','status','tipo','type'],
    gross: ['guadagni lordi','gross earnings','importo originale','final amount','total price','price','lordo','prezzo'],
    payout: ['importo','amount','pagato','paid out','payout','netto'],
    fee: ['costi del servizio','service fee','host fee','commissione','commission amount','commission'],
    cleaning: ['spese di pulizia','cleaning fee','pulizie'],
    cityTax: ['tasse di soggiorno','tassa di soggiorno','occupancy taxes','city tax','imposta di soggiorno'],
    withhold: ['imposte trattenute','ritenuta','withholding','withheld tax']
  };

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmtE = n => (Number.isFinite(n) ? n : 0).toLocaleString('it-IT', {style:'currency',currency:'EUR',maximumFractionDigits:2});
  const fmtE0 = n => (Number.isFinite(n) ? n : 0).toLocaleString('it-IT', {style:'currency',currency:'EUR',maximumFractionDigits:0});
  const fmtP = n => (Number.isFinite(n) ? n : 0).toLocaleString('it-IT', {minimumFractionDigits:1,maximumFractionDigits:1}) + '%';
  const fmtCsvN = n => (Number.isFinite(n) ? n : 0).toFixed(2).replace('.', ',');

  function parseNum(raw) {
    if (typeof raw === 'number') return Number.isFinite(raw) ? raw : 0;
    let s = String(raw || '').trim().replace(/[€$£\s]/g, '').replace(/EUR/gi, '');
    if (!s || s === '-') return 0;
    const lastC = s.lastIndexOf(','), lastD = s.lastIndexOf('.');
    if (lastC > -1 && lastD > -1) {
      s = lastC > lastD ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
    } else if (lastC > -1) {
      s = /^[-+]?\d{1,3}(?:,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(/,/g, '.');
    } else if (lastD > -1) {
      if (/^[-+]?\d{1,3}(?:\.\d{3}){2,}$/.test(s)) s = s.replace(/\./g, '');
    }
    const v = parseFloat(s.replace(/[^0-9.+-]/g, ''));
    return Number.isFinite(v) ? v : 0;
  }

  function detectSep(line) {
    const counts = {';':0, ',':0, '\t':0};
    let q = false;
    for (const ch of line) {
      if (ch === '"') q = !q;
      else if (!q && ch in counts) counts[ch]++;
    }
    if (counts[';'] >= counts[','] && counts[';'] > 0) return ';';
    if (counts['\t'] > counts[','] && counts['\t'] > 0) return '\t';
    return ',';
  }

  function parseCsvText(text) {
    const clean = String(text || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
    if (!clean) return {headers:[], rows:[], sep:','};
    const firstNl = clean.indexOf('\n');
    const sep = detectSep(firstNl > -1 ? clean.slice(0, firstNl) : clean);
    const out = []; let row = [], cell = '', q = false;
    for (let i = 0; i < clean.length; i++) {
      const c = clean[i], nx = clean[i+1];
      if (q) {
        if (c === '"' && nx === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') { q = true; }
      else if (c === sep) { row.push(cell.trim()); cell = ''; }
      else if (c === '\n') { row.push(cell.trim()); if (row.some(Boolean)) out.push(row); row = []; cell = ''; }
      else { cell += c; }
    }
    row.push(cell.trim());
    if (row.some(Boolean)) out.push(row);
    return out.length ? {headers: out[0], rows: out.slice(1), sep} : {headers:[], rows:[], sep};
  }

  function autoMap(headers) {
    const norm = headers.map(h => h.toLowerCase().replace(/\s+/g, ' ').trim());
    const map = {};
    const used = new Set();
    const entries = Object.entries(ALIASES);
    for (const [k, list] of entries) {
      const idx = norm.findIndex((h, i) => !used.has(i) && list.includes(h));
      map[k] = idx;
      if (idx !== -1) used.add(idx);
    }
    for (const [k, list] of entries) {
      if (map[k] !== -1) continue;
      let bestIdx = -1, bestLen = 0;
      for (let i = 0; i < norm.length; i++) {
        if (used.has(i)) continue;
        for (const a of list) {
          if (norm[i].includes(a) && a.length > bestLen) { bestIdx = i; bestLen = a.length; }
        }
      }
      map[k] = bestIdx;
      if (bestIdx !== -1) used.add(bestIdx);
    }
    return map;
  }

  function normMonth(d) {
    const s = String(d || '').trim();
    let m = s.match(/(\d{4})[-/](\d{1,2})[-/]\d{1,2}/);
    if (m) return `${m[1]}-${m[2].padStart(2,'0')}`;
    m = s.match(/(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
    if (m) {
      const a = parseInt(m[1], 10), b = parseInt(m[2], 10);
      const mon = (b > 12 && a >= 1 && a <= 12) ? a : b;
      return `${m[3]}-${String(mon).padStart(2,'0')}`;
    }
    return 'Altro';
  }

  function calcYield(p) {
    const nights = Math.max(0, p.days * (p.occ / 100));
    const stays = p.stay > 0 ? nights / p.stay : 0;
    const roomRev = nights * p.adr;
    const clnRev = stays * p.clnIn;
    const gross = roomRev + clnRev;
    const otaFee = gross * (p.otaPct / 100);
    const ivaOta = otaFee * (p.ivaOta / 100);
    const netAfterOta = gross - otaFee;
    const pmBase = p.pmBasis === 'gross' ? gross : netAfterOta;
    const pmFee = pmBase * (p.pmPct / 100);
    const pmIva = pmFee * (p.pmIva / 100);
    const clnCost = stays * p.clnOut;
    const utilY = p.util * 12;
    const taxBase = p.incClnTax ? gross : roomRev;
    const taxTot = taxBase * (p.taxPct / 100);
    const rit = taxBase * (p.ritShare / 100) * (p.ritPct / 100);
    const f24Saldo = taxTot - rit;
    const opCosts = otaFee + ivaOta + pmFee + pmIva + clnCost + utilY + p.fixed + p.imu;
    const netY = gross - opCosts - taxTot;
    const cityTaxMemo = nights * p.cityTax;
    const grossYield = p.val > 0 ? (gross / p.val) * 100 : 0;
    const netYield = p.val > 0 ? (netY / p.val) * 100 : 0;
    const ltGross = p.ltRent * Math.max(0, 12 - p.ltVac);
    const ltTax = ltGross * (p.ltTax / 100);
    const ltCosts = p.ltCost + p.imu;
    const ltNet = ltGross - ltTax - ltCosts;
    const ccGross = p.ccRent * Math.max(0, 12 - p.ltVac);
    const ccTax = ccGross * (p.ccTax / 100);
    const ccImu = p.ccImu25 ? p.imu * 0.75 : p.imu;
    const ccCosts = p.ltCost + ccImu;
    const ccNet = ccGross - ccTax - ccCosts;
    const fixedStr = utilY + p.fixed + p.imu;
    const contribPerNight = nights > 0 ? (netY + fixedStr) / nights : 0;
    const beOccLt = contribPerNight > 0 && p.days > 0 ? ((ltNet + fixedStr) / contribPerNight) / p.days * 100 : NaN;
    const beOccCc = contribPerNight > 0 && p.days > 0 ? ((ccNet + fixedStr) / contribPerNight) / p.days * 100 : NaN;
    const hrsY = p.hours * 12;
    const extraPerHr = hrsY > 0 ? (netY - ltNet) / hrsY : NaN;
    return {nights,stays,roomRev,clnRev,gross,otaFee,ivaOta,netAfterOta,pmFee,pmIva,clnCost,utilY,taxBase,taxTot,rit,f24Saldo,opCosts,netY,cityTaxMemo,grossYield,netYield,ltGross,ltTax,ltCosts,ltNet,ltYield:p.val?ltNet/p.val*100:0,ccGross,ccTax,ccImu,ccCosts,ccNet,ccYield:p.val?ccNet/p.val*100:0,beOccLt,beOccCc,extraPerHr};
  }

  function reconcileRows(parsed, map, cfg) {
    const get = (r, k) => (map[k] != null && map[k] >= 0 && map[k] < r.length) ? r[map[k]] : '';
    const items = []; let skipped = 0;
    for (const r of parsed.rows) {
      const stRaw = String(get(r, 'status')).toLowerCase();
      if (/(cancel|annull|payout|erogazione|no[_ ]?show|resolution|risoluzione)/.test(stRaw)) { skipped++; continue; }
      const code = get(r, 'code') || '-';
      const date = get(r, 'date') || '';
      const prop = get(r, 'prop') || 'Immobile predefinito';
      const guest = get(r, 'guest') || '-';
      const nights = Math.max(0, Math.round(parseNum(get(r, 'nights'))));
      const fee = Math.abs(parseNum(get(r, 'fee')));
      const cleaning = Math.abs(parseNum(get(r, 'cleaning')));
      const cityTax = Math.abs(parseNum(get(r, 'cityTax')));
      let gross = parseNum(get(r, 'gross'));
      const payoutRaw = parseNum(get(r, 'payout'));
      const ritCsv = Math.abs(parseNum(get(r, 'withhold')));
      if (gross <= 0 && payoutRaw > 0) gross = payoutRaw + fee + ritCsv;
      if (gross <= 0 && payoutRaw <= 0) { skipped++; continue; }
      const ivaTd17 = fee * (cfg.ivaOta / 100);
      let rit = 0;
      if (cfg.ritMode === 'calc') rit = gross * (cfg.ritPct / 100);
      else if (cfg.ritMode === 'auto') rit = ritCsv > 0 ? ritCsv : gross * (cfg.ritPct / 100);
      const netOta = gross - fee;
      const ritApplied = ritCsv > 0 ? ritCsv : (cfg.ritMode === 'calc' ? rit : 0);
      const expectedNet = netOta - ritApplied;
      const netBank = payoutRaw > 0 ? payoutRaw : expectedNet;
      const diff = payoutRaw > 0 ? (payoutRaw - expectedNet) : 0;
      const warn = fee === 0 ? 'Comm. OTA 0' : (Math.abs(diff) > 1.5 && payoutRaw > 0 ? `Delta ${fmtE(diff)}` : 'OK');
      items.push({code,date,month:normMonth(date),prop,guest,nights,gross,fee,ivaTd17,cleaning,cityTax,rit,netOta,netBank,warn,status:get(r,'status')||'OK'});
    }
    const sum = k => items.reduce((a, x) => a + x[k], 0);
    const gross = sum('gross'), fee = sum('fee'), ivaTd17 = sum('ivaTd17'), rit = sum('rit'), cityTax = sum('cityTax'), netOta = sum('netOta'), nights = sum('nights');
    const cedolare = gross * (cfg.taxPct / 100);
    const f24Saldo = cedolare - rit;
    const pmFee = netOta * (cfg.pmPct / 100);
    const pmIva = pmFee * (cfg.pmIva / 100);
    const clnCost = items.length * cfg.clnCost;
    const ownerNet = netOta - ivaTd17 - pmFee - pmIva - clnCost - rit;
    return {items,skipped,totals:{count:items.length,nights,gross,fee,ivaTd17,rit,cityTax,netOta,cedolare,f24Saldo,pmFee,pmIva,clnCost,ownerNet}};
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {parseNum, parseCsvText, autoMap, calcYield, reconcileRows, normMonth};
  }

  if (typeof document === 'undefined') return;

  const $ = id => document.getElementById(id);
  const state = {parsed:null, map:{}, filtered:null, extras:[]};
  const CALC_IDS = ['c_val','c_days','c_occ','c_adr','c_stay','c_cln_in','c_cln_out','c_ota_pct','c_iva_ota','c_tax_pct','c_rit_pct','c_rit_share','c_pm_pct','c_pm_basis','c_pm_iva','c_util','c_fixed','c_imu','c_city_tax','c_hours','c_lt_rent','c_lt_vac','c_lt_tax','c_lt_cost','c_cc_rent','c_cc_tax','c_inc_cln_tax','c_cc_imu25'];

  function readCalc() {
    const n = id => parseFloat($(id).value) || 0;
    return {val:n('c_val'),days:n('c_days'),occ:n('c_occ'),adr:n('c_adr'),stay:Math.max(1,n('c_stay')),clnIn:n('c_cln_in'),clnOut:n('c_cln_out'),otaPct:n('c_ota_pct'),ivaOta:n('c_iva_ota'),taxPct:n('c_tax_pct'),ritPct:n('c_rit_pct'),ritShare:n('c_rit_share'),incClnTax:$('c_inc_cln_tax').checked,pmPct:n('c_pm_pct'),pmBasis:$('c_pm_basis').value,pmIva:n('c_pm_iva'),util:n('c_util'),fixed:n('c_fixed'),imu:n('c_imu'),cityTax:n('c_city_tax'),hours:n('c_hours'),ltRent:n('c_lt_rent'),ltVac:n('c_lt_vac'),ltTax:n('c_lt_tax'),ltCost:n('c_lt_cost'),ccRent:n('c_cc_rent'),ccTax:n('c_cc_tax'),ccImu25:$('c_cc_imu25').checked};
  }

  function renderCalc() {
    const p = readCalc(), r = calcYield(p);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(p)); } catch(_) {}
    const f24Cls = r.f24Saldo > 1 ? 'warn' : 'hi';
    $('calc-kpis').innerHTML = [
      ['Netto annuo (breve)', fmtE0(r.netY), `${fmtE0(r.netY/12)}/mese · Yield ${fmtP(r.netYield)}`, r.netY >= r.ltNet ? 'hi' : 'warn'],
      ['Lordo soggiorni', fmtE0(r.gross), `${Math.round(r.nights)} notti · ~${Math.round(r.stays)} soggiorni`, ''],
      ['IVA TD17 su OTA', fmtE0(r.ivaOta), `${p.ivaOta}% su ${fmtE0(r.otaFee)} comm. OTA`, ''],
      ['Imposta totale', fmtE0(r.taxTot), `Base ${fmtE0(r.taxBase)} (${p.taxPct}%)`, ''],
      ['Saldo F24 stimato', fmtE0(r.f24Saldo), `Dopo ${fmtE0(r.rit)} ritenuta OTA`, f24Cls],
      ['Delta vs 4+4', (r.netY-r.ltNet>=0?'+':'')+fmtE0(r.netY-r.ltNet), Number.isFinite(r.extraPerHr)?`${fmtE(r.extraPerHr)}/ora gest.`:'Imposta ore/mese', r.netY>=r.ltNet?'hi':'warn']
    ].map(([l,v,s,c]) => `<div class="kpi ${c}"><div class="kl">${l}</div><div class="kv">${v}</div><div class="ks">${s}</div></div>`).join('');
    const beLtTxt = Number.isFinite(r.beOccLt) && r.beOccLt <= 100 ? fmtP(Math.max(0,r.beOccLt)) : '>100% (non conviene a questo ADR)';
    const beCcTxt = Number.isFinite(r.beOccCc) && r.beOccCc <= 100 ? fmtP(Math.max(0,r.beOccCc)) : '>100%';
    $('calc-note').innerHTML = `<strong>Pareggio occupazione:</strong> serve almeno <strong>${beLtTxt}</strong> per eguagliare il 4+4 e <strong>${beCcTxt}</strong> per eguagliare il canone concordato. Tassa di soggiorno (partita di giro non tassabile): <strong>${fmtE0(r.cityTaxMemo)}/anno</strong>.`;
    const maxN = Math.max(1, r.netY, r.ltNet, r.ccNet);
    $('calc-bars').innerHTML = [
      ['Affitto breve', r.netY, ''],
      ['Lungo termine 4+4', r.ltNet, 'b2'],
      ['Canone concordato 3+2', r.ccNet, 'b3']
    ].map(([lbl,val,cls]) => `<div class="bar-row"><div class="bar-lbl"><span>${lbl}</span><strong>${fmtE0(val)}/anno</strong></div><div class="bar-trk"><div class="bar-fill ${cls}" style="width:${Math.max(0,val/maxN*100).toFixed(1)}%"></div></div></div>`).join('');
    $('calc-compare').innerHTML = [
      ['Affitto breve', r.gross, r.opCosts, r.taxTot, r.netY, r.netYield],
      ['4+4 libero', r.ltGross, r.ltCosts, r.ltTax, r.ltNet, r.ltYield],
      ['Concordato 3+2', r.ccGross, r.ccCosts, r.ccTax, r.ccNet, r.ccYield]
    ].map(([n,g,c,t,nt,y]) => `<tr><td><strong>${n}</strong></td><td class="num">${fmtE0(g)}</td><td class="num neg">-${fmtE0(c)}</td><td class="num neg">-${fmtE0(t)}</td><td class="num ${nt>=0?'pos':'neg'}"><strong>${fmtE0(nt)}</strong></td><td class="num">${fmtE0(nt/12)}</td><td class="num">${fmtP(y)}</td></tr>`).join('');
    const rows = [
      ['Ricavi pernottamenti', `${Math.round(r.nights)} notti × ${fmtE(p.adr)}`, r.roomRev],
      ['Pulizie addebitate ospiti', `~${r.stays.toFixed(1)} sogg. × ${fmtE(p.clnIn)}`, r.clnRev],
      ['Commissioni OTA host', `${p.otaPct}% su lordo`, -r.otaFee],
      ['IVA su commissioni OTA (TD17)', `${p.ivaOta}% reverse charge / autofattura`, -r.ivaOta],
      ['Commissione PM / Co-host + IVA', `${p.pmPct}% (${p.pmBasis==='gross'?'lordo':'netto OTA'}) + IVA ${p.pmIva}%`, -(r.pmFee+r.pmIva)],
      ['Costi reali pulizie/lavanderia', `~${r.stays.toFixed(1)} sogg. × ${fmtE(p.clnOut)}`, -r.clnCost],
      ['Utenze + Wi-Fi', `${fmtE0(p.util)}/mese`, -r.utilY],
      ['Condominio, assicur., manut.', 'Stima annua', -p.fixed],
      ['IMU seconda casa', 'Imposta comunale', -p.imu],
      ['Ritenuta d\'acconto subita (OTA)', `${p.ritPct}% su ${p.ritShare}% imponibile`, -r.rit],
      ['Saldo / conguaglio imposta (F24)', `Differenza rispetto a ${p.taxPct}% totale`, -r.f24Saldo]
    ];
    $('calc-breakdown').innerHTML = rows.map(([a,b,v]) => `<tr><td>${a}</td><td class="muted">${b}</td><td class="num ${v<0?'neg':'pos'}">${fmtE(v)}</td><td class="num">${fmtE(v/12)}</td></tr>`).join('') +
      `<tr class="tot"><td>Utile netto annuo in tasca</td><td class="muted">Yield lordo ${fmtP(r.grossYield)} · netto ${fmtP(r.netYield)}</td><td class="num">${fmtE(r.netY)}</td><td class="num">${fmtE(r.netY/12)}</td></tr>`;
  }

  function readCsvCfg() {
    const n = id => parseFloat($(id).value) || 0;
    return {ivaOta:n('r_iva_ota'),taxPct:n('r_tax_pct'),ritPct:n('r_rit_pct'),ritMode:$('r_rit_mode').value,pmPct:n('r_pm_pct'),pmIva:n('r_pm_iva'),clnCost:n('r_cln_cost')};
  }

  function buildMapper(headers, map) {
    const labels = {code:'Codice',date:'Data/Check-in',prop:'Immobile',guest:'Ospite',nights:'Notti',status:'Stato/Tipo',gross:'Lordo',payout:'Netto pagato',fee:'Comm. OTA',cleaning:'Pulizie',cityTax:'Tassa sogg.',withhold:'Ritenuta'};
    $('csv-map-grid').innerHTML = Object.entries(labels).map(([k,l]) => `<label class="fld">${l}<select data-mk="${k}"><option value="-1">-- nessuna --</option>${headers.map((h,i)=>`<option value="${i}" ${map[k]===i?'selected':''}>${esc(h)}</option>`).join('')}</select></label>`).join('');
  }

  function runReconcile(resetFilters) {
    if (!state.parsed || !state.parsed.headers.length) return;
    const full = reconcileRows(state.parsed, state.map, readCsvCfg());
    if (resetFilters) {
      const props = [...new Set(full.items.map(x => x.prop))].sort();
      const months = [...new Set(full.items.map(x => x.month))].sort();
      $('csv-filter-prop').innerHTML = '<option value="ALL">Tutti gli immobili</option>' + props.map(p => `<option value="${esc(p)}">${esc(p)}</option>`).join('');
      $('csv-filter-month').innerHTML = '<option value="ALL">Tutti i mesi</option>' + months.map(m => `<option value="${esc(m)}">${esc(m)}</option>`).join('');
    }
    const fp = $('csv-filter-prop').value, fm = $('csv-filter-month').value;
    const subRows = state.parsed.rows.filter((_, idx) => true);
    const filteredItems = full.items.filter(x => (fp === 'ALL' || x.prop === fp) && (fm === 'ALL' || x.month === fm));
    const cfg = readCsvCfg();
    const sum = k => filteredItems.reduce((a,x)=>a+x[k],0);
    const gross=sum('gross'), fee=sum('fee'), ivaTd17=sum('ivaTd17'), rit=sum('rit'), cityTax=sum('cityTax'), netOta=sum('netOta'), nights=sum('nights');
    const cedolare = gross*(cfg.taxPct/100), f24Saldo = cedolare - rit, pmFee = netOta*(cfg.pmPct/100), pmIva = pmFee*(cfg.pmIva/100), clnCost = filteredItems.length*cfg.clnCost;
    const ownerNet = netOta - ivaTd17 - pmFee - pmIva - clnCost - rit;
    state.filtered = {items:filteredItems, skipped:full.skipped, cfg, totals:{count:filteredItems.length,nights,gross,fee,ivaTd17,rit,cityTax,netOta,cedolare,f24Saldo,pmFee,pmIva,clnCost,ownerNet}};
    $('csv-status').innerHTML = `Separatore rilevato: <code>${state.parsed.sep==='\t'?'TAB':state.parsed.sep}</code> · Righe valide: <strong>${filteredItems.length}</strong> (escluse/cancellate: ${full.skipped}).`;
    const t = state.filtered.totals;
    $('csv-kpis').innerHTML = [
      ['Prenotazioni / Notti', `${t.count} / ${t.nights}`, 'Escluse cancellazioni', ''],
      ['Lordo soggiorni', fmtE(t.gross), 'Base imponibile stimata', ''],
      ['Commissioni OTA', fmtE(t.fee), `IVA TD17 (${cfg.ivaOta}%): ${fmtE(t.ivaTd17)}`, 'warn'],
      ['Ritenuta OTA', fmtE(t.rit), `Saldo F24 (${cfg.taxPct}%): ${fmtE(t.f24Saldo)}`, t.f24Saldo>1?'warn':'hi'],
      ['Tassa soggiorno', fmtE(t.cityTax), 'Partita di giro Comune', ''],
      ['Quota PM + IVA', fmtE(t.pmFee+t.pmIva), `${cfg.pmPct}% + IVA ${cfg.pmIva}%`, ''],
      ['Pulizie reali', fmtE(t.clnCost), `${t.count} × ${fmtE(cfg.clnCost)}`, ''],
      ['Netto proprietario', fmtE(t.ownerNet), 'Dopo OTA, TD17, PM, pulizie, rit.', 'hi']
    ].map(([l,v,s,c]) => `<div class="kpi ${c}"><div class="kl">${l}</div><div class="kv">${v}</div><div class="ks">${s}</div></div>`).join('');
    $('csv-table-body').innerHTML = filteredItems.length ? filteredItems.map(x => `<tr><td>${esc(x.code)}</td><td>${esc(x.date)}</td><td>${esc(x.prop)}</td><td>${esc(x.guest)}</td><td class="num">${x.nights}</td><td class="num">${fmtE(x.gross)}</td><td class="num neg">-${fmtE(x.fee)}</td><td class="num">${fmtE(x.ivaTd17)}</td><td class="num">${fmtE(x.rit)}</td><td class="num">${fmtE(x.cityTax)}</td><td class="num"><strong>${fmtE(x.netOta)}</strong></td><td><span class="badge ${x.warn==='OK'?'ok':'warn'}">${esc(x.warn)}</span></td></tr>`).join('') : '<tr><td colspan="12" class="muted">Nessuna prenotazione per i filtri selezionati.</td></tr>';
    renderStmt();
    void subRows;
  }

  function parseFromTextarea() {
    state.parsed = parseCsvText($('csv-text').value);
    if (!state.parsed.headers.length) { $('csv-status').textContent = 'CSV vuoto o non valido.'; return; }
    state.map = autoMap(state.parsed.headers);
    buildMapper(state.parsed.headers, state.map);
    runReconcile(true);
  }

  function csvCell(v) {
    let s = String(v == null ? '' : v);
    const isPlainNegNum = /^-?(?:\d+(?:[.,]\d+)?|\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)?)$/.test(s.trim());
    if (typeof v !== 'number' && !isPlainNegNum && /^[\s\u0000]*[=+\-@\t\r]/.test(s)) {
      s = "'" + s;
    }
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function downloadCsv(filename, rows) {
    const body = '\uFEFF' + rows.map(r => r.map(csvCell).join(';')).join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([body], {type:'text/csv;charset=utf-8;'}));
    a.download = filename; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function renderStmt() {
    const data = state.filtered;
    const extrasSum = state.extras.reduce((a,e) => a + e.amt, 0);
    $('s-extras-list').innerHTML = state.extras.map((e,i) => `<div class="row" style="justify-content:space-between;font-size:.8rem;padding:3px 0;border-bottom:1px solid var(--line)"><span>${esc(e.desc)}</span><span><strong>${fmtE(e.amt)}</strong> <button class="btn sec sm" data-del-ex="${i}" type="button">×</button></span></div>`).join('');
    if (!data || !data.items.length) {
      $('stmt-preview').innerHTML = '<h2>Rendiconto Mensile Proprietario</h2><p class="muted">Carica un CSV nella scheda <strong>2. Riconciliatore CSV OTA</strong> (o clicca un esempio Airbnb/Booking) e premi <em>Invia al Rendiconto</em> per generare il prospetto stampabile in PDF.</p>';
      return;
    }
    const t = data.totals, c = data.cfg, finalPay = t.ownerNet + extrasSum;
    $('stmt-preview').innerHTML = `
      <div class="stmt-head">
        <div><h2 style="margin:0;color:var(--pri)">RENDICONTO LOCAZIONE BREVE</h2><div class="muted">Gestore: <strong>${esc($('s_pm_name').value)}</strong></div></div>
        <div style="text-align:right"><div><strong>Periodo:</strong> ${esc($('s_period').value)}</div><div class="muted">Emesso il ${new Date().toLocaleDateString('it-IT')}</div></div>
      </div>
      <div class="fgrid" style="margin-bottom:12px;font-size:.82rem">
        <div><strong>Proprietario:</strong> ${esc($('s_owner_name').value)}</div>
        <div><strong>Immobile:</strong> ${esc($('s_prop_name').value)}</div>
        <div><strong>CIN / CIR:</strong> ${esc($('s_cin').value)}</div>
        <div><strong>IBAN:</strong> ${esc($('s_iban').value || '—')}</div>
      </div>
      <div class="scroll" style="margin-bottom:12px"><table><thead><tr><th>Codice</th><th>Check-in</th><th>Ospite</th><th class="num">Notti</th><th class="num">Lordo</th><th class="num">Comm. OTA</th><th class="num">T. Sogg.</th><th class="num">Netto OTA</th></tr></thead><tbody>
        ${data.items.map(x => `<tr><td>${esc(x.code)}</td><td>${esc(x.date)}</td><td>${esc(x.guest)}</td><td class="num">${x.nights}</td><td class="num">${fmtE(x.gross)}</td><td class="num">-${fmtE(x.fee)}</td><td class="num">${fmtE(x.cityTax)}</td><td class="num">${fmtE(x.netOta)}</td></tr>`).join('')}
        <tr class="tot"><td colspan="3">Totale (${t.count} prenotazioni)</td><td class="num">${t.nights}</td><td class="num">${fmtE(t.gross)}</td><td class="num">-${fmtE(t.fee)}</td><td class="num">${fmtE(t.cityTax)}</td><td class="num">${fmtE(t.netOta)}</td></tr>
      </tbody></table></div>
      <table><tbody>
        <tr><td>Totale netto incassato dopo commissioni OTA</td><td class="num">${fmtE(t.netOta)}</td></tr>
        <tr><td>IVA reverse charge TD17 su comm. OTA (${c.ivaOta}%)</td><td class="num neg">-${fmtE(t.ivaTd17)}</td></tr>
        <tr><td>Compenso gestione PM / Co-host (${c.pmPct}% + IVA ${c.pmIva}%)</td><td class="num neg">-${fmtE(t.pmFee+t.pmIva)}</td></tr>
        <tr><td>Pulizie e biancheria (${t.count} soggiorni × ${fmtE(c.clnCost)})</td><td class="num neg">-${fmtE(t.clnCost)}</td></tr>
        <tr><td>Ritenuta d'acconto operata da intermediario (${c.ritPct}%)</td><td class="num neg">-${fmtE(t.rit)}</td></tr>
        ${state.extras.map(e => `<tr><td>Extra: ${esc(e.desc)}</td><td class="num ${e.amt<0?'neg':'pos'}">${fmtE(e.amt)}</td></tr>`).join('')}
        <tr class="tot"><td>SALDO NETTO DA LIQUIDARE AL PROPRIETARIO</td><td class="num">${fmtE(finalPay)}</td></tr>
      </tbody></table>
      <div class="note"><strong>Promemoria fiscale:</strong> tassa di soggiorno raccolta ${fmtE(t.cityTax)} (partita di giro). Cedolare stimata (${c.taxPct}% su ${fmtE(t.gross)}): ${fmtE(t.cedolare)} · Ritenute: ${fmtE(t.rit)} · Conguaglio F24 stimato: <strong>${fmtE(t.f24Saldo)}</strong>.<br>${esc($('s_notes').value)}</div>`;
  }

  function switchTab(id) {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === id));
    document.querySelectorAll('.panel').forEach(p => p.classList.toggle('active', p.id === 'tab-' + id));
  }

  function init() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved) {
        const map = {val:'c_val',days:'c_days',occ:'c_occ',adr:'c_adr',stay:'c_stay',clnIn:'c_cln_in',clnOut:'c_cln_out',otaPct:'c_ota_pct',ivaOta:'c_iva_ota',taxPct:'c_tax_pct',ritPct:'c_rit_pct',ritShare:'c_rit_share',pmPct:'c_pm_pct',pmBasis:'c_pm_basis',pmIva:'c_pm_iva',util:'c_util',fixed:'c_fixed',imu:'c_imu',cityTax:'c_city_tax',hours:'c_hours',ltRent:'c_lt_rent',ltVac:'c_lt_vac',ltTax:'c_lt_tax',ltCost:'c_lt_cost',ccRent:'c_cc_rent',ccTax:'c_cc_tax'};
        Object.entries(map).forEach(([k,id]) => { if (saved[k] != null) $(id).value = saved[k]; });
        if (typeof saved.incClnTax === 'boolean') $('c_inc_cln_tax').checked = saved.incClnTax;
        if (typeof saved.ccImu25 === 'boolean') $('c_cc_imu25').checked = saved.ccImu25;
      }
    } catch(_) {}
    document.querySelectorAll('.tab-btn').forEach(b => b.addEventListener('click', () => switchTab(b.dataset.tab)));
    CALC_IDS.forEach(id => $(id).addEventListener('input', renderCalc));
    document.querySelectorAll('[data-tax-preset]').forEach(b => b.addEventListener('click', () => { $('c_tax_pct').value = b.dataset.taxPreset; renderCalc(); }));
    $('btn-calc-reset').addEventListener('click', () => { localStorage.removeItem(STORAGE_KEY); location.reload(); });
    $('btn-sample-ab').addEventListener('click', () => { $('csv-text').value = SAMPLE_AIRBNB; parseFromTextarea(); });
    $('btn-sample-bk').addEventListener('click', () => { $('csv-text').value = SAMPLE_BOOKING; parseFromTextarea(); });
    $('btn-parse-csv').addEventListener('click', parseFromTextarea);
    $('csv-file').addEventListener('change', e => {
      const f = e.target.files[0]; if (!f) return;
      const rd = new FileReader(); rd.onload = () => { $('csv-text').value = String(rd.result || ''); parseFromTextarea(); }; rd.readAsText(f);
    });
    ['r_iva_ota','r_tax_pct','r_rit_pct','r_rit_mode','r_pm_pct','r_pm_iva','r_cln_cost','csv-filter-prop','csv-filter-month'].forEach(id => $(id).addEventListener('input', () => runReconcile(false)));
    $('btn-apply-map').addEventListener('click', () => {
      document.querySelectorAll('[data-mk]').forEach(s => { state.map[s.dataset.mk] = parseInt(s.value, 10); });
      runReconcile(true);
    });
    $('btn-to-stmt').addEventListener('click', () => {
      const fp = $('csv-filter-prop').value, fm = $('csv-filter-month').value;
      if (fp !== 'ALL') $('s_prop_name').value = fp;
      if (fm !== 'ALL') $('s_period').value = fm;
      renderStmt(); switchTab('stmt');
    });
    $('btn-export-csv').addEventListener('click', () => {
      if (!state.filtered || !state.filtered.items.length) return;
      const rows = [['Codice','Check-in','Immobile','Ospite','Notti','Lordo','Comm_OTA','IVA_TD17','Ritenuta','Tassa_Soggiorno','Netto_OTA','Stato']];
      state.filtered.items.forEach(x => rows.push([x.code,x.date,x.prop,x.guest,x.nights,fmtCsvN(x.gross),fmtCsvN(x.fee),fmtCsvN(x.ivaTd17),fmtCsvN(x.rit),fmtCsvN(x.cityTax),fmtCsvN(x.netOta),x.warn]));
      downloadCsv('riconciliazione-ota.csv', rows);
    });
    ['s_pm_name','s_owner_name','s_prop_name','s_cin','s_period','s_iban','s_notes'].forEach(id => $(id).addEventListener('input', renderStmt));
    $('btn-add-extra').addEventListener('click', () => {
      const d = $('s_extra_desc').value.trim(), a = parseFloat($('s_extra_amt').value);
      if (!d || !Number.isFinite(a)) return;
      state.extras.push({desc:d, amt:a}); $('s_extra_desc').value=''; $('s_extra_amt').value=''; renderStmt();
    });
    $('s-extras-list').addEventListener('click', e => {
      const idx = e.target.dataset.delEx; if (idx == null) return;
      state.extras.splice(parseInt(idx,10), 1); renderStmt();
    });
    $('btn-print-stmt').addEventListener('click', () => window.print());
    $('btn-export-stmt-csv').addEventListener('click', () => {
      if (!state.filtered) return;
      const t = state.filtered.totals;
      downloadCsv('rendiconto-proprietario.csv', [['Voce','Importo_EUR'],['Lordo soggiorni',fmtCsvN(t.gross)],['Commissioni OTA',fmtCsvN(-t.fee)],['Netto OTA',fmtCsvN(t.netOta)],['IVA TD17',fmtCsvN(-t.ivaTd17)],['Compenso PM + IVA',fmtCsvN(-(t.pmFee+t.pmIva))],['Pulizie reali',fmtCsvN(-t.clnCost)],['Ritenuta OTA',fmtCsvN(-t.rit)],...state.extras.map(e=>['Extra: '+e.desc,fmtCsvN(e.amt)]),['Saldo proprietario',fmtCsvN(t.ownerNet+state.extras.reduce((a,e)=>a+e.amt,0))],['Tassa soggiorno (giro)',fmtCsvN(t.cityTax)],['Cedolare stimata',fmtCsvN(t.cedolare)],['Conguaglio F24',fmtCsvN(t.f24Saldo)]]);
    });
    renderCalc();
    renderStmt();
  }
  document.addEventListener('DOMContentLoaded', init);
})();
