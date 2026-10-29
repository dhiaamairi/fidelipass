# Brief du conseil d'administration — FidéliPass

Ce brief se suffit à lui-même : vous ne voyez pas la conversation avec le fondateur.

## L'idée

FidéliPass (nom provisoire) est un SaaS B2B qui remplace la carte de fidélité papier à tampons
des commerces indépendants par une carte digitale dans Apple Wallet, Google Wallet ou une carte
web, **sans application à installer** pour le client final.

- **Client final** : scanne un QR au comptoir, s'inscrit avec prénom + téléphone (environ 20
  secondes), reçoit sa carte dans son Wallet ou en carte web.
- **Employé** : ajoute un tampon depuis une application web (PWA) sur tablette ou téléphone, avec
  un PIN personnel ; scan du QR de la carte, recherche par nom, mode hors ligne, cartes NFC.
- **Patron** : tableau de bord (clients, visites, clients à risque), messages automatiques
  (bienvenue, « plus qu'un tampon », récompense, anniversaire, relance des absents après 30
  jours) envoyés gratuitement en notification Wallet ou web, rapport par e-mail chaque lundi.
- Anti-fraude intégrée : délai entre deux tampons, plafond, annulation tracée, alertes.

## Pour qui

Patrons de commerces indépendants de proximité à clientèle jeune et fréquente : barbiers et
coiffeurs, snacks et fast-foods, cafés et coffee shops ; ensuite boulangeries et instituts de
beauté. France d'abord, puis Belgique, Luxembourg, Suisse (5 langues déjà prêtes : français,
anglais, italien, allemand, néerlandais).

## Offre et prix (hors taxes)

| Offre | Mensuel | Annuel | Contenu |
| --- | ---: | ---: | --- |
| Essentiel | 29 € | 288 € | carte, comptoir, statistiques, tous les messages automatiques, 3 employés |
| Pro | 49 € | 468 € | + campagnes, segments, alertes, QR/présentoir NFC du comptoir, parrainage, CA et panier moyen, avis Google, offres limitées, cartes cadeaux, employés illimités |

Essai gratuit de 15 jours sans carte bancaire, sans engagement, sans frais de mise en service.
Paiement par Stripe (carte ou SEPA). Un impayé ne coupe jamais le comptoir ni les cartes des
clients, seulement le tableau de bord en écriture et les campagnes.

## Où en est le projet

- Produit construit et en ligne (Next.js, PostgreSQL Supabase, Vercel), plus de 800 tests
  automatisés. Stripe codé mais pas encore branché. Google Wallet en mode démo (en attente de
  l'accès en publication), Apple Wallet en attente du compte développeur (99 €/an).
- Fondateur seul, développeur, pas encore de société (micro-entreprise à créer), pas de levée de
  fonds. Aucun client payant, aucun commerce pilote signé.
- Le nom pose problème : « FidéliPass » est presque identique à **FidelPass SAS** (Toulouse,
  depuis 2009, revendique 5 000 commerçants, 37,90 € HT/mois + 50 € de mise en service, carte
  web maison sans vrai Apple/Google Wallet, carte plastique, cartes cadeaux, conseiller au
  téléphone, pas d'essai gratuit). Un changement de nom est prévu avant le lancement.
- Autres alternatives connues du commerçant : la carte papier à tampons (quasi gratuite), la
  fidélité intégrée à certaines caisses, des applications de fidélité étrangères (WeLoyal,
  Boomerangme, Loopy Loyalty…) souvent en anglais ou sans prix affiché.

## Objectif du fondateur

**10 000 commerçants clients en 5 ans.** À ce prix (environ 35 € HT/mois en moyenne), cela
représente environ 4 M€ de revenu récurrent annuel. Le nombre de commerces ciblables, le coût
d'acquisition d'un commerçant et le taux de résiliation ne sont pas encore connus : ce sont des
questions ouvertes que d'autres analyses (concurrents, panel d'acheteurs, CFO) traiteront.
