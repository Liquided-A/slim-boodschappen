/* ENGINE: zoeken en combineren, geen DOM nodig */
/* opzoeken met tekst van de gebruiker: zonder prototype vindt constructor, toString of __proto__ niets */
const dict = o => Object.assign(Object.create(null), o);
const UNIT = dict({kg:['g',1000],kilo:['g',1000],kilogram:['g',1000],g:['g',1],gr:['g',1],gram:['g',1],
  l:['m',1000],lt:['m',1000],liter:['m',1000],ml:['m',1],cl:['m',10],dl:['m',100],
  st:['s',1],stuks:['s',1],stuk:['s',1]});
const KIND = {g:1,m:2,s:3};
const KIND_LABEL = {1:'g',2:'ml',3:'st'};
const UNITWORDS = new Set(['g','gr','gram','kg','kilo','ml','cl','dl','l','liter','stuks','stuk','st','per','x','pak','pakje','fles','blik','doos','zak','tray']);
const PENALTY = new Set(['gesuikerde','gedroogde','gedroogd','gekonfijte','gepofte','snoep','chips','reep','koek','koekjes','ijs','siroop','yoghurtdrank','saus','mix','choco','chocolade','maaltijd','pizza','snack','smaak','drink','shake','vla','cholesterol','lactosevrij','glutenvrij','bio','biologisch','vegan','vegetarisch','light','zero','kant','klaar','gerookt','gerookte','flinterdun','americano','americanos','gegrilde','gebraden','mexicaanse','plantaardig','plantaardige','decaf','decafe','cafeinevrij','caffeinevrij','cafeinevrije']);
const HOUSE = new Set(['ah','jumbo','plus','dirk','deka','dekamarkt','dekavers','hoogvliet','spar','lidl','poiesz','vomar','woon','beste','de','zuivelmeester','melkan','budget','huismerk','pcd','kwetters','vleeschmeesters','daily','chef','basic','bakkershart','soma','van','den']);
const STOP = new Set(['van','de','het','een','met','en','of','voor']);
/* deze woorden verbeteren we nooit als tikfout: zonder is geen wonder */
const NOFIX = new Set([...STOP, 'zonder','geen','extra','per','ook','in','op','bij']);
const MAXWORDS = 6, MAXQUERY = 80;   /* langere zoekopdrachten kosten alleen tijd */
/* samenstellingen die wél hetzelfde product zijn: roomboter = boter, scharreleieren = eieren */
const GOODPRE = ['room','ijsberg','mineraal','bron','krop','vloer','scharrel','vrijeuitloop','biologische','zilvervlies','volkoren','tarwe','meergranen','spelt','waldkorn','kristal','riet','basmati','jasmijn','pandan','filter','snel','hand','stoof','kruimig','vast','runder','varkens','kalkoen','kippen','braad','was','vaat','toilet','keuken','cherry','tros','vlees','roma','trostomaat','snoep','mini','grote','groene','rode','gele','witte','zoete','vers','verse','halfvolle','volle','magere','griekse','turkse','boeren'];
/* korte, algemene woorden: zoek eerst naar het gangbare product */
const GENERIC = dict({
  'melk':'halfvolle melk','kaas':'jong belegen kaas','brood':'volkoren brood','eieren':'scharreleieren','eiren':'scharreleieren','eitjes':'scharreleieren',
  'boter':'roomboter ongezouten','wc papier':'toiletpapier','wcpapier':'toiletpapier','wc-papier':'toiletpapier','closetpapier':'toiletpapier','wcrol':'toiletpapier',
  'pasta':'spaghetti','macaroni':'macaroni','suiker':'kristalsuiker','koffie':'filterkoffie','thee':'zwarte thee','yoghurt':'magere yoghurt','yogurt':'magere yoghurt',
  'rijst':'zilvervliesrijst','gehakt':'half om half gehakt','chips':'chips naturel','hagelslag':'hagelslag melk','aardappels':'aardappelen','piepers':'aardappelen',
  'cola':'coca cola','bier':'pils','pils':'pils','frisdrank':'cola','sap':'sinaasappelsap','jus':'sinaasappelsap','water':'mineraalwater','olie':'zonnebloemolie',
  'appels':'appels jonagold','appel':'appels jonagold','peren':'handperen','sla':'ijsbergsla','wasmiddel':'wasmiddel','vla':'vanillevla','kwark':'magere kwark',
  'worst':'rookworst','diepvriespizza':'pizza','kippendijen':'kipdijfilet','kipdijen':'kipdijfilet',
  'keukenpapier':'keukenrol','vuilniszak':'vuilniszakken','deo':'deodorant','pindas':'pinda','nootjes':'notenmix','toetje':'vla','slagroom':'slagroom','beleg':'jonge kaas plakken','ham':'beenham','bloem':'tarwebloem','meel':'tarwebloem','zout':'keukenzout',
  'koekjes':'biscuit','koek':'ontbijtkoek','tomaat':'tomaten','ui':'uien','paprika':'paprika rood','wortels':'winterpeen','wortelen':'winterpeen','peen':'winterpeen',
  'kip':'kipfilet','vis':'zalmfilet','zalm':'zalmfilet','pindakaas':'pindakaas','jam':'aardbeienjam','mayo':'mayonaise','ketchup':'tomatenketchup',
  'shampoo':'shampoo','tandpasta':'tandpasta','luiers':'luiers','afwasblokjes':'vaatwastabletten','vaatwastabletten':'vaatwastabletten'
});
/* woorden uit de gangbare producten hierboven: dat zijn soorten producten, geen merken */
let PRODUCTWORDS = null;   /* pas bij het eerste gebruik: stemNL heeft lijsten nodig die verderop staan */
const isProductWord = s => (PRODUCTWORDS || (PRODUCTWORDS = new Set(Object.values(GENERIC).flatMap(v => v.split(' ')).filter(w => w.length > 3).map(w => stemNL(w))))).has(s);
/* ook met een hoeveelheid erachter: "kip 500 g" zoekt eerst kipfilet 500 g, "melk 1 l" eerst halfvolle melk 1 l */
const genericFor = q => {
  const s = String(q).toLowerCase().trim().replace(/\s+/g, ' ');
  if (GENERIC[s]) return GENERIC[s];
  const m = s.match(/^(.+?) (\d+(?:[.,]\d+)? ?(?:kilogram|kilo|kg|gram|gr|g|liter|lt|ml|cl|dl|l|stuks|stuk|st))$/);
  return m && GENERIC[m[1]] ? GENERIC[m[1]] + ' ' + m[2] : undefined;
};

function norm(s){
  return ' ' + String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'')
    .replace(/[^a-z0-9]+/g,' ').trim() + ' ';
}

function parseQuery(q){
  const low = String(q).slice(0, MAXQUERY).toLowerCase().replace(',', '.');
  const re = /(\d+(?:\.\d+)?)\s*(kilogram|kilo|kg|gram|gr|g|liter|lt|ml|cl|dl|l|stuks|stuk|st)\b/;
  const m = low.match(re);
  let kind = 0, amount = 0, rest = low;
  if (m) {
    const [k, f] = UNIT[m[2]];
    kind = KIND[k]; amount = parseFloat(m[1]) * f;
    rest = low.replace(m[0], ' ');
  }
  const tokens = norm(rest).trim().split(' ').filter(t => t && !STOP.has(t)).slice(0, MAXWORDS);
  return {tokens, kind, amount};
}

function fmtQty(kind, q){
  if (!kind || !q) return '';
  if (kind === 1) return q >= 1000 ? (q/1000).toLocaleString('nl-NL') + ' kg' : q + ' g';
  if (kind === 2) return q >= 1000 ? (q/1000).toLocaleString('nl-NL') + ' l' : q + ' ml';
  return q + ' st';
}

