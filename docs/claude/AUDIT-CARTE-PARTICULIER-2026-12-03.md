# Audit de la carte du particulier : simplicité et zone réduite (3/12/2026)
Session PING · Particulier. AUDIT SEULEMENT : rien codé, rien poussé sur `main`. Demande de Romain : « less is more », la carte ne doit pas couvrir plus de 10 km.
Mesure : production (nexto-eta.vercel.app), mobile 390 x 844, compte `audit.client.claude@ping-demo.invalid`, position simulée à Grasse, lecture seule, le 3/12 au soir (une mesure de jour reste à refaire avant toute livraison). Captures : `audit-carte-2026-12-03/`.

## 1. Zone : ce qui est mesuré
| Constat | Preuve |
|---|---|
| À l'ouverture la carte montre environ 22 km de large (zoom 11), de Grasse à Cannes | capture `1-ouverture.jpg` |
| La base est interrogée à 15 km ; elle renvoie 4 prestataires : 1 à 140 m, 3 entre 12 et 15 km | appel `providers_nearby_public`, `radius_m: 15000`, distances 140, 12 140, 13 940, 14 880 m |
| La ligne d'état dit « 4 en ligne près de vous » alors que 3 sur 4 sont à plus de 12 km | capture 1 ; `DemoShell.tsx:328` |
| Sans réglage enregistré, le curseur est au dernier cran : « Toute la zone (15 km) » | capture `2-panneau-rayon.jpg` ; `DemoShell.tsx:52-55, 76` |
| La carte cadre les 3 plus proches même loin : c'est ce qui dézoome | `DemoShell.tsx:336-338` ; `LiveMap.tsx:271-281` |
| Personne à 15 km : relecture toute seule à 30 puis 60 km | `DemoShell.tsx:152-159` ; `carteLoaders.ts:82-84` (lu dans le code, non vérifié à l'écran) |
| La fonction SQL ne lit pas le rayon du prestataire (`service_radius_km`) ; plafond : 50 lignes | `supabase/migrations/064_position_floutee.sql:38-67` (lu dans le dépôt ; définition en production non vérifiée) |
| La même lecture part 3 fois à l'ouverture (2 centres différents) | 3 appels relevés pendant la mesure |
| Côté prestataire : choix 5, 10, 15, 25, 50 km ; 25 km par défaut, 50 au plus | `src/lib/listing.ts:35` ; `src/lib/proNearby.ts:14-16` |

## 2. Textes, boutons, choix (premier écran mobile, mesurés)
| Écran | Boutons | Textes | Remarque |
|---|---|---|---|
| Ouverture (capture 1) | 5 sur la carte + 1 feuille + 4 onglets | 15 (29 mots) | déjà sobre ; 3 boutons parlent de position ou d'actualisation (ligne d'état, Recentrer, PING) |
| Panneau de la ligne d'état (capture 2) | +2 | +15 | curseur à 6 crans, compteur par métier, « Filtrer par service » : 3 sujets dans un panneau |
| Feuille à mi-hauteur (capture 3) | 4 dans la feuille | 10 | AUCUN prestataire visible : adresse, « Utiliser ma position » et sa phrase prennent toute la place sous le titre « Liste des prestataires » |
| Aperçu d'épingle (capture 4) | 5 | 10 | sobre : nom, prix, distance, Réserver, Voir la fiche ; le prix est écrit 2 fois |

Peut disparaître, fusionner ou passer derrière un appui :
- « Recentrer » et « Utiliser ma position » : deux boutons pour le même besoin ; l'adresse de référence et la position peuvent tenir en une ligne.
- Filtre « ≤ 1 km » de l'écran Recherche (`DemoShell.tsx:687`) : doublon du rayon.
- Compteur par métier du panneau : doublon des puces de service de la feuille.
- « Liste des prestataires » + « Afficher » : le titre peut porter le nombre et le rayon (« 1 prestataire à moins de 2 km »).

## 3. Cinq changements proposés (après accord)
| N° | Changement | Preuve | Risque de régression |
|---|---|---|---|
| 1 | Rayon par défaut réduit (valeur de Romain) ; plus aucune relecture seule à 15, 30 ou 60 km. Personne dans le rayon : un message et un seul bouton « Élargir à X km », plus « Déposer une demande » | `DemoShell.tsx:76, 152-159` ; `carteLoaders.ts:82-84` | carte vide (registre du 23/11) : il faut un message clair ; `parcours-rapide.mjs:150-152` cite « aucun à moins de 15 km » et doit changer en même temps ; cache de connexion `warmClientMap` à aligner |
| 2 | Cadrage sur le cercle du rayon choisi (position + rayon), plus sur les 3 plus proches | `DemoShell.tsx:336-338` ; capture 1 | registre du 23/11 (fond vide sur iPhone, épingles hors écran) : garder le contrôle de rendu ; `LiveMap` est partagé : nouvelle option facultative, `/pro/carte` et l'adresse de référence inchangés |
| 3 | Élargir en un geste : 3 choix en pastilles (défaut, moyen, maximum) à la place du curseur à 6 crans ; la ligne d'état dit le rayon (« 1 en ligne à moins de 2 km ») ; retrait du filtre « ≤ 1 km » | capture 2 ; `DemoShell.tsx:52-55, 506-521, 687` | réglage déjà enregistré sur l'appareil (`ping_radius_idx`, registre du 28/11) : relire l'absence et les anciennes valeurs |
| 4 | Feuille : la liste d'abord. Adresse et position sur une ligne, ou derrière « Recentrer » | capture 3 ; `DemoShell.tsx:552-558` | règle d'or 4 : la phrase « Un seul relevé, jamais suivie ni partagée » reste visible au même niveau, à côté du bouton de position |
| 5 | SQL : un prestataire n'apparaît que si le client est dans SON rayon (`service_radius_km`), et rayon demandé plafonné au maximum de Romain | `064_position_floutee.sql:62` | rubrique Données SQL (à coller par Romain) ; prestataires sans rayon : valeur par défaut à fixer ; le texte « pas où les clients vous voient » de `/pro/carte` (`page.tsx:565`) devient faux et doit changer dans le même lot (session Prestataire) |

