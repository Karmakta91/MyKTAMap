# =====================================================================
# 🚀 merge-main.ps1 — passer Karma_dev sur main, sans oublier une marche
# =====================================================================
# À EXÉCUTER PAR KARMA. Claude ne peut pas : `.claude/hooks/guard-git.js`
# lui interdit en dur tout push vers `main` sur le repo community.
#
# Ce que ce script fait POUR toi (et refuse de sauter) :
#   1. l'arbre de travail est propre ;
#   2. tu n'es pas sur `Chig_Dev` (branche collaborateur, intouchable) ;
#   3. les TROIS sources de version disent la même chose — un `CACHE_NAME`
#      oublié, et la mise à jour n'atteint jamais personne ;
#   4. la suite complète des garde-fous est verte ;
#      4bis. la porte qualité SonarQube est OK sur le nouveau code
#      (`sonar-scan.ps1` ; serveur éteint = dérogation tapée, jamais en silence) ;
#   5. `main` est à jour vis-à-vis du dépôt distant (sinon le merge diverge), et la CI GitHub du commit
#      à merger est VERTE (branche poussée telle quelle ; protection de branche payante en dépôt privé) ;
#   6. il te montre ce qui va partir, puis attend une confirmation TAPÉE ;
#   7. il ÉCRIT le relevé de release (marches, dérogations et leur motif) dans le
#      message du merge et du tag : `git show vX.Y.Z` le relit, rien à recopier.
#
# 🩸 CE QU'IL NE PEUT PAS VÉRIFIER, et qu'il te DEMANDE donc explicitement :
# les marches 2 à 4 de `docs/RELEASE_GATE.md` — smoke test sur dev, checkup
# ciblé, test sur dev. Aucun script n'exécute l'app dans un navigateur ; c'est
# exactement le trou que la porte de release existe pour combler. Chaque « N »
# exige un motif (motif · risque · rattrapage), écrit au relevé comme
# dérogation accordée par KARMA. 🔒 Le relevé part sur le dépôt PUBLIC :
# `check-noms-reels.js` le relit avant le merge.
#
# Usage :
#   powershell -ExecutionPolicy Bypass -File scripts\release\merge-main.ps1
#   ... -SkipGuards   → saute la suite de garde-fous (déjà tournée à l'instant)
#   ... -DryRun       → montre tout, ne touche à rien
#   ... -DataDeroge "<motif>" → ligne `Data-deroge:` ajoutée au message du merge, quand la branche apporte un
#       changement de data/ déjà dérogé (relevé fictif) : le hook commit-msg refuserait sinon le merge. Motif
#       écrit par KARMA seul, 5 caractères minimum.
# =====================================================================
[CmdletBinding()]
param(
  [switch]$SkipGuards,
  [switch]$DryRun,
  [string]$DataDeroge
)

$ErrorActionPreference = "Stop"

function Titre($t) { Write-Host ""; Write-Host "── $t " -ForegroundColor Cyan }
function Ok($t)    { Write-Host "  [OK] $t" -ForegroundColor Green }
function Ko($t)    { Write-Host "  [KO] $t" -ForegroundColor Red }
function Info($t)  { Write-Host "  $t" -ForegroundColor Gray }
function Stop-Net($t) { Write-Host ""; Write-Host "⛔ $t" -ForegroundColor Red; Write-Host ""; exit 1 }

# Copies locales de data/ mises à l'abri pendant le merge (étape 5) : chemin du dépôt → fichier hors du dépôt.
$abrisFaits = @{}
function Mettre-A-L-Abri($liste) {
  foreach ($f in $liste) {
    $tmp = Join-Path $env:TEMP ("mkm-abri-" + [guid]::NewGuid().ToString("N") + ".json")
    Copy-Item $f $tmp -Force
    $abrisFaits[$f] = $tmp
    git update-index --no-skip-worktree $f
    git restore --source=HEAD --worktree $f
    if ($LASTEXITCODE -ne 0) { Write-Host "  ⚠️ $f : version suivie non remise (copie gardée dans $tmp)" -ForegroundColor Yellow }
  }
}
function Rendre-Abris {
  foreach ($f in @($abrisFaits.Keys)) {
    Copy-Item $abrisFaits[$f] $f -Force
    git update-index --skip-worktree $f
    Remove-Item $abrisFaits[$f] -ErrorAction SilentlyContinue
    Write-Host "  [OK] $f rendu (copie locale et drapeau skip-worktree)" -ForegroundColor Green
  }
  $abrisFaits.Clear()
}

