// Salvează cota „de închidere” (ultima cotă văzută înainte de meci) pentru sugestiile zilei,
// în sugestii/inchidere/<zi>.json: { "<idMeci>|<categorie>": { od, t } }. Rulat des, în timpul zilei.
// Ulterior comparăm cota la care am dat sugestia cu cea de închidere (dacă piața se mișcă spre noi, avem informație reală).
import fs from 'node:fs';
const BB = 'https://production-superbet-bmb.freetls.fastly.net/betbuilder/v3/getBetbuilderMarketsForMatch?lang=ro-RO&target=SB_RO&match_id=';
const key = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Bucharest' }).format(new Date());
const f = `sugestii/${key}.json`; if (!fs.existsSync(f)) { console.log('fără listă azi'); process.exit(0); }
const day = JSON.parse(fs.readFileSync(f, 'utf8'));
const MK = { goluri: ['Total goluri', /^Peste (\d+\.5) goluri$/, 'Peste '], sub: ['Total goluri', /^Sub (\d+\.5) goluri$/, 'Sub '], cornere: ['Total cornere', /^Peste (\d+\.5) cornere$/, 'Peste '], cartonase: ['Total cartonașe', /^Peste (\d+\.5) cartonașe$/, 'Peste '] };
fs.mkdirSync('sugestii/inchidere', { recursive: true });
const out = `sugestii/inchidere/${key}.json`; let cur = {}; try { cur = JSON.parse(fs.readFileSync(out, 'utf8')); } catch (e) {}
const now = Date.now(); const byMatch = new Map();
for (const [cat, list] of Object.entries(day.sugestii || {})) for (const z of list) if (new Date(z.when) > now && !z.rez) { (byMatch.get(z.id) || byMatch.set(z.id, []).get(z.id)).push([cat, z]); }
let n = 0;
for (const [id, zs] of byMatch) {
  let j; try { const r = await fetch(BB + id, { headers: { 'user-agent': 'Mozilla/5.0', accept: 'application/json' } }); if (!r.ok) continue; j = await r.json(); } catch (e) { continue; }
  for (const [cat, z] of zs) {
    let m, name;
    if (cat === 'gg') { m = (j.markets || []).find(x => x.name === 'Ambele echipe marchează (GG)'); name = 'Da'; }
    else { const [mn, re, pre] = MK[cat] || []; if (!mn) continue; const r = re.exec(z.sel); if (!r) continue; m = (j.markets || []).find(x => x.name === mn); name = pre + r[1]; }
    const o = m && (m.odds || []).find(x => x.name === name && x.price);
    if (o) { cur[id + '|' + cat] = { od: o.price, t: new Date().toISOString() }; n++; }
  }
}
fs.writeFileSync(out, JSON.stringify(cur, null, 1) + '\n'); console.log('cote de închidere actualizate:', n);
