import { MODES, MARKETS, CORNER_LINES, TEAM_CORNER_LINES, teamCornerType, isAux, cornerType, isCornerType, typeLabel, DEFAULT_TYPES, generateTicket, swapSelection, judgeSelection, judgeTicket, ticketOdds } from './scripts/generator-lib.mjs?v=4';

const $ = s => document.querySelector(s);
const LS = { get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} } };
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const hhmm = iso => new Date(iso).toLocaleString('ro-RO', { timeZone: 'Europe/Bucharest', weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('on'); setTimeout(() => t.classList.remove('on'), 2200); };

const MODE_INFO = { c2: 'Cotă 2 · sigur', custom: '2–30 meciuri', '5x': 'Cel mai sigur', '10x': 'Risc mic', '25x': 'Risc mediu', '50x': 'Risc mare' };
let cLegs = +LS.get('gen_legs', 8) || 8, cTarget = LS.get('gen_ct', ''), cStrat = LS.get('gen_cs', 'lowest');
let DATA = { matches: [] }, SCORES = {}, mode = LS.get('gen_mode', '5x'), types = new Set(LS.get('gen_types', DEFAULT_TYPES)), ticket = null;
let days = new Set(LS.get('gen_days', [])), minO = LS.get('gen_minO', ''), maxO = LS.get('gen_maxO', ''), leagues = new Set(LS.get('gen_leagues', [])), CODES = {}, REQS = [], kmin = +LS.get('gen_k', 4);

function sub() {
  const n = M().filter(m => m.vulnerable && new Date(m.kickoff) > Date.now()).length;
  $('#sub').textContent = DATA.generatedAt ? `${n} meciuri vulnerabile încă neînceputute (semnal ${kmin} din 5) · actualizat ${new Date(DATA.generatedAt).toLocaleTimeString('ro-RO', { timeZone: 'Europe/Bucharest', hour: '2-digit', minute: '2-digit' })} (ora României)` : 'Nu sunt date încă. Revino în câteva minute.';
}
async function load() {
  const bust = '?t=' + Math.floor(Date.now() / 60000);
  try { DATA = await (await fetch('generator/azi.json' + bust, { cache: 'no-store' })).json(); } catch (e) { DATA = { matches: [] }; }
  try { SCORES = await (await fetch('generator/scoruri.json' + bust, { cache: 'no-store' })).json(); } catch (e) { SCORES = {}; }
  sub();
  try { CODES = await (await fetch('generator/coduri.json' + bust, { cache: 'no-store' })).json(); } catch (e) { CODES = {}; }
  try { const r = await (await fetch(`https://api.github.com/repos/jurjiuflorin/bilete/issues?labels=cod&state=open&per_page=30&t=${Date.now()}`)).json(); REQS = (Array.isArray(r) ? r : []).filter(i => !i.pull_request && i.user && i.user.login === 'jurjiuflorin').map(i => { const m = /```json\s*([\s\S]*?)```/.exec(i.body || ''); let d = {}; try { d = JSON.parse(m[1]); } catch (e) {} return { n: i.number, url: i.html_url, id: String(d.id || (/bilet (\d+)/.exec(i.title) || [])[1] || ''), mode: d.mode, total: d.total, n_sel: (d.sel || []).length, at: i.created_at }; }); } catch (e) { REQS = []; }
  renderDays(); renderK(); renderVul(); renderDraft(); renderMine(); renderLeagues(); renderTypes();
}

// ---- moduri + filtre ----
const STRATS = [['lowest', 'Sigur (cote mici)'], ['second_lowest', 'Echilibrat'], ['highest', 'Cote mari']];
function applyCustom() { Object.assign(MODES.custom, { legs: cLegs, preferredLegs: [cLegs, cLegs], maxLegs: cLegs, targetOdds: cTarget ? +cTarget : null, strategy: cStrat }); }
function renderCust() {
  $('#cust').hidden = mode !== 'custom'; if (mode !== 'custom') return;
  $('#legs-chips').innerHTML = [2, 3, 5, 8, 10, 15, 20, 25, 30].map(n => `<button type="button" data-n="${n}" aria-pressed="${n === cLegs}">${n}</button>`).join('');
  $('#legs').value = cLegs; $('#ctarget').value = cTarget;
  $('#cstrat').innerHTML = STRATS.map(([k, l]) => `<button type="button" data-s="${k}" aria-pressed="${k === cStrat}">${l}</button>`).join('');
  const nv = M().filter(m => m.vulnerable && (!leagues.size || leagues.has(m.league))).length;
  $('#cust-hint').textContent = `Meciuri vulnerabile disponibile acum: ${nv}${nv < cLegs ? ' · sunt mai puține decât ai cerut; poți alege pragul 3 din 5 sau adaugă ligi' : ''}. Fără cotă țintă, biletul are cele mai sigure ${cLegs} selecții după formă.`;
  applyCustom();
}
function setLegs(n) { cLegs = Math.max(2, Math.min(30, Math.round(+n) || 2)); LS.set('gen_legs', cLegs); renderCust(); }
$('#legs-chips').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setLegs(b.dataset.n); });
$('#legs').addEventListener('change', e => setLegs(e.target.value));
$('#ctarget').addEventListener('input', e => { cTarget = e.target.value; LS.set('gen_ct', cTarget); applyCustom(); });
$('#cstrat').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; cStrat = b.dataset.s; LS.set('gen_cs', cStrat); renderCust(); });
function renderModes() {
  $('#modes').innerHTML = Object.keys(MODES).map(k => `<button type="button" class="g-mode" data-m="${k}" aria-pressed="${k === mode}"><b>${k === 'custom' ? 'N+' : k}</b><span>${k === 'custom' ? 'Personalizat · 2–30 meciuri' : MODE_INFO[k]}</span></button>`).join('');
  renderCust();
}
function allTypes() { return [...Object.keys(MARKETS).filter(t => !MARKETS[t].optional), ...CORNER_LINES.map(cornerType), ...['h', 'a'].flatMap(sd => TEAM_CORNER_LINES.map(L => teamCornerType(sd, L))), ...Object.keys(MARKETS).filter(t => MARKETS[t].optional)]; }
function renderTypes() {
  $('#types').innerHTML = allTypes().map(t => `<button type="button" data-t="${t}" aria-pressed="${types.has(t)}">${esc(typeLabel(t))}${MARKETS[t] && MARKETS[t].optional ? ' (nerecomandat)' : ''}</button>`).join('');
  const def = types.size === DEFAULT_TYPES.length && DEFAULT_TYPES.every(t => types.has(t)) && !minO && !maxO && !leagues.size && kmin === 4 && !days.size;
  $('#adv-sum').textContent = def ? 'Piețe implicite, toate ligile' : days.size && !leagues.size ? days.size + ' zile selectate' : kmin !== 4 && !leagues.size ? 'Semnal ' + kmin + ' din 5' : leagues.size ? 'Ligi: ' + leagues.size + ' selectate' : 'Filtre personalizate';
}
$('#modes').addEventListener('click', e => { const b = e.target.closest('.g-mode'); if (!b) return; mode = b.dataset.m; LS.set('gen_mode', mode); renderModes(); });
$('#types').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const t = b.dataset.t; types.has(t) ? types.delete(t) : types.add(t); LS.set('gen_types', [...types]); renderTypes(); renderVul(); });
$('#minO').value = minO; $('#maxO').value = maxO;
$('#minO').addEventListener('input', e => { minO = e.target.value; LS.set('gen_minO', minO); renderTypes(); renderVul(); });
$('#maxO').addEventListener('input', e => { maxO = e.target.value; LS.set('gen_maxO', maxO); renderTypes(); renderVul(); });
$('#reset').addEventListener('click', () => { days = new Set(); LS.set('gen_days', []); renderDays(); kmin = 4; LS.set('gen_k', 4); renderK(); renderVul(); sub(); leagues = new Set(); LS.set('gen_leagues', []); renderLeagues(); types = new Set(DEFAULT_TYPES); minO = maxO = ''; $('#minO').value = $('#maxO').value = ''; LS.set('gen_types', [...types]); LS.set('gen_minO', ''); LS.set('gen_maxO', ''); renderTypes(); renderVul(); });
// recalculează semnalele după pragul ales (x din 5); piețele de cornere (model) folosesc x·20%
const withKAll = k => DATA.matches.map(m => { const markets = m.markets.map(x => ({ ...x, signal: x.sampleSize ? (x.hitHome >= k && x.hitAway >= k) : x.percentage >= k * 20 })); const signals = markets.filter(x => x.signal && !isAux(x.type)).length; return { ...m, markets, signals, vulnerable: signals >= 2 }; });
const withK = k => withKAll(k).filter(m => !days.size || days.has(dayKey(m.kickoff)));
const dayKey = iso => new Date(iso).toLocaleDateString('sv-SE', { timeZone: 'Europe/Bucharest' });
const dayLbl = k => { const t = dayKey(new Date()), tm = dayKey(Date.now() + 864e5); const d = new Date(k + 'T12:00:00Z'); const w = d.toLocaleDateString('ro-RO', { weekday: 'short', timeZone: 'UTC' }), dm = d.toLocaleDateString('ro-RO', { day: '2-digit', month: '2-digit', timeZone: 'UTC' }); return (k === t ? 'Azi' : k === tm ? 'Mâine' : w.charAt(0).toUpperCase() + w.slice(1)) + ' ' + dm; };
function renderDays() {
  const cnt = {}; for (const m of withKAll(kmin)) if (m.vulnerable && new Date(m.kickoff) > Date.now()) { const k = dayKey(m.kickoff); cnt[k] = (cnt[k] || 0) + 1; }
  const ks = Object.keys(cnt).sort(); window.__dayCnt = cnt; for (const k of [...days]) if (!cnt[k]) days.delete(k);
  const t0 = Date.now(), within = n => ks.filter(k => { const diff = Math.round((new Date(k + 'T12:00:00Z') - new Date(dayKey(t0) + 'T12:00:00Z')) / 864e5); return diff >= 0 && diff < n; });
  const same = a => a.length && a.length === days.size && a.every(k => days.has(k));
  $('#cust-dn').innerHTML = ks.length ? [1, 2, 3, 5, 7].map(n => { const a = within(n); return a.length ? `<button type="button" data-n="${n}" aria-pressed="${same(a)}">${n === 1 ? 'Azi' : 'Următoarele ' + n + ' zile'} <small>· ${a.reduce((x, k) => x + cnt[k], 0)}</small></button>` : ''; }).join('') : '';
  $('#cust-d').innerHTML = ks.length ? `<button type="button" data-d="" aria-pressed="${!days.size}">Toate zilele <small>· ${ks.reduce((a, k) => a + cnt[k], 0)}</small></button>` + ks.map(k => `<button type="button" data-d="${k}" aria-pressed="${days.has(k)}">${dayLbl(k)} <small>· ${cnt[k]} meciuri</small></button>`).join('') : '<span class="g-hint">Zilele apar când există meciuri vulnerabile.</span>';
}
$('#cust-dn').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const n = +b.dataset.n, t = dayKey(Date.now()); days = new Set(Object.keys(window.__dayCnt || {}).filter(k => Math.round((new Date(k + 'T12:00:00Z') - new Date(t + 'T12:00:00Z')) / 864e5) < n)); LS.set('gen_days', [...days]); refreshAll(); });
$('#cust-d').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.d; if (!k) days = new Set(); else days.has(k) ? days.delete(k) : days.add(k); LS.set('gen_days', [...days]); refreshAll(); });
function refreshAll() { renderDays(); renderK(); renderLeagues(); renderTypes(); renderVul(); renderCust(); sub(); }
const M = () => withK(kmin);
function renderK() {
  $('#kmin').innerHTML = [3, 4, 5].map(k => `<button type="button" data-k="${k}" aria-pressed="${k === kmin}">${k} din 5${k === 4 ? ' (implicit)' : ''}</button>`).join('');
  const cnt = k => withK(k).filter(m => m.vulnerable && (!leagues.size || leagues.has(m.league))).length;
  $('#cust-k').innerHTML = [3, 4, 5].map(k => `<button type="button" data-k="${k}" aria-pressed="${k === kmin}">${k} din 5 <small>· ${cnt(k)} meciuri</small></button>`).join('');
}
const setK = e => { const b = e.target.closest('button'); if (!b) return; kmin = +b.dataset.k; LS.set('gen_k', kmin); refreshAll(); };
$('#kmin').addEventListener('click', setK);
$('#cust-k').addEventListener('click', setK);
const filters = () => ({ marketTypes: [...types], minLineOdds: minO ? +minO : null, maxLineOdds: maxO ? +maxO : null, leagues: [...leagues] });
function renderLeagues() {
  const L = [...new Set(M().filter(m => m.vulnerable).map(m => m.league))].sort();
  $('#leagues').innerHTML = L.length ? L.map(x => `<button type="button" data-l="${esc(x)}" aria-pressed="${leagues.has(x)}">${esc(x)}</button>`).join('') : '<span class="g-hint">Ligile apar când există meciuri vulnerabile.</span>';
  $('#adv-sum').textContent = leagues.size ? `Ligi: ${leagues.size} selectate` : $('#adv-sum').textContent;
}
$('#leagues').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const l = b.dataset.l; leagues.has(l) ? leagues.delete(l) : leagues.add(l); LS.set('gen_leagues', [...leagues]); renderLeagues(); renderTypes(); renderK(); renderCust(); renderVul(); });
$('#vleagues').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.a === 'more') { vLgOpen = !vLgOpen; renderVul(); return; }
  if (b.dataset.a === 'all') leagues = new Set(); else { const l = b.dataset.l; leagues.has(l) ? leagues.delete(l) : leagues.add(l); }
  LS.set('gen_leagues', [...leagues]); renderLeagues(); renderTypes(); renderK(); renderCust(); renderVul(); });