class Engine {
  constructor(stores){
    this.stores = stores;
    this.norms = stores.map(s => s.n.map(norm));
    this.skip = stores.map(s => new Uint8Array(s.n.length));
  }
  /* keep(s, i) bepaalt welke regels meedoen (verlopen acties, oude gewone prijzen) */
  setMask(keep){
    this.stores.forEach((st, s) => { const m = this.skip[s]; for (let i = 0; i < m.length; i++) m[i] = keep(s, i) ? 0 : 1; });
  }
  /* alle producten in winkel s waarvan elk zoekwoord voorkomt; beste match-niveau wint */
  matchStore(s, tokens){
    if (!tokens.length) return [];
    const forms = tokens.map(wordForms);
    const N = this.norms[s], K = this.skip[s], P = this.stores[s].p, tiers = [[],[],[]];
    const friends = !tokens.some(t => FALSEFRIEND.test(t));
    for (let i = 0; i < N.length; i++){
      if (K[i] || !(P[i] > 0)) continue;   /* zonder geldige prijs doet een regel niet mee */
      /* aardappelen zijn geen appels, boterhamworst is geen boter */
      const n = friends && FALSEFRIEND.test(N[i]) ? N[i].replace(FALSEFRIENDS, ' ') : N[i]; let worst = 0;
      for (let t = 0; t < tokens.length; t++){
        const f = forms[t];
        let lvl = 0;
        if (f.some(w => n.includes(' ' + w + ' '))) lvl = 1;
        /* begin van een woord: bij korte zoekwoorden alleen als de rest een bekend achtervoegsel is
           (kip -> kipfilet wel, sla -> slagersworst niet) */
        else if (f.some(w => w.length > 3 ? n.includes(' ' + w) : shortStart(n, w))) lvl = 2;
        else if (f.some(w => w.length >= 4 && n.includes(w))) lvl = 3;
        else { worst = 0; break; }
        if (lvl > worst) worst = lvl;
      }
      if (worst) tiers[worst-1].push(i);
    }
    return [].concat(...tiers.map((arr, t) => arr.map(i => ({i, tier: t}))));
  }
  analyze(query, limit){
    const g = genericFor(query);
    if (g && g !== String(query).toLowerCase().trim()){
      /* "melk" -> eerst halfvolle melk; winkels zonder treffer vallen terug op het gewone zoekwoord */
      /* de terugval rekent met het formaat van het gangbare product: anders is Maggi Jus 29 g "exact" bij 1 liter jus */
      const a = this._analyze(g, limit, true), b = this._analyze(query, limit, true, a.kind ? a : null);
      a.per = a.per.map((e, s) => e || b.per[s]); a.query = query;
      return a;
    }
    return this._analyze(query, limit);
  }
  /* known: het zoekwoord is zeker een soort product en geen merk; size: {kind, amount} als het formaat al vaststaat */
  _analyze(query, limit, known, size){
    const p = parseQuery(query);
    const qset = new Set(p.tokens.flatMap(wordForms)), asked = new Set(p.tokens.map(stemNL));
    const joined = ' ' + p.tokens.join(' ') + ' ';
    /* 1. relevantie: hoe weinig extra woorden heeft de productnaam */
    const scoredAll = this.stores.map((st, s) => {
      const N = this.norms[s];
      return this.matchStore(s, p.tokens).map(({i, tier}) => {
        const words = N[i].trim().split(' ').filter(w => w.length > 1 && !/^\d/.test(w) && !UNITWORDS.has(w));
        let extra = 0, other = false, pen = 0;
        for (const w of words){
          let c = null;
          for (const t of qset){
            if (w === t){ c = 0; break; }
            if (w.endsWith(t) && w.length > t.length){
              const pre = w.slice(0, w.length - t.length);
              const v = GOODPRE.includes(pre) ? 0.4 : 1.6;               /* roomboter = boter, maar karnemelk is geen melk */
              c = c === null ? v : Math.min(c, v);
            }
          }
          if (c === null){
            let related = false;
            for (const t of qset){ if (w.includes(t)) { related = true; break; } }
            c = related ? 3 : (PENALTY.has(w) ? 4 : (HOUSE.has(w) ? 0 : 1));
          }
          /* ravioli met kaas is geen kaas, boterhamworst geen boter */
          if (otherType(w, asked)){ pen += 4 - c; c = 4; other = true; }
          extra += c;
        }
        if (p.tokens.length > 1 && !N[i].includes(joined)) extra += 2;
        return {i, score: extra, other, pen};
      });
    });
    /* nergens het kale product (ariel, optimel, dove): dan is het zoekwoord een merk en hoort wasmiddel of yoghurt
       gewoon bij wat je zoekt. De soortwoorden kosten dan niets extra, zodat merkproducten niet wegzakken */
    /* een bekend soort product (roomboter, citroenen) is nooit een merk, ook als er altijd een woord achter staat */
    if (!known && !(p.tokens.length === 1 && (HOMECAT[stemNL(p.tokens[0])] || isProductWord(stemNL(p.tokens[0])))) && !scoredAll.some(l => l.some(x => !x.other && x.score <= 0.5)))
      scoredAll.forEach(l => l.forEach(x => { x.score -= x.pen; x.other = false; }));
    let kind = p.kind, amount = p.amount, inferred = false;
    if (size){ kind = size.kind; amount = size.amount; inferred = true; }
    else if (!kind){
      /* geen formaat opgegeven: neem het gangbare formaat van de best passende producten */
      let gmin = Infinity;
      scoredAll.forEach(l => l.forEach(x => { if (x.score < gmin) gmin = x.score; }));
      const counts = {1:0,2:0,3:0}, bag = [];
      scoredAll.forEach((l, s) => l.forEach(x => {
        if (x.score > gmin + 1) return;
        const u = this.stores[s].u[x.i]; if (u){ counts[u]++; bag.push([u, this.stores[s].q[x.i]]); }
      }));
      const dom = +Object.keys(counts).sort((a,b) => counts[b]-counts[a])[0];
      if (counts[dom] > 0){
        const qs = bag.filter(b => b[0] === dom).map(b => b[1]).sort((a,b) => a-b);
        kind = dom; amount = qs[Math.floor(qs.length/2)]; inferred = true;
      }
    }
    const tol = inferred ? 0.3 : 0.12;
    const GR = {exact:0, scaled:1, unknown:2, other:3};
    const per = scoredAll.map((scored, s) => {
      if (!scored.length) return null;
      const st = this.stores[s];
      const min = Math.min(...scored.map(x => x.score));
      /* 2. formaat: rekent af naar gewenste hoeveelheid waar dat kan */
      const make = x => {
        const i = x.i, u = st.u[i], q = st.q[i], price = st.p[i];
        let eff = price, mode = 'other', r = 1;
        if (!kind) mode = 'exact';
        else if (u === kind && q > 0){
          if (Math.abs(q - amount) / amount <= tol) mode = 'exact';
          else {
            const rr = amount / q;
            if (rr >= 0.25 && rr <= 10){ r = rr; mode = 'scaled'; eff = price * packsFor(1, r); }
            /* te ver van de gevraagde hoeveelheid om eerlijk te vergelijken, maar de prijs klopt wel voor die hoeveelheid */
            else if (!inferred){ r = rr; eff = price * packsFor(1, r); }
          }
        } else if (u === 0) mode = 'unknown';
        /* je koopt hele pakken: kleiner pak = meer pakken, groter pak = je betaalt het hele pak */
        const c = {i, name: st.n[i], price, eff, r, q, u, mode, score: x.score, other: x.other, usual: 0, mbq: 0, mbp: 0, label: '', until: ''};
        if (i >= st.r){
          const j = i - st.r;
          c.usual = st.po[j]; c.mbq = st.pm[j]; c.mbp = st.pp[j]; c.label = st.pl[j]; c.until = st.pv[j];
        }
        return c;
      };
      const all = scored.map(make);
      /* De best passende namen eerst; bij een opgegeven hoeveelheid dingen ook net iets minder passende namen mee
         als hun verpakking klopt: scharreleieren 12 st gaat voor scharreleieren zonder formaat, een pak van 800 g
         kipfilet voor 3 pakjes van 200 g */
      const inBand = c => c.score <= min + 0.5 || (kind && !inferred && !c.other && c.score <= min + 1 && c.mode === 'exact');   /* alleen precies de goede verpakking: omrekenen haalt goedkope verkeerde producten binnen */
      const band = all.filter(inBand).sort((a,b) => GR[a.mode]-GR[b.mode] || a.eff-b.eff || a.name.length-b.name.length);
      const rest = all.filter(c => !inBand(c)).sort((a,b) => a.score-b.score || a.eff-b.eff);
      const cands = band.concat(rest).slice(0, limit || 15);
      return {cands, mode: cands[0].mode};
    });
    return {query, kind, amount, inferred, per};
  }
  /* het gewone assortiment: producten zonder actie, per naam zonder merk en formaat; wat setMask uitzet doet niet mee */
  assortment(){
    const steps = this.assortSteps(); let r = steps.next();
    while (!r.done) r = steps.next();
    return r.value;
  }
  /* dezelfde lijst in stukjes: de pagina kan hem bouwen terwijl er niets te doen is */
  *assortSteps(){
    const map = new Map();
    for (let s = 0; s < this.stores.length; s++){
      const st = this.stores[s];
      for (let i = 0; i < st.r; i++){
        if (i % 500 === 499) yield;
        if (this.skip[s][i] || !(st.p[i] > 0)) continue;
        const base = cleanName(st.n[i]); if (!base) continue;
        let g = map.get(base);
        if (!g){ g = {reg: true, base, name: base[0].toUpperCase() + base.slice(1), cat: '', rows: []}; map.set(base, g); }
        g.rows.push([s, i]);
      }
    }
    return [...map.values()];
  }
  /* wat groep g kost in de winkels on (Set): het gangbare formaat en daarvan de laagste prijs; null als het daar niet te koop is */
  assortOffer(g, on){
    const rows = g.rows.filter(r => on.has(r[0]));
    if (!rows.length) return null;
    const sizeOf = ([s, i]) => { const st = this.stores[s]; return st.u[i] && st.q[i] ? fmtQty(st.u[i], st.q[i]) : ''; };
    const sizes = new Map();
    rows.forEach(r => { const k = sizeOf(r); if (k) sizes.set(k, (sizes.get(k) || 0) + 1); });
    const size = sizes.size ? [...sizes.entries()].sort((x, y) => y[1] - x[1])[0][0] : '';
    let best = null;
    rows.forEach(r => { if (size && sizeOf(r) !== size) return; if (!best || this.stores[r[0]].p[r[1]] < this.stores[best[0]].p[best[1]]) best = r; });
    return {s: best[0], i: best[1], price: this.stores[best[0]].p[best[1]], size, q: g.base + (size ? ' ' + size : ''), sold: rows};
  }
  /* suggesties tijdens typen: precieze zoektermen die in meerdere winkels voorkomen */
  suggest(text, storeIdxs, limit){
    const p = parseQuery(text);
    if (!p.tokens.length || p.tokens.join('').length < 3) return [];
    const a = this._analyze(text, 80);
    const gq = genericFor(text);
    if (gq && gq !== String(text).toLowerCase().trim()){
      /* algemeen woord: het gangbare product bovenaan, daarna de andere soorten */
      const ga = this._analyze(gq, 30);
      a.per = a.per.map((e, s) => !ga.per[s] ? e : !e ? ga.per[s] : {cands: ga.per[s].cands.concat(e.cands), mode: ga.per[s].mode});
    }
    const groups = new Map();
    storeIdxs.forEach(s => {
      const e = a.per[s]; if (!e) return;
      e.cands.forEach(c => {
        const base = cleanName(c.name);
        if (!base) return;
        let g = groups.get(base);
        if (!g){
          const bw = base.split(' ');
          const tier = p.tokens.every(t => bw.includes(t)) ? 2 : (p.tokens.every(t => bw.some(w => w === t || w.endsWith(t))) ? 1 : 0);
          g = {base, stores: new Set(), sizes: new Map(), min: Infinity, minStore: s, words: bw.length, tier, refs: []};
          groups.set(base, g);
        }
        g.stores.add(s);
        if (g.refs.length < 6) g.refs.push([s, c.i]);   /* producten om een fototje van te tonen */
        if (c.u && c.q){ const k = fmtQty(c.u, c.q); g.sizes.set(k, (g.sizes.get(k) || 0) + 1); }
        if (c.price < g.min){ g.min = c.price; g.minStore = s; }
      });
    });
    const out = [...groups.values()].map(g => {
      let size = '';
      if (p.kind) size = fmtQty(p.kind, p.amount);
      else if (g.sizes.size){ size = [...g.sizes.entries()].sort((x, y) => y[1] - x[1])[0][0]; }
      g.q = g.base + (size ? ' ' + size : '');
      const last = g.base.split(' ').pop();
      const head = p.tokens.some(t => last === t || (last.endsWith(t) && GOODPRE.includes(last.slice(0, last.length - t.length))));
      const bad = p.tokens.some(t => g.base.split(' ').some(w => w !== t && ((w.endsWith(t) && !GOODPRE.includes(w.slice(0, w.length - t.length))) || w.startsWith(t))));
      g.gen = !!gq && gq.split(' ').every(w => g.base.split(' ').some(b => b === w || b.endsWith(w)));
      g.rank = Math.min(g.stores.size, 6) + g.tier * 1.5 - 0.6 * (g.words - 1) + (head ? 2.5 : 0) - (bad && !head ? 2 : 0);
      return g;
    });
    out.sort((x, y) => y.rank - x.rank || x.min - y.min);
    if (!gq) return out.slice(0, limit);
    /* bij een algemeen woord: eerst een paar keer het gangbare product, dan de andere soorten */
    const gen = out.filter(g => g.gen), rest = out.filter(g => !g.gen);
    const head = gen.slice(0, Math.min(3, limit));
    return head.concat(rest, gen.slice(head.length)).slice(0, limit);
  }
}