# Relevé de release : chaque marche y laisse sa ligne, une dérogation y porte le motif tapé par KARMA.
$aujourdhui = Get-Date -Format "dd/MM/yyyy"
$derogations = 0
function Demander-Motif($quoi) {
  Write-Host "    Motif · risque accepté · rattrapage, en une ligne." -ForegroundColor Gray
  Write-Host "    Rien de réel (réseau, lieu, plan) : le relevé part sur le dépôt public." -ForegroundColor Gray
  $m = ("" + (Read-Host "    Dérogation « $quoi »")).Trim()
  if (-not $m) { Stop-Net "Pas de motif, pas de dérogation : merge annulé." }
  $script:derogations++
  return "dérogée — $m — accordée par KARMA le $aujourdhui"
}
# O = franchie ; N = dérogation (motif obligatoire) ; autre réponse = arrêt.
function Demander-Marche($quoi, $question) {
  $r = ("" + (Read-Host "  $question (O/N)")).Trim().ToUpper()
  if ($r -eq "O" -or $r -eq "OUI") { return "OK" }
  if ($r -eq "N" -or $r -eq "NON") { return (Demander-Motif $quoi) }
  Stop-Net "Réponse attendue : O ou N. Merge annulé."
}

# Toujours travailler depuis la racine du dépôt, quel que soit le dossier courant.
$racine = (git rev-parse --show-toplevel 2>$null)
if (-not $racine) { Stop-Net "Pas dans un dépôt Git." }
Set-Location $racine

Write-Host ""
Write-Host "🚀 MyKTAMap — mise sur main" -ForegroundColor Yellow
if ($DryRun) { Write-Host "   (DRY RUN — rien ne sera modifié)" -ForegroundColor Yellow }

# ───────── 1. la branche ─────────
Titre "1. Branche"
$branche = (git rev-parse --abbrev-ref HEAD).Trim()
Info "branche courante : $branche"
if ($branche -eq "Chig_Dev") {
  Stop-Net "Chig_Dev est la branche d'un collaborateur — on n'y touche pas."
}
if ($branche -eq "main") {
  Stop-Net "Tu es déjà sur main. Ce script part d'une branche de travail."
}
Ok "branche de travail valide"

# ───────── 2. arbre propre ─────────
# 🩸 27/09/2026 (KARMA : « je peux pas merge main car il me dit que j'ai pas
# commité index.json — normal, je ne veux plus que data/ soit livré chez nous »)
# — `data/` EST UNE EXCEPTION, et c'est la règle du dépôt qui le dit.
#
# `data/` reçoit des relevés RÉELS de terrain et ne part jamais sur le dépôt
# public (cf `.githooks/commit-msg` + `scripts/check-data-hors-git.js`, qui
# REFUSENT tout fichier `data/` indexé). Le piège : `data/index.json` est, lui,
# SUIVI par Git — il porte le relevé fictif de démonstration. Dès que KARMA
# ouvre un vrai plan, ce fichier diverge localement… et l'arbre n'est donc
# JAMAIS propre. Ce contrôle bloquait ainsi toute release, pour la seule raison
# que la règle de confidentialité du dépôt était respectée.
#
# On distingue donc deux choses que le message d'erreur confondait :
#   • du MOTEUR non commité (js/, css/, index.html, sw.js, docs, scripts…)
#     → bloquant, c'est le sens de ce garde-fou : on ne merge pas un travail
#       à moitié enregistré ;
#   • `data/` qui diverge → NORMAL, et même souhaitable. Rien n'en sera
#     commité (le hook s'en assure) et le merge ne touche pas ces fichiers :
#     `main` gardera sa version publique du fichier.
# On le signale quand même, pour que ce ne soit jamais une surprise silencieuse.
Titre "2. Arbre de travail"
$saleTout  = @(git status --porcelain)
$saleData  = @($saleTout | Where-Object { $_ -match '^..\s+"?data/' })
$saleMoteur = @($saleTout | Where-Object { $_ -notmatch '^..\s+"?data/' })
if ($saleMoteur.Count -gt 0) {
  Write-Host ($saleMoteur -join "`n")
  Stop-Net "Des fichiers ne sont ni commités ni ignorés. Commite ou remise avant de merger."
}
if ($saleData.Count -gt 0) {
  Info ("arbre propre hors data/ — " + $saleData.Count + " fichier(s) data/ divergent localement :")
  Write-Host ($saleData -join "`n")
  Info "NORMAL : data/ ne part jamais sur le dépôt (règle CLAUDE.md), le merge n'y touche pas."
} else {
  Ok "arbre propre"
}