// ---- generare ----
function recent() { return LS.get('gen_recent', []); }
function remember(sig) { LS.set('gen_recent', [...recent(), sig].slice(-8)); }
let outMsg = '';
const showT = () => { $('#out').innerHTML = outMsg + renderTicket(ticket); };
function generate() {
  outMsg = '';
  if (!DATA.matches.length) { $('#out').innerHTML = '<div class="g-msg">Nu avem încă meciuri analizate pentru următoarele zile. Datele se actualizează de câteva ori pe zi.</div>'; return; }
  if (mode === 'custom') applyCustom();
  const t = generateTicket({ matches: M(), mode, filters: filters(), recentSignatures: recent() });
  $('#again').hidden = false;
  if (t.error === 'not_enough_matches') { ticket = null; const vv = M().filter(m => m.vulnerable), nn = vv.filter(m => m.noOdds).length; $('#out').innerHTML = '<div class="g-msg"><b>Prea puține meciuri vulnerabile cu cotă</b> pentru filtrele alese.' + (nn ? ` Dintre cele ${vv.length} meciuri vulnerabile, ${nn} nu au cotă Superbet în datele de acum (se completează la următoarea actualizare) și nu pot intra pe bilet.` : '') + ' Încearcă să bifezi mai multe piețe, să scazi pragul sau să adaugi mai multe ligi/zile.</div>'; return; }
  if (t.error === 'target_odds_unreachable') { ticket = null; const p = t.partial; ticket = { ...p, id: Date.now(), generatedAt: new Date().toISOString(), partial: true }; outMsg = `<div class="g-msg"><b>Nu se poate atinge ținta ${p.targetOdds}x${mode === 'custom' ? ' cu ' + cLegs + ' meciuri' : ''}</b> cu meciurile de azi: cea mai bună combinație dă doar ${p.totalOdds}. Încearcă un mod mai mic sau mai multe piețe. Îl poți salva oricum.</div>`; showT(); return; }
  ticket = { ...t, id: Date.now() }; remember(t.signature);
  if (t.shortBy) outMsg = `<div class="g-msg"><b>Doar ${t.selections.length} meciuri disponibile</b> din ${t.selections.length + t.shortBy} cerute. Am pus tot ce se potrivește filtrelor.</div>`;
  showT();
}
const reason = s => s.sampleSize ? `gazde ${s.hitHome}/${s.sampleSize} · oaspeți ${s.hitAway}/${s.sampleSize}` : esc(s.model || 'model pe medii');
function renderTicket(t, mine) {
  const rows = t.selections.map((s, i) => { const imp = Math.round(100 / s.odds), edge = s.percentage - imp;
    return `<div class="g-sl"><div class="g-m">${esc(s.home)} – ${esc(s.away)}${s.res ? `<span class="g-res ${s.res}">${{ won: 'CÂȘTIGAT', lost: 'PIERDUT', void: 'ANULAT' }[s.res]}</span>` : ''}</div><div class="g-od">${s.odds.toFixed(2)}</div>
      <div class="g-meta">${hhmm(s.kickoff)} · ${esc(s.league)}</div><div class="g-mk">${esc(typeLabel(s.type))}</div>
      <div class="g-why">${reason(s)} · formă ${s.percentage}% vs cotă ${imp}% <span class="${edge > 0 ? 'g-ok' : 'g-no'}">(${edge > 0 ? '+' : ''}${edge} pp)</span></div>
      ${t.partial || mine ? '' : `<button type="button" class="g-sw" data-i="${i}">Schimbă meciul</button>`}</div>`; }).join('');
  const ok = !t.partial && t.totalOdds >= MODES[t.mode].minAccept && t.totalOdds <= MODES[t.mode].maxAccept;
  return `<div class="g-tk"><div class="g-tk-h"><div><b>${t.mode === 'custom' ? 'Bilet personalizat' : 'Bilet ' + t.targetOdds + 'x'}</b> <span>${t.selections.length} selecții</span></div><div><span>${t.targetOdds ? 'țintă ' + t.targetOdds : 'cele mai sigure'}</span> <span class="g-tot">${t.totalOdds.toFixed(2)}</span></div></div>${rows}
    ${mine ? '' : `<div class="g-tk-f"><small>${ok ? 'Cota totală e în intervalul țintei. ' : ''}Cotele pot varia până la pregătirea biletului.</small><span>${isSaved(t.id) ? '<button type="button" disabled>Salvat ✓</button>' : '<button type="button" id="save" class="g-primary">Salvează biletul</button>'} <button type="button" id="copy">Copiază</button></span></div>`}</div>`;
}
$('#go').addEventListener('click', generate);
$('#again').addEventListener('click', generate);
$('#out').addEventListener('click', e => {
  const sw = e.target.closest('.g-sw'); if (sw && ticket) { const r = swapSelection(ticket, +sw.dataset.i, M(), { filters: filters() }); if (r.error) return toast('Nu există alt meci potrivit'); ticket = r; if (isSaved(r.id)) saveMine(r); showT(); return; }
  if (e.target.id === 'save' && ticket) { saveMine(ticket); showT(); toast('Bilet salvat în „Biletele mele”'); return; }
  if (e.target.id === 'copy' && ticket) { const txt = `${ticket.mode === 'custom' ? 'Bilet personalizat' : 'Bilet ' + ticket.targetOdds + 'x'} · cotă ${ticket.totalOdds.toFixed(2)}\n` + ticket.selections.map(s => `${hhmm(s.kickoff)} ${s.home} – ${s.away}: ${typeLabel(s.type)} (${s.noOdds ? 'fără cotă' : s.odds.toFixed(2)})`).join('\n'); navigator.clipboard && navigator.clipboard.writeText(txt).then(() => toast('Copiat'), () => toast('Nu am putut copia')); }
});

