# Maquettes de référence de PING (rangées dans le dépôt le 23/11/2026)
Une maquette qui n'est pas dans le dépôt n'existe pas pour les agents. Celles-ci sont la référence du gardien de fidélité (`.claude/agents/gardien-fidelite.md`) et du contrat `docs/claude/CONTRAT-MAQUETTE.md`.

| Fichier | Rôle | Origine et date |
|---|---|---|
| `maquette-ping-v11.html` | Maquette navigable complète : Site public, Client, Prestataire, Admin ; thème clair et sombre ; onglets Audit et Contrôle qualité | copie exacte de `public/maquette.html` (publiée sur nexto-eta.vercel.app/maquette), version « Process, paiement et validation commande », 18/11/2026 |
| `data.js` | Données de l'onglet Audit : une ligne par élément `[titre, profil, écran, statut, priorité, problème et proposition, preuve en production]` (statuts fait / incomplet / absent) | source de la maquette : `docs/audit-2026-11-07/maquette-artefact/data.js` |
| `../audit-2026-11-07/maquette-artefact/` | Sources de fabrication (`index.html`, `build.sh`) et page publiée sous forme d'artefact (https://claude.ai/artifact/3fLDdSn5c5U17mMEyyS5fU) | 07-19/11/2026 |

Références secondaires (déjà dans le dépôt, ne pas copier) : `public/app.html` (`/demo`, prototype de 44 écrans à données fictives) ; `public/admin.html` (`/admin`) ; vidéos et plaquettes de `public/`.

Lire la maquette : ouvrir `maquette-ping-v11.html` dans un navigateur ; le sélecteur de profil est en haut ; « Aller directement à un écran » liste les écrans. Pour les agents : lire `data.js` (une ligne = un élément à contrôler) puis les écrans dans le HTML.
Règle : toute nouvelle maquette ou version est copiée ici avec sa date avant d'être utilisée comme référence ; l'ancienne reste tant que le contrat la cite.
| `maquette-annonce-v13.html` (+ .png) | Proposition 26/11 : carte à deux repères, résumé et fiche du pro, chat relié à la commande, litige en note (7 écrans). Charte de l'app, améliorations en cadre doré | non validée par Romain ; remplace v12 |
| `maquette-annonce-v12.html` | Première proposition 26/11, charte non conforme | remplacée par v13, gardée |
| `maquette-annonce-v14.html` (+ .png) | Version allégée 26/11 : carte avec PING, résumé, fiche, chat, litige en 2 écrans, facture, reçu | non validée par Romain ; remplace v13 (gardée) |
| `jouable-client.html` | Maquette jouable de validation, profil Client (particulier) : téléphone + liste numérotée des 38 pages, tout se joue par clics. Copie identique : `public/maquette-jouable-client.html` (`/maquette-jouable-client`). Demande et règles : `docs/claude/BRIEF-MAQUETTES-JOUABLES.md` | 7/12/2026, app du 7/12 (commit 9f4c391) ; non validée par Romain ; ne remplace pas la v11 |
| `jouable-prestataire.html` | Maquette jouable de validation, profil Prestataire : 34 pages, de l'inscription à la facture. Copie : `public/maquette-jouable-prestataire.html` | 7/12/2026 ; non validée par Romain |
| `jouable-admin.html` | Maquette jouable de validation, profil Admin : 25 pages (sections d'`admin.html` et pages `/admin/*`). Copie : `public/maquette-jouable-admin.html` | 7/12/2026, d'après le code (admin non vu connecté) ; non validée par Romain |
Les trois maquettes jouables partagent le même socle (téléphone, volets, liste numérotée) : il est recopié en tête de chaque fichier, à partir de `jouable-client.html`. Une correction du socle se fait dans les trois.
| `jouable.html` | Les trois profils réunis dans une seule maquette jouable : on change d'espace par le menu comme dans l'app (Client ↔ Prestataire, « Devenir prestataire » pré-rempli), l'Admin peut « Voir comme ». Copie : `public/maquette-jouable.html` | 7/12/2026 soir ; non validée par Romain |
| `jouable-src/` | Sources des maquettes jouables : `socle.html` (téléphone, volets, moteur), `client.js`, `prestataire.js`, `admin.js`, et `build.py` qui fabrique les 4 fichiers et leurs copies dans `public/`. Toute correction se fait ici, puis on relance `build.py` | 7/12/2026 |