# ───────── 3. les trois sources de version ─────────
# 🔒 Marche 1 de la porte, volet JAMAIS dérogeable : si les trois divergent,
# le service worker ressert l'ancien cache et la mise à jour n'arrive JAMAIS
# chez l'utilisateur — sans le moindre message d'erreur.
Titre "3. Cohérence des versions"
$vJson = (node -e "process.stdout.write(require('./version.json').version)")
$swTxt = Get-Content "sw.js" -Raw
$cpTxt = Get-Content "js/copyright.js" -Raw
$mSw = [regex]::Match($swTxt, 'CACHE_NAME\s*=\s*"myktamap-cache-(v[0-9.]+)"')
$mCp = [regex]::Match($cpTxt, 'build:\s*"(v[0-9.]+)"')
$vSw = if ($mSw.Success) { $mSw.Groups[1].Value } else { "?" }
$vCp = if ($mCp.Success) { $mCp.Groups[1].Value } else { "?" }
Info "version.json      : $vJson"
Info "sw.js CACHE_NAME  : $vSw"
Info "copyright.js build: $vCp"
if (($vJson -ne $vSw) -or ($vJson -ne $vCp)) {
  Stop-Net "Les trois sources divergent. Un CACHE_NAME oublié = mise à jour jamais livrée."
}
Ok "les trois disent $vJson"

# ───────── 4. garde-fous ─────────
# 🩸 NE PAS APPELER `bash` TOUT COURT. Sur Windows, `bash` résout vers
# `C:\Windows\system32\bash.exe` — le lanceur WSL, qui sur cette machine n'a
# AUCUNE distribution installée. Le hook ne tournait donc jamais : il rendait
# 1 avec dix lignes de message Microsoft, et le script s'arrêtait en annonçant
# « 0 assertion en échec » — un message absurde, symptôme du vrai problème.
# On localise Git Bash à partir de git lui-même, et on REFUSE de continuer si
# on ne le trouve pas plutôt que de laisser passer un contrôle non exécuté.
function Trouver-GitBash {
  $g = (Get-Command git -ErrorAction SilentlyContinue)
  $pistes = @()
  if ($g) { $pistes += (Join-Path (Split-Path (Split-Path $g.Source)) "bin\bash.exe") }
  $pistes += "C:\Program Files\Git\bin\bash.exe"
  $pistes += "C:\Program Files (x86)\Git\bin\bash.exe"
  $pistes += "$env:LOCALAPPDATA\Programs\Git\bin\bash.exe"
  foreach ($p in $pistes) { if ($p -and (Test-Path $p)) { return $p } }
  return $null
}

Titre "4. Garde-fous"
$m1 = "sautés (-SkipGuards : passés à la main juste avant)"
if ($SkipGuards) {
  Info "sautés (-SkipGuards)"
} else {
  $gitBash = Trouver-GitBash
  if (-not $gitBash) {
    Stop-Net "Git Bash introuvable — impossible de lancer les garde-fous. Relance avec -SkipGuards UNIQUEMENT si tu viens de les passer à la main."
  }
  Info "exécution de .githooks/pre-commit ..."
  # 🩸 Sortie envoyée dans un FICHIER, pas capturée : en PS 5.1, `2>&1` sur un
  # exécutable natif emballe chaque ligne dans un ErrorRecord et fausse le
  # comptage — et un tableau d'objets stringifié colle les lignes bout à bout,
  # donc `(?m)^✅` ne matche plus rien. Un fichier, lu ligne par ligne, ne ment pas.
  $tmp = Join-Path $env:TEMP ("mkm-guards-" + [guid]::NewGuid().ToString("N") + ".log")
  & $gitBash ".githooks/pre-commit" > $tmp 2>&1
  $code = $LASTEXITCODE
  $lignes = @(Get-Content $tmp -Encoding UTF8 -ErrorAction SilentlyContinue)
  Remove-Item $tmp -ErrorAction SilentlyContinue
  $verts  = @($lignes | Where-Object { $_ -match "^✅" }).Count
  $rouges = @($lignes | Where-Object { $_ -match "^❌" }).Count
  if ($rouges -gt 0) {
    $lignes | Where-Object { $_ -match "^❌" } | ForEach-Object { Ko $_ }
    Stop-Net "$rouges assertion(s) en échec. On ne merge pas sur main avec du rouge."
  }
  # 🩸 Zéro vert AVEC un code non nul = le hook n'a pas tourné du tout (bash
  # absent, droits, chemin). Le dire, plutôt que d'annoncer « 0 échec » et de
  # laisser croire à un contrôle passé.
  if ($code -ne 0 -and $verts -eq 0) {
    $lignes | Select-Object -First 5 | ForEach-Object { Info $_ }
    Stop-Net "Les garde-fous n'ont pas pu s'exécuter (code $code, aucune assertion lue). Ce n'est PAS un succès."
  }
  if ($code -ne 0) {
    Stop-Net "La suite pre-commit sort en erreur (code $code) malgré $verts assertions vertes."
  }
  Ok "$verts assertions vertes, 0 rouge"
  $m1 = "$verts assertions vertes, 0 rouge"
}

