# Index des maquettes, visuels, vidéos, captures (créé le 25/11/2026)
| Quoi | Chemin | Version / statut |
|---|---|---|
| Maquette de référence | `docs/maquette/maquette-ping-v11.html` (+ `data.js`, `README.md`) | v11, référence du 23/11 |
| Contrats de fidélité | `CONTRAT-MAQUETTE.md` + `-public`, `-client`, `-client-2`, `-prestataire`, `-admin` | statuts OK / MANQUE / VOULU / NON VÉRIFIÉ |
| Écarts maquette (captures) | `docs/maquette-ecarts-2026-11-23/` | 23/11, rafraîchies par les tests |
| Refontes avant / après | `docs/refonte-*-2026-11-2[34]/` (aérée, carte, comptes, factures, litige, agenda, carte-identité) | 23-24/11 |
| Prototypes | `public/app.html` (`/demo`), `public/client.html`, `public/admin.html` (`/admin`) | à ne pas casser |
| Plaquettes et accueil | `public/plaquettes.html`, `public/bienvenue.html`, `landing-particulier.html`, `landing-pro.html` | générées par `brand/plaquettes/` |
| Animations | `public/animation-client.html`, `-prestataire`, `-courte*`, `-inscription`, `-ping`, `-tuto*` | générées par `brand/anim*/build.py` |
| Vidéos MP4, PDF, affiches | `public/brand/files/` | MP4 régénérés à part |
| E-mails modèles | `public/brand/emails/`, `brand/emails/` | jamais envoyés |
| Sources de marque | `brand/` (`kit.py`, `tokens.css`, `logomark.svg`) | source de vérité des supports |
| Maquettes jouables par profil (les trois livrées le 7/12) | `docs/maquette/jouable-*.html` ; demande et règles : `BRIEF-MAQUETTES-JOUABLES.md` | demandées le 7/12, session Design 2 |
| Maquette jouable réunie (Client, Prestataire, Admin) | `docs/maquette/jouable.html` = `public/maquette-jouable.html` (`/maquette-jouable`) ; sources et fabrique : `docs/maquette/jouable-src/` (`python3 docs/maquette/jouable-src/build.py` refait les 4 fichiers) | 7/12 soir, demandée par Romain : bascule Client ↔ Prestataire par le menu, « Devenir prestataire » pré-rempli, « Voir comme » de l'Admin ; en attente de validation |
| Maquette jouable Client (particulier) | `docs/maquette/jouable-client.html` = `public/maquette-jouable-client.html` (`/maquette-jouable-client`) | 7/12 : 38 pages, app du 7/12 (commit 9f4c391) ; en attente de validation de Romain ; la v11 reste la référence des contrats |
| Maquette jouable Prestataire | `docs/maquette/jouable-prestataire.html` = `public/maquette-jouable-prestataire.html` (`/maquette-jouable-prestataire`) | 7/12 : 34 pages, même socle que le Client ; en attente de validation de Romain |
| Maquette jouable Admin | `docs/maquette/jouable-admin.html` = `public/maquette-jouable-admin.html` (`/maquette-jouable-admin`) | 7/12 : 25 pages (17 sections d'`admin.html` + pages `/admin/*`), faite d'après le code, admin jamais vu connecté ; en attente de validation de Romain |
| Maquette jouable « Mon profil » / « Mon entreprise » en 4 blocs (client et prestataire, 360 / 390 / 430 px, mesures en direct) | `public/maquette-profil.html` (`/maquette-profil.html`) | 15/12 : proposition en attente du « go maquette » de Romain ; aucun code d'application changé |
Mise à jour : une ligne par nouveau visuel livré, ajoutée par la session qui le produit.
