/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */

// addons/cavale/js/conduite.js — le joueur de Cavale au volant : monter, descendre, physique (élan, frein, virage),
// chocs et état de la voiture, passants renversés, tableau de bord accroché à la caméra, champ de vue, moteur.
// Expose window.KtaAddons.cavaleConduite = { REGLES, monter, descendre, image, choc, reprise, liberer, etat }.
// La physique est calculée ici et la voiture placée image par image par ctx.placer (la vue refuse le pas bloqué :
// mur, pilier = choc). La caisse (3,2 × 1,4 m) est jugée par la règle du pas de la vue sur trois lignes (centre et
// deux coins du pare-chocs, ctx.bloque) ; un passage interdit aux voitures devant (voitures.js > interditPour :
// chatière, passage bas, eau profonde, galerie de jonction) arrête la voiture sans choc.
// ⚠️ contrat : toutes les valeurs de conduite dans REGLES ci-dessous (vitesse max ≈ 70 km/h, décision produit). Le
// tableau de bord est dessiné PAR-DESSUS la scène (sans test de profondeur, couleurs cuites), comme l'arme en main,
// dans la bande du bas : taille et place refaites à chaque image depuis le fov et l'aspect de la caméra (TABLEAU) ;
// la caméra n'est jamais déplacée : seul son champ de vue s'élargit avec la vitesse, rendu à la descente et au retrait.
// 🩸 Reprise du contexte WebGL : reprise(p, ctx) refait le tableau de bord sans rien libérer (objets morts) et relit le
// champ de vue de la caméra neuve.

