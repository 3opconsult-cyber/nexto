# E-mails de PING (mot de passe oublié, confirmation) : ce qu'il reste à faire par Romain
Créé le 15/12/2026 par la session « PING · Automatisation ». Aucune clé n'est écrite ici : elles se saisissent seulement dans Vercel et dans Supabase, jamais dans un fichier ni dans le chat.
Les noms des boutons peuvent changer chez Resend, Supabase ou Vercel : suivez le sens, pas la lettre. Tout ce qui est écrit « (non vérifié) » n'a pas été vu à l'écran.

## Réponse courte à la question du 15/12
« En cas d'oubli de mot de passe, a-t-on bien un Resend mis en place ? » : **non, pas encore.**

| Message | Qui l'envoie aujourd'hui | État |
|---|---|---|
| Mot de passe oublié, lien de connexion, confirmation d'inscription, changement d'e-mail | **Supabase Auth** (son service d'envoi par défaut) | Fonctionne au mieux, mais très limité (quelques e-mails par heure pour tout le projet), expéditeur peu clair, souvent classé en indésirable (non vérifié en production). C'est le point à corriger. |
| E-mails de mission (message, réservation, litige), alertes admin | **Resend**, par le code (`src/lib/notifyServer.ts`) | Code prêt mais ÉTEINT : il lui manque `RESEND_API_KEY` dans Vercel (et `SUPABASE_SERVICE_ROLE_KEY` pour les e-mails de mission). Sans clé, rien ne part, sans erreur visible. |

Important : le mot de passe oublié ne passe **pas** par `notifyServer.ts`. Poser seulement la clé dans Vercel (étape C) ne suffit donc pas : il faut aussi brancher Resend **dans Supabase** (étape D).

## Ce que le code fait déjà (branche `email-motdepasse-2026-12-15`, non vérifié en production)
- Message identique que l'adresse existe ou non (personne ne peut deviner qui est inscrit).
- Le lien mène à `/auth/reset` sur l'adresse de production (`https://nexto-eta.vercel.app`), jamais sur une adresse de test.
- Lien expiré, déjà utilisé ou ouvert dans un autre navigateur : phrase claire et possibilité d'en recevoir un nouveau.
- « Renvoyer » possible toutes les 60 secondes (connexion, page du nouveau mot de passe, confirmation d'inscription).
- Règles du mot de passe affichées et cochées en direct : 8 caractères, une lettre, un chiffre.

## Étape A. Créer le compte Resend
1. Aller sur resend.com, « Sign up », avec la boîte mail ouverte exprès pour PING.
2. Confirmer l'adresse (Resend envoie un e-mail de vérification).
3. Gratuit au départ (quelques milliers d'e-mails par mois, non vérifié : voir la page des tarifs de Resend).
Attention : une adresse Gmail ne peut pas servir d'expéditeur vérifié chez Resend. Elle sert à ouvrir le compte et à recevoir les réponses. L'expéditeur sera une adresse du **domaine** de PING (étape B).

## Étape B. Vérifier le domaine d'envoi
Il faut un nom de domaine que PING possède (exemple : `ping-services.fr`, à remplacer par le vrai). Si PING n'en a pas encore, il faut d'abord en acheter un chez un registraire (OVH, Gandi, Vercel…). `nexto-eta.vercel.app` ne convient pas : ce n'est pas un domaine à nous.
Conseil : envoyer depuis un sous-domaine (ex. `mail.ping-services.fr`), pour ne pas gêner les autres e-mails du domaine.

1. Dans Resend : « Domains » puis « Add Domain », saisir le domaine (ou le sous-domaine). Choisir la région Europe si proposée.
2. Resend affiche un tableau d'enregistrements DNS. **Recopier tel quel, champ par champ**, chez le registraire (zone DNS) :

| Champ à remplir chez le registraire | Ce que vous y mettez |
|---|---|
| Type | celui que Resend affiche (TXT, MX ou CNAME) |
| Nom / Hôte | la colonne « Name » de Resend |
| Valeur / Contenu | la colonne « Content/Value » de Resend |
| Priorité | seulement pour MX : la valeur « Priority » de Resend |
| TTL | « Auto » ou 3600 |

3. Les trois familles d'enregistrements à retrouver dans l'écran Resend :
   - **SPF** : prouve que Resend a le droit d'envoyer pour votre domaine (un enregistrement TXT, souvent avec un MX, sur un nom en `send`).
   - **DKIM** : signature des e-mails (un enregistrement TXT dont le nom commence par `resend._domainkey`). La valeur est longue : la copier en entier, sans espace ajouté.
   - **DMARC** (conseillé) : un enregistrement TXT de nom `_dmarc`. Valeur de départ prudente : `v=DMARC1; p=none; rua=mailto:` suivi de l'adresse de la boîte PING. Plus tard, on durcira.
4. Si le registraire ajoute déjà le nom de domaine à la fin du champ « Nom », ne pas le répéter.
5. Retour dans Resend, « Verify DNS Records ». Cela peut prendre de quelques minutes à quelques heures. Le domaine doit passer à « Verified ».

## Étape C. Clé d'API, puis Vercel
1. Resend : « API Keys », « Create API Key », nom « PING production », droit « Sending access », limitée à ce domaine. **La clé ne s'affiche qu'une fois** : la garder ouverte le temps de l'étape suivante.
2. Vercel : projet PING, « Settings », « Environment Variables ». Ajouter, pour l'environnement « Production » :
   - `RESEND_API_KEY` = la clé (coller dans le champ « Value », cocher « Sensitive »).
   - `NOTIFY_FROM` = `PING <notifications@votre-domaine>` (adresse du domaine vérifié à l'étape B).
   - (déjà prévus, D-18) `SUPABASE_SERVICE_ROLE_KEY`, `CRON_SECRET`.
   - (facultatif) `ADMIN_NOTIFY_EMAIL` : l'adresse qui reçoit les alertes admin. Sans elle, le code utilise une adresse de secours déjà écrite dans `notifyServer.ts` : à confirmer avec vous.
3. Redéployer (Deployments, sur le dernier déploiement : « Redeploy »), sinon la variable n'est pas prise en compte.
Ne jamais coller la clé dans le chat, un fichier ou une capture. Si la session a besoin d'un accès, elle utilisera le mécanisme sécurisé de saisie : la valeur reste cachée pour elle.

## Étape D. Brancher Resend dans Supabase (c'est ce qui règle le mot de passe oublié)
Projet Supabase `wmiawwaxwlvascyflpba` (et non `ahtdevozpbeargnmvzcn`).
1. « Authentication », puis « Emails », onglet « SMTP Settings » (le chemin exact peut varier : non vérifié). Activer « Enable custom SMTP ».
2. Remplir :

| Champ Supabase | Valeur |
|---|---|
| Sender email | `notifications@votre-domaine` (même adresse que dans `NOTIFY_FROM`) |
| Sender name | PING |
| Host | `smtp.resend.com` |
| Port | `465` (ou `587` si 465 est refusé) |
| Username | `resend` |
| Password | la clé d'API de l'étape C (à coller ici, nulle part ailleurs) |

3. « Save ». Dans les réglages d'envoi de ce même écran, vérifier que le délai minimum entre deux e-mails n'est pas supérieur à 60 secondes (le site affiche 60 s avant de proposer « Renvoyer »).
4. « Authentication », « URL Configuration » :
   - **Site URL** : `https://nexto-eta.vercel.app`
   - **Redirect URLs** : ajouter `https://nexto-eta.vercel.app/auth/reset` et `https://nexto-eta.vercel.app/auth/callback`. Sans cela, Supabase ignore l'adresse demandée par l'app et renvoie vers la Site URL.

## Étape E. Textes des e-mails Supabase (à coller)
« Authentication », « Emails », « Templates ». Pour chaque modèle : coller l'objet, puis le message. Les mots entre doubles accolades sont remplis par Supabase : ne pas les modifier. Ton PING : simple, déclaratif, sans emoji.

### Confirmation d'inscription (« Confirm signup »)
Objet : `Confirmez votre adresse e-mail PING`
```html
<p>Bonjour,</p>
<p>Vous avez créé un compte PING avec l’adresse {{ .Email }}.</p>
<p>Pour activer votre compte, ouvrez ce lien :</p>
<p><a href="{{ .ConfirmationURL }}">Confirmer mon adresse e-mail</a></p>
<p>Ouvrez-le sur le même appareil et dans le même navigateur que celui de votre inscription. Le lien ne sert qu’une fois et reste valable un temps limité.</p>
<p>Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : aucun compte ne sera activé.</p>
<p>L’équipe PING</p>
```

### Mot de passe oublié (« Reset password »)
Objet : `Réinitialisez votre mot de passe PING`
```html
<p>Bonjour,</p>
<p>Une demande de nouveau mot de passe a été faite pour le compte PING associé à l’adresse {{ .Email }}.</p>
<p>Pour choisir un nouveau mot de passe, ouvrez ce lien :</p>
<p><a href="{{ .ConfirmationURL }}">Choisir un nouveau mot de passe</a></p>
<p>Ouvrez-le dans le navigateur où vous avez fait la demande. Le lien ne sert qu’une fois et reste valable un temps limité. Un lien plus ancien ne fonctionne plus.</p>
<p>Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre mot de passe actuel reste inchangé.</p>
<p>L’équipe PING</p>
```

### Changement d'adresse e-mail (« Change email address »)
Objet : `Confirmez votre nouvelle adresse e-mail PING`
```html
<p>Bonjour,</p>
<p>Vous avez demandé à remplacer l’adresse e-mail de votre compte PING ({{ .Email }}) par {{ .NewEmail }}.</p>
<p>Pour confirmer ce changement, ouvrez ce lien :</p>
<p><a href="{{ .ConfirmationURL }}">Confirmer ma nouvelle adresse</a></p>
<p>Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre adresse actuelle reste inchangée.</p>
<p>L’équipe PING</p>
```

### Lien de connexion (« Magic link »), utilisé par « Recevoir un lien de connexion par e-mail »
Objet : `Votre lien de connexion PING`
```html
<p>Bonjour,</p>
<p>Voici votre lien de connexion à PING pour l’adresse {{ .Email }} :</p>
<p><a href="{{ .ConfirmationURL }}">Me connecter</a></p>
<p>Ouvrez-le dans le navigateur où vous l’avez demandé. Il ne sert qu’une fois et reste valable un temps limité.</p>
<p>Si vous n’êtes pas à l’origine de cette demande, ignorez ce message.</p>
<p>L’équipe PING</p>
```
Rappel (règle 5) : pas de « certifié » ni « garanti », pas d'emoji. Ces textes respectent cela.

## Étape F. Test
1. Créer ou utiliser un compte de test reconnaissable (adresse `.invalid` ne reçoit rien : pour voir l'e-mail arriver, utiliser une adresse réelle de test, par exemple un alias de la boîte PING, nom du compte « QA »). Ne pas utiliser le compte d'un vrai client.
2. Sur `https://nexto-eta.vercel.app/auth/login`, saisir l'adresse, cliquer « Mot de passe oublié ? ».
3. Attendre : l'e-mail doit arriver en moins d'une minute, de « PING <notifications@votre-domaine> ». Vérifier aussi qu'il n'est pas dans les indésirables.
4. Cliquer le lien, dans le même navigateur : la page « Nouveau mot de passe » s'ouvre sur l'adresse de production. Choisir un mot de passe, enregistrer, se connecter.
5. Vérifier « Renvoyer le lien (60 s) » : le bouton est grisé pendant 60 secondes.
6. Contrôle de l'envoi : dans Resend, « Emails » doit lister l'envoi (« Delivered ») ; sinon voir « Logs » dans Supabase, « Authentication ».
7. Dire à la session « le test est fait » : elle note le résultat dans `A-FAIRE.md`.

## Ce qui n'attend que Romain
A (compte Resend) ; B (un domaine possédé par PING + enregistrements DNS) ; C (clé + variables Vercel) ; D (SMTP et adresses dans Supabase) ; E (coller les 4 textes) ; F (test). Aucune de ces étapes n'a été faite par la session.
