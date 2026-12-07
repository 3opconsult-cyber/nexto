# Maquettes jouables de validation, par profil (demande de Romain, 7/12/2026)
Propriétaire : session « PING · Design 2 · maquettes jouables » et elle seule. Aucune autre session ne fabrique ces fichiers (pas de doublon). Transmis par la session Admin le 7/12.
But (Romain) : garder la même navigation de validation des écrans que sur le projet Flow, pour comprendre la navigation et la suite logique, profil par profil : Client (particulier), Prestataire, Admin.

## La demande de Romain, mot pour mot
Je veux les maquettes jouables complètes de ce projet : une maquette par profil d'utilisateur (liste d'abord les profils du projet, puis fais-en une pour chacun, une à la fois).

CE QUE JE VEUX VOIR, POUR CHAQUE PROFIL
Une seule page, un seul fichier HTML, qui montre tout le parcours du profil de bout en bout :

1. À gauche, un téléphone dessiné. Tout se joue dedans :
   - en haut : le titre de l'écran, une flèche retour, la cloche des notifications ;
   - au milieu : l'écran, qui défile si besoin ;
   - en bas : les onglets du profil (pictogramme + libellé), l'onglet actif en couleur ;
   - des volets qui montent du bas pour les détails et les choix, avec une croix pour fermer.

2. À droite du téléphone (en dessous sur petit écran), la navigation de la maquette : la liste de TOUTES les pages du profil, dans l'ordre du parcours. Une carte par page : une pastille de couleur numérotée, le nom de la page, une ligne qui dit ce qu'on y fait. Je touche une carte, la page s'ouvre dans le téléphone. La carte de la page affichée est mise en avant.

3. Tout est vraiment jouable : chaque bouton mène quelque part ou ouvre un volet, les choix changent l'écran, les parcours en étapes affichent « Étape n sur N ». Aucun bouton sans effet.

CONTENU
Toutes les pages du profil, sans en retirer aucune : pars de l'app et des maquettes qui existent déjà dans ce projet. Garde les couleurs, le logo et les mots du projet. Les chiffres inventés portent l'étiquette « Exemple ». N'invente aucun prix. Ne reformule pas mes phrases.

CONTRÔLES AVANT DE ME LA MONTRER
À 360, 390 et 430 px de large : aucun texte ni bouton qui déborde ou est coupé, polices de 13 px ou plus, zones à toucher de 44 px ou plus, aucune erreur, parcours complet joué par vrais clics. Donne-moi les chiffres.

CE QUE TU ME RENDS
Pour chaque profil : un lien jouable, le fichier rangé dans le dossier des maquettes du projet, la liste de ce qui a été retiré ou changé par rapport à l'existant, et ce qui n'est pas vérifié. Aucun code d'app avant mon « go ».

## Ce qui existe déjà (inventaire du 7/12, à réutiliser, ne rien refaire en double)
| Existant | Chemin | À savoir |
|---|---|---|
| Maquette de référence v11 (Site public, Client, Prestataire, Admin) | `docs/maquette/maquette-ping-v11.html` = `public/maquette.html` (identiques), en ligne sur `/maquette` | Référence du gardien de fidélité et des `CONTRAT-MAQUETTE*.md`. NE PAS la modifier ni la remplacer. |
| Propositions carte, fiche, chat, litige | `docs/maquette/maquette-annonce-v12/v13/v14.html` | Non validées par Romain |
| Prototype 44 écrans | `public/app.html` (`/demo`), `public/client.html` | Données fictives, à ne pas casser |
| Parcours | `public/parcours-navigable.html`, `public/demo-parcours.html`, `public/maquette-inscription-telephone.html` | Anciens |
| Admin réel | `public/admin.html` + `src/app/admin/*` ; audit du 27/11 : `AUDIT-ADMIN-2026-11-27.md` (branche `claude/hub-acces-direct`, non fusionnée) | 17 sections `s_*` |
| App réelle | `src/app/**` (client : `/map`, `/agenda`, `/messages`, `/client/*`, `/mission/*` ; prestataire : `/pro/*`, `/missions`) | Source des pages et des mots |
| Index | `MAQUETTES.md`, `docs/maquette/README.md` | Une ligne par nouveau fichier |
Aucune maquette existante n'a la forme demandée (téléphone + liste numérotée de toutes les pages).

## Règles pour ne créer ni conflit ni doublon
- Fichiers NOUVEAUX seulement, un par profil : `docs/maquette/jouable-client.html`, `jouable-prestataire.html`, `jouable-admin.html`, copiés à l'identique dans `public/` pour le lien jouable (`/maquette-jouable-client`, etc., avec la réécriture dans `next.config`).
- La v11 reste la référence des contrats tant que Romain n'a pas dit « go » sur une maquette jouable.
- Aucun fichier de `src/` modifié. Une ligne dans `MAQUETTES.md` et dans `docs/maquette/README.md` par fichier livré.
- Date de l'app prise comme référence écrite dans chaque maquette (les sessions Client et Prestataire modifient les écrans en ce moment).
- Ordre : Client, puis Prestataire, puis Admin ; une à la fois, livrée et montrée avant de commencer la suivante.
