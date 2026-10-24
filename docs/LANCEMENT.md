# Lancement du pilote — réglages à faire hors du code

Le code est prêt ; ces réglages se font dans des comptes à ton nom (clés, mots de passe), donc
par toi. Après chaque changement de variable sur Vercel, il faut **redéployer** (Deployments →
⋯ → Redeploy sur la production) : une variable n'est lue qu'au déploiement.

Variables Vercel : projet `fidelipass` → Settings → Environment Variables → environnement
**Production**.

Contrôle final : tableau de bord → Réglages → carte « Services de la plateforme » : e-mail,
notifications web et tâches planifiées doivent apparaître branchés.

## 1. Identité de l'éditeur (pages légales)

Les mentions légales, conditions, confidentialité et sous-traitance affichent « à compléter »
tant que `lib/legal/entity.ts` n'est pas rempli. Il faut : raison sociale (ou prénom + nom pour
une micro-entreprise), forme juridique, SIREN/RCS, TVA (ou « TVA non applicable, art. 293 B du
CGI »), adresse, téléphone, e-mail de contact, directeur de la publication.
Les textes sont rédigés sur le droit français courant ; une relecture par un juriste reste
conseillée avant de faire payer.

## 2. E-mails : Brevo (gratuit, 300 e-mails par jour)

Sert à trois choses : le lien de connexion des commerçants (Supabase), les e-mails aux clients
(carte, récompense, code pour retrouver sa carte) et le rapport du lundi.

1. Créer un compte sur brevo.com. Dans « Expéditeurs et domaines », vérifier l'adresse
   d'expédition (idéalement sur ton propre nom de domaine, sinon une adresse vérifiée).
2. **Clé API** (SMTP & API → Clés API) → Vercel : `EMAIL_PROVIDER_API_KEY` = la clé,
   `EMAIL_FROM` = `FidéliPass <adresse-vérifiée>`.
3. **SMTP pour Supabase** (sans lui, les nouveaux commerçants ne reçoivent pas leur lien de
   connexion : l'e-mail par défaut de Supabase n'écrit qu'aux membres de l'équipe, ~2 par heure).
   Supabase → projet `cartfidelt` → Authentication → Emails → SMTP Settings → activer :
   hôte `smtp-relay.brevo.com`, port `587`, identifiant = « Login SMTP » Brevo, mot de passe =
   une clé SMTP Brevo, expéditeur = l'adresse vérifiée, nom = FidéliPass.
   Puis Authentication → Rate Limits : monter les e-mails par heure (ex. 30).
4. Vérifier Authentication → URL Configuration : Site URL `https://fidelipass.vercel.app`,
   Redirect URLs contient `https://fidelipass.vercel.app/auth/callback`.
5. **Modèle de l'email de connexion** (code à 6 chiffres + bouton qui marche dans n'importe quel
   navigateur ; sans lui, l'email ne contient qu'un lien qui échoue s'il s'ouvre dans l'appli Gmail
   ou sur un autre appareil). Authentication → Emails → Templates, pour **Magic Link** puis
   **Confirm signup** : coller tout le contenu de `docs/supabase/email-connexion.html` dans
   « Message body », objet = `Votre code de connexion FidéliPass`. Puis Authentication →
   Providers → Email : « Email OTP Expiration » = `3600` (une heure, comme l'annonce l'email) et
   « Email OTP Length » = `6`.
6. Test : se connecter au tableau de bord avec une adresse qui n'est PAS dans l'équipe Supabase,
   une fois avec le code, une fois avec le bouton de l'email ouvert sur un autre appareil.

## 3. Tâches planifiées : Inngest (gratuit)

Relance des absents, anniversaires, rapport du lundi, effacement RGPD après 3 ans, contrôle des
soldes. Aujourd'hui `https://fidelipass.vercel.app/api/inngest` répond 500 : rien ne tourne.

1. Vercel → Integrations → Browse Marketplace → **Inngest** → Install, sur le projet `fidelipass`.
   L'intégration pose `INNGEST_EVENT_KEY` et `INNGEST_SIGNING_KEY` toute seule.
2. Redéployer la production, puis dans Inngest → Apps : l'app `fidelipass` doit apparaître
   (sinon « Sync new app » avec `https://fidelipass.vercel.app/api/inngest`).
3. Contrôle : `/api/inngest` ne répond plus 500, et Inngest → Functions liste 6 fonctions.

## 4. Notifications web

Fichier `fidelipass-cles-vercel.txt` sur le Bureau → Vercel : `VAPID_PUBLIC_KEY`,
`VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` = `mailto:` + ton e-mail de contact.

## 5. Google Wallet

Les clés sont posées sur Vercel (`GOOGLE_WALLET_ISSUER_ID`, `GOOGLE_SA_EMAIL`, `GOOGLE_SA_PRIVATE_KEY`,
celle-ci en type **Secret**). Tant que Google n'a pas accordé l'accès en publication, l'émetteur est en mode
démo : seuls les comptes testeurs de la console peuvent ajouter la carte (mention « TEST ONLY »),
donc le bouton est caché aux clients.

1. Google Pay & Wallet Console → **Fiche de l'établissement** : tout remplir, choisir ou créer un
   profil de paiement (un profil de particulier suffit, rien n'est facturé).
2. **API Google Wallet** → **Demander l'accès en publication**, puis attendre l'e-mail de Google.
3. Une fois accordé : Vercel → `GOOGLE_WALLET_PUBLISHED` = `1` (Production), puis redéployer.
   Le bouton « Ajouter à Google Wallet » apparaît sur la carte web, et le tableau de bord affiche
   Google Wallet « Branché ».

Pour tester avant l'accord : ajouter son compte Google comme testeur dans la console, s'inscrire sur
la page d'un commerce, puis ouvrir `/api/v1/public/cards/{id}/google` (id = fin de l'adresse de la
carte web) dans le même navigateur : le lien d'ajout reste ouvert aux testeurs.

## 6. Sauvegardes de la base (gratuites, chaque nuit, 30 jours)

Le plan gratuit de Supabase n'a pas de sauvegarde ; le workflow GitHub
`.github/workflows/backup.yml` s'en charge (procédure complète : `docs/RUNBOOK.md` §5).

1. **Clé privée** : `fidelipass-sauvegardes-cle-privee.asc` sur le Bureau. La copier sur une clé
   USB et dans un gestionnaire de mots de passe, puis la retirer du Bureau. Sans elle, les
   sauvegardes sont illisibles ; avec elle, n'importe qui peut les lire.
2. **Connexion à la base** : Supabase → Connect → « Session pooler » (port 5432) ; copier la
   chaîne avec le mot de passe de la base, puis dans un terminal :
   `gh secret set BACKUP_DATABASE_URL --repo dhiaamairi/fidelipass` (coller, Entrée).
3. GitHub → Actions → « Sauvegarde de la base » → Run workflow : un artefact
   `fidelipass-…` doit apparaître. Ensuite, ça tourne seul chaque nuit (GitHub prévient par
   e-mail en cas d'échec).

## 7. Avant de faire payer (pas nécessaire pour le pilote gratuit)

- Nom définitif (FidelPass existe déjà) puis nom de domaine, branché sur Vercel et Brevo.
- Ce qui distingue Essentiel et Pro, puis Stripe : `STRIPE_*` (6 variables) + webhook
  `https://<domaine>/api/webhooks/stripe`.
- Vercel **Pro** (le plan Hobby interdit l'usage commercial ; il limite aussi le cron de
  secours de l'outbox à une fois par jour).
- Supabase **Pro** (sauvegardes gérées par Supabase en plus de celles de GitHub).