// ---- biletele mele (salvate de tine, decontate din scoruri.json) ----
const isSaved = id => LS.get('gen_mine', []).some(x => x.id === id);
function saveMine(t) { const L = LS.get('gen_mine', []); const i = L.findIndex(x => x.id === t.id); if (i >= 0) L[i] = { ...L[i], ...t, code: L[i].code }; else L.unshift({ ...t }); LS.set('gen_mine', L.slice(0, 200)); renderMine(); }
const LBL = { c2: 'Bilet 2x', custom: 'Bilet personalizat', '5x': 'Bilet 5x', '10x': 'Bilet 10x', '25x': 'Bilet 25x', '50x': 'Bilet 50x' };
function renderMine() {
  const L = LS.get('gen_mine', []); $('#nmine').textContent = (L.length ? '(' + L.length + ')' : '') + (REQS.length ? ' · ' + REQS.length + ' cereri' : '');
  const J = L.map(t => { const sels = t.selections.map(s => ({ ...s, res: judgeSelection(s, SCORES[s.matchId]) })); return { t, sels, st: judgeTicket(sels) }; });
  const w = J.filter(x => x.st === 'won').length, l = J.filter(x => x.st === 'lost').length;
  $('#reqs').innerHTML = REQS.length ? `<div class="g-reqs"><h3>Cereri de cod în așteptare (${REQS.length})</h3><p class="g-hint">Încă nu au fost procesate. Dacă vrei să renunți la una, deschide-o și apasă „Close issue”, înainte să-mi spui să fac codurile.</p>${REQS.map(r => { const t = L.find(x => String(x.id) === r.id); return `<div class="g-rq"><span><b>${esc(LBL[(t && t.mode) || r.mode] || 'Bilet')} · cotă ${(t ? t.totalOdds : r.total) ? Number(t ? t.totalOdds : r.total).toFixed(2) : '–'}</b> · ${t ? t.selections.length : r.n_sel} selecții · ${hhmm(r.at)}</span><a href="${r.url}" target="_blank" rel="noopener">Anulează</a></div>`; }).join('')}</div>` : '';
  $('#mstats').innerHTML = L.length ? `<div class="g-sum"><div><b>${L.length}</b><span>generate</span></div><div><b>${w}</b><span>câștigate</span></div><div><b>${l}</b><span>pierdute</span></div><div><b>${L.length - w - l}</b><span>în așteptare</span></div></div>` : '';
  $('#mine').innerHTML = L.length ? J.map(({ t, sels, st }) => `<div class="g-mine-t ${st || ''}" data-id="${t.id}"><div class="h"><b>${LBL[t.mode] || 'Bilet'} · cotă ${ticketOdds(sels).toFixed(2)}</b><span>${STAT_[st] || 'în așteptare'} · ${hhmm(t.generatedAt)}</span></div>
      <ul>${sels.map(s => `<li>${esc(s.home)} – ${esc(s.away)}: ${esc(typeLabel(s.type))} (${s.noOdds ? 'fără cotă' : s.odds.toFixed(2)})${s.res ? `<span class="g-res ${s.res}">${STAT_[s.res]}</span>` : isCornerType(s.type) ? ' <i>(cornere: decontare manuală)</i>' : ''}</li>`).join('')}</ul>
      ${codeBox(t)}<div class="g-act"><label>Cod agenție<input class="g-code" value="${esc(CODES[t.id] ? CODES[t.id].code : t.code || '')}" placeholder="ex. 990O-KLTRBB" maxlength="14"></label><button type="button" class="g-cp">Copiază</button><button type="button" class="g-del">Șterge</button></div></div>`).join('') : '<div class="g-msg">Încă nu ai bilete salvate. Generează unul din tabul „Generator” și apasă „Salvează biletul”.</div>';
}
const REPO = 'jurjiuflorin/bilete';
// piețe multiple la același meci = un singur „Bet Builder” (o linie pe meci, ca în sarcina de coduri)
function bbLines(sels) { const g = new Map(); for (const s of sels) { if (!g.has(s.matchId)) g.set(s.matchId, []); g.get(s.matchId).push(s); }
  return [...g.values()].map(L => { const f = L[0], o = L.every(x => !x.noOdds) ? L.reduce((a, x) => a * x.odds, 1) : null;
    return `${new Date(f.kickoff).toLocaleTimeString('ro-RO', { timeZone: 'Europe/Bucharest', hour: '2-digit', minute: '2-digit' })} ${f.home} – ${f.away}: ${L.length > 1 ? 'Bet Builder ' + L.map(x => typeLabel(x.type)).join(' + ') : typeLabel(L[0].type)}${o ? ' (' + o.toFixed(2) + ')' : ''} [id ${f.matchId}]`; }); }
