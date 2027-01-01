/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/cavale/js/vue.js — ce que voit le joueur de Cavale : l'interface dans le calque de la greffe (bandeau
// compact en haut à gauche : vie, 5 étoiles de recherche, victimes, arme et munitions ou vitesse au volant, argent,
// temps passé recherché, objectif (flèche, distance, chrono) ou records, Quitter ; boutons Tirer, Arme et Monter /
// Descendre au pouce, à droite ; viseur au centre et repère « touché » ; au volant, un joystick-volant à gauche et
// Accélérer à droite) et l'arme en main accrochée à la caméra (poing, pistolet, fusil à pompe).
// Expose window.KtaAddons.cavaleVue = { monter, maj, message, coup, touche, fin, fleches, facteur, liberer, etat,
// armeMonter, armeImage, armeTir }. p.actions = { gachette(oui), arme(), quitter(), voiture() } (posé par cavale.js) ;
// le joystick-volant écrit p.volantJoy = { x, y } (−1 à 1, y vers le bas), Accélérer tenu p.accelere = true
// (conduite.js > _commande).
// ⚠️ contrat : l'arme est dessinée PAR-DESSUS la scène (sans test de profondeur, ordre de rendu fixé), en couleurs
// cuites non éclairées (la lampe, collée à la caméra, la délaverait) ; au volant elle est cachée et le tableau de bord
// (conduite.js) prend sa place sur la caméra.
// Couleurs de l'interface : jetons --kta-* (css/cavale.css), aucune en dur ; textes échappés (textContent). Cœur de
// la vie, étoiles et victimes : icônes de l'app (window.ktaIcone : heart, star, crosshair), une étoile pleine =
// remplie en doré. Records en chiffres et icônes (trophy, star, crosshair : tient sur la ligne au téléphone), en
// clair dans le title et l'aria-label.
// 🩸 Reprise du contexte WebGL : armeMonter(p, ctx, true) refait l'arme sans rien libérer (objets morts).