/* ---------- zoeken in de aanbiedingen ---------- */
/* grondvorm: banaan en bananen, appel en appels, koek en koekjes zijn hetzelfde woord */
const IRREGULAR = dict({eieren:'ei', eitjes:'ei', uien:'ui', uitje:'ui', uitjes:'ui', kazen:'kaas', kaasje:'kaas',
  citroen:'citroen', citroenen:'citroen', citroentje:'citroen', bloemen:'bloemen'});   /* citroen is geen citro + en */
function stemNL(w){
  if (IRREGULAR[w]) return IRREGULAR[w];
  let s = w;
  if (s.length > 5) s = s.replace(/(tje|tjes|je|jes)$/, '');
  if (s.length > 4 && s.endsWith('en')) s = s.slice(0, -2);
  else if (s.length > 3 && /[elrnk]s$/.test(s)) s = s.slice(0, -1);
  s = s.replace(/([bdfgklmnprst])\1$/, '$1');              /* kippen -> kip */
  return s.replace(/(aa|ee|oo|uu)([^aeiou])$/, (m, v, c) => v[0] + c);   /* banaan -> banan, zoals bananen */
}
/* enkelvoud en meervoud van een zoekwoord: banaan en bananen, peer en peren, kip en kippen. Alleen vormen met
   dezelfde grondvorm tellen; zo ontstaan er geen woorden die niets met het zoekwoord te maken hebben */
const FALSEFRIEND = /aardappel|sinaasappel|granaatappel|boterham|boterkoek/;
const FALSEFRIENDS = /[a-z]*(aardappel|sinaasappel|granaatappel|boterham|boterkoek)[a-z]*/g;
function wordForms(w){
  const st = stemNL(w), out = new Set([w]), weak = /[aeiou][^aeiou]+e[lrn]$/.test(st);   /* appel, boter: geen lange klinker */
  const m = st.match(/^(.*[^aeiou])([aeou])([^aeiou])$/);
  if (m && !weak) out.add(m[1] + m[2] + m[2] + m[3]);   /* peren -> peer, bananen -> banaan */
  /* niet de grondvorm zelf bij peer of kaas: per en kas zijn andere woorden */
  if (!m || weak || /([^aeiou])\1en$/.test(w)) out.add(st);
  out.add(st + 'en'); out.add(st + st.slice(-1) + 'en');
  if (weak || /[aeiou]$/.test(st)) out.add(st + 's');
  for (const k in IRREGULAR) if (IRREGULAR[k] === st) out.add(k);   /* ei -> eieren, eitjes */
  return [...out].filter(f => stemNL(f) === st);
}
/* woorden die zeggen dat het iets anders is dan het losse product: bananensap, appeltaart, drink met banaan */
const OTHERTYPE = ['drink','drank','sap','nectar','smoothie','limonade','siroop','stroop','yoghurt','kwark','skyr','vla','pudding','toetje','dessert','ijs','roomijs','cake','koek','koekje','wafel','taart','gebak','reep','snoep','chips','chocolade','jam','moes','saus','soep','thee','ijsthee','shampoo','zeep','crème','creme','douche','mix','poeder','knijpfruit','fruit','hapje','ontbijtje','maaltijd','boost','split','aioli','hoemoes','boter','brood','pasta','gnocchi','chutney','azijn','bier','cider','wijn','likeur','geur','schijfjes','wrap','pizza','popcorn','dip','salade','hummus','jus','biscuit','middel','afwas','mnd','maanden','baby','kroket','tablet','dubbelfrisss','olvarit','ella','bonbebe','tuc','mcvitie','sandwich','soup','ravioli','tortellini','soes','soesjes','stamppot','bolognese','spritsen','burger','quiche','wraps','ketchup','haribo','macaroni','lasagne','penne','nasi','bami','ovenschotel','risotto','curry','nuggets','tapenade','pesto','sardines','sardientjes','tonijn','makreel','ansjovis','zuurkool','ijskoffie','radlerwijn','bananenbrood','suikerbrood','krentenbrood','worstenbroodje','worstenbroodjes','roomkaas','smeerkaas','gezeefde','gepelde','frito','reiniger','vaatwas','spread','rings','gehaktbal','gehaktballen','maaza','taksi','snack','chevre','mineraalwater','radler','pepermunt','mosterd','gourmet','sauzen','dressing','biscuits','meergranenbiscuits','compote','praline','kattenvoer','hondenvoer','snijworst','drop','crystal','milk','milkshake','taartje','taartjes','carree','carrees','stroopwafel','stroopwafels','kletsmajoor','kletsmajoors','romeo','specpop','olijven','bakbanaan','bakbananen','krakeling','krakelingen','chocomel','fristi','gezeefd','gratin','loempia','croissant','tijgernootjes','sauce','tonic','pate','mousse','kauwstrips'];
const OTHERSTEM = OTHERTYPE.map(o => [o, stemNL(o)]);
const OTHERWORD = new Map(), OTHERWHOLE = new Set(OTHERTYPE);
/* staat dit woord (of het einde ervan) in OTHERTYPE? Eén keer per woord uitgerekend */
function otherWord(w){
  let v = OTHERWORD.get(w);
  if (v === undefined){
    const st = stemNL(w);
    v = OTHERSTEM.some(([o, os]) => w === o || st === os || (o.length >= 3 && w.endsWith(o)) || (o.length >= 4 && st.endsWith(os)));
    OTHERWORD.set(w, v);
  }
  return v;
}
/* zegt w dat het iets anders is dan wat er gevraagd is? asked: grondvormen van de zoekwoorden */
function otherType(w, asked){
  if (!otherWord(w)) return false;
  const st = stemNL(w);
  if (asked.has(st)) return false;
  if (OTHERWHOLE.has(w)) return true;   /* ijskoffie is geen koffie, ook al eindigt het erop */
  for (const a of asked) if (a.length >= 3 && st.endsWith(a)) return false;
  return true;
}
const FLAVOUR = new Set(['met','smaak','geur','aroma']);
/* zo kort dat begin-van-woord te veel treft: ui mag geen uit vinden, ei geen eigen */
const EXACTONLY = new Set(['ui','ei']);
/* kipfilet is gewoon kip */
const GOODPOST = ['filet','filets','dij','dijen','dijfilet','bout','bouten','poot','poten','vleugels','gehakt','reepjes','haas'];
/* kort zoekwoord w aan het begin van een woord in naam n, alleen als de rest van dat woord in GOODPOST staat */
const SHORTREST = ['eren', 'logisch', 'logische'];   /* ei -> eieren, bio -> biologisch */
function shortStart(n, w){
  let k = n.indexOf(' ' + w);
  while (k >= 0){
    const rest = n.slice(k + 1 + w.length, n.indexOf(' ', k + 1));
    if (GOODPOST.includes(rest) || SHORTREST.includes(rest)) return true;
    k = n.indexOf(' ' + w, k + 1);
  }
  return false;
}
const SEARCHALIAS = dict({'wc papier':'toiletpapier','wcpapier':'toiletpapier','closetpapier':'toiletpapier','wcrol':'toiletpapier','pleepapier':'toiletpapier','piepers':'aardappelen','wc rol':'toiletpapier','wc rollen':'toiletpapier','toiletrollen':'toiletpapier','verse jus':'sinaasappelsap','jus orange':'sinaasappelsap','yogurt':'yoghurt','joghurt':'yoghurt'});
/* de afdeling van veelgezochte producten; bij andere woorden telt de app zelf waar ze het meest staan */
const HOMECAT = Object.create(null);
[['groente-fruit','banaan appel peer sinaasappel mandarijn druif citroen tomaat paprika komkommer sla ui wortel aardappel broccoli bloemkool champignon spinazie knoflook prei courgette avocado'],
 ['zuivel-eieren','melk boter yoghurt kwark vla eieren ei'],['kaas','kaas'],['vlees','kip gehakt worst biefstuk spek'],['vis','zalm tonijn kabeljauw'],
 ['frisdrank','water cola'],['brood-bakkerij','brood'],['soepen-conserven-sauzen','peper zout olie azijn mosterd'],['ontbijt','honing jam'],['wijn','wijn']].forEach(([c, w]) => w.split(' ').forEach(x => { HOMECAT[stemNL(x)] = c; }));