function reqUrl(t) { const body = JSON.stringify({ id: t.id, mode: t.mode, total: t.totalOdds, sel: t.selections.map(s => [s.matchId, s.type, s.odds]), lines: bbLines(t.selections) });
  return `https://github.com/${REPO}/issues/new?labels=cod&title=${encodeURIComponent('Cod Superbet · bilet ' + t.id)}&body=${encodeURIComponent('Cerere de cod de agenție (nu se plasează nimic). Trimite issue-ul; codul apare pe site la bilet.\n\n```json\n' + body + '\n```')}`; }
function codeBox(t) {
  const c = CODES[t.id];
  if (c) return `<div class="g-cod"><small>COD SUPERBET (agenție)</small><b>${esc(c.code)}</b><span>${c.odds ? 'cotă la pregătire ' + c.odds + ' · ' : ''}${hhmm(c.at)} · tu decizi dacă îl plasezi</span></div>`;
  const rq = REQS.find(r => r.id === String(t.id));
  if (rq) return `<div class="g-cod wait"><small>Cerere trimisă (#${rq.n})</small><span>Aștept codul. Apare aici după ce îl pregătesc.</span> <a href="${rq.url}" target="_blank" rel="noopener" class="g-lnk2">Anulează</a></div>`;
  if (t.req) return `<div class="g-cod wait"><small>Cerere trimisă</small><span>Aștept codul. Apare aici după ce îl pregătesc; reîncarcă pagina mai târziu.</span> <a href="${reqUrl(t)}" target="_blank" rel="noopener" class="g-lnk2">Retrimite</a></div>`;
  return `<div class="g-cod"><a href="${reqUrl(t)}" target="_blank" rel="noopener" class="g-ask" data-ask="${t.id}">Cere cod Superbet</a></div>`;
}
const STAT_ = { won: 'CÂȘTIGAT', lost: 'PIERDUT', void: 'ANULAT' };
$('#mine').addEventListener('input', e => { if (!e.target.classList.contains('g-code')) return; const id = +e.target.closest('.g-mine-t').dataset.id; const L = LS.get('gen_mine', []); const t = L.find(x => x.id === id); if (t) { t.code = e.target.value.trim().toUpperCase(); LS.set('gen_mine', L); } });
$('#mine').addEventListener('click', e => { const ask = e.target.closest('.g-ask'); if (ask) { const L = LS.get('gen_mine', []), t = L.find(x => x.id === +ask.dataset.ask); if (t) { t.req = Date.now(); LS.set('gen_mine', L); setTimeout(renderMine, 400); } return; } const card = e.target.closest('.g-mine-t'); if (!card) return; const id = +card.dataset.id; const L = LS.get('gen_mine', []); const t = L.find(x => x.id === id); if (!t) return;
  if (e.target.classList.contains('g-del')) { if (e.target.dataset.sure) { LS.set('gen_mine', L.filter(x => x.id !== id)); renderMine(); } else { e.target.dataset.sure = '1'; e.target.textContent = 'Sigur?'; setTimeout(() => { e.target.dataset.sure = ''; e.target.textContent = 'Șterge'; }, 2500); } }
  if (e.target.classList.contains('g-cp')) { const txt = `${LBL[t.mode] || 'Bilet'} · cotă ${ticketOdds(t.selections).toFixed(2)}${t.code ? ' · cod ' + t.code : ''}\n` + t.selections.map(s => `${hhmm(s.kickoff)} ${s.home} – ${s.away}: ${typeLabel(s.type)} (${s.noOdds ? 'fără cotă' : s.odds.toFixed(2)})`).join('\n'); navigator.clipboard && navigator.clipboard.writeText(txt).then(() => toast('Copiat'), () => toast('Nu am putut copia')); } });