(function () {
  "use strict";

  const SVG = "http://www.w3.org/2000/svg";
  // Icônes au trait des armes (viewBox 24) : poing, pistolet, fusil à pompe (absentes des icônes de l'app).
  const ICONES = {
    poing: ["M7 11V8a1.5 1.5 0 0 1 3 0v2", "M10 10V7a1.5 1.5 0 0 1 3 0v3", "M13 10V8a1.5 1.5 0 0 1 3 0v3",
      "M16 11v-1a1.5 1.5 0 0 1 3 0v4a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6v-3"],
    pistolet: ["M3 8h16v4H9", "M9 12l-2 7H4l1.5-7", "M11 12v2h3", "M19 8V6"],
    fusil: ["M2 10h18", "M2 12.5h12", "M20 10v2.5h-6", "M8 12.5h4v2H8z", "M14 12.5l3 5h4l-3-5"],
    magot: ["M9 3h6l-2 4h-2z",
      "M11 7C6.5 10 4 13.5 4 16.5A4.5 4.5 0 0 0 8.5 21h7a4.5 4.5 0 0 0 4.5-4.5c0-3-2.5-6.5-7-9.5", "M9.5 14.5h5"],
    fleche: ["M12 20V5", "M5.5 11.5 12 5l6.5 6.5"]
  };
  // Objectif du bandeau : icône de l'app de chaque genre (butin.js > affichage) ; chrono en rouge sous URGENT_S s.
  const OBJECTIFS = { livraison: "package", colis: "package", planque: "house" }, URGENT_S = 10;
  // Arme en main, dans le repère de la caméra (m) ; lumière fixe cuite dans les couleurs.
  const ARME = { echelle: 0.6, x: 0.1, y: -0.14, z: -0.32, recul: 0.06, releve: 0.18, reculMs: 160, eclairMs: 60,
    balance: 0.01, rythme: 4 };
  const LUMIERE = { dir: [-0.45, 0.8, 0.4], ambiant: 0.45, diffus: 0.7 };
  const COULEURS = { peau: 0xc8946a, manche: 0x3b4252, metal: 0x2a2c31, bois: 0x6e4424, garde: 0x55585e,
    eclair: 0xffc35a };
  // Repère « touché » au centre (ms) ; joystick-volant : course du bouton (px) ; bord rouge du côté du tir : durée (ms)
  // et décalage de l'ombre (px).
  const TOUCHE_MS = 260, VOLANT_PX = 40, COUP_MS = 350, COUP_PX = 54;

  function _icone(nom, cls) {
    const s = document.createElementNS(SVG, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.setAttribute("aria-hidden", "true");
    s.setAttribute("class", cls);
    ICONES[nom].forEach(function (d) {
      const path = document.createElementNS(SVG, "path");
      path.setAttribute("d", d);
      s.appendChild(path);
    });
    return s;
  }

  // Icône de l'app (js/ktaIcones.js) dans un span : le SVG est rendu par ktaIcone, jamais par du texte.
  function _icoApp(parent, nom, cls) {
    const e = _el(parent, "span", cls);
    e.innerHTML = typeof window.ktaIcone === "function" ? window.ktaIcone(nom) : "";
    return e;
  }

  function _el(parent, tag, cls, txt) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    if (parent) parent.appendChild(e);
    return e;
  }

  function _duree(s) {
    const n = Math.max(0, Math.round(s)), m = Math.floor(n / 60);
    return m + ":" + String(n % 60).padStart(2, "0");
  }

  // « 1,5 » : facteur d'une prime, dans la langue de l'app.
  function facteur(k) { return Number(k).toLocaleString(window.ktaLocale ? window.ktaLocale() : "fr-FR"); }

  // ── Interface ───────────────────────────────────────────────────────────────────────────────────────

  function monter(p, ctx, t) {
    const racine = _el(null, "div", "cavale-racine"), h = {};
    const colonne = _el(racine, "div", "cavale-colonne"), carte = _el(colonne, "div", "cavale-carte");
    // Trois lignes serrées au téléphone (une seule sur grand écran, css) : vie et étoiles ; arme et durée ; record et
    // Quitter.
    const haut = _el(carte, "div", "cavale-haut");
    h.vie = _el(haut, "div", "cavale-vie");
    h.vie.setAttribute("role", "img");
    _icoApp(h.vie, "heart", "cavale-coeur");
    const jauge = _el(h.vie, "span", "cavale-jauge");
    h.viePlein = _el(jauge, "span", "cavale-plein");
    h.vieVal = _el(h.vie, "span", "cavale-val", "100");
    h.etoiles = _el(haut, "div", "cavale-etoiles");
    h.etoiles.setAttribute("role", "img");
    h.etoile = [];
    for (let i = 0; i < 5; i++) h.etoile.push(_icoApp(h.etoiles, "star", "cavale-etoile"));
    h.victimes = _el(haut, "div", "cavale-victimes");
    h.victimes.setAttribute("role", "img");
    _icoApp(h.victimes, "crosshair", "cavale-victimes-ico");
    h.victimesVal = _el(h.victimes, "span", "cavale-victimes-val", "0");
    const ligne = _el(carte, "div", "cavale-ligne");
    h.armeNom = _el(ligne, "span", "cavale-arme-nom");
    h.munitions = _el(ligne, "span", "cavale-munitions");
    // Argent sur soi, et à l'abri (au téléphone : l'un ou l'autre, css).
    h.magot = _el(ligne, "span", "cavale-magot cavale-magot-porte");
    _el(h.magot, "span", "cavale-magot-ico").appendChild(_icone("magot", "cavale-ico"));
    h.magotVal = _el(h.magot, "span");
    h.abri = _el(ligne, "span", "cavale-magot cavale-magot-abri");
    _icoApp(h.abri, "house", "cavale-magot-ico");
    h.abriVal = _el(h.abri, "span");
    [h.magot, h.abri].forEach(function (e) { e.setAttribute("role", "img"); e.hidden = true; });
    h.meta = _el(ligne, "span", "cavale-meta cavale-duree");
    const bas = _el(carte, "div", "cavale-bas");
    h.record = _el(bas, "span", "cavale-meta");
    _objectifMonter(bas, h);
    h.quitter = _el(bas, "button", "cavale-bouton", t("hud.quitter"));
    h.quitter.type = "button";
    h.quitter.addEventListener("click", function () { p.actions.quitter(); });
    h.arme = _el(racine, "button", "cavale-changer");
    h.arme.type = "button";
    h.arme.setAttribute("aria-label", t("hud.arme"));
    h.arme.addEventListener("click", function () { p.actions.arme(); });
    h.tirer = _el(racine, "button", "cavale-tirer");
    h.tirer.type = "button";
    h.tirer.setAttribute("aria-label", t("hud.tirer"));
    h.tirerIco = _el(h.tirer, "span", "cavale-tirer-ico");
    h.tirerMun = _el(h.tirer, "span", "cavale-tirer-mun");
    const presser = function (ev) { ev.preventDefault(); ev.stopPropagation(); p.actions.gachette(true); };
    const lacher = function () { p.actions.gachette(false); };
    h.tirer.addEventListener("pointerdown", presser);
    h.tirer.addEventListener("pointerup", lacher);
    h.tirer.addEventListener("pointercancel", lacher);
    h.tirer.addEventListener("pointerleave", lacher);
    h.voiture = _el(racine, "button", "cavale-monter");
    h.voiture.type = "button";
    h.voiture.hidden = true;
    h.voiture.addEventListener("click", function () { p.actions.voiture(); });
    _accelererMonter(p, racine, h, t);
    h.ecran = _el(racine, "div", "cavale-ecran");
    h.viseur = _el(h.ecran, "div", "cavale-viseur");
    h.viseur.setAttribute("aria-hidden", "true");
    _el(h.viseur, "span", "cavale-viseur-x");
    _el(h.viseur, "span", "cavale-viseur-x");
    _volantMonter(p, racine, h);
    h.coup = _el(racine, "div", "cavale-coup");
    h.message = _el(racine, "div", "cavale-message");
    h.message.hidden = true;
    h.fin = _el(racine, "div", "cavale-fin");
    h.fin.hidden = true;
    h.finTitre = _el(h.fin, "div", "cavale-fin-titre");
    h.finBilan = _el(h.fin, "div", "cavale-fin-victimes");
    h.finArgent = _el(h.fin, "div", "cavale-fin-victimes");
    h.finVictimes = _el(h.fin, "div", "cavale-fin-victimes");
    h.finRecord = _el(h.fin, "div", "cavale-fin-record");
    h.finTexte = _el(h.fin, "div", "cavale-fin-texte");
    h.racine = racine;
    h.armeAff = null;
    ctx.hud.appendChild(racine);
    p.hud = h;
    armeMonter(p, ctx);
  }

  function maj(p, t) {
    const h = p.hud;
    if (!h) return;
    const vie = Math.max(0, Math.round(p.vie));
    h.viePlein.style.width = vie + "%";
    h.vieVal.textContent = String(vie);
    h.vie.setAttribute("aria-label", t("hud.vie") + " : " + vie);
    h.racine.classList.toggle("cavale-vie-basse", vie <= 30);
    const n = p.niveau || 0, clignote = performance.now() - (p.monteT || 0) < 3000;
    h.etoile.forEach(function (e, i) {
      e.classList.toggle("cavale-etoile-pleine", i < n);
      e.classList.toggle("cavale-etoile-clignote", i < n && clignote);
      // La dernière étoile se vide tant qu'on est caché, pleine dès qu'on est vu (cavale.js > _retombee).
      const fuite = i === n - 1 && (p.cache || 0) > 0.02;
      e.classList.toggle("cavale-etoile-fuite", fuite);
      if (fuite) e.style.setProperty("--cavale-reste", Math.round((1 - p.cache) * 100) + "%");
    });
    h.etoiles.setAttribute("aria-label", t("hud.recherche") + " : " + n + " / 5");
    const nv = p.victimes ? p.victimes.passants + p.victimes.policiers : 0;
    h.victimesVal.textContent = String(nv);
    h.victimes.setAttribute("aria-label", t("hud.victimes", { n: nv }));
    h.victimes.title = h.victimes.getAttribute("aria-label");
    const c = p.conduite, m = c ? null : p.munitions[p.arme];
    h.armeNom.textContent = c ? t("hud.voiture") : t("hud." + p.arme);
    h.munitions.textContent = c ? Math.round(Math.abs(c.vitesse) * 3.6) + " km/h" :
      m ? m.chargeur + " / " + m.reserve : "∞";
    h.munitions.classList.toggle("cavale-vide", !!m && m.chargeur === 0 && m.reserve === 0);
    h.racine.classList.toggle("cavale-au-volant", !!c);
    const v = c ? null : p.prenable;
    h.voiture.hidden = !(c || v) || !!p.fin;
    h.voiture.textContent = t(c ? "hud.descendre" : "hud.monter");
    h.viseur.hidden = !!c || !!p.fin;
    h.volant.hidden = !c || !!p.fin;
    h.gaz.hidden = !c || !!p.fin;
    if (h.gaz.hidden && p.accelere) h.gazLacher();
    h.tirer.hidden = h.arme.hidden = !!c;
    h.tirerMun.textContent = m ? String(m.chargeur) : "";
    h.tirerMun.hidden = !m;
    if (h.armeAff !== p.arme) {
      h.armeAff = p.arme;
      h.tirerIco.textContent = "";
      h.tirerIco.appendChild(_icone(p.arme, "cavale-ico"));
      h.arme.textContent = t("hud." + p.arme);
    }
    // Durée de la cavale : elle ne court, et ne se montre, que recherché.
    h.meta.textContent = n ? _duree(p.cavaleS) : "";
    h.meta.title = n ? t("hud.cavale", { d: h.meta.textContent }) : "";
    _records(h, p.records || {}, t);
    _objectif(p, h, t);
    h.tirer.disabled = !!p.fin;
  }

  // Objectif, sur la ligne des records (qu'il remplace au téléphone, css) : deux petites lignes, jamais plus hautes que
  // Quitter.
  function _objectifMonter(bas, h) {
    h.objectif = _el(bas, "div", "cavale-objectif");
    h.objectif.setAttribute("role", "img");
    h.objectif.hidden = true;
    h.obj = [0, 1].map(function () {
      const l = _el(h.objectif, "div", "cavale-obj"), o = { ligne: l, icoNom: null, genre: null };
      o.ico = _el(l, "span", "cavale-obj-ico");
      o.nom = _el(l, "span", "cavale-obj-nom");
      o.fleche = _el(l, "span", "cavale-obj-fleche");
      o.fleche.appendChild(_icone("fleche", "cavale-ico"));
      o.info = _el(l, "span", "cavale-obj-info");
      return o;
    });
  }

  // Un seul objectif : son nom, puis flèche, distance et chrono. Deux (planque et colis proposé) : une ligne chacun.
  function _objectif(p, h, t) {
    const B = window.KtaAddons.cavaleButin, a = p.fin || !p.ctx ? null : B.affichage(p, p.ctx), l = a ? a.lignes : [];
    const porte = a ? a.porte : 0, abri = a ? a.abri : 0;
    h.magot.hidden = !porte;
    h.magotVal.textContent = String(porte);
    h.magot.title = t("hud.magot", { n: porte });
    h.magot.setAttribute("aria-label", h.magot.title);
    h.abri.hidden = !abri;
    h.abriVal.textContent = String(abri);
    h.abri.title = t("hud.abri", { n: abri });
    h.abri.setAttribute("aria-label", h.abri.title);
    h.racine.classList.toggle("cavale-porte", porte > 0);
    h.racine.classList.toggle("cavale-a-objectif", l.length > 0);
    h.objectif.classList.toggle("cavale-objectif-double", l.length > 1);
    h.objectif.hidden = !l.length;
    if (!l.length) { h.obj.forEach(function (o) { o.genre = null; }); return; }
    const info = function (o) {
      const d = window.formatDistance(o.m, 0);
      return d + (o.genre === "livraison" ? " · " + _duree(o.s) : o.genre === "colis" ? " · +" + o.prime :
        o.k > 1 ? " · × " + facteur(o.k) : "");
    };
    const nom = function (o) { return o.nom || t("hud.sansNom"); };
    const rangs = l.length > 1 ? l.map(function (o) { return { ico: o, nom: o, suite: o }; }) :
      [{ ico: l[0], nom: l[0], suite: null }, { ico: null, nom: null, suite: l[0] }];
    rangs.forEach(function (r, i) {
      const o = h.obj[i], ico = r.ico ? OBJECTIFS[r.ico.genre] : null;
      if (o.icoNom !== ico) {
        o.icoNom = ico;
        o.ico.innerHTML = ico && typeof window.ktaIcone === "function" ? window.ktaIcone(ico) : "";
      }
      o.ico.hidden = !ico;
      o.nom.textContent = r.nom ? nom(r.nom) : "";
      o.nom.hidden = !r.nom;
      o.genre = r.suite ? r.suite.genre : null;
      o.fleche.hidden = o.info.hidden = !r.suite;
      o.info.textContent = r.suite ? info(r.suite) : "";
      o.info.classList.toggle("cavale-obj-urgent", !!r.suite && r.suite.genre === "livraison" && r.suite.s <= URGENT_S);
    });
    const clair = l.map(function (o) { return t("hud." + o.genre) + " : " + nom(o) + ", " + info(o); }).join(" · ");
    h.objectif.title = clair;
    h.objectif.setAttribute("aria-label", clair);
    fleches(p, p.ctx);
  }

  // Flèches de l'objectif tournées vers le prochain point du chemin (haut = devant), à chaque image de l'add-on.
  function fleches(p, ctx) {
    const h = p.hud;
    if (!h || h.objectif.hidden) return;
    h.obj.forEach(function (o) {
      const a = o.genre ? window.KtaAddons.cavaleButin.angle(p, ctx, o.genre) : null;
      if (a !== null) o.fleche.style.transform = "rotate(" + Math.round(a) + "deg)";
    });
  }

  // Records : coupe, « 2:14 · 3 », étoile, « · 7 », viseur, seulement ceux qui existent ; le texte entier en title et
  // aria-label ; refait seulement quand ils changent. Pas encore de record : la ligne ne garde que Quitter.
  function _records(h, r, t) {
    const l = [];
    if (r.recherche) l.push([_duree(r.recherche), null, _duree(r.recherche)]);
    if (r.niveau) l.push([String(r.niveau), "star", t("hud.etoilesN", { n: r.niveau })]);
    if (r.abri) l.push([String(r.abri), "magot", t("rec.abriN", { n: r.abri })]);
    if (r.victimes) l.push([String(r.victimes), "crosshair", t("hud.recordVictimes", { n: r.victimes })]);
    const cle = l.map(function (x) { return x[0]; }).join("/");
    if (h.recordCle === cle) return;
    h.recordCle = cle;
    h.record.textContent = "";
    h.record.removeAttribute("title");
    h.record.removeAttribute("aria-label");
    if (!l.length) return;
    const clair = t("hud.record", { r: l.map(function (x) { return x[2]; }).join(" · ") });
    h.record.title = clair;
    h.record.setAttribute("aria-label", clair);
    h.record.setAttribute("role", "img");
    _icoApp(h.record, "trophy", "cavale-record-ico cavale-record-coupe");
    l.forEach(function (x, i) {
      // Espaces insécables : en tête d'un morceau de texte d'une boîte flex, une espace ordinaire disparaît.
      h.record.appendChild(document.createTextNode((i ? "\u00a0·\u00a0" : "") + x[0]));
      if (x[1] === "magot") _el(h.record, "span", "cavale-record-ico").appendChild(_icone("magot", "cavale-ico"));
      else if (x[1]) _icoApp(h.record, x[1], "cavale-record-ico");
    });
  }

  function message(p, txt, ms) {
    const h = p.hud;
    if (!h) return;
    h.message.textContent = txt;
    h.message.hidden = false;
    clearTimeout(p.messageMinuterie);
    p.messageMinuterie = setTimeout(function () { if (p.hud) p.hud.message.hidden = true; }, ms);
  }

  // Repère « touché » au centre de l'écran (le viseur s'ouvre en croix), bref.
  function touche(p) {
    const h = p.hud;
    if (!h) return;
    h.viseur.classList.remove("cavale-viseur-touche");
    void h.viseur.offsetWidth;
    h.viseur.classList.add("cavale-viseur-touche");
    h.toucheT = performance.now();
    clearTimeout(p.toucheMinuterie);
    p.toucheMinuterie = setTimeout(function () {
      if (p.hud) p.hud.viseur.classList.remove("cavale-viseur-touche");
    }, TOUCHE_MS);
  }

  // Joystick-volant (au volant) : zone du pouce gauche ; l'anneau vient sous le doigt, le bouton suit (haut =
  // accélérer, bas = freiner puis reculer, côtés = tourner). Écrit p.volantJoy ; relâché = 0.
  function _volantMonter(p, racine, h) {
    const zone = _el(racine, "div", "cavale-volant"), anneau = _el(zone, "div", "cavale-volant-anneau");
    const bouton = _el(anneau, "div", "cavale-volant-bouton");
    zone.hidden = true;
    let id = null, cx = 0, cy = 0;
    const lacher = function () {
      id = null;
      p.volantJoy = { x: 0, y: 0 };
      anneau.classList.remove("cavale-volant-actif");
      anneau.style.left = ""; anneau.style.top = "";
      bouton.style.transform = "";
    };
    zone.addEventListener("pointerdown", function (ev) {
      if (id !== null) return;
      ev.preventDefault();
      ev.stopPropagation();
      id = ev.pointerId;
      const r = zone.getBoundingClientRect();
      cx = ev.clientX; cy = ev.clientY;
      anneau.style.left = (cx - r.left) + "px"; anneau.style.top = (cy - r.top) + "px";
      anneau.classList.add("cavale-volant-actif");
      try { zone.setPointerCapture(id); } catch (e) { /* capture refusée : le suivi reste sur la zone */ }
    });
    zone.addEventListener("pointermove", function (ev) {
      if (ev.pointerId !== id) return;
      let dx = ev.clientX - cx, dy = ev.clientY - cy;
      const l = Math.hypot(dx, dy);
      if (l > VOLANT_PX) { dx *= VOLANT_PX / l; dy *= VOLANT_PX / l; }
      bouton.style.transform = "translate(" + dx + "px, " + dy + "px)";
      p.volantJoy = { x: dx / VOLANT_PX, y: dy / VOLANT_PX };
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (type) {
      zone.addEventListener(type, function (ev) { if (ev.pointerId === id) lacher(); });
    });
    h.volant = zone;
    h.volantLacher = lacher;
    p.volantJoy = { x: 0, y: 0 };
  }

  // Accélérer (au volant, montré au doigt seulement, css) : tenu = plein gaz, relâché = pied levé. Suivi par
  // identifiant de pointeur et capturé : un autre doigt (joystick-volant, Descendre) ne le relâche pas, glisser hors du
  // rond non plus.
  function _accelererMonter(p, racine, h, t) {
    const b = _el(racine, "button", "cavale-accelerer");
    b.type = "button";
    b.hidden = true;
    b.setAttribute("aria-label", t("hud.accelerer"));
    b.title = t("hud.accelerer");
    _icoApp(b, "gauge", "cavale-accelerer-ico");
    let id = null;
    const lacher = function () {
      id = null;
      p.accelere = false;
      b.classList.remove("cavale-accelerer-actif");
    };
    b.addEventListener("pointerdown", function (ev) {
      if (id !== null) return;
      ev.preventDefault();
      ev.stopPropagation();
      id = ev.pointerId;
      p.accelere = true;
      b.classList.add("cavale-accelerer-actif");
      try { b.setPointerCapture(id); } catch (e) { /* capture refusée : le lâcher arrive quand même sur le bouton */ }
    });
    ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (type) {
      b.addEventListener(type, function (ev) { if (ev.pointerId === id) lacher(); });
    });
    b.addEventListener("contextmenu", function (ev) { ev.preventDefault(); });
    h.gaz = b;
    h.gazLacher = lacher;
    p.accelere = false;
  }

  // Touché : bord rouge du côté d'où vient le tir (angle en degrés : 0 devant = en haut, 90 à droite, 180 derrière).
  function coup(p, angle) {
    const h = p.hud, a = (Number.isFinite(angle) ? angle : 0) * Math.PI / 180;
    if (!h) return;
    h.coup.style.setProperty("--cavale-tir-x", Math.round(-Math.sin(a) * COUP_PX) + "px");
    h.coup.style.setProperty("--cavale-tir-y", Math.round(Math.cos(a) * COUP_PX) + "px");
    h.coup.classList.remove("cavale-coup-actif");
    void h.coup.offsetWidth;
    h.coup.classList.add("cavale-coup-actif");
    clearTimeout(p.coupMinuterie);
    p.coupMinuterie = setTimeout(function () { if (p.hud) p.hud.coup.classList.remove("cavale-coup-actif"); }, COUP_MS);
  }

  // Carte de fin de partie (à terre, arrêté) : o = { titre, bilan (durée et cran), argent, victimes, record, battu,
  // texte } ; null : retirée.
  function fin(p, o) {
    const h = p.hud;
    if (!h) return;
    h.fin.hidden = !o;
    if (!o) return;
    h.message.hidden = true;
    h.finTitre.textContent = o.titre;
    h.finBilan.textContent = o.bilan;
    h.finArgent.textContent = o.argent;
    h.finVictimes.textContent = o.victimes;
    h.finRecord.textContent = o.record;
    h.finRecord.classList.toggle("cavale-fin-battu", !!o.battu);
    h.finTexte.textContent = o.texte;
  }

  // ── Arme en main ────────────────────────────────────────────────────────────────────────────────────

  // Couleurs cuites : lumière fixe (ambiante + diffuse) selon la normale de chaque sommet.
  function _cuire(T, geo) {
    const n = geo.attributes.normal, c = geo.attributes.color, L = new T.Vector3().fromArray(LUMIERE.dir).normalize();
    const v = new T.Vector3();
    for (let k = 0; k < n.count; k++) {
      v.fromBufferAttribute(n, k);
      const d = LUMIERE.ambiant + LUMIERE.diffus * Math.max(0, v.dot(L));
      c.setXYZ(k, Math.min(1, c.getX(k) * d), Math.min(1, c.getY(k) * d), Math.min(1, c.getZ(k) * d));
    }
    return geo;
  }

  function _formes(T, nom) {
    const C = window.KtaAddonsCommun.corps, B = function (l, h, pr) { return new T.BoxGeometry(l, h, pr); };
    const K = COULEURS, mx = function (x, y, z, rx, ry, rz) { return C.mx(T, x, y, z, rx, ry, rz); };
    const cyl = function (r, l) { return new T.CylinderGeometry(r, r, l, 8); };
    const P = function (geo, couleur, x, y, z, rx, ry, rz) { return [geo, couleur, mx(x, y, z, rx, ry, rz)]; };
    const manche = Math.PI / 2.6;
    if (nom === "poing") {
      return { bouche: [0, 0, -0.1], pieces: [
        P(B(0.07, 0.07, 0.09), K.peau, -0.17, 0, -0.05),
        P(B(0.07, 0.07, 0.09), K.peau, 0, 0, -0.05),
        P(cyl(0.035, 0.3), K.manche, -0.2, -0.08, 0.1, manche),
        P(cyl(0.035, 0.3), K.manche, 0.03, -0.08, 0.1, manche)] };
    }
    if (nom === "pistolet") {
      return { bouche: [0, 0.02, -0.19], pieces: [
        P(B(0.03, 0.035, 0.16), K.metal, 0, 0.02, -0.1),
        P(B(0.028, 0.07, 0.035), K.garde, 0, -0.025, -0.04, 0.25),
        P(B(0.06, 0.06, 0.08), K.peau, 0, -0.03, -0.02),
        P(cyl(0.035, 0.3), K.manche, 0.02, -0.1, 0.12, manche)] };
    }
    return { bouche: [0, 0.01, -0.58], pieces: [
      P(cyl(0.012, 0.55), K.metal, 0, 0.01, -0.3, Math.PI / 2),
      P(cyl(0.011, 0.4), K.metal, 0, -0.012, -0.24, Math.PI / 2),
      P(B(0.04, 0.035, 0.12), K.bois, 0, -0.012, -0.26),
      P(B(0.045, 0.05, 0.12), K.garde, 0, -0.005, -0.02),
      P(B(0.04, 0.07, 0.2), K.bois, 0, -0.04, 0.12, -0.2),
      P(B(0.05, 0.04, 0.07), K.peau, -0.01, -0.04, -0.26),
      P(B(0.05, 0.055, 0.07), K.peau, 0.01, -0.05, 0.02)] };
  }

  function armeMonter(p, ctx, neuf) {
    if (!neuf) _libererArme(p);
    const T = ctx.THREE, f = _formes(T, p.arme), C = window.KtaAddonsCommun.corps;
    const geo = _cuire(T, C.fusion(T, f.pieces));
    // 🩸 `transparent` même opaque : three.js dessine les transparents (eau, zones, ombres de contact) après les opaques,
    // et sans profondeur écrite ils se peindraient par-dessus la main.
    const dessus = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false };
    const mat = new T.MeshBasicMaterial(Object.assign({ vertexColors: true }, dessus));
    const matE = new T.MeshBasicMaterial(Object.assign({ color: COULEURS.eclair, transparent: true, opacity: 0.85,
      blending: T.AdditiveBlending, side: T.DoubleSide }, dessus));
    const g = new T.Group(), corps = new T.Mesh(geo, mat), eclair = new T.Mesh(new T.CircleGeometry(0.04, 10), matE);
    eclair.position.fromArray(f.bouche);
    eclair.visible = false;
    corps.renderOrder = 1000; eclair.renderOrder = 1001;
    corps.frustumCulled = eclair.frustumCulled = false;
    g.add(corps, eclair);
    g.position.set(ARME.x, ARME.y, ARME.z);
    g.scale.setScalar(ARME.echelle);
    ctx.camera.add(g);
    p.armeVue = { groupe: g, corps: corps, eclair: eclair, mats: [mat, matE], geos: [geo, eclair.geometry],
      recul: 0, phase: 0, avant: ctx.pos, eclairT: 0, nom: p.arme };
  }

  function armeImage(p, ctx, dt) {
    const a = p.armeVue;
    if (!a) return;
    const pos = ctx.pos, d = a.avant ? Math.hypot(pos.x - a.avant.x, pos.y - a.avant.y) / ctx.sc : 0;
    a.avant = pos;
    a.phase += d * ARME.rythme;
    a.recul = Math.max(0, a.recul - dt * 1000 / ARME.reculMs);
    const amp = d > 0.001 ? ARME.balance : 0, poing = a.nom === "poing";
    a.groupe.position.set(ARME.x + Math.sin(a.phase) * amp, ARME.y + Math.abs(Math.cos(a.phase)) * amp * 0.7,
      ARME.z + (poing ? -a.recul * 0.12 : a.recul * ARME.recul));
    a.groupe.rotation.set(poing ? 0 : a.recul * ARME.releve, 0.05, 0);
    a.groupe.visible = !p.fin && !p.conduite;
    if (a.eclair.visible && performance.now() - a.eclairT > ARME.eclairMs) a.eclair.visible = false;
  }

  function armeTir(p) {
    const a = p.armeVue;
    if (!a) return;
    a.recul = 1;
    if (a.nom !== "poing") {
      a.eclair.visible = true;
      a.eclair.rotation.z = Math.random() * Math.PI;
      a.eclairT = performance.now();
    }
    const h = p.hud;
    if (h) { h.tirer.classList.remove("cavale-recul"); void h.tirer.offsetWidth; h.tirer.classList.add("cavale-recul"); }
  }

  function _libererArme(p) {
    const a = p.armeVue;
    if (!a) return;
    if (a.groupe.parent) a.groupe.parent.remove(a.groupe);
    a.geos.forEach(function (g) { g.dispose(); });
    a.mats.forEach(function (m) { m.dispose(); });
    p.armeVue = null;
  }

  function liberer(p, contexteMort) {
    if (!contexteMort) _libererArme(p); else p.armeVue = null;
    clearTimeout(p.messageMinuterie);
    clearTimeout(p.coupMinuterie);
    clearTimeout(p.toucheMinuterie);
    if (p.hud && p.hud.racine.parentNode) p.hud.racine.parentNode.removeChild(p.hud.racine);
    p.hud = null;
  }

  function etat(p) {
    const h = p.hud, a = p.armeVue;
    return { hud: !!h && !!h.racine.parentNode,
      etoiles: h ? h.etoile.filter(function (e) { return e.classList.contains("cavale-etoile-pleine"); }).length : 0,
      etoilesSvg: h ? h.etoiles.querySelectorAll("svg.kta-ico-star").length : 0,
      reste: h ? h.etoile.map(function (e) {
        return e.classList.contains("cavale-etoile-fuite") ? parseInt(e.style.getPropertyValue("--cavale-reste"), 10) :
          e.classList.contains("cavale-etoile-pleine") ? 100 : 0;
      }) : null,
      coup: h && h.coup.classList.contains("cavale-coup-actif") ? [
        parseInt(h.coup.style.getPropertyValue("--cavale-tir-x"), 10),
        parseInt(h.coup.style.getPropertyValue("--cavale-tir-y"), 10)] : null,
      clignote: h ? h.etoile.some(function (e) { return e.classList.contains("cavale-etoile-clignote"); }) : false,
      vie: h ? h.vieVal.textContent : null, arme: h ? h.armeNom.textContent : null,
      munitions: h ? h.munitions.textContent : null, fin: h ? !h.fin.hidden : false,
      finTitre: h && !h.fin.hidden ? h.finTitre.textContent : null,
      finVictimes: h && !h.fin.hidden ? h.finVictimes.textContent : null,
      finBilan: h && !h.fin.hidden ? h.finBilan.textContent : null,
      finRecord: h && !h.fin.hidden ? h.finRecord.textContent : null, duree: h ? h.meta.textContent : null,
      finArgent: h && !h.fin.hidden ? h.finArgent.textContent : null,
      finTexte: h && !h.fin.hidden ? h.finTexte.textContent : null,
      message: h && !h.message.hidden ? h.message.textContent : null,
      magot: h && !h.magot.hidden ? h.magotVal.textContent : null,
      abri: h && !h.abri.hidden ? h.abriVal.textContent : null,
      objectif: h && !h.objectif.hidden ? h.obj.map(function (o) {
        return { nom: o.nom.hidden ? null : o.nom.textContent, info: o.info.hidden ? null : o.info.textContent,
          genre: o.genre, fleche: o.genre ? o.fleche.style.transform : null };
      }) : null, objectifTitre: h && !h.objectif.hidden ? h.objectif.title : null,
      victimes: h ? h.victimesVal.textContent : null, victimesSvg: h ? h.victimes.querySelectorAll("svg").length : 0,
      record: h ? h.record.textContent : null, recordTitre: h ? h.record.title : null,
      viseur: !!h && !h.viseur.hidden, touche: !!h && h.viseur.classList.contains("cavale-viseur-touche"),
      voiture: h && !h.voiture.hidden ? h.voiture.textContent : null, volant: !!h && !h.volant.hidden,
      accelerer: !!h && !h.gaz.hidden && h.gaz.getClientRects().length > 0, accelere: !!p.accelere,
      tirer: !!h && !h.tirer.hidden,
      armeSurCamera: !!a && !!a.groupe.parent && a.groupe.parent.isCamera === true,
      armeDevant: !!a && a.mats[0].transparent && !a.mats[0].depthTest };
  }

  window.KtaAddons = window.KtaAddons || {};
  window.KtaAddons.cavaleVue = { monter: monter, maj: maj, message: message, coup: coup, touche: touche, fin: fin,
    fleches: fleches, facteur: facteur, liberer: liberer,
    etat: etat, armeMonter: armeMonter, armeImage: armeImage, armeTir: armeTir };
})();
