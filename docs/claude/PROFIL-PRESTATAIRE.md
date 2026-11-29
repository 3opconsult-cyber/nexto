# Profil Prestataire (pro) (créé le 25/11/2026)
Session « PING · Prestataire ». Zone de code : `src/app/pro`, côté vendeur de `src/app/mission`, `src/components/ProMonthBlock.tsx`, `OrdersInProgress.tsx`, `MonAnnonceCard.tsx`, `VisibilitySwitch.tsx`.

## Ce qui est propre
Demandes autour de moi, bouton PING, Mon entreprise, annonce, tarifs (forfait / horaire / devis), disponibilités, pièces, visibilité Visible / Masqué, « Je pars », QR, « Je suis en intervention ici », revenus, paiements (IBAN).

## Règles
Adresse du client seulement mission confirmée ET payée ; seul le prestataire pose l'arrivée ; nouveau prestataire réservable tout de suite ; PING = mise en relation. Détail : `REGLES-METIER.md`.

## Argent
Renvoi : `REGLES-METIER.md` (Prix et facturation, Litige) ; sa facture et sa commission : `RUBRIQUE-FACTURATION.md`.

## Code
`src/lib/pricing.ts`, `billing.ts`, `presence.ts`, `arrival.ts`, `liveZone.ts`, `proNearby.ts`, `services.ts`. Tests : `prestataire-ecrans.mjs`, `parcours.mjs` (B).

## Si ton sujet touche une rubrique
Même tableau que `PROFIL-PARTICULIER.md` (Design, Facturation, Règles métier, Données SQL, Prospection et communication).

