# Prompts à donner à Claude Code, étape par étape (backend)

Mode d'emploi : ouvrez Claude Code dans le dossier du projet, puis copiez-collez **un prompt à la
fois**. Attendez que l'étape soit terminée et que les tests passent avant de passer à la suivante.
Chaque prompt suppose que `CLAUDE.md`, `docs/SPEC_BACKEND.md` et `db/schema.sql` sont à la racine
du dépôt (Claude Code lit `CLAUDE.md` tout seul).

Ordre : 0 → 9. Les étapes 0 à 5 sont le cœur ; ne passez pas aux cartes Wallet avant que le
service de transaction et ses tests soient verts.

---

## Prompt 0 — Initialiser le projet

```text
Lis CLAUDE.md, docs/SPEC_BACKEND.md et db/schema.sql en entier avant toute chose.
Puis initialise le projet :
1. Crée une application Next.js (App Router, TypeScript strict, Tailwind, ESLint, alias @/*). Le dossier courant n'est pas vide, donc create-next-app refusera de s'y installer : génère-la dans un dossier temporaire voisin (par exemple ../fidelipass-tmp), puis déplace son contenu ici sans écraser CLAUDE.md, README.md, PROMPTS.md, .env.example, docs/ et db/ ; fusionne les .gitignore ; supprime le dossier temporaire.
2. Installe les dépendances de la stack décrite dans CLAUDE.md (drizzle-orm, postgres, drizzle-kit, zod, @supabase/ssr, @supabase/supabase-js, jose, @node-rs/argon2, libphonenumber-js, nanoid, vitest, tsx).
   N'installe PAS encore passkit-generator, google-auth-library, stripe, inngest, sentry : ils viendront à leur étape.
3. Ajoute les scripts npm : typecheck, lint, test, db:generate, db:migrate, db:seed.
4. Crée la structure de dossiers de CLAUDE.md §4 (dossiers vides avec .gitkeep si besoin).
5. Ajoute un docker-compose.yml avec PostgreSQL 16 pour les tests locaux (base fidelipass_test).
6. Ajoute .gitignore (.env*, certs/, *.pem, *.p12) et initialise Git.
Termine en lançant typecheck et lint, et donne-moi le résumé.
```

## Prompt 1 — Base de données, migrations et isolation

```text
Étape 1 : base de données. Suis db/schema.sql comme source de vérité.
1. Écris lib/db/schema.ts en Drizzle pour TOUTES les tables et types de db/schema.sql (sections 1 à 3), avec les mêmes contraintes et index.
2. Configure drizzle.config.ts (DATABASE_URL_DIRECT) et génère la première migration.
3. Écris à la main une seconde migration pour la section 4 (RLS : ENABLE + FORCE + politique tenant_isolation sur chaque table listée, y compris outbox_events, audit_logs et subscriptions, et sur merchants). Ajoute la création du rôle fidelipass_app NOBYPASSRLS dans un script séparé scripts/create-app-role.sql (le mot de passe vient d'une variable, jamais en dur), avec les droits de la section 4 : pas de DELETE sur transactions, UPDATE limité à voided_at et voided_by.
4. Écris lib/db/client.ts (connexion avec DATABASE_URL, rôle applicatif, option prepare: false car le pooler Supabase en mode transaction ne gère pas les requêtes préparées) et lib/db/admin.ts (connexion DATABASE_URL_ADMIN) avec exactement les fonctions de recherche de SPEC §2 « Accès hors RLS », ni plus ni moins ; les fonctions de l'outbox et de la purge viendront aux étapes 4 et 9. Ajoute un commentaire en tête qui interdit d'y ajouter de la logique métier ou une fonction absente de cette liste.
5. Écris lib/db/tenant.ts : withMerchant(merchantId, fn) qui ouvre une transaction et fait set_config('app.merchant_id', merchantId, true).
6. Écris scripts/seed.ts : un commerce « Barbier Démo » (slug barbier-demo, owner_email demo@fidelipass.test), une boutique, un programme 10 tampons « Coupe offerte » (cooldown 120, max 3/jour, 1 tampon de bienvenue), 2 employés (PIN 1234 et 5678, hachés argon2id), un code d'appairage connu en local.
7. Mets en place Vitest avec une base de test (docker-compose) : migration automatique avant les tests, nettoyage entre les tests.
8. Écris le test d'isolation (SPEC §13, test 1) : deux commerçants A et B ; dans withMerchant(A), lire et modifier les cards/customers/transactions/outbox_events/audit_logs/subscriptions de B renvoie 0 ligne ; sans contexte, rien n'est visible ; DELETE sur transactions et UPDATE de delta sont refusés. Le test doit se connecter avec le rôle fidelipass_app, pas avec un super-utilisateur.
Lance typecheck, lint et les tests ; tout doit passer.
```

