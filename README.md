# Kit de démarrage FidéliPass pour Claude Code

Ce dossier transforme le dossier stratégique et technique de FidéliPass en fichiers que
Claude Code peut lire et suivre pour construire le **backend** de la plateforme.

## Ce que contient le dossier

| Fichier | À quoi il sert | Qui le lit |
| --- | --- | --- |
| `CLAUDE.md` | Le contexte du projet, la stack, les 10 règles d'architecture à ne jamais enfreindre, les conventions de code | Claude Code, **automatiquement** à chaque session |
| `docs/SPEC_BACKEND.md` | Ce que le backend doit faire : authentification, routes, règles des tampons, outbox, cartes Apple et Google, Stripe, RGPD, et les 16 tests obligatoires | Claude Code (vous le lui demandez dans les prompts) |
| `db/schema.sql` | Le schéma PostgreSQL de référence, avec l'isolation entre commerçants (testé sur PostgreSQL 16) | Claude Code, pour écrire le schéma Drizzle |
| `.env.example` | La liste des variables d'environnement (clés, certificats, secrets) | Vous, pour créer `.env.local` |
| `PROMPTS.md` | 10 prompts à copier-coller dans Claude Code, de l'étape 0 à l'étape 9 | Vous |
| `docs/RUNBOOK.md` | Procédures d'incident : base indisponible, certificat Apple, quota Google, webhook Stripe, sauvegarde, rotation des secrets | Vous |
| `docs/reference/` | Le dossier initial et l'analyse WeLoyal (PDF), et le zip du kit d'origine. Antérieurs au kit : en cas de contradiction, les fichiers ci-dessus font foi | Vous |

## Comment démarrer (15 minutes)

