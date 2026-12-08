# Écarts entre la maquette de référence v11 et la maquette jouable (7/12/2026)

Contrôle en lecture seule, par recherche de texte (rendu visuel non vérifié).
Cause : la jouable a été construite d'après l'app du 7/12, pas d'après la v11 ; ce qui manque vient d'un recopiage incomplet.

## Changements demandés par Romain
Séquestre et versement 24 h (A-TRANCHER aa) · CESU client retiré (ac) · demandes = alertes · moyens de paiement client · pourboire sur la facture · « Client » · inscription prestataire en 5 étapes · barre du bas prestataire (29/11).

## Non demandés : régressions probables
| # | Où | v11 | Jouable |
|---|---|---|---|
| 1 | Client et prestataire | Écran « Avoir » après accord amiable (facture et virement ajustés) | Absent |
| 2 | Admin, litige | Geste PING, arrangement à l'amiable, avoir | Seulement « Rembourser » et « médiation » |
| 3 | Admin | Carte en direct (prestataires et demandes) | Page de texte |
| 4 | Client | Annulation tardive 15 % (prestataire en route) | Sans frais en route ; 100 % sur place (REGLES-METIER : 3 paliers) : à trancher |
| 5 | Prestataire | Écran « Proposer un tarif » et liste des propositions | Réduit à une contre-offre : à vérifier |
| 6 | Client | Pages « introuvable », « lien envoyé », « mission introuvable » | Absentes |
| 7 | Client | Thème sombre | Absent |
| 8 | Client | Écran de permission de localisation | Remplacé par « Où cherchez-vous ? » |
| 9 | Admin, fiche | (rien) | Bouton de suspension ajouté alors que l'app n'en a pas |
| 10 | Client | (rien) | Page « Crédit d'impôt immédiat » ajoutée (écrite « éteinte ») |

Présents et conformes : nouveau prestataire, prix figé, CGU, frise, Agenda, QR, client absent, GPS (« Je pars », « Je suis en intervention ici »), litige, pièces, DAC7.

## 8/12/2026 : reprise de la v11 (demande de Romain : « tu remets tout ce qui manque »)
Fait dans la maquette jouable (pas dans l'app) : client 52 pages, prestataire 42, admin 31.
Remis : accueil public, « Vérifiez votre boîte mail », « Votre position », « Choisir une ville », pages introuvables, Propositions reçues, « Serez-vous sur place ? », Suivi de mission, Avoir, PDF, Mon compte, « Laisser un commentaire » ; Proposer un tarif, Prestation, Qualification, Photo et présentation, Annuler la mission, Relevé annuel, recherche SIRET contrôlée, n° SAP contrôlé ; carte en direct, pièces à valider, fiche utilisateur, litige avec geste PING, arrangement amiable et avoir, nouveau et modifier un service, dossier de signalement, commissions et plafond d'impayés ; thème de la page (système, clair, sombre).
Contrôle complet à 360 et 430 px : 0 débordement, 0 texte < 13 px, 0 zone < 44 px, 0 erreur.

## À trancher par Romain (la v11 et les règles se contredisent)
1. Annulation par le client quand le prestataire est en route : v11 = 15 % de frais ; REGLES-METIER = sans frais avec motif sérieux. Appliqué : REGLES-METIER.
2. Paiement : v11 = virement sur facture, « rien n'est prélevé », séquestre interdit, commission virée par le prestataire sous 15 jours ; décision du 7/12 = séquestre. Appliqué : séquestre. La règle 6 d'ESSENTIEL dit encore « séquestre éteint ».
3. CESU préfinancé côté client (v11) : non remis (décision du 7/12).
4. « Sur devis » : REGLES-METIER le cite encore ; décision du 27/11 = supprimé. Appliqué : supprimé.
5. « Voir comme » de l'admin : v11 = lecture seule ; texte de l'app = actions réelles.
6. Page client « Crédit d'impôt immédiat » : absente de la v11, gardée (écrite « éteinte »).
7. Non repris : bouton central « Demander » et sélecteur de service en haut de la carte client (navigation à garder telle quelle) ; règle « un compte ne répond pas à sa propre annonce » ; filtre « vos métiers seulement » sur la carte du prestataire.
