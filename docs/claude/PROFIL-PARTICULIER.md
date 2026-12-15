# Profil Particulier (client) (créé le 25/11/2026)
Session « PING · Particulier ». Zone de code : `src/app/map`, `src/app/client`, `src/app/mission` (côté acheteur), `src/app/agenda`, `src/app/messages`, `src/components/DemoShell.tsx`, `FindSheet`, `MapSheet`.

## Ce qui est propre
Carte centrale (Waze, feuille repliable), « Trouver un prestataire » en 4 appuis, réservation en étapes, annonce, agenda (jour cliquable, Terminées), messages, favoris, avis, parrainage (compteurs), profil et adresse de référence.

## Règles
Annulation en 3 paliers ; réservation à accepter par le prestataire ; client ne pose jamais l'arrivée ; GPS seulement pour centrer la carte. Détail : `REGLES-METIER.md` (sections Réservation, Langage).

## Argent
Renvoi : `REGLES-METIER.md` (Prix et facturation) ; factures reçues : `RUBRIQUE-FACTURATION.md`. Rien recopié.

## Code
`src/lib/location.ts`, `booking.ts`, `cancellation.ts`, `agenda*.ts`, `messagesList.ts`. Tests : `scripts/e2e/parcours-rapide.mjs`, `reservation-etapes.mjs`, `agenda-historique.mjs`, `carte-identite.mjs`.

## Si ton sujet touche une rubrique
| Sujet | Rubrique |
|---|---|
| style, espacement, boutons | Design (COMMUN.md) |
| facture reçue, résumé annuel | Facturation |
| règle d'annulation, de litige | Règles métier |
| table, RLS, SQL | Données SQL |
| texte public, vidéo | Prospection et communication |

## État au 3/12/2026 (soir)
- En ligne (vu sur capture de la production, mobile 390 px) : barre « Ici / Mon adresse » + curseur de rayon de 50 m à 20 km (2 km au départ, `src/lib/proximity.ts`, commun avec la carte du prestataire) ; services en pastilles sur la carte (un ou plusieurs) ; la carte cadre le cercle du rayon à chaque changement ; zones « en intervention ici » limitées au rayon ; bouton « Revenir à la carte » dans la liste ; plus d'élargissement automatique.
- Commande (`/mission/new`) : un seul prix « tout compris », plus de détail des frais, conditions générales en lien.
- Tests rejoués en production le soir : `parcours-rapide.mjs` (35 OK), `reservation-etapes.mjs` (OK). `non-regression.sh` complet : à rejouer de jour.
- Fin de mission (note, 5 photos, heures en plus, geste commercial) : base prête (migration appliquée, fichier à renommer 069), écrans sur la branche `claude/a-faire-a-classer-fin-mission` (demande n°28), PAS en ligne. Scénario Martine Test / Romain Test : pas joué.
- Demandes n°29 (audit) et n°30 (carte de proximité) : contenu de la n°30 repris et mis en ligne ; les deux peuvent être fermées.

## État au 6/12/2026 (profil renommé « Client »)
- En ligne, vu en production (compte de test) : la carte s'ouvre sur l'adresse du profil (« Mon adresse »), même avec une position ailleurs ; « Ici » passe à la position ; curseur de 5 m à 10 km ; plus aucune ville par défaut dans le code client (sans adresse ni position : « Où cherchez-vous ? », NON VÉRIFIÉ à l'écran, le compte de test a une adresse).
- En ligne, non vu à l'écran : agenda, un appui sur une mission ouvre son chat ; compte rendu de fin de mission (note, 5 photos) dans le chat du prestataire ; avis masqué pendant un litige. Migration correspondante : `069_cloture_note_photos_geste.sql` (déjà appliquée en base le 30/11).
- Tests du 6/12 en production : `parcours-rapide.mjs` 36 OK, `agenda-historique.mjs` 30 OK.
- Maquette du parcours client (validée par Romain le 6/12 sauf points ci-dessous) : https://claude.ai/artifact/8RpzGiCkbmA2rVht169Fxo
- Reste à faire, dans l'ordre : pastilles de rayon à la place du curseur ; « Créer une alerte » (table, écran, e-mail par Resend) ; vue semaine de l'agenda pour plusieurs prestataires ; commande en 3 choix courts ; code et QR dans le chat (écrans `/jour` et `/commande`) ; fiche : retirer « Statut et paiement » et « jusqu'à 15 km » ; geste commercial à brancher dans `/admin` ; séquestre et empreinte bancaire (en attente du choix de l'établissement de paiement) ; carte du prestataire : même règle « jamais de ville par défaut » (`src/app/pro/carte`, session Prestataire).

## État au 13/12/2026 : « Devenir prestataire »
- Cause du blocage de Sarah Miller (compte client, `is_pro` faux, aucune fiche prestataire en base) : à l'étape 2 sur 3 de `/pro/onboarding`, « Continuer » restait grisé tant qu'une case « Je confirme que mon adresse et mon téléphone sont exacts » (placée en bas d'écran) n'était pas cochée. La base enregistre bien (écriture rejouée avec les droits d'un compte client, annulée).
- Corrigé et en ligne : case retirée, « Continuer » retrouve l'adresse du compte et passe à la suite. Vu en production avec le compte de test `qa.martine.test@qa.ping-test.invalid` (client puis prestataire visible, retour à l'espace client, mode client à la carte). Sarah Miller : non rejoué avec son compte, non vérifié.
- Non traité : « Mes factures » pris pour l'écran des pièces ; confirmations après dépôt de pièce ; message « Vérifiez votre connexion » (voir `AUDIT-ENREGISTREMENT-2026-12-13.md`).

## À faire et notes
Voir `A-FAIRE.md`, section Particulier.

## État au 15/12/2026 : réservation en 4 étapes (demande de Romain, captures 18:36)
- Constat : une seule page longue (prestation, date, fréquence, adresse, paiement, prix), le sélecteur de date coupé par le bouton collant, un « 2 € » sans calcul, aucun moyen de revenir en arrière.
- Fait (code `src/app/mission/new/page.tsx`, tsc + build verts, vu en local sur le compte d'audit, non vérifié en production) : assistant en 4 étapes, une seule visible. 1 Votre commande (prestation, quantité ou heures, autres prestations, ligne « 7 fenêtres × 2 € = 14 € »), 2 Quand ? (date ou créneau, fréquence), 3 Où et précisions (adresse, message, paiement), 4 Récapitulatif (lignes avec « Modifier », prix figé, conditions, « Confirmer »). Barre de progression, titre et « Étape N sur 4 » en tête ; pied collant avec « Total tout compris » toujours visible, « Retour » et « Continuer » ; « Continuer » contrôle seulement l'étape en cours.
- Inchangé : prix figé, aucune carte bancaire, « Rien n'est débité à la réservation, vous réglez après l'intervention, sur facture » (séquestre ÉTEINT, D-19). Ordre « payer puis confirmer » ou « confirmer puis payer » : décision à prendre par Romain quand le paiement en ligne sera allumé.
- Tests mis à jour : `reservation-etapes.mjs`, `reservation-reelle.mjs`, `parcours-rapide.mjs`.
- Reste : la pastille ronde « maison » flottante recouvre le contenu (composant global, session Design) ; le toast « Notez … » recouvre le pied de page.
