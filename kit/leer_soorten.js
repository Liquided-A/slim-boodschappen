/* Leert per woord bij welke soort product het hoort (melk, vlees, snoep, dierenvoer ...), zodat zoeken op "melk" melk
   geeft en geen melkchocolade. Voorbeelden: de afdeling in de productlinks van Vomar en de categorie van de aanbiedingen.
   Gebruik: node kit/leer_soorten.js data.b64 web/soorten.js   (los draaien; niet elke dag nodig)
   Uitkomst: alleen woorden met gewichten, geen producten of prijzen. Met --meet: betrouwbaarheid op 20% achtergehouden voorbeelden. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib');
const [dataFile, out] = process.argv.slice(2), MEET = process.argv.includes('--meet');
const D = JSON.parse(zlib.gunzipSync(Buffer.from(fs.readFileSync(dataFile, 'utf8').trim(), 'base64')));
const ctx = {}; vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'engine.js'), 'utf8') + '\nObject.assign(globalThis, {kindFeatures});', ctx);

/* soort -> [afdeling in de app, groepen bij Vomar] */
const KINDS = {
  aardappel: ['groente-fruit', 'vers/aardappelen'], groente: ['groente-fruit', 'vers/groente vers/verse-kruiden'], fruit: ['groente-fruit', 'vers/fruit'],
  vlees: ['vlees', 'vers/vlees vers/kip-kalkoen diepvries/diepvries-vlees'], vleeswaren: ['kaas', 'vers/vleeswaren-salades'], vis: ['vis', 'vers/verse-vis diepvries/diepvries-vis-schaaldieren'],
  vega: ['vega', 'vers/vegetarisch'], zuivel: ['zuivel-eieren', 'vers/zuivel-boter-eieren frisdrank-sappen-koffie-thee/houdbare-zuivel'], kaas: ['kaas', 'vers/kaas'],
  tapas: ['maaltijden', 'vers/verse-tapas'], maaltijd: ['maaltijden', 'vers/verse-maaltijden-maaltijdsalades diepvries/diepvriesmaaltijden'],
  brood: ['brood-bakkerij', 'vers/brood diepvries/diepvries-brood-bladerdeeg'], gebak: ['brood-bakkerij', 'vers/banket vers/vers-gebak vers/ontbijt diepvries/diepvries-gebak'],
  pizza: ['diepvries', 'diepvries/diepvries-pizza-s'], snack: ['diepvries', 'diepvries/diepvries-snacks'], friet: ['diepvries', 'diepvries/diepvriesaardappelen'], ijs: ['diepvries', 'diepvries/ijs'],
  diepvriesgroente: ['diepvries', 'diepvries/diepvries-groente diepvries/diepvries-fruit'], noten: ['snoep-koek-chips', 'vers/verse-noten'], sap: ['frisdrank', 'vers/verse-sappen frisdrank-sappen-koffie-thee/vruchtensap-siropen'],
  frisdrank: ['frisdrank', 'frisdrank-sappen-koffie-thee/frisdrank'], koffiethee: ['koffie-thee', 'frisdrank-sappen-koffie-thee/koffie-cacao-en-thee'],
  bier: ['bier', 'bier-wijn-sterke-drank/bier'], wijn: ['wijn', 'bier-wijn-sterke-drank/wijnen-port-sherry-s'], sterk: ['sterke-drank', 'bier-wijn-sterke-drank/sterke-dranken'],
  bakken: ['ontbijt', 'voorraadkast/bakproducten voorraadkast/zoetstoffen'], beleg: ['ontbijt', 'voorraadkast/broodbeleg'], ontbijt: ['ontbijt', 'voorraadkast/ontbijt'],
  dieet: ['gezondheid', 'voorraadkast/bewuste-voeding'], koekchips: ['snoep-koek-chips', 'voorraadkast/chips-koek-snacks-nootjes voorraadkast/tussendoortjes'], snoep: ['snoep-koek-chips', 'voorraadkast/chocolade-snoep'],
  pasta: ['pasta-rijst-wereldkeuken', 'voorraadkast/pasta-rijst-wereldmarkt'], conserven: ['soepen-conserven-sauzen', 'voorraadkast/soepen-conserven-sauzen-smaakmakers'],
  baby: ['baby-kind', 'baby-kind/baby-en-kindervoeding baby-kind/babyverzorging baby-kind/luiers'], dier: ['huisdier', 'huisdieren/diepvries-dierenvoeding huisdieren/dierbenodigdheden huisdieren/dierenvoeding'],
  papier: ['huishouden', 'huishouden/keukenpapier huishouden/toiletpapier huishouden/zakdoekjes-tissues'], schoonmaak: ['huishouden', 'huishouden/lucht-toiletverfrissers huishouden/schoonmaakmiddelen huishouden/toiletreinigers-blokjes huishouden/wasmiddelen-wasverzachter huishouden/vuilnis-stofzuigerzakken'],
  verzorging: ['drogisterij', 'drogisterij/bad-douche-zeep drogisterij/dameshygiene drogisterij/deodorant drogisterij/haarverzorging drogisterij/huidverzorging drogisterij/mondverzorging drogisterij/voorbehoedsmiddelen drogisterij/ehbo'],
  medicijn: ['gezondheid', 'drogisterij/geneesmiddelen'], nonfood: ['overig', 'huishouden/batterijen-lampen huishouden/koken-wonen koken-tafelen-non-food/haardhout-barbecue koken-tafelen-non-food/kaarsen koken-tafelen-non-food/kantoorartikelen koken-tafelen-non-food/koken-wonen koken-tafelen-non-food/tuin']
};
const NAMES = Object.keys(KINDS), ofGroup = {};
NAMES.forEach(k => KINDS[k][1].split(' ').forEach(g => { ofGroup[g] = k; }));
/* welke soorten kunnen er in een categorie van de aanbiedingen zitten */
const INCAT = {'zuivel-eieren': 'zuivel', 'groente-fruit': 'aardappel groente fruit', vlees: 'vlees vleeswaren', vis: 'vis', vega: 'vega', kaas: 'kaas vleeswaren tapas', 'brood-bakkerij': 'brood gebak',
  ontbijt: 'ontbijt beleg bakken', 'pasta-rijst-wereldkeuken': 'pasta', 'soepen-conserven-sauzen': 'conserven', maaltijden: 'maaltijd tapas pizza', diepvries: 'pizza snack friet ijs diepvriesgroente vis vlees maaltijd gebak brood',
  'snoep-koek-chips': 'snoep koekchips noten', 'koffie-thee': 'koffiethee', frisdrank: 'frisdrank sap', bier: 'bier', wijn: 'wijn', 'sterke-drank': 'sterk', 'bier-wijn-sterke-drank': 'bier wijn sterk', 'baby-kind': 'baby',
  huishouden: 'papier schoonmaak', huidverzorging: 'verzorging', haarverzorging: 'verzorging', mondverzorging: 'verzorging', deodorant: 'verzorging', drogisterij: 'verzorging medicijn', gezondheid: 'medicijn dieet', huisdier: 'dier'};

