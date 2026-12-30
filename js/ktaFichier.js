/*!
 * MyKTAMap (c) 2026 Flavien VIDAL (alias KARMA)
 * https://myktamap.fr — Licence CC BY-NC-SA 4.0
 * Usage commercial interdit sans accord ecrit prealable. Voir LICENSE.
 */
// ktaFichier.js — enregistrer un fichier fabriqué par l'app : feuille de partage sur iPhone / iPad, sinon
// téléchargement. Seul endroit de l'app qui pose un lien `download` sur un Blob.
// Expose : window.ktaEstIos() · window.ktaEnregistrerFichier(blob, nom, surOk) ·
//   window.ktaEnregistrerFichiers([{ blob, nom }], surOk) (plusieurs fichiers : une seule feuille de partage) ·
//   window.ktaCelluleCsv(v) (cellule d'un tableau « ; », texte qui commence comme une formule neutralisé).
// ⚠️ contrat : `surOk` part quand le fichier est parti (partagé, ou lien cliqué), jamais si la feuille de partage est
//   fermée sans choix. iPhone / iPad : le lien `download` d'un Blob est capricieux (PWA posée sur l'écran d'accueil :
//   rien, ou un onglet sans retour) ; la feuille de partage donne « Enregistrer dans Fichiers ». Ailleurs : lien
//   `download` ; navigateur sans attribut `download` : nouvel onglet.
// 🩸 navigator.share exige une activation (un geste récent). Un export qui attend (ZIP, PDF, canvas) l'a perdue :
//   au lieu d'un refus muet, une petite fenêtre « Fichier prêt » propose le bouton Enregistrer, dont le toucher
//   donne le geste. Sans ktaFenetre (page d'administration), repli sur le lien.
// Chargé par index.html (avant utils.js) et confadmin.html. Garde-fou : scripts/check-telechargement.js ;
// checkup : scripts/smoke/checkup-telechargements.js ; doc : docs/architecture/exports.md § Enregistrer un fichier.

(function () {
  "use strict";

  const REVOQUE_LIEN_MS = 10000;     // téléchargement lancé : le navigateur a lu l'URL bien avant
  const REVOQUE_ONGLET_MS = 60000;   // onglet ouvert : il lit encore l'URL après le retour de window.open

  window.ktaEstIos = function () {
    try {
      const ua = navigator.userAgent || "";
      return /iPad|iPhone|iPod/.test(ua) ||
             (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    } catch (e) { return false; }
  };

  function _t(cle, vars, repli) {
    const v = window.I18n && typeof window.I18n.t === "function" ? window.I18n.t(cle, vars) : null;
    return v && v !== cle ? v : repli;
  }

  function _lien(blob, nom) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    if ("download" in a) {
      a.href = url; a.download = nom; a.style.display = "none";
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, REVOQUE_LIEN_MS);
      return true;
    }
    window.open(url, "_blank", "noopener");
    setTimeout(function () { URL.revokeObjectURL(url); }, REVOQUE_ONGLET_MS);
    return false;
  }

  function _liens(liste, ok) {
    let tous = true;
    liste.forEach(function (f) { if (!_lien(f.blob, f.nom)) tous = false; });
    if (tous) ok();
  }

  function _fichiers(liste) {
    try {
      return liste.map(function (f) { return new File([f.blob], f.nom, { type: f.blob.type }); });
    } catch (e) { return null; }
  }

  function _partageable(fichiers) {
    try {
      return window.ktaEstIos() && !!fichiers && typeof navigator.share === "function" &&
             typeof navigator.canShare === "function" && navigator.canShare({ files: fichiers });
    } catch (e) { return false; }
  }

  // 🩸 Rien d'asynchrone entre le toucher du bouton et navigator.share.
  function _proposer(liste, fichiers, ok) {
    if (typeof window.ktaFenetre !== "function") { _liens(liste, ok); return; }
    const corps = document.createElement("div");
    corps.className = "kta-fichier-pret";
    corps.style.cssText = "display:flex;flex-direction:column;gap:10px;";
    const texte = document.createElement("p");
    texte.style.cssText = "margin:0;color:var(--kta-texte-2);overflow-wrap:anywhere;";
    texte.textContent = liste.length === 1
      ? _t("fichier.pret.un", { nom: liste[0].nom }, "« " + liste[0].nom + " » est prêt.")
      : _t("fichier.pret.plusieurs", { n: liste.length }, liste.length + " fichiers sont prêts.");
    const bouton = document.createElement("button");
    bouton.type = "button";
    bouton.className = "kta-btn kta-btn-primary";
    bouton.style.minHeight = "44px";   // seul bouton de la fenêtre, touché au téléphone
    bouton.setAttribute("data-kta-fichier-enregistrer", "1");
    bouton.innerHTML = (typeof window.ktaIcone === "function" ? window.ktaIcone("arrow-up-from-line") + " " : "");
    bouton.appendChild(document.createTextNode(_t("fichier.pret.enregistrer", null, "Enregistrer")));
    corps.appendChild(texte);
    corps.appendChild(bouton);
    const fen = window.ktaFenetre({
      id: "kta-fichier-pret", titre: _t("fichier.pret.titre", null, "Fichier prêt"), icone: "arrow-up-from-line",
      largeur: 380, corps: corps, zIndex: "sous-modale", label: "ktaFichier"
    });
    bouton.addEventListener("click", function () {
      navigator.share({ files: fichiers }).then(function () { fen.close("code"); ok(); }).catch(function (err) {
        if (err && err.name === "AbortError") return;   // feuille fermée : la fenêtre reste, on peut réessayer
        console.warn("[Fichier] partage impossible, téléchargement :", err);
        fen.close("code");
        _liens(liste, ok);
      });
    });
  }

  window.ktaEnregistrerFichiers = function (liste, surOk) {
    const ok = function () { if (typeof surOk === "function") surOk(); };
    liste = (liste || []).filter(function (f) { return f && f.blob && f.nom; });
    if (!liste.length) return;
    const fichiers = _fichiers(liste);
    if (!_partageable(fichiers)) { _liens(liste, ok); return; }
    const donnees = { files: fichiers };
    if (liste.length === 1) donnees.title = liste[0].nom;
    navigator.share(donnees).then(ok).catch(function (err) {
      if (err && err.name === "AbortError") return;   // feuille fermée par l'utilisateur
      // Geste perdu (export qui a attendu) : navigator.share refuse en NotAllowedError, sans rien afficher.
      if (err && err.name === "NotAllowedError") { _proposer(liste, fichiers, ok); return; }
      console.warn("[Fichier] partage impossible, téléchargement :", err);
      _liens(liste, ok);
    });
  };

  // 🔒 « = », « + », « - », « @ », tabulation ou retour en tête = formule pour un tableur : une apostrophe la rend au
  // texte. Un nombre, même négatif, reste un nombre. Cellule entre guillemets si elle porte « ; », guillemet ou retour.
  window.ktaCelluleCsv = function (v) {
    if (v === null || v === undefined) return "";
    let s = String(v);
    if (typeof v !== "number" && /^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = "'" + s;
    return /[;"\n\r]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  };

  window.ktaEnregistrerFichier = function (blob, nom, surOk) {
    window.ktaEnregistrerFichiers([{ blob: blob, nom: nom }], surOk);
  };
})();