(function () {
  "use strict";

  const REGLES = {
    // Vitesse max (m/s) : 19,4 ≈ 70 km/h ; accélération qui décroît en approchant : accel × (1 − (v / max)²).
    vMax: 19.4, accel: 5.2, frein: 9, roue: 1.8, vArriere: 4, accelArriere: 2.5,
    // Direction : empattement (m), braquage max (rad), réduit à `braquageVite` × à pleine vitesse ; volant qui suit la
    // commande à `volantV` / s et revient au centre à `retourV` / s.
    empattement: 2.5, braquage: 0.55, braquageVite: 0.45, volantV: 3.2, retourV: 4,
    // Virage serré : vitesse visée × (1 − virage × |volant|) ; au-dessus, ralentit de `virageFrein` m/s².
    virage: 0.45, virageFrein: 5,
    // Chocs (m/s) : sous `chocLeger` un frottement sans suite ; au-delà de `chocGros` un palier d'état (vitesse max
    // × etatV : il faut une autre voiture quand elle est poussive) ; la voiture repart de × `rebond` en arrière.
    chocLeger: 1.5, chocGros: 5, rebond: 0.25, etatV: [1, 0.8, 0.6, 0.42, 0.28],
    // Règle du pas : lignes des coins à `flancM` m de l'axe, à `avantM` m du centre ; passage interdit cherché
    // `sondeM` m (+ 0,25 s de route) devant le pare-chocs, toutes les `sondeMs` ms.
    flancM: 0.32, avantM: 1.2, sondeM: 1.2, sondeMs: 120, sondeGardeM: 1.5,
    // Champ de vue : + `fovPlus` degrés à la vitesse max (réglable, décision prise dans le lot).
    fovPlus: 9,
    // Renverser : un personnage à `renverserR` m de la caisse (cercles), voiture à plus de `renverserV` m/s.
    renverserV: 1.5, renverserR: 0.35, cercleR: 0.72,
    descendreM: [1.7, 2.3],
    // Moteur (son continu) : grave et sourd, ralenti presque muet. Régime (Hz) = hz[0] + hz[1] × vitesse relative
    // (+ hzGaz pied au plancher) ; force = force[0] + force[1] × vitesse relative (+ forceGaz) ; passe-bas à
    // filtre[0] + filtre[1] × régime Hz, sans résonance ; la pédale est lissée (`gazLisseS`) et le régime glisse
    // (`glisseS`) : ni à-coup ni sifflement quand on lâche ou reprend l'accélérateur.
    moteur: { hz: [32, 48], hzGaz: 3, force: [0.012, 0.07], forceGaz: 0.012, filtre: [160, 1.5], glisseS: 0.35,
      gazLisseS: 0.4 }
  };
  // Tableau de bord, en unités de dessin (origine au milieu du bas de l'écran, y vers le haut) : planche sur toute la
  // largeur, volant au milieu dont on ne voit que le haut, compteur vu à travers le volant, 4 voyants dans un boîtier
  // posé sur la planche, à droite (au-dessus du bouton Descendre). ⚠️ contrat : la taille et la place sont recalculées à chaque image depuis le cadrage réel de la caméra
  // (fov, aspect, champ élargi par la vitesse compris) : le cœur (coeurL × coeurH) tient dans `bande` de la hauteur et
  // `largeur` de la largeur de l'écran, posé à `d` m devant l'œil. Il reste sous le joystick-volant et la boussole.
  const TABLEAU = { d: 0.5, bande: 0.25, largeur: 0.9, coeurL: 0.8, coeurH: 0.25, planche: 0.19,
    volant: { y: 0.02, z: 0.06, r: 0.17, incline: -0.35 }, compteur: { y: 0.115, r: 0.055 },
    etat: { x: 0.22, y: 0.215, pas: 0.05, l: 0.04, h: 0.03 } };
  const COULEURS = { planche: 0x23252b, haut: 0x30333a, volant: 0x15161a, cadran: 0xe8e2cc, aiguille: 0xd23a2a,
    eteint: 0x3a3c42, ok: 0x3fb05a, moyen: 0xe2b33a, mauvais: 0xe2652a, ruine: 0xd8322a };

  function _V() { return window.KtaAddons.cavaleVoitures; }
  function _C() { return window.KtaAddonsCommun; }
  function _capDeg(a) { return ((a * 180 / Math.PI + 90) % 360 + 360) % 360; }
  function _vMaxEff(c) { return REGLES.vMax * REGLES.etatV[c.v.degats || 0]; }

  // ── Monter, descendre ───────────────────────────────────────────────────────────────────────────────

  // Monter dans `v` (prenable) : le joueur passe à la place du conducteur (saut de la prise), ou la voiture vient à
  // lui s'il n'y a pas de place. → { vol, civile, lieu } (vol : première prise de cette voiture) ou null.
  function monter(p, ctx, v) {
    if (!v || p.conduite || p.fin) return null;
    const civile = v.etat === "route" || v.etat === "choc";
    const capDeg = _capDeg(v.cap || 0);
    if (!ctx.placer(v.x, v.y, capDeg, { saut: true })) {
      if (!ctx.placer(ctx.pos.x, ctx.pos.y, capDeg)) return null;
      v.x = ctx.pos.x; v.y = ctx.pos.y;
    }
    const vol = !v.volee;
    v.volee = true;
    // Prise à la police : elle n'en est plus une (quotas, circulation), gyrophare éteint jusqu'au garage.
    if (v.police) { v.police = false; v.exPolice = true; _V().eteindre(v); }
    v.etat = "joueur"; v.vitesse = 0; v.decal = 0;
    v.bx = v.x; v.by = v.y;
    p.conduite = { v: v, vitesse: 0, volant: 0, fov0: ctx.camera.fov, sondeT: 0, barrage: null, chocs: 0,
      vMaxVue: 0, renverses: 0 };
    _V().placer(ctx, v);
    _tableau(p, ctx);
    if (_C().son.continu("moteur", _recetteMoteur(p))) _C().son.regler("moteur", REGLES.moteur.force[0]);
    return { vol: vol, civile: civile, lieu: { x: v.x, y: v.y } };
  }

  // Descendre à côté de la voiture (gauche, droite, derrière, devant : place libre, saut de la prise) ; force : on
  // reste où l'on est (à terre, retrait). → true si descendu.
  function descendre(p, ctx, force) {
    const c = p.conduite;
    if (!c) return false;
    const v = c.v, a = v.cap || 0, u = { x: Math.cos(a), y: Math.sin(a) }, sc = ctx.sc, capDeg = _capDeg(a);
    let ok = !!force;
    const cotes = [[u.y, -u.x], [-u.y, u.x], [-u.x, -u.y], [u.x, u.y]];
    for (let i = 0; i < cotes.length && !ok; i++) {
      for (let m = REGLES.descendreM[0]; m <= REGLES.descendreM[1] + 1e-6 && !ok; m += 0.3) {
        const k = i >= 2 ? m + 1 : m, x = v.x + cotes[i][0] * k * sc, y = v.y + cotes[i][1] * k * sc;
        ok = _C().reseau.placeOk(ctx, x, y) && ctx.placer(x, y, capDeg, { saut: true });
      }
    }
    if (!ok) return false;
    v.etat = "abandonnee"; v.vitesse = 0;
    v.bx = v.x; v.by = v.y;
    _V().placer(ctx, v);
    _finir(p, ctx);
    return true;
  }

  function _finir(p, ctx) {
    const c = p.conduite;
    if (!c) return;
    if (ctx && ctx.camera && c.fov0) { ctx.camera.fov = c.fov0; ctx.camera.updateProjectionMatrix(); }
    _libererTableau(p);
    if (_C() && _C().son) _C().son.couper("moteur");
    p.moteur = null;
    p.conduite = null;
  }

  // ── Physique ────────────────────────────────────────────────────────────────────────────────────────

  function _commande(p) {
    const k = p.clavier || {}, j = p.volantJoy || { x: 0, y: 0 }, e = p.essai && p.essai.commande;
    if (e) return { gaz: e.gaz || 0, frein: e.frein || 0, volant: e.volant || 0 };
    const jy = Math.abs(j.y) > 0.15 ? -j.y : 0, jx = Math.abs(j.x) > 0.12 ? j.x : 0;
    // Accélérer tenu (vue.js) = plein gaz ; le joystick-volant tiré vers le bas l'emporte (freiner, reculer).
    const bouton = p.accelere && jy >= 0 ? 1 : 0;
    return { gaz: Math.max(k.gaz ? 1 : 0, jy > 0 ? jy : 0, bouton), frein: Math.max(k.frein ? 1 : 0, jy < 0 ? -jy : 0),
      volant: Math.max(-1, Math.min(1, (k.droite ? 1 : 0) - (k.gauche ? 1 : 0) + jx)) };
  }

  // Les trois lignes de la caisse (centre, deux coins du pare-chocs dans le sens de la marche) du pas de (x0, y0, a0)
  // à (x1, y1, a1) passent-elles ? (ctx.bloque, règle de la vue).
  function _caissePasse(ctx, x0, y0, a0, x1, y1, a1, sens) {
    const sc = ctx.sc, R = REGLES;
    for (let s = -1; s <= 1; s += 2) {
      const coin = function (x, y, a) {
        const ux = Math.cos(a), uy = Math.sin(a);
        return [x + (ux * R.avantM * sens - uy * R.flancM * s) * sc,
          y + (uy * R.avantM * sens + ux * R.flancM * s) * sc];
      };
      const c0 = coin(x0, y0, a0), c1 = coin(x1, y1, a1);
      if (Math.hypot(c1[0] - c0[0], c1[1] - c0[1]) > 1e-6 && ctx.bloque(c0[0], c0[1], c1[0], c1[1])) return false;
    }
    return true;
  }

  // Une image de conduite → { renverses: [personnage], choc } (choc : m/s d'un choc contre la paroi, 0 sinon).
  function image(p, ctx, dt, t) {
    const c = p.conduite, R = REGLES, out = { renverses: [], choc: 0 };
    if (!c || dt <= 0) return out;
    const v = c.v, cmd = _commande(p), vmax = _vMaxEff(c);
    // Volant : suit la commande, revient au centre sans commande.
    const vc = cmd.volant, dv = vc - c.volant, lim = (vc === 0 ? R.retourV : R.volantV) * dt;
    c.volant += Math.max(-lim, Math.min(lim, dv));
    let a = 0;
    if (cmd.gaz > 0) {
      a = c.vitesse < -0.1 ? R.frein * cmd.gaz : R.accel * cmd.gaz * Math.max(0, 1 - Math.pow(c.vitesse / vmax, 2));
    }
    else if (cmd.frein > 0) a = c.vitesse > 0.1 ? -R.frein * cmd.frein :
      -R.accelArriere * cmd.frein * Math.max(0, 1 - Math.pow(c.vitesse / R.vArriere, 2));
    else a = -Math.sign(c.vitesse) * Math.min(Math.abs(c.vitesse) / dt, R.roue);
    const vise = vmax * (1 - R.virage * Math.abs(c.volant));
    if (c.vitesse > vise) a = Math.min(a, -R.virageFrein);
    c.vitesse = Math.max(-R.vArriere, Math.min(vmax, c.vitesse + a * dt));
    if (Math.abs(c.vitesse) < 0.02 && !cmd.gaz && !cmd.frein) c.vitesse = 0;
    // Passage interdit devant : la voiture s'arrête au bord (sans choc). 🩸 Une fois arrêtée, la sonde regarde
    // `sondeGardeM` plus loin pour lever le barrage : sinon elle repart au pas, s'arrête, repart (la sonde s'allonge
    // avec la vitesse).
    const sens = c.vitesse >= 0 ? 1 : -1;
    if (t - c.sondeT >= R.sondeMs && Math.abs(c.vitesse) > 0.05) {
      c.sondeT = t;
      const ux = Math.cos(v.cap) * sens, uy = Math.sin(v.cap) * sens, sc = ctx.sc;
      const garde = c.barrage && c.barrage.sens === sens ? R.sondeGardeM : 0;
      const d0 = R.avantM, d1 = R.avantM + 0.4 + R.sondeM + Math.abs(c.vitesse) * 0.25 + garde;
      const raison = _V().interditPour(p, ctx, v.x + ux * d0 * sc, v.y + uy * d0 * sc, v.x + ux * d1 * sc,
        v.y + uy * d1 * sc);
      c.barrage = raison ? { raison: raison, sens: sens } : null;
    }
    if (c.barrage && c.barrage.sens === sens && Math.abs(c.vitesse) > 0) { c.vitesse = 0; c.arretBarrage = true; }
    // Cap : modèle à empattement, braquage réduit avec la vitesse.
    const br = R.braquage * c.volant * (1 - (1 - R.braquageVite) * Math.min(1, Math.abs(c.vitesse) / R.vMax));
    const a1 = v.cap + c.vitesse / R.empattement * Math.tan(br) * dt;
    const pas = c.vitesse * dt * ctx.sc, x1 = v.x + Math.cos(a1) * pas, y1 = v.y + Math.sin(a1) * pas;
    const bouge = Math.abs(pas) > 1e-6 || Math.abs(a1 - v.cap) > 1e-6;
    if (bouge) {
      const passe = _caissePasse(ctx, v.x, v.y, v.cap, x1, y1, a1, sens) &&
        ctx.placer(x1, y1, _capDeg(a1));
      if (passe) { v.x = ctx.pos.x; v.y = ctx.pos.y; v.cap = a1; }
      else if (Math.abs(c.vitesse) > 0.05) { out.choc = Math.abs(c.vitesse); choc(p, out.choc); }
      else c.vitesse = 0;
    }
    v.bx = v.x; v.by = v.y;
    v.vitesse = c.vitesse;
    c.vMaxVue = Math.max(c.vMaxVue, c.vitesse);
    _V().placer(ctx, v);
    // Personnages renversés (cercles de la caisse).
    if (Math.abs(c.vitesse) > R.renverserV) {
      const cs = _V().cercles(v, ctx.sc), lim2 = (R.cercleR + R.renverserR) * ctx.sc;
      (p.pnj || []).forEach(function (o) {
        if (o.mortT) return;
        if (cs.some(function (k) { return Math.hypot(o.x - k.x, o.y - k.y) < lim2; })) out.renverses.push(o);
      });
    }
    const fov = c.fov0 + R.fovPlus * Math.min(1, Math.abs(c.vitesse) / R.vMax);
    if (Math.abs(ctx.camera.fov - fov) > 0.05) { ctx.camera.fov = fov; ctx.camera.updateProjectionMatrix(); }
    _tableauImage(p, ctx);
    if (p.moteur) {
      const M = R.moteur, k = Math.abs(c.vitesse) / R.vMax;
      c.gaz = (c.gaz || 0) + ((cmd.gaz > 0 ? 1 : 0) - (c.gaz || 0)) * Math.min(1, dt / M.gazLisseS);
      p.moteur.regime(M.hz[0] + M.hz[1] * k + M.hzGaz * c.gaz);
      _C().son.regler("moteur", M.force[0] + M.force[1] * k + M.forceGaz * c.gaz);
    }
    return out;
  }

  // Choc de la voiture du joueur (m/s) : rien sous chocLeger, un palier d'état au-delà de chocGros ; rebond.
  function choc(p, force) {
    const c = p.conduite;
    if (!c) return false;
    c.vitesse = -c.vitesse * REGLES.rebond;
    if (force <= REGLES.chocLeger) return false;
    c.chocs++;
    const gros = force > REGLES.chocGros;
    if (gros) c.v.degats = Math.min(REGLES.etatV.length - 1, (c.v.degats || 0) + 1);
    c.chocT = performance.now();
    if (_C() && _C().son) _C().son.jouer("choc", Math.min(1, 0.25 + force / 14));
    return gros;
  }

  // ── Tableau de bord ─────────────────────────────────────────────────────────────────────────────────

  function _cuire(T, geo) {
    const n = geo.attributes.normal, col = geo.attributes.color, L = new T.Vector3(-0.3, 0.85, 0.45).normalize();
    const w = new T.Vector3();
    for (let k = 0; k < n.count; k++) {
      w.fromBufferAttribute(n, k);
      const d = 0.5 + 0.6 * Math.max(0, w.dot(L));
      col.setXYZ(k, Math.min(1, col.getX(k) * d), Math.min(1, col.getY(k) * d), Math.min(1, col.getZ(k) * d));
    }
    return geo;
  }

  function _tableau(p, ctx) {
    const T = ctx.THREE, C = _C().corps, K = COULEURS, TB = TABLEAU;
    // `transparent` même opaque : sinon l'eau et les zones se peignent par-dessus (vue.js > armeMonter).
    const dessus = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false };
    const mat = new T.MeshBasicMaterial(Object.assign({ vertexColors: true }, dessus));
    const B = function (l, h, pr) { return new T.BoxGeometry(l, h, pr); };
    // ⚠️ Sans test de profondeur, l'ordre des pièces fait le dessin (le bord du dessus après la planche). Pas de capot :
    // il cachait la galerie devant.
    const E = TB.etat, CP = TB.compteur, VL = TB.volant, xEtat = E.x + 1.5 * E.pas;
    const planche = _cuire(T, C.fusion(T, [
      [B(20, TB.planche + 0.1, 0.02), K.planche, C.mx(T, 0, (TB.planche - 0.1) / 2, 0)],
      [B(20, 0.012, 0.03), K.haut, C.mx(T, 0, TB.planche + 0.006, 0)],
      [B(CP.r * 2.5, CP.r * 2.4, 0.01), K.haut, C.mx(T, 0, CP.y, 0.01)],
      [B(E.pas * 3 + E.l * 1.6, E.y + E.h - TB.planche + 0.01, 0.03), K.planche,
        C.mx(T, xEtat, (E.y + E.h + TB.planche) / 2, 0.005)],
      [B(E.pas * 3 + E.l * 1.4, E.h * 1.7, 0.01), K.haut, C.mx(T, xEtat, E.y, 0.012)]
    ]));
    const anneau = new T.TorusGeometry(VL.r, 0.014, 5, 24);
    const volant = _cuire(T, C.fusion(T, [
      [anneau, K.volant, C.mx(T, 0, 0, 0)],
      [B(VL.r * 2, 0.022, 0.018), K.volant, C.mx(T, 0, 0, 0)],
      [B(0.022, VL.r, 0.018), K.volant, C.mx(T, 0, -VL.r / 2, 0)],
      [new T.CylinderGeometry(0.03, 0.03, 0.03, 8), K.haut, C.mx(T, 0, 0, 0, Math.PI / 2)]
    ]));
    const g = new T.Group(), mPlanche = new T.Mesh(planche, mat), mVolant = new T.Mesh(volant, mat);
    mVolant.position.set(0, VL.y, VL.z);
    mVolant.rotation.x = VL.incline;
    const cadranG = new T.CircleGeometry(CP.r, 24);
    const mCadran = new T.MeshBasicMaterial(Object.assign({ color: K.cadran }, dessus));
    const cadran = new T.Mesh(cadranG, mCadran);
    cadran.position.set(0, CP.y, 0.02);
    const aigG = new T.PlaneGeometry(CP.r * 0.12, CP.r * 0.9);
    aigG.translate(0, CP.r * 0.42, 0);
    const mAig = new T.MeshBasicMaterial(Object.assign({ color: K.aiguille }, dessus));
    const aiguille = new T.Mesh(aigG, mAig);
    aiguille.position.set(0, CP.y, 0.022);
    // Repère d'état : 4 voyants ; allumés = paliers restants (vert, jaune, orange, rouge), éteints = perdus.
    const voyG = new T.BoxGeometry(E.l, E.h, 0.004), voyants = [], mats = [mat, mCadran, mAig];
    for (let i = 0; i < 4; i++) {
      const m = new T.MeshBasicMaterial(Object.assign({ color: K.eteint }, dessus));
      const b = new T.Mesh(voyG, m);
      b.position.set(E.x + i * E.pas, E.y, 0.02);
      voyants.push(b); mats.push(m);
    }
    [mPlanche, mVolant, cadran, aiguille].concat(voyants).forEach(function (m, i) {
      m.renderOrder = 990 + i; m.frustumCulled = false;
    });
    g.add(mPlanche, mVolant, cadran, aiguille);
    voyants.forEach(function (b) { g.add(b); });
    ctx.camera.add(g);
    p.tableau = { groupe: g, volant: mVolant, aiguille: aiguille, voyants: voyants, cadran: cadran, mats: mats,
      geos: [planche, volant, cadranG, aigG, voyG], degats: -1 };
    if (p.conduite) _voyants(p.tableau, p.conduite);
    _cadrer(p, ctx);
  }

  // Taille et place du tableau depuis le cadrage de la caméra : le cœur tient dans `bande` de la hauteur et `largeur`
  // de la largeur visibles à `d` m, posé au bas de l'écran (unité de dessin → mètres : k).
  function _cadrer(p, ctx) {
    const tb = p.tableau, cam = ctx.camera, TB = TABLEAU;
    if (!tb || !cam) return;
    const aspect = cam.aspect || 1, demiH = TB.d * Math.tan(cam.fov * Math.PI / 360);
    if (tb.fov === cam.fov && tb.aspect === aspect) return;
    tb.fov = cam.fov; tb.aspect = aspect;
    const f = Math.min(TB.bande / TB.coeurH, aspect * TB.largeur / TB.coeurL), k = f * 2 * demiH;
    tb.groupe.position.set(0, -demiH, -TB.d);
    tb.groupe.scale.setScalar(k);
    tb.bande = f * TB.coeurH;
  }

  function _tableauImage(p, ctx) {
    const tb = p.tableau, c = p.conduite;
    if (!tb || !c) return;
    _cadrer(p, ctx);
    tb.volant.rotation.z = -c.volant * 1.6;
    const k = Math.min(1, Math.abs(c.vitesse) / REGLES.vMax);
    tb.aiguille.rotation.z = 2.3 - k * 4.6;
    _voyants(tb, c);
  }

  // Voyants allumés = paliers restants (4 verts, 3 jaunes, 2 orange, 1 rouge). Au dernier palier (voiture poussive)
  // les 4 clignotent en rouge : tous éteints passerait pour un tableau en panne.
  function _voyants(tb, c) {
    const d = c.v.degats || 0, reste = 4 - d;
    if (reste <= 0) {
      const allume = Math.floor(performance.now() / 350) % 2 === 0;
      if (tb.degats !== d || tb.clignote !== allume) {
        tb.voyants.forEach(function (b) { b.material.color.setHex(allume ? COULEURS.ruine : COULEURS.eteint); });
      }
      tb.degats = d; tb.clignote = allume;
      return;
    }
    if (tb.degats === d) return;
    tb.degats = d;
    const couleur = [COULEURS.ruine, COULEURS.ruine, COULEURS.mauvais, COULEURS.moyen, COULEURS.ok];
    tb.voyants.forEach(function (b, i) { b.material.color.setHex(i < reste ? couleur[reste] : COULEURS.eteint); });
  }

  function _libererTableau(p, mort) {
    const tb = p.tableau;
    if (!tb) return;
    if (!mort) {
      if (tb.groupe.parent) tb.groupe.parent.remove(tb.groupe);
      tb.geos.forEach(function (g) { g.dispose(); });
      tb.mats.forEach(function (m) { m.dispose(); });
    }
    p.tableau = null;
  }

  function reprise(p, ctx) {
    if (!p.conduite) return;
    _libererTableau(p, true);
    p.conduite.fov0 = ctx.camera.fov;
    _tableau(p, ctx);
  }

  // ── Son du moteur ───────────────────────────────────────────────────────────────────────────────────

  // Moteur : un triangle (harmoniques impaires qui décroissent vite) doublé d'un sinus à la même hauteur (fondamentale
  // renforcée, sans battement), dans un passe-bas sans résonance ; p.moteur.regime(Hz) suit la vitesse en glissant.
  // 🩸 Pas de dent de scie ni de second oscillateur désaccordé : leurs harmoniques aiguës et leur battement
  // (« wa-wa-wa ») sont ce qui agaçait à la longue.
  function _recetteMoteur(p) {
    return function (ac, sortie) {
      const M = REGLES.moteur, hz = M.hz[0];
      const o1 = ac.createOscillator(), o2 = ac.createOscillator(), g2 = ac.createGain(), f = ac.createBiquadFilter();
      o1.type = "triangle"; o2.type = "sine";
      o1.frequency.value = hz; o2.frequency.value = hz;
      g2.gain.value = 0.6;
      f.type = "lowpass"; f.frequency.value = M.filtre[0] + M.filtre[1] * hz; f.Q.value = 0.5;
      o1.connect(f); o2.connect(g2); g2.connect(f); f.connect(sortie);
      o1.start(); o2.start();
      p.moteur = { regime: function (r) {
        const t = ac.currentTime;
        o1.frequency.setTargetAtTime(r, t, M.glisseS);
        o2.frequency.setTargetAtTime(r, t, M.glisseS);
        f.frequency.setTargetAtTime(M.filtre[0] + M.filtre[1] * r, t, M.glisseS);
      } };
      return { arreter: function () { o1.stop(); o2.stop(); } };
    };
  }

  function liberer(p, ctx, contexteMort) {
    if (!p.conduite) return;
    if (contexteMort) { _libererTableau(p, true); p.conduite = null; p.moteur = null; return; }
    _finir(p, ctx);
  }

  function etat(p, ctx) {
    const c = p.conduite;
    if (!c) return { auVolant: false };
    return { auVolant: true, vitesse: +c.vitesse.toFixed(2), kmh: Math.round(Math.abs(c.vitesse) * 3.6),
      vMax: +_vMaxEff(c).toFixed(2), degats: c.v.degats || 0, chocs: c.chocs, volant: +c.volant.toFixed(2),
      barrage: c.barrage ? c.barrage.raison : null, voiture: c.v.id, cap: +(c.v.cap || 0).toFixed(3),
      tableau: !!p.tableau && !!p.tableau.groupe.parent && p.tableau.groupe.parent.isCamera === true,
      voyants: p.tableau ? 4 - (c.v.degats || 0) : 0, fov: ctx && ctx.camera ? +ctx.camera.fov.toFixed(2) : null,
      fov0: +(c.fov0 || 0).toFixed(2), ecran: _ecran(p, ctx) };
  }

  // Checkup : place à l'écran (fractions de la scène, 0 en haut à gauche) des voyants, du compteur et du haut du
  // volant, et la bande de hauteur prise par le cœur du tableau.
  function _ecran(p, ctx) {
    const tb = p.tableau;
    if (!tb || !ctx || !ctx.camera || !ctx.THREE) return null;
    const T = ctx.THREE, cam = ctx.camera, v = new T.Vector3();
    cam.updateMatrixWorld(true);
    const ou = function (o, dx, dy) {
      v.set(dx || 0, dy || 0, 0);
      o.localToWorld(v);
      v.project(cam);
      return [+((v.x + 1) / 2).toFixed(4), +((1 - v.y) / 2).toFixed(4)];
    };
    return { voyants: tb.voyants.map(function (b) { return ou(b); }),
      voyantTaille: [ou(tb.voyants[0], -TABLEAU.etat.l / 2, 0), ou(tb.voyants[0], TABLEAU.etat.l / 2, 0)],
      compteur: ou(tb.cadran), compteurBord: ou(tb.cadran, TABLEAU.compteur.r, 0),
      volantHaut: ou(tb.groupe, 0, TABLEAU.volant.y + TABLEAU.volant.r), plancheHaut: ou(tb.groupe, 0, TABLEAU.planche),
      volantBord: ou(tb.groupe, TABLEAU.volant.r, TABLEAU.volant.y),
      etatHaut: ou(tb.groupe, TABLEAU.etat.x, TABLEAU.etat.y + TABLEAU.etat.h), bande: +(tb.bande || 0).toFixed(4) };
  }

  window.KtaAddons = window.KtaAddons || {};
  window.KtaAddons.cavaleConduite = { REGLES: REGLES, monter: monter, descendre: descendre, image: image, choc: choc,
    reprise: reprise, liberer: liberer, etat: etat };
})();