/* eten dat op zichzelf een product is: staat het er als extra woord bij, dan is het een mix (zoete aardappel met paprika) */
const EXTRAFOOD = new Set(('banaan appel peer sinaasappel mandarijn citroen tomaat paprika komkommer sla ui wortel aardappel broccoli bloemkool champignon spinazie knoflook prei courgette ' +
  'avocado pompoen biet bieten linzen kikkererwten bonen mais kip gehakt worst spek zalm tonijn kaas pasta rijst mango ananas aardbei framboos').split(' ').map(stemNL));

/* samenstelling die eindigt op een bewerking of ander product: warmgerookte, grillworst, roerbakgroente */
let ENDLIST = null;
function endsIn(w, st){
  ENDLIST = ENDLIST || [...PROCESSED].filter(x => x.length >= 6).concat([...EXTRAFOOD].filter(x => x.length >= 4));
  return w.length >= 7 && ENDLIST.some(e => (w.endsWith(e) || st.endsWith(e)) && w !== e);
}

/* woorden en grondvormen van een naam, één keer uitgerekend: bij elke zoekopdracht gaan alle namen langs */
const NAMEPARTS = new Map();
function nameParts(name){
  let p = NAMEPARTS.get(name);
  if (!p){ const words = norm(name).trim().split(' ').filter(Boolean); p = {words, stems: words.map(stemNL)}; NAMEPARTS.set(name, p); }
  return p;
}

/* woorden die niets aan het product veranderen: losse, biologische of netverpakte aardappelen zijn gewoon aardappelen */
const NEUTRALWORD = new Set(('los losse bio biologisch biologische vers verse net netje stuks voordeel voordeelverpakking voordeelpak grootverpakking klasse hollandse nederlandse ' +
  'roosjes geel groot grote klein kleine middelgroot xl xxl xxxl verpakt onverpakt kleinverpak stronk kilo heel hele half halve regulier regular classic original naturel ah albert heijn jumbo plus aldi lidl dirk hoogvliet spar dekamarkt vomar gwoon huismerk beste goede aarde terra').split(' '));
/* bewerkt of onderdeel van iets anders: hoort bij "vergelijkbare producten", onder het product zelf */
const PROCESSED = new Set(('friet frietjes frieten frites patat blokjes partjes wedges puree rosti schijfjes plakjes reepjes gesneden geraspt gegrild gegrilde geroosterd geroosterde ' +
  'gerookt gerookte gebraden gebakken gekookt gekookte gekruid gekruide gemarineerd gemarineerde gepaneerd gefrituurd gedroogd gedroogde ingelegd oven ovenschotel airfryer roerbak ' +
  'roerbakmix wok wokmix groente groenten groentemix maaltijdpakket verspakket pakket verrijkt plantaardig plantaardige vegan vegetarisch vegetarische flinterdun beleg spray strips ' +
  'smaakfavoriet pittige kruiden kruidenmix vulling gevuld gevulde burgers nuggets snacks cups glas glazen hapjes gekarameliseerd gekarameliseerde rolletjes schotel salade spread ovensch ragout bladerdeeg deeg bodem pizzabodem tengel tengels kaastengel pastasaus pastasauzen tortellini tortelini ravioli pita ijzer gedemineraliseerd rollade quiche taart souffle kroket kroketten').split(' '));
/* een ander soort dat dezelfde naam draagt: een zoete aardappel is geen aardappel */
const OTHERKIND = dict({aardappel: 'zoet zoete', aardappelen: 'zoet zoete', aardappels: 'zoet zoete'});
/* kenmerken waaraan je de soort product herkent: elk woord, het laatste woord (vaak het product zelf) en het einde van lange
   woorden (groenteburger -> burger). Dezelfde functie voor het leren (kit/leer_soorten.js) en het gebruiken */
function kindFeatures(name){
  const {words, stems} = nameParts(name), out = new Set(); let last = -1;
  words.forEach((w, i) => { if (w.length < 2 || /\d/.test(w) || UNITWORDS.has(w) || STOP.has(w)) return; out.add(stems[i]); last = i; if (w.length >= 8){ out.add('~' + stems[i].slice(-5)); } });
  if (last >= 0) out.add('>' + stems[last]);
  return [...out];
}
/* hoe goed past een productnaam bij de zoekwoorden: null = niet, anders hoe lager hoe beter */
function searchScore(tokens, name){
  const {words, stems} = nameParts(name);
  let score = 0, last = -1;
  const asked = new Set(), used = new Set();
  for (const t of tokens){
    const st = stemNL(t);
    asked.add(st);
    let k = stems.indexOf(st), tier = 0;
    if (k < 0){
      /* samenstelling die op het woord eindigt: handappels bij appel, ontbijtkoek bij koek */
      k = words.findIndex((w, i) => (w.length > t.length && w.endsWith(t) && GOODPRE.includes(w.slice(0, w.length - t.length))) ||
        (stems[i].length > st.length && stems[i].endsWith(st) && GOODPRE.includes(stems[i].slice(0, stems[i].length - st.length))) ||
        (w.startsWith(t) && GOODPOST.includes(w.slice(t.length))));
      tier = 0.5;   /* roomboter is boter, kipfilet is kip: bijna net zo goed als het woord zelf */
    }
    if (k < 0 && st.length >= 4){ k = stems.findIndex(w => w.length > st.length && w.endsWith(st)); tier = 7; }
    if (k < 0 && !EXACTONLY.has(t)){ k = words.findIndex(w => w.startsWith(t) || (st.length >= 4 && w.startsWith(st))); tier = 4; }
    if (k < 0) return null;
    /* "0% suiker", "zonder suiker": juist niet wat je zoekt */
    if (k > 0 && ['0','geen','zonder'].includes(words[k - 1])) tier += 8;
    score += tier; used.add(k);
    last = Math.max(last, k);
  }
  /* wat er na het zoekwoord staat of eromheen zegt iets over het soort product */
  const core = words.filter(w => w.length > 1 && !/\d/.test(w) && !UNITWORDS.has(w));
  if (words.some(w => otherType(w, asked))) score += 6;
  if (words.some(w => FLAVOUR.has(w))) score += 3;
  /* hoe minder extra woorden hoe beter; neutrale woorden tellen bijna niet, een bewerking of tweede product juist wel */
  let changed = false;
  words.forEach((w, i) => {
    if (used.has(i) || asked.has(stems[i]) || !core.includes(w)) return;
    if (NEUTRALWORD.has(w)){ score += 0.05; return; }
    score += 0.3;
    if ((PROCESSED.has(w) && !(/^gerookte?$/.test(w) && asked.has(stemNL('makreel')))) || EXTRAFOOD.has(stems[i]) || endsIn(w, stems[i]) || (tokens.length === 1 && (OTHERKIND[tokens[0]] || '').split(' ').includes(w))) changed = true;
  });
  if (changed) score += 1.5;
  return score;
}

