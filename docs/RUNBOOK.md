# FidéliPass — procédures d'exploitation

À garder ouvert pendant les pilotes. Principe constant : **le comptoir et les cartes des clients
passent avant tout** ; rien ne doit être « réparé » en modifiant `transactions` à la main
(journal immuable, CLAUDE.md règle 2).

## Repères

| Outil | Où | Pour quoi |
| --- | --- | --- |
| Santé | `GET /api/health` (surveiller chaque minute) | `{ ok: true }` si la base répond, 503 sinon |
| Journaux | Vercel → Logs, filtre `"event":"request"` | une ligne JSON par requête : `request_id`, `merchant_id`, `route`, `actor`, `status`, `error_code` |
| Erreurs | Sentry | erreurs 500, événements outbox abandonnés, écarts de solde |
| Tâches | Inngest → Runs | relance 30 j, rapport du lundi, contrôle des soldes, purge, anonymisation |
| Outbox | table `outbox_events` | mises à jour Apple/Google, SMS, emails en attente ou en échec |

Retrouver une requête signalée par un commerçant : demander l'heure, puis chercher son
`merchant_id` dans les journaux ; l'en-tête de réponse `x-request-id` donne la ligne exacte.

## 1. Base de données indisponible

Symptômes : `/api/health` en 503, erreurs 500 partout, Sentry plein d'erreurs de connexion.

1. Vérifier l'état de Supabase (status.supabase.com) et le tableau de bord du projet (région UE).
2. Vérifier le nombre de connexions : l'application passe par le **pooler en mode transaction**
   (port 6543, `prepare: false`). Une connexion directe (5432) dans `DATABASE_URL` sature vite.
3. Si un déploiement récent est en cause : *Instant Rollback* sur Vercel.
4. Pendant la panne, le comptoir affiche une erreur : prévenir les commerçants pilotes (groupe
   WhatsApp) qu'aucun tampon n'est perdu ; ils notent les passages à reporter ensuite par un
   ajustement (tableau de bord → client → correction, raison « panne du JJ/MM »).
5. Après le retour : vérifier que l'outbox se vide (`SELECT status, count(*) FROM outbox_events GROUP BY 1`).

## 2. Certificat Apple expiré (ou bientôt)

Le certificat **Pass Type ID** expire au bout d'un an. Symptômes : les nouvelles cartes Apple
refusent de s'installer, les signaux APNs échouent (événements `wallet.update` en échec).

1. Apple Developer → Certificates → créer un nouveau certificat pour le même Pass Type ID.
2. Exporter en `.p12`, convertir en PEM (`openssl pkcs12 -in pass.p12 -clcerts -nokeys` pour le
   certificat, `-nocerts` pour la clé).
3. Mettre à jour `APPLE_PASS_CERT`, `APPLE_PASS_KEY`, `APPLE_PASS_KEY_PASSPHRASE` sur Vercel,
   redéployer. Vérifier aussi `APPLE_WWDR_CERT` (certificat intermédiaire G4).
4. Relancer les événements en échec (voir §7). Les cartes déjà installées restent valides : le
   même Pass Type ID et le même `serialNumber` sont conservés.
5. Mettre un rappel dans le calendrier 30 jours avant la prochaine échéance.

## 3. Quota Google atteint

Deux cas différents :

- **3 notifications par carte et par jour** (règle de Google, gérée par `notification_quota`) :
  normal. Les messages partent sans notification, et les campagnes attendent le lendemain.
  Rien à faire.
- **Quota de l'API Google Wallet** (erreurs 429 dans `last_error` des événements outbox) :
  l'outbox réessaie tout seul (10 s → 12 h). Si cela dure : Google Cloud Console → API Google
  Wallet → Quotas, demander une augmentation ; ne pas relancer en masse pendant le dépassement.

## 4. Webhook Stripe en échec

Symptômes : Stripe → Developers → Webhooks affiche des échecs ; abonnements qui ne se mettent pas
à jour dans le tableau de bord.

1. Lire la réponse affichée par Stripe : `400` = signature invalide → `STRIPE_WEBHOOK_SECRET` ne
   correspond pas à l'endpoint (souvent après recréation de l'endpoint) ; `500` = voir Sentry.
2. Corriger, redéployer, puis **renvoyer** les événements depuis Stripe (« Resend »). Le
   traitement est idempotent (`processed_webhooks`) : renvoyer plusieurs fois est sans risque.
3. Un abonnement resté faux : le corriger en renvoyant le dernier `customer.subscription.updated`
   du client, jamais en modifiant `subscriptions` à la main.
4. Rappel : un impayé ne coupe ni le comptoir ni les cartes (CLAUDE.md règle 8).

## 5. Restauration d'une sauvegarde

Plan gratuit de Supabase : **pas de sauvegarde côté Supabase**. Le workflow
`.github/workflows/backup.yml` copie la base chaque nuit (tables, RLS, journal des migrations,
comptes `auth.users`/`auth.identities`), chiffrée avec une clé GPG, et la garde 30 jours
(GitHub → Actions → « Sauvegarde de la base » → artefact). Au plan Supabase Pro, les sauvegardes
quotidiennes de Supabase (et PITR en option) s'ajoutent à celles-ci. Tester une restauration
**une fois par mois** sur un projet séparé.

Mise en place (une fois) :
- variable GitHub `BACKUP_GPG_PUBLIC_KEY` = clé publique GPG (déjà posée) ; la clé privée est
  dans le fichier `fidelipass-sauvegardes-cle-privee.asc` remis au propriétaire, à garder hors
  de l'ordinateur (clé USB + gestionnaire de mots de passe) : sans elle, les sauvegardes sont
  illisibles ;
