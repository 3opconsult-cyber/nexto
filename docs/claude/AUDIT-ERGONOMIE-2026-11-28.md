# Audit d'ergonomie : parcours prestataire, carte, visibilité (28/11/2026)
Demande de Romain : « trop complexe, pas fluide, trop d'informations ; inscription, pièces, facture, agenda, carte, GPS, point vert, visibilité ». Méthode : lecture du code et comptages. **Rien n'est vérifié à l'écran** ; les causes du point vert et du GPS sont des hypothèses à confirmer sur une capture de Romain.

## 1. Inscription du prestataire : trop longue (mesuré dans le code)
- Étapes : **7 pour un professionnel** (service, tarif, statut, entreprise, forme juridique, adresse, présentation), **5 pour un particulier** (`stepsFor`, `pro/onboarding/page.tsx`). Une seule page de 613 lignes, un brouillon enregistré à chaque étape.
- Puis, **sur une autre page**, les pièces : 4 dans le parcours (identité, assurance, justificatif SIRET/Kbis, diplôme facultatif) et 2 de plus ensuite (SAP, RIB). Chaque pièce pose une question « Avez-vous… ? » avant de proposer le dépôt.
- Total estimé pour un professionnel : environ **11 écrans et 25 à 35 appuis** avant d'être prêt (non mesuré avec un chronomètre).
- Constat : la forme juridique, le SIRET, le TVA et le CESU sont demandés avant que le pro ait vu un seul client. Ce sont des questions de comptable, pas de démarrage.

## 2. Pièces d'identité et assurance : peu visibles
- Elles sont hors du tunnel d'inscription (« Mes pièces », `/pro/documents`). Romain ne les a pas trouvées : le pro non plus risque de ne pas les voir.
- Rien n'indique, sur l'écran principal du pro, « il vous manque 2 pièces ». (Des alertes d'expiration existent dans `pieces.ts`, mais ce n'est pas une étape visible.)

## 3. Carte bleue : absente volontairement
- Le paiement en ligne est **éteint** (règle 6 : séquestre écrit, éteint ; D-19, aucun prestataire de paiement choisi). Il n'y a donc nulle part où saisir une carte. Le prestataire reçoit par virement SEPA (IBAN saisi dans `/pro/paiements`).
- À dire clairement dans l'app tant que c'est éteint (une ligne « Paiement en ligne bientôt »), sinon l'écran semble incomplet.

## 4. Carte du prestataire
- Le pro voit **les demandes autour de lui**, pas les autres prestataires : conforme à la règle de Romain. Pour voir ses concurrents, il doit passer en mode client (bascule dans le menu).
- **Point vert « au milieu de nulle part »** : le centre de la carte est choisi dans cet ordre (`useInitialPosition`, `location.ts`) : ville choisie mémorisée sur l'appareil, puis GPS si l'autorisation était déjà donnée, puis adresse du profil (`provider_profiles.lat/lng`), puis repli sur Grasse. Hypothèses :
  1. un choix de ville ou de GPS gardé dans le navigateur passe avant l'adresse du profil ;
  2. si `lat/lng` du profil est vide (adresse saisie sans validation), la carte retombe sur Grasse ;
  3. la lecture GPS peut échouer sans message clair.
  À vérifier avec la capture de Romain et le compte concerné.
- **GPS qui ne fonctionne pas** : en cas d'échec (`denied`, `timeout`, `unavailable`) le code renvoie une raison, mais l'écran ne guide pas assez vers une solution (réglages du téléphone, saisie d'adresse). Non vérifié sur iPhone réel (déjà noté dans A-FAIRE).
- **Rayon** : les pastilles 5 / 10 / 15 / 25 / 50 km règlent la zone des demandes que le pro VOIT, pas la zone où il est VU. Les deux se confondent dans la tête de l'utilisateur.

## 5. Visibilité : le curseur 50 m à 5 km n'existe pas
- Aujourd'hui : un interrupteur Visible / Masqué (`VisibilitySwitch.tsx`), à position fixe (adresse du profil), floutée à ~50 m côté client (migration 064, à coller).
- Aucune colonne ni écran pour une **portée de visibilité** ni pour « être visible à ma position du moment ».
- L'objectif de Romain (encourager les pros à se géolocaliser pour apparaître sur la carte) est une **fonction nouvelle**, pas une simplification. Elle touche la règle 6 (GPS seulement pour « client absent » et « Je suis en intervention ici ») : **décision de Romain nécessaire avant de coder** (nouvelle exception ?).

## 6. Facture et agenda : lourds
- Récapitulatif de mission (`MissionRecap.tsx`) : 7 sections et 22 lignes de détail dans un même écran ; facture : `facture/page.tsx` 401 lignes, `FacturesList.tsx` 356 lignes. La maquette v14 (écran 7) montre l'objectif : enseigne, numéro, prestation, total, TVA ; mentions légales repliées ; deux boutons (Télécharger, Envoyer).
- Agenda : une page de 548 lignes ; la pastille de session, l'alerte « autre espace » et la ligne d'état sont déjà notées en A-FAIRE (Particulier).
- Fiche de profil du pro : les « vérifications » en trois grandes lignes ont été regroupées en un bloc « Repères » (bloc 2, poussé, non vérifié en production).

## Propositions, par ordre de gain (5 au plus)
1. **Inscription en 3 écrans** : (1) service et tarif, (2) adresse avec position, (3) présentation et « Publier ». Statut juridique, SIRET, TVA, CESU, pièces : plus tard, depuis un bandeau « Complétez votre profil : 2 pièces manquantes » sur l'écran principal. (C'est le point 4 du bloc 3, publication en 3 étapes.)
2. **Un bandeau de progression du profil** sur le tableau de bord du pro : pièces, assurance, IBAN, avec un bouton par manque. Les pièces deviennent visibles.
3. **Carte du pro** : afficher en clair l'origine du point (« Votre adresse », « Votre position », « Position par défaut : Grasse ») avec un bouton « Corriger », et un message d'aide quand le GPS échoue. Séparer visuellement « zone où je vois les demandes » de « zone où je suis visible ».
4. **Facture et récapitulatif** : reprendre l'écran 7 de la maquette v14 (une ligne par info, le reste replié).
5. **Visibilité à portée réglable** : à trancher d'abord (règle GPS), puis maquette, puis colonne en base.