/* ---------- soort product (web/soorten.js, geleerd door kit/leer_soorten.js) ---------- */
const KINDTABLE = {map: null, names: [], cats: []};
function kindTable(){
  if (KINDTABLE.map) return KINDTABLE;
  KINDTABLE.map = new Map();
  if (typeof SOORTEN === 'string'){
    KINDTABLE.names = SOORTNAMEN.map(x => x[0]); KINDTABLE.cats = SOORTNAMEN.map(x => x[1]);
    const idx = c => { const n = c.charCodeAt(0); return n >= 97 ? n - 97 + 26 : n - 65; };
    SOORTEN.split(' ').forEach(e => {
      const k = e.lastIndexOf(':'), f = e.slice(0, k), conf = Math.min(1, Math.log2(1 + parseInt(e[k + 1], 16)) / 4) * (f[0] === '~' ? 0.5 : f[0] === '>' ? 0.8 : 1), p = [];
      for (let i = k + 2; i < e.length; i += 2) p.push([idx(e[i]), conf * (Math.log(+e[i + 1] / 9.9 * 0.95 + 0.02) - Math.log(0.02))]);
      KINDTABLE.map.set(f, p);
    });
  }
  return KINDTABLE;
}
const KINDS = new Map();
/* kans per soort voor een naam, grootste eerst: [[soort, kans]]; leeg als geen enkel woord bekend is. cat: de afdeling als die zeker is */
function kindOf(name, cat){
  const key = (cat || '') + '|' + name; let r = KINDS.get(key); if (r) return r;
  const T = kindTable(), s = new Map();
  if (T.map.size) kindFeatures(name).forEach(f => (T.map.get(f) || []).forEach(([k, v]) => s.set(k, (s.get(k) || 0) + v)));
  if (cat) T.cats.forEach((c, k) => { if (c === cat) s.set(k, (s.get(k) || 0) + 2); });
  const e = [...s].map(([k, v]) => [k, Math.exp(v)]), z = e.reduce((a, x) => a + x[1], 0) + (s.size ? 4 : 0);   /* + 4: zwak bewijs blijft onzeker */
  r = e.map(([k, v]) => [T.names[k], v / z]).sort((a, b) => b[1] - a[1]).slice(0, 5);
  KINDS.set(key, r); return r;
}
const kindCat = k => { const T = kindTable(); return T.cats[T.names.indexOf(k)] || ''; };
/* bij welke soorten hoort een zoekopdracht? Voor veelgebruikte, dubbelzinnige woorden vastgelegd; de rest volgt uit de woorden zelf */
const HOMEKIND = Object.create(null);
[['zuivel', 'havermelk sojamelk amandelmelk rijstmelk haverdrink sojadrink chocolademelk chocomelk chocomel melk boter yoghurt kwark vla eieren ei karnemelk slagroom room skyr creme toetje pudding margarine'], ['kaas', 'kaas brie mozzarella feta geitenkaas camembert'],
 ['vlees vleeswaren', 'kip kipfilet'], ['vlees', 'gehakt biefstuk rund varken schnitzel speklap karbonade drumstick hamburger slavink shoarma'], ['vlees vleeswaren', 'worst rookworst spek kalkoen'], ['vleeswaren', 'ham salami filet rosbief leverworst achterham'],
 ['vis conserven', 'tonijn haring makreel sardientjes'], ['vis', 'vis zalm kabeljauw garnalen kibbeling'], ['brood', 'brood broodje croissant stokbrood pistolet bolletje pita wrap'],
 ['groente', 'ui paprika tomaat komkommer sla wortel broccoli bloemkool champignon spinazie knoflook prei courgette andijvie witlof boerenkool aubergine pompoen selderij radijs gember'], ['aardappel', 'aardappel krieltje'],
 ['fruit', 'banaan appel peer sinaasappel mandarijn druif citroen avocado aardbei mango ananas kiwi meloen limoen framboos perzik pruim'],
 ['frisdrank', 'energydrank sinas spa cola water frisdrank energiedrank tonic'], ['sap', 'sap limonade siroop sinaasappelsap appelsap'], ['koffiethee', 'koffie thee espresso cappuccino koffiepad cacao'],
 ['beleg', 'jam hagelslag pindakaas honing chocopasta beleg'], ['ontbijt', 'muesli cornflakes havermout cruesli beschuit cracker ontbijtgranen'], ['bakken', 'suiker meel bloem bakpoeder gist basterdsuiker poedersuiker'],
 ['pasta', 'ketjap sambal quinoa bulgur pasta rijst spaghetti macaroni noedels couscous lasagne mie penne'], ['conserven', 'soep saus mayonaise ketchup mosterd olie olijfolie azijn zout peper bonen mais kruiden bouillon augurk doperwt kikkererwt zonnebloemolie appelmoes'],
 ['koekchips', 'chips koek koekje popcorn stroopwafel'], ['snoep', 'snoep drop chocolade kauwgom reep'], ['noten koekchips', 'noten pinda pindas nootjes cashewnoten walnoten amandelen'], ['ijs', 'ijs ijsje magnum'], ['pizza', 'pizza'], ['friet', 'friet patat'],
 ['bier', 'bier pils radler'], ['wijn', 'wijn prosecco champagne cava port'], ['sterk', 'whisky wodka vodka rum gin jenever likeur'], ['baby', 'luier babyvoeding'], ['dier', 'kattenvoer hondenvoer kattenbakvulling'],
 ['papier', 'toiletpapier keukenpapier keukenrol tissues zakdoekjes'], ['schoonmaak', 'wasmiddel afwasmiddel vaatwastabletten allesreiniger wasverzachter bleek vuilniszak schoonmaakazijn'],
 ['verzorging', 'shampoo tandpasta deodorant zeep douchegel scheermesjes maandverband tampons'], ['medicijn', 'paracetamol'], ['vega', 'tofu tempeh falafel']].forEach(([k, w]) => w.split(' ').forEach(x => { HOMEKIND[stemNL(x)] = k.split(' '); }));
const APART = new Set(['dier', 'baby', 'nonfood', 'verzorging', 'medicijn', 'schoonmaak']);
const APARTWORD = /^(kat|katten|kitten|poes|hond|honden|puppy|dier|vogel|konijn|baby|peuter|luier)/;
/* woorden die een hele afdeling bedoelen: dan horen alle producten van die soort erbij, ook zonder het woord in de naam */
const DEPARTMENT = dict({wijn: 'wijn', wijnen: 'wijn', bier: 'bier', bieren: 'bier', vlees: 'vlees', fruit: 'fruit', groente: 'groente', groenten: 'groente', groentes: 'groente', 'groente fruit': 'groente fruit', 'groenten fruit': 'groente fruit', vis: 'vis', zuivel: 'zuivel',
  vleeswaren: 'vleeswaren', broodbeleg: 'beleg vleeswaren', beleg: 'beleg vleeswaren', snacks: 'snack', diepvriessnacks: 'snack', maaltijden: 'maaltijd', gebak: 'gebak', kattenvoer: '', frisdrank: 'frisdrank', frisdranken: 'frisdrank', vegetarisch: 'vega', vega: 'vega', noten: 'noten'});
function homeKinds(tokens){
  if (!kindTable().map.size) return null;
  if (tokens.length === 1 && HOMEKIND[stemNL(tokens[0])]) return new Set(HOMEKIND[stemNL(tokens[0])]);
  const g = kindOf(tokens.join(' ')), last = HOMEKIND[stemNL(tokens[tokens.length - 1])];
  const out = new Set(g.filter(x => x[1] >= 0.3 && (!APART.has(x[0]) || x[1] >= 0.75 || tokens.some(t => APARTWORD.test(t)))).map(x => x[0]));
  /* halfvolle melk, rode wijn: het laatste woord is meestal het product; alleen als de woorden samen daar niet tegenin gaan */
  if (last && (!g.length || g[0][1] < 0.6 || last.includes(g[0][0]))) last.forEach(k => out.add(k));
  return out.size ? out : null;
}
/* zoet gemaakt: chocolademelk is geen melk en chocopinda's zijn geen pinda's, behalve als je iets zoets zoekt */
const SWEET = new Set('choco chocolade chocolat chocolate gechocolateerd gechocolateerde chocopinda karamel caramel gekarameliseerde'.split(' '));
const SWEETKINDS = ['snoep', 'koekchips', 'ijs', 'gebak', 'beleg', 'ontbijt', 'bakken', 'koffiethee', 'dieet'];
/* hoeveel erbij komt als een product van een andere soort is dan gezocht */
function kindCost(home, name, cat, asked){
  const {words, stems} = nameParts(name), T = kindTable().map;
  const same = i => asked.has(stems[i]) || [...asked].some(a => a.length >= 3 && ((stems[i].endsWith(a) && GOODPRE.includes(words[i].slice(0, words[i].lastIndexOf(a)))) || (stems[i].startsWith(a) && GOODPOST.includes(words[i].slice(a.length)))));
  const extra = words.map((w, i) => i).filter(i => !same(i) && !NEUTRALWORD.has(words[i]) && !UNITWORDS.has(words[i]) && !/\d/.test(words[i]) && words[i].length > 1);
  if (!extra.length) return 0;   /* er staat niets anders dan wat je zocht (bio bananen): dat is het gewoon */
  if (extra.some(i => SWEET.has(words[i])) && !SWEETKINDS.some(k => home.has(k))) return 2;
  const g = kindOf(name, cat); if (!g.length) return 0.9;
  if (g[0][1] >= 0.4 && APART.has(g[0][0]) && !home.has(g[0][0])) return 5;   /* kattenvoer met kip is nooit kip */
  const p = g.reduce((a, [k, v]) => a + (home.has(k) ? v : 0), 0);
  if (p >= 0.5) return 0;
  if (p < 0.2 && g[0][1] >= 0.5) return 3;
  /* alleen een onbekend woord erbij is meestal een merk (Fyffes bananen) */
  if (extra.every(i => !T.has(stems[i]) && words[i].length < 9)) return 0.4;
  return p >= 0.3 ? 0.9 : 1.5;
}
/* tot deze score is het echt het gezochte product; daarboven is het een bewerking, een mix of iets anders met hetzelfde woord */
const BESTMATCH = 1.45;
/* alle treffers met hun score; producten buiten de afdeling waar het zoekwoord thuishoort zakken
   (melkpopcorn bij melk, ei-salade bij eieren). items: {name, cat}; zonder cat (gewoon assortiment) is de
   afdeling onbekend: dat kost minder dan de verkeerde afdeling, en niets als de naam precies past. Geeft een Map item -> score */
