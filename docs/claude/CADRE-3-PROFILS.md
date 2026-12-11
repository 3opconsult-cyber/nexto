# Cadre de travail : 3 profils (décision de Romain, 6/12/2026)
Source : message de Romain du 6/12/2026 dans la conversation Prestataire. Ce fichier fait foi pour l'organisation des conversations et pour les règles ci-dessous. On ne repart pas de zéro : l'existant est repris, corrigé, simplifié (« less is more »).

## Organisation
Trois profils, une conversation par profil : **PING · Client** (ancien « Particulier », le mot « particulier » n'est plus employé), **PING · Prestataire**, **PING · Admin**. Chaque profil a ses règles propres et applique les règles communes. Les conversations « bloc » ou « correctifs » d'un profil sont archivées ; leur travail est dans le dépôt et dans `A-FAIRE.md`.
Méthode : tout changement d'écran passe par une maquette validée par Romain, puis le code, puis une page de contrôle avant / après. Une maquette de bout en bout par profil (Client, Prestataire) est le prochain livrable.

## Règles communes
1. PING est une recherche de proximité autour de l'endroit où l'on se trouve. Le bouton PING relit la carte pour voir ce qu'il y a autour, à chaque déplacement.
2. Rayon : 5 m, 50 m, 100 m… jusqu'à 5 km. Rien au-delà pour l'instant : le but est de créer des paires de proximité.
3. Tout passe par le chat : commande, négociation, litige, QR code ou code de validation (personne sur place ou absente), horodatage. Pas de fiche « ordre de mission » séparée.
4. Planning : depuis le planning, une mission en cours, à venir ou terminée ouvre directement son chat.
5. Aucune coordonnée sur la fiche publique ni avant le paiement de la transaction : téléphone, e-mail, site, Facebook, Instagram, Snapchat. Les échanges restent dans le chat.
6. Paiement : la commande est payée, la somme va sur le compte séquestre jusqu'à la réalisation. Scénarios « si » (pas de réponse, pas venu, absent) : reprendre ceux qui existent, compléter seulement s'il en manque.
7. Aucune valeur par défaut fausse : jamais de position ou d'adresse affichée que la personne n'a pas donnée (Grasse affichée comme repère de Romain, qui est à Vence : erreur à corriger).

## Client
- La carte du client montre les prestataires (les offres de la plateforme). Jamais les demandes.
- Arriver sur la carte, choisir vite le cercle de recherche, lancer un PING.
- Deux façons de trouver : (a) déposer une annonce pour être contacté ; (b) **créer une alerte** (fonction oubliée, à faire) : selon des critères (prestation, prix, ou les deux), le client reçoit la fiche du prestataire proche qui correspond, chez lui ou ailleurs.
- Commande simple : ouvrir la fiche, choisir la prestation, affiner selon ce que le prestataire propose, valider, payer.
- Un client qui fait intervenir plusieurs prestataires (exemple : agence immobilière) doit voir ses interventions sur un planning visuel.

## Prestataire
- La carte du prestataire montre sa visibilité, son rayon d'action et les demandes en ligne. Jamais les autres prestataires.
- Il choisit son rayon de visibilité (5 m à 5 km), choisit son profil, met en avant ce qu'il sait faire.
- Même simplicité que côté client pour le planning, l'annonce, la réponse à une annonce, le chat.

## Admin
Règles propres à écrire avec Romain (non décrites le 6/12).

## Écarts connus au 6/12 (à traiter par maquette, pas encore corrigés)
- Le rayon réglé sur la carte est le même réglage pour le client et le prestataire (`src/lib/proximity.ts`, gardé sur l'appareil) : les deux profils sont mélangés. Le rayon de visibilité du prestataire n'est pas enregistré sur son profil (la colonne `service_radius_km` est en kilomètres entiers : migration nécessaire).
- Position inconnue : la carte se place sur Grasse (`FALLBACK_POS`) et écrit « Vous êtes ici ».
- « Créer une alerte » n'existe pas.
- Des écrans de mission existent hors du chat (`/mission/[id]/jour`, `/mission/[id]/commande`) : à confronter à la règle 3.
- Planning visuel multi-prestataires du client : non vérifié.
- Séquestre : écrit, éteint (ESSENTIEL règle 6).

## En suspens, repris des conversations archivées
- Tarifs : donner au compte Supabase connecté à Claude l'accès au projet `wmiawwaxwlvascyflpba`, ou coller les migrations 065 à 068.
- Pull requests ouvertes : n°31 (paiements, annonce suspendue, bandeau), n°28, n°17, n°7, n°5.
- Annonce : zone d'intervention encore proposée de 5 à 50 km (`src/lib/listing.ts:35`).
- `node_modules` suivi par git : à retirer du suivi (question restée sans réponse).
