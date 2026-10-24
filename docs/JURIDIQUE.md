# Cadre juridique de FidéliPass (France et Union européenne)

Ce document relie chaque clause des pages légales (`messages/<langue>/legal.json`) au texte qui
l'impose ou la justifie, et liste ce qui reste à faire avant de facturer. **Il ne remplace pas
l'avis d'un avocat** : les pages ont été rédigées avec soin, mais doivent être relues par un juriste
avant le lancement payant, une fois la société créée.

## 1. Rôles

| Données | Responsable du traitement | FidéliPass |
| --- | --- | --- |
| Clients d'un commerce (carte, tampons, offres) | le commerce | sous-traitant (RGPD art. 28) : accord de sous-traitance `/sous-traitance` |
| Compte du commerçant, facturation, journal | FidéliPass | responsable du traitement : `/confidentialite` |

## 2. Conditions générales (`/conditions`) : clause → texte

| Article | Contenu | Fondement |
| --- | --- | --- |
| 1 | Acceptation par case à cocher, version et date enregistrées (`merchants.terms_version`) | Code civil art. 1119, 1127-1 et s. (contrat électronique) |
| 1 | Droit de rétractation de 14 jours pour un professionnel de 5 salariés au plus, contrat signé hors établissement (visite dans la boutique) | Code de la consommation art. L. 221-3 |
| 4 | Essai de 15 jours sans carte, puis lecture seule ; prix HT ; pénalités de retard et indemnité de 40 € | Code de commerce art. L. 441-10 (mentions obligatoires entre professionnels) |
| 4 | Changement de prix annoncé 30 jours avant, résiliation possible | Code civil art. 1195 (équilibre), bonne pratique B2B |
| 5 | Sans engagement ; réversibilité : export gratuit (CSV) jusqu'à 30 jours après la fin, aucuns frais de changement | Règlement (UE) 2023/2854 sur les données (« Data Act »), chapitre VI, applicable depuis le 12/09/2025 |
| 6 | Le commerce n'envoie d'offres qu'aux clients consentants, respecte leur retrait ; il garantit FidéliPass contre les réclamations sur son programme | Code des postes et communications électroniques art. L. 34-5 ; directive 2002/58/CE (« ePrivacy ») |
| 7 | Répartition des rôles RGPD | Règlement (UE) 2016/679, art. 26 et 28 |
| 9 | Obligation de moyens, plafond = 12 mois d'abonnement, sauf faute lourde ou intentionnelle | Code civil art. 1231-3 et 1170 (pas de clause qui vide l'obligation essentielle) |
| 12 | Contenus publiés par le commerce, point de contact et procédure de signalement, décision motivée | Règlement (UE) 2022/2065 sur les services numériques (« DSA »), art. 11, 12, 14, 16 et 17 (FidéliPass héberge les logos, images et textes des commerces) |
| 13 | Confidentialité | Code civil art. 1112-2 |
| 14 | Force majeure | Code civil art. 1218 |
| 15 | Droit français, tribunal du siège | Code de procédure civile art. 48 (clause attributive valable entre commerçants) |
| 16 | Règles de la carte pour les clients ; offres acceptées par un parent en dessous de 15 ans | Loi Informatique et Libertés art. 45 (âge du consentement numérique en France : 15 ans) |

## 3. Confidentialité, cookies, sous-traitance

- **Information des personnes** : RGPD art. 13 et 14 (`/confidentialite` : finalités, bases, durées,
  destinataires, transferts, droits, réclamation auprès de la CNIL).
- **Consentement aux offres** : jamais coché par défaut, horodaté (`customers.consent_marketing_at`),
  retirable d'un geste depuis la carte (interrupteur « Recevoir les offres », `POST /public/me/consent`),
  chaque changement inscrit au journal (RGPD art. 7.1 et 7.3).
- **Cookies** : seulement des cookies nécessaires au service, donc sans bandeau (ePrivacy art. 5.3,
  lignes directrices de la CNIL du 17/09/2020).
- **Durées** : clients anonymisés après 3 ans sans visite (référentiel CNIL « gestion des activités
  commerciales »), factures 10 ans (Code de commerce art. L. 123-22).
- **Transferts** : base au Royaume-Uni (décision d'adéquation de la Commission, renouvelée en 2025),
  prestataires américains encadrés par le Data Privacy Framework ou les clauses contractuelles types.
- **Violation de données** : notification au commerce sous 48 h (accord de sous-traitance art. 8),
  qui a 72 h pour prévenir la CNIL (RGPD art. 33).

## 4. À faire avant de facturer (de ton côté)

1. **Créer la structure** (micro-entreprise ou société) et remplir `lib/legal/entity.ts` : raison
   sociale, forme, SIREN/RCS, TVA (ou « TVA non applicable, art. 293 B du CGI »), adresse, e-mail,
   directeur de la publication. Tant que ces champs sont vides, les pages affichent « à compléter ».
2. **Faire relire** les quatre pages par un avocat (une relecture forfaitaire suffit).
3. **Registre des traitements** (RGPD art. 30) : une page par traitement, modèle CNIL gratuit.
4. **Signer les accords de sous-traitance** des prestataires (Vercel, Supabase, Brevo, Stripe,
   Inngest, Sentry, Cloudflare) : ils sont proposés en ligne par chacun, à accepter dans leur console.
5. **Facturation électronique** : depuis le 1er septembre 2026, toute entreprise doit pouvoir
   *recevoir* des factures électroniques par une plateforme agréée ; l'*émission* devient obligatoire
   pour les PME et micro-entreprises le 1er septembre 2027. Les factures Stripe devront alors passer
   par une plateforme agréée.
6. **Nom de marque** : « FidéliPass » est très proche de « FidelPass » (fidelpass.com, Toulouse).
   Vérifier l'INPI avant de déposer quoi que ce soit (voir les décisions en attente).
7. **Clés Turnstile de production** dans Vercel (les clés de test laissent passer les robots).