# ───────── 4bis. analyse SonarQube ─────────
# Marche 1ter de la porte : le serveur tourne en local (Docker), la CI GitHub
# ne le joint pas — c'est donc ici qu'il est consulté. Porte en échec = refus.
# Serveur éteint ou jeton absent = l'analyse n'a pas eu lieu : ce n'est PAS un
# succès, KARMA décide en tapant DEROGE (à consigner dans le relevé de release).
Titre "4bis. Analyse SonarQube"
& powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $racine "scripts\release\sonar-scan.ps1")
$codeSonar = $LASTEXITCODE
$m1ter = "porte qualité OK sur le nouveau code"
if ($codeSonar -eq 2) {
  Stop-Net "Porte qualité SonarQube en échec sur le nouveau code. On corrige avant de merger."
}
if ($codeSonar -ne 0) {
  $rep = Read-Host "  Analyse Sonar impossible. Continuer sans ? (tape DEROGE, puis consigne-le dans le relevé)"
  if ($rep -ne "DEROGE") { Stop-Net "Merge annulé : relance Sonar puis ce script." }
  $m1ter = "analyse impossible, " + (Demander-Motif "Sonar")
}

# ───────── 5. le distant ─────────
Titre "5. Dépôt distant"
$env:GIT_TERMINAL_PROMPT = "0"   # jamais d'invite d'identifiant bloquante (session SSH depuis le téléphone)
git fetch origin --quiet
$retard = (git rev-list --count "main..origin/main" 2>$null)
if ($retard -and [int]$retard -gt 0) {
  Stop-Net "main local est en retard de $retard commit(s) sur origin/main. Fais d'abord : git checkout main ; git pull ; git checkout $branche"
}

