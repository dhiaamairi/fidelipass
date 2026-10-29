# FidéliPass (nom provisoire, à changer : trop proche de FidelPass SAS) · Business plan

**Verdict: Not yet**

- ✓ Each abonnement payant (par mois) earns $24.80 before fixed costs (72% contribution).
- ✗ Year 1 operating LOSS: $5,238.
- ✓ Break-even is 43 abonnement payant (par mois)s a day against a capacity of 400.
- ✗ 2 of 100 simulated buyers buy (2%, the bar is 25%).

| key number | |
| --- | ---: |
| Price | $34.38 a abonnement payant (par mois) |
| Profit margin at plan | 12% per abonnement payant (par mois) |
| Break-even | 43 abonnement payant (par mois)s a day |
| Year 1 operating profit | $-5,238 |
| Startup spend | $3,400 |
| Cash needed before it pays for itself | $8,947 |
| Startup money earned back | not in year 1 |
| Buyer panel | 2 buy · 98 pass |

## The idea

- Ce que c'est : un SaaS B2B qui remplace la carte de fidélité papier à tampons des commerces indépendants par une carte digitale dans Apple Wallet, Google Wallet ou une carte web, sans application à installer pour le client final.
- Pour qui : les patrons de commerces indépendants de proximité à clientèle jeune et fréquente (barbiers et coiffeurs, snacks et fast-foods, cafés et coffee shops, puis boulangeries et instituts de beauté), en France d'abord, puis Belgique, Luxembourg et Suisse.
- Ce qu'il vend, à quel prix : un abonnement par commerce. Essentiel 29 € HT/mois (288 € HT/an) : la carte, le comptoir, les statistiques, tous les messages automatiques, 3 employés. Pro 49 € HT/mois (468 € HT/an) : en plus campagnes, groupes de clients, alertes anti-fraude, QR et présentoir NFC du comptoir, parrainage, chiffre d'affaires et panier moyen, demande d'avis Google, offres limitées, cartes cadeaux, employés illimités. Essai gratuit de 15 jours sans carte bancaire, sans engagement, sans frais de mise en service.
- Où et comment : en ligne, en libre-service (le commerçant s'inscrit, crée sa carte et imprime son affiche le jour même). Le client final scanne un QR au comptoir et s'inscrit avec prénom + téléphone ; l'employé ajoute un tampon depuis une tablette ou un téléphone (PWA, PIN personnel) ; le patron suit ses clients, relance les absents et reçoit un rapport chaque lundi. 5 langues (fr, en, it, de, nl).
- Budget et contraintes : fondateur seul, pas encore de société (micro-entreprise à créer avant le premier commerçant payant), pas de levée de fonds à ce jour. Produit déjà construit et en ligne (Next.js, Supabase, Vercel, Stripe prêt mais pas branché) ; Google Wallet en mode démo, Apple Wallet en attente du compte développeur. Aucun client payant, aucun pilote signé. Objectif du fondateur : 10 000 commerçants clients sur 5 ans.

## Summary

**Ce qu'il faut changer d'abord** : le verdict est **« Pas encore »**. Deux contrôles échouent :
l'année 1 perd 5 238 € et seulement 2 % des commerçants simulés achètent (seuil : 25 %). Ni le prix ni
l'offre ne corrigent le second : à 19 € comme à 29 €, avec l'offre « installée en 24 h », 1 commerçant
sur 20 achète. Ce qui manque, c'est **la preuve** : 10 commerces payants dans une ville, dont les
voisins voient les clients revenir (`/founder-launch`).

FidéliPass est une carte de fidélité à tampons dans le téléphone des clients (Apple Wallet, Google
Wallet ou carte web), sans application, pour les commerces indépendants. La cible qui achète, d'après
le panel : **barbiers et cafés de quartier**, patrons ambitieux ou à l'aise avec le digital.

**Les trois chiffres** : chaque abonnement laisse **24,80 € par mois (72 %)** ; le point mort est à
**43 commerçants payants** (fondateur non payé, 123 pour qu'il se verse 2 000 €) ; l'année 1 perd
**5 238 €** et demande **8 947 €** de trésorerie.

**Le conseil et le panel sont d'accord** sur l'absence de preuve, la méfiance envers une marque
inconnue et le poids de l'habitude du papier. **Ils divergent** sur l'échelle : la lentille Monopole
vote PASS (pas de canal pour 10 000), Offre et Produit votent FUND IF (avec 10 pilotes et une offre
« faite pour vous »).

**L'objectif de 10 000 commerçants en 5 ans** : seul le scénario financé (C : 2,5 M€ levés, 34
commerciaux, un partenaire de distribution) y arrive, en octobre 2031, avec **58 % de chances** sur
4 000 tirages et un besoin pouvant monter à 3,7 M€. Autofinancé (B), on finit vers **1 050
commerçants** (0 % de chances d'atteindre 10 000) ; seul (A), vers **160**.

**Le plus gros risque** : aucun canal de distribution ne vend sans le fondateur. Réponse : prouver dans
une ville, puis signer un partenaire (la variante « partenaire dès le mois 12 » fait passer B de 1 056
à 2 439 commerçants).

**Pour démarrer** : environ 9 000 € (ou le prêt d'honneur de 30 000 €), un nouveau nom, et le test des
10 pilotes payants (60 visites du 9 novembre au 4 décembre 2026, réussite = 6 commerces qui paient).

**À faire cette semaine** : choisir le nom (Tamponet : .com et .fr libres) et réserver les 20 premières
visites chez des barbiers et des cafés de la ville pilote.

_Le panel est composé d'acheteurs simulés et les chiffres sont des projections ; seuls de vrais
commerçants et de vrais devis les confirment. Ce n'est pas un conseil financier, juridique ou fiscal._

## What the board said

**Vote : 2 FUND IF, 1 PASS. Note moyenne : 4,0 / 10** (Offre 4, Monopole 3, Produit 5).
Mémos complets : `founder/board/offre.md`, `founder/board/monopole.md`, `founder/board/produit.md`.

### Les risques soulevés par plusieurs membres (en premier)

1. **Aucune preuve (les trois membres).** Aucun client, aucun pilote, aucun témoignage, aucune
   mesure du moment du comptoir. L'Offre ajoute que l'essai de 15 jours est trop court pour que
   le patron voie un client revenir avant de payer.
2. **Pas de distribution crédible pour 10 000 commerçants (Offre + Monopole).** Il faut environ
   167 à 170 commerçants nets par mois pendant 5 ans ; l'acteur en place a mis environ 16 ans pour
   en revendiquer 5 000 avec des conseillers au téléphone. Un ticket de 29-49 € ne finance pas une
   force de vente terrain. Les deux membres jugent l'objectif **non atteignable avec l'offre et
   les canaux actuels**.
3. **Position « moins cher », sans fossé (Offre + Monopole).** La carte Wallet est copiable ; une
   caisse ou l'acteur en place peut l'ajouter. Se battre sur le prix efface la marge.
4. **Trop de choses avant le premier client (Monopole + Produit).** Trois métiers, quatre pays,
   cinq langues, onze fonctions Pro : l'inverse d'un petit marché dominé d'abord.
5. **Dépendance à des tiers pas encore branchés (Offre + Produit).** Apple Wallet absent, Google
   Wallet en démo, Stripe pas branché, nom à changer.

### Les conditions, fusionnées (la liste à cocher pour le reste du dossier)

- [ ] **Nom définitif** vérifié (INPI, EUIPO, domaines) et déposé avant tout support imprimé.
- [ ] **Apple Wallet et Google Wallet en production**, Stripe branché, micro-entreprise créée.
- [ ] **Un seul petit marché nommé et compté** (par exemple les barbiers ou les snacks d'une
      agglomération où le fondateur peut aller en personne), avec une part visée et datée.
- [ ] **5 à 10 pilotes payants observés sur place** aux heures de pointe pendant 30 à 90 jours :
      vitesse du tampon contre le papier, part des clients qui ajoutent la carte, part des
      employés qui tamponnent encore au 30e jour, part de clients revenus.
- [ ] **Rétention après l'essai et coût d'acquisition mesurés** (seuils fixés par le CFO).
- [ ] **Une offre de résultat avec garantie** affordable, et **zéro effort pour le commerçant**
      (mise en service faite pour lui, support de comptoir envoyé, phrase type pour l'équipe).
- [ ] **Durée d'essai calée sur le délai où le résultat devient visible** (15 jours jugés courts).
- [ ] **Pas de guerre de prix** : tester un 49 € « tout fait pour vous » avant de baisser.
- [ ] **Un canal qui vend sans le fondateur** : parrainage entre commerçants mesuré, ou
      partenariat de distribution (caisses, grossistes, comptables, fournisseurs).
- [ ] **Une réponse écrite à la menace des caisses** (intégration, partenariat ou spécialisation).
- [ ] **Lancement sur le noyau** (inscription, carte, tampon, récompense, trois messages, rapport
      du lundi), fonctions Pro masquées tant qu'aucun pilote ne les réclame, une seule langue
      vendue tant que la France ne marche pas.
- [ ] **Un patron qui ne connaît pas le fondateur installe tout seul.**

### Les désaccords

- **Monopole vote PASS** : sans marché choisi ni canal, l'échelle n'est pas crédible. **Offre et
  Produit votent FUND IF** : le produit est bon, la demande payante existe (l'acteur en place), il
  manque la preuve et l'offre.
- **Sur le contenu Pro** : l'Offre veut mettre en avant ce qui rapporte de l'argent (relance,
  avis Google, parrainage) ; le Produit veut couper tout ce qui ajoute un geste au comptoir
  (parrainage, avis, cartes cadeaux, montant) jusqu'à ce qu'un pilote le réclame.
- **Sur le prix** : l'Offre propose de tester plus cher (49 € tout compris) ; personne ne propose
  de baisser.

### La version la plus forte que le conseil voit

Ce n'est pas tout à fait ce qui est présenté. La version la plus forte est **« la carte de
fidélité qui fait revenir les clients des barbiers (ou des snacks) d'une ville, installée pour
vous en 24 heures »** : un seul métier, une seule ville, le fondateur sur place, une mise en
service faite pour le commerçant, une promesse de résultat mesurable (clients revenus grâce à la
relance des absents) avec une garantie, et le parrainage entre patrons comme moteur. Le produit
existe déjà ; ce qui manque, c'est la preuve sur 10 commerces payants, puis un canal qui vend à
la place du fondateur. L'objectif de 10 000 commerçants n'a de sens qu'après ces deux étapes, et
les membres doutent qu'il soit atteignable en 5 ans sans canal de distribution ni financement.

## The competition

Sources publiques uniquement, consultées le 25/10/2026 (rapport FidelPass du 22/10/2026). Chaque
prix vient de la page du concurrent ou d'un annuaire cité ; les pages commerciales changent, à
revérifier avant toute décision. Tableau complet : `founder/competitors.csv`.

### 1. Qui est là (du plus direct au moins direct)

| Concurrent | Prix comparable (par mois) | Wallet Apple / Google | Essai | Ce qui compte |
| --- | --- | --- | --- | --- |
| [HelloMarkus](https://hellomarkus.ai/fidelite/) | 29 € HT | oui / oui | 14 jours | **Même promesse, même cible** (snacks, kebabs, barbiers, boulangeries, cafés), même prix |
| [Stampik](https://stampik.fr/) | 29,99 € ou 23,99 € en annuel | oui / oui | 14 jours sans CB | Revendique « +123 commerces » |
| [Fidoly](https://fidoly.io/) | 25 € HT tout compris | oui / « à venir » | 30 jours sans CB | Se vend sur le prix bas |
| [FidéliQR](https://fideliqr.fr/) | 19 / 39 / 79 € HT | « en préparation » | 1 mois sans CB | **SMS inclus** (50 à 500/mois) et avis Google dans toutes les offres |
| [FidelPass](https://www.fidelpass.com/pro/carte-fidelite-commerce) | 37,90 € HT + 50 € | non (carte web) | non | 5 000 commerçants revendiqués, 17 ans, PVC, conseiller |
| [Zerosix](https://www.lafabriquedunet.fr/logiciel/zerosix) | ~49 € HT + 190 € | oui (Wallet) | ? | Intégré à 60+ caisses, 4 000+ commerçants revendiqués ([Appvizer](https://www.appvizer.fr/relation-client/fidelite-client/zerosix)) |
| [FideliTampon](https://fidelitampon.com/) | dès 15 € | ? | non trouvé | Prix d'appel bas |
| [FideleOne](https://www.fideleone.fr/) | 30 € | non (navigateur) | 1 mois | |
| [Solvia](https://solvia-card.com/) | 29 € ou 290 €/an | ? | ? | |
| [Carte-fidelite-resto](https://carte-fidelite-resto.com/) | gratuit (1 établissement) | ? | — | Gratuit = plancher de prix |
| [Quardy](https://apps.apple.com/fr/app/quardy/id6756121333) | gratuit ≤ 50 clients, 9,99 € | non mentionné | — | Application |
| [Boomerangme](https://www.g2.com/products/boomerangme) | dès 69 $ | oui / oui | 14 jours | Anglais, réseau de revendeurs |
| [Loopy Loyalty](https://www.capterra.com/p/160859/Loopy-Loyalty/pricing/) | 25 / 69 / 95 $ | oui / oui | oui | Anglais |
| Carte papier | quelques centimes | — | — | **Le vrai concurrent** dans le panel |
| Fidélité de la caisse | souvent incluse (non vérifié) | variable | — | Menace citée par le conseil |

### 2. Fourchette de prix (offre d'entrée, commerce indépendant, € par mois)

- **Plus bas** : 0 € (Carte-fidelite-resto, Quardy ≤ 50 clients) ; plus bas payant : 9,99 € (Quardy).
- **Médiane** des offres payantes d'entrée françaises listées (9,99 ; 15 ; 19 ; 23,99 ; 25 ; 29 ;
  29 ; 30 ; 37,90 ; 49) : **27 €**.
- **Plus haut** : 49 € + 190 € (Zerosix), 37,90 € + 50 € (FidelPass).
- FidéliPass Essentiel (29 € HT) est **au niveau de la médiane**, pas en dessous. Pro (49 € HT)
  est au niveau du plus cher.

### 3. Carte de positionnement

Axes : **prix** (bas → haut) et **service rendu au commerçant** (libre-service → clé en main).

```
 clé en main ▲                       FidelPass (37,90+50)   Zerosix (49+190, caisse)
             │
             │                FidéliQR Pro (39, SMS)
             │      FidéliQR (19)        ← trou : « installé pour vous » à 29-49 € →
             │
 libre-      │ Quardy  FideliTampon  Fidoly  Stampik  HelloMarkus  FidéliPass Essentiel
 service     │ (0-10)    (15)        (25)    (24-30)     (29)            (29)
             └──────────────────────────────────────────────────────────────────▶ prix
```

Le libre-service à 25-30 € est **encombré** (au moins six acteurs). Le haut de gamme clé en main
(FidelPass, Zerosix) est cher et souvent sans essai.

### 4. Ce que leurs clients reprochent (thèmes)

Les petits acteurs français n'ont presque pas d'avis publics : thèmes **minces** (moins de trois
avis chacun), à confirmer par des entretiens.

1. **Prélèvements qui continuent / difficulté à résilier** (mince) : un avis Trustpilot de
   Boomerangme décrit environ 400 $ par mois prélevés pendant 6 mois sans service
   ([Trustpilot](https://dk.trustpilot.com/review/boomerangme.biz)). Rejoint l'objection
   « méfiant des abonnements » du panel.
2. **Coût total opaque** (rapport du 22/10) : FidelPass affiche « à partir de » + mise en service +
   SMS à l'unité ; tablette, PVC, import non chiffrés.
3. **Pas d'essai, passage par un commercial** (FidelPass, Zerosix sur devis).
4. **Wallet « bientôt »** : FidéliQR et Fidoly (Google) annoncent un Wallet pas encore livré.

### 5. Le trou que FidéliPass peut occuper

- Ce que **personne ne fait bien** : une offre **« installée pour vous, résultat mesuré »**
  (carte créée, affiche/présentoir envoyés, employés briefés, rapport qui montre les clients
  revenus) au prix du libre-service, avec un essai assez long pour voir un client revenir.
- Ce que FidéliPass a **déjà** et que peu ont ensemble : Apple + Google Wallet, anti-fraude avec
  journal par employé (demandé par un acheteur du panel), mode hors ligne, 5 langues (Belgique,
  Luxembourg, Suisse peu couverts par les acteurs français), relances automatiques gratuites.
- Ce qui **n'est pas un trou** : « carte Wallet sans appli à 29 € pour snacks et barbiers » —
  HelloMarkus vend exactement cette phrase au même prix.

### 6. La menace : qui peut copier le plus vite

- **HelloMarkus et Stampik** : même produit, déjà en ligne ; ils peuvent baisser le prix demain.
- **Les éditeurs de caisse** : ajouter une carte Wallet à un abonnement que le commerçant paie
  déjà, sans nouvelle inscription. C'est la menace la plus dangereuse à 5 ans.
- **FidelPass** : 5 000 clients à qui proposer un vrai Wallet le jour où ils le développent.

### 7. Taille du marché (pour juger l'objectif de 10 000 commerçants)

| Métier (France) | Points de vente | Source |
| --- | ---: | --- |
| Salons de coiffure (barbiers inclus, NAF 96.02A) | 69 556 | [UNEC, chiffres 2025](https://unec.fr/wp-content/uploads/2025/11/unec-chiffres2025-web-2.pdf) |
| Boulangeries-pâtisseries artisanales | ~35 000 | [L'Essentiel de l'Éco](https://lessentieldeleco.fr/3376-les-boulangeries-en-danger-face-au-boom-du-snacking/) |
| Restauration rapide (périmètre étroit) | ≥ 52 500 | [Modèles de Business Plan](https://modelesdebusinessplan.com/blogs/infos/fast-food-chiffres-donnes-statistiques-marche) (fourchette 52 500 - 179 000) |
| dont kebabs | ~11 000 | [Observatoire de la franchise](https://www.observatoiredelafranchise.fr/dossier-franchise/pizza-burger-et-kebab-les-produits-de-snacking-preferes-des-francais-!-2301.htm) |
| Cafés et bars (NAF 56.30Z) | 22 180 - 34 880 | [Propulse by CA](https://propulsebyca.fr/idees-business/debit-de-boissons/marche-debit-de-boissons), [Assemblée nationale](https://www.assemblee-nationale.fr/dyn/17/rapports/cion-soc/l17b1026_rapport-fond.pdf) |
| Instituts de beauté (avec salariés) | 12 100 | [Xerfi](https://www.xerfi.com/presentationetude/le-marche-des-instituts-de-beaute_sme15) |
| **Total France (bas)** | **≈ 191 000** | somme des bornes basses |

- **Belgique + Luxembourg + Suisse** : environ 21 M d'habitants contre 68 M en France ; à densité
  comparable, **≈ 55 000 points de vente de plus (estimation, pas une source)**.
- **10 000 commerçants = environ 5 % des cibles françaises, ou 4 % des quatre pays.** C'est
  **deux fois** ce que FidelPass revendique après 17 ans, et 2,5 fois Zerosix.
- Un concurrent direct récent (Stampik) revendique 123 commerces : c'est l'ordre de grandeur
  réaliste d'un acteur en libre-service après son lancement.

## The buyer panel

**2 buy · 98 pass** (2% buy) out of 100 simulated buyers. Seed 2026, so the same cards can be dealt again.

These are simulated buyers, not customers. Use this to find objections and weak spots, then confirm the big ones with real people before you spend.

### By segment

| group | buyers | buy rate |
| --- | ---: | ---: |
| Café, coffee shop ou salon de thé | 20 | 5% |
| Barbier ou coiffeur indépendant | 25 | 4% |
| Snack, fast-food, kebab ou pizzeria | 25 | 0% |
| Boulangerie ou pâtisserie artisanale | 15 | 0% |
| Institut de beauté ou onglerie | 15 | 0% |

### By buying behaviour

| group | buyers | buy rate |
| --- | ---: | ---: |
| Ambitieux, veut grandir | 5 | 20%  (thin) |
| Fan du digital | 12 | 8% |
| Méfiant des abonnements | 12 | 0% |
| Content de sa carte papier | 20 | 0% |
| Débordé, zéro temps | 18 | 0% |
| Chasseur de prix | 15 | 0% |
| Déjà équipé | 8 | 0% |
| Suit le bouche-à-oreille | 10 | 0% |

### By income

| group | buyers | buy rate |
| --- | ---: | ---: |
| $33,000 to $42,000 | 33 | 3% |
| $42,000 and up | 34 | 3% |
| under $33,000 | 33 | 0% |

### Why they pass

| reason | buyers | in their words |
| --- | ---: | --- |
| habit | 31 | "Mes cartes papier à tampons marchent très bien, ça me coûte presque rien et mes habitués les aiment. Payer 29 € par mois, plus de 340 € par an, pour faire la même chose dans un téléphone, je ne vois pas ce que ça me rapporte." (P002) · "J'ai déjà la fidélité dans ma caisse, ça marche et je ne vais pas payer 29 € de plus chaque mois pour refaire la même chose. Encore un abonnement, non merci." (P006) |
| need | 24 | "Mes clients du quartier sont déjà fidèles, ils reviennent sans carte, et ma carte à tampons papier ne me coûte presque rien. Payer 29 € par mois, plus de 340 € par an, pour un truc que mes clients n'ont pas demandé, non." (P001) · "Mes clientes sont déjà fidèles, elles prennent rendez-vous et reviennent, et une partie n'a pas de smartphone ou ne sait pas ce qu'est un Wallet. Je ne vais pas payer 29 € par mois pour un truc de plus à gérer alors que je travaille déjà 60 heures par semaine." (P007) |
| trust | 20 | "Je ne connais pas cette marque et je n'ai pas le temps de parier sur un outil qui peut disparaître dans deux ans, avec les cartes de mes clients dedans. À 29 € par mois pour quelque chose que je n'ai pas encore vu marcher chez un autre boulanger, je laisse passer." (P003) · "Je ne connais pas la marque et je ne sais pas si elle sera encore là dans deux ans, donc je ne vais pas lier ma carte de fidélité à un abonnement de 29 € par mois. Mes cartes papier me coûtent quasi rien, et 350 € par an, je les coupe plutôt que de les ajouter." (P010) |
| price | 20 | "29 € par mois, ça fait presque 350 € par an pour remplacer des cartes en papier qui me coûtent quelques euros d'impression. Avec ce que je gagne, je coupe ce genre d'abonnement, je ne le prends pas." (P004) · "29 € par mois, ça fait 348 € par an pour un truc que mes cartes papier font pour presque rien, et je coupe déjà tout ce qui n'est pas indispensable. Ma caisse fait peut-être déjà de la fidélité, et mes clients passent surtout pour la coupe, pas pour une carte dans leur téléphone." (P005) |
| timing | 3 | "Je n'ai pas le temps de m'en occuper : entre les rendez-vous, les fournisseurs et les cinq concurrents de ma rue, je ne vais pas monter une carte, afficher une affiche et former quelqu'un au tampon numérique. 29 € par mois, c'est 348 € par an, et je coupe déjà tout ce qui n'est pas indispensable." (P028) · "Je fais 60 heures par semaine, je n'ai pas dix minutes pour créer une carte en ligne, ni le temps de former mes employés à un nouvel outil. Et 29 € de plus chaque mois pour remplacer des tampons qui me coûtent presque rien, non." (P071) |

### Why they buy

| reason | buyers | in their words |
| --- | ---: | --- |
| need | 2 | "Mes clients reviennent toutes les 3-4 semaines et la relance des absents après 30 jours, c'est exactement ce qui me manque pour les faire revenir. 29 € par mois, c'est à peu près une coupe et demie, sans engagement et sans carte bancaire pour tester : je ne risque rien à essayer, et je paie si je vois des clients s'inscrire." (P009) · "Avec cinq concurrents dans ma rue, j'ai besoin d'une raison de faire revenir les gens, et une carte dans le téléphone sans appli à installer colle bien à ma façon de travailler. 15 jours gratuits sans carte bancaire, ça ne me coûte rien d'essayer, et si ça marche je prendrais l'Essentiel à 29 € au mois, pas l'annuel." (P072) |

### What would flip a no

- Que des clients s'inscrivent sans donner leur numéro (juste le prénom, ou en scannant l'affiche), et un prix autour de 10 à 15 € par mois, sans aucun engagement, avec résiliation en un clic.
- Un barbier ou un commerçant de Bruxelles que je connais qui l'utilise depuis un an et qui me montre que ça lui a fait revenir des clients, avec un prix nettement plus bas, autour de 10 à 15 € par mois.
- Voir que des boulangeries à Luxembourg l'utilisent déjà depuis un moment, avec quelqu'un que je peux appeler, et que quelqu'un me prépare ma carte pour que je n'aie rien à faire.
- Un prix autour de 10 € par mois, ou une formule gratuite, avec la carte déjà installée pour moi et la preuve chiffrée que ça fait revenir des clients.
- Un prix autour de 9 à 10 € par mois, ou un palier gratuit jusqu'à un petit nombre de clients, ou la preuve chiffrée chez un autre barbier que ça fait revenir des clients.
- Que ça remplace ce que je paie déjà, sans que je paie les deux, et que ça me coûte clairement moins cher que ce que j'ai maintenant.
- Que quelqu'un me montre en vrai, chez un institut comme le mien, que ça marche en cinq minutes sans formation et que ça fait revenir des clientes qui ne reviendraient pas, avec une carte papier ou un QR imprimé pour celles qui n'ont pas de smartphone, et un prix autour de 15 € par mois.
- Un prix autour de 10 € par mois, ou un confrère barbier du coin qui me montre que ça ramène vraiment des clients en plus.
- Un prix autour de 15 € par mois, ou un café voisin que je connais qui l'utilise depuis un an et qui me montre que ça ramène des clients.
- Que ça coûte à peine plus qu'un paquet de cartes papier, autour de 10 € par mois, et que mes clientes puissent l'avoir en scannant sans devoir donner leur numéro.
- Une version gratuite ou autour de 10 € par mois, ou la preuve chiffrée qu'un commerce de passage comme le mien a gagné des clients qui reviennent.
- Un tarif autour de 15 € par mois, ou la preuve d'un barbier à Bruxelles qui a regagné plus que ça en clients revenus, avec une carte prête en cinq minutes.

Buyers say they would buy **1.0 times** in the first month on average.

100 buyers gave all four price answers. Run founder-pricing's van_westendorp.py on the answers folder.

## Pricing

Trois sources : ce que disent les acheteurs simulés (`founder/pricing-curve.md`, re-tests dans
`founder/panel-v2/` et `founder/panel-v3/`), ce que facturent les concurrents
(`founder/competitors.md`), ce dont l'entreprise a besoin (`founder/cfo.md`, `founder/simulation-5ans.md`).

### 1. Le prix : garder Essentiel 29 € HT et Pro 49 € HT

- **Ce que dit le panel (Van Westendorp, 100 réponses)** : fourchette acceptable **8 € à 25 €**,
  moindre résistance vers 10 €, indifférence vers 15 € ; 29 € est **au-dessus**.
- **Mais le re-test direct dit autre chose** : avec l'offre améliorée, **1 commerçant sur 20 achète à
  29 €, et toujours 1 sur 20 à 19 €**. La fourchette « acceptable » suit simplement le prix montré
  (8–25 € quand on montre 29 €, 5–20 € quand on montre 19 €) : c'est un effet d'ancrage, pas un
  vrai plafond. Avec l'offre améliorée, l'objection « prix » tombe de 20 % des refus à 5 % (29 €)
  et 0 % (19 €) ; restent l'habitude du papier, le besoin et la confiance.
- **Concurrents** : médiane des offres d'entrée françaises **27 €** ; HelloMarkus 29 €, Stampik
  29,99 €, Fidoly 25 €, FidéliQR 19 €, FidelPass 37,90 € + 50 €. 29 € est au niveau du marché.
- **Marge** (outil du CFO) : à 29/49 €, chaque abonnement laisse **24,80 € par mois (72 %)** et le
  point mort est à **43 commerçants** ; à 19/39 €, il est à **61 commerçants**.
- **Sur 5 ans** (scénario B) : passer à 19/39 € sans gain de conversion coûte **124 commerçants et
  176 000 € d'ARR** au mois 60, et creuse la trésorerie à −80 000 €.

Conclusion : baisser le prix ne débloque pas ces commerçants et coûte cher. **Le levier n'est pas le
prix, c'est la preuve** (un voisin qui l'utilise) et la cible (des commerces à clientèle qui revient).

### 2. L'échelle

| offre | mensuel | annuel (≈ 2 mois offerts) | pour qui, et pourquoi monter |
| --- | ---: | ---: | --- |
| Essentiel | 29 € | 288 € (24 €/mois) | la carte, le comptoir, les relances automatiques, le rapport du lundi |
| Pro | 49 € | 468 € (39 €/mois) | quand le patron veut des campagnes, des avis Google, des cartes cadeaux, plus de 3 employés |
| Multi-boutiques | sur devis | — | à partir de 2 points de vente |

L'installation faite pour vous est **offerte avec l'annuel** (raison simple de choisir l'annuel, qui
réduit aussi la résiliation : la variante « 50 % en annuel » ajoute 70 commerçants à 5 ans).

### 3. L'offre d'ouverture (vraie, datée)

**« Commerçants fondateurs »** : les **50 premiers commerçants de la ville pilote** gardent **24 € par
mois à vie** (le prix annuel, payé au mois) et l'installation offerte, **jusqu'au 31 mars 2027**.
Rareté réelle (50 places, une ville), date de fin réelle, et le prix catalogue ne baisse pas : pas
d'habitude d'attendre les promotions.

### 4. Ce qu'il faut tester avec de vrais commerçants

- **24 € contre 29 €** pendant les pilotes : alterner par quartier ou par semaine, mesurer
  visite → essai et essai → payant. Garder 29 € si l'écart est faible (le panel prédit qu'il le sera).
- **Annuel mis en avant ou pas** sur la page de paiement : part d'annuel obtenue.

### 5. Les objections de prix, mot pour mot (panel, pour le marketing)

1. « Payer 29 € par mois, plus de 340 € par an, pour faire la même chose dans un téléphone, je ne vois
   pas ce que ça me rapporte. » (P002)
2. « 29 € par mois, ça fait presque 350 € par an pour remplacer des cartes en papier qui me coûtent
   quelques euros d'impression. » (P004)
3. « 29 € par mois, ça fait 348 € par an pour un truc que mes cartes papier font pour presque rien. »
   (P005)

Réponse à porter partout : **un client qui revient une fois de plus par mois paie l'abonnement** (une
coupe et demie, quelques cafés) — à prouver avec les chiffres des pilotes, jamais avec des quotes du
panel.

_Prix tirés d'acheteurs simulés : ils choisissent quoi tester, ils ne prouvent rien._

## The offer

Méthode : la lentille Offre (`founder/board/offre.md`). Matière première : les 98 refus du panel
(`founder/panel/results.md`) et les plaintes envers les concurrents (`founder/competitors.md`).

### 1. Les obstacles, dans les mots des commerçants

Avant d'acheter :
1. Ma carte papier marche et ne coûte presque rien. (31 refus « habitude »)
2. Mes clients reviennent déjà sans carte. (24 refus « besoin »)
3. Je ne connais pas la marque, existera-t-elle dans deux ans ? (20 refus « confiance »)
4. 29 € par mois, c'est 348 € par an. (20 refus « prix »)
5. Encore un abonnement ; je me suis déjà fait piéger par un contrat.
6. Ma caisse fait peut-être déjà la fidélité.
7. Personne que je connais ne l'utilise.
8. Je n'ai pas dix minutes pour créer une carte.

Pendant :
9. Mes clients ne donneront pas leur numéro de téléphone.
10. Mes clients âgés n'ont pas de smartphone ou ne savent pas ce qu'est un Wallet.
11. Au rush, le tampon numérique va ralentir la file.
12. Mes employés vont oublier ou tricher.
13. Je n'ai pas le temps de former l'équipe.
14. Mes clients ont déjà des tampons sur la carte papier.
15. Les clients de passage ne reviennent pas de toute façon.

Après :
16. Comment je sais que ça rapporte ?
17. Si l'entreprise ferme, mes clients perdent leur carte et je perds ma liste.
18. Si je veux arrêter, est-ce vraiment en un clic ?
19. 15 jours d'essai, c'est trop court pour voir un client revenir.
20. Les relances partent-elles vraiment, et à qui ?

### 2. Solutions, notées (valeur 1-5 pour le commerçant / coût 1-5 pour nous)

| obstacle | solution | valeur | coût | gardée |
| --- | --- | ---: | ---: | --- |
| 8, 13, 14 | **Installation faite pour vous en 24 h** (carte créée, présentoir envoyé, tampons repris) | 5 | 2 | oui, cœur |
| 12 | **Journal par employé + alertes** (déjà dans le produit, à montrer) | 4 | 1 | oui, bonus |
| 10 | **Carte NFC physique** liée au même compte pour les clients sans smartphone | 4 | 2 | oui, bonus |
| 16, 19 | **Garantie : 30 clients inscrits à la fin du 1er mois payant, sinon remboursé** | 5 | 2 | oui |
| 17, 18 | **Sans engagement, résiliation en un clic, export de la liste des clients** (export déjà codé) | 4 | 1 | oui |
| 16 | **Rapport du lundi** avec le nombre de clients revenus après une relance | 4 | 1 | oui |
| 11 | Code employé **une fois par service** (session de 8 h déjà prévue), QR fixe et autocollant NFC au comptoir | 4 | 1 | oui, à dire clairement |
| 3, 7 | Témoignages chiffrés de commerces pilotes nommés | 5 | 3 | oui, après les pilotes |
| 9 | Inscription sans téléphone (prénom seul + carte) | 4 | 3 | à construire, à tester |
| 6 | Intégration avec 1 ou 2 caisses de la niche | 4 | 5 | plus tard |
| 4 | Baisser le prix à 19 € | 2 | 4 | **non** (le re-test ne montre aucun gain) |

### 3. L'empilement

- **Le cœur** : « Vos clients reviennent, et vous le voyez chaque lundi. » La carte dans le
  téléphone, les relances automatiques gratuites, le rapport du lundi.
- **Bonus 1 — Installée pour vous en 24 h**, tampons papier repris (tue « pas le temps »).
- **Bonus 2 — Carte physique NFC** pour les clients sans smartphone (tue « mes clients âgés »).
- **Bonus 3 — Journal par employé et alertes** (tue « mes employés vont tricher »).
- **Garantie** : moins de 30 clients inscrits à la fin du premier mois payant → remboursé.
  Coût modélisé : si 20 % des nouveaux commerçants la réclament, 0,2 × 34 € ≈ 7 € par nouveau
  commerçant, soit moins de 2 % du CAC du scénario B (342 €) : abordable.
- **Urgence vraie** : « Commerçants fondateurs », 50 places par ville, 24 € à vie, jusqu'au
  31 mars 2027 (`founder/pricing.md`).
- **Nom de l'offre** : **« Carte prête en 24 h »**.

### 4. L'équation de valeur (1-10)

| élément | avant | après | ce qui le fait bouger |
| --- | ---: | ---: | --- |
| Résultat rêvé (des clients qui reviennent) | 5 | 7 | promesse centrée sur le retour des clients, rapport du lundi |
| Probabilité perçue d'y arriver | 2 | 4 | garantie ; reste faible sans témoignage réel |
| Délai avant résultat | 4 | 6 | prête en 24 h ; le premier client revenu reste à 3-5 semaines |
| Effort demandé | 4 | 8 | installation faite, tampons repris, code une fois par service |

### 5. Le re-test

| version | panel | achètent | taux |
| --- | --- | ---: | ---: |
| v1 : pitch d'origine, 29 € | 100 commerçants | 2 | 2 % |
| v2 : offre « Carte prête en 24 h », 29 € | 20 commerçants, même graine | 1 | 5 % |
| v3 : même offre, 19 € | 20 commerçants, même graine | 1 | 5 % |

- L'objection **prix** recule nettement (20 % des refus → 5 % → 0 %) ; **habitude, besoin et
  confiance** ne bougent pas (8, 6 et 3 refus sur 19 dans les deux re-tests).
- **L'offre et le prix ne suffisent pas.** Le blocage vient du marché et de la preuve : ces
  commerçants n'achètent qu'après avoir vu un voisin réussir. Ce que le panel dit d'essayer :
  cibler les commerces à clientèle qui revient (cafés et barbiers de quartier, patrons « ambitieux »
  ou « fan du digital » : 20 % et 8 % d'achat), et produire des preuves locales avec 10 pilotes.
- Échantillons de 20 : un acheteur de plus ou de moins change le taux de 5 points. À confirmer en vrai.

_Acheteurs simulés : leurs réponses ne sont pas des témoignages et ne doivent jamais servir dans une
publicité._

## The numbers

### La note du CFO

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

### Sortie de l’outil : FidéliPass — prix actuels (29 € / 49 €)

Every number below comes from the input file. Nothing is looked up or guessed.

### One abonnement payant (par mois)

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

### The margin that matters

Fixed costs: $1,048 a month (Infrastructure de base (Vercel Pro, Supabase Pro, domaine) $60, Apple Developer (99 € par an) $8, Outils (CRM, comptabilité, bureautique) $330, Expert-comptable micro $60, Assurance RC Pro $40, Marketing local (affiches, impressions) $300, Déplacements terrain (60 visites × 3 €) $180, Publicité en ligne (moyenne de l'année 1) $70, Rémunération du fondateur (en micro : il vit du bénéfice) $0).

- **Break-even: 43 abonnement payant (par mois)s a day.** Below that you lose money every month.
- **Profit margin at your plan** (51 a day): **12%** of every sale, after every cost.
- Capacity: 400 a day.

### Year 1, month by month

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

### What if

| scenario | margin at plan | break-even a day | year 1 profit |
| --- | ---: | ---: | ---: |
| Base plan | 12% | 43 | -$5,238 |
| Price -10% | 3% | 50 | -$6,256 |
| Volume -20% | -3% | 43 | -$6,706 |
| Unit costs +15% | 8% | 45 | -$5,664 |

### Red flags

- Year 1 loses money on operations (-$5,238).
- The startup spend is not earned back within year 1.

## Marketing

### 1. Ce que disent les preuves

- **Panel (100 commerçants simulés)** : 2 % achètent à froid. Ceux qui achètent : cafés (5 %) et
  barbiers (4 %), profils « ambitieux » (20 %, échantillon mince) et « fan du digital » (8 %). Snacks,
  boulangeries et instituts : 0 %. Refus : habitude du papier (31), pas de besoin ressenti (24),
  confiance (20), prix (20).
- **Ce qui ferait changer d'avis** (réponses les plus répétées) : **un commerçant voisin qui
  l'utilise et montre des clients revenus**, une installation faite à leur place, un prix plus bas,
  pouvoir arrêter en un clic.
- **Concurrence** (`founder/competitors.md`) : six offres « carte Wallet sans appli » entre 25 € et
  30 €, HelloMarkus avec exactement la même phrase. Personne ne vend « installée pour vous + résultat
  mesuré ».
- **Ce qu'un commerçant vaut** (scénario B) : ARPU ≈ 34 €/mois, marge brute ≈ 82 %, durée de vie
  moyenne ≈ 37 mois (2,7 % de résiliation) → **valeur ≈ 1 170 €**.

### 2. Positionnement

1. **Pour les barbiers et cafés de quartier dont les clients reviennent chaque mois, qui perdent ceux
   qui ne reviennent plus sans le savoir, [marque] est la carte de fidélité installée pour vous qui
   relance automatiquement les absents, contrairement à la carte papier qui ne prévient personne.**
2. Pour les patrons qui n'ont pas le temps, [marque] est la seule carte digitale prête en 24 h, sans
   rien installer ni configurer, contrairement aux applis en libre-service.
3. Pour les commerçants qui veulent des preuves, [marque] montre chaque lundi combien de clients sont
   revenus, contrairement aux cartes qui ne disent rien.

**Recommandé : la 1.** Elle vise les seuls segments qui achètent dans le panel, répond au « mes
clients reviennent déjà » (« ceux qui ne reviennent plus, vous ne les voyez pas ») et s'appuie sur la
fonction que le premier acheteur du panel cite (« la relance des absents après 30 jours, c'est
exactement ce qui me manque », P009).

### 3. Les canaux

| canal | pourquoi il colle | coût | comment savoir si ça marche |
| --- | --- | --- | --- |
| **Terrain dans une ville** (fondateur, 12-15 visites/semaine) | le panel n'achète qu'après avoir vu ; démo de 2 min au comptoir | temps + 3 €/visite | visites → essais ≥ 20 %, essais → payants ≥ 30 % |
| **Parrainage commerçant** (1 mois offert au parrain et au filleul) | « un voisin qui l'utilise » est le premier déclencheur | 1 mois d'abonnement par filleul | ≥ 1 filleul pour 5 commerçants actifs par trimestre |
| **Prescripteurs** : fournisseurs de produits barbier, torréfacteurs, experts-comptables | « mon comptable ou mon fournisseur me le recommande » (profil bouche-à-oreille) | commission 20 % la 1re année | ≥ 1 prescripteur actif par mois |
| **Instagram + TikTok** : vidéos des vrais pilotes (avec leur accord écrit) | barbiers et cafés jeunes y sont | temps | essais venant des réseaux |
| **Google Ads** « carte de fidélité digitale », « carte fidélité barbier » | demande existante, petit test | 150 €/mois au lancement | coût par essai ≤ 50 € |

**On ne fait pas** au lancement : publicité Meta large (cible floue), salons nationaux (chers avant
la preuve), SMS ou e-mails froids (RGPD et image), snacks de passage et boulangeries de gare (0 % dans
le panel).

### 4. La campagne de 30 jours (lancement : lundi 11 janvier 2027)

| date | canal | ce qui sort |
| --- | --- | --- |
| lun. 28 déc. (J−14) | Instagram/TikTok | ouverture des comptes au nouveau nom ; 1re vidéo « la carte papier ne prévient personne » |
| mer. 30 déc. | terrain | liste des 120 barbiers et cafés de la ville pilote, 3 rues prioritaires |
| lun. 4 janv. (J−7) | prescripteurs | rendez-vous avec 2 fournisseurs et 1 expert-comptable |
| mer. 6 janv. | réseaux | vidéo d'un pilote : un client absent revenu après la relance (avec son accord) |
| ven. 8 janv. | e-mail | les 10 pilotes reçoivent leur lien de parrainage |
| **lun. 11 janv. (J)** | tous | page de lancement, offre « Commerçants fondateurs » (50 places, jusqu'au 31 mars), 15 visites |
| mar. 12 → ven. 15 janv. | terrain | 12 visites par jour sur les 3 rues ; démo de 2 min |
| mer. 13 janv. | Google Ads | test à 150 € sur 4 mots-clés |
| lun. 18 janv. (J+7) | revue | chiffres de la semaine (§5) ; ajuster le discours |
| mer. 20 janv. | réseaux | « 1 semaine, X clients inscrits chez [pilote] » (chiffres réels seulement) |
| ven. 22 janv. | parrainage | relance des pilotes : « un collègue à recommander ? » |
| lun. 25 janv. (J+14) | revue | décision : continuer, changer de rue ou de métier |
| mer. 27 janv. (J+16) | réseaux | bilan public des places fondateurs restantes (vrai compteur) |

Quand il n'y a rien de neuf : les coulisses de l'installation en 24 h, le rapport du lundi d'un pilote
(flouté), « un tampon en 3 secondes » filmé au rush.

**Dix accroches** (chacune répond à une objection du panel) :
1. « Vos habitués reviennent. Ceux qui ne reviennent plus, vous les voyez ? » (« mes clients
   reviennent déjà »)
2. « La carte papier ne relance personne. Celle-ci, si. Gratuitement. » (habitude)
3. « Prête demain matin. Vous ne touchez à rien. » (pas le temps)
4. « Un tampon en 3 secondes, même au rush. » (ralentir la file)
5. « Chaque tampon a un nom : celui de l'employé. » (triche)
6. « Pas de smartphone ? Une carte à toucher, liée au même compte. » (clients âgés)
7. « Arrêtez en un clic. Vos clients restent à vous. » (méfiance des abonnements)
8. « 30 clients inscrits le premier mois, ou remboursé. » (preuve)
9. « Demandez à [nom du pilote], rue [X]. » (confiance, une fois le pilote d'accord)
10. « Une coupe de plus par mois et c'est payé. » (prix)

### 5. Budget et chiffres

- **Budget des 3 premiers mois** : 450 € de Google Ads, 300 €/mois d'impressions et présentoirs,
  déplacements ≈ 180 €/mois, parrainage payé en mois offerts. Total ≈ 1 900 €.
- **Le plus qu'on peut payer pour gagner un commerçant** : valeur ≈ 1 170 € ; pour garder LTV/CAC ≥ 3,
  **CAC ≤ 390 €** ; pour récupérer la dépense en 12 mois (34 € × 82 % × 12), **CAC ≤ 335 €**. Garder
  **335 €** comme plafond.
- **Les trois chiffres à suivre chaque semaine** :
  1. visites → essais (alerte si < 15 %) ;
  2. essais → payants (alerte si < 25 %) ;
  3. clients inscrits par commerce au jour 14 (alerte si < 20).

Règles : aucune fausse note, aucun faux témoignage, aucune citation du panel en publicité ; partenariats
payés signalés ; chiffres de pilotes seulement avec l'accord écrit du commerçant.

## Brand

Le nom actuel doit changer : « FidéliPass » est presque identique à FidelPass SAS (Toulouse, depuis
2009, même métier, même pays). Le marché est aussi saturé de noms en « Fid- » (FidelPass, Fidoly,
FidéliQR, FideliTampon, FideleOne) : un nom de plus en « Fid- » se perd. Positionnement retenu par
le marketing : **la carte de fidélité qui fait revenir les clients des barbiers et des cafés,
installée pour vous**.

### 1. Dix candidats

| nom | style | ce qu'il dit | à l'oral / sur une affiche | risque |
| --- | --- | --- | --- | --- |
| **Tamponet** | inventé-descriptif | le tampon, en ligne | facile, se lit partout | ressemble à « tampon » (marque faible si trop descriptive) |
| **Encore** | évocateur | « revenez encore » ; compris en fr, en, de, nl | court, chaleureux | mot courant : dépôt difficile seul, domaine à composer |
| **Habitué** | évocateur | le client qui revient | parfait pour barbiers et cafés | habitue.com et habitue.fr déjà pris |
| Tamponi | inventé | tampon, ton italien | ludique | tamponi.com pris |
| Revenio | inventé | revenir | sérieux | revenio.com et .fr pris |
| Coucou | évocateur | le message qui fait revenir | sympathique | très courant, dépôt quasi impossible |
| Repasse | évocateur | « repasse nous voir » | familier | double sens (repassage) |
| Kartio | inventé | carte | neutre | à vérifier |
| Le Carnet | descriptif | la carte à tampons | clair | générique, non déposable |
| Revoilà | évocateur | le client revient | joyeux | à vérifier |

### 2. Les trois retenus et les vérifications faites (29/10/2026)

Vérification publique de l'enregistrement des domaines par RDAP (Verisign pour .com, AFNIC pour .fr) :
« libre » = aucun enregistrement trouvé ce jour-là, ce qui ne garantit rien tant qu'il n'est pas acheté.

| nom | .com | .fr | variante libre trouvée |
| --- | --- | --- | --- |
| Tamponet | libre | libre | — |
| Encore | non vérifié (certainement pris) | non vérifié | encore-fidelite.fr libre |
| Habitué | pris | pris | cartehabitue.fr libre |

À faire par toi avant d'aimer un nom (je ne peux faire que des recherches publiques ; un conseil en
propriété industrielle confirme, et rien n'est protégé tant que ce n'est pas déposé) :

- **Marque** : chercher le nom exact et les noms proches sur [data.inpi.fr](https://data.inpi.fr)
  (France) et [TMview](https://www.tmdn.org/tmview) / [EUIPO eSearch](https://euipo.europa.eu/eSearch)
  (Union européenne), en **classes 9** (logiciels), **35** (programmes de fidélité, gestion
  commerciale) et **42** (logiciel en ligne, SaaS). Pour la Suisse : [Swissreg](https://www.swissreg.ch).
- **Domaine** : acheter le .com et le .fr le même jour, plus .be si la Belgique arrive tôt.
- **Réseaux** : Instagram, TikTok, Facebook, LinkedIn, YouTube avec le même identifiant.
- **Confusion** : aucun nom proche d'un concurrent de `founder/competitors.md`.

**Recommandation : Tamponet**, seul candidat avec .com et .fr libres, distinct de tous les noms en
« Fid- », compréhensible dans les 5 langues. Plan B : Habitué avec un domaine composé.

### 3. Voix et promesse

- **Promesse** : « Vos clients reviennent, et vous le voyez chaque lundi. »
- **Slogans** (au choix) : « La carte qui fait revenir. » · « Votre carte à tampons, dans leur
  téléphone. » · « Installée pour vous, prête demain. »
- **Voix en trois mots** :
  - *Direct* — fais : « 19 € par mois, sans engagement » ; ne fais pas : « tarifs compétitifs ».
  - *Du métier* — fais : « entre deux coupes » ; ne fais pas : « optimisez votre rétention client ».
  - *Rassurant* — fais : « vos clients restent à vous, export en un clic » ; ne fais pas : « solution
    disruptive ».
- **Avant / après** (première ligne du pitch) :
  - avant : « FidéliPass : votre carte de fidélité à tampons dans le téléphone de vos clients »
  - après : « Tamponet : vos clients reviennent. On installe votre carte demain, vous ne touchez à
    rien. »

### 4. Le look (brief)

- **Couleurs** : encre `#1F2A44` (texte, fond sombre), tampon `#E4572E` (action, boutons, tampons),
  papier `#FFF8EF` (fond). Contrastes WCAG : `#1F2A44` sur `#FFF8EF` ≈ 13:1 (AA et AAA) ; blanc sur
  `#E4572E` ≈ 3,6:1, donc **texte en gras ≥ 19 px seulement** sur les boutons orange (AA « grand
  texte »), sinon texte `#1F2A44` sur orange clair. À recontrôler avec un vérificateur avant
  impression.
- **Typo** : *Bricolage Grotesque* (titres) et *Inter* (texte), toutes deux sous licence libre OFL
  sur Google Fonts.
- **Logo** : un tampon rond légèrement de travers, avec une coche ; doit marcher en 32 px (icône Wallet
  et onglet), en noir sur un autocollant NFC, et sur le présentoir du comptoir. Éviter les cœurs et
  les étoiles (déjà vus chez tous les concurrents).
- **Les cinq premiers contacts** : (1) le présentoir du comptoir « Scannez, votre 1er tampon est
  offert » ; (2) la page d'inscription en 20 secondes ; (3) la carte dans le Wallet ; (4) le premier
  rapport du lundi du patron ; (5) la réponse à la première plainte (sous 2 heures, signée du
  fondateur).

## Operations

Comment l'entreprise tourne au jour 1, puis à 400, 2 000 et 10 000 commerçants. Les coûts réels
alimentent `founder/numbers.json` et `founder/simulation.json` ; tout ce qui est marqué « devis »
doit être confirmé par un vrai devis.

### 1. Le cycle de chaque jour (✱ = ce que le commerçant voit)

1. **8 h – contrôle technique (10 min)** : `/api/health`, Sentry, événements d'outbox en échec,
   paiements Stripe en échec (procédures : `docs/RUNBOOK.md`).
2. **✱ Nouveaux essais de la veille** : appel ou message de bienvenue, demande du logo et d'une photo
   de la carte papier, création de la carte, envoi du présentoir QR (objectif : prêt en 24 h).
3. **✱ Visites terrain (après-midi)** : démonstrations de 15 min, installations, reprise des
   tampons papier avec l'équipe du commerce.
4. **✱ Support** : réponses sous 2 h ouvrées (WhatsApp professionnel, e-mail, téléphone).
5. **Chaque lundi ✱** : relire les rapports du lundi ; appeler les commerces « à risque » (moins de
   20 clients inscrits au 14e jour, ou aucun tampon depuis 7 jours).
6. **Chaque mois** : relances d'impayés (Stripe), contrôle des soldes (`npm run db:reconcile`),
   point sur la résiliation et ses raisons.

### 2. Fournisseurs et coûts

| poste | fournisseur | prix public ou à obtenir | source |
| --- | --- | --- | --- |
| Hébergement de l'application | Vercel Pro | 20 $ par membre et par mois + consommation | [vercel.com/pricing](https://vercel.com/pricing), [MakerKit](https://makerkit.dev/blog/saas/vercel-cost) |
| Base de données | Supabase Pro | 25 $/mois + taille de calcul (10 à 410 $ selon la taille) | [JetAdmin 2026](https://www.jetadmin.io/blog/supabase-pricing-2026-guide-to-plans-limits-and-real-world-costs/) |
| Tâches planifiées | Inngest | gratuit jusqu'à ~50 000 étapes/mois, puis environ 50 à 99 $/mois (sources divergentes) | [automationatlas](https://automationatlas.io/answers/inngest-pricing-explained-2026/), [BudgetForge](https://www.budgetforge.dev/tools/inngest-pricing-2026) |
| E-mails | Brevo | gratuit 300 e-mails/jour, puis forfait | `docs/LANCEMENT.md` |
| SMS de secours | Brevo SMS | ≈ 0,045 € le SMS en France (non vérifié sur la grille officielle) | [Kanal 2026](https://getkanal.com/fr/blog/sms-professionnel-guide-ecommerce.md) |
| Paiements | Stripe | carte UE 1,5 % + 0,25 € ; SEPA 0,35 € ; Billing 0,7 % | [Indy](https://www.indy.fr/guide/comptabilite-en-ligne/commerce/stripe-comptabilite/frais-stripe/), [Kolonell](https://kolonell.com/fr/blog/facturation-paiement-recurrent-saas-b2b-stripe-gocardless-2026) |
| Apple Wallet | Apple Developer Program | 99 €/an | mémoire du projet (décision du 23/10/2026) |
| Google Wallet | Google Pay & Wallet Console | gratuit | console |
| Présentoir QR du comptoir (A6, plexi ou carton rigide) | imprimeurs en ligne | **devis** (estimation 4 à 8 € pièce par 50) | à demander à 3 imprimeurs |
| Autocollants NFC (NTAG213/215) | revendeurs NFC | **devis** (estimation 0,3 à 1 € pièce) | idem |
| Cartes NFC pour clients sans smartphone | revendeurs NFC | **devis** (estimation 0,5 à 1,5 € pièce) | idem |
| Envoi du kit | La Poste (lettre suivie) | **devis** | laposte.fr |

Le modèle compte **12 € par nouveau commerçant** pour le kit et son envoi (estimation à remplacer par
les devis) et **0,22 € par commerçant et par mois** d'hébergement variable et de SMS.

### 3. Les personnes

| palier (commerçants payants) | équipe | hypothèse de coût chargé par mois |
| --- | --- | --- |
| 0 – 400 | le fondateur seul (vente, installation, support, technique) | 0 € en micro-entreprise, il vit du bénéfice |
| 400 | + 1 chargé(e) d'installation et de support (puis 1 par 900 commerçants) | 3 000 € (estimation) |
| quand la trésorerie dépasse 25 000 € | + 1 commercial terrain | 4 800 € avec variable et déplacements (estimation) |
| 1 000 | + 1 chargé(e) de succès client | 4 000 € |
| 1 500 / 4 000 / 7 000 | + 1 développeur à chaque palier | 5 800 € |
| 2 500 | + 1 responsable croissance | 5 000 € |
| 3 000 | + 1 responsable technique | 7 500 € |
| 4 000 – 8 000 | + administration, finance/RH, marketing contenu, 2e succès client | 4 000 à 5 000 € |
| tous les 6 commerciaux | + 1 responsable des ventes | 6 500 € |

Semaine type du fondateur seul (mois 1 à 6) : lundi matin rapports et appels à risque ; mardi à
jeudi après-midi terrain (12 à 15 visites par semaine) ; mornings technique et installations ;
vendredi facturation, contenus, amélioration produit. Les charges sociales réelles dépendent du
statut (micro, SASU, salariés) : **à valider avec l'expert-comptable**.

### 4. Procédures (une page chacune)

**A. Installation en 24 h**
1. Recevoir logo + photo de la carte papier + récompense actuelle (ex. 10 tampons = 1 coupe).
2. Créer le programme et la carte (modèle du métier), régler délai entre tampons et plafond.
3. Créer les PIN des employés, appairer la tablette ou le téléphone du comptoir.
4. Imprimer l'affiche, préparer le présentoir QR et l'autocollant NFC, envoyer ou déposer.
5. Sur place ou en visio (15 min) : un vrai tampon devant l'équipe, phrase type « Vous voulez votre
   carte dans le téléphone ? 20 secondes, et le premier tampon est offert. »
6. J+3 : vérifier le nombre d'inscrits ; J+14 : appel si moins de 20.

**B. Une plainte** : répondre sous 2 h, reformuler, régler ou donner une date ; geste commercial
plafonné à un mois d'abonnement ; noter la cause dans le suivi.

**C. Incident technique** (carte qui ne se met plus à jour, outbox bloquée) : suivre
`docs/RUNBOOK.md`, prévenir les commerces touchés, rappeler que le comptoir continue de marcher.

**D. Impayé** : Stripe relance automatiquement ; J+7 appel ; le comptoir et les cartes ne sont
jamais coupés (règle 8 du projet), seulement le tableau de bord en écriture.

**E. Résiliation** : appel de sortie de 5 minutes, raison notée, export de la liste des clients
envoyé, porte laissée ouverte.

### 5. Les outils

Paiement et factures : Stripe Billing (déjà codé). Support : WhatsApp Business + boîte e-mail
partagée. Suivi des commerçants : un CRM gratuit ou un tableau partagé jusqu'à 200 commerces.
Comptabilité : une banque pro avec rapprochement automatique + un expert-comptable (comparer 2 ou 3
offres en ligne). Surveillance : Sentry (déjà branché), Inngest, alertes Vercel.

### 6. Formalités, licences, assurances (à confirmer auprès des autorités ou d'un professionnel)

- [ ] **Micro-entreprise** sur le guichet unique ([formalites.entreprises.gouv.fr](https://formalites.entreprises.gouv.fr)) avant le
      premier encaissement ; plafond du régime **83 600 €** de CA en services, **franchise de TVA
      jusqu'à 37 500 €** (seuil majoré 41 250 €) d'après les sources 2026
      ([Propulse by CA](https://propulsebyca.fr/actualites/nouveaux-plafonds-chiffre-affaires-2026-micro-entreprise),
      [Hayot Expertise](https://hayot-expertise.fr/blog/plafonds-micro-entreprise-2026-chiffres-bascule-tva)).
      Cotisations sociales estimées à 21,2 % du CA (services BIC) : **à vérifier**. Passage en SAS
      prévu vers 150 à 200 commerçants payants (≈ 83 600 € de CA annuel).
- [ ] **Mentions légales, CGV B2B, confidentialité, sous-traitance (DPA)** : pages déjà en ligne, à
      compléter (`lib/legal/entity.ts`) et faire relire.
- [ ] **RGPD** : registre des traitements, rôle de sous-traitant envers chaque commerçant, information
      des clients finaux ; base hébergée à Londres (adéquation UK) : à mentionner dans le DPA.
- [ ] **Marque** : dépôt INPI (et EUIPO si 4 pays) du nouveau nom en classes 9, 35, 42.
- [ ] **Assurance RC Pro** (et cyber si possible).
- [ ] **Belgique / Luxembourg** : facturation B2B intra-UE en autoliquidation (numéro de TVA
      intracommunautaire nécessaire) ; **Suisse** : seuil d'immatriculation TVA à vérifier.
- [ ] **Apple Developer** (compte individuel accepté au départ), **accès en publication Google Wallet**.

### 7. Registre des risques

| risque | probabilité | gravité | plan |
| --- | --- | --- | --- |
| Mise en demeure sur le nom (FidelPass) | moyenne | forte | renommer **avant** le premier support imprimé |
| Apple Wallet ou Google Wallet pas en service au lancement | moyenne | forte | carte web d'abord, ne pas promettre le Wallet dans la publicité avant activation |
| Le tampon est plus lent que le papier au rush | moyenne | forte | mesurer en pilote ; QR fixe du comptoir et autocollant NFC pour les cas pressés |
| Les employés arrêtent de tamponner | forte | forte | appels J+14, rapport du lundi, alertes ; le patron voit qui tamponne |
| Fondateur malade ou débordé | moyenne | forte | procédures écrites, premier embauché à 400 commerçants |
| Panne Vercel/Supabase | faible | moyenne | le comptoir a un mode hors ligne ; sauvegardes chiffrées chaque nuit |
| Résiliation plus haute que prévu (4 %+) | moyenne | forte | appel de sortie, prix annuel, preuves chiffrées dans le rapport |
| Un concurrent casse les prix | forte | moyenne | ne pas suivre ; vendre l'installation et le résultat |
| Une caisse intègre une carte Wallet gratuite | moyenne | forte | partenariat ou intégration avec 1 ou 2 caisses de la niche |
| Plafond micro-entreprise dépassé sans s'y préparer | moyenne | faible | suivi du CA mensuel ; SAS prête vers 150 commerçants |

## Launch plan

Date cible du lancement public : **lundi 11 janvier 2027**, après 6 semaines de pilotes. Aujourd'hui :
29 octobre 2026.

### 1. Le test avant de dépenser : 10 pilotes payants dans une ville

- **Où** : une seule ville où le fondateur peut aller chaque semaine ; **qui** : barbiers et cafés de
  quartier (les seuls segments qui achètent dans le panel).
- **Comment** : 60 visites en personne du 9 novembre au 4 décembre 2026, démo de 2 minutes, offre
  « Carte prête en 24 h » au **vrai prix** (29 € ou 24 € fondateur), essai de 15 jours puis paiement.
- **Ligne de réussite, écrite avant de commencer** :
  - au moins **10 essais** sur 60 visites (17 %) et **6 commerces qui paient** après l'essai (10 %
    des visites) ;
  - au jour 30 : **≥ 40 clients inscrits** par commerce payant, **≥ 80 %** des passages tamponnés,
    un tampon en **≤ 5 secondes** au rush (chronométré) ;
  - au moins **2 témoignages** utilisables (accord écrit).
- **Comparaison avec le panel** : le panel prédit 2 % à 5 % d'achat sur un pitch écrit. Une visite en
  personne doit faire mieux ; si l'on reste sous 5 % des visites, **croire les vrais commerçants** :
  revenir à l'offre (`/founder-offer`) ou changer de métier cible avant toute dépense.

### 2. Le compte à rebours

| semaine | tâche | responsable | échéance | chemin critique |
| --- | --- | --- | --- | --- |
| 2 → 8 nov. | choisir le nom (`founder/brand.md`), recherche INPI/EUIPO, acheter les domaines | fondateur | 8 nov. | **oui** |
| 2 → 8 nov. | micro-entreprise déclarée, compte bancaire pro, RC Pro | fondateur | 8 nov. | **oui** |
| 2 → 15 nov. | Apple Developer + accès en publication Google Wallet demandés | fondateur | 15 nov. | **oui** (délais Apple/Google) |
| 9 → 15 nov. | Brevo SMTP + Inngest + VAPID branchés (`docs/LANCEMENT.md` §2-4) | fondateur | 15 nov. | oui |
| 9 nov. → 4 déc. | 60 visites, 10 pilotes installés en 24 h | fondateur | 4 déc. | oui |
| 16 → 22 nov. | devis présentoirs, autocollants et cartes NFC ; commande de 50 kits | fondateur | 22 nov. | non |
| 23 → 29 nov. | dépôt de la marque (classes 9, 35, 42) | fondateur | 29 nov. | oui |
| 30 nov. → 6 déc. | Stripe en mode réel, Vercel Pro, Supabase Pro | fondateur | 6 déc. | **oui** (interdit d'encaisser sur Hobby) |
| 7 → 18 déc. | mesures des pilotes (§1), recueil des témoignages | fondateur | 18 déc. | oui |
| 14 → 20 déc. | décision GO / NO GO sur la ligne de réussite | fondateur | 20 déc. | **oui** |
| 21 déc. → 3 janv. | nouveau nom sur le site, les cartes, les e-mails ; pages légales complétées | fondateur | 3 janv. | oui |
| 28 déc. → 10 janv. | campagne J−14 (`founder/marketing.md`) | fondateur | 10 janv. | non |
| 8 janv. | journée « amis et pilotes » : 3 installations filmées | fondateur | 8 janv. | non |
| **11 janv.** | **lancement public** | fondateur | 11 janv. | — |

### 3. Le jour du lancement (lundi 11 janvier 2027)

| heure | quoi |
| --- | --- |
| 8 h | contrôle technique (santé, Sentry, outbox, Stripe), page de lancement en ligne |
| 8 h 30 | publication réseaux + e-mail aux pilotes avec leur lien de parrainage |
| 9 h 30 → 12 h | 6 visites rue n°1 (barbiers ouvrent tôt) |
| 12 h → 14 h | pas de visite (rush des cafés) : installations à distance des essais du matin |
| 14 h 30 → 18 h | 9 visites rues n°2 et n°3 |
| 18 h 30 | création des cartes des nouveaux essais, envoi des kits |
| 20 h | bilan : visites, essais, problèmes ; plan du lendemain |

Si quelque chose casse : la carte ne se met pas à jour → `docs/RUNBOOK.md`, le comptoir continue de
marcher ; paiement Stripe en panne → l'essai continue, on encaisse plus tard ; plainte → réponse sous
2 h (`founder/ops.md` §4).

### 4. Les 30 premiers jours

Chiffres suivis chaque semaine : visites, visites → essais, essais → payants, clients inscrits par
commerce au jour 14, part des passages tamponnés, commerçants payants contre le point mort de 43
(`founder/cfo.md`).

- **Jour 7** : quelle rue, quel métier convertit le mieux ? Le discours (accroches 1 et 3) tient-il ?
- **Jour 14** : visites → essais ≥ 15 % ? Sinon changer de rue ou de métier, pas de prix.
- **Jour 30** : essais → payants ≥ 25 % ? Résiliations ? Assez de preuves pour un 1er commercial ou une
  demande de prêt d'honneur plus importante ? Mettre à jour `founder/numbers.json` avec les vrais chiffres
  et relancer `founder/simulation_5ans.py`.

_The panel is simulated buyers and the numbers are projections from your inputs. Confirm demand with real customers and costs with real quotes before you spend. Not financial, legal or tax advice._
