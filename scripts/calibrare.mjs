// Raport de calibrare al sugestiilor: șansa estimată vs. rata reală pe categorie și, dacă există, mișcarea cotei (CLV).
// Scrie sugestii/calibrare.json (folosit pentru decizii, nu modifică sugestiile).
import fs from 'node:fs';
const rows = [];
for (const f of fs.readdirSync('sugestii').filter(x => /^\d{4}-\d\d-\d\d\.json$/.test(x)).sort()) {
  const d = JSON.parse(fs.readFileSync('sugestii/' + f, 'utf8')); let cl = {}; try { cl = JSON.parse(fs.readFileSync('sugestii/inchidere/' + f, 'utf8')); } catch (e) {}
  for (const [cat, l] of Object.entries(d.sugestii || {})) for (const z of l) rows.push({ ...z, cat, d: d.data, close: (cl[z.id + '|' + cat] || {}).od });
}
const J = rows.filter(r => r.rez === 'won' || r.rez === 'lost'); const cats = {};
for (const r of J) { const c = cats[r.cat] ||= { n: 0, w: 0, p: 0, roi: 0, clvN: 0, clv: 0 }; c.n++; c.w += r.rez === 'won'; c.p += r.p; c.roi += r.rez === 'won' ? r.od - 1 : -1; if (r.close) { c.clvN++; c.clv += r.od / r.close - 1; } }
const out = { generat: new Date().toISOString(), total: J.length, categorii: {} };
for (const [k, c] of Object.entries(cats)) out.categorii[k] = { n: c.n, rata: +(c.w / c.n).toFixed(3), estimat: +(c.p / c.n).toFixed(3), bias: +(c.p / c.n - c.w / c.n).toFixed(3), roi: +(c.roi / c.n).toFixed(3), clv: c.clvN ? +(c.clv / c.clvN).toFixed(4) : null, clv_n: c.clvN };
fs.writeFileSync('sugestii/calibrare.json', JSON.stringify(out, null, 1) + '\n'); console.log(JSON.stringify(out.categorii));