- secret GitHub `BACKUP_DATABASE_URL` = Supabase → Connect → « Session pooler » (port 5432),
  avec le mot de passe de la base ; les connexions directes (IPv6) ne passent pas depuis GitHub ;
- lancer une première fois à la main (Actions → « Sauvegarde de la base » → Run workflow).

Lire une sauvegarde (Git Bash) :

```bash
gpg --import fidelipass-sauvegardes-cle-privee.asc
gpg --output fidelipass.tar --decrypt fidelipass-AAAA-MM-JJTHHMMZ.tar.gpg
tar -xf fidelipass.tar    # app.dump (schémas public + drizzle) et auth.dump (comptes)
pg_restore --no-owner --no-privileges --dbname "$NOUVELLE_BASE" app.dump
pg_restore --data-only --dbname "$NOUVELLE_BASE" auth.dump
```

1. Restaurer d'abord sur un **nouveau projet** Supabase, jamais directement sur la production.
2. Appliquer les migrations manquantes : `npm run db:migrate`, puis `npm run db:app-role`.
3. Contrôler : `npm run db:reconcile` (0 écart attendu), quelques cartes connues, nombre de clients.
4. Basculer les variables `DATABASE_URL*` sur Vercel, redéployer.
5. Les données saisies entre la sauvegarde et l'incident sont perdues : les signaler aux
   commerçants concernés (ajustements avec raison si besoin).

## 6. Rotation des secrets

Faire la rotation au moindre doute (fuite, départ d'une personne, ordinateur perdu). Toujours :
nouvelle valeur sur Vercel → redéploiement → vérification → révocation de l'ancienne.

| Secret | Conséquence de la rotation | À faire en plus |
| --- | --- | --- |
| `CRON_SECRET` | aucune | Vercel le transmet tout seul au cron |
| `CUSTOMER_COOKIE_SECRET` | **tous les clients sont déconnectés** de leur carte web ; les SMS en attente ne peuvent plus être déchiffrés | les clients récupèrent leur carte par code SMS ; choisir un moment calme |
| Mot de passe `fidelipass_app` | coupure le temps du redéploiement | mettre à jour `DATABASE_URL`, puis `npm run db:app-role` |
| Mot de passe `postgres` (Supabase) | aucune côté clients | mettre à jour `DATABASE_URL_DIRECT` et `DATABASE_URL_ADMIN` |
| Certificats Apple | voir §2 | — |
| Clé du compte de service Google | aucune | créer une nouvelle clé JSON, mettre à jour `GOOGLE_SA_PRIVATE_KEY`, supprimer l'ancienne clé |
| `STRIPE_SECRET_KEY` | aucune | « Roll key » dans Stripe |
| `STRIPE_WEBHOOK_SECRET` | webhooks refusés pendant la bascule | voir §4 (renvoyer les événements) |
| Clés Brevo | SMS/emails en échec pendant la bascule | l'outbox réessaie tout seul |
| `INNGEST_SIGNING_KEY` | tâches refusées pendant la bascule | rotation depuis le tableau de bord Inngest |
| Jeton d'une tablette | la tablette doit être réactivée | tableau de bord → appareils → révoquer, puis nouveau code d'appairage |

## 7. Événements outbox en échec

```sql
-- Ce qui échoue, par type et par message (aucune donnée personnelle dans last_error)
SELECT kind, last_error, count(*) FROM outbox_events WHERE status = 'failed' GROUP BY 1, 2;

-- Après correction de la cause : relancer (les handlers sont rejouables)
UPDATE outbox_events SET status = 'pending', attempts = 0, next_run_at = now(), last_error = NULL
WHERE status = 'failed' AND kind = 'wallet.update';
```

À exécuter avec la connexion administrateur (la table est sous RLS). Les SMS et emails en échec
ont déjà perdu leur destinataire (effacé après traitement) : ne pas les relancer.

## 8. Écart de solde signalé

Alerte Sentry « Écart de solde détecté » (tâche `balance-reconcile`, 3 h du matin) :

1. Ne **rien** corriger automatiquement. Lire le journal de la carte :
   `SELECT * FROM transactions WHERE card_id = '…' ORDER BY created_at;`
2. Comparer `cards.balance` à la somme des transactions non annulées : chercher une écriture
   faite hors du service de transaction (script manuel, migration…).
3. Selon la cause, à deux et après analyse :
   - **le journal est juste, seul le cache est faux** : recalculer le cache (c'est une donnée
     dérivée, pas le journal) —
     `UPDATE cards SET balance = (SELECT COALESCE(SUM(delta), 0) FROM transactions WHERE card_id = cards.id AND voided_at IS NULL) WHERE id = '…';`
   - **le journal lui-même est faux** (passage manquant ou en trop) : ajustement depuis le tableau
     de bord, avec une raison explicite. Jamais de DELETE ni d'UPDATE dans `transactions`.
4. Relancer `npm run db:reconcile` : 0 écart attendu.

## 9. Prolonger l'essai d'un commerce (pilote gratuit)

Le plus simple : la page **/admin** (bouton « +15 jours d'essai » ou date de fin), réservée aux
adresses listées dans `ADMIN_EMAILS`. Sans accès à l'admin :

L'essai gratuit (15 jours, `TRIAL_DAYS`) commence à l'inscription ; passé `merchants.trial_ends_at`
sans offre choisie, le tableau de bord passe en lecture seule (le comptoir et les cartes continuent).
Pour un commerce du pilote, repousser la date, avec la connexion administrateur :

```sql
UPDATE merchants SET trial_ends_at = '2027-01-31 23:59:59+01' WHERE slug = 'nom-du-commerce';
```

Le commerçant voit la nouvelle date au prochain chargement du tableau de bord. S'il choisit une
offre avant cette date, Stripe ne le fait payer qu'à partir d'elle (au moins 48 h plus tard).
