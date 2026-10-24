# FidéliPass — spécification du backend

Version 1.1 · 11 octobre 2026 (relecture : accès hors RLS listés, RLS étendue, règles
d'annulation et de PIN précisées, Stripe corrigé). Ce document décrit **ce que le backend doit faire** (règles métier,
API, flux, sécurité). Le **comment** (stack, structure, conventions) est dans `CLAUDE.md`.
Le schéma SQL de référence est dans `db/schema.sql`.

Périmètre de ce document : le **MVP backend**. Les fonctions marquées V2/V3 sont à prévoir dans
le schéma mais pas à coder maintenant.

---

## 1. Acteurs et authentification

| Acteur | Comment il s'authentifie | Durée | Accès |
| --- | --- | --- | --- |
| Patron | Supabase Auth sans mot de passe : code à 6 chiffres ou lien reçus par email (`signInWithOtp`), cookie de session | 30 jours | `/api/v1/dashboard/*` |
| Appareil comptoir | `Authorization: Bearer <device_token>` (32 octets aléatoires, base64url) remis à l'activation ; stocké en base sous forme de SHA-256 | Jusqu'à révocation | `/api/v1/counter/*` |
| Employé | `X-Staff-Session: <token>` obtenu par PIN, en plus du jeton d'appareil | 8 h | `/api/v1/counter/*` |
| Client final | Cookie `fp_customer` (JWT HS256 signé avec `CUSTOMER_COOKIE_SECRET`, contient `customerId` et `merchantId`), `httpOnly`, `Secure`, `SameSite=Lax`, 1 an. Code SMS si cookie absent | 1 an | `/api/v1/public/*`, `/c/*` |
| Apple (iPhone) | `Authorization: ApplePass <apple_auth_token>` | — | `/api/wallet/apple/v1/*` |
| Stripe | Signature `stripe-signature` | — | `/api/webhooks/stripe` |
| Cron interne | `Authorization: Bearer <CRON_SECRET>` | — | `/api/internal/*` |

Règle absolue : le `merchant_id` est **toujours** déduit du jeton/cookie/session, jamais de la requête.

---

## 2. Enveloppes de routes (`lib/api/handlers.ts`)

Chaque route utilise une enveloppe qui, dans l'ordre :

### `counterHandler(schema, fn, options)`
1. Lit `Authorization: Bearer`, hache le jeton, retrouve l'appareil via `lib/db/admin.ts`.
   Inconnu → 401 `DEVICE_UNKNOWN` ; révoqué → 401 `DEVICE_REVOKED`.
2. Met à jour `devices.last_seen_at` (au plus une fois par minute).
3. Si `options.requireStaff` (par défaut `true`) : lit `X-Staff-Session`, vérifie la session
   (même appareil, non expirée, employé actif). Sinon → 401 `STAFF_SESSION_EXPIRED`.
4. Limite de débit : 120 appels/minute par appareil → 429 `RATE_LIMITED`.
5. Pour les écritures : exige `Idempotency-Key` (UUID) → sinon 400 `IDEMPOTENCY_KEY_REQUIRED`.
   Seules exceptions : l'ouverture et la fermeture de session employé (aucune écriture métier, et
   un jeton de session ne peut pas être rejoué puisqu'il n'est jamais stocké en clair).
6. Valide l'entrée avec Zod → 400 `INVALID_INPUT` (avec la liste des champs fautifs). Entrée =
   paramètres de requête, puis corps JSON, puis paramètres d'URL (prioritaires) ; les schémas ne
   contiennent jamais de `merchant_id` et Zod retire les clés inconnues.
7. Appelle `fn(ctx, body)` où `ctx = { merchantId, storeId, device, staff, idempotencyKey }`.
8. Transforme les erreurs en réponse JSON au format standard ; toute autre erreur → 500
   `INTERNAL_ERROR` + Sentry.

