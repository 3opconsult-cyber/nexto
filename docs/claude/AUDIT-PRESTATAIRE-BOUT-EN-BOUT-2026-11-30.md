# Audit prestataire de bout en bout (30/11/2026, 12 h à 13 h Paris)
Méthode : lecture du code, 50 tests de facturation locaux, `non-regression.sh` joué sur la production (déploiements de 10 h 45 encore en file : version en ligne = juste avant les derniers pushs), tests dans `/tmp/nr-*.out`.

## Résultat des tests en production
| Test | Résultat |
|---|---|
| inscription-erreurs, champs-visibles, parcours-rapide, reservation-etapes, facture-sections, carte-identite | VERT |
| tarifs-calcul, tarifs-migration-068 | VERT |
| **parcours A et B** (client sur place : Contacter, devis, accord, rendez-vous, commande, facture ; pro) | **VERT** |
| prestataire-ecrans | ROUGE, 4 KO : « réservation à accepter » introuvable dans l'agenda du pro et « En attente » dans celui du client. Le test cherche une réservation en attente déjà présente dans les comptes de test : elle a sans doute expiré (24 h). **Non conclu** : à rejouer avec une réservation fraîche |
| hors-ligne | ROUGE : « Je suis en intervention ici » restait bloqué. **Cause trouvée et corrigée** : la recherche du nom du quartier n'avait pas de délai maximal (`liveZone.ts`, délai de 4 s, poussé) |
Premier lancement : tout rouge parce que l'outil de test (Playwright) n'était pas relié, pas à cause de l'application.

## 1. Souscription simplifiée : faite
3 écrans (service et prix, adresse avec position obligatoire, présentation) + « Mon statut » facultatif (`/pro/statut`) depuis la jauge « Rassurez vos clients ». Vérifié par les tests d'erreurs et de champs. **Non vérifié** : un test dédié aux 3 nouveaux écrans, et la capture à l'écran.

## 2. Statuts du prestataire, TVA, documents : testé sur les PDF
50 tests OK : les 6 formes juridiques (micro, EI, EURL, SASU, SAS, SARL) en franchise (« art. 293 B », aucune ligne de TVA) ; assujetti à 20, 10 et 5,5 % (n° de TVA, jamais la franchise, « dont hors taxe / dont TVA ») ; particulier non immatriculé = « Reçu », jamais de TVA ni de SIRET ; indemnité de 40 € seulement pour un client professionnel.
**Écarts :**
- Un assujetti qui n'a **pas choisi de taux** reçoit une facture sans ligne de TVA (testé : pas de taux inventé). À corriger : taux obligatoire quand « assujetti » est choisi dans `/pro/statut`.
- Le taux est recopié sur la facture par la migration **067 (TVA)** : tant qu'elle n'est pas collée, la ligne de TVA ne s'affiche pas sur une vraie facture (non vérifié en base).
- **Numéros de migration en double** : deux fichiers 067 (TVA, litiges) et deux 068 (retour arrière des tarifs, prix libres). Risque d'ordre de collage. À renuméroter avant tout collage.

## 3. Document de déclaration CESU : non fait
Le CESU préfinancé s'affiche (« Accepte le CESU préfinancé », déclaratif). **Aucun document de déclaration CESU n'est produit.** Le reçu du particulier dit « À déclarer par l'intervenant ». Proposition : un « Récapitulatif pour déclaration CESU » (date, heures, montant, nom des deux parties) téléchargeable à côté du reçu, sans prétendre déclarer à la place du client (`docs/cesu-ce-qui-manque.md`). À faire.

## 4. Disponibilités : en place, non rejoué
Calendrier mensuel : on touche un jour, on coche des tranches de 2 h (8 h à 20 h) ou « Journée complète », puis « ce jour / toute la semaine / chaque même jour 4 semaines ». Un créneau réservé n'est jamais retiré. **Non vérifié à l'écran** dans cet audit.

## 5. Tarifs : en place, calcul vert
Forfait, horaire, devis, unités, prix libres (068) : tests de calcul VERT. Attention aux deux « 068 » (voir ci-dessus).

## 6. Choix des prestations par le client : un seul choix par réservation
Un prestataire peut proposer plusieurs prestations (ménage, repassage, mise en blanc). Sur sa fiche, chaque prestation est une ligne avec son prix et son bouton « Réserver » ; à la réservation (`mission/new`), le client choisit **une** prestation parmi des cartes (photo, nom, prix). **Pas de carrousel, pas de choix multiple.**
Proposition retenue : (a) carrousel horizontal de vignettes (photo, nom, prix, « Choisir ») en haut de la fiche, avec glissement ; (b) une réservation = une prestation, simple et déjà testée ; (c) plusieurs prestations dans une même commande = étape suivante (une commande par prestation, ou un panier : changement du modèle de données, à décider).

## 7. Chat, litiges, demandes reçues
Fait : bandeau « Ouvrir la commande » (ambre en cas de litige), litige avec contre-offre, annulation, règlement de 24 h, silence = payé. Parcours A et B (chat) en vert. **Non vérifié en production** : les écrans de litige (pas de test dédié), l'e-mail de litige clos.

## 8. Carte et demandes des clients
Le pro voit les demandes autour de lui, pas les autres prestataires. Les demandes affichées sont **floutées d'environ 500 m**, adresse jamais montrée (`requests_nearby`). Le point vert = adresse du profil (corrigé), **non vérifié sur une capture**. Le flou de 50 m des prestataires côté client (064) dépend du collage. Test carte-identite VERT.

## Reste à faire, dans l'ordre
1. Renuméroter les migrations en double (067, 068), puis coller le fichier unique.
2. Rejouer `prestataire-ecrans` avec une réservation en attente fraîche.
3. Taux de TVA obligatoire pour un assujetti.
4. Carrousel de prestations sur la fiche.
5. Récapitulatif pour déclaration CESU.
6. Capture réelle des écrans (point vert, accueil, missions, litige) pour validation visuelle.
