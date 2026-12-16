# Proposition de présentation de PING : TikTok, Facebook, film du QR code (15/12/2026, refaite le 16/12)
Session « PING · Prospection et communication ». **Proposition à valider : rien n'est envoyé, publié ni créé.** À ouvrir sur le téléphone : `/proposition-presentation.html` (page de choix) puis `/proposition-tiktok.html`, `/proposition-facebook.html`, `/proposition-qr.html`. Source : `brand/anim-proposition/` (`python3 brand/anim-proposition/build.py`).

## 0. Correction du 16/12 (remarque de Romain)
Ma première version redessinait tout et changeait la tagline et le logo : c'était contraire à la règle « reprendre l'existant ». Elle est **supprimée et remplacée**. Les trois films sont maintenant montés avec le moteur et les scènes de `brand/anim-courte` (mêmes dessins, **même logo « ping » à l'épingle**, mêmes polices Quicksand et Inter, mêmes couleurs, mêmes règles de lecture), et la **tagline exacte** du hub et des vidéos : « Et si ce que vous cherchiez se trouvait juste à côté ? », avec la fin « Ils sont juste à côté. ». Aucun fichier existant n'est modifié.

## 1. Inventaire de l'existant
- **Charte** (`brand/tokens.css`) : encre `#123644`, teal `#12B39C`, vert `#2FD06E` (le point), or `#F2A93B`, corail `#FF7A66` rares ; Quicksand 700 (titres), Inter (texte). Logo : signe (anneaux + point vert) et logotype PIN·G. Dans les vidéos : le mot « ping » dont le i est l'épingle (`buildWord`), écho radar en cercles.
- **Vidéos existantes** : `anim-courte` (client et prestataire, 35 à 45 s, sous-titres, voix prévue), `anim-presentation` (animation-ping 69 s), `anim-inscription`, `anim-pro`, `anim-tuto`. Scènes de `anim-courte` disponibles : accroche (tagline sur la carte), crainte/profil vérifié, 4 appuis, en route, arrivée-départ-notes, paiement, QR d'arrivée, demandes autour de moi, Disponible, payé et noté, final (QR + « Inscrivez-vous »).
- Les anciennes vidéos `animation-ping` et autres disent « séquestre » alors qu'il est éteint (A-TRANCHER d) : mes films n'en parlent pas (version « paiement par virement, prix validé » de `anim-courte`).

## 2. Les trois films (scènes existantes)
Règles de lecture reprises à l'identique (Romain, 23/11 : « le défaut n°1 est la vitesse ») : texte lisible au moins 1 s + mots/2,5, doigt visible 0,8 s avant le toucher, scène de 3,5 s au moins. Ces règles empêchent de tenir 15 à 20 s avec des scènes complètes : **TikTok ≈ 26 s**, QR ≈ 15,6 s. Format : 9:16 (le moteur dessine en 540 x 960) ; un recadrage 4:5 est à prévoir pour le fil Facebook (Reels et Stories : 9:16 direct). Ton : vouvoiement, comme les vidéos existantes.

### A. TikTok / Reels / Shorts, clients ET prestataires (26.2 s)
Messages : proximité (la tagline, les prestataires autour de soi), gain de temps et fluidité (4 appuis pour trouver et réserver, un geste pour passer Disponible). Musique : style seulement, instrumentale chaleureuse et rythmée, libre de droits, à choisir et valider. Appel à l'action : « Inscrivez-vous », lien dans la bio.
| # | Durée | Scène existante | Texte à l'écran | Voix off / sous-titre |
|---|---|---|---|---|
| 1 | 0.0–5.9 s | `hook` : Logo PING, la tagline sur la carte, les prestataires qui apparaissent autour de vous. | Et si ce que vous cherchiez se trouvait juste à côté ? | Avant d’aller chercher plus loin, regardez autour de vous. |
| 2 | 5.9–15.3 s | `find` : Client : Trouver un prestataire, Ménage, Voir les prestataires, Réserver : le prix validé s'affiche. | Je trouve et je réserve en 4 appuis | Ménage, repassage, nettoyage : quatre gestes. |
| 3 | 15.3–20.1 s | `online` : Prestataire : un geste sur « Disponible » et il apparaît sur la carte des clients. | Prestataire : passez Disponible | Un geste, et vous apparaissez sur la carte des clients. |
| 4 | 20.1–26.2 s | `final` : Logo PING, « Inscrivez-vous », « Ils sont juste à côté. », QR d'inscription et bouton « Je m'inscris » (page web seulement). | Inscrivez-vous / Ils sont juste à côté. | Clients ou prestataires, inscrivez-vous : ils sont juste à côté. |
Version 21 s : retirer la scène 3 (Disponible) pour un film client seul.

### B. Facebook / média, sous-titré (43.7 s)
Sous-titres du moteur (bouton « Sous-titres ») = voix off ; lecture sans son possible. Musique : style seulement, douce, volume bas.
| # | Durée | Scène existante | Texte à l'écran | Voix off / sous-titre |
|---|---|---|---|---|
| 1 | 0.0–5.9 s | `hook` : Logo PING, la tagline sur la carte, les prestataires qui apparaissent autour de vous. | Et si ce que vous cherchiez se trouvait juste à côté ? | Avant d’aller chercher plus loin, regardez autour de vous. |
| 2 | 5.9–12.4 s | `trust` : « Un inconnu chez vous ? » puis le profil vérifié par PING, les avis. | Un inconnu chez vous ? / Profil vérifié par PING | Chez vous, la confiance compte : profils contrôlés, avis d’autres clients. |
| 3 | 12.4–21.8 s | `find` : Client : Trouver un prestataire, Ménage, Voir les prestataires, Réserver : le prix validé s'affiche. | Je trouve et je réserve en 4 appuis | Ménage, repassage, nettoyage : quatre gestes. |
| 4 | 21.8–26.8 s | `demands` : La carte des demandes autour de moi ; on touche une demande. | Demandes autour de moi | Voyez les demandes autour de vous. |
| 5 | 26.8–31.6 s | `online` : Prestataire : un geste sur « Disponible » et il apparaît sur la carte des clients. | Prestataire : passez Disponible | Un geste, et vous apparaissez sur la carte des clients. |
| 6 | 31.6–37.6 s | `scan` : Le QR code enregistre l'arrivée puis le départ : l'heure fait foi. | QR à l’arrivée et au départ | Un QR code enregistre les heures, à l’arrivée et au départ. |
| 7 | 37.6–43.7 s | `final` : Logo PING, « Inscrivez-vous », « Ils sont juste à côté. », QR d'inscription et bouton « Je m'inscris » (page web seulement). | Inscrivez-vous / Ils sont juste à côté. | Clients ou prestataires, inscrivez-vous : ils sont juste à côté. |

### C. Film du QR code, en boucle (15.6 s)
À montrer à quelqu'un qui vient de flasher. Fin : « Inscrivez-vous » + bouton tactile + QR du lien général d'inscription du hub. Le QR est décodé : il redonne `https://nexto-eta.vercel.app/auth/signup?utm_source=hub_ping&utm_medium=qr&utm_campaign=prospection`. Les films A et B pointent vers `/l/ins` (suivi existant). La fin reste affichée puis le film reboucle.
| # | Durée | Scène existante | Texte à l'écran | Voix off / sous-titre |
|---|---|---|---|---|
| 1 | 0.0–5.9 s | `hook` : Logo PING, la tagline sur la carte, les prestataires qui apparaissent autour de vous. | Et si ce que vous cherchiez se trouvait juste à côté ? | Avant d’aller chercher plus loin, regardez autour de vous. |
| 2 | 5.9–9.5 s | `online` : Prestataire : un geste sur « Disponible » et il apparaît sur la carte des clients. | Prestataire : passez Disponible | Un geste, et vous êtes visible. |
| 3 | 9.5–15.6 s | `final` : Logo PING, « Inscrivez-vous », « Ils sont juste à côté. », QR d'inscription et bouton « Je m'inscris » (page web seulement). | Inscrivez-vous / Ils sont juste à côté. | Clients ou prestataires, inscrivez-vous : ils sont juste à côté. |

## 3. Ce que les films montrent déjà, et ce qui manque pour TikTok
**Montré par les scènes existantes** : proximité (prestataires autour de soi, distances), rapidité (4 appuis, prix validé affiché), profil vérifié par PING + avis (scène « crainte »), prestataire visible d'un geste (Disponible), demandes autour de soi, QR d'arrivée/départ (l'heure fait foi), inscription par QR.
**Demandé mais absent des scènes existantes** (à dessiner dans le même style, sur ton accord, rien n'est fait) : carte de 5 m à 10 km (curseur de rayon), prix libres fixés par le prestataire (Mes tarifs), commande de plusieurs services avec quantités, rendez-vous dans l'Agenda, adresse protégée jusqu'à la mission confirmée et payée, photo de profil, litiges médiés. Pour TikTok, mon avis : les 3 plus utiles à ajouter sont **rayon 5 m à 10 km**, **plusieurs services avec quantités** et **adresse protégée** ; les autres vont mieux dans le film Facebook.
**Texte à vérifier** : « Profil vérifié par PING » est la formule existante (REGLES-METIER : seulement si la pièce d'identité est valide) ; garder, ou « pièce fournie ».

## 4. Légendes prêtes à copier (à valider)
**TikTok / Reels** : 1. « Et si ce que vous cherchiez se trouvait juste à côté ? Trouvez et réservez en 4 appuis. Prestataires : passez Disponible. Lien dans la bio. #CôtedAzur » 2. « Ménage, repassage, nettoyage : regardez autour de vous. PING, Côte d'Azur. » 3. « Clients ou prestataires, ils sont juste à côté. Inscrivez-vous sur PING. »
**Facebook** : 1. « Et si ce que vous cherchiez se trouvait juste à côté ? PING affiche les prestataires proches : ménage, repassage, nettoyage. Version pilote. » 2. « Un inconnu chez vous ? Profil vérifié par PING, avis d'autres clients, QR code à l'arrivée et au départ. » 3. « Prestataires : soyez visible à chaque fois que vous intervenez quelque part. Passez Disponible. »

## 5. Plan de test A/B (après accord)
Un réseau à la fois, 7 jours, même zone. **Test 1** : film A complet contre film A sans la scène Disponible (client seul). **Test 2** : accroche tagline contre accroche prestataire (« Et si vos prochains clients se trouvaient juste à côté ? », texte de la vidéo prestataire existante). **Test 3** : film QR avec contre sans la scène Disponible. Mesure : inscriptions par utm ; `utm_medium` social à créer (non fait).

## 6. À valider
Durée du TikTok (26 s, ou 21 s client seul) ; ajouter les scènes manquantes (§3) ; vouvoiement ; voix off et musique ; QR du film A et B : `/l/ins` ou lien hub ; mot « vérifié ».

## 7. Vérifié / non vérifié
Vu : les trois films s'affichent sans erreur (Chromium) avec le logo, la tagline et la fin d'origine ; QR décodés. Contrôle `scenarios.py` (règles de lecture de `anim-courte`) : OK. Non vérifié : téléphone réel, voix off, MP4, publication, conditions des réseaux.
