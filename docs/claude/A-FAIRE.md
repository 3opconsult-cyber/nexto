# À faire par entrée (créé le 25/11/2026, tenu par la session Entrée)
Une ligne = un point, une seule entrée. Au début de session : lire seulement les lignes de la sienne. Statuts vérifiés au 25/11/2026 sauf « non vérifié ». Décisions de Romain : `A-TRANCHER.md`. Demandes : `DEMANDES.md`.

## Entrée
| Point | Statut |
|---|---|
| D-21 : délai après validation d'arrivée, pas de trace dans le code | question à Romain |

## Particulier
| Point | Statut |
|---|---|
| Pastille de session dans l'Agenda | à faire |
| Alerte « autre espace » (ModeHint) en petit texte dans la ligne d'état de l'agenda | à faire |
| D-17 : « Modifier » sur l'annonce | à faire |
| Carte client sur iPhone réel (Waze, PING, pastille) | attend capture de Romain, non vérifié |
| Fiche du pro en bas de carte avec critères + geste Accepter / Refuser (maquette v14) | à faire après accord |
| Carte : le point « Adresse de référence » tombe au mauvais endroit (géocodage du profil) ; le client ne se voit pas par GPS. Décider si la règle 6 autorise un relevé GPS unique côté client (Romain, 27/11) | à faire, voir Règles métier |
| Rayon de recherche du client : 50 m, 2, 3, 5, 10 km (aujourd'hui 15 km, puis 30 et 60 km si vide) ; proximité d'abord | à faire |
| Alerte du client au PING : être prévenu des prestataires qui peuvent répondre, liste de prestataires potentiels | à concevoir (maquette d'abord) |
| 28/11/2026 : parrainage : voir combien de personnes j'ai parrainées, sur le compte client (page `/client/parrainage` existe, compteur non vérifié) | non vérifié |

## Prestataire
| Point | Statut |
|---|---|
| Adresse de référence dans Disponibilités | à faire |
| D-10 : absence réelle et clôture sur preuve non rejouées | non vérifié |
| GPS précis iPhone, « Masquer » en écriture réelle, remise en ligne sans tarif ni position | non vérifié |
| Filtre anti-contournement sur accroche et présentation de l'annonce | fait dans le code (téléphone, e-mail, suite de chiffres), non vérifié en production ; pas de contrôle côté base |
| Inscription en 3 écrans (29/11, ordre de Romain : produire sans nouvelle validation) : (1) service + prix avec pictogrammes, (2) adresse validée avec position + téléphone, (3) présentation + « Publier » (CGV). Statut, SIRET, forme, TVA, CESU, SAP, site : écran « Mon statut » `/pro/statut` (aussi `/pro/onboarding?etape=statut`), ligne « Mon statut » dans la jauge ; défaut particulier, réservable, documents « Reçu » | FAIT 29/11 (code, tsc + build verts), NON vérifié à l'écran ni en production ; `non-regression.sh` à jouer de jour (Paris) après déploiement ; `capture.mjs` adapté. Limite : « Mon statut » d'un particulier n'est retenu que sur l'appareil (aucune colonne en base : migration à demander à Données SQL) |
| Résumé d'épingle allégé, bloc Repères de la fiche, bandeau « Ouvrir la commande » dans le chat | fait dans le code (26/11), non vérifié en production |
| Supprimer son annonce (aujourd'hui : masquer seulement) | non vérifié, à faire |
| Audit d'ergonomie prestataire (inscription, pièces, carte, visibilité, facture) : 5 propositions | fait le 28/11, voir `AUDIT-ERGONOMIE-2026-11-28.md`, attend réponse de Romain |
| Métiers : catalogue en familles (Maison, Jardin, Petits travaux, Transport…), un pro = une fiche avec plusieurs métiers ; « Autre » = demande d'ajout avec proposition des métiers proches ; maquette https://claude.ai/artifact/Jt6pH946bhNcYGsdNhhGzk (Romain, 27/11 : pas de multi-rubriques pour l'instant, ménage d'abord) | en attente |
| Retirer le tarif « Sur devis » partout (catalogue `pricing_modes`, tarifs, fiche, réservation) : une prestation, un prix, un paiement (Romain, 27/11) | à faire, voir Règles métier |
| Multi-métiers et nouveaux services : mis de côté (Romain, 28/11), choix dans la liste existante seulement ; à repenser avec le déroulé de mission des petits travaux (moquette, parquet, BA13) | en attente |
| 28/11/2026 : audit ergonomie et fluidité du parcours pro (souscription, agenda, paiements, carte, profil, accès par QR code ou code si client absent, validation début et fin de mission, pop-up « en cours », litige, chat). Demande de Romain : un vrai audit, simple et fluide. Agents : produit-ergonomie, critique-ergonomie | à faire |
| 28/11/2026 : voir son annonce / l'annonce côté pro : plus simple et plus beau (design jugé insuffisant) | à faire |
| 28/11/2026 : tarifs par service : à l'heure, au forfait, au nombre de vêtements, au m² (m² réservé aux vitres, jamais pour vêtements ni repassage). Voir aussi Règles métier | à faire, non vérifié dans le code |
| 28/11/2026 : rayon de visibilité 50 m à 3 km (ou 5 ?) : Romain ne l'a vu nulle part. Voir À classer | non vérifié |
| 28/11/2026 : parrainage côté pro : ligne « Mon parrainage » présente dans le tableau de bord ; nombre de parrainés visible ? QR code partageable ? | non vérifié |
| 29/11/2026 : audit tarifs (lu dans le code, non vérifié en base) : seuls forfait, heure, forfait + heures sup. existent (`servicePricing.ts:13`) ; « par vêtement » et « au m² » (vitres seulement) absents ; champ `unit` de `catalog.ts:41` jamais lu ; `pricing_modes` fermé à 4 valeurs en base (migration 050 l.69). « Sur devis » encore dans au moins 7 fichiers (PricingEditor, mission/new, pro/[id], FindSheet, DemoShell, pro/carte) : suppression du 27/11 non faite, à faire en même temps que les 2 nouveaux modes. « Nettoyage fin de chantier » et « Remise en blanc » absents du catalogue (`trades.ts:43-46` dit que la fin de chantier ne s'ajoute pas) | à faire, voir À classer |
| 29/11/2026 : audit rayon : trois rayons existent, aucun n'est « 50 m à 3 km réglé par le pro ». Curseur client dans `DemoShell.tsx:52` : 100 m, 500 m, 1, 2, 5 km, 15 km (départ 100 m, pas 50 m). Rayon du pro `service_radius_km` (5 à 50 km, base 1 à 100) : décide ce que le pro voit, pas où il est vu. Libellés « Visible · à moins de X km » (carte pro) et « Zone d'intervention » trompeurs, et crans différents entre annonce (5-50) et carte (5-50 autre liste) | FAIT dans le code le 29/11 (branche `correctifs-prestataire-2026-11-29`, non vérifié au rendu) : libellés honnêtes (« Demandes affichées »), crans communs 5-10-15-25-50 (`RADIUS_CHOICES`). Reste : rayon réglé par le pro (décision Romain) |
| 29/11/2026 : audit annonce `pro/annonce/page.tsx` (code seulement) : (1) aucune alerte si on quitte avec des modifs non enregistrées, photos et « en ligne » s'enregistrent seuls, le reste attend « Enregistrer » ; (2) aperçu caché derrière une bascule sur mobile ; (3) textes 11,5 à 12,5 px (règle d'or 6 : 15 px) ; (4) « Ajouter mon adresse » renvoie à l'inscription ; (5) photos : vignettes 96 px, ni recadrage ni taille conseillée ; (6) page de 9 blocs, peu de hiérarchie, beauté non vérifiée | à faire | FAIT dans le code le 29/11 (non vérifié au rendu) : alerte si modifications non enregistrées (fermeture d'onglet et boutons de la page), textes à 15 px, photos : un seul endroit (annonce), lien « Modifier mes photos » au tableau de bord. Reste : aperçu caché sur mobile, « Ajouter mon adresse » (ouvre maintenant l'étape adresse seule), recadrage des photos, hiérarchie de la page. Limite : le menu latéral (NavDrawer, partagé) ne déclenche pas l'alerte |
| 29/11/2026 : audit souscription pro (code seulement) : 13 à 15 écrans avant le tableau de bord (inscription 3, assistant 5 à 7, pièces 3 à 5). GRAVE : changer son adresse relance tout l'assistant et les pièces (`?retour=` jamais lu, `onboarding/page.tsx`) ; GRAVE : IBAN demandé nulle part dans le tunnel, `canPublish` ne l'exige pas, caché derrière « Voir plus » ; assistant en texte 11 à 13 px (mode `aere` seulement sur les pièces) ; champs sous 16 px (zoom iPhone) ; photos de l'annonce écrites par 2 écrans dans 2 dépôts (`avatars`, `listing`) et 2 aperçus ; agenda : choix à ~42 px, `div` sans rôle, tranches fixes 2 h ; virement client à noter « Reçu » : quitter la page, pas de bouton ; coches « ✓ » en texte, `/pro/attente` liste 3 pièces au lieu de toutes | à faire, non vérifié au rendu | FAIT dans le code le 29/11 (non vérifié au rendu) : `?etape=` et `?retour=` lus, plus de retour par les pièces si le profil existe, CGV non redemandée si déjà acceptée, mode aéré sur toute l'assistant, champs à 16 px, étiquettes SIRET/SAP/entreprise, agenda en boutons de 48 px, « Ce jour est passé », Reçu / Non reçu dans la liste des virements, coches en SVG, `/pro/attente` = mêmes pièces que le tunnel. Reste (décision Romain) : IBAN obligatoire ou rappel ; tranches fixes de 2 h de l'agenda ; 13 à 15 écrans avant le tableau de bord |
| 29/11/2026 : audit mission terrain pro (code seulement) : pas de « Un problème ? » côté pro sur Mission du jour (`jour:467` réservé au client) ; bandeau « Litige en cours » mène à `/commande` au lieu de `/litiges/[id]` (`ChatOrderStrip:25`, composant partagé) ; `DepartureBar` ~31 à 39 px et textes 10,5 à 12,5 px ; deux « Je pars » différents et scan impossible avant « Je pars » (3 appuis devant la porte) ; pas de bandeau « intervention en cours » hors chat et jour ; page de scan hors charte, « fait foi » à reformuler (langage déclaratif) ; retour de « jour » mène au chat, pas à l'agenda | à faire, non vérifié au rendu |
| 29/11/2026 (audit de bout en bout, lu dans le code, non vérifié au rendu) : FAIT sur la branche `correctifs-prestataire-2026-11-29` (pull request 10) : agenda à une seule entrée ; fin de mission côté pro regroupée (facture, virement, commission, avis, « Un problème ? Signaler » pendant 24 h) ; ligne « dépassement d'horaire » au récapitulatif. Poussés vers leurs rubriques : un seul « Je pars » et bandeau litige (Design), dépassement et virement (Facturation). Reste ici : inscription trop longue (13 à 15 écrans), IBAN avant mise en ligne (décision Romain) | fait en partie |
| 29/11/2026 : audit tarifs (lu dans le code, non vérifié en base) : seuls forfait, heure, forfait + heures sup. existent (`servicePricing.ts:13`) ; « par vêtement » et « au m² » (vitres seulement) absents ; champ `unit` de `catalog.ts:41` jamais lu ; `pricing_modes` fermé à 4 valeurs en base (migration 050 l.69). « Sur devis » encore dans au moins 7 fichiers (PricingEditor, mission/new, pro/[id], FindSheet, DemoShell, pro/carte) : suppression du 27/11 non faite, à faire en même temps que les 2 nouveaux modes. « Nettoyage fin de chantier » et « Remise en blanc » absents du catalogue (`trades.ts:43-46` dit que la fin de chantier ne s'ajoute pas) | décidé par Romain le 29/11 (prix libres, 2 modes ajoutés, « Sur devis » retiré, fin de chantier et remise en blanc ajoutés) ; session de correction lancée sur la branche `correctifs-tarifs-2026-11-29`, migration SQL à coller par Romain |
| 29/11/2026 : audit rayon : trois rayons existent, aucun n'est « 50 m à 3 km réglé par le pro ». Curseur client dans `DemoShell.tsx:52` : 100 m, 500 m, 1, 2, 5 km, 15 km (départ 100 m, pas 50 m). Rayon du pro `service_radius_km` (5 à 50 km, base 1 à 100) : décide ce que le pro voit, pas où il est vu. Libellés « Visible · à moins de X km » (carte pro) et « Zone d'intervention » trompeurs, et crans différents entre annonce (5-50) et carte (5-50 autre liste) | à faire |
| 29/11/2026 : audit annonce `pro/annonce/page.tsx` (code seulement) : (1) aucune alerte si on quitte avec des modifs non enregistrées, photos et « en ligne » s'enregistrent seuls, le reste attend « Enregistrer » ; (2) aperçu caché derrière une bascule sur mobile ; (3) textes 11,5 à 12,5 px (règle d'or 6 : 15 px) ; (4) « Ajouter mon adresse » renvoie à l'inscription ; (5) photos : vignettes 96 px, ni recadrage ni taille conseillée ; (6) page de 9 blocs, peu de hiérarchie, beauté non vérifiée | à faire |
| 29/11/2026 : audit souscription pro (code seulement) : 13 à 15 écrans avant le tableau de bord (inscription 3, assistant 5 à 7, pièces 3 à 5). GRAVE : changer son adresse relance tout l'assistant et les pièces (`?retour=` jamais lu, `onboarding/page.tsx`) ; GRAVE : IBAN demandé nulle part dans le tunnel, `canPublish` ne l'exige pas, caché derrière « Voir plus » ; assistant en texte 11 à 13 px (mode `aere` seulement sur les pièces) ; champs sous 16 px (zoom iPhone) ; photos de l'annonce écrites par 2 écrans dans 2 dépôts (`avatars`, `listing`) et 2 aperçus ; agenda : choix à ~42 px, `div` sans rôle, tranches fixes 2 h ; virement client à noter « Reçu » : quitter la page, pas de bouton ; coches « ✓ » en texte, `/pro/attente` liste 3 pièces au lieu de toutes | à faire, non vérifié au rendu |
| 29/11/2026 : audit mission terrain pro (code seulement) : pas de « Un problème ? » côté pro sur Mission du jour (`jour:467` réservé au client) ; bandeau « Litige en cours » mène à `/commande` au lieu de `/litiges/[id]` (`ChatOrderStrip:25`, composant partagé) ; `DepartureBar` ~31 à 39 px et textes 10,5 à 12,5 px ; deux « Je pars » différents et scan impossible avant « Je pars » (3 appuis devant la porte) ; pas de bandeau « intervention en cours » hors chat et jour ; page de scan hors charte, « fait foi » à reformuler (langage déclaratif) ; retour de « jour » mène au chat, pas à l'agenda | à faire, non vérifié au rendu |
| 29/11 (FAIT 30/11, non vérifié en production) BOGUE : le point vert (point fixe de référence = adresse du profil) retombe sur Grasse ; la carte du pro suit le GPS ou une ville mémorisée avant l'adresse, l'inscription accepte une adresse sans position. À faire : point de référence toujours l'adresse, dessiné à part (halo 50 m), adresse validée avec position obligatoire pour publier (`location.ts`, `pro/carte`, onboarding ; voir aussi Particulier, `useInitialPosition` partagé) | à faire en premier, cause non vérifiée à l'écran |
| 29/11 (FAIT 30/11 : `ProfileTrustCard.tsx`, non vérifié en production) Jauge « Profil à X % » sur l'accueil du pro : un pictogramme, un bouton et une phrase par pièce manquante (langage déclaratif) ; accueil à tuiles avec pictogrammes (`AUDIT-ERGONOMIE-2026-11-28.md` B) | FAIT 29/11 (code, tsc + build verts, non vérifié en production) : récapitulatif en une ligne par information avec détail au toucher (`Fold`), facture sans bloc Émetteur/Client à l'écran, mentions légales repliées (toujours imprimées, PDF inchangé), 2 boutons Télécharger / Envoyer, frais de service PING en ligne repliée, document d'un non-immatriculé nommé « Reçu » à l'écran, liste : titre = Voir, 2 boutons. Tests e2e `facture-sections`, `factures`, `factures-liste` adaptés, à rejouer de jour (Paris) après déploiement |
| 29/11 (session lancée) Inscription en 3 écrans (service et tarif, adresse, présentation) ; statut, SIRET, TVA, CESU, pièces plus tard depuis la jauge (`AUDIT-ERGONOMIE-2026-11-28.md` 1) ; reprend « parcours de publication en 3 étapes » | à faire, maquette d'abord |
| 29/11 Onglet « Missions » du pro : En cours, À venir, Terminées ; toucher une mission ouvre sa fiche avec le chat ; écran « Mission terminée » (récapitulatif, facture, avis). Vues déjà dans l'Agenda (`agenda/page.tsx` l.33) à rendre visibles. Voir aussi Design (barre du bas) | codé le 29/11 par Design (voir section Design) ; non vérifié en production |
| 29/11 Litiges : contre-offre, annuler son litige, demande de règlement 24 h, phrase « En l'absence de réponse ou de motif, la prestation sera payée » (règle validée, s'ajoute à `INCIDENT_WINDOW_H`) ; migration écrite sous le nom `067_litige_reglement.sql` (comme demandé ; le numéro 067 est aussi pris par la TVA, indépendantes, à renuméroter si Romain le veut), tâche « silence = payé » : route `/api/disputes/silence` + appel dans `/api/bookings/expire` | FAIT dans le code le 29/11, non vérifié en production ; reste : Romain colle le fichier unique, puis test de jour |
| 29/11 Supprimer son annonce (bouton + confirmation, efface le texte et les photos, garde missions, factures, tarifs, pièces) | fait dans le code (30/11), non vérifié en production |
| 29/11 Taux de TVA du pro (067, champ dans l'onboarding) | écrit par une autre session, 067 à coller |
| 29/11 GPS à « Je pars » (A-TRANCHER u) | fait par une autre session (fdff85a), non vérifié en production |

## Admin
| Point | Statut |
|---|---|
| Curseur « Décider » (admin.html) en production | poussé, non testé (pas de compte admin de test) |
| D-05 : Décision PING non jouée | non vérifié |
| D-09 : pastille admin pour pièces refusées | non vue |
| D-13 : alertes admin, SQL 062 après 061 | attend Romain |
| File « Nouveaux métiers à valider » (accepter, rattacher, refuser) + liste de mots interdits (Romain, 27/11) | à faire plus tard |
| Pastille rouge « Litige » sur les lignes du CRM : demande de fusion n°7, non testée | attend Romain |
| 28/11/2026 : vérifier seulement que `/admin` est responsif sur téléphone ; les défauts éventuels se verront ensuite (Romain, 29/11). Voir aussi Design | non vérifié |
| 29/11/2026 : audit admin mobile, corrigé dans `public/admin.html` seulement (bloc ajouté en fin de gabarit ≤ 860 px, branche `correctifs-admin-mobile-2026-11-29`, PR brouillon, pas sur main) : zones de toucher 44 px (burger, retour, boutons icône, menu, pilules, sous-onglets), règle 44 px visant les vraies classes, textes portés à 15 px (graphique 11 px, onglets du bas 12 px, étiquettes de tableau 12,5 px), ombre de défilement latéral des tableaux. Mesuré à 390 px sur le HTML statique : burger 38→44, menu 38→44, onglets bas 11→12 px. Écrans `src/app/admin/*` non modifiés (voir défauts ci-dessous). Non vu avec données réelles (pas de compte admin) ; `non-regression.sh` non rejoué (il teste la production, qui n'a pas encore ce changement) | à fusionner, puis vérifier en production par Romain sur son téléphone |
| 29/11/2026 : défauts mobiles probables des pages `src/app/admin/*` (lus par recherche de tailles, non ouverts à l'écran) : paiements (36 repères de petits textes ou largeurs fixes), parcours (17), commission (11), visites (9), retours (8) ; à mesurer à 390 px avec un compte admin avant de corriger | à faire, session Admin |

## Design
| Point | Statut |
|---|---|
| Remesure de fidélité à la maquette avec gardien-fidelite (dernière : 27,4 %) | à faire |
| Pastilles « N RDV » coupées à 390 px, barre du bas | à faire |
| Retirer `ping-legacy.css` | à faire |
| Carte : zoom, bandeau d'icônes, bouton PING (AUDIT-ANNONCE-CARTE n°5) | attend capture, non vérifié |
| Bureau (>= 1000 px) non mesuré sur les derniers lots | non vérifié |
| Palette unique (marque, app, admin), `brand/tokens.css` aligné (audit 27/11) | fait dans le code et vu en production sur pages publiques ; admin non vu (pas de compte) |
| Admin : couleurs et boutons de l'application dans `admin.html` (audit 27/11) | fait dans le code, non vérifié à l'écran |
| Couleurs en dur -> variables ; composant carte commun ; ★ ✓ ✕ en SVG (audit 27/11) | à faire |
| 28/11/2026 : design global jugé « pas assez beau, pas assez simple » (écrans pro en premier). Voir aussi Prestataire | à faire |
| 28/11/2026 : hub de Romain à mettre sur l'écran d'accueil du téléphone : vignettes avec pictogrammes SVG, une entrée Admin, une Pro, une Client (comme dans un autre projet). Aujourd'hui `/hub` est un index de développement (liens par parcours, 110 lignes), sans sessions. D'abord une maquette (il pense qu'une existe : non retrouvée, non vérifié) | à faire, maquette d'abord |
| 28/11/2026 : le hub propose aussi le QR code de PING, partageable par WhatsApp, SMS ou à faire flasher. Voir aussi Particulier, Prestataire | à faire |
| 28/11/2026 : hub = écran d'accès rapide, rien d'autre : 3 vignettes (Admin, Pro, Client) + ouvrir l'application, sans retaper de code ; QR code et parrainage de son profil ; vidéo de présentation. Le tableau de pilotage reste dans `/admin`, pas dans le hub (Romain, 29/11) | à faire, maquette d'abord |
| 29/11/2026 : audit du hub actuel `/hub` : index de dev (11 liens), ancien nom « Nexto », liens GitHub / Supabase / Vercel visibles de tous, sans vignettes ni QR ni vidéo ; installé sur le téléphone il ouvrirait `/map` (manifeste global `start_url` /map). À faire pour le nouveau hub : manifeste et icônes à lui (modèle : manifeste admin), QR public (le QR actuel `/client/parrainage` exige une session, 140 px), vidéo (4 mp4 dans `public/brand/files/`), retirer les liens techniques. Service worker : non vérifié | à faire |
| 29/11/2026 (demande de Romain, depuis Prestataire) : un seul « Je pars » côté prestataire. Aujourd'hui deux : `DepartureBar.tsx` (chat, avec calcul de durée par position sur demande) et `mission/[id]/jour/page.tsx` (`declareDeparture`, durées fixes). Même écriture (`en_route_at`, `eta_minutes`, message système). À faire : garder `DepartureBar` comme seul composant et l'utiliser sur « Mission du jour ». Composant partagé : lister ses utilisateurs, puis `non-regression.sh`. Voir aussi Prestataire | à faire |
| 29/11/2026 (Romain, depuis Prestataire) : bandeau « Litige en cours » du chat (`ChatOrderStrip`) mène à la commande au lieu de `/litiges/[id]` ; à rediriger vers le litige. Composant partagé. Voir aussi Particulier, Prestataire | à faire |
| 29/11 Barre du bas du pro : Accueil (`/pro/dashboard`) · Agenda · bouton vert central toujours présent (mission du jour : `/mission/[id]/jour`, scanner d'emblée si en route ou sur place ; sans mission : `/missions?aucune`) · Missions · Messages. Codé dans `BottomTabBar.tsx` et `DesktopShell.tsx` (menu latéral du pro aligné), mode client inchangé. Demandes autour de moi n'est plus dans la barre : reste dans le menu (`NavDrawer`) ; l'Accueil du pro (session Prestataire) doit avoir une tuile « Demandes autour de moi » (aucun lien `/pro/carte` dans `dashboard/page.tsx` au 29/11) | codé le 29/11, tsc + build verts ; non vérifié en production (non-régression à rejouer de jour, Paris) |
| 29/11 Nouvelle page `/missions` (pro) : En cours (missions du jour + passées sans clôture repliées) · À venir · Terminées, mêmes données et tris que l'Agenda (`agendaLoader`, rien recalculé) ; carte = fiche (`/mission/[id]/commande`, bouton « Chat » ajouté en haut de la fiche) ou `/mission/[id]/terminee` si finie ; boutons Chat, QR et code, Noter le client sur la carte ; Accepter/Refuser d'une réservation en attente sur la carte. Aucun écran vide (pictogramme, phrase, bouton). `/missions` ajouté à AuthGate, TabPrefetch | codé le 29/11, non vérifié au rendu (aucun compte de test connecté dans cette session) |
| 29/11 Écran « Mission terminée » `/mission/[id]/terminee` : récapitulatif (prestation, rendez-vous, durée sur place ou prévue, prix de la prestation), facture (numéro, bouton vers `/facture`, non modifiée), avis (le sien, celui de l'autre s'il est lisible, sinon « pas encore d'avis » + bouton Noter), Chat. Lecture seule, pas de commission affichée | codé le 29/11, non vérifié au rendu |
| 29/11 Objectif « 10 sur 10 en fluidité et en usage » pour les écrans pro : images et pictogrammes simples et explicites, comme la régulation des prix (`AUDIT-ERGONOMIE-2026-11-28.md`) | à faire |

## Règles métier
| Point | Statut |
|---|---|
| A-TRANCHER a à t (dont h : RLS `invoices`, b, d, e, n) | attend Romain |
| TVA : calcul HT/TVA pour un prestataire assujetti | attend Romain |
| GPS à « Je pars » (A-TRANCHER u) : codé le 27/11, non vérifié sur iPhone ; flou 50 m : 064 à coller | à tester |
| Litige en offre : offre du client, demande de règlement du pro, 24 h pour refuser sinon accepté ; une seule annonce par pro | à trancher (A-TRANCHER v, maquette v14 écrans 5 et 6) ; ajouter : contre-offre, annuler son litige, bandeau « Ouvrir la commande » dans le chat |
| « Sur devis » supprimé (décision Romain 27/11) ; dire si la proposition de tarif dans le chat (réponse à une demande déposée) reste permise | à trancher |
| Missions de dernière minute de type « serveur, job d'été » : salariat, pas prestation indépendante ; risque de requalification, à vérifier avant toute ouverture | à trancher |
| GPS client : relevé unique pour se voir sur la carte ? (règle 6) | à trancher |
| Statut : PING est une place de marché, pas responsable des prestations ; l'auto-entrepreneur facture, entre particuliers c'est à eux (Romain, 28/11) | tranché |
| Mot « DEVIS » sur les billets de proposition de tarif du chat : à renommer si « Sur devis » disparaît (ex. « Proposition de tarif ») | attend réponse de Romain |
| 28/11/2026 : unités de tarif par type de service (heure, forfait, vêtement, m² vitres seulement). Noté dans DEMANDES.md. Voir aussi Prestataire | à trancher |
| 28/11/2026 : parrainage : récompense = remises sur les commissions (déjà décidé selon Romain ; règle exacte à retrouver et vérifier dans REGLES-METIER.md) | non vérifié |
| 29/11/2026 : IBAN du pro : simple rappel (attente, jauge annonce) ou exigé avant mise en ligne ? | à trancher |
| 29/11/2026 : adresse du client visible quand les paiements en ligne sont éteints (`!payOn`, `jour:192`) sans prix validé : règle 4 appliquée à la lettre ? `paymentsActive()` en production non vérifié | à trancher |
| 29/11 Visibilité réglable de 50 m à 3 ou 5 km, pour encourager le pro à se géolocaliser (aujourd'hui : interrupteur Visible/Masqué, position fixe floutée à 50 m) : à trancher d'abord (exception GPS ? portée par intervention ?) puis maquette puis colonne en base. Le pro ne voit pas les autres offres, seulement en mode client | à trancher (nouveau point A-TRANCHER x) |

## Facturation et paiement
| Point | Statut |
|---|---|
| Migrations 061, 062, 063 à coller (063 = identité émetteur BAITA EURL) | attend Romain, non vérifié |
| IBAN de PING dans `/admin/paiements` | attend Romain |
| D-19 : séquestre, aucun prestataire de paiement choisi | bloquée |
| Séquestre : finir le câblage complet (Romain, 27/11) pour brancher le compte dès son ouverture ; reste éteint en attendant | à faire |
| Facture : « Reçu » pour non immatriculé, HT/TVA/TTC pour assujetti, masquer l'indemnité 40 € pour un client particulier, médiateur, test de la franchise au 01/01/2027 (AUDIT-ANNONCE-CARTE, section facture) | à faire, relecture expert-comptable |
| Coller `065_numerotation_references.sql` (numéros continus, références, vue CRM) après 063 ; brancher le CRM sur `crm_invoices` | écrit et poussé, attend Romain (collage) |
| Taux de TVA du prestataire assujetti : champ (20, 10, 5,5 %) dans l'inscription, codé 28/11 ; coller `067_taux_tva_prestataire.sql` après 065 ; un pro déjà inscrit devra le renseigner (écran de modification à prévoir) | codé, attend Romain (collage), non vérifié |
| CESU : reprendre le branchement (`docs/cesu-ce-qui-manque.md`) | à faire |
| Envoi des factures par e-mail : Resend non posé | attend Romain |
| Une seule facture visible par partie (Romain, 28/11) : le client voit sa prestation (et ses frais de service), le pro voit sa prestation et sa commission ; jamais la commission de l'autre. Récapitulatif du chat filtré (Design, 28/11) ; vérifier la page Facture et « Mes opérations » avec un compte admin qui est aussi client ou pro | à vérifier |
| Facture PDF « pas logique » (Romain, 28/11). Constats Design sur FACT-2026-00114 : nom de l'émetteur répété (en-tête et bloc Émetteur) ; ligne de détail illisible (« 14:03 — 14:03 », jargon « code du client saisi sur place ; QR scanné », adresse répétée) ; durée réelle absente ; indemnité de 40 € « clients professionnels » affichée à un particulier ; mentions légales avant tout récapitulatif de paiement. Proposition : en-tête (émetteur, n°, date) / client / tableau Prestation-Date-Durée-Prix / Total / Mode de règlement / mentions adaptées au client | à faire (session Facturation) |
| 29/11/2026 (Romain, depuis Prestataire) : dépassement d'horaire. VÉRIFIÉ DANS LE CODE (non vérifié en production) : (1) en mode virement, le montant suit : la fin de mission écrit les montants recalculés (`_presence_amounts`, migration 038) puis `generate_invoices` crée la facture et le virement sur ces montants (`transfer_for_invoice`, 025) ; frais de service du client et commission du pro suivent aussi. (2) chat : le message de fin donne durée, heures facturées et prestation ; avant ce bloc, ni le récapitulatif ni la facture ne séparaient le dépassement. FAIT le 29/11 (affichage seul, non vérifié au rendu) : ligne « Dont dépassement d’horaire » dans le récapitulatif du chat (client et pro) et dans le détail de la facture (écran et PDF). Reste : le message système du chat ne nomme pas le dépassement (texte écrit en SQL : migration à faire par Données SQL). (3) demande de paiement automatique du complément : règle à trancher, question dans À classer. `complement_due` reste éteint avec le séquestre | fait en partie, attend Romain |
| 29/11 Facture et récapitulatif allégés comme la maquette v14 écran 7 (une ligne par information, mentions légales repliées, 2 boutons) : `MissionRecap.tsx` (7 sections, 22 lignes), `facture/page.tsx`, `FacturesList.tsx` (`AUDIT-ERGONOMIE-2026-11-28.md` 4) ; voir aussi Prestataire et Particulier | à faire, maquette d'abord |
| 29/11 Dire clairement dans l'app « paiement en ligne bientôt » tant que le séquestre est éteint (aucune saisie de carte nulle part) | FAIT 29/11 (code, non vérifié en production) : ligne « Paiement en ligne bientôt » (`PaymentSoon.tsx`) sur l'écran de commande du client, à la place de la saisie de carte, tant que `paymentsActive()` est faux ; aucune saisie de carte |

## Données SQL
| Point | Statut |
|---|---|
| URGENT : coller `064_position_floutee.sql` (flou 50 m) après déploiement ; vérifier la RLS de `provider_profiles` (lat/lng/location lisibles par un client ?) | écrit et poussé, attend Romain (collage) |
| Exposer à la carte : CESU, TVA, crédit d'impôt (n°4) | inutile : la fiche les lit déjà (26/11) |
| Coller `066_prestations_realisees.sql` après 065 (nombre de prestations réalisées dans l'aperçu de carte) | écrit et poussé, attend Romain (collage) |
| Coller 061, 062, 063 dans l'ordre (`supabase/a_coller/README.md`) | attend Romain |
| Nettoyage des données QA (`.invalid`, « QA ») : liste puis accord | attend Romain |
| Resserrer la RLS de `invoices` | décision Romain (A-TRANCHER h) |
| Profils de démonstration : remplacer « Fictif N » par prénom + nom suivis de « (fictif) », métiers variés (ménage, repassage, nettoyage de fin de chantier) (Romain, 27/11) | à faire |
| 28/11/2026 : suivi des parrainages (qui a parrainé qui, comptage par compte client et pro) : état de `src/lib/referral.ts` et de la base à vérifier | non vérifié |
| 29/11 Coller `supabase/a_coller/PING-A-POUSSER-SUPABASE.sql` (061 à 066 dans l'ordre, un seul collage) | attend Romain |
| 29/11 À écrire ensuite : (litiges FAIT : `067_litige_reglement.sql`, à coller), adresse du pro avec position obligatoire (contrôle côté base) ; à ajouter au fichier unique | à faire |

## Prospection et communication
| Point | Statut |
|---|---|
| Confirmer `info@opconsult.co` (A-TRANCHER t) | attend Romain |
| Séquestre sur les supports et pages publiques : Romain (27/11) garde « paiement sous séquestre » et ajoute partout « Version pilote : les paiements ne sont pas encore activés » (A-TRANCHER d) | à faire |
| Nouveaux messages (Romain, 27/11). Prestataire : « Soyez visible à chaque fois que vous intervenez quelque part. Captez les clients et les demandes autour de vos interventions. » Particulier : « Trouvez le prestataire le plus proche de chez vous. Réservez en quelques clics. » À poser sur pages d'accueil, plaquettes, vidéos | à faire |
| Règle d'e-mail aux particuliers (RGPD, L34-5) | à trancher |
| Plan 8 semaines (`docs/plan-marketing-outils.md`) | en attente d'accord, rien envoyé |

## Automatisation
| Point | Statut |
|---|---|
| Variables Vercel : RESEND_API_KEY, NOTIFY_FROM, SUPABASE_SERVICE_ROLE_KEY, CRON_SECRET (D-18) | attend Romain |
| Autorisation de modifier `deploy.yml` | attend Romain |
| Outil d'envoi, domaine d'e-mail, comptes réseaux, plafonds, validateurs | en attente |

## À classer
- 29/11/2026 : dépassement d'horaire. RÉPONSE DE ROMAIN (29/11) : pas de message automatique. Le supplément se demande à la validation de la mission, jamais au moment du dépassement. Reste à trancher : COMMENT être sûr d'être payé du supplément (dépôt sur séquestre, préautorisation de carte, autre) ; le séquestre étant éteint, à étudier avec le prestataire de paiement à choisir (D-19). Rien codé
- Moyen de paiement (choix du prestataire de paiement, séquestre) et médiateur : session « PING · Paiement et médiation » ouverte le 26/11 (voir D-19, A-TRANCHER).
- Non-régression du 27/11 : « Mission du jour » corrigé (Design, `todayMission.ts`) ; reste le test agenda « À accepter » qui a besoin d'une réservation en attente dans les comptes de test (session Données SQL ou Prestataire : recréer la donnée de test).
- 28/11/2026 : « hub » : répondu par Romain, voir Design (hub à créer, jamais fait)
- 28/11/2026 : rayon de visibilité : maximum 3 km ou 5 km ? Départ à 50 m ? Réglé par le pro ou fixe ? (question à Romain)
- 28/11/2026 : hub sans retaper de code : comment rester connecté en Admin, Client et Pro sur le téléphone de Romain sans stocker de mot de passe dans un fichier (règle 1) ? Session sécurité à ouvrir avant de construire. Romain : il n'y a rien d'illogique, le hub ne crée aucun accès admin, il ouvre le sien (question technique, session Données SQL / sécurité)
- 28/11/2026 : parrainage : récompense = remises sur commissions (Romain) ; même QR code pour clients et pros, à confirmer
- 29/11/2026 : hub, 3 décisions à Romain : (1) le QR porte-t-il un code PING général (public) ou ton code personnel (connecté) ? (2) quelle vidéo des 4 ? (3) hub public (la vignette Admin n'ouvre alors que la connexion, protégée par le middleware) ou protégé ?
- (tranché par Romain le 29/11 : oui aux deux) tarifs : créer les modes « par vêtement » et « au m² (vitres seulement) » et supprimer « Sur devis » en un seul lot ? Créer aussi « Nettoyage fin de chantier » et « Remise en blanc » au catalogue malgré `trades.ts:43-46` ? (question à Romain)
- 29/11/2026 : rayon : le client règle déjà un curseur (100 m à 15 km). Veux-tu en plus un rayon réglé par le pro pour sa visibilité (dépend de A-TRANCHER u et de la règle GPS 6) ? Bornes 50 m à 3 ou 5 km ? (question à Romain)
- 29/11/2026 : IBAN : rappel seulement, ou exigé avant mise en ligne ? Adresse du client : masquée tant que le prix n'est pas validé, même sans paiement en ligne ? (questions à Romain, voir Règles métier)
