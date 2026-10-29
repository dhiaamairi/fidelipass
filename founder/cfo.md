# Les chiffres (CFO)

## La note du CFO

- **La marge** : chaque abonnement payant laisse **24,80 € par mois (72 %)** après Stripe, impayés,
  hébergement, SMS, kit d'installation et **cotisations de micro-entreprise (21,2 % du CA, le plus
  gros coût variable)**. Avec 1 048 € de frais fixes par mois, le point mort est à **43 commerçants
  payants** — fondateur non payé. Pour que le fondateur se verse 2 000 € par mois, il en faut
  **environ 123** ((1 048 + 2 000) / 24,80).
- **La ligne à surveiller : le volume**, pas les coûts. L'outil montre qu'un volume −20 % fait passer
  la marge de l'année 1 de 12 % à −3 %, alors que des coûts unitaires +15 % ne la font baisser que de
  4 points. Dans la simulation 5 ans, la **signature par visite terrain** (2 % → 8 %) fait varier le
  scénario C de 8 554 à 14 561 commerçants : c'est l'hypothèse qui pèse le plus.
- **La trésorerie** : 8 947 € suffisent pour l'année 1 seul (outil). Sur 5 ans : le scénario B
  (autofinancé) tient avec un prêt d'honneur de 30 000 € et un prêt bancaire de 30 000 € ; le scénario
  C (10 000 commerçants) demande **2,5 M€ de fonds propres**, et **jusqu'à 3,7 M€** dans les futurs
  défavorables (Monte-Carlo : point bas P10 −1,23 M€ malgré les levées prévues).
- **Trois façons d'améliorer la marge** (chiffrées, pas devinées) :
  1. **Prix +10 %** (ARPU 37,82 €) : contribution 28,24 €, point mort 37 commerçants, marge de
     l'année 1 20 % au lieu de 12 % (outil) ; sur 5 ans, +93 000 € d'ARR au mois 60 si aucun client
     n'est perdu (la trésorerie en plus finance aussi un commercial plus tôt).
  2. **Plus de Pro** (60 % des ventes au lieu de 30 %) : ARR au mois 60 de 612 000 € au lieu de
     486 000 € dans le scénario B.
  3. **Moins de résiliation** (1,5 % au lieu de 2,5 %) : +293 commerçants et +136 000 € d'ARR au
     mois 60 (scénario B). L'annuel aide : +70 commerçants si la moitié paie à l'année.
- **Conditions d'argent du conseil** (`founder/board.md`) : « rétention après l'essai et coût
  d'acquisition mesurés » — **non remplies**, rien n'est mesuré. Seuils proposés pour décider de
  lever ou d'embaucher : conversion essai → payant ≥ 20 %, résiliation ≤ 3 % par mois après 4 mois,
  CAC ≤ 350 €, retour sur CAC ≤ 12 mois, LTV/CAC ≥ 3.

Note sur l'outil : il compte « par jour » ; ici `days_per_month` vaut 1, donc chaque « a day » se lit
« commerçants payants ce mois-ci ». Les montants sont en euros (l'outil affiche « $ »). La simulation
sur 5 ans, tous scénarios et tous cas, est dans `founder/simulation-5ans.md`.

Revenus hors taxes. En franchise de TVA, les factures portent « TVA non applicable, art. 293 B du
CGI » ; au-delà de 37 500 € de CA, la TVA s'ajoute. **Ce n'est pas un conseil financier, fiscal ou
juridique** : un expert-comptable doit valider le statut, les cotisations et la TVA avant d'encaisser.

## Sortie de l’outil : FidéliPass — prix actuels (29 € / 49 €)

Every number below comes from the input file. Nothing is looked up or guessed.

## One abonnement payant (par mois)

| line | per abonnement payant (par mois) |
| --- | ---: |
| Price | $34.38 |
| Frais Stripe (1,45 % + 0,30 € par facture) | -$0.73 |
| Impayés (1 % du CA, estimation) | -$0.34 |
| Hébergement et e-mails par commerçant (estimation) | -$0.12 |
| SMS de récupération de carte (estimation) | -$0.10 |
| Cotisations sociales micro-entreprise (21,2 % du CA) | -$7.29 |
| Kit d'installation 12 € amorti sur 12 mois (estimation) | -$1.00 |
| **Contribution** (what each abonnement payant (par mois) leaves to pay the fixed costs) | **$24.80** (72%) |

## The margin that matters

Fixed costs: $1,048 a month (Infrastructure de base (Vercel Pro, Supabase Pro, domaine) $60, Apple Developer (99 € par an) $8, Outils (CRM, comptabilité, bureautique) $330, Expert-comptable micro $60, Assurance RC Pro $40, Marketing local (affiches, impressions) $300, Déplacements terrain (60 visites × 3 €) $180, Publicité en ligne (moyenne de l'année 1) $70, Rémunération du fondateur (en micro : il vit du bénéfice) $0).

- **Break-even: 43 abonnement payant (par mois)s a day.** Below that you lose money every month.
- **Profit margin at your plan** (51 a day): **12%** of every sale, after every cost.
- Capacity: 400 a day.

## Year 1, month by month

| month | abonnement payant (par mois)s a day | revenue | profit | cumulative (after $3,400 startup) |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 3 | $103 | -$974 | -$4,374 |
| 2 | 5 | $172 | -$924 | -$5,298 |
| 3 | 9 | $309 | -$825 | -$6,123 |
| 4 | 13 | $447 | -$726 | -$6,849 |
| 5 | 17 | $584 | -$627 | -$7,476 |
| 6 | 21 | $722 | -$527 | -$8,003 |
| 7 | 26 | $894 | -$403 | -$8,407 |
| 8 | 30 | $1,031 | -$304 | -$8,711 |
| 9 | 35 | $1,203 | -$180 | -$8,891 |
| 10 | 40 | $1,375 | -$56 | -$8,947 |
| 11 | 46 | $1,581 | $93 | -$8,855 |
| 12 | 51 | $1,753 | $217 | -$8,638 |

- **Year 1 operating profit: -$5,238** on $10,176 of revenue.
- After the $3,400 startup spend: -$8,638.
- Startup money earned back: not within year 1.
- Cash you need before it pays for itself: **$8,947**.

## What if

| scenario | margin at plan | break-even a day | year 1 profit |
| --- | ---: | ---: | ---: |
| Base plan | 12% | 43 | -$5,238 |
| Price -10% | 3% | 50 | -$6,256 |
| Volume -20% | -3% | 43 | -$6,706 |
| Unit costs +15% | 8% | 45 | -$5,664 |

## Red flags

- Year 1 loses money on operations (-$5,238).
- The startup spend is not earned back within year 1.