### `dashboardHandler(schema, fn, { permission })`
Session Supabase → `user.id` → `findMerchantByOwnerUserId` (`lib/db/admin.ts`, car la RLS de
`merchants` empêche de chercher sans contexte) → `merchant_id`. Puis tout se fait dans
`withMerchant`. Vérifie la permission (`lib/auth/permissions.ts`). Abonnement
`paused`/`canceled` → écriture refusée 402 `SUBSCRIPTION_INACTIVE` (lecture autorisée).
Pas de session → 401 `UNAUTHENTICATED`. Session sans commerce → 401 `ACCOUNT_SETUP_REQUIRED` (le
tableau de bord affiche alors la création du compte ; seule la route de création l'accepte).

### `publicHandler(schema, fn, { requireCustomer })`
Lit le cookie `fp_customer` si présent. Limites de débit par IP. Les routes publiques qui
reçoivent un `slug` résolvent le commerce via `lib/db/admin.ts`.

### Accès hors RLS (`lib/db/admin.ts`) — liste exhaustive
Connexion `DATABASE_URL_ADMIN` (rôle BYPASSRLS). Aucune logique métier. Toute autre lecture ou
écriture passe par `withMerchant`. Ajouter une fonction ici demande un accord explicite.

| Fonction | Renvoie | Utilisée par |
| --- | --- | --- |
| `findMerchantBySlug(slug)` | `{ merchantId }` | routes publiques avec `slug`, unicité du slug à la création |
| `findMerchantByOwnerUserId(userId)` | `{ merchantId }` | `dashboardHandler` |
| `findMerchantByStripeCustomerId(customerId)` | `{ merchantId }` | webhook Stripe (événements `invoice.*`) |
| `findDeviceByTokenHash(hash)` | `{ deviceId, merchantId, storeId, revokedAt }` | `counterHandler` |
| `findPairingCodeByHash(hash)` | `{ merchantId }` | activation d'un appareil (§6.1) |
| `findCardByAppleSerial(serial)` | `{ cardId, merchantId }` | web service Apple (routes avec jeton `ApplePass`) |
| `listUpdatedSerialsForDevice(deviceLibraryId, since)` | `{ serialNumbers, lastUpdated }` | web service Apple, liste des cartes modifiées (Apple n'envoie pas de jeton et un iPhone peut porter les cartes de plusieurs commerces ; la route vérifie elle-même que `passTypeId` = `APPLE_PASS_TYPE_ID`) |
| `listMerchantIds()` | `merchantId[]` | tâches planifiées (une boucle `withMerchant` par commerce) |
| `claimOutboxEvents(limit, maxAttempts)` (abandonne aussi les événements interrompus à chaque essai), `completeOutboxEvent(id)`, `failOutboxEvent(id, error)` | lignes de l'outbox | `dispatchOutbox` (§7.2) |
| `purgeTechnical()` | nombre de lignes supprimées par table | tâche `purge-technical` (§11) |
| `adminMerchantSummaries()` | par commerce : nom, slug, e-mail du patron, dates (inscription, fin d'essai, blocage), abonnement, **nombres** de clients et de passages, dernière activité — aucune donnée de client | espace administrateur `/admin` (accord du 2026-10-24) |
| `adminOutboxHealth(limit)` | événements en échec (id, commerce, type, essais, erreur masquée — jamais le contenu) et nombre d'événements en retard | espace administrateur `/admin` |

---

## 3. Format des erreurs

```json
{ "error": { "code": "COOLDOWN_ACTIVE", "message": "Tampon déjà donné il y a moins de 2 heures", "retryAfter": 5400 } }
```

| Code | HTTP | Quand |
| --- | --- | --- |
| INVALID_INPUT | 400 | Zod refuse le corps |
| IDEMPOTENCY_KEY_REQUIRED | 400 | Écriture comptoir sans clé |
| AMOUNT_REQUIRED | 400 | Programme à points sans montant |
| UNAUTHENTICATED | 401 | Pas de session |
| ACCOUNT_SETUP_REQUIRED | 401 | Session patron valide mais commerce pas encore créé |
| DEVICE_UNKNOWN / DEVICE_REVOKED | 401 | Appareil inconnu ou révoqué |
| STAFF_SESSION_EXPIRED | 401 | Session employé absente ou expirée |
| INVALID_PIN | 401 | PIN faux (renvoie `attemptsLeft`) |
| DEVICE_LOCKED | 423 | 5 PIN faux, bloqué 15 min (renvoie `retryAfter`) |
| SUBSCRIPTION_INACTIVE | 402 | Écriture dashboard avec abonnement inactif |
| PLAN_UPGRADE_REQUIRED | 403 | Fonction réservée à l'offre Pro (campagnes, groupes, automatisations marketing, alertes, QR du comptoir, présentoir NFC) |
| PLAN_LIMIT_REACHED | 403 | Limite de l'offre atteinte (Essentiel : 3 employés actifs) |
| QR_INVALID | 400 | QR du comptoir faux ou trop ancien (créneau de 30 s, le précédent toléré) |
| QR_ALREADY_USED | 409 | Ce QR (ce créneau) a déjà servi à cette carte |
| NFC_TAG_INVALID | 400 | Lien de présentoir NFC faux, ou présentoir désactivé par le patron |
| CHECKIN_TOO_SOON | 409 | Présentoir touché à nouveau dans les mêmes 30 s, alors que la demande précédente est déjà traitée |
| REQUEST_NOT_FOUND | 404 | Demande de tampon inconnue, d'un autre client ou d'une autre boutique |
| REQUEST_NOT_PENDING | 409 | Demande déjà validée ou refusée (autre clé d'idempotence) |
| REQUEST_EXPIRED | 409 | Demande non traitée dans les 5 minutes |
| FORBIDDEN | 403 | Rôle insuffisant, ou employé qui annule l'opération d'un autre employé |
| PIN_ALREADY_USED | 409 | PIN déjà attribué à un autre employé actif du commerce |
| MERCHANT_NOT_FOUND | 404 | Slug inconnu, ou commerce sans programme actif |
| CARD_NOT_FOUND | 404 | QR inconnu **ou d'un autre commerçant** (ne rien révéler) |
| CUSTOMER_NOT_FOUND | 404 | Recherche par téléphone sans résultat |
| COOLDOWN_ACTIVE | 409 | Délai minimum non écoulé (renvoie `retryAfter`) |
| DAILY_LIMIT_REACHED | 409 | Plafond du jour atteint |
| REWARD_NOT_AVAILABLE | 409 | Solde < objectif ou coût |
| TRANSACTION_NOT_FOUND | 404 | Transaction à annuler inconnue ou d'un autre commerçant |
| ALREADY_VOIDED | 409 | Transaction déjà annulée |
| VOID_WINDOW_EXPIRED | 409 | Annulation > 5 min sans rôle manager/owner |
| PAIRING_CODE_INVALID | 400 | Code d'appairage faux, expiré ou utilisé |
| OTP_INVALID / OTP_EXPIRED | 400 | Code SMS faux ou expiré |
| RATE_LIMITED | 429 | Trop d'appels (renvoie `retryAfter`) |
| WALLET_UNAVAILABLE | 503 | Ajout Apple ou Google Wallet demandé alors que ce Wallet n'est pas configuré |
| PUSH_UNAVAILABLE | 503 | Abonnement aux notifications web alors que les clés VAPID ne sont pas configurées |
| BILLING_UNAVAILABLE | 503 | Checkout ou portail Stripe demandé sans Stripe configuré (signalé à Sentry en production) |
| MEDIA_NOT_FOUND | 404 | Image (logo, bannière) inconnue ou d'un autre commerce ; image Wallet d'un commerce sans programme actif ou sans logo |
| GIFT_CARD_NOT_FOUND | 404 | Code de carte cadeau inconnu **ou d'un autre commerce** (comptoir, page publique, tableau de bord) |
| GIFT_CARDS_DISABLED | 409 | Vente d'une carte cadeau alors que le commerçant a coupé la vente |
| GIFT_CARD_EXPIRED / GIFT_CARD_CANCELED | 409 | Débit d'une carte cadeau arrivée à sa fin, ou annulée |
| GIFT_CARD_BALANCE_TOO_LOW | 409 | Débit supérieur au solde de la carte cadeau |
| GIFT_CARD_IN_USE | 409 | Annulation d'une vente de carte cadeau dont une partie est déjà dépensée |
| INTERNAL_ERROR | 500 | Erreur inattendue |

Note : le dossier initial prévoyait `CARD_OTHER_MERCHANT` ; on renvoie volontairement
`CARD_NOT_FOUND` pour ne pas révéler l'existence d'une carte d'un autre commerce.

---

## 4. Moteur de règles (`lib/loyalty/engine.ts`) — fonctions pures

```ts
computeDelta(program, { amount?, at, timezone? }): number
// stamps : 1 ; points : floor(amount * pointsPerUnit), amount > 0 obligatoire (AMOUNT_REQUIRED)
// bonus : base × multiplicateur max parmi program.bonusRules applicables à `at` (jour et heure
// dans le fuseau du commerce), jamais de cumul ; aucune règle → × 1
nearRewardJustReached(type, before, after, goal): boolean
// « presque là » : tampons → seuil goal − 1 ; points → goal − max(1, ceil(10 % goal)) ;
// vrai seulement au franchissement du seuil, objectif non atteint

rewardAvailable(card): boolean          // card.balance >= card.goal  (goal FIGÉ sur la carte)
progress(card): { current, goal, remaining }
```

Aucun accès base dans ce fichier : il se teste en unitaire.

Règles bonus (`lib/loyalty/bonus.ts`, colonne `programs.bonus_rules jsonb`, liste de 10 au plus) :
`{ weekdays: (0 = dimanche … 6)[] non vide, multiplier: 2 | 3, from: "HH:MM" | null, to: "HH:MM" | null }`,
début compris, fin exclue, `from < to` (pas de plage à cheval sur minuit). Lecture tolérante : une
règle illisible est ignorée. Le tampon de bienvenue n'est jamais multiplié ; délai et plafond par
jour comptent les **opérations**, pas les tampons. La fiche du comptoir renvoie le bonus en cours
(`bonus: { multiplier, until, label } | null`) ; la page d'inscription, la carte web et le dos de
la carte Apple affichent les règles en clair (« Double tampon le mardi de 14 h à 17 h »). Modifier
les règles redessine les cartes installées (`wallet.refresh`). Toutes offres.

---

## 5. Service de transaction (`lib/loyalty/transactions.ts`)

Toutes les fonctions s'exécutent dans `withMerchant(ctx.merchantId, tx => …)`.

### 5.1 `earn(ctx, { cardToken, amount?, method })`
Étapes, **dans une seule transaction SQL** :
1. Idempotence : si une transaction existe avec `(merchant_id, idempotency_key)`, renvoyer la
   réponse calculée à partir de cette ligne et de la carte (`replay: true`), sans rien écrire.
2. `SELECT * FROM cards WHERE qr_token = $1 FOR UPDATE` (la RLS garantit le bon commerçant).
   Absente → `CARD_NOT_FOUND`. Statut `expired` → `CARD_NOT_FOUND`.
3. Charger le programme et le fuseau du commerce ; `delta = computeDelta(...)` (règles bonus comprises).
4. Anti-fraude :
   - délai : existe-t-il une transaction `earn` non annulée sur cette carte depuis
     `cooldown_minutes` ? → `COOLDOWN_ACTIVE` avec `retryAfter` en secondes ;
   - plafond : nombre de `earn` non annulées depuis minuit (fuseau du commerce) ≥ `max_per_day`
     → `DAILY_LIMIT_REACHED` ;
   - décision du 11 octobre 2026 : le tampon de bienvenue (`method = 'enroll'`) ne compte **ni**
     dans le délai **ni** dans le plafond, pour que la visite du jour de l'inscription soit
     tamponnée normalement ;
   - montant > 1 000 € → écrire un `audit_logs` d'alerte (ne bloque pas).
5. INSERT `transactions` (type `earn`, staff, device, store, method, idempotency_key).
6. `UPDATE cards SET balance = balance + delta, updated_at = now()`.
7. `UPDATE customers SET last_visit_at = now()`.
8. `enqueueOutbox(tx, 'wallet.update', { cardId, reason })` : `reward` si la récompense vient
   d'être débloquée, sinon `near_reward` si le seuil « presque là » vient d'être franchi, sinon `earn`.
9. COMMIT. Puis `after(() => dispatchOutboxSoon())`.

Réponse :
```json
{ "transactionId": "…", "card": { "firstName": "Karim", "balance": 7, "goal": 10, "rewardAvailable": false, "rewardLabel": "Coupe offerte" }, "replay": false }
```

### 5.2 `redeem(ctx, { cardToken })`
Même structure. Verrou carte ; `balance < goal` → `REWARD_NOT_AVAILABLE`. INSERT `redeem` avec
`delta = -goal`. Le solde repart à `balance - goal` (le surplus est conservé). Outbox
`wallet.update` reason `redeem`. **Jamais hors ligne.**

Décision MVP : une seule récompense par programme (`programs.reward_label`), au coût
`cards.goal`, pour les programmes à tampons **comme à points**. La table `rewards` (plusieurs
récompenses avec un `cost` chacune) est réservée à la V2 et n'est pas utilisée dans le MVP.

### 5.3 `voidTransaction(ctx, { transactionId })`
Verrou carte de la transaction. Déjà annulée → `ALREADY_VOIDED`. Règles, dans cet ordre :
- rôle `owner` ou `manager` : peut annuler n'importe quelle transaction, sans limite de temps ;
- rôle `staff` : seulement **ses propres** transactions (`staff_id` = employé courant), sinon
  403 `FORBIDDEN` ; et seulement dans les 5 minutes, sinon 409 `VOID_WINDOW_EXPIRED`
  (règle du dossier initial, tableau des rôles : « Annuler une opération de moins de 5 min →
  Employé : la sienne »).

Puis `voided_at = now(), voided_by = staff`, `balance = balance - delta`, audit log, outbox.
Transaction inconnue (ou d'un autre commerçant) → 404 `TRANSACTION_NOT_FOUND`.

Décision du 11 octobre 2026 : le solde **peut devenir négatif** (annuler un tampon déjà utilisé
pour une récompense). Le journal reste exact ; le client récupère le retard à ses prochaines
visites. Idempotence : la clé de l'annulation est enregistrée dans l'audit log
(`metadata.idempotencyKey`) ; la rejouer renvoie la même réponse avec `replay: true`.

### 5.4 `adjust(ctx, { cardId, delta, reason })` (dashboard, owner/manager)
`reason` obligatoire (min 5 caractères). Transaction `adjust`, audit log, outbox.

### 5.5 `enroll(publicCtx, { slug, firstName, phone, consentMarketing, birthday?, email?, referralCode? })`
1. Résoudre le commerce par slug (admin), puis `withMerchant`.
2. Normaliser le téléphone (`libphonenumber-js`, pays par défaut du commerce) → E.164.
3. Client existant (même téléphone) : **ne pas révéler** ; répondre comme une inscription mais
   déclencher un code SMS pour récupérer la carte (`status: 'otp_required'`).
4. Sinon : créer `customers`, puis `cards` avec `qr_token = randomBytes(16).toString('base64url')`,
   `goal = program.goal`, `apple_serial`, `apple_auth_token` aléatoires.
5. Si `welcome_stamps > 0` : transaction `earn` méthode `enroll` (idempotency key = `enroll:<cardId>`).
6. Outbox : `wallet.google.create` (objet Google), `message.welcome`.
7. Poser le cookie `fp_customer`. Réponse : `{ cardId, status: 'created' }`.

Précisions d'implémentation (étape 5) :
- Inscription au comptoir d'un numéro déjà connu : l'employé reçoit la carte existante
  (`status: 'existing'`), puisqu'il peut déjà la retrouver par le téléphone.
- Deux inscriptions simultanées du même numéro : la contrainte unique tranche, la seconde
  répond comme pour un client existant.
- Codes SMS : HMAC-SHA256 avec une clé dérivée de `CUSTOMER_COOKIE_SECRET` (un code à 6 chiffres
  haché sans clé se retrouverait par force brute) ; le code voyage chiffré (AES-256-GCM) dans
  l'outbox. Envoi : Brevo `POST /v3/transactionalSMS/send` (l'ancien `/transactionalSMS/sms` est
  déprécié) ; sans clé en développement, le SMS s'affiche dans le terminal (numéro masqué).
- `otp/send` ne crée un code que pour un client existant, mais répond toujours `{ status: 'sent' }`.
- Anniversaire facultatif `{ day, month }` (sans l'année : minimisation) ; rangé en `2000-MM-DD`
  (année bissextile, le 29 février est accepté) ; jour inexistant dans le mois → 400.
- Limite connue : un navigateur ne garde qu'**un** cookie `fp_customer`, donc un seul commerce à
  la fois ; le code SMS permet de récupérer une carte d'un autre commerce.

### 5.6 Parrainage (`earnWithinTx`, `voidTransaction`)
- Chaque carte a un `referral_code` (48 bits aléatoires, unique dans le commerce) : lien
  `/{slug}?ref={code}`, partagé depuis la carte web. À l'inscription, un code valide (carte active du
  même commerce) remplit `customers.referred_by_card_id` ; un code inconnu est ignoré.
- Au **premier passage** du filleul (premier `earn` hors `enroll`, comptoir, QR ou NFC, hors ligne
  compris), dans la même transaction SQL : client verrouillé (`FOR UPDATE`) ; si `referred_by_card_id`
  et pas encore `referral_rewarded_at`, et l'option du commerçant `programs.referral_enabled` (défaut **false**) avec `referral_bonus` (1 à 100, défaut 1) :
  `earn` méthode `referral` de `referral_bonus` sur la carte du filleul, puis sur celle du parrain
  (verrouillée ensuite ; ignorée si elle n'est plus active), sans employé, `reason =
  referral:<id du passage>`, clé `referral:<id du passage>:friend|sponsor` ; `referral_rewarded_at =
  now()` ; audit `referral.reward` ; outbox `wallet.update` du parrain, raison `referral` (message
  « Merci pour le parrainage », notification web, e-mail) ou `reward` si sa récompense se débloque.
  La réponse du comptoir porte `referralBonus`.
- Les bonus ne comptent ni pour le délai ni pour le plafond du jour, ni comme visite (statistiques,
  alertes, « clients revenus », groupe « fidèles »).
- Annuler le passage déclencheur annule ses bonus (`reason = referral:<id>`) et remet
  `referral_rewarded_at` à NULL : le prochain vrai passage les redonne.
- Pas de verrou circulaire : un parrain est toujours inscrit avant son filleul.

---

## 6. Endpoints du MVP

### 6.1 Comptoir
| Méthode | Route | Staff requis | Rôle |
| --- | --- | --- | --- |
| POST | `/api/v1/devices/activate` | non (pas d'appareil encore) | `{ pairingCode }` → crée l'appareil, renvoie le jeton **une seule fois** (déroulé ci-dessous) |
| POST | `/api/v1/counter/staff-session` | non | `{ pin }` (4 chiffres, comme le pavé numérique du dossier initial) → teste le PIN contre les employés actifs du commerce (boutique de l'appareil ou sans boutique) ; 5 échecs → `locked_until = now()+15 min` ; si plusieurs employés correspondent (ne doit pas arriver, voir §6.4) → refus `INVALID_PIN` + audit log |
| DELETE | `/api/v1/counter/staff-session` | oui | déconnexion |
| GET | `/api/v1/counter/cards/{cardToken}` | oui | fiche : prénom, solde, objectif, récompense disponible, type de programme (points → le comptoir demande le montant), 5 dernières opérations |
| POST | `/api/v1/counter/customers/search` | oui | `{ phone }` : recherche exacte par téléphone (E.164) ; renvoie prénom + `cardToken`. En POST (sans clé d'idempotence) : un numéro dans l'URL finirait dans les journaux de requêtes |
| POST | `/api/v1/counter/transactions` | oui | `earn` ; `method` : `scan` (défaut), `phone`, `scanner_usb`, `nfc` (carte NFC lue par la tablette) |
| POST | `/api/v1/counter/transactions/{id}/void` | oui | annulation |
| POST | `/api/v1/counter/redemptions` | oui | `redeem` |
| POST | `/api/v1/counter/enrollments` | oui | inscription par l'employé (prénom + téléphone, consentement demandé oralement → false par défaut) |
| GET | `/api/v1/counter/checkin-qr` | oui | QR à afficher pour les clients (offre Pro) : `{ path: "/q/{slug}?t=…", merchantName, expiresAt }` |
| GET | `/api/v1/counter/nfc-stand` | oui | présentoir NFC actif de la boutique de l'appareil (offre Pro) : `{ path: "/q/{slug}?n=…" }` ou `{ path: null }` |
| POST | `/api/v1/counter/nfc-stand` | oui | crée le présentoir de la boutique s'il n'existe pas (rejouable, verrou de la boutique : un seul à la fois) → `{ path }` |
| GET | `/api/v1/counter/requests` | oui | demandes de tampon en attente de la boutique de l'appareil (20 au plus, non expirées) |
| POST | `/api/v1/counter/requests/{id}/confirm` | oui | `{ amount? }` : validation = `earn` avec la méthode de la demande (`counter_qr` ou `nfc`), dans la même transaction que la demande |
| POST | `/api/v1/counter/requests/{id}/reject` | oui | refus (rejouable) |
| POST | `/api/v1/counter/sync` | oui | `{ operations: [{ idempotencyKey, cardToken, amount?, method }] }` (1 à 50) : opérations faites hors ligne ; pas d'`Idempotency-Key` d'en-tête, chaque opération porte la sienne |
| GET | `/api/v1/counter/gift-cards` | oui | `{ sell, redeemable, presets, validityMonths }` : vente proposée (réglage + offre Pro), saisie d'un code tant qu'une carte vendue peut servir |
| POST | `/api/v1/counter/gift-cards` | oui | `{ amountCents }` (100 à 100 000) : vente d'une carte cadeau payée en caisse → `{ giftCard, path, url, replay }` (201, 200 au rejeu) |
| GET | `/api/v1/counter/gift-cards/{code}` | oui | fiche : solde, montant vendu, fin de validité, état (`active`, `empty`, `expired`, `canceled`), 10 dernières opérations |
| POST | `/api/v1/counter/gift-cards/{code}/redeem` | oui | `{ amountCents }` ≤ solde : débit → `{ operationId, giftCard, replay }` |
| POST | `/api/v1/counter/gift-cards/{code}/void` | oui | `{ operationId }` : annulation d'une vente ou d'un débit (§6.4, cartes cadeaux) |

QR du comptoir et demandes de tampon (`lib/counter/qr.ts`, `lib/counter/checkin.ts`) :
- Jeton `<storeId>.<créneau>.<signature>` : créneau = `floor(epoch / 30 s)`, signature HMAC-SHA256
  (22 caractères base64url) avec une clé dérivée de `CUSTOMER_COOKIE_SECRET` (usage `counter-qr`) ;
  accepté pour le créneau en cours et le précédent seulement (une photo partagée ne sert plus).
- Le client scanne avec l'appareil photo → page `/q/{slug}?t=…` → `POST /public/checkin`. Le
  commerce vient du **cookie** du client ; une boutique invisible sous sa RLS (QR d'un autre
  commerce) → 404 `CARD_NOT_FOUND`, et la page propose l'inscription. Une demande en attente par
  carte et par boutique (rescanner la renvoie) ; un créneau ne sert qu'une fois par carte (index
  unique `(card_id, qr_slot)`, deux envois simultanés renvoient la même demande) ; expiration
  5 minutes (statut `expired` calculé à la lecture).
- Validation : verrou de la demande (`FOR UPDATE`), puis `earnWithinTx` (délai, plafond, règles
  bonus comme un scan), puis `status = confirmed`, `resolved_by`, `resolved_at`, `transaction_id`.
  Une erreur de règle (délai…) annule tout : la demande reste en attente. Une tablette ne voit et
  ne traite que les demandes de **sa** boutique.
- Temps réel : la tablette relit `GET /counter/requests` toutes les 2 s tant que l'écran est
  visible (son + vibration à chaque nouvelle demande). Pas de Supabase Realtime : la tablette
  n'accède jamais directement à la base (CLAUDE.md règle 1) et le rôle `anon` n'a aucun droit.
- Alerte du patron `checkin_rejects` : au moins 5 demandes refusées en 24 h.

NFC depuis le navigateur (`lib/client/nfc.ts`, `lib/counter/nfc.ts`). Web NFC n'existe que dans
Chrome sur Android ; un navigateur ne peut pas faire passer un téléphone pour une carte NFC (ni la
carte web ni un Wallet ne se lisent donc en NFC). Deux usages, à base d'étiquettes NFC :
- **Carte ou porte-clés NFC du client**, lu par la tablette : même contenu que le QR de sa carte
  (enregistrement texte `fp:<qr_token>`), écrit depuis la fiche du client (« Associer une carte
  NFC »), rien côté serveur. Lecture continue dès que l'accès NFC est accordé (sinon un geste sur la
  pastille « NFC ») ; tampon méthode `nfc`, hors ligne compris. Toutes les offres.
- **Présentoir NFC** (offre Pro, comme le QR du comptoir) : un autocollant au comptoir porte
  `/q/{slug}?n=<jeton>`. Le client l'approche de son téléphone : l'iPhone (XS et suivants) et
  Android ouvrent le lien sans application ; la carte web sous Chrome Android le lit aussi
  (bouton « Valider mon passage en NFC »). La page envoie `POST /public/checkin { nfc }` : demande
  de tampon méthode `nfc`, validée à la tablette comme une demande QR.
- Un seul autocollant pour l'inscription et les tampons : sans carte sur ce téléphone (401 ou
  `CARD_NOT_FOUND`), la page du présentoir affiche directement l'inscription (ou la carte retrouvée
  par code SMS) ; dès que le cookie est posé, elle renvoie la demande avec le même jeton fixe, sans
  nouveau contact. Le QR du comptoir, périmé au bout de 30 s, garde son parcours : inscription sur
  `/{slug}`, puis nouveau scan.
- Le présentoir est un appareil `devices.kind = 'nfc_stand'` de la boutique (sans `token_hash` :
  il ne s'authentifie jamais comme tablette), un actif par boutique. Il se crée et s'écrit dans la
  **même fenêtre que le QR client** (bouton « QR / NFC » de la tablette) : un seul endroit pour tout
  ce que le client fait avec son téléphone. Le tableau de bord ne fait que le lister, le renommer ou
  le désactiver ; désactivé, la tablette propose d'en écrire un nouveau. Jeton fixe
  `<id en base64url>.<signature>` (HMAC-SHA256, clé dérivée `nfc-stand`, 45 caractères pour tenir
  sur un NTAG213), jamais stocké, recalculable pour réécrire un autocollant. Un autocollant ne peut
  pas changer toutes les 30 s : c'est la validation par l'employé qui empêche un tampon à distance
  avec un lien recopié ; désactiver le présentoir rend son lien inutile (`NFC_TAG_INVALID`). Créneau
  de la demande = créneau de 30 s de l'heure du contact (même unicité `(card_id, qr_slot)` que le
  QR). Chaque contact met à jour `last_seen_at` du présentoir.
- La tablette ne lit pas un téléphone posé sur elle : l'autocollant se colle sur son **support,
  juste sous l'écran** (pas au dos, où il gênerait la lecture des cartes NFC). Dès que la boutique
  a un présentoir actif, l'écran du comptoir affiche en bas « Téléphone ? Posez-le sur l'autocollant
  NFC juste en dessous ». La tablette ignore sans message son propre autocollant ; un téléphone ou
  une carte bancaire posé sur elle (rien de lisible en NFC) fait afficher où aller.
- Plus tard (dossier initial) : NTAG 424 DNA, dont le compteur signé à chaque contact remplacera le
  jeton fixe (colonnes `nfc_uid`, `nfc_key_ref`, `nfc_last_counter`).

Mode hors ligne (dossier initial §20, `lib/client/offline.ts`, `app/counter/use-offline-sync.ts`) :
- Autorisé hors ligne : ajouter des tampons ou des points (50 opérations au plus en attente,
  stockage local de la tablette). Interdit : récompense, recherche par téléphone, inscription, QR
  client (il faut la base). Une opération n'est mise en file que si **aucune réponse** n'est
  arrivée (erreur réseau), avec la même clé d'idempotence que la tentative : si celle-ci avait
  atteint le serveur, la synchronisation répond `duplicate`, rien n'est compté deux fois.
- La fiche s'affiche avec le dernier solde connu (50 dernières cartes gardées), marquée « non à
  jour » ; bandeau « Hors ligne — N opérations en attente ».
- Envoi au retour du réseau puis toutes les 30 s, un lot par session d'employé (chaque opération
  part sous le nom de son auteur) ; session expirée entre-temps → les opérations sont abandonnées
  et signalées (jamais attribuées à un autre employé). Le serveur revérifie tout : `accepted`,
  `duplicate` ou `rejected` avec le code (délai, plafond, carte inconnue). La date de l'opération
  est celle de l'envoi.

Activation d'un appareil (la RLS de `pairing_codes` empêche de lire le code sans connaître le
commerce) :
1. Limite de débit par IP (10 / heure), puis `codeHash = sha256(code normalisé)` (majuscules, sans
   espaces ni tirets, pour tolérer la saisie sur tablette).
2. `findPairingCodeByHash(codeHash)` (`lib/db/admin.ts`) → `{ merchantId }`, sinon
   400 `PAIRING_CODE_INVALID`.
3. `withMerchant(merchantId)` : `UPDATE pairing_codes SET used_at = now() WHERE code_hash = $1
   AND used_at IS NULL AND expires_at > now() RETURNING store_id`. Aucune ligne →
   `PAIRING_CODE_INVALID` (code expiré ou déjà utilisé, y compris par une requête concurrente).
4. Dans la même transaction : générer le jeton, INSERT `devices` (`token_hash`), audit log.
5. Renvoyer le jeton en clair **une seule fois**.

### 6.2 Public (client final)
| Méthode | Route | Rôle |
| --- | --- | --- |
| GET | `/api/v1/public/merchants/{slug}` | nom, logo, design complet de la carte (v2) et adresse de sa bannière, récompense (pour la page d'inscription) |
| GET | `/api/v1/public/merchants/{slug}/media/{id}` | logo ou photo de bannière envoyés par le commerce (PNG ou JPEG, `Cache-Control` un an `immutable`, `ETag` = sha256) |
| GET | `/api/v1/public/merchants/{slug}/wallet/strip?b=&g=&v=` | bannière Google Wallet (`heroImage`) : PNG 1032 × 338 dessiné selon le design, le solde `b` et l'objectif `g` ; `v` = empreinte du design (cache un an si elle est celle du design actuel, 60 s sinon) |
| GET | `/api/v1/public/merchants/{slug}/wallet/logo?v=` | logo carré 660 × 660 du programme Google (logo envoyé, centré sur la couleur de la carte) |
| POST | `/api/v1/public/enroll` | inscription (CAPTCHA Turnstile vérifié côté serveur) |
| POST | `/api/v1/public/otp/send` | `{ slug, phone, channel? }` : 3/h et 10/j par numéro, code 6 chiffres haché, 10 min ; `channel = auto` (défaut) : par e-mail si le client en a donné un (gratuit), sinon SMS ; `sms` : SMS demandé par le client ; même réponse dans tous les cas |
| POST | `/api/v1/public/otp/verify` | `{ slug, phone, code }` : 5 essais, pose le cookie |
| GET | `/api/v1/public/cards/{id}` | carte web (cookie obligatoire, carte du client du cookie) ; `wallets: { apple, google }` indique les Wallets proposés (Apple configuré ; Google configuré et `GOOGLE_WALLET_PUBLISHED=1`, accès en publication accordé par Google) ; `push: { publicKey } \| null` (notifications web, §8.3) ; `referral: { bonus, slug, code } \| null` (lien de parrainage, §5.6) |
| GET | `/api/v1/public/cards/{id}/manifest` | manifeste de la carte installable (cookie obligatoire, `<link rel="manifest" crossorigin="use-credentials">`) : nom et couleurs du commerce, logo, `start_url = /c/{id}#k=<jeton de reprise>`, `Cache-Control: private, no-store` |
| POST | `/api/v1/public/cards/{id}/push` | `{ endpoint, keys: { p256dh, auth } }` (PushSubscription), cookie obligatoire, 30/min par IP ; `endpoint` https d'un service de notifications connu (§8.3) ; rejouable |
| POST | `/api/v1/public/cards/{id}/push/unsubscribe` | `{ endpoint }`, cookie obligatoire : oublie l'abonnement de ce navigateur |
| POST | `/api/v1/public/cards/{id}/resume-link` | cookie obligatoire → `{ token }` : jeton de reprise à placer après le `#` avant « Sur l'écran d'accueil » (iPhone) |
| POST | `/api/v1/public/cards/{id}/resume` | `{ token }`, sans cookie, 20/min par IP : jeton valide pour cette carte, carte active, client non anonymisé → pose le cookie ; sinon 401 |
| GET | `/api/v1/public/cards/{id}/apple` | `.pkpass` (cookie obligatoire) |
| GET | `/api/v1/public/cards/{id}/google` | redirection vers `pay.google.com/gp/v/save/<jwt>` |
| DELETE | `/api/v1/public/me` | anonymisation du client du cookie (voir §9) |
| POST | `/api/v1/public/me/email` | `{ email \| null }`, cookie obligatoire, 20/h par IP : adresse donnée (en minuscules, annule une désinscription) ou retirée ; renvoie l'adresse masquée |
| POST | `/api/v1/public/email/unsubscribe` | `{ token }` (lien en bas des e-mails, page `/desinscription#t=…`), 30/h par IP : `email_opt_out_at = now()` ; jeton invalide → 400 |
| POST | `/api/v1/public/checkin` | `{ token }` (QR du comptoir scanné) ou `{ nfc }` (présentoir NFC touché), cookie obligatoire, 20/min par IP → demande de tampon en attente |
| GET | `/api/v1/public/checkin/{id}` | suivi par le client : `pending`, `confirmed` (nouveau solde, tampons ajoutés), `rejected`, `expired` |
| GET | `/api/v1/public/gift-cards/{slug}/{code}` | page `/g/{slug}/{code}` d'une carte cadeau, sans cookie, 30/min par IP : nom, logo et couleurs du commerce, solde, montant vendu, fin de validité, état ; rien de personnel. Commerce résolu par `findMerchantBySlug` ; code inconnu sous ce commerce → 404 `GIFT_CARD_NOT_FOUND` |

### 6.3 Web service Apple (imposé, chemins exacts)
Base déclarée dans la carte : `webServiceURL = ${APP_URL}/api/wallet/apple`.
| Méthode | Route | Réponse |
| --- | --- | --- |
| POST | `/v1/devices/{deviceLibraryId}/registrations/{passTypeId}/{serial}` | 201 créé, 200 existant, 401 mauvais jeton |
| DELETE | idem | 200 |
| GET | `/v1/devices/{deviceLibraryId}/registrations/{passTypeId}?passesUpdatedSince=` | `{ serialNumbers, lastUpdated }` ou 204 (via `listUpdatedSerialsForDevice`, sans jeton) |
| GET | `/v1/passes/{passTypeId}/{serial}` | `.pkpass` à jour + `Last-Modified` ; 304 si `If-Modified-Since` ≥ `updated_at` |
| POST | `/v1/log` | journaliser les messages (sans données perso) |

Précisions d'implémentation (étape 6) :
- `lastUpdated` est un horodatage en millisecondes ; la comparaison avec `cards.updated_at`
  (microsecondes en base) se fait à la milliseconde, sinon la carte paraîtrait toujours modifiée.
- `pushToken` (hexadécimal) et les identifiants d'URL sont contrôlés avant tout accès à la base.
- Les fichiers de `wallet-models/` sont déclarés dans `outputFileTracingIncludes` (next.config.ts)
  pour être embarqués dans les fonctions Vercel.
- Icônes du modèle : **provisoires** (fond bleu, anneau blanc), à remplacer avant la mise en ligne.

### 6.4 Dashboard (patron) — MVP
| Méthode | Route | Permission |
| --- | --- | --- |
| GET | `/api/v1/dashboard/overview?from=&to=` | owner, manager ; `revenue: { total, visitsWithAmount, averageBasket }` : somme des montants saisis au comptoir (passages non annulés, hors bienvenue et parrainage ; montant obligatoire en points, facultatif en tampons), panier moyen = total / passages avec montant (null sans montant) |
| GET/PATCH | `/api/v1/dashboard/program` | lecture owner/manager, écriture owner  ; **options du commerçant**, coupées par défaut : `referralEnabled` + `referralBonus` (1 à 100, §5.6) et `askAmount` (tampons : champ montant facultatif au comptoir ; points : toujours demandé). Tant qu'une option est coupée, rien ne change pour les clients ni au comptoir |
| POST | `/api/v1/dashboard/media` | owner — `{ kind: logo \| banner, data: base64 }` (image déjà cadrée et réduite par le navigateur) |
| GET | `/api/v1/dashboard/customers?segment=&cursor=&limit=` | owner, manager — `segment` (offre Pro) : groupe de clients ; en première page, `counts` = taille de chaque groupe (null en Essentiel) |
| POST | `/api/v1/dashboard/customers/search` | owner, manager — `{ search, cursor?, limit? }` (prénom ou téléphone) ; en POST pour que la recherche n'apparaisse jamais dans les journaux de requêtes ; lecture, donc permise abonnement inactif |
| GET | `/api/v1/dashboard/customers/{id}` | owner, manager |
| POST | `/api/v1/dashboard/customers/{id}/adjustments` | owner, manager |
| DELETE | `/api/v1/dashboard/customers/{id}` | owner |
| GET | `/api/v1/dashboard/customers/export` (CSV) | owner (audit log) |
| GET | `/api/v1/dashboard/customers/at-risk` | owner, manager |
| GET/POST/PATCH | `/api/v1/dashboard/staff` | owner |
| GET/POST/PATCH | `/api/v1/dashboard/stores` | owner |
| GET/PATCH | `/api/v1/dashboard/devices` (révocation) | owner |
| POST | `/api/v1/dashboard/devices/pairing-codes` | owner |
| GET | `/api/v1/dashboard/staff-activity?days=7` | owner, manager (alerte : plus de 3 × la moyenne des **autres** employés actifs) |
| GET/POST | `/api/v1/dashboard/campaigns` | owner, manager — GET : quota, taille des groupes, 30 dernières campagnes (clients revenus) ; POST `{ segment, header ≤ 40, body ≤ 160 }` (2/semaine max) |
| GET | `/api/v1/dashboard/transactions?store=&staff=&type=&cursor=&limit=` | owner, manager — historique de toutes les opérations |
| GET/PATCH | `/api/v1/dashboard/automations` | lecture owner/manager, écriture owner — messages automatiques (voir ci-dessous) |
| GET | `/api/v1/dashboard/alerts` | owner, manager — alertes de sécurité des 7 derniers jours (offre Pro) |
| GET/PUT/PATCH | `/api/v1/dashboard/gift-cards` | lecture owner/manager, écriture owner — cartes cadeaux (voir ci-dessous) |
| PATCH | `/api/v1/dashboard/account` | owner — `{ name?, ownerEmail? }` (infos du commerce) |
| POST | `/api/v1/dashboard/billing/checkout` | owner |
| POST | `/api/v1/dashboard/billing/portal` | owner |
| GET/POST | `/api/v1/dashboard/account` | POST : création du compte (session Supabase sans commerce, idempotent, `acceptTerms: true` obligatoire, `kind` facultatif = type de commerce, voir ci-dessous) ; GET : commerce, abonnement, offre en vigueur (`plan`, `features`, `staffLimit`), services de la plateforme branchés sur ce serveur (`integrations` : `apple_wallet`, `google_wallet`, `scheduler`, `email`, `sms`, `payments`, booléens tirés de la seule présence des variables d'environnement, jamais leur valeur) |
| GET | `/api/v1/dashboard/account/slug?value=` | session Supabase (même sans commerce) — `{ slug, available, reason: invalid | reserved | taken | null, suggestion }`, vérification pendant la saisie ; 120 par 10 min et par compte (`rate_limits`) |
| GET | `/auth/confirm?token_hash=&type=email` | lien de l'email de connexion (modèle `docs/supabase/email-connexion.html`) : vérifié par le serveur (`verifyOtp`), il marche dans n'importe quel navigateur ; session posée, redirection fixe vers `/dashboard` (sinon `/dashboard/connexion?erreur=lien`) |
| GET | `/auth/callback?code=` | ancien lien magique (PKCE, modèle d'email par défaut) : ne marche que dans le navigateur de la demande ; gardé tant que le modèle n'est pas changé |

Règles complémentaires :
- **Précisions d'implémentation (étape 8).** Le tableau de bord n'exige pas `Idempotency-Key` ; si
  l'en-tête est fourni (UUID), il sert de clé aux ajustements. Les cookies rafraîchis par Supabase
  sont reposés sur chaque réponse. Liste des clients : curseur à la milliseconde, numéros masqués
  (complets dans la fiche et l'export). Export CSV : BOM UTF-8, séparateur `;`, cellules commençant
  par `= + - @` neutralisées sauf un numéro E.164.
- **Campagnes.** Groupes (`lib/dashboard/segments.ts`) : `all`, `new` (carte de moins de 30 j),
  `loyal` (3 jours de visite ou plus en 90 j), `near_reward` (il manque au plus 20 % de
  `cards.goal`, au moins 1), `reward_ready` (solde ≥ objectif), `at_risk` (absent depuis 30 j) ;
  toujours cartes actives, clients non anonymisés **et consentants**. Quota : 2 campagnes `broadcast`
  sur 7 jours glissants (verrou consultatif par commerce) → 409 `CAMPAIGN_QUOTA_REACHED` avec
  `retryAfter` ; groupe vide → 409 `CAMPAIGN_NO_RECIPIENTS`. Livraisons enregistrées tout de
  suite, lots `campaign.batch` de 100 dans la même transaction, audit `campaign.send` (groupe et
  nombre, rien de personnel). « Revenus » : cartes livrées avec un `earn` non annulé dans les 7 jours
  suivant la livraison (calculé à la lecture). Abonnement suspendu ou résilié : 402 (écriture
  bloquée), et les relances automatiques ne partent pas non plus (règle 8).
- **Offres (`lib/billing/plans.ts`, rééquilibrées le 2026-10-24).** Essentiel : carte, comptoir,
  affiche, éditeur, règles bonus, **tous les messages automatiques** (`automations` : bienvenue,
  presque là, récompense, anniversaire, relance), statistiques et historique, **3 employés actifs**
  (création ou réactivation au-delà → 403 `PLAN_LIMIT_REACHED`, vérifié sous le verrou des
  employés). Pro : en plus `campaigns`, `segments`, `alerts`, `counter_qr`, `referral`
  (parrainage), `revenue` (montant au comptoir pour les tampons, CA et panier moyen ; `revenue: null`
  sinon), `reviews` (avis Google), `offers` (offres limitées), `gift_cards` (vente de cartes
  cadeaux), employés illimités ; refus →
  403 `PLAN_UPGRADE_REQUIRED`. Couper une option Pro reste toujours possible. L'offre choisie
  s'applique aussi pendant l'essai ; **sans abonnement** : offre Pro jusqu'à `trial_ends_at`.
  Le comptoir et les cartes ne dépendent jamais de l'offre (règle 8) : hors Pro, le parrainage n'est
  simplement plus accordé, une offre limitée déjà créée reste utilisable jusqu'à sa fin, et une
  carte cadeau déjà vendue jusqu'à sa date de fin.
- **Avis Google (`lib/dashboard/reviews.ts`, Pro).** `GET/PUT /api/v1/dashboard/reviews` `{ url | null }` :
  lien `https` d'un domaine Google uniquement (affiché sur les cartes). Sur la carte web, bouton
  « Laisser un avis » après 2 passages (hors bienvenue et parrainage). Aucun message envoyé : rien à
  voir avec la prospection, pas de consentement à demander.
- **Offres limitées (`lib/loyalty/offers.ts`, Pro).** Tables `offers` et `offer_uses` (RLS ;
  `offer_uses` sans UPDATE ni DELETE pour le rôle applicatif). `GET/POST/PATCH /api/v1/dashboard/offers`
  (création Pro, 366 jours au plus, arrêt toujours permis) ; `POST /api/v1/counter/offers/use`
  `{ cardToken, offerId }` avec Idempotency-Key, carte verrouillée (`FOR UPDATE`) : 409
  `OFFER_NOT_AVAILABLE` (hors période, arrêtée, autre commerce) ou `OFFER_ALREADY_USED` (usage
  unique). Offres en cours sur la fiche du comptoir et la carte web, avec « déjà utilisée ».
- **Cartes cadeaux (`lib/loyalty/gift-cards.ts`, Pro, décision du 2026-10-22).** Vendues au comptoir,
  payées en caisse (FidéliPass n'encaisse rien), jamais hors ligne, dépensées en une ou plusieurs fois.
  Anonymes : le code (10 caractères parmi `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, environ 49 bits, unique
  dans le commerce, `lib/loyalty/gift-code.ts`) est leur seul secret ; QR `fg:<code>` à présenter,
  page `/g/{slug}/{code}` (slug `g` réservé). Réglages sur `merchants` : `gift_cards_enabled` (défaut
  **false**), `gift_card_validity_months` (3 à 36, défaut 12), `gift_card_presets` (1 à 6 montants en
  centimes, défaut 20, 30, 50 €). Montants en centimes entiers, 1 € à 1 000 €. Fin de validité : début
  du jour qui suit, N mois après la vente, dans le fuseau du commerce (affichée « jusqu'au … inclus »).
  Tables `gift_cards` (`balance_cents` = cache, `CHECK 0 ≤ balance ≤ initial`, statut `active` /
  `canceled`) et `gift_card_operations` (journal : `sell` +, `redeem` −, `void` = opposé de la ligne
  annulée, `voids_operation_id` unique), RLS ; le rôle applicatif n'a ni UPDATE ni DELETE sur le
  journal. Chaque écriture du comptoir : Idempotency-Key unique par commerce (rejeu = même réponse,
  `replay: true` ; deux envois simultanés : la contrainte unique tranche), carte cadeau verrouillée
  (`FOR UPDATE`), puis solde **recalculé** depuis le journal dans la même transaction. Débit refusé :
  carte annulée (409 `GIFT_CARD_CANCELED`), arrivée à sa fin (`GIFT_CARD_EXPIRED`), montant > solde
  (`GIFT_CARD_BALANCE_TOO_LOW`). Annulation au comptoir, mêmes règles que §5.3 (employé : la sienne,
  5 minutes ; manager et patron : toutes) ; une vente ne s'annule que si rien n'est dépensé
  (`GIFT_CARD_IN_USE`) et annule alors la carte ; audit `gift_card.void`. Vendre exige l'offre Pro
  (403 `PLAN_UPGRADE_REQUIRED`) et la vente activée (409 `GIFT_CARDS_DISABLED`) ; une carte déjà
  vendue reste **toujours** utilisable, hors Pro et vente coupée comprises (règle 8). Tableau de bord :
  `GET` réglages, `allowed`, totaux (`count`, `soldCents` et `redeemedCents` hors lignes annulées,
  `outstandingCents` = solde des cartes valables, `expiredCents` = solde des cartes arrivées à leur
  fin) et 50 dernières cartes ; `PUT { enabled, validityMonths, presets }` (activer : Pro ; audit
  `gift_cards.settings`) ; `PATCH { id, canceled: true }` (carte perdue ou volée, permis abonnement
  inactif ; audit `gift_card.cancel`). Contrôle des soldes : `findGiftCardDiscrepancies`
  (db/schema.sql §5), dans `balance-reconcile` et `npm run db:reconcile`.
- **Groupes de clients.** Mêmes définitions que les campagnes, plus `lapsed` (absent depuis 60 j).
  Dans la liste des clients, le groupe ne demande pas l'accord marketing (c'est une liste, pas un
  envoi) ; la recherche porte toujours sur tous les clients.
- **Automatisations (`merchants.automations jsonb`, `lib/automations/`).** Cinq messages, chacun
  `{ enabled, header ≤ 40, body ≤ 160 }` : `welcome` (inscription), `reward` (récompense
  débloquée) — toutes offres, sans accord marketing (état de la carte) ; `near_reward` (« presque
  là », état de la carte, sans accord marketing), `birthday` et `winback` (`days` ∈ 30, 45, 60, 90 ;
  accord marketing obligatoire) — offre Pro. Variables remplies carte par carte
  (`lib/messaging/tokens.ts`) : `{prenom}`, `{commerce}`, `{recompense}`, `{solde}` (« 4 / 10 »),
  `{reste}` (« 1 tampon »), `{objectif}` ; `{balance}` et `{goal}` restent compris. Lecture
  tolérante (réglage illisible → valeur par défaut, textes de `messages/fr.json` §automations).
  PATCH partiel (un ou plusieurs messages) ; message Pro modifié sans l'offre → 403. Audit
  `automations.update` (`{ kinds }`, aucun texte). Message coupé ou hors offre : rien n'est envoyé.
  Au moment de l'envoi, un état dépassé n'envoie rien (récompense déjà utilisée, « presque là »
  franchi).
- **Alertes (`lib/dashboard/alerts.ts`).** Calculées à la lecture (rien n'est bloqué) sur 7 jours :
  `card_volume` (plus de 5 opérations du comptoir sur une carte en 24 h glissantes, corrections du
  patron exclues), `staff_volume` (plus de 3 × la moyenne des autres employés), `voids` (3
  annulations ou plus par employé), `pin_locks` (audit `device.locked`, haute à partir de 2),
  `revoked_device` (audit `device.revoked_attempt`, écrit au plus une fois par heure quand une
  tablette révoquée se présente), `high_amount` (audit `fraud.high_amount`), `otp_spike` (au moins
  10 codes SMS en 24 h et plus de 3 × la moyenne des 30 jours précédents). Prénom seulement,
  jamais de téléphone.
- **Infos du commerce.** Le nom change sur toutes les cartes installées (`wallet.refresh` +
  classe Google) ; le slug ne change jamais (imprimé sur les affiches). Audit `merchant.update`.
- **Design de la carte (éditeur du patron).** `programs.design` suit `lib/card-design/schema.ts`
  (version 2) : modèle de départ, couleurs, tampons (forme, icône au trait, tampon illustré ou logo,
  couleurs, bordure, tampons penchés, style des cases vides — contour, pointillés, transparent,
  plein —, numéros des cases vides, icône de la dernière case), bannière (couleur, dégradé orienté,
  motif SVG, photo de la bibliothèque `public/card-library` ou photo envoyée, voile), logo, libellé
  du compteur, deux champs (dont un texte libre de 30 caractères), conditions. Bibliothèque :
  23 formes, 219 icônes Lucide en 14 thèmes, 50 tampons illustrés, 38 photos et textures,
  10 motifs, 54 modèles en 7 familles et 24 palettes (contraste du texte vérifié par les tests).
  Une option ajoutée a toujours une valeur par défaut : un design enregistré avant elle reste valide.
  Icônes : 26 icônes au trait dessinées pour FidéliPass (`lib/card-design/icons-extra.ts`) pour les
  métiers absents de Lucide, épaisseur du trait réglable (`stamp.iconWeight` : fin, normal, épais).
  Assistant de l'éditeur : catalogue `lib/card-design/sectors.ts` (10 domaines, 55 spécialités avec
  leurs icônes, illustrations, photo, modèles, couleur et forme conseillés) et thèmes pro calculés
  depuis la couleur de la marque et son style (`lib/card-design/themes.ts`, contraste garanti par
  `lib/card-design/color.ts`) ; 10 modèles « Pro et sobre ». Le choix du patron est gardé dans
  `design.profile` (domaine, spécialité, couleur, style), sans effet sur le dessin. `PATCH /program` exige le design **complet**, validé par
  `cardDesignSchema` ; les images citées doivent appartenir au commerce et être du bon type (sinon
  400 `INVALID_INPUT` sur `design.logo.mediaId` ou `design.banner.mediaId`). Lecture tolérante :
  ancien format `{ bg, fg, label, rulesText }` repris, `{}` = design FidéliPass, valeur invalide
  remplacée par sa valeur par défaut (une carte ne casse jamais). Nom, design ou récompense
  modifiés : dans la même transaction, toutes les cartes **actives** du programme passent à
  `updated_at = now()` (l'iPhone ne recharge qu'une carte dont la date avance) et des événements
  `wallet.refresh` sont créés par lots de 100, en plus de `wallet.google.class`. L'objectif seul
  ne redessine rien (objectif figé par carte).
- **Images envoyées (`POST /dashboard/media`).** Stockées dans PostgreSQL (table `media`, RLS
  comme les autres tables du commerce), jamais dans un service externe. Format réel lu dans les
  octets (PNG ou JPEG, le type annoncé est ignoré) ; logo ≤ 512 Ko, 64 à 2048 px de côté ;
  bannière ≤ 1 Mo, 750–2400 × 240–800 px, proportion 2,6 à 3,5 (le navigateur la redessine en
  1125 × 369, le bandeau Apple @3x). Audit `media.upload`. Une image ne change jamais : un nouvel
  envoi crée un nouvel identifiant.
- **PIN unique par commerce.** Le comptoir identifie l'employé par son seul PIN : deux employés
  actifs du même commerce ne peuvent donc pas avoir le même. À la création ou au changement d'un
  PIN, le comparer (argon2 `verify`) à tous les employés actifs du commerce → 409
  `PIN_ALREADY_USED`. Réactiver un employé exige un nouveau PIN (l'ancien n'est connu que haché, son
  unicité ne peut plus être vérifiée).
- **Création du compte commerçant.** Après le premier lien magique : vérifier le slug avec
  `findMerchantBySlug`, générer l'`id` du commerce côté serveur (`randomUUID()`), puis
  `withMerchant(id)` pour insérer `merchants` (avec `owner_email` = email de la session Supabase),
  la première boutique et le programme par défaut, dans une seule transaction. La politique RLS de `merchants` exige que l'`id` soit connu avant l'insertion.
  `acceptTerms: true` est obligatoire (conditions générales + accord de sous-traitance, case non
  cochée par défaut) : sinon 400 `INVALID_INPUT` sur `acceptTerms`. `merchants.terms_accepted_at` et
  `terms_version` (`TERMS_VERSION`, `lib/legal/entity.ts`) gardent la preuve de l'acceptation. Les
  adresses des pages légales (`lib/legal/documents.ts`) sont réservées, comme les préfixes de langue.
  Adresse demandée invalide après nettoyage (`slugify`, `lib/slug.ts`) → 400 sur `slug`. Adresse
  tirée du nom et déjà prise : suffixe `-2` à `-9`, puis 4 caractères aléatoires (48 caractères
  au plus). `kind` (`lib/dashboard/business-kinds.ts` : barbier, coiffure, beauté, café,
  boulangerie, snack, pizzeria, restaurant, boutique, autre) donne à `programs.design` le modèle
  de carte du métier ; sans type ou « autre », design par défaut (`{}`). La récompense et le
  nombre de tampons proposés pour chaque type sont pré-remplis par le formulaire, pas par le serveur.

### 6.5 Interne
| Méthode | Route | Rôle |
| --- | --- | --- |
| GET/POST | `/api/internal/outbox/dispatch` | traite jusqu'à 50 événements dus (cron Vercel chaque minute, en GET) |
| GET | `/api/health` | `SELECT 1`, renvoie `{ ok: true, time }` |
| POST | `/api/webhooks/stripe` | webhooks Stripe |
| GET/POST/PUT | `/api/inngest` | fonctions Inngest |

---

## 7. Outbox (`lib/outbox/`)

### 7.1 Écriture
`enqueueOutbox(tx, kind, payload, { runAt? })` insère dans `outbox_events` **avec la transaction
courante**. Jamais d'appel externe dans une transaction métier.

### 7.2 Traitement
`dispatchOutbox(limit = 50)` :
```sql
UPDATE outbox_events
   SET attempts = attempts + 1, next_run_at = now() + interval '2 minutes'
 WHERE id IN (SELECT id FROM outbox_events
               WHERE status = 'pending' AND next_run_at <= now()
               ORDER BY next_run_at LIMIT $1
               FOR UPDATE SKIP LOCKED)
RETURNING *;
```
Cette requête s'exécute avec la connexion admin (`claimOutboxEvents` dans `lib/db/admin.ts`),
car elle porte sur tous les commerces et `outbox_events` est sous RLS.
Pour chaque ligne : `handlers[kind](payload, { merchantId })`, où le handler lit et écrit les
données métier dans `withMerchant(event.merchant_id)` (connexion applicative, RLS active).
Succès → `completeOutboxEvent` (`status='done', done_at=now()`).
Échec → `failOutboxEvent` : `next_run_at = now() + backoff(attempts)` avec backoff 10 s, 1 min,
5 min, 30 min, 2 h, 12 h ; après 8 tentatives → `status='failed'` + Sentry. `last_error` ne
contient jamais de données personnelles.

Déclenchement : `after()` juste après la réponse d'une route qui a écrit dans l'outbox, + cron
Vercel chaque minute sur `/api/internal/outbox/dispatch` (filet de sécurité). Ce cron exige
**Vercel Pro** (le plan Hobby limite les crons à une exécution par jour et interdit l'usage
commercial). En local, `after()` suffit ; on peut aussi appeler la route à la main.

### 7.3 Types d'événements (MVP)
| kind | Payload | Handler |
| --- | --- | --- |
| `wallet.update` | `{ cardId, reason }` | `reason = referral` : message « Merci pour le parrainage » (texte de la plateforme) écrit et envoyé comme un message automatique ; `reason in (near_reward, reward)` : message automatique (si activé) écrit dans `cards.last_message` (« Actualité » Apple) ; Apple : signal APNs à chaque `wallet_registrations` de la carte ; Google : PATCH du solde ; si `reason in (near_reward, reward, redeem)` → `addMessage`, `TEXT_AND_NOTIFY` si quota OK ; enfin, si un message automatique a été écrit, notification web (§8.3) |
| `wallet.google.create` | `{ cardId }` | création de l'objet Google (idempotent : 409 = déjà créé) |
| `wallet.google.class` | `{ programId }` | création/mise à jour de la classe Google |
| `wallet.refresh` | `{ cardIds[] }` (1 à 100) | design, nom ou récompense changés : signal APNs à chaque iPhone abonné (il recharge la carte, avec le nouveau bandeau) et PATCH de chaque objet Google (raison `design`, sans message) |
| `message.welcome` | `{ cardId }` | message de bienvenue sur la carte (texte du patron ; coupé → rien) |
| `campaign.batch` | `{ campaignId, cardIds[], walletOnly? }` | lot de 100 cartes ; `campaign_deliveries` ON CONFLICT DO NOTHING ; notifications web en dernier (§8.3) ; `walletOnly` : lot reporté faute de quota Google, seule la carte Google reçoit le message (Apple et notification web déjà partis) |
| `sms.send` | `{ phone, template, vars }` | fournisseur SMS |
| `email.send` | `{ to, template, vars, sealed? }` | fournisseur email (patron ; code de récupération du client, `sealed` = code chiffré) |

Règle : chaque handler est **rejouable sans risque** (envoie l'état complet, jamais « +1 »).

Précisions d'implémentation :
- Le contenu de chaque type est validé par un schéma Zod (`lib/outbox/payloads.ts`) ; contenu
  invalide, type inconnu ou `PermanentOutboxError` → `failed` immédiatement, sans nouvel essai.
- `sms.send` et `email.send` : une fois l'événement terminé (`done` ou `failed`), le contenu est
  réduit au gabarit (le téléphone ou l'adresse ne restent pas dans la base). Les variables
  sensibles (code SMS) voyagent chiffrées dans `sealed`, jamais en clair.
- `last_error` est tronqué à 500 caractères et masque numéros de téléphone et emails.
- La route du cron accepte **GET** (c'est ainsi que Vercel Cron l'appelle, avec
  `Authorization: Bearer <CRON_SECRET>`) et POST.

### 7.4 Quota Google (3 notifications / carte / 24 h)
Avant `TEXT_AND_NOTIFY` : compter `notification_quota` sur 24 h glissantes. ≥ 3 → envoyer `TEXT`
(sans notification). Priorité : reward/redeem > campagne. Une campagne qui n'a pas de quota
attend le lendemain.

---

## 8. Cartes Wallet

### 8.1 Apple (`lib/wallet/apple.ts`)
- `buildApplePass(card)` : `PKPass.from({ model: 'wallet-models/loyalty.pass', certificates }, {...})`,
  `storeCard`, champs : en-tête `balance` (libellé du compteur du design, « 7 / 10 »,
  `changeMessage: 'Votre carte : %@'`), secondaires : les deux champs choisis dans le design
  (`field1`, `field2`, le second aligné à droite), dos `rules` (conditions du design ou texte par
  défaut), `news` (`changeMessage: '%@'`), `address`. Code-barres QR `fp:<qr_token>`.
  `webServiceURL`, `authenticationToken = card.apple_auth_token`, `serialNumber = card.apple_serial`.
- Design : couleurs de fond, de texte et de libellés du design ; bandeau `strip.png` (375 × 123 pt,
  @2x et @3x, le @3x omis au-delà de 300 Ko) dessiné côté serveur par `next/og`
  (`lib/card-design/png.ts`) : fond (couleur, dégradé linéaire ou radial à deux ou trois couleurs,
  motif, photo recadrée et son voile), décor détouré éventuel (`design.decor` : PNG transparent de
  `public/card-library/decors`, photos de produits ou illustrations, avec son opacité) et tampons
  (forme, icône, effet), même géométrie que la carte web (`lib/card-design/render.ts`). Le liseré
  et la finition (`layout.frame`, `layout.finish`) ne concernent que la carte web. Logo envoyé dans l'éditeur
  (`logo.png`, 160 × 50 pt, @2x et @3x), sinon logo HTTPS du commerce ; `logoText` = nom du
  commerce, sauf si un logo est envoyé avec « afficher le nom » désactivé. Les images de
  `public/card-library` sont embarquées dans les fonctions concernées (`outputFileTracingIncludes`).
- `pushApple(cardId)` : connexion HTTP/2 unique vers `api.push.apple.com`, `apns-topic =
  APPLE_PASS_TYPE_ID`, corps `{}`. Réponse 410 → supprimer l'enregistrement.

### 8.2 Google (`lib/wallet/google.ts`)
- Classe par programme : `${ISSUER}.program_<uuid sans tirets>`.
- Objet par carte : `${ISSUER}.card_<uuid sans tirets>`, `loyaltyPoints.balance.int`,
  `barcode { type: QR_CODE, value: fp:<qr_token>, alternateText: « À présenter au comptoir » }` (langue
  du client). Ni `accountId` ni `accountName` : Google afficherait l'identifiant technique de la carte
  sous le QR et en « ID de membre », et répéterait le prénom déjà présent dans les champs.
- Lien d'ajout : JWT RS256 signé avec la clé du compte de service, `typ: savetowallet`,
  `origins: [APP_URL]`, payload contenant seulement `{ id, classId }` (objet déjà créé).
- Mise à jour : `PATCH loyaltyObject/{id}` avec le solde complet, la bannière et les champs.
- Design : classe `hexBackgroundColor` = fond du design, `programLogo` = logo envoyé
  (`/public/merchants/{slug}/wallet/logo?v=`), sinon logo HTTPS du commerce, sinon l'initiale du
  commerce aux couleurs du design (même route, PNG 660 × 660, comme la carte web ; aussi icône de la
  carte installée). Version `v` : empreinte du design, plus l'initiale quand c'est elle le logo.
  Objet : `loyaltyPoints` (libellé du compteur), `secondaryLoyaltyPoints` (objectif), `heroImage` =
  `/public/merchants/{slug}/wallet/strip?b=&g=&v=` (l'adresse change avec le solde et le design :
  Google relit l'image), `textModulesData` = les deux champs du design, les règles et l'adresse de
  la première boutique (si elle est renseignée, comme au dos de la carte Apple).

Précisions d'implémentation (étape 7) :
- Classe : `reviewStatus: 'UNDER_REVIEW'` ; logo comme ci-dessus (Google exige une image publique en
  HTTPS). Classe déjà existante (409) → `PATCH`.
- Objet : création idempotente (409 = déjà créé) ; classe absente (404) → classe créée puis
  nouvel essai ; objet absent lors d'un `PATCH` (404) → recréé avec l'état courant.
- `GET /public/cards/{id}/google` : si l'outbox n'a pas encore créé l'objet, il est créé à ce
  moment-là (route publique, pas le comptoir), car le lien ne contient que `{ id, classId }`.
- `message.welcome` attend que l'objet existe (sinon nouvel essai par l'outbox) ; les messages
  portent l'identifiant `evt-<id de l'événement>` pour qu'un nouvel essai ne crée pas de doublon.
- Sans compte Google configuré (local, ou MVP lancé sans Wallet) : la partie Google est sautée (`logInfo`), en production aussi ; le reste du handler continue (Apple, notification web, e-mail). Les réglages du tableau de bord montrent « Google Wallet » non branché.

### 8.3 Carte web installable et notifications web (`lib/notify/web-push.ts`, `lib/loyalty/card-app.ts`)
Pour le MVP sans Wallet (aucun compte Apple Developer ni émetteur Google) : la carte web s'installe
sur l'écran d'accueil et reçoit des notifications, gratuitement (protocole Web Push, clés VAPID).
- Variables : `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (`mailto:`), générées une fois
  par `npm run push:keys` ; ne plus les changer (les abonnements en dépendent). Sans elles : `push: null`,
  aucun envoi, intégration « Notifications web » non branchée dans les réglages.
- Table `push_subscriptions` (RLS) : `(card_id, endpoint)` unique, clés `p256dh` et `auth`.
- Adresses acceptées : https sans port, sur `fcm.googleapis.com`, `web.push.apple.com`,
  `*.push.services.mozilla.com`, `*.notify.windows.com` (le serveur n'appelle jamais une adresse
  arbitraire fournie par le navigateur).
- Envoi : `sendCardNotifications(merchantId, items)` lit les abonnements dans `withMerchant`, envoie
  (10 en parallèle, TTL 24 h, `Topic` = genre du message) `{ title: nom du commerce, body: titre + texte
  du message, tag, url: /c/{id} }` ; 404/410 → abonnement supprimé ; autre échec → `logError` sans
  l'adresse. **Ne lève jamais d'exception** et passe **en dernier** dans les handlers (`wallet.update`
  pour `near_reward`/`reward`, `campaign.batch` pour campagnes, anniversaire et relance) : un nouvel
  essai après un échec Apple ou Google ne renvoie pas la notification. Un simple tampon ne notifie pas.
- Service worker `public/card-sw.js` (portée `/c/`) : affiche la notification, ouvre la carte au toucher.
- iPhone : notifications seulement pour une carte ouverte depuis l'écran d'accueil (iOS 16.4+), dont
  les cookies sont séparés de Safari. Jeton de reprise (`lib/auth/card-link.ts`, JWT HS256, clé dérivée
  `card-resume`, 1 an, `{ sub: customerId, mid, cid }`) placé après le `#` de l'adresse (jamais envoyé
  au serveur ni journalisé) pendant que les étapes « Partager → Sur l'écran d'accueil » sont ouvertes,
  et dans `start_url` du manifeste ; la carte l'échange contre le cookie (`POST …/resume`).

### 8.4 E-mails aux clients (`lib/notify/card-email.ts`)
E-mail **facultatif** du client (`customers.email`, minuscules ; `email_opt_out_at` = désinscrit),
donné à l'inscription ou depuis la carte. Brevo (`EMAIL_PROVIDER_API_KEY`), gratuit dans la limite
de l'offre (300/jour) ; sans clé : rien en production, affiché dans le terminal en local.
- `sendCardEmails(merchantId, items, { kind })` : comme les notifications web, **en dernier** dans
  les handlers et **sans jamais lever d'exception** ; jamais à un client désinscrit ou anonymisé.
  - `message.welcome` : e-mail de bienvenue (`card_welcome`), même si le message de bienvenue du patron
    est coupé, avec le **lien de la carte** `APP_URL/c/{id}#k=<jeton de reprise>` (ouvre la carte sur
    n'importe quel téléphone : récupération gratuite) ;
  - `wallet.update` (`near_reward`, `reward`) et `campaign.batch` (campagnes, anniversaire, relance ;
    clients consentants) : `card_message` (sujet « commerce : titre », texte, lien de la carte).
  - Chaque e-mail finit par le lien `APP_URL/desinscription#t=<jeton>` (`lib/auth/email-link.ts`, JWT
    HS256, clé dérivée `email-unsubscribe`). La page demande un toucher avant d'envoyer la désinscription.
- Code de récupération (`requestOtp`) : par e-mail (`email.send`, gabarit `otp`, code chiffré dans
  `sealed`) si le client a une adresse, sinon SMS ; le client peut demander le SMS.
- Tableau de bord : adresse visible dans la fiche client (avec « désinscrit ») et dans l'export CSV.

### 8.3 Lecture NFC des cartes Wallet au comptoir (facultative)
Le NFC de la tablette lu par le navigateur (Web NFC) ne parle pas les protocoles des Wallet, et une
carte web ne peut jamais être lue en NFC. Les cartes Apple et Google se lisent avec un **lecteur
externe compatible** (Apple VAS et Google Smart Tap, par exemple Dot Origin VTAP100), branché en
USB et réglé en clavier : il tape le message de la carte suivi d'Entrée, comme une douchette, et le
comptoir l'ouvre (méthode `scanner_usb`). Message = contenu du QR, `fp:<qr_token>`.
- Apple : `APPLE_NFC_PUBLIC_KEY` (clé publique du lecteur, X.509 SubjectPublicKeyInfo ECDH P-256 en
  base64) → `nfc { message, encryptionPublicKey }` sur chaque carte active. Exige un certificat de
  carte avec le droit NFC, accordé par Apple sur demande : sans lui, l'iPhone refuse la carte. Les
  cartes déjà installées le reçoivent à leur prochaine mise à jour.
- Google : `GOOGLE_SMART_TAP_ENABLED=1` quand Google a activé Smart Tap pour le compte émetteur
  (identifiant de collecteur, clé du lecteur déposée dans la console) → classe `enableSmartTap`,
  `redemptionIssuers = [GOOGLE_WALLET_ISSUER_ID]`, objet `smartTapRedemptionValue`. Les classes
  existantes se mettent à jour à la prochaine modification du programme, les objets à leur prochain
  `PATCH`.

---

## 9. RGPD — anonymisation d'un client

`eraseCustomer(merchantId, customerId, actor)` dans une transaction :
- `customers` : `first_name = 'Client supprimé'`, `phone_e164 = 'deleted:<id>'`, `birthday = NULL`,
  `consent_marketing_at = NULL`, `deleted_at = now()`.
- `cards` : `status = 'expired'` ; outbox `wallet.update` (la carte Apple/Google passe en expirée).
- Supprimer les `otp_codes` du client et ses SMS encore en attente dans l'outbox.
- `wallet_registrations` : supprimés par le handler `wallet.update` (reason `expire`) **juste après**
  le signal APNs. Les supprimer dans la transaction empêcherait l'iPhone d'apprendre l'expiration.
- `email = NULL`, `email_opt_out_at = NULL`.
- `push_subscriptions` des cartes du client : supprimés dans la transaction (l'adresse d'abonnement
  identifie l'appareil ; aucune notification n'est due pour une carte expirée).
- `audit_logs` : `customer.erase`.
- Les `transactions` restent (statistiques justes, personne non identifiable).
Tâche mensuelle : anonymiser les clients sans visite depuis 3 ans.

---

## 10. Stripe

- Produits : `essential` (29 €/mois, 288 €/an HT), `pro` (49 €/mois, 468 €/an HT). Prix lus depuis
  les variables `STRIPE_PRICE_*`.
- Checkout : `mode: subscription`, `payment_method_collection: 'if_required'`,
  `subscription_data: { trial_period_days: TRIAL_DAYS (15), trial_settings: { end_behavior: {
  missing_payment_method: 'pause' } }, metadata: { merchant_id } }`, et `metadata.merchant_id`
  sur la session aussi. Attention : le `metadata` de la session Checkout **n'est pas recopié**
  sur l'abonnement ; seul `subscription_data.metadata` arrive dans les événements
  `customer.subscription.*`. Réutiliser `merchants.stripe_customer_id` s'il existe, sinon créer
  le client Stripe et l'enregistrer avant d'ouvrir la session.
- Webhook : `await req.text()` puis `stripe.webhooks.constructEvent`. Si `event.id` déjà dans
  `processed_webhooks` → 200 sans rien faire. Retrouver le commerce : `subscription.metadata.merchant_id`
  pour `customer.subscription.*`, `findMerchantByStripeCustomerId(event.data.object.customer)`
  pour `invoice.*` ; puis tout écrire dans `withMerchant(merchantId)`. Événements :
  `customer.subscription.created|updated|deleted` (upsert `subscriptions`), `invoice.paid`,
  `invoice.payment_failed` (outbox email à `merchants.owner_email`),
  `customer.subscription.trial_will_end` (outbox email à `merchants.owner_email`).
- Statuts Stripe → `sub_status` : `incomplete` → `past_due`, `unpaid` → `paused`,
  `incomplete_expired` → `canceled`. Fin de période lue sur la ligne d'abonnement (API Stripe récente).
- Essai de 15 jours (`TRIAL_DAYS` dans `lib/billing/offer.ts`, décision du 2026-10-24 : pas plus),
  **commencé à l'inscription** : `merchants.trial_ends_at` (défaut base `now() + 15 days`, prolongeable
  à la main pour un commerce du pilote, docs/RUNBOOK.md §9). Une offre choisie pendant l'essai le
  termine à la même date (`subscription_data.trial_end`, s'il reste au moins 48 h, minimum Stripe) ;
  sinon, ou si le commerce a déjà eu un abonnement, le premier paiement a lieu tout de suite. Les
  textes affichés reçoivent la durée en variable (`{days}`, `{trialDays}` dans les conditions).
- Webhook : marquage `processed_webhooks` et traitement dans la **même transaction** ; événement d'un
  client Stripe inconnu ou non géré → ignoré (200), pour que Stripe ne réessaie pas indéfiniment.
- Emails au patron : Brevo `POST /v3/smtp/email` (`EMAIL_PROVIDER_API_KEY`, expéditeur `EMAIL_FROM`).
- Commerce **sans abonnement** (Checkout pas encore fait) : tout est permis jusqu'à `trial_ends_at` ;
  ensuite dashboard en lecture seule (402 `TRIAL_EXPIRED`) et relances arrêtées, comme `paused`.
  `GET /dashboard/account` renvoie `trial: { endsAt, expired }` (null dès qu'un abonnement existe).
- Écritures toujours permises même `paused|canceled` : facturation (pour régulariser) et
  suppression d'un client (obligation RGPD).
- Droits : `trialing|active|past_due` → tout ; `paused|canceled` → dashboard en lecture seule,
  campagnes bloquées ; **comptoir et cartes toujours actifs**.

---

## 11. Tâches planifiées (Inngest, fuseau Europe/Paris)

| Fonction | Planning | Rôle |
| --- | --- | --- |
| `winback-30d` | tous les jours 10:00 | clients consentants absents depuis 30 j (ou 45, 60, 90 : réglage du patron), une fois par période → outbox ; offre Pro, coupée par le patron → rien |
| `birthday` | tous les jours 09:00 | clients consentants dont c'est l'anniversaire (29 février fêté le 28 les années non bissextiles), une fois par an → outbox ; offre Pro, coupée par le patron → rien |
| `weekly-report` | lundi 08:00 | email au patron : visites semaine (vs semaine -1), nouveaux inscrits, clients relancés revenus, clients à relancer |
| `balance-reconcile` | tous les jours 03:00 | requête de contrôle (db/schema.sql §5) ; écart → Sentry, jamais de correction auto |
| `purge-technical` | tous les jours 04:00 | outbox `done` > 30 j, otp/pairing expirés, rate_limits > 1 j |
| `anonymize-inactive` | le 1er du mois | clients sans visite depuis 3 ans |

Les tâches par commerce (`winback-30d`, `birthday`, `weekly-report`, `balance-reconcile`,
`anonymize-inactive`) récupèrent la liste avec `listMerchantIds()` puis traitent chaque commerce
dans son propre `step.run` + `withMerchant`. Seule `purge-technical` passe par la connexion
admin (`purgeTechnical()`). Le rapport du lundi part à `merchants.owner_email`.

Précisions d'implémentation (étape 9) :
- `winback-30d` : une relance par **période d'absence** (aucune livraison de relance postérieure à
  la dernière visite). Les livraisons (`campaign_deliveries`) sont enregistrées dès la création de
  la campagne : la tâche du lendemain ne relance jamais les mêmes cartes. Envoi par lots de 100
  (`campaign.batch`) ; carte sans quota Google → reportée de 24 h.
- `weekly-report` : semaine écoulée lundi → lundi dans le fuseau du commerce, comparée à la
  précédente ; « relancés revenus » = cartes relancées puis revenues pendant la semaine.
- `purge-technical` supprime aussi les sessions employé expirées.
- `anonymize-inactive` : au plus 500 clients par commerce et par passage (dernière visite, ou
  inscription sans visite, il y a plus de 3 ans).
- Surveillance : Sentry reçoit les erreurs 500, les événements outbox `failed` et les écarts de
  solde, sans cookies, en-têtes, corps, paramètres d'URL ni utilisateur (`dataCollection` coupé et
  filtre `scrubEvent`). Les erreurs Drizzle sont réduites à l'erreur PostgreSQL d'origine (leur
  message recopie les paramètres SQL). Journal : une ligne JSON par requête.

---

## 12. Limites de débit (`lib/fraud/rateLimit.ts`)

Compteur à fenêtre fixe dans `rate_limits` (`INSERT … ON CONFLICT DO UPDATE SET count = count + 1
RETURNING count`). Le téléphone et l'IP n'apparaissent jamais en clair dans les clés :
`h(x) = sha256(x)` en hexadécimal.
| Clé | Limite |
| --- | --- |
| `device:<id>` | 120 / minute |
| `activate:ip:<h(ip)>` | 10 / heure |
| `enroll:ip:<h(ip)>` | 10 / heure |
| `otp:phone:<h(e164)>` | 3 / heure et 10 / jour |
| `otp:ip:<h(ip)>` | 20 / heure |
| `wallet-image:ip:<h(ip)>` | 300 / minute (bannière et logo Google) |
| `card-push:ip:<h(ip)>` | 30 / minute (abonnement et désabonnement aux notifications web) |
| `customer-email:ip:<h(ip)>` | 20 / heure (adresse donnée ou retirée depuis la carte) |
| `email-unsubscribe:ip:<h(ip)>` | 30 / heure |
| `gift-card:ip:<h(ip)>` | 30 / minute (page publique d'une carte cadeau) |
| `card-resume:ip:<h(ip)>` | 30 / minute (jeton de reprise) ; 20 / minute pour l'échange contre le cookie |
| PIN | 5 échecs → `devices.locked_until` +15 min |

---

## 13. Tests obligatoires (Vitest, base PostgreSQL réelle)

1. Isolation : avec `withMerchant(A)`, aucune ligne de B n'est lisible ni modifiable (cards,
   customers, transactions, outbox_events, audit_logs, subscriptions) ; sans contexte, aucune
   ligne n'est visible ; le rôle `fidelipass_app` ne peut ni DELETE une transaction ni modifier
   une autre colonne que `voided_at`/`voided_by`.
2. `earn` simple : solde = 1, outbox contient une ligne `wallet.update`.
3. Idempotence : même clé deux fois → une seule transaction, même réponse, `replay: true`.
4. Délai : second `earn` dans le délai → `COOLDOWN_ACTIVE` avec `retryAfter` > 0.
5. Plafond : 4e `earn` du jour avec `max_per_day = 3` → `DAILY_LIMIT_REACHED`.
6. Autre commerçant : QR d'une carte de B scanné par un appareil de A → `CARD_NOT_FOUND`.
7. `redeem` : solde insuffisant refusé ; solde 12/10 → 2 après.
8. `void` : retire le delta, garde la ligne, refusé après 5 min pour un `staff`
   (`VOID_WINDOW_EXPIRED`), refusé pour la transaction d'un autre employé (`FORBIDDEN`), accepté
   pour un `manager`/`owner` après 5 min.
9. Concurrence : 20 `earn` simultanés (délai 0, plafond 100) → solde 20 = somme des transactions.
10. Objectif figé : modifier `programs.goal` ne change pas `cards.goal` des cartes existantes.
11. Outbox : un handler qui échoue repasse `pending` avec `next_run_at` futur ; après 8 échecs →
    `failed`. Deux dispatchs simultanés ne traitent jamais la même ligne.
12. Webhook Stripe : même `event.id` deux fois → traité une fois.
13. Anonymisation : client anonymisé, transactions conservées, carte `expired`.
14. PIN : 5 erreurs → `DEVICE_LOCKED`.
15. PIN unique : créer un employé avec le PIN d'un employé actif du même commerce →
    `PIN_ALREADY_USED` ; le même PIN dans un autre commerce est accepté.
16. Activation : deux activations simultanées avec le même code → une seule réussit.

---

## 14. Hors périmètre du MVP (ne pas coder maintenant)

Programme à points avancé, présentoir NFC sécurisé NTAG 424 DNA (le présentoir NFC simple et les
cartes NFC lues par la tablette sont faits), segments RFM (les groupes
simples, les règles bonus par jour et heure, le QR du comptoir et le mode hors ligne sont faits), multi-boutiques avancé et rôle manager complet,
intégrations caisse, WhatsApp, assistant de suggestions, langues autres que le français.
Le schéma les prévoit déjà (tables `checkin_requests`, colonnes `nfc_*`, `feature_flags`).

---

## Espace administrateur de la plateforme (`/admin`, ajouté le 2026-10-24)

- Accès : session Supabase (même lien magique que les patrons) **et** adresse e-mail listée dans
  `ADMIN_EMAILS` (variable d'environnement, séparées par des virgules, casse ignorée). Sinon 401 ou
  403. Enveloppe `adminHandler` (`lib/api/handlers.ts`), 120 requêtes par minute. Page jamais indexée.
- `GET /api/v1/admin/overview` : totaux (commerces, en essai, essai fini sans offre, abonnés,
  bloqués, revenu mensuel HT des abonnements actifs ou en retard, clients, passages sur 30 jours),
  un résumé chiffré par commerce, l'état des services (`integrationStatus`) et l'outbox en échec.
  Aucune donnée de client : FidéliPass est sous-traitant pour ces données.
- `PATCH /api/v1/admin/merchants` `{ id, trialEndsAt?, suspended? }` : fin d'essai, blocage
  (`merchants.suspended_at`, migration 0018). Bloqué : écritures du tableau de bord refusées
  (403 `ACCOUNT_SUSPENDED`, sauf facturation, RGPD et sécurité comme pour un impayé), relances
  arrêtées, bandeau dans le tableau de bord ; **comptoir et cartes intacts** (règle 8).
- `POST /api/v1/admin/outbox/retry` `{ id, merchantId }` : remet un événement en échec en attente
  (pas `sms.send` ni `email.send`, dont le destinataire a été effacé).
- Chaque action passe par `withMerchant(commerce visé)` et s'inscrit dans `audit_logs` de ce
  commerce avec l'acteur `admin:<id utilisateur>`.

