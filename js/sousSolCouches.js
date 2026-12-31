/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// sousSolCouches.js — « Coupe du terrain » (outil Sous-sol) : les couches géologiques, sans carte, sans écran, sans réseau.
// Expose window.KtaCouches : FORMATIONS, rang(code), sequence(forage), vides(forage), preparer(...), fond(...), RAYON_M.
//   Forage (sousSolDonnees.js > couches) = { id, lat, lon, sol (altitude, m | null), prof, passes: [{ a, b (m sous le sol), code, texte }] }.
// ⚠️ contrat (décision produit) : une couleur = UNE formation, jamais une roche. Un code hors de la table, ou une passe sans
//   code, reste « non classé » : on ne devine rien d'après le texte.
// ⚠️ contrat : le fond relie les couches entre des forages qui les ENCADRENT, et rien d'autre. On ne calcule que des LIMITES
//   entre formations, remises dans l'ordre stratigraphique à chaque verticale : deux couches ne se croisent jamais, aucune
//   n'y revient deux fois, une formation absente a une épaisseur nulle.
// 🩸 Une formation manquante SOUS une plus jeune est un biseau (épaisseur nulle) ; manquante au-dessus de la première en
//   place, elle a été érodée : on n'en sait rien. Confondre les deux ferait plonger les couches le long d'une pente.
// Garde-fou : scripts/check-coupe-couches.js · doc : docs/architecture/vue-osm.md (Outil Sous-sol, Coupe du terrain).