const ex = [], deals = [];
D.stores.forEach(st => {
  if (st.k === 'vomar') for (let i = 0; i < st.r; i++){ const k = ofGroup[st.l[i].split('/').slice(0, 2).join('/')]; if (k) ex.push({n: st.n[i], k}); }
  for (let j = 0; j < st.n.length - st.r; j++){ const c = INCAT[D.cats[st.pc[j]]]; if (c) deals.push({n: st.n[st.r + j], ks: c.split(' ')}); }
});
/* gelijke namen één keer */
const uniq = a => { const s = new Set(); return a.filter(x => { const k = x.n.toLowerCase(); if (s.has(k)) return false; s.add(k); return true; }); };
const E1 = uniq(ex), E2 = uniq(deals);

function train(list){
  const w = new Map(), tot = Object.create(null); let V = 0;
  list.forEach(({n, k}) => ctx.kindFeatures(n).forEach(f => { let c = w.get(f); if (!c){ w.set(f, c = Object.create(null)); V++; } c[k] = (c[k] || 0) + 1; tot[k] = (tot[k] || 0) + 1; }));
  /* per woord: kans op elke soort, los van hoeveel producten een soort heeft */
  const m = new Map();
  w.forEach((c, f) => {
    const n = Object.values(c).reduce((a, b) => a + b, 0); if (n < 2) return;
    const r = Object.entries(c).map(([k, v]) => [k, v / Math.sqrt(tot[k])]), z = r.reduce((a, x) => a + x[1], 0);
    m.set(f, {n, p: r.map(([k, v]) => [k, v / z]).sort((a, b) => b[1] - a[1])});
  });
  return m;
}
function guess(m, name, among){
  const s = Object.create(null); const fs = ctx.kindFeatures(name); let hit = 0;
  fs.forEach(f => { const e = m.get(f); if (!e) return; hit++; const base = 0.02, conf = Math.min(1, Math.log2(1 + e.n) / 4) * (f[0] === '~' ? 0.5 : f[0] === '>' ? 0.8 : 1);
    const p = Object.create(null); e.p.forEach(([k, v]) => { p[k] = v; });
    NAMES.forEach(k => { s[k] = (s[k] || 0) + conf * Math.log((p[k] || 0) * 0.95 + base); }); });
  if (!hit) return null;
  const c = (among || NAMES).map(k => [k, Math.exp(s[k])]), z = c.reduce((a, x) => a + x[1], 0);
  return c.map(([k, v]) => [k, v / z]).sort((a, b) => b[1] - a[1]);
}
/* twee rondes: eerst van Vomar leren, dan de aanbiedingen binnen hun categorie een soort geven en daar ook van leren */
function learn(v, d){
  let m = train(v);
  for (let r = 0; r < 2; r++) m = train(v.concat(d.map(x => { const g = x.ks.length === 1 ? [[x.ks[0], 1]] : guess(m, x.n, x.ks); return g && g[0][1] >= 0.5 ? {n: x.n, k: g[0][0]} : null; }).filter(Boolean)));
  return m;
}
if (MEET){
  const hold = (x, i) => i % 5 === 0, a = E1.filter((x, i) => !hold(x, i)), b = E1.filter(hold), da = E2.filter((x, i) => !hold(x, i)), db = E2.filter(hold), m = learn(a, da);
  const tel = (list, ok) => { const r = {n: 0, goed: 0, zeker: 0, zekergoed: 0}; const f = {}; list.forEach(x => { const g = guess(m, x.n); r.n++; if (!g) return; const o = ok(g[0][0], x); if (o) r.goed++; else { const k = (x.k || x.ks[0]) + '>' + g[0][0]; (f[k] = f[k] || []).push(x.n); } if (g[0][1] >= 0.6){ r.zeker++; if (o) r.zekergoed++; } });
    console.log(list.length, 'goed', (100 * r.goed / r.n).toFixed(1) + '%', 'zeker', (100 * r.zeker / r.n).toFixed(1) + '%', 'daarvan goed', (100 * r.zekergoed / r.zeker).toFixed(1) + '%'); return f; };
  const f = tel(b, (k, x) => k === x.k); tel(db, (k, x) => x.ks.includes(k));
  console.log(Object.entries(f).sort((p, q) => q[1].length - p[1].length).slice(0, 22).map(([k, v]) => k + ' ' + v.length + ': ' + v.slice(0, 3).join(' ; ')).join('\n'));
} else {
  const m = learn(E1, E2), code = k => String.fromCharCode(NAMES.indexOf(k) < 26 ? 65 + NAMES.indexOf(k) : 97 + NAMES.indexOf(k) - 26);
  const rows = [];
  m.forEach((e, f) => { const p = e.p.filter(x => x[1] >= 0.04).slice(0, 5); rows.push(f + ':' + Math.min(15, e.n).toString(16) + p.map(([k, v]) => code(k) + Math.min(9, Math.round(v * 9.9) || 1)).join('')); });
  fs.writeFileSync(out, '/* Gemaakt door kit/leer_soorten.js; niet met de hand wijzigen. Per woord: aantal voorbeelden en de kans per soort. */\n' +
    'const SOORTNAMEN = ' + JSON.stringify(NAMES.map(k => [k, KINDS[k][0]])) + ';\nconst SOORTEN = "' + rows.sort().join(' ') + '";\n');
  console.log(rows.length, 'woorden,', fs.statSync(out).size, 'bytes');
}
