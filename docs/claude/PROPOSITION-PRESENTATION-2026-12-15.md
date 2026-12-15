# Proposition de présentation de PING : TikTok, Facebook, film du QR code (15/12/2026)
Session « PING · Prospection et communication ». **Proposition à valider : rien n'est envoyé, publié ni créé (aucun compte réseau).** Maquette jouable : `public/proposition-presentation.html` (en production : `/proposition-presentation.html`, à ouvrir sur le téléphone). Source : `brand/anim-proposition/` (`python3 brand/anim-proposition/build.py`). Les écrans de la maquette sont des illustrations dessinées, pas des captures : prix, prénom et adresse y sont fictifs (« exemple »).

## 1. Inventaire de l'existant (rien modifié)
- **Charte** (`brand/tokens.css`, verrouillée 27-28/08/2026) : encre `#123644`, teal `#12B39C` (anneaux), vert `#2FD06E` (le point, le signal, rien d'autre), corail `#FF7A66` et or `#F2A93B` rares, fond `#F3F6F5`, texte secondaire `#4E6470`. Titres **Quicksand** 700, texte **Inter** (woff2 embarquées dans `brand/fonts` et `brand/anim/fonts`, aucun appel réseau).
- **Logo** : le signe (anneaux + point vert, `brand/logomark.svg`, favicon et icône, ne pas y toucher) et le logotype PIN·G (`brand/wordmark.svg` : le i est l'épingle, son trou est le point vert). Jamais empilés. Ton : chaleureux, sobre, une idée par écran, alignement à gauche sur les supports imprimés ; vidéos : accroche « Et si ce que vous cherchez se trouvait juste à côté ? ».
- **Animations** (vecteur pur, lecteur commun `brand/anim/player.*`, rendu déterministe) : `anim-presentation` (animation-ping 69 s, -client, -prestataire), `anim-courte` (courte, -client, -prestataire, 35 à 45 s, sous-titres, voix prévue), `anim-inscription`, `anim-pro`, `anim-tuto` (+ absent), `anim` (la première). Pages `public/animation*.html`. MP4 présents dans `public/brand/files/` : ping-animation, -inscription, -ping, -pro. Plaquettes et supports imprimés : `brand/plaquettes`, PDF de `public/brand/files/` (flyers, affiche, chevalet, stickers, pitchs, vignettes), codes courts `/l/<code>` (`/l/ins`, `/l/insp`).
- **Point d'attention** : `animation-ping` et les autres anciennes vidéos disent « paiement sécurisé sous séquestre » alors que le séquestre est ÉTEINT (A-TRANCHER d). La proposition ne le montre pas ; elle ajoute « Version pilote : les paiements ne sont pas encore activés » (décision de Romain du 27/11).
- Ce que la proposition reprend à l'identique : couleurs, Quicksand/Inter, logotype, anneaux, fond dégradé teal-sable, téléphone à fond sombre, carte blanche de légende, point vert. Rien d'inventé.

## 2. Arguments montrés (sans promesse)
Proximité (carte de 5 m à 10 km) · prix libres fixés par le prestataire · réservation presque immédiate (le prestataire accepte, `REGLES-METIER`) · pièce d'identité et assurance vérifiées (sécurité du client ET du prestataire) · adresse protégée jusqu'à la mission confirmée et payée · photo de profil · commande de plusieurs services avec quantités · suivi par QR code (l'heure fait foi) · litiges médiés. Séquestre et Urssaf : jamais montrés. Aucun « meilleur », « n°1 », « garanti », « certifié », aucun avis ni note chiffrée.

## 3. Format A : TikTok / Reels / Shorts · 9:16 (1080 x 1920) · 18 s
Un seul message (client : « Quelqu'un est tout près de toi : réserve. » ; prestataire : « Tes prochains clients sont à côté : sois visible. »). Accroche à 0,2 s. Ton : tutoiement. Musique : Boucle instrumentale rythmée, légère et chaleureuse (pulsation douce, claviers ou guitare claire), sans voix ; un « ping » discret à l'accroche. Style seulement : musique libre de droits ou bibliothèque du réseau, à choisir et à valider. Voix : Voix off facultative, voix chaleureuse, rythme vif (environ 2,5 mots par seconde). Sous-titres : voix off reprise (facultatifs, le texte à l'écran suffit). Appel à l'action : Inscris-toi. Lien dans la bio (lien général d'inscription du hub, utm_medium=social_tiktok à créer).

**Version client**
| Plan | Durée | Texte à l'écran | Voix off / sous-titre | Écran de l'app à utiliser | Son |
|---|---|---|---|---|---|
| 1 | 0–2.6 s (2.6 s) | Besoin d'un / coup de main ? / Quelqu'un est peut-être / à 300 m de toi. | Besoin d'un coup de main ? Quelqu'un est peut-être à trois cents mètres de toi. | Aucune : cercles du signe PING qui s'élargissent depuis le point vert, puis deux épingles avec leur distance (illustration). | Un « ping » net à 0,2 s, puis la boucle démarre. |
| 2 | 2.6–6.2 s (3.6 s) | De 5 m à 10 km : / tu zoomes sur ton quartier. | De cinq mètres à dix kilomètres : tu zoomes sur ton quartier. | Carte du client (/map) : curseur de rayon, épingles des prestataires. | Léger glissando pendant le zoom. |
| 3 | 6.2–9.8 s (3.6 s) | Le prestataire fixe son prix. / Identité et assurance vérifiées. | Le prestataire fixe son prix. Identité et assurance sont vérifiées. | Fiche prestataire ouverte depuis la carte : photo de profil, pièces, tarifs (comptes de test QA). | Trois petits tintements, un par pastille. |
| 4 | 9.8–13.2 s (3.4 s) | Tu réserves, il accepte : / c'est dans ton agenda. | Tu réserves, le prestataire accepte : le rendez-vous est dans ton agenda. | Écran Réserver (/mission/new) puis onglet Agenda (/agenda) avec le rendez-vous. | Un appui net sur « Réserver ». |
| 5 | 13.2–15.6 s (2.4 s) | Ton adresse reste protégée / jusqu'à la mission / confirmée et payée. | Ton adresse reste protégée jusqu'à la mission confirmée et payée. | Mission avant et après confirmation : adresse masquée, puis visible (comptes QA). | Déclic de cadenas. |
| 6 | 15.6–18 s (2.4 s) | Inscris-toi. / Trouve près de chez toi. | Inscris-toi sur PING. Le lien est dans la bio. | Aucune : logotype PING (brand/wordmark.svg), bouton, mention Côte d'Azur et version pilote. | Le « ping » de l'ouverture, plus grave, en conclusion. |

**Version prestataire**
| Plan | Durée | Texte à l'écran | Voix off / sous-titre | Écran de l'app à utiliser | Son |
|---|---|---|---|---|---|
| 1 | 0–2.6 s (2.6 s) | Tes prochains clients / habitent à côté. / Sois visible là où / tu interviens. | Tes prochains clients habitent à côté. Sois visible là où tu interviens. | Aucune : cercles du signe PING qui s'élargissent depuis le point vert, puis deux épingles avec leur distance (illustration). | Un « ping » net à 0,2 s, puis la boucle démarre. |
| 2 | 2.6–6.2 s (3.6 s) | Les demandes autour de toi, / de 5 m à 10 km. | Les demandes autour de toi, de cinq mètres à dix kilomètres. | Carte du prestataire (/pro/carte) : fiches des demandes autour de soi. | Léger glissando pendant le zoom. |
| 3 | 6.2–9.8 s (3.6 s) | Tu fixes ton prix. / Pièces vérifiées : ça rassure. | Tu fixes ton prix. Tes pièces sont vérifiées : ça rassure tes clients. | Fiche prestataire ouverte depuis la carte : photo de profil, pièces, tarifs (comptes de test QA). | Trois petits tintements, un par pastille. |
| 4 | 9.8–13.2 s (3.4 s) | Tu acceptes la demande : / c'est dans ton agenda. | Tu acceptes la demande : le rendez-vous est dans ton agenda. | Écran Réserver (/mission/new) puis onglet Agenda (/agenda) avec le rendez-vous. | Un appui net sur « Réserver ». |
| 5 | 13.2–15.6 s (2.4 s) | Adresse du client protégée / jusqu'à la mission / confirmée et payée. | L'adresse du client reste protégée jusqu'à la mission confirmée et payée. | Mission avant et après confirmation : adresse masquée, puis visible (comptes QA). | Déclic de cadenas. |
| 6 | 15.6–18 s (2.4 s) | Inscris-toi. / Propose tes services. | Inscris-toi sur PING. Le lien est dans la bio. | Aucune : logotype PING (brand/wordmark.svg), bouton, mention Côte d'Azur et version pilote. | Le « ping » de l'ouverture, plus grave, en conclusion. |

## 4. Format B : Facebook / média · 4:5 (1080 x 1350) ; 1:1 par recadrage · 45 s
Ton : vouvoiement. Sous-titres obligatoires (lecture sans son), identiques à la voix off. Musique : Bande instrumentale douce, tempo moyen, ambiance claire et rassurante (piano ou guitare, nappes légères), volume bas sous la voix ; sans voix chantée. Style seulement : musique libre de droits à choisir et à valider. Appel à l'action : Je m'inscris. Bouton « S'inscrire » de la publication, lien général d'inscription du hub (utm_medium=social_facebook à créer).

**Version client**
| Plan | Durée | Texte à l'écran | Voix off / sous-titre | Écran de l'app à utiliser | Son |
|---|---|---|---|---|---|
| 1 | 0–4 s (4 s) | Et si ce que vous cherchez / se trouvait juste / à côté ? | Un ménage, un repassage, un coup de main : et si la personne était juste à côté de chez vous ? | Aucune : cercles du signe PING et épingles (illustration). | Un « ping » à l'ouverture. |
| 2 | 4–9 s (5 s) | Les prestataires autour de vous, / de 5 mètres à 10 km. | Sur la carte PING, vous voyez les prestataires proches, de cinq mètres à dix kilomètres. Zoomez sur votre quartier. | Carte du client (/map). | Légère montée pendant le zoom. |
| 3 | 9–14 s (5 s) | Chaque prestataire / fixe librement ses prix. | Chaque prestataire fixe ses prix librement. Vous les voyez avant de réserver. | Fiche prestataire : liste des tarifs. | Rien de plus que la bande. |
| 4 | 14–19 s (5 s) | Plusieurs services, / avec leurs quantités. | Ménage, repassage, nettoyage : commandez plusieurs services du même prestataire, avec leurs quantités. | Écran Réserver (/mission/new) : une prestation, sa quantité, « Ajouter une prestation ». | Petits clics sur les quantités. |
| 5 | 19–23 s (4 s) | Réservation presque immédiate, / rendez-vous dans l'agenda. | Vous réservez, le prestataire accepte : le rendez-vous apparaît dans votre agenda. | Onglet Agenda (/agenda) avec un rendez-vous confirmé. | Un appui net. |
| 6 | 23–28 s (5 s) | Pièce d'identité et assurance / vérifiées, photo de profil. | Pièce d'identité et assurance sont vérifiées, pour la sécurité du client comme du prestataire. | Fiche prestataire : pastilles de pièces et photo (profil QA avec pièce valide). | Trois tintements. |
| 7 | 28–32 s (4 s) | Adresse protégée jusqu'à / la mission confirmée et payée. | Votre adresse reste protégée jusqu'à ce que la mission soit confirmée et payée. | Mission avant / après confirmation. | Déclic de cadenas. |
| 8 | 32–36 s (4 s) | Suivi par QR code / à l'arrivée du prestataire. | À l'arrivée, un QR code confirme la présence : l'heure fait foi. | « Afficher mon QR code » (client, /mission/[id]/qrcodes) et scan (prestataire, /mission/[id]/scan). | Bip de scan. |
| 9 | 36–40 s (4 s) | Un désaccord ? / Le litige est médié. | En cas de désaccord, le litige est médié : chacun peut s'exprimer. | Dossier de litige (/litiges/[id]) avec un cas QA. | Rien de plus que la bande. |
| 10 | 40–45 s (5 s) | Rejoignez PING. / Ménage, repassage, nettoyage / Côte d'Azur | PING : ménage, repassage, nettoyage, sur la Côte d'Azur. Inscrivez-vous. | Aucune : logotype, bouton de la publication. | Le « ping » de l'ouverture, plus grave. |

**Version prestataire**
| Plan | Durée | Texte à l'écran | Voix off / sous-titre | Écran de l'app à utiliser | Son |
|---|---|---|---|---|---|
| 1 | 0–4 s (4 s) | Et si vos prochains clients / habitaient juste / à côté ? | Vos prochains clients habitent peut-être à quelques minutes de l'endroit où vous travaillez déjà. | Aucune : cercles du signe PING et épingles (illustration). | Un « ping » à l'ouverture. |
| 2 | 4–9 s (5 s) | Les demandes autour de vous, / de 5 mètres à 10 km. | Côté prestataire, la carte montre les demandes autour de vous. Soyez visible à chaque endroit où vous intervenez. | Carte du prestataire (/pro/carte). | Légère montée pendant le zoom. |
| 3 | 9–14 s (5 s) | Vous fixez librement / vos prix. | Vous fixez librement vos prix : à l'heure, au vêtement ou au mètre carré. | Mes tarifs (/pro/tarifs) : modes heure, vêtement, m². | Rien de plus que la bande. |
| 4 | 14–19 s (5 s) | Vos services, vos quantités : / tout dans une commande. | Vos clients peuvent commander plusieurs de vos services d'un coup, avec leurs quantités. | Écran Réserver (/mission/new) : une prestation, sa quantité, « Ajouter une prestation ». | Petits clics sur les quantités. |
| 5 | 19–23 s (4 s) | Vous acceptez, le rendez-vous / s'inscrit dans l'agenda. | Vous acceptez la demande : le rendez-vous s'inscrit dans votre agenda. | Onglet Agenda (/agenda) avec un rendez-vous confirmé. | Un appui net. |
| 6 | 23–28 s (5 s) | Pièce d'identité et assurance / vérifiées, photo de profil. | Pièce d'identité et assurance sont vérifiées, pour votre sécurité comme pour celle de vos clients. | Fiche prestataire : pastilles de pièces et photo (profil QA avec pièce valide). | Trois tintements. |
| 7 | 28–32 s (4 s) | Adresse du client protégée / jusqu'à la mission / confirmée et payée. | L'adresse du client reste protégée jusqu'à ce que la mission soit confirmée et payée. | Mission avant / après confirmation. | Déclic de cadenas. |
| 8 | 32–36 s (4 s) | Suivi par QR code / à votre arrivée. | À votre arrivée, vous scannez le QR code du client : l'heure fait foi. | « Afficher mon QR code » (client, /mission/[id]/qrcodes) et scan (prestataire, /mission/[id]/scan). | Bip de scan. |
| 9 | 36–40 s (4 s) | Un désaccord ? / Le litige est médié. | En cas de désaccord, le litige est médié : chacun peut s'exprimer. | Dossier de litige (/litiges/[id]) avec un cas QA. | Rien de plus que la bande. |
| 10 | 40–45 s (5 s) | Rejoignez PING. / Ménage, repassage, nettoyage / Côte d'Azur | PING : ménage, repassage, nettoyage, sur la Côte d'Azur. Inscrivez-vous comme prestataire. | Aucune : logotype, bouton de la publication. | Le « ping » de l'ouverture, plus grave. |

## 5. Format C : Film QR code (boucle) · 9:16 (1080 x 1920) · 14.4 s
Montré sur un téléphone à quelqu'un qui vient de flasher le QR. Un seul film pour clients et prestataires. Musique : Aucune musique obligatoire : le film est montré dans la rue, sur un téléphone, souvent sans le son. Si une bande est ajoutée : même style que le format A, très basse. Voix : Pas de voix off : le film se lit seul. Un seul film pour clients et prestataires (QR général du hub). Appel à l'action : Inscris-toi : bouton tactile + QR du lien général d'inscription du hub, /auth/signup avec utm_source=hub_ping, utm_medium=qr, utm_campaign=prospection. La fin reste affichée 2,5 s, puis le film reboucle. QR de la maquette : décodé, il redonne exactement `https://nexto-eta.vercel.app/auth/signup?utm_source=hub_ping&utm_medium=qr&utm_campaign=prospection`.
| Plan | Durée | Texte à l'écran | Voix off / sous-titre | Écran de l'app à utiliser | Son |
|---|---|---|---|---|---|
| 1 | 0–2.2 s (2.2 s) | Tu viens de scanner. / PING en 12 secondes. | — | Aucune : cercles du signe PING (illustration). | Pas de son requis. |
| 2 | 2.2–4.6 s (2.4 s) | Des prestataires autour de toi, / de 5 m à 10 km. | — | Carte du client (/map). | — |
| 3 | 4.6–7.2 s (2.6 s) | Prix fixés par le prestataire. / Identité et assurance vérifiées. | — | Fiche prestataire (QA). | — |
| 4 | 7.2–9.4 s (2.2 s) | Réservation presque immédiate. / Rendez-vous dans l'agenda. | — | Réserver (/mission/new), puis Agenda (/agenda). | — |
| 5 | 9.4–11.4 s (2 s) | Adresse protégée jusqu'à / la mission confirmée et payée. | — | Mission avant / après confirmation. | — |
| 6 | 11.4–14.4 s (3 s) | Inscris-toi. / Client ou prestataire : / même application. | — | Aucune : logotype, bouton tactile et QR (lien général d'inscription). | — |

## 6. Légendes prêtes à copier (à valider, rien n'est publié)
**TikTok / Reels** (client) : 1. « Un coup de main, quelqu'un est peut-être à 300 m de toi. PING te montre qui, de 5 m à 10 km. Lien dans la bio. #CôtedAzur #ménage #repassage » 2. « Les prix sont fixés par le prestataire, tu réserves, c'est dans ton agenda. PING, Côte d'Azur. » 3. « Ton adresse reste protégée jusqu'à la mission confirmée et payée. Découvre PING. »
**TikTok / Reels** (prestataire) : 1. « Tes prochains clients habitent à côté. Sois visible là où tu interviens. Lien dans la bio. » 2. « Tu fixes ton prix, tu acceptes, c'est dans ton agenda. PING, Côte d'Azur. » 3. « Pièce d'identité et assurance vérifiées : ça rassure tes clients. Inscris-toi sur PING. »
**Facebook** (client) : 1. « Et si ce que vous cherchez se trouvait juste à côté ? Ménage, repassage, nettoyage : PING affiche les prestataires proches, de 5 mètres à 10 km. » 2. « Chaque prestataire fixe librement ses prix. Pièce d'identité et assurance vérifiées, adresse protégée jusqu'à la mission confirmée et payée. » 3. « Commandez plusieurs services avec leurs quantités, suivez la mission par QR code. PING, sur la Côte d'Azur (version pilote). »
**Facebook** (prestataire) : 1. « Et si vos prochains clients habitaient juste à côté ? PING montre les demandes autour de vous. » 2. « Vous fixez vos prix, vous acceptez, le rendez-vous s'inscrit dans votre agenda. » 3. « Pièces vérifiées, litiges médiés : un cadre clair pour travailler. Inscrivez-vous sur PING (version pilote). »

## 7. Plan de test A/B simple (à lancer seulement après accord)
Un seul réseau à la fois, mêmes jours, même durée (7 jours), même zone (Côte d'Azur). **Test 1 (accroche)** : version « proximité » (« Besoin d'un coup de main ? ») contre version « prix libres » (« Le prestataire fixe son prix »), le reste identique. **Test 2 (cible)** : accroche client contre accroche prestataire. **Test 3 (QR)** : film C avec QR contre film C sans QR (bouton seul), en main propre. Mesure : inscriptions comptées par les utm du hub (`utm_source=hub_ping`, `utm_medium` : `social_tiktok`, `social_facebook`, `qr`), taux = inscriptions / vues ou scans ; on garde la variante qui a au moins 30 inscriptions ou 2 fois l'autre, sinon on prolonge. Les `utm_medium` social sont à créer côté code court avant publication (non fait).

## 8. À valider par Romain (points ouverts)
1. Mot « vérifiées » : `REGLES-METIER` dit « pièce fournie / assurance renseignée » et « vérifié par PING » seulement si la pièce est valide. Montrer uniquement des profils dont la pièce est valide, ou écrire « pièce fournie ».
2. « Confirmée et payée » alors que le paiement en ligne est éteint (aujourd'hui l'adresse est donnée au prix validé) : garder la phrase avec la mention pilote, ou écrire « confirmée » seulement.
3. Rayon : le texte dit « de 5 m à 10 km » (demande de Romain) ; `REGLES-METIER` dit 50 m à 10 km. À aligner.
4. Tutoiement (TikTok, QR) et vouvoiement (Facebook) : OK ?
5. Voix off : voix humaine ou synthèse (brouillons possibles comme pour anim-courte) ; musique : à choisir et à valider.
6. Captures réelles (comptes QA) : à prendre pour le montage final ; non faites ici. Aucune vraie personne dans les films.
7. Exportation MP4 : non faite (la maquette se lit dans le navigateur) ; procédure `brand/anim/record.js` à adapter si accord.

## 9. Vérifié / non vérifié
Vu : la maquette s'affiche sans erreur (Chromium, 3 formats, 2 versions, captures à plusieurs instants) ; le QR de la maquette est décodé vers le lien d'inscription du hub ; le contrôle de `scenarios.py` (15 mots par écran, durées, mots interdits) passe. Non vérifié : lecture sur iPhone ou Android réels, voix off, MP4, publication, conditions de chaque réseau (à lire avant la première publication), `utm_medium` social.