(function () {
  "use strict";

  // Île-de-France, de la plus jeune à la plus vieille ; `codes` = unités du BRGM (GLU000xxxx). Rang 0 : ce qui couvre la
  // roche en place. `nom` = nom propre français, le même dans toutes les langues (null : au dictionnaire). Rattachement établi sur les textes et la superposition de 1 434 forages : 3 ont un ordre impossible.
  const FORMATIONS = [
    { id: "couverture", nom: null, codes: "AAVG AAVU AAVH AAXV BIOG BIKC AEKR AEKQ AEKN" },
    { id: "fontainebleau", nom: "Sables de Fontainebleau, marnes à huîtres", codes: "ASXM ASXT ASXA ASXX" },
    { id: "brie", nom: "Calcaire de Brie", codes: "ASYH" },
    { id: "marnesvertes", nom: "Marnes vertes, glaises à cyrènes", codes: "ASYJ ASYN" },
    { id: "supragypseuses", nom: "Marnes supragypseuses", codes: "ATCJ ATCK" },
    { id: "gypse", nom: "Masses et marnes du gypse", codes: "ATCH ATCL ATCM ATCN ATCO ATCP ATCT ATCV ATCW ATEG ATEI" },
    { id: "monceau", nom: "Sables de Monceau", codes: "ATEM" },
    { id: "saintouen", nom: "Calcaire de Saint-Ouen", codes: "ATEW" },
    { id: "beauchamp", nom: "Sables de Beauchamp", codes: "ATFA ATFC ATFD ATFO ATFR ATFT ATFW ATEZ ATGG" },
    { id: "caillasses", nom: "Marnes et caillasses", codes: "ATIN ATIT" },
    { id: "calcairegrossier", nom: "Calcaire grossier", codes: "ATIV ATIW ATJF ATJG ATJP ATJT ATKA" },
    { id: "cuise", nom: "Sables de l'Yprésien (Cuise)", codes: "ATLG ATLW ATLY" },
    // Fausses glaises, sables d'Auteuil et argile plastique alternent, et le BRGM ne les sépare pas partout au même endroit.
    { id: "argileplastique", nom: "Argile plastique, fausses glaises", codes: "ATLD ATLK ATMW ATND ATNG ATNI ATNW ATNX" },
    { id: "danien", nom: "Marnes de Meudon, calcaire pisolithique", codes: "ATRI ATRP" },
    { id: "craie", nom: "Craie", codes: "ATRY ATVX ATWK" }
  ];
  const N = FORMATIONS.length;
  const RANGS = {};
  FORMATIONS.forEach(function (f, i) { f.codes.split(" ").forEach(function (c) { RANGS[c] = i; }); });
  function rang(code) { return Object.prototype.hasOwnProperty.call(RANGS, code) ? RANGS[code] : null; }

  const RAYON_M = 800;          // au-delà, un forage ne dit plus rien de la couche ici
  const VOISINS = 6;
  const JOINT_M = 0.5;          // trou de description plus petit : les deux formations se touchent
  const ECART_ALTITUDE_M = 12;  // forage sur la ligne dont l'altitude s'éloigne plus du relief : altitude douteuse
  const ECART_VOISINS_M = 15;   // limite plus loin que cela de celles d'au moins trois voisins : forage contredit
  const DEPASSE_M = 5;          // une formation sans toit connu monte au plus d'autant au-dessus de ce qui en a été vu

  // ── Un forage ──────────
  // Passes → suite de formations [{ r (rang), a, b }] de haut en bas, non classées ôtées ; `ordre` faux si une formation
  // plus jeune revient sous une plus vieille : la suite est alors impossible en place.
  function sequence(f) {
    const l = [];
    let ordre = true;
    (f.passes || []).forEach(function (p) {
      const r = rang(p.code), der = l[l.length - 1];
      if (r === null) return;
      if (der && der.r === r) { der.b = Math.max(der.b, p.b); return; }
      if (der && r < der.r) ordre = false;
      l.push({ r: r, a: p.a, b: p.b });
    });
    return { l: l, ordre: ordre };
  }

  const NEGATIF = /(sans|aucune?|pas de|plus de|à) vides?\b/i;
  const METRES = "(\\d{1,3}(?:[.,]\\d{1,2})?)";
  // 🩸 Jamais deux `\s*` qui se touchent (« \s*m?\s* ») : le temps croît au carré des espaces, 2 s sur un texte mal formé.
  const ENTRE = new RegExp(METRES + "\\s*(?:m\\s*)?(?:à|et|-)\\s*" + METRES + "\\s*m(?![a-zà-ÿ])", "gi");
  // Ce que le texte d'une passe dit d'un vide → "vide" | "carriere" | "". Une carrière à ciel ouvert, ou qui part du sol, n'est
  // pas souterraine ; une cavité comblée ou une roche « caverneuse » n'est pas un vide.
  function vide(p) {
    const t = p.texte || "";
    if (/carri[èe]re|galerie|cavage|\bfontis\b/i.test(t) && !/ciel ouvert/i.test(t) && p.a >= 1) return "carriere";
    if (/\bvides?\b/i.test(t) && !NEGATIF.test(t) && !/(rempliss|remplis?|colmat|combl)[^.,;]{0,20}\bvides?\b/i.test(t)) return "vide";
    return "";
  }
  // Vides d'un forage dont la hauteur est connue → [{ toit, sol (m sous la surface), sorte }] : cotes écrites dans le texte, sinon
  // la passe entière quand c'est elle le vide. « Calcaire avec vides » sans cote : rien, on ne sait pas où.
  function vides(f) {
    const l = [];
    (f.passes || []).forEach(function (p) {
      const sorte = vide(p);
      if (!sorte) return;
      const debut = p.texte.search(/\bvides?\b/i);
      let n = 0;
      if (debut >= 0) for (const m of p.texte.slice(debut).matchAll(ENTRE)) {
        const a = Number(m[1].replace(",", ".")), b = Number(m[2].replace(",", "."));
        if (b > a && a >= p.a - 0.5 && b <= p.b + 0.5) { l.push({ toit: a, sol: b, sorte: sorte }); n++; }
      }
      if (!n && (sorte === "carriere" || /^\s*(grand |petit )?vides?\b/i.test(p.texte)) && !/effondr|[ée]boul/i.test(p.texte)) {
        l.push({ toit: p.a, sol: p.b, sorte: sorte });
      }
    });
    return l;
  }

  // ── Limites entre formations ──────────
  // Limite k = base de la formation k, toit de la k + 1 (k de 1 à N - 2 ; la couverture se compte à part, en épaisseur).
  // Valeur en (d, e) d'une donnée [{ d, e, v }] : inverse de la distance, VOISINS plus proches, poids qui s'annule sur le bord :
  // la limite reste continue quand un forage entre ou sort. → { v, w } | null. `cadre` : exiger un forage de chaque côté, à deux
  // rayons au plus l'un de l'autre : l'intervalle entre deux forages est rempli en entier ou pas du tout.
  function _valeur(donnees, d, e, cadre, sauf) {
    const l = [];
    let avant = -Infinity, apres = Infinity;
    for (const q of donnees) {
      if (q.i === sauf || Math.abs(q.e - e) >= RAYON_M) continue;
      if (q.d <= d + 1e-6) avant = Math.max(avant, q.d);
      if (q.d >= d - 1e-6) apres = Math.min(apres, q.d);
      const x = Math.hypot(q.d - d, q.e - e);
      if (x >= RAYON_M) continue;
      l.push({ x: Math.max(x, 0.01), v: q.v });
    }
    if (!l.length || (cadre && !(apres - avant < 2 * RAYON_M))) return null;
    l.sort(function (a, b) { return a.x - b.x; });
    const R = l.length > VOISINS ? Math.max(l[VOISINS].x, 0.02) : RAYON_M;
    let s = 0, w = 0;
    for (let i = 0; i < l.length && l[i].x < R; i++) {
      const p = Math.pow((R - l[i].x) / (R * l[i].x), 2);
      s += p * l[i].v; w += p;
    }
    return w ? { v: s / w, w: w, n: l.length } : { v: l[0].v, w: 1, n: l.length };
  }
  function _mediane(donnees, q) {
    const l = donnees.filter(function (x) { return x.i !== q.i && Math.hypot(x.d - q.d, x.e - q.e) < RAYON_M; })
      .sort(function (a, b) { return Math.hypot(a.d - q.d, a.e - q.e) - Math.hypot(b.d - q.d, b.e - q.e); }).slice(0, VOISINS);
    if (l.length < 3) return null;
    const v = l.map(function (x) { return x.v; }).sort(function (a, b) { return a - b; });
    return v[v.length >> 1];
  }

  // forages = [{ f (forage), d, e (signé) }] autour de la ligne ; solA(d) = altitude du relief ou null.
  // → { limites, base, voile, toits, fonds, exclus: { id: "ordre" | "altitude" | "voisins" }, n } pour `fond`.
  function preparer(forages, solA) {
    const exclus = {}, bons = [];
    forages.forEach(function (x) {
      const s = sequence(x.f);
      if (!s.l.length) return;
      if (!s.ordre) { exclus[x.f.id] = "ordre"; return; }
      const z = x.f.sol, ici = solA(x.d);
      if (z === null || (Math.abs(x.e) < 25 && ici !== null && Math.abs(ici - z) > ECART_ALTITUDE_M)) { exclus[x.f.id] = "altitude"; return; }
      bons.push({ i: x.f.id, d: x.d, e: x.e, z: z, ici: ici, l: s.l });
    });
    // Limites vues, limites seulement bornées, extrêmes vus de chaque formation.
    const lire = function (b) {
      const place = b.l.filter(function (s) { return s.r > 0; }), o = { b: b, vues: [], min: [], max: [], place: place };
      const z = function (m) { return b.z - m; };
      if (!place.length) return o;
      for (let k = 1; k < place[0].r; k++) o.min.push([k, z(place[0].a)]);
      place.forEach(function (s, n) {
        const suite = place[n + 1];
        if (!suite) { for (let k = s.r; k < N - 1; k++) o.max.push([k, z(s.b)]); return; }
        for (let k = s.r; k < suite.r; k++) {
          if (suite.a - s.b <= JOINT_M) o.vues.push([k, z(suite.a)]);
          else { o.min.push([k, z(suite.a)]); o.max.push([k, z(s.b)]); }
        }
      });
      return o;
    };
    const ranger = function (lus) {
      const t = Array.from({ length: N }, function () { return []; });
      lus.forEach(function (o) { o.vues.forEach(function (x) { t[x[0]].push({ i: o.b.i, d: o.b.d, e: o.b.e, v: x[1] }); }); });
      return t;
    };
    let lus = bons.map(lire), limites = ranger(lus);
    // Un forage que ses voisins contredisent franchement (altitude fausse, faille, effondrement) ne tire pas les couches.
    lus = lus.filter(function (o) {
      const r = o.vues.map(function (x) {
        const m = _mediane(limites[x[0]], { i: o.b.i, d: o.b.d, e: o.b.e });
        return m === null ? null : Math.abs(m - x[1]);
      }).filter(function (v) { return v !== null; }).sort(function (a, b) { return a - b; });
      if (!r.length || r[r.length >> 1] <= ECART_VOISINS_M) return true;
      exclus[o.b.i] = "voisins";
      return false;
    });
    limites = ranger(lus);
    // Limite seulement bornée par un forage (il commence dessous, ou s'arrête avant) : elle ne compte que si, sans lui, le
    // calcul la contredirait.
    const plus = [];
    lus.forEach(function (o) {
      [[o.min, 1], [o.max, -1]].forEach(function (x) {
        x[0].forEach(function (m) {
          const v = _valeur(limites[m[0]], o.b.d, o.b.e, false);
          if (v && (m[1] - v.v) * x[1] > 0) plus.push([m[0], { i: o.b.i, d: o.b.d, e: o.b.e, v: m[1] }]);
        });
      });
    });
    plus.forEach(function (x) { limites[x[0]].push(x[1]); });
    const vide = function () { return Array.from({ length: N }, function () { return []; }); };
    const P = { limites: limites, toits: vide(), fonds: vide(), roche: [], couverture: [], exclus: exclus, n: lus.length };
    lus.forEach(function (o) {
      const b = o.b, pt = function (v) { return { i: b.i, d: b.d, e: b.e, v: v }; };
      o.place.forEach(function (s, n) {
        const avant = o.place[n - 1], apres = o.place[n + 1];
        if (!avant || s.a - avant.b > JOINT_M) P.toits[s.r].push(pt(b.z - s.a));
        if (!apres || apres.a - s.b > JOINT_M) P.fonds[s.r].push(pt(b.z - s.b));
      });
      // Profondeurs comptées sous le relief dessiné : sur la ligne, l'altitude du forage et celle de l'IGN diffèrent un peu.
      const pres = Math.max(0, 1 - Math.abs(b.e) / 25), dz = b.ici === null ? 0 : (b.ici - b.z) * pres;
      const couv = b.l[0].r === 0 && b.l[0].a <= JOINT_M ? b.l[0].b : b.l[0].a <= JOINT_M ? 0 : null;
      // Une passe non classée au-dessus de la roche : sa profondeur est celle de ce trou, pas celle du toit de la roche.
      const dessus = b.l[0].r === 0 ? o.place.length && o.place[0].a - b.l[0].b <= JOINT_M : o.place.length && o.place[0].a <= JOINT_M;
      if (dessus) P.roche.push(pt(o.place[0].a + dz));
      if (couv !== null) P.couverture.push(pt(couv ? couv + dz : 0));
    });
    return P;
  }

  // Limites connues d'une verticale, remises dans l'ordre : deux qui se croisent prennent leur moyenne, pondérée par la
  // proximité des forages (épaisseur nulle entre elles).
  function _ordonner(l) {
    const p = [];
    l.forEach(function (x) {
      let b = { k: [x.k], v: x.v, w: x.w };
      while (p.length && p[p.length - 1].v < b.v) {
        const a = p.pop();
        b = { k: a.k.concat(b.k), v: (a.v * a.w + b.v * b.w) / (a.w + b.w), w: a.w + b.w };
      }
      p.push(b);
    });
    const r = {};
    p.forEach(function (b) { b.k.forEach(function (k) { r[k] = b.v; }); });
    return r;
  }
  // Le fond à `d` (sol = altitude du relief) → tableau de N cases : { t, b (altitudes, t = b si la formation est absente), lt (le toit est une limite, pas le bout de
  // ce qu'on sait) } | null là où rien ne permet de le dire. Toujours de haut en bas dans l'ordre des rangs, sans recouvrement.
  function colonne(P, d, sol) {
    const r = Array.from({ length: N }, function () { return null; });
    if (sol === null) return r;
    const en = function (x) { return _valeur(x, d, 0, true); };
    const vues = [];
    for (let k = 1; k < N - 1; k++) { const v = en(P.limites[k]); if (v) vues.push({ k: k, v: v.v, w: v.w }); }
    const L = _ordonner(vues), roche = en(P.roche), couv = en(P.couverture);
    let z = sol - (roche ? Math.max(0, roche.v) : 0);
    if (couv) r[0] = { t: sol, b: Math.max(z, sol - Math.max(0, couv.v)), lt: false };
    for (let k = 1; k < N; k++) {
      // Rang 1 : rien de plus jeune que la couverture ne peut être au-dessus, il monte jusqu'à elle.
      const haut = en(P.toits[k]), bas = en(P.fonds[k]);
      const t = L[k - 1] !== undefined ? L[k - 1] : haut ? (k === 1 ? sol : haut.v + DEPASSE_M) : null, b = L[k] !== undefined ? L[k] : bas ? bas.v : null;
      if (t === null || b === null) continue;
      const tt = Math.min(t, z), bb = Math.min(b, tt);
      const couvert = z === (r[0] ? r[0].b : sol) && tt === z;
      r[k] = { t: tt, b: bb, lt: couvert ? !!r[0] && r[0].t - r[0].b > 0.05 : L[k - 1] !== undefined };
      z = bb;
    }
    return r;
  }
  // Tout le fond : une colonne par distance → [{ d, c }].
  function fond(P, ds, solA) {
    return ds.map(function (d) { return { d: d, c: colonne(P, d, solA(d)) }; });
  }

  window.KtaCouches = { FORMATIONS: FORMATIONS, RAYON_M: RAYON_M, rang: rang, sequence: sequence, vide: vide, vides: vides, preparer: preparer,
    colonne: colonne, fond: fond };
})();
