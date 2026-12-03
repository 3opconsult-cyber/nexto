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

## À faire et notes
Voir `A-FAIRE.md`, section Particulier.