## Prompt 2 — Erreurs, enveloppes de routes, authentification comptoir

```text
Étape 2 : socle API et authentification du comptoir (SPEC §1, §2, §3, §12, §6.1 activation + PIN).
1. lib/api/errors.ts : classe ApiError(status, code, extra?) et la table de tous les codes de SPEC §3 avec leurs messages français (messages/fr.json). Fonction toErrorResponse.
2. lib/fraud/rateLimit.ts : compteur à fenêtre fixe dans la table rate_limits (SPEC §12), avec IP et téléphone hachés dans les clés.
3. lib/auth/device.ts : création de jeton (32 octets base64url), hachage SHA-256, vérification, révocation.
4. lib/auth/staff.ts : hachage argon2id du PIN, ouverture de session (jeton aléatoire haché, 8 h), vérification, verrouillage après 5 échecs (devices.pin_failures, locked_until + 15 min).
5. lib/api/handlers.ts : counterHandler exactement comme SPEC §2 (ordre des vérifications, Idempotency-Key obligatoire pour les écritures, Zod, withMerchant, ctx). Prépare aussi dashboardHandler et publicHandler (squelettes typés, la session Supabase et le cookie client seront branchés plus tard).
6. Routes : POST /api/v1/devices/activate (déroulé exact de SPEC §6.1 : findPairingCodeByHash, puis UPDATE atomique du code dans withMerchant ; code haché, usage unique, 10 min ; renvoie le jeton une seule fois), POST et DELETE /api/v1/counter/staff-session, GET /api/health.
7. Tests : activation OK / code expiré / code réutilisé / deux activations simultanées du même code → une seule réussit (SPEC §13 test 16) ; PIN correct ; 5 PIN faux → DEVICE_LOCKED ; appareil révoqué → DEVICE_REVOKED ; session expirée → STAFF_SESSION_EXPIRED ; limite de débit → RATE_LIMITED.
Lance typecheck, lint et tests.
```

## Prompt 3 — Moteur de règles et service de transaction (le cœur)

```text
Étape 3 : moteur de règles et service de transaction. C'est la partie la plus importante : sois rigoureux.
Suis SPEC §4, §5.1 à §5.4 et §7.1.
1. lib/loyalty/engine.ts : fonctions pures computeDelta, rewardAvailable (sur card.goal, pas program.goal), progress. Tests unitaires complets.
2. lib/outbox/enqueue.ts : enqueueOutbox(tx, kind, payload, opts) qui insère dans outbox_events avec la transaction reçue.
3. lib/loyalty/transactions.ts : earn, redeem, voidTransaction, adjust, exactement dans l'ordre de SPEC §5 (idempotence d'abord, puis SELECT … FOR UPDATE, règles, anti-fraude, INSERT, UPDATE solde, last_visit_at, outbox, le tout dans UNE transaction withMerchant). Plafond du jour calculé avec le fuseau du commerce. Carte d'un autre commerçant → CARD_NOT_FOUND. Annulation : règles exactes de SPEC §5.3 (un staff n'annule que ses propres transactions, dans les 5 minutes).
4. Routes comptoir : POST /api/v1/counter/transactions, POST /api/v1/counter/transactions/{id}/void, POST /api/v1/counter/redemptions, GET /api/v1/counter/cards/{cardToken}, POST /api/v1/counter/customers/search ({ phone } dans le corps, jamais dans l'URL). Réponses minimales (jamais le téléphone complet).
5. Après chaque écriture, appelle after(() => dispatchOutboxSoon()) — pour l'instant dispatchOutboxSoon peut être un no-op exporté depuis lib/outbox/dispatch.ts, il sera implémenté à l'étape 4.
6. Tests SPEC §13 numéros 2 à 10 (dont le test de concurrence : 20 earn simultanés avec Promise.all, solde final = 20 = somme des transactions ; et dans le test 8, l'annulation de la transaction d'un autre employé → FORBIDDEN).
7. Ajoute scripts/reconcile.ts qui exécute la requête de contrôle de db/schema.sql §5.
Lance typecheck, lint et tests. Montre-moi le résultat du test de concurrence.
```