/* twee opeenvolgende woorden aan elkaar, of een woord met een bekend begin juist los (volkorenbrood -> volkoren brood) */
/* wat mensen typen en hoe het in de winkel heet: melk van planten mag niet melk heten, en wodka staat er vaak als vodka */
const SYNONYM = dict({havermelk: ['haverdrink', 'haver drink', 'oat drink', 'oat'], sojamelk: ['sojadrink', 'soja drink', 'soya drink'], amandelmelk: ['amandeldrink', 'amandel drink'], kokosdrink: ['kokos drink'],
  rijstmelk: ['rijstdrink', 'rijst drink'], wodka: ['vodka'], vodka: ['wodka'], whisky: ['whiskey'], energiedrank: ['energy drink', 'energy'], energydrank: ['energy drink', 'energy'], patat: ['friet'], friet: ['frites', 'patat'],
  keukenpapier: ['keukenrol'], keukenrol: ['keukenpapier'], sinas: ['fanta orange'], chocolademelk: ['chocomel', 'chocolademelk'], chocomelk: ['chocomel', 'chocolademelk'], kipkluif: ['drumstick'], spa: ['mineraalwater'],
  afwasblokjes: ['vaatwastabletten'], vaatwasblokjes: ['vaatwastabletten'], wasverzachter: ['wasverz'], bolognesesaus: ['bolognese saus'], luiers: ['luierbroekjes'], 'spa rood': ['spa intense', 'spa bruisend', 'water koolzuurhoudend', 'water bruisend'], 'spa blauw': ['spa reine', 'water koolzuurvrij'],
  toetje: ['pudding', 'mousse', 'vla'], toetjes: ['pudding', 'mousse', 'vla'], dessert: ['pudding', 'mousse'], desserts: ['pudding', 'mousse']});
function glue(tokens){
  const out = (SYNONYM[tokens.join(' ')] || []).map(x => x.split(' '));
  for (let i = 0; i + 1 < tokens.length; i++) out.push(tokens.slice(0, i).concat(tokens[i] + tokens[i + 1], tokens.slice(i + 2)));
  if (tokens.length === 1) ['volkoren', 'meergranen', 'spelt', 'rode', 'witte'].forEach(p => { if (tokens[0].length > p.length + 2 && tokens[0].startsWith(p)) out.push([p, tokens[0].slice(p.length)]); });
  return out;
}
/* in hoeveel winkels ligt een product; één keer per lijst producten uitgerekend en daarna bewaard */
let COUNTS = {key: null, map: new Map(), deal: null};
function storeCounts(items){
  const key = items[items.length - 1];
  if (!key || COUNTS.key !== key || COUNTS.len !== items.length){
    const map = new Map(); items.forEach(d => { if (d.rows) map.set(d.base, new Set(d.rows.map(r => r[0])).size); });
    COUNTS = {key, len: items.length, map, deal: new Map()};
  }
  const {map, deal} = COUNTS;
  return d => { if (d.rows) return map.get(d.base) || 1; let n = deal.get(d.name); if (n === undefined) deal.set(d.name, n = map.get(cleanName(d.name)) || 1); return n; };
}
/* hele afdeling: gangbare producten (in veel winkels) eerst, aanbiedingen ertussen */
function rankDepartment(home, tokens, items){
  const out = new Map(), stores = storeCounts(items);
  if (!kindTable().map.size) return out;
  items.forEach(d => {
    const n = stores(d);
    if (d.rows && n < 2) return;
    if (home.has('noten') && !/noot|noten|pinda|amandel|pistache|pecan|cashew|studentenhaver/.test(d.name.toLowerCase())) return;
    const g = kindOf(d.name, d.cat); if (!g.length || !home.has(g[0][0]) || g[0][1] < 0.7) return;
    const {words} = nameParts(d.name);
    if (!home.has('conserven') && words.some(w => /sau(s|zen)$/.test(w))) return;
    out.set(d, (home.has('wijn') && words.some(w => /^(martini|vermouth|aperol|spritz|sangria)$/.test(w)) ? 1 : 0) + Math.max(0, 1 - 0.15 * n) + Math.min(5, words.length) * 0.05 + (words.some(w => PROCESSED.has(w) && w !== 'groente' && w !== 'groenten') ? 0.6 : 0));
    if (d.reg && !d.cat) d.cat = kindCat(g[0][0]);
  });
  return out;
}
const STOREWORDS = new Set(['ah', 'albert', 'heijn', 'jumbo', 'plus', 'aldi', 'lidl', 'dirk', 'hoogvliet', 'spar', 'dekamarkt', 'vomar', 'poiesz']);
/* half getypt of verkeerd gespeld ("kipf", "spagetti"): het gangbaarste product dat je waarschijnlijk bedoelt; '' als er niets past */
function meantWord(t, items){
  storeCounts(items);
  if (!COUNTS.words){
    /* gewone productnamen van één woord die in minstens 3 winkels liggen, plus de bekende zoekwoorden */
    COUNTS.words = new Map(); COUNTS.map.forEach((n, b) => { if (n >= 3 && b.length > 3 && !b.includes(' ')) COUNTS.words.set(b, n); });
    Object.keys(GENERIC).forEach(w => { if (w.length > 3 && !/[ -]/.test(w)) COUNTS.words.set(w, (COUNTS.words.get(w) || 0) + 6); });
    ['aardappelen', 'yoghurt', 'halfvolle melk', 'chocolade', 'spaghetti', 'sinaasappels', 'mozzarella', 'bananen', 'komkommer', 'kipfilet', 'tomaten', 'champignons', 'gehakt', 'pindakaas', 'hagelslag', 'mandarijnen', 'wasmiddel', 'toiletpapier'].forEach(w => COUNTS.words.set(w, (COUNTS.words.get(w) || 0) + 8));
  }
  if (t.length < 3 || COUNTS.map.has(t) || COUNTS.words.has(t)) return '';
  let best = '', score = 0;
  COUNTS.words.forEach((n, w) => { if (w.startsWith(t) && n > score){ best = w; score = n; } });
  if (best || t.length < 5) return best;
  /* half getypt én een foutje: mozar -> mozzarella */
  COUNTS.words.forEach((n, w) => { if (w[0] === t[0] && w.length > t.length + 2 && n > score && (editDistance(t, w.slice(0, t.length), 1) <= 1 || editDistance(t, w.slice(0, t.length + 1), 1) <= 1)){ best = w; score = n; } });
  if (best && score >= 6) return best;
  best = '';
  const max = t.length >= 7 ? 2 : 1; score = 99;
  COUNTS.words.forEach((n, w) => { if (w[0] !== t[0] || Math.abs(w.length - t.length) > max) return; const d = editDistance(t, w, max); if (d <= max && d * 20 - n < score){ best = w; score = d * 20 - n; } });
  return best;
}
/* aantal letters verschil; stopt zodra het er meer dan max zijn */
function editDistance(a, b, max){
  let p = Array.from({length: b.length + 1}, (_, i) => i);
  for (let i = 1; i <= a.length; i++){
    const c = [i]; let m = i;
    for (let j = 1; j <= b.length; j++){ c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (c[j] < m) m = c[j]; }
    if (m > max) return max + 1; p = c;
  }
  return p[b.length];
}
function searchRank(tokens, items){
  if (!tokens.length) return new Map();
  const r = rankTokens(tokens, items);
  /* bijna niets wat echt past: kijk of het laatste woord half getypt of verkeerd gespeld is */
  let n = 0; for (const v of r.values()) if (v <= BESTMATCH && ++n >= 12) return r;
  if (!kindTable().map.size || SYNONYM[tokens.join(' ')]) return r;
  const last = tokens[tokens.length - 1], w = meantWord(last, items); if (!w) return r;
  const better = rankTokens(tokens.slice(0, -1).concat(w.split(' ')), items);
  let k = 0; better.forEach(v => { if (v <= BESTMATCH) k++; });
  return k > n ? better : r;
}
function rankTokens(tokens, items){
  /* "ah melk" of "jumbo kaas": zoek het product, en zet wat die winkel in de naam heeft iets hoger */
  const shop = tokens.filter(t => STOREWORDS.has(t)), rest = tokens.filter(t => !STOREWORDS.has(t));
  if (shop.length && rest.length){
    const r = rankTokens(rest, items), want = shop[shop.length - 1];
    r.forEach((v, d) => { if (nameParts(d.name).words.includes(want)) r.set(d, v - 0.5); });
    return r;
  }
  const alias = SEARCHALIAS[tokens.join(' ')];
  if (alias) tokens = [alias];
  const dept = DEPARTMENT[tokens.join(' ')];
  if (dept){ const d = rankDepartment(new Set(dept.split(' ')), tokens, items); if (d.size >= 8) return d; }
  let pass = rankPass(tokens, items);
  /* los geschreven: "kip filet" is kipfilet en "volkoren brood" is ook volkorenbrood. Alleen als dat woord echt bestaat */
  storeCounts(items);
  const glued = glue(tokens), extraPass = glued.map(t => [t, rankPass(t, items)]).filter(x => [...x[1].out.values()].filter(v => v <= 1).length >= (SYNONYM[tokens.join(' ')] || x[0].some(w => COUNTS.map.has(w) && !tokens.includes(w)) ? 1 : 3));
  extraPass.forEach(([t, x]) => x.out.forEach((v, d) => { const o = pass.out.get(d); if (o === undefined || v + 0.1 < o) pass.out.set(d, v + 0.1); }));
  /* niets gevonden: misschien een tikfout (tandpsta, komkomer). Eén ronde, anders blijft zonder -> wonder -> zonder rondgaan */
  if (!pass.out.size){
    const fixed = fixTokens(tokens, items);
    if (fixed.join() !== tokens.join()){ tokens = fixed; pass = rankPass(tokens, items); }
  }
  const {out, count} = pass;
  const kinds = homeKinds(extraPass.length && tokens.length === 2 && !HOMEKIND[stemNL(tokens.join(' '))] ? extraPass[0][0] : tokens);
  if (kinds){
    /* wat in veel winkels ligt is het gangbare product: halfvolle melk gaat voor een exoot met hetzelfde woord */
    const inStores = storeCounts(items);
    const asked = new Set(tokens.concat(...extraPass.map(x => x[0])).map(stemNL)), usual = GENERIC[tokens.join(' ')] ? GENERIC[tokens.join(' ')].split(' ').map(stemNL) : null;
    out.forEach((v, d) => {
      const n = inStores(d), st = nameParts(d.name).stems;
      out.set(d, v + kindCost(kinds, d.name, d.cat, asked) - 0.07 * Math.min(5, n - 1) - (usual && usual.every(u => st.includes(u)) ? 0.4 : 0));
      if (d.reg && !d.cat){ const g = kindOf(d.name); if (g.length && g[0][1] >= 0.6) d.cat = kindCat(g[0][0]); }
    });
    return out;
  }
  const fixedHome = tokens.length === 1 ? HOMECAT[stemNL(tokens[0])] : null;
  const home = fixedHome || Object.keys(count).sort((a, b) => count[b] - count[a])[0];
  if (home) out.forEach((v, d) => { if (d.cat !== home) out.set(d, v + (d.cat ? 3 : v > 0.2 ? 0.3 : 0)); });
  return out;
}
function rankPass(tokens, items){
  const out = new Map(), count = Object.create(null);
  items.forEach(d => {
    const v = searchScore(tokens, d.name); if (v === null) return;
    out.set(d, v);
    if (v < 2 && d.cat) count[d.cat] = (count[d.cat] || 0) + 1;
  });
  return {out, count};
}
/* alleen woorden die in geen enkele naam voorkomen zijn een mogelijke tikfout */
function fixTokens(tokens, items){
  return tokens.map(t => t.length < 5 || NOFIX.has(t) || items.some(d => searchScore([t], d.name) !== null) ? t : closestWord(t, items) || t);
}