## 4. Utilisateurs des composants partagés (règle 7)
- `DemoShell` : `src/app/map/page.tsx` seulement.
- `LiveMap` : `DemoShell.tsx`, `src/app/pro/carte/page.tsx`, `AddressReferenceSheet.tsx` (lui-même utilisé par `DemoShell`, `/pro/dashboard`, `/client/profil`).
- `MapSheet` : `DemoShell.tsx`, `src/app/pro/carte/page.tsx`.
- `carteLoaders.ts` : les deux cartes et la connexion (cache).

## 5. À trancher par Romain (avant tout code)
Rayon par défaut et rayon maximum, mêmes valeurs côté client et côté prestataire. Aujourd'hui : client 15 km (puis 30 et 60), prestataire 25 km par défaut et 50 au plus. Note du 28/11 dans `A-FAIRE.md` : « 50 m, 2, 3, 5, 10 km ».

## 6. Suite du 4/12/2026 : nouvelle mesure, audit du prestataire, code (accord de Romain : « vas-y, code » ; rayon « de 5 mètres à 5 km »)
Entre-temps `main` avait déjà reçu (3/12 au soir, autre session) : rayon commun réglé sur l'appareil (`src/lib/proximity.ts`), barre « Ici / Mon adresse + curseur » (`MapScopeBar`), cadrage sur le cercle du rayon, plus d'élargissement automatique. Les propositions 1 à 3 étaient donc faites, avec un maximum de 20 km.

Mesure du 4/12 à 11 h 40 (production, mobile 390 x 844, comptes audit, lecture seule), captures `audit-carte-2026-12-03/avant-4-12/` :
| Écran | Constat mesuré |
|---|---|
| Client, ouverture | rayon 2 km, 1 épingle, carte au niveau du quartier ; mais 13 boutons sur la carte (5 la veille) ; la base était lue à 20 km (13 prestataires dont 12 à plus de 12 km) |
| Client, feuille à mi-hauteur | toujours aucun prestataire visible : « Revenir à la carte », adresse, « Utiliser ma position » passent avant la liste |
| Prestataire, ouverture | 11 boutons ; ligne d'état coupée (« Masqué · 1 demande à moins de 2… ») ; « Masqué » écrit 4 fois (ligne d'état, interrupteur 2 fois, titre de la feuille) |
| Prestataire, feuille à mi-hauteur | « Utiliser ma position » et sa phrase avant la demande ; la demande n'apparaît qu'en bas |
| Les deux | la même lecture part 2 fois (client) ou 3 fois (prestataire) à l'ouverture : non corrigé, voir A-FAIRE |

Codé le 4/12 :
1. Rayon commun de 5 m à 5 km (crans 5, 50, 100, 250, 500 m, 1, 2, 5 km ; 2 km au départ) : `src/lib/proximity.ts`. La base n'est plus lue au-delà de 5 km. Un réglage enregistré au-dessus de 5 km revient à 2 km.
2. Client : la liste d'abord dans la feuille ; adresse et position après la liste (la phrase « Un seul relevé, jamais suivie ni partagée » reste à côté du bouton) ; « Revenir à la carte » seulement quand la feuille cache la carte : `DemoShell.tsx`.
3. Client : filtre « ≤ 1 km » retiré de la Recherche (doublon du rayon).
4. Prestataire : la ligne d'état dit « 1 demande à moins de 2 km » (plus de coupure) ; « Visible / Masqué » est dit une seule fois, par l'interrupteur ; titre de feuille « N demandes autour de vous » : `src/app/pro/carte/page.tsx`.
5. Prestataire : les demandes d'abord dans la feuille, « Utiliser ma position » après (phrase conservée).

Non fait, à trancher :
- Le cran « 5 m » : les prestataires sont affichés à environ 50 m près et les demandes à environ 500 m près (flou voulu) ; en dessous de 50 m la carte sera presque toujours vide.
- La proposition SQL n°5 (rayon du prestataire dans `providers_nearby_public`) n'a plus d'objet : le rayon est maintenant celui de l'appareil. Reste l'annonce du prestataire, qui propose encore 5 à 50 km (`src/lib/listing.ts:35`) : à aligner ou à retirer.
