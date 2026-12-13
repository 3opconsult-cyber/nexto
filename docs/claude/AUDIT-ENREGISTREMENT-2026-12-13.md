# Audit « rien ne s'enregistre » (13/12/2026, session PING · Prestataire)
Demande de Romain : un compte client ne peut pas devenir prestataire, pas de confirmation ni d'e-mail, pièces et fiches non enregistrées. « Est-ce que le SQL a un problème d'attribution ? »

## Réponse courte
La base enregistre correctement. Testé le 13/12 dans une transaction annulée, avec les droits d'un vrai compte client : coordonnées, fiche prestataire, tarif, fichier de pièce, ligne de pièce, IBAN : tout est accepté. Le blocage est dans le parcours de l'app, plus UN vrai refus de la base (le support).

## Ce que montrent les journaux du 13/12 (une cliente, 13 h 30 à 14 h 22, heure de Paris)
| Constat (mesuré) | Cause | État |
|---|---|---|
| 12 connexions en 50 minutes | Le lien d'invitation mène à l'inscription même quand on est déjà connecté : il faut se reconnecter à chaque fois | CORRIGÉ dans le code : une personne connectée va droit dans son espace (vu en local) |
| Réinscription avec le même e-mail pour créer un compte prestataire : écran « Vérifiez votre boîte mail », aucun e-mail | Un e-mail déjà inscrit : la base répond « réussi » sans rien créer ni envoyer ; l'app ne le voyait pas | CORRIGÉ dans le code : « Un compte existe déjà… » + bouton « Me connecter avec ce compte » qui mène à l'inscription prestataire (non vu à l'écran : exige une vraie réinscription) |
| Elle n'a jamais ouvert l'inscription prestataire (`/pro/onboarding`) | « Devenir prestataire » était caché derrière « Voir plus : compte, aide » du profil | CORRIGÉ dans le code : la ligne est dans « Mon activité », sans « Voir plus » |
| 8 messages au support refusés de suite (403), texte perdu, aucun message d'erreur. La table des conversations est vide : le support n'a jamais marché pour personne | La base n'autorisait que l'admin à créer une conversation | Migration `078_support_ecrire_a_ping.sql` APPLIQUÉE en base le 13/12 (droit et déclencheur vus en base ; envoi réel non rejoué) ; l'app affiche maintenant « Votre message n'est pas parti » |
| Aucun envoi de fichier tenté (aucune requête de stockage) | « Mes factures » (`/documents`) ouvert 3 fois : ce n'est pas l'écran des pièces. La pièce d'identité du client est sur `/client/documents` | À FAIRE (Client) : nom et entrée plus clairs |
| Mise en favori : enregistrée (201). Réservation : enregistrée | Le favori est bien en base ; « Mes favoris » était caché derrière « Voir plus » | CORRIGÉ dans le code : « Mes favoris » dans « Mon activité » |

## Ce qui reste, hors de ma main
1. E-mails : la confirmation d'inscription part bien, mais de « Supabase Auth » (noreply@mail.app.supabase.io), en anglais, souvent dans les indésirables, et limitée à quelques envois par heure. Les e-mails de PING (bienvenue, confirmation de publication, pièce reçue) ne partent pas : `RESEND_API_KEY` n'est pas posée. Décision de Romain : brancher un expéditeur PING (Resend) ; ajouté : bouton « Je n'ai rien reçu : renvoyer l'e-mail ».
2. Aucune confirmation visible après la publication prestataire ni après un dépôt de pièce au-delà de l'écran suivant : à maquetter (« Votre annonce est en ligne », « Pièce reçue, contrôle sous 72 h »).
3. Messages d'erreur trompeurs : « Vérifiez votre connexion » s'affiche pour tout refus de la base (inscription, pièces). À remplacer par la vraie raison.
4. Statut du prestataire : choisi sur un écran à part (« Mon statut »), pas dans l'inscription ; Romain le veut dans l'inscription (A-FAIRE 7/12).
5. Compte `romain.collin@gmail.com` : marqué prestataire, sans fiche (seul cas en base) : il arrive sur l'inscription prestataire à chaque connexion.

## Non vérifié
Rien n'est en production : corrections sur la branche `audit-enregistrement-2026-12-13`. L'envoi réel d'une pièce depuis un téléphone (photo HEIC, poids) n'a pas été rejoué. Je n'ai pas créé de compte de test (refusé par le garde-fou de la session).