# 🩸 data/ caché par skip-worktree (l'index RÉEL de KARMA, invisible à git status) qui DIFFÈRE entre main et la
# branche (le relevé fictif a changé) : git checkout main refuse d'écraser la copie locale, et le merge
# ré-embarque un changement de data/ que le hook commit-msg refuse sans ligne Data-deroge. Le script met la
# copie locale à l'abri hors du dépôt, remet la version suivie le temps du merge, puis la rend avec son drapeau
# (Rendre-Abris, sur tous les chemins qui suivent le passage sur main). ⚠️ Les arguments '--' sont entre
# guillemets : Windows PowerShell avale un -- nu passé à un exécutable.
$abris = @()
$cachesData = @(git ls-files -v '--' data | Where-Object { $_ -match '^S ' } | ForEach-Object { $_.Substring(2) })
foreach ($f in $cachesData) {
  git diff --quiet main $branche '--' $f
  if ($LASTEXITCODE -ne 0) { $abris += $f }
}
if ($abris.Count -gt 0) {
  Info ("data/ caché (skip-worktree) et différent sur main : " + ($abris -join ", "))
  Info "  → mis à l'abri hors du dépôt pendant le merge, rendu tel quel ensuite (rien n'en est commité)."
  if (-not $DataDeroge) {
    Stop-Net ("La branche change " + ($abris -join ", ") + " (relevé fictif) : le merge doit porter ta dérogation. " +
      "Relance avec -DataDeroge `"<motif>`".")
  }
}
Ok "main local est à jour"

# CI GitHub du commit à merger (audit CI/CD du 08/10/2026, Q2/W3 option b : la protection de branche est payante
# sur un dépôt privé). On ne merge que ce que la CI a testé ET trouvé vert : la branche doit être poussée telle
# quelle, et porter la marque verte de la CI — refs/ci/verte/<branche>, posée par le job « Marquer le commit vert »
# de ci.yml, la MÊME que lit le déploiement automatique du VPS. Lue par git ls-remote : aucun jeton, rien du coffre
# d'identifiants Windows (inaccessible dans une session SSH ouverte depuis le téléphone, 09/10/2026).
# Marque illisible (réseau) = dérogation tapée, consignée dans le relevé.
function Echec-Ci($t) { if ($DryRun) { Ko $t } else { Stop-Net $t } }
$sha = (git rev-parse HEAD).Trim()
$court = $sha.Substring(0, 7)
$mCi = "non vérifiée (dry run)"
$distantSha = (git rev-parse --verify --quiet "origin/$branche")   # --quiet : rien sur stderr (Stop le prendrait pour une erreur)
if (-not $distantSha -or $distantSha.Trim() -ne $sha) {
  Echec-Ci "$branche locale ≠ origin/$branche : pousse d'abord, la CI doit avoir testé exactement ce commit ($court)."
} else {
  $lsr = @(git ls-remote origin "refs/ci/verte/$branche" 2>$null)
  $lisible = ($LASTEXITCODE -eq 0)
  $vert = if ($lsr.Count) { ($lsr[0] -split "`t")[0].Trim() } else { "" }
  if ($vert -eq $sha) {
    Ok "CI GitHub verte pour $court (marque refs/ci/verte/$branche)"
    $mCi = "verte (refs/ci/verte/$branche)"
  }
  elseif ($lisible) {
    $quoi = if ($vert) { "la marque verte est sur $($vert.Substring(0, 7))" } else { "aucune marque verte" }
    Echec-Ci "$court pas (encore) marqué vert par la CI ($quoi) : CI en cours ou rouge — voir l'onglet Actions, puis relance."
  } else {
    Ko "Marque de la CI illisible (GitHub injoignable, ou accès Git au dépôt refusé)."
    if (-not $DryRun) {
      $rep = Read-Host "  Merger sans avoir vu la CI verte ? (tape DEROGE, puis consigne-le dans le relevé)"
      if ($rep -cne "DEROGE") { Stop-Net "Merge annulé : CI non vérifiée." }
      $mCi = "marque illisible, " + (Demander-Motif "CI GitHub")
    }
  }
}

# ───────── 6. ce qui va partir ─────────
Titre "6. Ce qui va être mergé"
$nb = (git rev-list --count "main..$branche").Trim()
Info "$nb commit(s) de $branche vers main"
Write-Host ""
git log --oneline "main..$branche" | Select-Object -First 15 | ForEach-Object { Write-Host "     $_" -ForegroundColor DarkGray }
if ([int]$nb -gt 15) { Write-Host "     ... et $([int]$nb - 15) de plus" -ForegroundColor DarkGray }

# ───────── 7. la porte de release, ce que le script NE PEUT PAS voir ─────────
Titre "7. Porte de release (docs/RELEASE_GATE.md)"
Write-Host ""
Write-Host "  Aucun script n'exécute l'app dans un navigateur : ces marches, toi seul les confirmes." -ForegroundColor Yellow
Write-Host "  N = dérogation, avec son motif ; tout part dans le relevé du merge et du tag." -ForegroundColor Yellow
Write-Host ""
$m2 = Demander-Marche "smoke 13 points" "Marche 2 — smoke test 13 points fait sur dev.myktamap.fr, cache vidé ?"
$m3 = Demander-Marche "checkup ciblé" "Marche 3 — checkup ciblé des modules touchés par cette release fait ?"
if ($m3 -eq "OK") {
  $quoi = ("" + (Read-Host "    Quels modules ? (ex. Légende, tags)")).Trim()
  if ($quoi) { $m3 = "OK — $quoi" }
}
$m4 = Demander-Marche "test sur dev" "Marche 4 — testé par toi sur dev, en usage réel, après le dernier commit ?"

$releve = @(
  "RELEASE GATE — $vJson ($aujourdhui), commit $court",
  "M1 garde-fous : $m1",
  "M1ter Sonar : $m1ter",
  "CI GitHub : $mCi",
  "M2 smoke 13 pts sur dev : $m2",
  "M3 checkup ciblé : $m3",
  "M4 test sur dev par KARMA : $m4"
)
Write-Host ""
$releve | ForEach-Object { Write-Host "     $_" -ForegroundColor DarkGray }

# 🔒 Le relevé devient le message du merge et du tag, publics : même contrôle que le hook commit-msg.
# Fichiers en UTF-8 sans BOM (un BOM finirait en tête du message Git).
$utf8 = New-Object System.Text.UTF8Encoding $false
$msgMerge = Join-Path $env:TEMP ("mkm-merge-" + [guid]::NewGuid().ToString("N") + ".txt")
$msgTag   = Join-Path $env:TEMP ("mkm-tag-" + [guid]::NewGuid().ToString("N") + ".txt")
$ligneData = ""
if ($DataDeroge) {
  if ($DataDeroge.Trim().Length -lt 5) { Stop-Net "-DataDeroge : motif de 5 caractères minimum." }
  $ligneData = "`nData-deroge: " + $DataDeroge.Trim() + "`n"
}
[System.IO.File]::WriteAllText($msgMerge, ("Merge branch '$branche' ($vJson)`n`n" + ($releve -join "`n") + "`n" + $ligneData), $utf8)
[System.IO.File]::WriteAllText($msgTag, ("MyKTAMap $vJson`n`n" + ($releve -join "`n") + "`n"), $utf8)
& node scripts/check-noms-reels.js --message $msgMerge
if ($LASTEXITCODE -ne 0) {
  Remove-Item $msgMerge, $msgTag -ErrorAction SilentlyContinue
  Stop-Net "Le relevé contient un nom réel : reformule le motif, puis relance."
}
Ok "relevé écrit ($derogations dérogation(s))"

# ───────── 8. le merge ─────────
Titre "8. Merge et publication"
if ($DryRun) {
  Info "DRY RUN — commandes qui seraient exécutées :"
  Info "  git checkout main"
  Info "  git merge --no-ff $branche -F <relevé ci-dessus>"
  Info "  git tag -a $vJson -F <relevé ci-dessus>"
  Info "  git push origin main --follow-tags"
  Info "  git checkout $branche"
  Write-Host ""
  Remove-Item $msgMerge, $msgTag -ErrorAction SilentlyContinue
  Write-Host "✅ DRY RUN terminé — rien n'a été modifié." -ForegroundColor Green
  exit 0
}

$confirm = Read-Host "  Dernier appel : merger $branche ($nb commits, $vJson) sur main ? (tape MERGE)"
if ($confirm -ne "MERGE") { Remove-Item $msgMerge, $msgTag -ErrorAction SilentlyContinue; Stop-Net "Merge annulé." }

# 🩸 À partir d'ici on modifie l'état du dépôt. Chaque étape est vérifiée :
# un échec au milieu laisserait KARMA sur main sans qu'il s'en aperçoive.
Mettre-A-L-Abri $abris
git checkout main
if ($LASTEXITCODE -ne 0) { Rendre-Abris; Stop-Net "Impossible de passer sur main." }

git merge --no-ff $branche -F $msgMerge
if ($LASTEXITCODE -ne 0) {
  git merge --abort
  git checkout $branche
  Rendre-Abris
  Stop-Net "Merge en conflit — annulé, tu es de retour sur $branche."
}
Ok "merge effectué"

# Un tag existant n'est pas une erreur : on le signale et on continue.
$dejaTag = (git tag --list $vJson)
if ($dejaTag) {
  Info "tag $vJson déjà présent — conservé tel quel"
} else {
  git tag -a $vJson -F $msgTag
  Ok "tag $vJson posé"
}

Remove-Item $msgMerge, $msgTag -ErrorAction SilentlyContinue
git push origin main --follow-tags
if ($LASTEXITCODE -ne 0) {
  git checkout $branche
  Rendre-Abris
  Stop-Net "Publication refusée. Le merge local est fait ; règle le problème puis relance la publication à la main."
}
Ok "main publié"

git checkout $branche
Ok "retour sur $branche"
Rendre-Abris

Write-Host ""
Write-Host "🎉 $vJson est sur main." -ForegroundColor Green
Write-Host ""
Write-Host "   Le déploiement PROD est automatique : dès que la CI de main est verte, le VPS le prend" -ForegroundColor Yellow
Write-Host "   dans les 5 minutes (auto-deploy.sh ; pause possible par le menu 0 du VPS)." -ForegroundColor Yellow
Write-Host "   Ensuite : ouvrir /killsw.html une fois, et vérifier la version en pied de page." -ForegroundColor Yellow
Write-Host "   Ce qui tourne vraiment, dev et prod : scripts\release\etat-sites.ps1" -ForegroundColor Yellow
Write-Host "   Relevé de la porte : git show $vJson" -ForegroundColor Yellow
if ($derogations -gt 0) {
  Write-Host "   $derogations dérogation(s) : un rattrapage à faire = une entrée de docs/BACKLOG.md." -ForegroundColor Yellow
}
Write-Host ""