/* gewone producten hebben geen afdeling in de data: leen die van de aanbiedingen. Eerst dezelfde naam, anders
   als alle woorden uit de naam vooral in één afdeling voorkomen. groups: {base, cat}, deals: {name, cat} */
function guessCats(groups, deals){
  const exact = new Map(), per = new Map();
  deals.forEach(d => {
    const base = cleanName(d.name); exact.set(base, d.cat);
    base.split(' ').forEach(w => { const k = stemNL(w), c = per.get(k) || Object.create(null); c[d.cat] = (c[d.cat] || 0) + 1; per.set(k, c); });
  });
  const main = w => {
    const c = per.get(stemNL(w)); if (!c) return '';
    const best = Object.keys(c).sort((a, b) => c[b] - c[a])[0], n = Object.values(c).reduce((a, b) => a + b, 0);
    return n >= 2 && c[best] / n >= 0.6 ? best : '';
  };
  groups.forEach(g => {
    const cats = g.base.split(' ').map(main);
    g.cat = exact.get(g.base) || (cats.every(c => c && c === cats[0]) ? cats[0] : '');
  });
}

/* het woord uit de productnamen dat één letter verschilt van w; bij meerdere het vaakst voorkomende */
function closestWord(w, items){
  const seen = new Map();
  items.forEach(d => nameParts(d.name).words.forEach(x => { if (Math.abs(x.length - w.length) <= 1 && x.length >= 4) seen.set(x, (seen.get(x) || 0) + 1); }));
  let best = null, n = 0;
  seen.forEach((c, x) => { if (c > n && oneEdit(w, x)){ best = x; n = c; } });
  return best;
}
function oneEdit(a, b){
  if (a === b) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  return a.length < b.length ? a.slice(i) === b.slice(i + 1) : a.slice(i + 1) === b.slice(i);
}

/* productnaam zonder winkelmerk en formaat: "Jumbo Halfvolle Melk 1 L" -> "halfvolle melk" */
function cleanName(name){
  return norm(name).trim().split(' ')
    .filter(w => w.length > 1 && !/\d/.test(w) && !HOUSE.has(w) && !UNITWORDS.has(w))
    .slice(0, 5).join(' ');
}

/* exact of omgerekend naar de gevraagde hoeveelheid: alleen die prijzen zijn eerlijk te vergelijken */
const comparable = x => !!x && (x.mode === 'exact' || x.mode === 'scaled');

/* uitkomst voor een gekozen set winkels */
function priceMatrix(items, analyses, pins, storeIdxs){
  return items.map(it => {
    const a = analyses[it.id];
    let row = priceRow(it, a, pins, storeIdxs);
    /* een ander soort product (ravioli bij kaas, bananensoesjes bij bananen) doet niet mee zodra een andere winkel
       het echte product heeft; bij een merk als zoekwoord staat c.other nooit aan (zie _analyze) */
    if (row.some(x => x && !x.c.other)) row = row.map(x => x && x.c.other && !x.pinned ? null : x);
    const cmp = row.filter(comparable), asked = !!a && !!a.kind && !a.inferred;   /* asked: de gebruiker noemde zelf een hoeveelheid */
    /* wat alleen te zien is (~ in de tabel) maar niet meetelt: geen winkelkeuze, geen totaal, geen besparing */
    const info = x => Object.assign({}, x, {mode: 'unknown', info: true, c: Object.assign({}, x.c, {mode: 'unknown'})});
    if (!cmp.length){
      /* nergens iets vergelijkbaars: dan telt de prijs als schatting, maar alleen als hij klopt voor de gevraagde
         hoeveelheid. Een pak in stuks of zonder formaat is niet om te rekenen naar 3 kilo: die prijs zou gelijk blijven */
      return row.map(x => !x || x.pinned || !asked || x.c.u === a.kind ? x : info(x));
    }
    const best = Math.min(...cmp.map(x => x.c.score));
    /* voor dezelfde hoeveelheid meer dan 8 keer zo duur als het goedkoopste product dat minstens even goed
       bij de zoekterm past, én zelf slechter passend: vrijwel altijd een ander product (bananensoesjes bij
       "bananen"); een duurder A-merk dat even goed past blijft gewoon meedoen */
    const suspect = x => {
      if (!comparable(x)) return false;
      const better = cmp.filter(y => y !== x && y.c.score + 0.5 < x.c.score);
      return better.length > 0 && x.price > OUTLIER * Math.min(...better.map(y => y.price));
    };
    /* niet om te rekenen maar wel het gevraagde product: dat verdwijnt niet uit beeld. Beter passend dan alles wat
       wel te rekenen is, of ongeveer even goed passend als er geen formaat is gevraagd of als het een pak van meer
       stuks is (5 bananen) bij een vraag in kilo's. Eén los stuk zegt niets over een kilo */
    const loose = x => x.mode === 'other' && !x.c.other && (x.c.score + 0.5 < best || (x.c.score <= best + LOOSEFIT &&
      (!asked || (x.c.u === 3 && a.kind !== 3 && x.c.q > 1))));
    return row.map(x => {
      if (!x || x.pinned || (comparable(x) && !suspect(x))) return x;
      /* onbekend formaat dat goed past: zonder gevraagde hoeveelheid is één verpakking gewoon wat je koopt */
      if (x.mode === 'unknown' && x.c.score <= best + 1) return asked ? info(x) : x;
      return loose(x) ? info(x) : null;
    });
  });
}
const LOOSEFIT = 3;   /* tot drie woorden meer dan het best passende product: Chiquita Groene bananen, Campina Greek Style Yoghurt */
const OUTLIER = 8;   /* gemeten op 40 gangbare producten: bij 4 of 6 vielen ook echte A-merken (Ariel, Dreft, Dove) af */

