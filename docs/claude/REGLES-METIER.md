# Règles métier PING (vérifié le 21/11/2026 contre CLAUDE.md et le code)
Format : règle -> fichier de code qui l'applique. Détail : HISTORIQUE.md. Contradictions : A-TRANCHER.md.

## Produit
- **But de PING (Romain, 28/11/2026)** : réduire la distance entre le souhait et l'action. Voir la personne, sa disponibilité, réserver et payer tout de suite ; remboursement si le prestataire ne vient pas ; de quoi faire un recours si la prestation n'est pas bonne. La carte ne se remplit pas pour se remplir : on regarde d'abord tout près (rayon réglable de 50 m à 10 km : 50 m, 2, 3, 5, 10 km), on n'élargit que si le client le demande.
- **Prestataire en déplacement** : il est visible (« Ici aujourd'hui ») et voit les annonces actives autour de lui.
- **Alerte du client (à construire)** : en lançant un PING, le client peut demander à être prévenu des prestataires susceptibles de répondre, pour constituer une liste de prestataires potentiels.
- Mono-produit : ménage, repassage, nettoyage (+ vitres en base, non proposé). Catalogue extensible en données -> `src/lib/trades.ts`, table `service_catalog` (050).
- Deux côtés sur un même compte : particulier et prestataire ; mode en `localStorage('ping_mode')` -> `src/lib/mode.ts`, `DesktopShell.tsx`, `NavDrawer.tsx`.
- Menu à 4 entrées identiques dans les deux espaces ; ne plus ajouter d'entrée, ajouter une ligne Hub -> `src/components/Hub.tsx`.
- Application non visitable sans compte (03/11) -> `AuthGate` (layout).
- Accès `/demo` et `/admin` servis par rewrites : ne pas casser -> `next.config.js`.

## Prix et facturation
- Prix validé au paramétrage ; seul un litige le rouvre ; « Proposer un tarif » absent après devis accepté -> chat `src/app/mission/[id]/chat`.
- 3 modes de prix : forfait, horaire, sur devis (enum `pricing_type` inclut `devis`) ; forfait + heures incluses + dépassement horaire -> `src/lib/billing.ts` (`computeFinalAmounts`), SQL `_presence_amounts` (038).
- Heure entamée due après N min (réglage `billing_hour_threshold_minutes`, 10 min depuis le 03/11) ; horaire pur min 1 h ; forfait seul jamais ajusté -> `billedHours()` `src/lib/pricing.ts`.
- Commission réglable en base, jamais en dur : `app_settings` `commission_buyer_rate` / `commission_seller_rate` ; valeur au 26/10 : 8 % + 17 % -> `getRates()` `src/lib/pricing.ts`, écran `/admin/commission`.
- Taux figés sur la transaction (`buyer_fee_cents`, `seller_fee_cents`) ; un changement ne touche que les réservations futures.
- Modèle 3 factures : le prestataire facture sous son en-tête, PING émet 2 commissions au taux réellement appliqué ; chacun ne voit que sa commission -> `generate_invoices` (SQL), `src/lib/invoice-pdf.ts`, `/mission/[id]/facture`.
- Frais et commission PING inchangés après un avoir (047, `commission_on_credit = false`).
- Factures PDF : `pdfSafe()` (espace fine des milliers) -> `src/lib/invoice-pdf.ts`.

## Réservation, présence, annulation
- Réservation directe à accepter par le prestataire (24 h ou 2 h avant le RDV) ; adresse, QR, « Je pars » seulement après acceptation -> `src/lib/booking.ts` (052).
- Adresse exacte au prestataire seulement si mission confirmée ET payée (tant que paiement en ligne éteint : tarif validé) ; sinon distance seule -> `transactions.price_confirmed`, `addressUsable()`, `maskAddress`, RPC `requests_nearby`.
- Adresse proposée autre que celle du profil : `a_valider`, vue sans numéro, le pro accepte/refuse (023) -> `src/components/AddressChoice.tsx`.
- Nom de l'interlocuteur : RPC `transaction_counterparts` / `review_rater_names`, jamais un embed sur `profiles` (RLS self-read).
- Seul le prestataire pose l'arrivée, jamais le client ; preuve du client obligatoire (038, 048) -> `src/lib/presence.ts`, `src/lib/arrival.ts`.
- Annulation client en 3 paliers tenus par la base (gratuite / motif sérieux / frais totaux avec double confirmation) -> `cancel_booking` (056, correctif 060), `src/lib/cancellation.ts`.
- Annulation après arrivée possible aux frais totaux + alerte `cancel_after_arrival` (décision 20/11) ; prestataire : motif obligatoire, jamais de frais.
- Prestataire absent après `no_show_minutes` (30) : annulation sans frais, remboursement 100 %, alerte -> `declare_provider_no_show`.
- Report : gratuit > 24 h avant, sinon accord obligatoire -> `propose_reschedule` / `accept_reschedule`.
- Client muet après `client_silence_hours` (2) : clôture sur preuve du prestataire -> `close_on_proof`.
- Contrainte : aucune mission avec soi-même -> `transactions_buyer_ne_seller`.

## Litige, argent
- Litige = dossier dédié `/litiges/[id]` (tables `disputes`, `dispute_messages`), miroir dans le chat (059b) ; statuts `open` / `resolved` / `rejected`.
- Délai d'incident 24 h après la fin, ensuite paiement libéré, plus de litige ; jamais de remboursement à la main après versement (055, `src/lib/incident.ts`).
- Arrangement à l'amiable = avoir + virement ajusté (040) ; « Décision PING » par un admin (054, `ping_decide_dispute`).
- Virement SEPA d'abord (025) : le client paie la prestation directement au prestataire, ses frais à PING, le pro sa commission à PING -> `src/lib/transfers.ts`.
- Séquestre (Stripe, Mangopay, Lemonway) écrit mais ÉTEINT ; `transactions.status` jamais `held/released/refunded`, l'argent vit dans `payment_status` -> `src/lib/payments/`.
- Versement par le serveur ou un admin seulement ; `PAYMENT_RELEASE_MODE=manuel` coupe l'automatique.
- Pare-feu des commissions : dette `commission_debts`, suspension au-delà de `unpaid_ceiling_cents` -> `src/lib/payments/firewall.ts`.
- Avance immédiate Urssaf : code prêt, ÉTEINT -> `src/lib/urssaf/`. CESU phase 1 : le client gère son crédit d'impôt (`docs/cesu-ce-qui-manque.md`).

## Langage, GPS, données
- Langage déclaratif : « pièce fournie », « assurance renseignée » ; jamais « certifié » ni « garanti ». Exception 03/11 : « profil vérifié par PING » seulement si pièce d'identité `valid` non expirée (042).
- Nouveau prestataire réservable tout de suite (18/11) : badge « Nouveau / pièces en cours de contrôle », PING = mise en relation, pas garant.
- Pas d'emoji : pictogrammes SVG inline ; ✓ ✕ ★ ← → tolérés. Aucun emoji dans les messages système en base.
- GPS seulement : (0) calcul de la durée à « Je pars », sur demande du prestataire, position lue une fois et non conservée (27/11/2026) -> `DepartureBar.tsx` ; (1) validation « client absent » (photo horodatée + GPS, consentement) ; (2) option « Je suis en intervention ici » : floutée, 12 h, arrêt à tout moment, jamais l'adresse du client -> `src/lib/liveZone.ts`, 058.
- Messages système : toujours `systemSender()`, jamais `sender_id: null` -> `src/lib/systemMessage.ts`.
- E-mails : jamais le texte du message ni l'adresse ; 1 e-mail par mission et destinataire / 10 min -> `src/lib/notifyServer.ts`.

## PING Matching (Romain, 11/12/2026)
- Vision : après le ménage, PING s'ouvre à d'autres métiers et prestations ; le matching est aussi une option de RENCONTRE et de RECRUTEMENT. Le critère reste donc large (le service d'abord), jamais affiné au point de bloquer la rencontre.
- Le client garde des critères : services (ou tous), rayon, prix maximum FACULTATIF (jamais de prix minimum). Un seul jeu de critères, activable ou en pause.
- Le matching se fait CÔTÉ SERVEUR (`ping_match`, migration 073), quand le client active son PING (ouverture de la carte, bouton PING, « Lancer un PING »). Le point du client est celui de sa carte (adresse du profil d'abord, règle 9) ; celui du prestataire est sa position déclarée. NI le client NI le prestataire ne voit la position ou la distance de l'autre : la fiche dit « dans votre zone ».
- 3 fiches « à voir » au plus à la fois. Sur une fiche : Garder (pour plus tard) ou Passer. Une fiche passée ne revient pas avant `match_repass_hours` (24 h par défaut, réglable dans `app_settings`), puis peut être présentée de nouveau. Une fiche gardée n'est pas représentée.
- Garde-fous : seuls les prestataires actifs et visibles sont proposés ; jamais soi-même ; aucune adresse ; le prestataire n'est pas prévenu qu'il a été proposé, gardé ou passé. -> `src/lib/matching.ts`, `src/app/client/matchs/page.tsx`, `DemoShell.tsx` (pastille « N nouvelles fiches »).
- GPS (complète la règle 6, décision Romain 9/12) : côté client, la position est lue une fois à l'ouverture de la carte et au bouton PING, jamais suivie ni conservée.
- Matching en continu (Romain, 11/12, migration 074) : chaque PING du client garde sa ZONE (arrondie à ~100 m, lieu nommé) pendant `match_point_days` (30 jours, réglable), sauf s'il coupe « Garder mes zones » ; il peut les effacer. Le serveur refait le matching autour de ces zones toutes les 15 min (`match_sweep`, pg_cron `ping_matching_continu`), application fermée. Chaque fiche garde le lieu de sa rencontre : onglet « Historique ». Pas de suivi en arrière-plan : la position n'est lue qu'au PING, application ouverte. Les zones ne sont visibles que du client.

## Ce que l'un voit de l'autre (Romain, 11/12/2026)
- Sur la carte, les fiches, les matchs, les demandes et les conversations, client comme prestataire ne montrent qu'UNE identité : le prénom ou le pseudo saisi. Jamais le nom de famille, jamais le nom d'entreprise ni son logo, jamais le téléphone, l'e-mail, le site ou l'adresse précise. Vrai aussi pour un prestataire professionnel : on voit le prénom du représentant. But : le contact et la réservation passent par PING.
- En base : `_prenom()` (migration 075) dans `provider_public_name`, `providers_nearby(_public)`, `providers_live_zones`, `transaction_counterparts`, `my_matches`, `my_match_history`. Informations sommaires autorisées : service, note, avis, transactions réalisées, prix, statut (forme juridique, « SIRET renseigné » sans numéro), pièces fournies.
- La carte n'est pas floutée pour un client connecté (décision du 11/12 : « on ne floute pas »). L'adresse exacte du client reste donnée seulement mission confirmée ET payée (règle 4).
- Exception légale : la facture (après la mission) porte l'enseigne, le SIRET et les adresses ; le titulaire du compte apparaît pour un virement.
- Photo de profil (Romain, 13/12/2026) : chacun peut ajouter UNE photo de lui (profil client, Mon entreprise côté prestataire), visible en petit à gauche des fiches résumé (carte, aperçu, liste, Mes matchs, fiche complète, en-tête du chat, annonce du client sur la carte du prestataire). Jamais un logo à la place. La photo est recadrée et réduite sur le téléphone (les données de position de l'appareil photo disparaissent). Base : `profiles.avatar_url`, lecture par `public_avatars` et `request_client_avatar` (migration 079), qui ne renvoient que l'URL de la photo.
- Commande (Romain, 14/12/2026) : « Réserver » ouvre un seul écran. Sous la prestation choisie, sa quantité (− / +) : heures, vêtements, m², fenêtres. « + Ajouter une prestation » ajoute d'autres prestations du MÊME prestataire, chacune avec sa quantité. Minimum par prestation fixé par le prestataire (« Mes tarifs », ex. 10 chemises, 2 h) ; frais de déplacement du prestataire ajoutés une fois par commande. Message au prestataire juste après (posté dans le chat). Le planning ne propose que les créneaux assez longs pour la durée totale ; sinon le client propose une date. Une commande = une mission, un rendez-vous, une facture ; prix recalculés par la base (book_order, migration 081). Une seule ligne à l'heure : ses heures sont incluses et le temps en plus suit son tarif ; plusieurs lignes à l'heure : prix fixe.
- Réservation (13/12/2026) : un prestataire ne peut pas avoir deux réservations qui se chevauchent (durée : heures incluses, sinon montant / tarif horaire, sinon 2 h). Migration 078. Après sa commande, le client arrive directement dans le chat.