// ---- lista meciurilor vulnerabile ----
const sc = x => `${x.ft[0]}-${x.ft[1]} <span>(${x.ht[0]}-${x.ht[1]})</span>`;
let vAll = !!LS.get('gen_vall', false);
let vLgOpen = false;
function renderVul() {
  const upAll = M().filter(m => new Date(m.kickoff) > Date.now()).sort((a, b) => new Date(a.kickoff) - new Date(b.kickoff));
  // filtru pe ligi (același set ca la „Filtre avansate”, deci se aplică și la generare)
  const lgBase = vAll ? upAll : upAll.filter(m => m.vulnerable), lgCnt = {}; for (const m of lgBase) lgCnt[m.league] = (lgCnt[m.league] || 0) + 1;
  const lgs = Object.keys(lgCnt).sort((a, b) => lgCnt[b] - lgCnt[a] || a.localeCompare(b, 'ro')); for (const l of leagues) if (!lgCnt[l]) { /* ligă aleasă fără meciuri în perioada curentă */ lgs.push(l); lgCnt[l] = 0; }
  const shown = vLgOpen ? lgs : lgs.slice(0, 10);
  $('#vleagues').innerHTML = lgs.length > 1 || leagues.size ? `<button type="button" data-a="all" aria-pressed="${!leagues.size}">Toate ligile <small>· ${lgBase.length}</small></button>` + shown.map(l => `<button type="button" data-l="${esc(l)}" aria-pressed="${leagues.has(l)}">${esc(l)} <small>· ${lgCnt[l]}</small></button>`).join('') + (lgs.length > 10 ? `<button type="button" class="g-more" data-a="more">${vLgOpen ? 'Mai puține ▴' : 'Toate ligile (' + lgs.length + ') ▾'}</button>` : '') : '';
  const up = leagues.size ? upAll.filter(m => leagues.has(m.league)) : upAll;
  const hasChip = m => m.markets.some(x => okMk(x) && x.signal);
  const nv = up.filter(m => m.vulnerable && hasChip(m)).length;
  const V = vAll ? up : up.filter(m => m.vulnerable && hasChip(m));
  $('#vcnt').textContent = V.length ? `(${V.length})` : '';
  $('#vmode').innerHTML = `<button type="button" data-a="0" aria-pressed="${!vAll}">Vulnerabile <small>· ${nv}</small></button><button type="button" data-a="1" aria-pressed="${vAll}">Toate meciurile analizate <small>· ${up.length}</small></button>`;
  const chips = m => { const A5 = all5(m), allOn = A5.length > 1 && A5.every(x => draft.some(d => d.matchId === m.matchId && d.type === x.type));
    const head = A5.length > 1 ? `<button type="button" class="g-all" data-mid="${esc(String(m.matchId))}" aria-pressed="${allOn}">${allOn ? '✓ ' : '+ '}Toate 5/5 (${A5.length}) → Bet Builder</button>` : '';
    return head + chips0(m); };
  const chips0 = m => { const L = m.markets.filter(x => okMk(x) && (vAll && !m.vulnerable ? (x.sampleSize ? x.hitHome + x.hitAway >= 6 : x.percentage >= 60) : x.signal)); return L.length ? L.map(x => { const on = draft.some(d => d.matchId === m.matchId && d.type === x.type), can = x.odds > 1; return `<button type="button" class="g-pk" data-mid="${esc(String(m.matchId))}" data-t="${esc(x.type)}" aria-pressed="${on}" ${can ? '' : 'data-off="1" title="Fără cotă Superbet, nu se poate adăuga pe bilet"'}>${on ? '✓ ' : can ? '+ ' : ''}${esc(typeLabel(x.type))}${x.odds ? ` @${x.odds.toFixed(2)}` : ''}<em>${x.sampleSize ? `${x.hitHome}/${x.sampleSize} · ${x.hitAway}/${x.sampleSize}` : x.percentage + '%'}</em></button>`; }).join('') : '<span>Fără semnal puternic<em>statistică informativă</em></span>'; };
  $('#vul').innerHTML = V.length ? V.map(m => `<div class="g-vm"><div class="g-vm-h"><b>${esc(m.home)} – ${esc(m.away)}</b><span>${hhmm(m.kickoff)} · ${esc(m.league)}${m.noOdds ? ' · fără cote Superbet' : ''}${vAll && !m.vulnerable ? ' · nevulnerabil' : ''}</span></div>
    <div class="g-sg">${chips(m)}</div>
    <div class="g-lf"><div><b>${esc(m.home)}, ultimele 5</b>${m.last5.home.map(x => `<p>${x.home ? 'acasă' : 'depl.'} vs ${esc(x.opp)} · ${sc(x)}</p>`).join('')}</div>
    <div><b>${esc(m.away)}, ultimele 5</b>${m.last5.away.map(x => `<p>${x.home ? 'acasă' : 'depl.'} vs ${esc(x.opp)} · ${sc(x)}</p>`).join('')}</div></div></div>`).join('')
    : '<div class="g-msg">Niciun meci neînceput acum pentru filtrele alese. Verifică mai târziu sau mâine dimineață.</div>';
}
// ---- biletul în lucru: apeși pe o piață din analiza meciului ca să o adaugi ----
// piețe 5/5 la ambele echipe (fără cele deja incluse de o piață mai strictă: ex. Peste 2.5 include Peste 1.5, 1 include 1X) -> un singur Bet Builder
const IMPL = { over_2_5_ft: ['over_1_5_ft', 'gg_or_o25'], first_half_over_1_5: ['first_half_over_0_5'], btts_yes: ['gg_or_o25'], gg_and_o25: ['btts_yes', 'over_2_5_ft', 'over_1_5_ft', 'gg_or_o25'], win_home: ['dc_1x', 'dc_12'], win_away: ['dc_x2', 'dc_12'], under_2_5_ft: ['under_3_5_ft'] };
const okMk = x => types.has(x.type) && (!(x.odds > 1) || ((!minO || x.odds >= +minO) && (!maxO || x.odds <= +maxO)));
function all5(m) { const f = m.markets.filter(x => okMk(x) && x.sampleSize && x.hitHome === x.sampleSize && x.hitAway === x.sampleSize); const drop = new Set(f.flatMap(x => IMPL[x.type] || [])); return f.filter(x => !drop.has(x.type)); }
let draft = LS.get('gen_draft', []); let draftOpen = false;
const saveDraft = () => LS.set('gen_draft', draft);
function renderDraft() {
  const bar = $('#draft'); if (!draft.length) { bar.hidden = true; bar.innerHTML = ''; return; }
  const tot = draft.reduce((a, s) => a * s.odds, 1), nOd = draft.filter(s => s.noOdds).length; bar.hidden = false;
  bar.innerHTML = `<div class="g-dh"><button type="button" class="g-dt" data-a="toggle">Biletul meu: <b>${draft.length}</b> ${draft.length === 1 ? 'selecție' : 'selecții'} · cotă <b>${draft.length > new Set(draft.map(d => d.matchId)).size ? '≈' : ''}${tot.toFixed(2)}</b> <span>${draftOpen ? '▾' : '▴'}</span></button><span><button type="button" data-a="clear">Golește</button><button type="button" class="g-primary" data-a="save">Salvează</button></span></div>`
    + (draftOpen ? `<ul class="g-dl">${draft.map((s, i) => `<li><span><b>${esc(s.home)} – ${esc(s.away)}</b><small>${hhmm(s.kickoff)} · ${esc(typeLabel(s.type))}</small></span><i>${(s.noOdds ? 'fără cotă' : s.odds.toFixed(2))}</i><button type="button" data-a="rm" data-i="${i}" aria-label="Scoate">×</button></li>`).join('')}</ul>` : '');
}
$('#vul').addEventListener('click', e => {
  const ab = e.target.closest('.g-all');
  if (ab) { const m = DATA.matches.find(x => String(x.matchId) === ab.dataset.mid); if (!m) return; const A5 = all5(m), has = x => draft.some(d => d.matchId === m.matchId && d.type === x.type);
    if (A5.every(has)) draft = draft.filter(d => !(d.matchId === m.matchId && A5.some(x => x.type === d.type)));
    else { for (const x of A5) if (!has(x)) draft.push({ matchId: m.matchId, home: m.home, away: m.away, league: m.league, kickoff: m.kickoff, type: x.type, odds: x.odds > 1 ? x.odds : 1, noOdds: !(x.odds > 1) || undefined, percentage: x.percentage, hitHome: x.hitHome, hitAway: x.hitAway, sampleSize: x.sampleSize, model: x.model }); draft.sort((a, c) => new Date(a.kickoff) - new Date(c.kickoff)); }
    saveDraft(); renderVul(); renderDraft(); return; }
  const b = e.target.closest('.g-pk'); if (!b) return; 
  const m = DATA.matches.find(x => String(x.matchId) === b.dataset.mid), x = m && m.markets.find(y => y.type === b.dataset.t); if (!m || !x) return;
  const i = draft.findIndex(d => d.matchId === m.matchId && d.type === x.type);
  if (i >= 0) draft.splice(i, 1);
  else { // Bet Builder: mai multe piețe per meci
    draft.push({ matchId: m.matchId, home: m.home, away: m.away, league: m.league, kickoff: m.kickoff, type: x.type, odds: x.odds > 1 ? x.odds : 1, noOdds: !(x.odds > 1) || undefined, percentage: x.percentage, hitHome: x.hitHome, hitAway: x.hitAway, sampleSize: x.sampleSize, model: x.model }); draft.sort((a, c) => new Date(a.kickoff) - new Date(c.kickoff)); }
  saveDraft(); renderVul(); renderDraft();
});
$('#draft').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const a = b.dataset.a;
  if (a === 'toggle') draftOpen = !draftOpen;
  else if (a === 'rm') draft.splice(+b.dataset.i, 1);
  else if (a === 'clear') { draft = []; draftOpen = false; }
  else if (a === 'save') { const t = { id: Date.now(), mode: 'custom', targetOdds: null, totalOdds: +ticketOdds(draft).toFixed(2), generatedAt: new Date().toISOString(), signature: 'manual:' + draft.map(s => s.matchId + s.type).join(','), selections: draft }; saveMine(t); draft = []; draftOpen = false; saveDraft(); renderVul(); renderDraft(); toast('Bilet salvat în „Biletele mele”'); const sb = [...$('#seg').children].find(x => x.dataset.v === 'mine'); if (sb) sb.click(); window.scrollTo(0, 0); return; }
  saveDraft(); renderVul(); renderDraft();
});
$('#vmode').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; vAll = b.dataset.a === '1'; LS.set('gen_vall', vAll); renderVul(); });

// ---- rubrica „Bilete generator (test)” ----
const STAT = { won: 'CÂȘTIGAT', lost: 'PIERDUT', void: 'ANULAT' };
$('#seg').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; for (const x of $('#seg').children) x.setAttribute('aria-pressed', String(x === b)); $('#v-gen').hidden = b.dataset.v !== 'gen'; $('#v-mine').hidden = b.dataset.v !== 'mine'; });
renderModes(); renderTypes(); load();