/* positie j in een rij van priceMatrix minstens 3 keer zo duur als het goedkoopste vergelijkbare product
   elders? Dan geeft de bon een waarschuwing (misschien een ander product); geeft die goedkopere cel terug */
function muchCheaperElsewhere(row, j){
  const x = row[j];
  if (!comparable(x)) return null;
  let low = null;
  row.forEach((y, k) => { if (k !== j && comparable(y) && (!low || y.price < low.price)) low = y; });
  return low && x.price >= 3 * low.price ? low : null;
}
function priceRow(it, a, pins, storeIdxs){
  return storeIdxs.map(s => {
    const e = a && a.per[s]; if (!e) return null;
    const pinned = pins[it.id] && pins[it.id][s];
    let j;
    if (pinned !== undefined) j = Math.min(pinned, e.cands.length-1);
    else {
      /* kies binnen de best passende producten het product dat voor dit aantal echt het goedkoopst is */
      const top = e.cands[0]; j = 0; let best = lineCost(top, it.qty);
      e.cands.forEach((c, k) => {
        if (k === 0 || c.mode !== top.mode || c.score > top.score + 0.5) return;
        const v = lineCost(c, it.qty); if (v < best){ best = v; j = k; }
      });
    }
    const c = e.cands[j], price = lineCost(c, it.qty);
    return price > 0 ? {price, c, mode: c.mode, j, pinned: pinned !== undefined} : null;
  });
}

/* prijs per kilo, liter of stuk; bij een meerstuksactie de actieprijs per stuk */
function perUnit(c){
  if (!c.u || !c.q) return null;
  const each = c.mbq > 1 && c.mbp ? c.mbp / c.mbq : c.price;
  if (c.u === 1) return {cents: Math.round(each * 1000 / c.q), per: 'kg'};
  if (c.u === 2) return {cents: Math.round(each * 1000 / c.q), per: 'l'};
  return {cents: Math.round(each / c.q), per: 'st'};
}

/* een product in dezelfde winkel dat even goed bij de zoekterm past en per kilo/liter/stuk minstens
   15% voordeliger is dan het gekozen product (meestal een groter pak); null als er geen is */
function betterValue(cands, j){
  const cur = cands[j], up = cur && perUnit(cur);
  if (!up) return null;
  let pick = null, low = up.cents * 0.85;
  cands.forEach((c, k) => {
    if (k === j || c.u !== cur.u || c.score > cur.score + 0.5) return;
    const v = perUnit(c); if (v && v.cents < low){ low = v.cents; pick = c; }
  });
  return pick;
}

/* echte kosten voor n stuks: meerstuksacties gelden alleen per volle bundel, de rest tegen de normale prijs */
function packsFor(n, r){ return Math.max(1, Math.ceil(n * (r || 1) - 0.05)); }
function lineCost(c, n){
  const packs = packsFor(n, c.r);
  let cents;
  if (c.mbq > 1 && c.mbp && c.usual){
    const bundles = Math.floor(packs / c.mbq), rest = packs % c.mbq;
    cents = bundles * c.mbp + rest * c.usual;
  } else if (c.mbq > 1 && c.mbp){
    /* losse prijs onbekend: reken met hele bundels, dan is het totaal nooit te laag */
    cents = Math.ceil(packs / c.mbq) * c.mbp;
  } else cents = packs * c.price;
  return Math.round(cents);
}
function combos(arr, k){
  const out = [];
  (function rec(start, cur){
    if (cur.length === k){ out.push(cur.slice()); return; }
    for (let i = start; i < arr.length; i++){ cur.push(arr[i]); rec(i+1, cur); cur.pop(); }
  })(0, []);
  return out;
}

/* een cel met een echte prijs; een ontbrekende prijs telt nooit als 0 */
const priced = x => !!x && x.price > 0 && !x.info;
/* telt mee, maar is niet exact of omgerekend te vergelijken: krijgt overal een ~ */
const estimated = x => priced(x) && !comparable(x);

/* per winkel: totaal van de producten met prijs, hoeveel dat er zijn en welke ontbreken.
   complete: de winkel heeft alles wat ergens een prijs heeft, alleen die totalen zijn onderling te vergelijken.
   suspect: regels die veel duurder zijn dan elders, dus waarschijnlijk een ander product (ze tellen wel mee in total) */
function storeTotals(m, storeIdxs){
  const found = m.map(row => row.some(priced));
  return storeIdxs.map((store, j) => {
    let total = 0, count = 0, suspect = 0, complete = true; const missing = [];
    m.forEach((row, i) => {
      if (priced(row[j])){ total += row[j].price; count++; if (muchCheaperElsewhere(row, j)) suspect++; }
      else { missing.push(i); if (found[i]) complete = false; }
    });
    return {store, total, count, items: m.length, missing, complete, suspect};
  });
}
/* eerst de winkels met de meeste producten, dan het laagste totaal: weinig producten is niet goedkoop */
function sortStoreTotals(list){ return list.slice().sort((a, b) => b.count - a.count || a.total - b.total); }

/* m[item][pos in storeIdxs] ; geeft per k de goedkoopste set die alle vindbare producten dekt (result, de basis
   voor het advies). Lukt dat niet, dan staat in partial de set die de meeste producten dekt, met lack = wat ontbreekt */
function plan(m, storeIdxs, kmax){
  const found = m.map((row, i) => row.some(priced) ? i : -1).filter(i => i >= 0);
  const missing = m.map((row, i) => row.some(priced) ? -1 : i).filter(i => i >= 0);
  const pos = storeIdxs.map((_, j) => j);
  const result = [], partial = [];
  for (let k = 1; k <= Math.min(kmax, pos.length); k++){
    let best = null, part = null;
    for (const c of combos(pos, k)){
      let total = 0; const assign = [], lack = [];
      for (const i of found){
        let bj = -1, bp = Infinity;
        for (const j of c){ const x = m[i][j]; if (priced(x) && x.price < bp){ bp = x.price; bj = j; } }
        if (bj < 0){ lack.push(i); continue; }
        total += bp; assign.push([i, bj]);
      }
      const r = {k, combo: c.map(j => storeIdxs[j]), total, assign: assign.map(([i,j]) => [i, storeIdxs[j]])};
      if (!lack.length){ if (!best || total < best.total) best = r; }
      else if (assign.length && (!part || assign.length > part.assign.length || (assign.length === part.assign.length && total < part.total))) part = Object.assign(r, {lack});
    }
    result.push(best); partial.push(best ? null : part);
  }
  /* gemiddelde van winkels die alles hebben */
  const singles = [];
  for (const j of pos){
    if (found.every(i => priced(m[i][j]))) singles.push(found.reduce((s,i) => s + m[i][j].price, 0));
  }
  const avgSingle = singles.length ? Math.round(singles.reduce((a,b)=>a+b,0)/singles.length) : null;
  return {found, missing, result, partial, avgSingle, singles: singles.length};
}

/* boodschappen uit een gedeelde link of uit de opslag: alleen [naam, aantal] met een echte naam en een heel aantal 1-99 */
function cleanList(rows, limit){
  if (!Array.isArray(rows)) return [];
  const out = [];
  for (const r of rows){
    if (!Array.isArray(r) || typeof r[0] !== 'string') continue;
    const q = r[0].trim().replace(/\s+/g, ' ').slice(0, MAXQUERY).trim();
    if (q) out.push([q, Math.max(1, Math.min(99, Math.round(+r[1]) || 1))]);
    if (out.length === (limit || 100)) break;
  }
  return out;
}

/* tellers uit de opslag: alleen echte aantallen, in een object zonder prototype */
function cleanCounts(o){
  const out = Object.create(null);
  if (o && typeof o === 'object') Object.keys(o).forEach(k => { const n = +o[k]; if (k && n > 0 && Number.isFinite(n)) out[k] = n; });
  return out;
}

/* wat plan to echt oplevert ten opzichte van plan from: een regel uit from met een waarschuwing (waarschijnlijk
   een ander product, zoals bananensoesjes bij "bananen") telt niet mee, anders lijkt de besparing veel te groot */
function fairSaving(from, to, m, storeIdxs){
  let saving = from.total - to.total;
  from.assign.forEach(([i, s]) => {
    const j = storeIdxs.indexOf(s);
    const a = to.assign.find(x => x[0] === i), other = a && m[i][storeIdxs.indexOf(a[1])];
    if (!other) return;
    /* tussen twee schattingen of een schatting en een echte prijs valt niets te besparen */
    if (estimated(m[i][j]) || estimated(other)) saving -= m[i][j].price - other.price;
    else if (muchCheaperElsewhere(m[i], j) && m[i][j].price > other.price) saving -= m[i][j].price - other.price;
  });
  return saving;
}

/* kies het aantal winkels: elke extra winkel moet minstens thresh centen opleveren;
   saving(a, b) bepaalt wat de overstap oplevert, standaard het verschil in totaal */
function advise(result, thresh, saving){
  const gain = saving || ((a, b) => a.total - b.total);
  let pick = result.findIndex(r => r);
  if (pick < 0) return -1;
  while (pick + 1 < result.length && result[pick+1] && gain(result[pick], result[pick+1]) >= thresh) pick++;
  return pick;
}
