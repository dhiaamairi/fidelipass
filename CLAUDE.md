# FidéliPass — contexte du projet pour Claude Code

Ce fichier est lu automatiquement par Claude Code au début de chaque session.
Il décrit le projet, la stack, les règles à ne jamais enfreindre et les conventions de code.
La spécification détaillée du backend est dans `docs/SPEC_BACKEND.md`.
Le schéma SQL de référence est dans `db/schema.sql`.

## 1. Le produit en 5 lignes

FidéliPass est un SaaS B2B qui remplace les cartes de fidélité papier à tampons des commerces
indépendants (barbiers, snacks, cafés) par des cartes digitales dans Apple Wallet, Google Wallet
ou une carte web, **sans application à installer** pour le client final.
- Le **client final** scanne un QR au comptoir, s'inscrit (prénom + téléphone) et reçoit sa carte.
- L'**employé** ajoute un tampon depuis une PWA (scan du QR de la carte) avec son PIN personnel.
- Le **patron** suit ses clients, relance les absents et reçoit un rapport chaque lundi.
Marché de lancement : France (puis Belgique, Luxembourg, Suisse). Langues : français (référence),
anglais, italien, allemand, néerlandais.

## 2. Stack (ne pas en changer sans demander)

| Besoin | Choix |
| --- | --- |
| Langage | TypeScript strict partout |
| Framework | Next.js (App Router), une seule application : pages + API |
| Base | PostgreSQL chez Supabase, **région UE** |
| ORM / migrations | Drizzle ORM + drizzle-kit |
| Validation | Zod sur chaque entrée |
| Auth patron | Supabase Auth (lien magique) via `@supabase/ssr` |
| Auth comptoir | Jeton d'appareil (Bearer) + session employé par PIN (Argon2) |
| Auth client final | Cookie `fp_customer` signé (jose), code SMS en secours |
| Cartes Apple | `passkit-generator` (v3) + web service Apple + APNs HTTP/2 |
| Cartes Google | API Google Wallet REST + `google-auth-library` + `jose` pour le lien d'ajout |
| Tâches lentes | **Table `outbox_events` dans PostgreSQL** + `after()` de Next.js + cron Vercel chaque minute |
| Tâches planifiées | Inngest (relance 30 jours, rapport du lundi, contrôle des soldes) |
| Paiement | Stripe Billing (essai 15 jours, mensuel/annuel, SEPA/carte) |
| Tests | Vitest + PostgreSQL local (Docker ou `supabase start`) |
| Erreurs | Sentry |
| Hébergement | Vercel **Pro** en production (le plan Hobby interdit l'usage commercial et limite les crons à 1 par jour) |

## 3. Règles d'architecture (non négociables)

1. **Une seule API décide.** Aucune page ni composant client n'accède directement à la base.
   Toute écriture passe par un route handler sous `app/api/**`.
2. **Le journal fait foi.** `transactions` est immuable (jamais de DELETE, jamais d'UPDATE sauf
   `voided_at`/`voided_by`). `cards.balance` est un cache recalculé dans la même transaction SQL.
   La base l'impose aussi : le rôle `fidelipass_app` n'a pas le droit DELETE sur `transactions`,
   et son droit UPDATE est limité aux colonnes `voided_at` et `voided_by`.
3. **Rien de lent dans le chemin du comptoir.** Aucun appel à Apple, Google, Stripe, SMS ou email
   pendant une transaction ou avant la réponse au comptoir. Ces appels passent par `outbox_events`,
   insérée **dans la même transaction SQL** que l'opération métier.
4. **Isolation stricte entre commerçants.**
   - Le `merchant_id` est **toujours déduit du jeton** (appareil, session patron, cookie client),
     jamais lu dans le corps ou l'URL de la requête.
   - Tout accès métier passe par `withMerchant(merchantId, fn)` (dans `lib/db/tenant.ts`), qui ouvre
     une transaction et fait `set_config('app.merchant_id', …, true)`.
   - La RLS est activée et forcée sur **toutes** les tables portant un `merchant_id`, y compris
     `outbox_events`, `audit_logs` et `subscriptions`. L'application se connecte avec le rôle
     `fidelipass_app` (NOBYPASSRLS), **jamais avec la clé service_role**.
   - Les seuls accès hors RLS sont regroupés dans `lib/db/admin.ts` (connexion
     `DATABASE_URL_ADMIN`), dont la liste exhaustive est dans `docs/SPEC_BACKEND.md` §2
     (« Accès hors RLS ») : des recherches qui ne renvoient que des identifiants (commerce par
     slug, par propriétaire ou par client Stripe, appareil par empreinte de jeton, code
     d'appairage par empreinte, carte par numéro Apple, cartes Apple modifiées pour un iPhone,
     liste des commerces pour les tâches planifiées) et les opérations système de l'outbox et
     de la purge. Ajouter une fonction à cette liste demande un accord.
5. **Idempotence.** Toute écriture du comptoir exige l'en-tête `Idempotency-Key` (UUID). Rejouer la
   même clé renvoie le même résultat sans nouvelle écriture (contrainte unique
   `(merchant_id, idempotency_key)`).
6. **Concurrence.** Toute modification de solde commence par `SELECT … FOR UPDATE` sur la carte.
7. **Objectif figé par carte.** La récompense se calcule avec `cards.goal`, pas avec l'objectif
   actuel du programme (le patron peut modifier le programme sans casser les cartes en cours).
8. **Un impayé ne coupe jamais le comptoir ni les cartes clients**, seulement le tableau de bord en
   écriture et les campagnes.
9. **Données personnelles (RGPD).** Pas de téléphone ni de prénom dans les journaux, ni d'IP ou de
   téléphone en clair dans les clés de `rate_limits` (hachés en SHA-256). Suppression
   d'un client = anonymisation (les transactions restent). Consentement marketing non coché par
   défaut, horodaté.
10. **Secrets** uniquement dans les variables d'environnement. Jamais dans le code, jamais dans Git.
    PIN, jetons d'appareil, codes SMS et codes d'appairage stockés uniquement hachés.

## 4. Structure du dépôt

```text
proxy.ts                        langue de la page (cookie fp_locale, puis navigateur) → app/[lang]/…
app/
  [lang]/                       toutes les pages, une version par langue (adresses visibles inchangées)
  [lang]/(public)/[slug]/       page d'inscription d'un commerce
  [lang]/(public)/c/[cardId]/   carte web
  [lang]/counter/               PWA comptoir
  [lang]/dashboard/             espace patron
  api/v1/public/…               endpoints clients
  api/v1/counter/…              endpoints comptoir
  api/v1/dashboard/…            endpoints patron
  api/v1/devices/activate/      activation d'un appareil
  api/wallet/apple/v1/…         web service imposé par Apple
  api/webhooks/stripe/          webhooks Stripe
  api/internal/outbox/          traitement de l'outbox (cron, protégé par secret)
  api/inngest/                  point d'entrée Inngest
  api/health/                   santé (base joignable)
lib/
  i18n/                         langues, traducteur, catalogue (serveur), I18nProvider/useT (navigateur)
  db/schema.ts  db/client.ts  db/tenant.ts  db/admin.ts
  api/handlers.ts               publicHandler, counterHandler, dashboardHandler
  api/errors.ts                 ApiError + codes + format de réponse
  auth/                         appareil, employé, patron, client
  loyalty/engine.ts             moteur de règles (pur, sans base)
  loyalty/transactions.ts       earn, redeem, void
  fraud/                        délai, plafond, alertes
  outbox/                       enqueue, dispatch, handlers
  wallet/apple.ts  wallet/google.ts
  billing/stripe.ts
inngest/functions/
wallet-models/loyalty.pass/
drizzle/                        migrations (générées + RLS écrite à la main)
scripts/seed.ts
tests/
db/schema.sql                   schéma SQL de référence (source de vérité)
docs/SPEC_BACKEND.md            spécification du backend
docs/reference/                 dossier initial (PDF), analyse WeLoyal (PDF), zip du kit d'origine
```

Les PDF de `docs/reference/` sont **antérieurs** au kit : en cas de contradiction, `CLAUDE.md`,
`docs/SPEC_BACKEND.md` et `db/schema.sql` font foi.

## 5. Conventions de code

- TypeScript `strict`, pas de `any` (utiliser `unknown` + Zod).
- Noms de code en anglais ; textes affichés à l'utilisateur dans `messages/<langue>/<espace>.json`
  (fr = référence ; en, it, de, nl avec exactement les mêmes clés, vérifié par `tests/unit/i18n.test.ts`).
  Jamais de texte en dur : `getT` (composants serveur), `useT` (composants clients), `translator`
  (routes, tâches), `validationKey` pour les messages de validation.
- Colonnes SQL en `snake_case`, propriétés TypeScript en `camelCase` (mapping Drizzle).
- Une route = une enveloppe (`counterHandler`, etc.) + un schéma Zod + un appel au service métier.
  Pas de logique métier dans les routes.
- Erreurs : lancer `new ApiError(status, 'CODE')`. Format de réponse unique :
  `{ "error": { "code": "COOLDOWN_ACTIVE", "message": "…", "retryAfter": 5400 } }`.
- Dates en `timestamptz`, manipulées en UTC ; fuseau `Europe/Paris` seulement pour l'affichage et
  les tâches planifiées.
- Next.js installé : **16.4**, plus récent que les connaissances du modèle. Avant d'utiliser une
  API de Next (route handlers, `after()`, `cookies()`, cache, `cacheComponents` activé dans
  `next.config.ts`), lire le guide correspondant dans `node_modules/next/dist/docs/` (voir `AGENTS.md`).
  Tout `catch` qui englobe du code Next.js commence par `unstable_rethrow(error)` (signaux internes
  de pré-calcul, `redirect`, `notFound`) ; `after()` et `connection()` sont simulés dans les tests.
- Journaux : `logError` / `logInfo` (`lib/log.ts`), Sentry : `reportError` / `reportMessage`
  (`lib/monitoring.ts`) ; jamais de `console.log` d'objets métier ni d'erreur Drizzle brute (son
  message contient les paramètres SQL). Procédures d'incident : `docs/RUNBOOK.md`.
- Chaque fonctionnalité arrive avec ses tests. Ne jamais marquer une étape terminée si
  `npm run typecheck`, `npm run lint` ou `npx vitest run` échouent.

## 6. Commandes

```bash
docker compose up -d        # base de test PostgreSQL 16 (port 5433)
npm run dev                 # serveur local
npm run typecheck           # tsc --noEmit
npm run lint
npx vitest run              # tests (base de test locale)
npm run db:generate         # générer une migration depuis lib/db/schema.ts (jamais drizzle-kit push)
npm run db:migrate          # appliquer les migrations (DATABASE_URL_DIRECT)
npm run db:app-role         # créer/mettre à jour le rôle fidelipass_app, à relancer après chaque migration
npm run db:seed             # données de démonstration (refusé si NODE_ENV=production)
npm run db:reconcile        # contrôle des soldes (code de sortie 1 en cas d'écart)
npx inngest-cli@latest dev  # serveur Inngest local (avec INNGEST_DEV=1 dans .env.local)
stripe listen --forward-to localhost:3000/api/webhooks/stripe
```

## 7. Façon de travailler attendue

- Travailler **une étape à la fois** (voir `PROMPTS.md`), sur une branche Git par étape.
- Avant de coder une étape : relire la section correspondante de `docs/SPEC_BACKEND.md`, proposer
  un plan court, puis coder.
- Après chaque étape : lancer typecheck, lint et tests, puis résumer ce qui a été fait et ce qui
  reste.
- En cas de doute sur une règle métier, **demander** plutôt que d'inventer.
- Ne jamais installer une dépendance hors de la stack ci-dessus sans le signaler.