## État au 30/11/2026 (fin du bloc 2 bis, ordre de Romain : produire, pas d'attente)
**Fait dans le code, tsc et build verts, poussé, NON vérifié en production (de jour, Paris, à rejouer : `non-regression.sh`) :** point vert = adresse du profil avant GPS et ville mémorisée (`location.ts`), adresse validée avec position obligatoire à l'inscription ; carte « Rassurez vos clients » sur l'accueil du pro (`ProfileTrustCard.tsx`) ; « Supprimer mon annonce » avec confirmation (`pro/annonce`, efface texte et photos, garde missions, factures, tarifs, pièces) ; aperçu d'épingle (étoiles, avis, prestations réalisées) ; bandeau « Ouvrir la commande ». Faits par d'autres sessions : taux de TVA (067), GPS à « Je pars ».
**Sessions lancées le 29/11 (chacune lit son brief et ses lignes de A-FAIRE.md) :** Design (barre du bas du pro, page `/missions`, écran « Mission terminée »), Facturation (facture et récapitulatif allégés, « paiement en ligne bientôt »), Règles métier (litiges : contre-offre, annuler, règlement 24 h ; migration **068**), Prestataire (inscription en 3 écrans).
**SQL à coller par Romain :** `supabase/a_coller/PING-A-POUSSER-SUPABASE.sql` (061 à 067 dans l'ordre) ; 068 sera ajoutée par la session litiges.
**Reste pour la session suivante :** visibilité réglable 50 m à 5 km (A-TRANCHER x, décision Romain d'abord), vérification de jour de tout ce qui précède.

## État au 26/11/2026 (fin du bloc 2)
Maquette v14 validée par Romain (`docs/maquette/maquette-annonce-v14.html`). Audit : `AUDIT-ANNONCE-CARTE.md`.
**Bloc 1, poussé (non vérifié en production) :** carte vers `providers_nearby_public` avec repli ; filtre téléphone/e-mail/chiffres sur l'annonce ; facture « Reçu », indemnité 40 € aux seuls clients professionnels, lignes HT/TVA si `legal.tva_taux`, référence au pied.
**SQL écrit, à coller par Romain :** 064 (flou 50 m), 065 (numéros continus, références, CRM), puis 066 (prestations réalisées) : TOUT dans un seul fichier, `supabase/a_coller/PING-A-POUSSER-SUPABASE.sql` (061 à 066 dans l'ordre) ; `supabase/a_coller/README.md` lignes 19 et 20. Non touchées.
**Bloc 2, fait dans le code, tsc et build verts, NON vérifié en production (poussé de nuit, test de jour à jouer) :**
1. Résumé d'épingle (aperçu mobile, corrigé sur demande de Romain) : une ligne d'identité avec étoiles, nombre d'avis et nombre de prestations réalisées (migration 066 à coller ; sans elle, étoiles et avis seulement), AUCUN repère assurance/CESU/crédit d'impôt (tout est sur la fiche), un seul bouton fort « Réserver · prix », lien « Voir la fiche ». « Contacter » passe sur la fiche (reste visible dans l'aperçu si le pro est hors ligne). Fiche `/pro/[id]` : les lignes « Vérifications » deviennent un seul bloc « Repères » (identité, assurance, SIRET, Urssaf, CESU, crédit d'impôt si n° SAP, « Sans TVA » / « TVA applicable ») + phrase sur l'adresse. Aucune migration nécessaire : la fiche lit déjà `provider_profiles` ; la carte lit en plus `vat_status` et `sap_number` (`fetchProviderFlags`, repli si colonnes absentes). Le panneau ordinateur de la carte garde ses lignes « Vérifications » (non changé).
2. Bandeau « Ouvrir la commande » (`ChatOrderStrip.tsx`) sous l'en-tête du chat, des deux côtés, vers `/mission/[id]/commande` ; ambre « Litige en cours » si un litige est ouvert (lecture seule).
**Reste (bloc 3, dans cet ordre) :** (3) litige : règle VALIDÉE (A-TRANCHER v), CODÉ le 29/11, non vérifié en production : `SettlementRequest.tsx` (demande de règlement, refus motivé, annuler son litige), bouton « Faire une contre-offre » dans `AmicableSettlement.tsx`, migration `067_litige_reglement.sql` à coller (fichier unique), cron `/api/disputes/silence` (et appel dans `/api/bookings/expire`). Sans 067 l'app fonctionne comme avant. Ancien texte : Existe déjà (040) : proposer / accepter / refuser un montant (`AmicableSettlement.tsx`, RPC `propose_settlement`, `accept_settlement`, `decline_settlement`). Contre-offre = refuser puis proposer un autre montant (un bouton à ajouter). À écrire en migration 067 (à coller par Romain) : annuler son litige ; demande de règlement du pro avec échéance 24 h, refus motivé obligatoire, silence = accepté (exige une tâche automatique : voir AUTOMATISATION.md). Tranché par Romain le 27/11 : la règle des 24 h S'AJOUTE au délai `INCIDENT_WINDOW_H` (deux scénarios : fin de mission sans litige déclaré = payée ; litige avec réponse du pro (offre ou refus) et client silencieux = payée). Phrase à afficher dans la négociation : « En l'absence de réponse ou de motif, la prestation sera payée. » ; (4) parcours de publication en 3 étapes ; (5) supprimer son annonce (confirmation, sans toucher missions ni factures) ; (6) taux de TVA du prestataire assujetti : exige une migration neuve (colonne `vat_rate` sur `provider_profiles` + recopie dans `legal.tva_taux` par `invoice_pro_tax_status`, 039), à écrire en 066 et à faire coller par Romain, puis le champ dans l'onboarding. GPS à « Je pars » (A-TRANCHER u) : non décidé, non codé.
**À rejouer demain de jour :** `scripts/e2e/non-regression.sh` après déploiement (aperçu de carte, fiche, chat des deux côtés).
**Environnement :** `node_modules` était un lien vers lui-même (suivi par git) ; `npm ci` l'a remplacé par un vrai dossier. Cette suppression n'est PAS commitée.

## Audit d'ergonomie (28/11, complété 29/11)
`AUDIT-ERGONOMIE-2026-11-28.md`. Ordre : (1) bogue du point vert, (2) barre du bas et onglet Missions (avec Design), (3) accueil et jauge de profil, (4) inscription en 3 écrans, (5) facture allégée (avec Facturation), (6) visibilité réglable (A-TRANCHER x). Maquette d'abord, validation de Romain, puis code. Lignes précises dans `A-FAIRE.md`, section Prestataire.

## Bloc 3 : inscription en 3 écrans (29/11/2026, code, tsc + build verts, NON vérifié à l'écran ni en production)
`src/app/pro/onboarding/page.tsx` : (1) service(s) en tuiles à pictogramme SVG + prix de chaque service sur le même écran ; (2) adresse validée AVEC position (obligatoire, c'est le point vert) + téléphone ; (3) présentation + case CGV / contrat de commission + « Publier ». Brouillon `ping_pro_draft` conservé (un ancien brouillon de 7 étapes se relit, ses champs de statut sont ignorés), « Plus tard » conservé. À la création : `legal_status = particulier`, aucune autre colonne de statut écrite ; en modification, aucune colonne de statut n'est envoyée (rien n'est écrasé). `?retour=` est lu en modification.
`src/app/pro/statut/page.tsx` (« Mon statut ») : statut, entreprise (recherche SIRET), forme, TVA (`vat_status`, `vat_number`, `vat_rate`), CESU, SAP, site ; écriture avec repli `PRO_STATUS_COLUMNS` si la base ne connaît pas les colonnes. `/pro/onboarding?etape=statut` y renvoie. Carte « Rassurez vos clients » (`ProfileTrustCard.tsx`) : ligne « Mon statut » (faite si forme juridique, TVA ou SIRET renseignés, ou statut confirmé sur l'appareil : `src/lib/proStatusDone.ts`).
Pas touché : migrations 064 à 068, `BottomTabBar.tsx`, facture. Reste : test de jour, colonne « statut confirmé » pour un particulier (migration).

## Bilan du profil prestataire au 26/11/2026 (lu dans le code, non vérifié en production)
**Pièces, en place :** pièce d'identité, assurance RC Pro, justificatif SIRET/Kbis, diplôme (facultatif), SAP, RIB (`src/lib/documents.ts`). Fichiers dans le bucket privé `documents` (lisible par le propriétaire et l'admin). Statut par pièce (en contrôle, valide, refusée avec motif), date de fin de validité, alertes d'expiration et de refus (`pieces.ts`), alerte admin (057). Mise à jour par le pro depuis « Mes pièces ». Le numéro de la carte d'identité n'est pas stocké, seulement la photo : voulu (RGPD).
**IBAN :** saisi et contrôlé (format) dans `provider_private` (025), pour les virements ; il sert au séquestre plus tard.
**Pour valider le prestataire côté PING (hors paiement) il reste :** (1) filtre sur l'annonce, parcours en 3 étapes, suppression d'annonce (cette session, après accord sur la maquette v14) ; (2) flou de 50 m de la position, urgent (Données SQL, A-TRANCHER w) ; (3) pastille admin des pièces refusées non vue (D-09) et Décision PING non jouée (D-05), côté Admin ; (4) absence réelle et clôture sur preuve non rejouées (D-10) ; (5) GPS précis iPhone, Masquer en écriture réelle (non vérifié).
**Manque connu, deux sujets confiés à la session « PING · Paiement et médiation » :** moyen de paiement (prestataire de paiement non choisi, séquestre éteint) et médiateur.

## À faire et notes
Voir `A-FAIRE.md`, section Prestataire.