## Prompt 4 — Outbox : traitement fiable

```text
Étape 4 : traitement de l'outbox (SPEC §7.2 à §7.4).
1. lib/outbox/dispatch.ts : dispatchOutbox(limit) qui s'appuie sur claimOutboxEvents / completeOutboxEvent / failOutboxEvent, à ajouter dans lib/db/admin.ts (connexion admin, SPEC §7.2) : UPDATE … WHERE id IN (SELECT … FOR UPDATE SKIP LOCKED) RETURNING *. Chaque handler travaille ensuite dans withMerchant(event.merchantId). Backoff 10 s / 1 min / 5 min / 30 min / 2 h / 12 h, status failed après 8 tentatives (Sentry plus tard : pour l'instant console.error structuré sans données personnelles). dispatchOutboxSoon() appelle dispatchOutbox(20) sans jamais lever d'exception.
2. lib/outbox/handlers.ts : registre kind → handler. Pour l'instant, les handlers wallet.* , sms.send et email.send sont des stubs qui journalisent (ils seront branchés aux étapes 5 à 8). Chaque handler doit être rejouable.
3. Route POST /api/internal/outbox/dispatch protégée par Authorization: Bearer CRON_SECRET. Ajoute vercel.json avec un cron chaque minute vers cette route (il ne fonctionne qu'avec Vercel Pro ; note-le pour la checklist de l'étape 9).
4. lib/wallet/quota.ts : compte notification_quota sur 24 h glissantes, renvoie true si < 3, et enregistre un envoi.
5. Tests SPEC §13 numéro 11 : un handler qui échoue repasse pending avec next_run_at futur ; après 8 échecs → failed ; deux dispatchOutbox lancés en parallèle ne traitent jamais la même ligne ; quota : 4e notification refusée sur 24 h.
Lance typecheck, lint et tests.
```

## Prompt 5 — Inscription client, cookie, codes SMS, anonymisation

```text
Étape 5 : côté client final (SPEC §5.5, §6.2, §9, §12).
1. lib/auth/customer.ts : cookie fp_customer (JWT HS256 avec jose, CUSTOMER_COOKIE_SECRET, 1 an, httpOnly, Secure, SameSite=Lax), lecture et vérification. Le cookie contient customerId et merchantId.
2. Normalisation téléphone avec libphonenumber-js (pays du commerce, défaut FR).
3. Vérification Cloudflare Turnstile côté serveur (lib/auth/turnstile.ts), désactivable en test.
4. Service enroll exactement comme SPEC §5.5 (client existant → otp_required sans rien révéler ; tampon de bienvenue avec idempotency key enroll:<cardId> ; outbox wallet.google.create et message.welcome).
5. Codes SMS : otp/send (code 6 chiffres haché, 10 min, limites 3/h et 10/j par numéro avec le numéro haché dans la clé, outbox sms.send) et otp/verify (5 essais, pose le cookie).
6. Routes : GET /api/v1/public/merchants/{slug}, POST /api/v1/public/enroll, POST /api/v1/public/otp/send, POST /api/v1/public/otp/verify, GET /api/v1/public/cards/{id} (seulement la carte du client du cookie), DELETE /api/v1/public/me. Inscription par l'employé : POST /api/v1/counter/enrollments.
7. lib/privacy/erase.ts : eraseCustomer exactement comme SPEC §9 + audit log.
8. Tests : inscription nouvelle ; doublon → otp_required ; tampon de bienvenue ; otp correct / faux / expiré / limite ; cookie d'un commerce A refusé sur une carte de B ; anonymisation (SPEC §13 test 13).
Lance typecheck, lint et tests.
```