1. **Installez Claude Code** sur votre ordinateur (voir la documentation d'Anthropic).
2. Le kit est déjà en place à la racine de ce dossier (`CLAUDE.md`, `docs/`, `db/`,
   `.env.example`, `PROMPTS.md`) : rien à copier.
3. **Installez Docker** (pour la base de test locale, indispensable dès l'étape 1) et
   **Node.js** en version LTS.
4. Ouvrez un terminal dans le dossier et lancez `claude`.
5. Ouvrez `PROMPTS.md`, copiez le **Prompt 0**, collez-le dans Claude Code, puis attendez la fin.
6. Passez au prompt suivant **seulement** quand Claude Code annonce que typecheck, lint et tests
   passent.

### Base locale (à partir de l'étape 1)

```bash
docker compose up -d        # PostgreSQL 16 de test (port 5433), utilisé par npx vitest run
npm run db:migrate          # sur la base de DATABASE_URL_DIRECT (.env.local)
npm run db:app-role         # rôle fidelipass_app, mot de passe repris de DATABASE_URL
npm run db:seed             # Barbier Démo : PIN 1234 / 5678, code d'appairage DEMO2026 (10 min)
```

## Lancer l'application sur votre ordinateur (sans aucun compte)

Il faut **Git**, **Node.js** (version LTS) et **Docker Desktop** ouvert. Les commandes se tapent
dans un terminal, dans le dossier du projet.

1. Récupérer le projet :
   ```bash
   git clone https://github.com/dhiaamairi/fidelipass.git   # une seule fois
   cd fidelipass
   git pull                                                 # les fois suivantes
   npm ci
   ```
2. Créer la base de données (PostgreSQL dans Docker) :
   ```bash
   docker compose up -d --wait
   docker compose exec postgres-test createdb -U postgres fidelipass_dev
   ```
3. Créer le fichier `.env.local` à la racine du projet, avec ce contenu :
   ```
   APP_URL=http://localhost:3000
   CRON_SECRET=remplacer-par-un-texte-aleatoire
   CUSTOMER_COOKIE_SECRET=remplacer-par-un-autre-texte-aleatoire
   DATABASE_URL=postgres://fidelipass_app:fidelipass_app_test_only@localhost:5433/fidelipass_dev
   DATABASE_URL_DIRECT=postgres://postgres:postgres@localhost:5433/fidelipass_dev
   DATABASE_URL_ADMIN=postgres://postgres:postgres@localhost:5433/fidelipass_dev
   NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321
   NEXT_PUBLIC_SUPABASE_ANON_KEY=cle-locale
   ```
   Pour les deux textes aléatoires : `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
   (une fois pour chacun). Le mot de passe `fidelipass_app_test_only` est celui de la base de test :
   les tests le remettent à chaque lancement, gardez-le en local (jamais en production).
4. Préparer la base et les données de démonstration :
   ```bash
   npm run db:migrate
   npm run db:app-role
   npm run db:seed
   ```
5. Lancer l'application, et dans un **second terminal** la connexion locale du patron :
   ```bash
   npm run dev          # premier terminal
   npm run dev:auth     # second terminal
   ```
6. Ouvrir **http://localhost:3000** dans le navigateur :

   | Page | Adresse | À savoir |
   | --- | --- | --- |
   | Accueil | http://localhost:3000 | |
   | Inscription d'un client | http://localhost:3000/barbier-demo | sur téléphone, ou en réduisant la fenêtre |
   | Comptoir | http://localhost:3000/counter | code d'appairage `DEMO2026`, PIN employé `5678` (patron `1234`) |
   | Tableau de bord | http://localhost:3000/dashboard | email `demo@fidelipass.test` ; le lien de connexion s'affiche dans le second terminal : ouvrez-le dans le même navigateur |

- Les **codes SMS** (« J'ai déjà une carte ») s'affichent dans le premier terminal (ligne `sms_dev`).
- Le **code d'appairage** n'est valable que 10 minutes et une seule fois : relancez `npm run db:seed`.
- La base Docker est **effacée quand Docker s'arrête** : refaites alors l'étape 2 puis l'étape 4.
- Apple Wallet, Google Wallet et Stripe ne sont pas branchés en local : la carte web fonctionne.

## Ordre de travail

| Étape | Contenu | Pourquoi dans cet ordre |
| --- | --- | --- |
| 0 | Créer le projet | Base de tout |
| 1 | Base de données + isolation entre commerçants | La sécurité se pose avant les fonctionnalités |
| 2 | Erreurs, authentification du comptoir, PIN | Toutes les routes en dépendent |
| 3 | **Service de transaction** (tampons, récompenses, annulations) | Le cœur du produit ; il doit être juste avant tout le reste |
| 4 | Outbox (mises à jour fiables des cartes) | Garantit qu'aucune mise à jour ne se perd |
| 5 | Inscription client, cookie, codes SMS, RGPD | Le parcours du client final |
| 6 | Carte Apple Wallet | Demande vos certificats Apple |
| 7 | Carte Google Wallet | Demande votre compte émetteur Google |
| 8 | API du patron + Stripe | Tableau de bord et abonnements |
| 9 | Tâches planifiées, surveillance, intégration continue | Prêt pour les pilotes |

Les étapes 0 à 5 se font **sans aucun compte externe** (tout tourne en local avec Docker).
Les étapes 6 à 8 demandent les comptes Apple Developer, Google Wallet et Stripe : lancez ces
démarches maintenant, car elles prennent du temps.

## Ce qui n'est pas dans ce kit

- **Le frontend** (pages d'inscription, PWA du comptoir, écrans du tableau de bord). Il viendra
  après le backend, avec un second kit de prompts.
- **Les fonctions V2 et V3** (points au montant, QR dynamique, présentoir NFC, mode hors ligne,
  intégrations caisse). Le schéma les prévoit déjà, mais elles ne sont pas à coder maintenant.

## Ce que j'ai corrigé par rapport au dossier initial

- **Isolation entre commerçants** : la politique RLS initiale comparait `owner_user_id` à
  l'utilisateur Supabase, ce qui ne protégeait ni le comptoir ni l'API. Elle est remplacée par un
  contexte `app.merchant_id` posé à chaque transaction, avec un rôle applicatif qui ne peut pas
  contourner la RLS. Testé : un commerçant ne voit ni ne modifie jamais les données d'un autre,
  et une requête sans contexte ne voit rien.
- **Objectif figé par carte** (`cards.goal`) : le patron peut modifier son programme sans casser
  les cartes en cours.
- **Outbox** : les mises à jour Apple et Google sont écrites dans la même transaction que le
  tampon, puis réessayées jusqu'au succès (au lieu d'une file Redis séparée).
- **Carte d'un autre commerçant** : renvoie `CARD_NOT_FOUND` au lieu de révéler qu'elle existe.
- Tables ajoutées : sessions employés, codes SMS, codes d'appairage, quota de notifications Google,
  limites de débit, webhooks Stripe déjà traités, interrupteurs de fonctionnalités.

## Deuxième relecture (11 octobre 2026)

- **Accès hors RLS** : liste exhaustive dans la SPEC (§2). Ajouts nécessaires : code
  d'appairage, propriétaire Supabase, client Stripe, liste des cartes Apple modifiées, liste des
  commerces pour les tâches planifiées. `findCardByQrTokenForAdmin` est retirée : aucune route du
  MVP n'en a besoin.
- **RLS étendue** à `outbox_events`, `audit_logs` et `subscriptions`, conformément à la règle 4.
- **Journal immuable imposé par la base** : pas de DELETE sur `transactions`, UPDATE limité à
  `voided_at`/`voided_by`.
- **Activation d'un appareil** : code consommé par un UPDATE atomique (une seule activation par code).
- **Annulation** : un employé n'annule que ses propres opérations, dans les 5 minutes (règle du
  dossier initial).
- **PIN unique par commerce** (nouveau code `PIN_ALREADY_USED`), puisque le PIN seul identifie
  l'employé.
- **Récompense** : une seule par programme au coût `cards.goal`, tampons comme points ; la table
  `rewards` est réservée à la V2.
- **Stripe** : `subscription_data.metadata.merchant_id` (le `metadata` de la session Checkout
  n'est pas recopié sur l'abonnement) ; paramètres d'essai déplacés sous `subscription_data`.
- **`merchants.owner_email`** ajoutée : le rapport du lundi et les emails Stripe n'avaient pas
  de destinataire.
- **Limites de débit** : téléphone et IP hachés dans les clés.
- **Exploitation** : Vercel Pro requis en production (usage commercial, cron chaque minute) ;
  `prepare: false` avec le pooler Supabase ; Prompt 0 adapté au dossier non vide.

Le schéma modifié a été chargé dans PostgreSQL 16.4 (PGlite) : 25 vérifications d'isolation et
de droits passent.

## Règles de sécurité pour vous

- Ne collez **jamais** vos vraies clés dans la conversation avec Claude Code : mettez-les dans
  `.env.local`, qu'il lit sans les afficher.
- Relisez vous-même tout ce qui touche aux soldes, aux paiements et à l'isolation.
- Si Claude Code « corrige » un test en modifiant le test plutôt que le code, demandez-lui pourquoi.
