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