## Prompt 6 — Carte Apple Wallet et web service Apple

```text
Étape 6 : Apple Wallet (SPEC §6.3 et §8.1).
Installe passkit-generator (v3).
1. Crée wallet-models/loyalty.pass/ avec pass.json (storeCard, formatVersion 1, passTypeIdentifier et teamIdentifier lus depuis l'environnement au moment de la génération) et des icônes provisoires (icon.png, icon@2x.png, icon@3x.png) générées en placeholder ; dis-moi clairement qu'il faudra les remplacer.
2. lib/wallet/apple.ts : buildApplePass(card) comme SPEC §8.1, certificats lus depuis les variables d'environnement PEM.
3. Route GET /api/v1/public/cards/{id}/apple (cookie obligatoire) → application/vnd.apple.pkpass.
4. Les 5 routes du web service Apple, chemins EXACTS de SPEC §6.3, vérification Authorization: ApplePass <token>, gestion passesUpdatedSince / Last-Modified / 304. Les accès sans session commerçant passent par lib/db/admin.ts (findCardByAppleSerial pour les routes avec jeton ApplePass, listUpdatedSerialsForDevice pour la liste des cartes modifiées, qui n'a pas de jeton) puis withMerchant.
5. lib/wallet/apns.ts : envoi du signal APNs en HTTP/2 (node:http2), une connexion réutilisée par lot, 410 → suppression de l'enregistrement. Branche le handler outbox wallet.update côté Apple.
6. Tests : génération d'un .pkpass avec des certificats de test auto-signés (crée-les dans un fixture de test, pas les vrais) et vérification du contenu de pass.json ; routes web service (401 mauvais jeton, 201/200 enregistrement, 204 si rien de modifié) ; APNs mocké.
Lance typecheck, lint et tests. Liste-moi ce que je dois faire à la main côté Apple Developer (certificats) pour tester sur un vrai iPhone.
```

## Prompt 7 — Carte Google Wallet

```text
Étape 7 : Google Wallet (SPEC §8.2, §7.3, §7.4).
Installe google-auth-library.
1. lib/wallet/google.ts : upsertLoyaltyClass(program), createLoyaltyObject(card) (409 = déjà créé, pas une erreur), updateLoyaltyObject(card) (solde complet), addMessage(card, header, body, notify), googleSaveUrl(card) (JWT RS256 avec jose, payload limité à { id, classId }).
2. Branche les handlers outbox wallet.google.class, wallet.google.create, wallet.update (côté Google, avec le quota de lib/wallet/quota.ts : TEXT_AND_NOTIFY si quota OK, sinon TEXT) et message.welcome.
3. Route GET /api/v1/public/cards/{id}/google → redirection 302 vers le lien d'ajout.
4. Quand un programme est créé ou modifié (design, nom), enqueue wallet.google.class.
5. Tests avec l'API Google mockée (aucun appel réseau en test) : création idempotente, mise à jour du solde, quota respecté, contenu du JWT.
Lance typecheck, lint et tests. Liste-moi les réglages à faire dans la console Google Wallet (compte de service, comptes de test, demande d'accès public).
```

## Prompt 8 — Dashboard : API patron, Stripe