## Questions pour Romain (réponse courte)
- Valider l'ordre 1 à 5 ?
- Le GPS à portée réglable (50 m à 5 km) : exception à la règle 6 oui ou non ? (lié à A-TRANCHER u)
- Le point vert : sur quel compte et sur quel téléphone ? Une capture suffit.

---
# Complément du 28/11 (précisions de Romain)
**Objectif posé : 10 sur 10 en fluidité et en usage.** Pas seulement moins de clics : un visuel simple, clair, explicite (images et pictogrammes SVG, comme pour les prix), une navigation intuitive.

## A. Point vert (corrigé)
Le point vert est le **point fixe de référence lié à l'adresse du profil**, pas le GPS. Il ne doit jamais retomber sur Grasse. Constats dans le code (`useInitialPosition`, `location.ts`) :
- la carte du pro suit le GPS ou une ville mémorisée **avant** l'adresse du profil : le point de référence n'est donc pas stable ;
- tant que l'adresse n'est pas lue, la position vaut Grasse (repli) : le point peut s'y afficher un instant, et y rester si `provider_profiles.lat/lng` est vide ;
- l'inscription accepte une adresse **sans position exacte** (« continuer sans position ») : `lat/lng` reste alors vide, donc Grasse.
À faire : point de référence = adresse du profil, toujours dessiné à part (halo ~50 m) ; le GPS n'est qu'une aide ponctuelle (« Je suis en intervention ici »). Adresse obligatoire **validée** (avec position) pour publier.

## B. Paramétrage du pro = rassurer le client (à mettre en avant)
Principe : « plus vous remplissez, plus vous rassurez votre futur client ».
- Un **indicateur de profil** (jauge « Profil à 60 % ») sur l'écran d'accueil du pro, avec un pictogramme et un bouton par élément manquant : pièce d'identité, assurance, justificatif, photo, présentation, SAP.
- Chaque ligne dit le gain en une phrase : « Assurance renseignée : les clients vous choisissent plus souvent » (langage déclaratif, jamais « garanti »).
- La fiche publique reprend ces mêmes repères (bloc « Repères », déjà poussé).

## C. Barre du bas du pro : fonctions maîtres en accès direct
Aujourd'hui (`BottomTabBar.tsx`) : Demandes, Messages, **Mission** (bouton rond, seulement quand il y a une mission du jour), Agenda, Entreprise. Il n'y a pas d'« Accueil », et le bouton central disparaît sans mission.
Proposition : **Accueil · Agenda · [bouton vert central] · Missions · Messages**.
- **Bouton vert central, toujours présent** : scanner le QR code / saisir le code chez le client / valider la prestation (les actions de la mission du jour). Sans mission du jour : il propose « Aucune mission aujourd'hui » et mène à Missions.
- **Missions** : un seul onglet avec trois vues, **En cours · À venir · Terminées**. Toucher une mission ouvre sa fiche, avec un bouton « Chat » bien visible.
- Une mission terminée affiche un écran « Mission terminée » (récapitulatif, facture, avis), pas un écran vide.
- Demandes autour de moi, Entreprise, Revenus passent dans **Accueil** (tuiles avec pictogrammes), pas dans la barre.
Ces vues existent déjà dans l'Agenda (onglets « En cours, Calendrier, Terminées, Factures », `agenda/page.tsx` l.33) : il s'agit surtout de les **rendre visibles** depuis la barre, pas de tout réécrire.
**Règle du projet à respecter :** « menu à 4 entrées, jamais une de plus » concerne le menu, la barre du bas a 5 emplacements : à confirmer avec Design avant de toucher `BottomTabBar.tsx` (composant partagé, session Design, voir `COMMUN.md`).

## D. Ordre proposé (mis à jour)
1. Point vert fixe + adresse validée obligatoire (bogue, le plus urgent).
2. Barre du bas pro et onglet Missions (navigation).
3. Accueil du pro avec jauge de profil et tuiles à pictogrammes.
4. Inscription en 3 écrans.
5. Facture allégée (maquette v14 écran 7).
6. Visibilité réglable 50 m à 5 km : après décision GPS (A-TRANCHER u).
Tout ce qui précède : **maquette d'abord** (comme la v14), validation de Romain, puis code.