```text
Étape 8 : API du patron et abonnements (SPEC §6.4, §10).
Installe stripe.
1. Branche dashboardHandler sur la session Supabase (@supabase/ssr) : utilisateur → findMerchantByOwnerUserId (lib/db/admin.ts) → merchantId → withMerchant. lib/auth/permissions.ts avec la matrice de rôles du dossier.
2. Routes dashboard du MVP (SPEC §6.4) : overview (inscrits, visites semaine, taux de retour 30 j, récompenses données), program (GET/PATCH ; la modification de goal ne touche jamais cards.goal), customers (liste paginée par curseur, fiche, ajustement avec raison, suppression = eraseCustomer, export CSV avec audit log), at-risk, staff (création avec PIN haché et unique dans le commerce → PIN_ALREADY_USED, SPEC §6.4), stores, devices (liste, révocation), pairing-codes, staff-activity (tampons par employé sur 7 j + alerte si > 3 × la moyenne).
3. Création de compte commerçant : route ou action serveur qui, après le premier lien magique, suit SPEC §6.4 (slug unique vérifié par findMerchantBySlug, id généré côté serveur, withMerchant(id), owner_email copié de la session) et crée merchants + première boutique + programme par défaut.
4. Stripe : lib/billing/stripe.ts, checkout (SPEC §10, avec subscription_data.metadata.merchant_id et stripe_customer_id enregistré avant la session), portail client, webhook /api/webhooks/stripe avec corps brut, processed_webhooks, commerce retrouvé par metadata ou findMerchantByStripeCustomerId, upsert subscriptions dans withMerchant, emails à owner_email via outbox. Règle des droits : comptoir et cartes jamais coupés.
5. Tests : permissions (staff ne peut pas exporter), pagination, ajustement sans raison refusé, modification du programme sans effet sur les cartes existantes, PIN déjà utilisé → PIN_ALREADY_USED (SPEC §13 test 15), webhook rejoué une seule fois (SPEC §13 test 12), abonnement paused → écriture dashboard 402 mais earn au comptoir OK.
Lance typecheck, lint et tests.
```

## Prompt 9 — Tâches planifiées, surveillance, préparation à la mise en ligne

```text
Étape 9 : tâches planifiées et exploitation (SPEC §11).
Installe inngest et @sentry/nextjs.
1. Route /api/inngest et les fonctions de SPEC §11 (winback-30d, weekly-report, balance-reconcile, purge-technical, anonymize-inactive), fuseau Europe/Paris, chaque envoi passant par l'outbox, chaque étape dans step.run. Les fonctions par commerce bouclent sur listMerchantIds() avec un step.run et un withMerchant par commerce ; la purge passe par purgeTechnical() (à ajouter dans lib/db/admin.ts).
2. Contenu du rapport du lundi : mêmes requêtes que l'overview du dashboard ; gabarit email simple en français.
3. Sentry côté serveur : capture des erreurs 500, des outbox failed et des écarts de solde. Vérifie qu'aucune donnée personnelle (téléphone, prénom) n'est envoyée.
4. Journal structuré JSON par requête (request_id, merchant_id, route, actor, duration_ms, status, error_code), sans données personnelles.
5. GitHub Actions : typecheck, lint, migrations sur base vide, tests.
6. Écris docs/RUNBOOK.md : procédures base indisponible, certificat Apple expiré, quota Google atteint, webhook Stripe en échec, restauration de sauvegarde, rotation des secrets.
Lance typecheck, lint et tests. Donne-moi une checklist finale de ce qui reste à faire à la main avant les pilotes (comptes, certificats, domaine, abonnement Vercel Pro, variables Vercel, accès public Google).
```

---

## Conseils pour bien travailler avec Claude Code

- **Une étape par session** si possible ; commencez chaque session par « Relis CLAUDE.md et la section X de la spec ».
- **Demandez un plan avant le code** pour les étapes 3, 4 et 6 : « Propose-moi un plan, n'écris rien avant mon accord. »
- **Relisez vous-même** tout ce qui touche aux soldes, aux paiements et à l'isolation entre commerçants.
- **Ne lui donnez jamais vos vraies clés** dans la conversation : il les lit dans `.env.local`.
- Si un test est « corrigé » en modifiant le test plutôt que le code, demandez pourquoi.
