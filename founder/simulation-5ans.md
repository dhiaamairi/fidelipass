# Simulation sur 5 ans (2027-01 → 2031-12)

Généré par `founder/simulation_5ans.py` depuis `founder/simulation.json`. Chaque hypothèse est dans le JSON, avec sa source ou la mention « estimation ». Montants hors taxes, en euros. Ce sont des projections, pas des prévisions : les vrais chiffres viendront des premiers commerçants payants.

## 1. Les scénarios

| scénario | commerçants M60 | ARR M60 | CA 5 ans | EBITDA 5 ans | point bas de trésorerie | apports | objectif 10 000 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- |
| A. Solo prudent (fondateur seul, sans levée, sans commercial) | 164 | 75 863 € | 178 752 € | 110 060 € | -3 845 € | 0 € | non |
| B. Réaliste autofinancé (prêt d'honneur, embauches payées par le chiffre d'affaires) | 1 056 | 486 494 € | 863 882 € | -53 238 € | -6 499 € | 60 000 € | non |
| C. Objectif 10 000 (levées de fonds, force de vente, partenaires) | 10 654 | 5,04 M€ | 8,50 M€ | -2,57 M€ | 2 294 € | 2,53 M€ | 2031-10 |
| D. Optimiste (partenariat caisse + bouche-à-oreille fort, une levée) | 8 114 | 3,75 M€ | 6,14 M€ | -714 992 € | -13 081 € | 1,03 M€ | non |

### A. Solo prudent (fondateur seul, sans levée, sans commercial)

Le fondateur vend seul sur le terrain et en ligne, sans publicité payante ni commercial, et reste en micro-entreprise tant que le plafond n'est pas atteint ; il se rémunère avec le bénéfice. Conversion et résiliation au niveau bas des repères SMB.

| année | commerçants fin d'année | nouveaux | partis | CA | marge brute | EBITDA | trésorerie fin | ARR fin | équipe | CAC |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2027 | 28 | 35 | 7 | 5 980 € | 75,6 % | -8 599 € | -3 724 € | 11 678 € | 1 | 132 € |
| 2028 | 61 | 52 | 19 | 18 945 € | 88,6 % | 6 501 € | 133 € | 25 721 € | 1 | 80 € |
| 2029 | 96 | 66 | 31 | 34 682 € | 91,7 % | 22 221 € | 16 533 € | 41 395 € | 1 | 53 € |
| 2030 | 129 | 77 | 43 | 50 801 € | 92,9 % | 36 497 € | 43 864 € | 57 825 € | 1 | 39 € |
| 2031 | 164 | 91 | 56 | 68 345 € | 93,6 % | 53 440 € | 84 576 € | 75 863 € | 1 | 31 € |

- **Commerçants payants au mois 60 : 164** (objectif 10 000 : **non atteint**).
- Revenu récurrent annuel (ARR) au mois 60 : 75 863 € ; CA cumulé sur 5 ans : 178 752 € ; EBITDA cumulé : 110 060 €.
- Rentabilité mensuelle durable (EBITDA ≥ 0) : 2027-12.
- Point bas de trésorerie : -3 845 € en 2028-02 ; apports extérieurs sur 5 ans : 0 € ; trésorerie au mois 60 : 84 576 €.
- Unitaire : ARPU 39 €/mois, marge brute 91,9 %, résiliation moyenne 3,2 %/mois, CAC 56 €, LTV 1 104 €, LTV/CAC 19,6, retour sur CAC 2 mois.
- D'où viennent les 320 commerçants signés en 5 ans : organique + parrainage 260, terrain fondateur 59.
- Équipe au mois 60 : 1 personnes dont 0 commerciaux ; part Pro 34,6 %.

### B. Réaliste autofinancé (prêt d'honneur, embauches payées par le chiffre d'affaires)

Prêt d'honneur de 30 000 € au mois 2 (demandé pendant les pilotes). Règles d'autofinancement : un commercial de plus par an au maximum, et seulement si la trésorerie dépasse 25 000 € ; publicité plafonnée à 12 % du revenu mensuel ; le fondateur ne se paie que si la trésorerie dépasse 10 000 €. Un petit partenaire de distribution à partir du mois 24.

| année | commerçants fin d'année | nouveaux | partis | CA | marge brute | EBITDA | trésorerie fin | ARR fin | équipe | CAC |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2027 | 51 | 60 | 9 | 10 266 € | 81,2 % | -6 810 € | 28 096 € | 21 298 € | 1 | 109 € |
| 2028 | 198 | 190 | 44 | 51 974 € | 90,3 % | -55 838 € | 1 566 € | 82 564 € | 2 | 404 € |
| 2029 | 431 | 339 | 106 | 136 036 € | 88,3 % | 590 € | -1 244 € | 185 906 € | 3 | 313 € |
| 2030 | 707 | 464 | 188 | 258 365 € | 79,6 % | 16 261 € | 14 191 € | 315 631 € | 3 | 312 € |
| 2031 | 1 056 | 628 | 280 | 407 241 € | 81,5 % | -7 441 € | 9 940 € | 486 494 € | 7 | 384 € |

- **Commerçants payants au mois 60 : 1 056** (objectif 10 000 : **non atteint**).
- Revenu récurrent annuel (ARR) au mois 60 : 486 494 € ; CA cumulé sur 5 ans : 863 882 € ; EBITDA cumulé : -53 238 €.
- Rentabilité mensuelle durable (EBITDA ≥ 0) : 2031-12.
- Point bas de trésorerie : -6 499 € en 2029-06 ; apports extérieurs sur 5 ans : 60 000 € ; trésorerie au mois 60 : 9 940 €.
- Unitaire : ARPU 38 €/mois, marge brute 82,5 %, résiliation moyenne 2,7 %/mois, CAC 342 €, LTV 1 174 €, LTV/CAC 3,4, retour sur CAC 11 mois.
- D'où viennent les 1 682 commerçants signés en 5 ans : organique + parrainage 664, terrain fondateur 79, commerciaux 391, publicité 267, partenaires 281.
- Équipe au mois 60 : 7 personnes dont 3 commerciaux ; part Pro 34,0 %.

### C. Objectif 10 000 (levées de fonds, force de vente, partenaires)

Après 6 mois de preuve sur le terrain, une offre améliorée (+20 % de conversion), une force de vente terrain qui monte à 34 commerciaux, de la publicité, un partenaire de distribution à partir du mois 15, un pré-amorçage de 500 k€ (mois 10) et un amorçage de 2 M€ (mois 22).

| année | commerçants fin d'année | nouveaux | partis | CA | marge brute | EBITDA | trésorerie fin | ARR fin | équipe | CAC |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2027 | 176 | 196 | 20 | 26 464 € | 84,3 % | -68 635 € | 470 507 € | 75 094 € | 3 | 347 € |
| 2028 | 1 373 | 1 415 | 218 | 297 246 € | 77,0 % | -454 939 € | 2,06 M€ | 586 924 € | 13 | 396 € |
| 2029 | 4 008 | 3 443 | 807 | 1,21 M€ | 82,2 % | -907 765 € | 1,26 M€ | 1,77 M€ | 33 | 443 € |
| 2030 | 7 293 | 4 870 | 1 585 | 2,65 M€ | 84,4 % | -852 712 € | 552 040 € | 3,34 M€ | 50 | 491 € |
| 2031 | 10 654 | 5 750 | 2 389 | 4,32 M€ | 85,5 % | -281 465 € | 429 368 € | 5,04 M€ | 62 | 536 € |

- **Commerçants payants au mois 60 : 10 654** (objectif 10 000 : atteint en 2031-10).
- Revenu récurrent annuel (ARR) au mois 60 : 5,04 M€ ; CA cumulé sur 5 ans : 8,50 M€ ; EBITDA cumulé : -2,57 M€.
- Rentabilité mensuelle durable (EBITDA ≥ 0) : 2031-10.
- Point bas de trésorerie : 2 294 € en 2027-01 ; apports extérieurs sur 5 ans : 2,53 M€ ; trésorerie au mois 60 : 429 368 €.
- Unitaire : ARPU 39 €/mois, marge brute 84,4 %, résiliation moyenne 2,3 %/mois, CAC 487 €, LTV 1 469 €, LTV/CAC 3,0, retour sur CAC 15 mois.
- D'où viennent les 15 674 commerçants signés en 5 ans : organique + parrainage 3 150, terrain fondateur 90, commerciaux 6 369, publicité 3 911, partenaires 2 155.
- Équipe au mois 60 : 62 personnes dont 34 commerciaux ; part Pro 38,9 %.

### D. Optimiste (partenariat caisse + bouche-à-oreille fort, une levée)

Comme B, plus un accord de distribution avec un éditeur de caisse au mois 18, une résiliation basse (1,5 %), un parrainage fort et une levée de 1 M€ au mois 18.

| année | commerçants fin d'année | nouveaux | partis | CA | marge brute | EBITDA | trésorerie fin | ARR fin | équipe | CAC |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 2027 | 72 | 80 | 8 | 13 562 € | 83,1 % | -6 046 € | 28 994 € | 29 811 € | 1 | 110 € |
| 2028 | 719 | 718 | 71 | 123 692 € | 78,7 % | -191 179 € | 857 256 € | 298 889 € | 6 | 307 € |
| 2029 | 2 959 | 2 670 | 430 | 797 655 € | 80,2 % | -443 391 € | 501 548 € | 1,27 M€ | 17 | 316 € |
| 2030 | 5 657 | 3 624 | 926 | 1,98 M€ | 83,8 % | -316 044 € | 299 957 € | 2,52 M€ | 29 | 403 € |
| 2031 | 8 114 | 3 820 | 1 363 | 3,23 M€ | 85,4 % | 241 669 € | 653 871 € | 3,75 M€ | 38 | 473 € |

- **Commerçants payants au mois 60 : 8 114** (objectif 10 000 : **non atteint**).
- Revenu récurrent annuel (ARR) au mois 60 : 3,75 M€ ; CA cumulé sur 5 ans : 6,14 M€ ; EBITDA cumulé : -714 992 €.
- Rentabilité mensuelle durable (EBITDA ≥ 0) : 2031-03.
- Point bas de trésorerie : -13 081 € en 2028-05 ; apports extérieurs sur 5 ans : 1,03 M€ ; trésorerie au mois 60 : 653 871 €.
- Unitaire : ARPU 38 €/mois, marge brute 84,1 %, résiliation moyenne 1,7 %/mois, CAC 398 €, LTV 1 896 €, LTV/CAC 4,8, retour sur CAC 12 mois.
- D'où viennent les 10 912 commerçants signés en 5 ans : organique + parrainage 1 327, terrain fondateur 77, commerciaux 2 570, publicité 1 807, partenaires 5 131.
- Équipe au mois 60 : 38 personnes dont 15 commerciaux ; part Pro 34,4 %.

## 2. Tous les cas : variantes du scénario « B. Réaliste autofinancé (prêt d'honneur, embauches payées par le chiffre d'affaires) »

Chaque ligne change une seule chose par rapport au scénario de référence.

| cas | commerçants M60 | ARR M60 | EBITDA 5 ans | point bas de trésorerie | rentable dès | écart commerçants |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| Apple Wallet en retard de 6 mois | 1 051 | 484 520 € | -57 010 € | -9 488 € | 2031-12 | −4 |
| Essai de 30 jours (+15 % de conversion, estimation) | 1 142 | 526 527 € | -53 678 € | -4 387 € | jamais | +87 |
| Essai de 7 jours (−10 % de conversion, estimation) | 1 000 | 461 026 € | -54 552 € | -11 559 € | jamais | −55 |
| 50 % des abonnés en annuel | 1 125 | 493 435 € | -106 255 € | -2 121 € | jamais | +70 |
| Pro à 60 % des ventes | 1 149 | 611 880 € | -61 937 € | -2 007 € | 2031-12 | +94 |
| Une seule offre à 29 € (pas de Pro) | 950 | 356 200 € | -39 939 € | -44 017 € | 2031-11 | −105 |
| SMS inclus (100 par mois et par commerce, 0,045 €) | 991 | 457 301 € | -44 515 € | -30 143 € | jamais | −64 |
| Résiliation basse (1,5 % par mois) | 1 348 | 622 221 € | -59 768 € | -4 649 € | 2031-08 | +293 |
| Résiliation haute (4 % par mois) | 766 | 352 532 € | -25 880 € | -20 184 € | jamais | −289 |
| Fermetures de commerces (+0,5 point de résiliation) | 990 | 456 216 € | -49 734 € | -8 465 € | jamais | −65 |
| Pas de parrainage | 1 040 | 479 316 € | -57 523 € | -7 230 € | 2031-12 | −16 |
| Parrainage fort (×2) | 1 081 | 498 321 € | -54 325 € | -5 834 € | 2031-11 | +26 |
| Partenaire de distribution dès le mois 12 | 2 439 | 1,13 M€ | 102 954 € | 1 548 € | 2030-07 | +1384 |
| Un concurrent casse les prix (nos prix −20 %) | 947 | 349 821 € | -37 989 € | -50 858 € | 2030-08 | −108 |
| Prix +10 % sans perte de clients (32 € / 54 €) | 1 142 | 579 845 € | -62 412 € | -3 437 € | jamais | +86 |
| Renommage forcé au mois 9 (mise en demeure) | 1 021 | 470 391 € | -57 410 € | -12 695 € | jamais | −34 |
| Fondateur deux fois plus sur le terrain | 1 117 | 515 300 € | -53 879 € | -386 € | jamais | +62 |
| Aucune visite terrain (100 % en ligne) | 987 | 454 525 € | -51 214 € | -23 651 € | jamais | −69 |
| Publicité ×3 | 1 079 | 497 060 € | -56 506 € | -6 499 € | 2031-12 | +23 |
| Belgique, Luxembourg, Suisse dès le mois 7 | 1 072 | 494 284 € | -55 374 € | -3 924 € | 2031-11 | +17 |
| France seulement | 902 | 416 186 € | -38 308 € | -11 509 € | jamais | −153 |
| Infrastructure deux fois plus chère | 1 056 | 486 494 € | -56 507 € | -8 699 € | 2031-12 | +0 |
| Prix 19 € / 39 € sans gain de conversion (re-test du panel : 1/20 à 29 € comme à 19 €) | 931 | 310 161 € | -93 299 € | -79 588 € | 2030-12 | −124 |
| Cible recentrée barbiers + cafés (marché /2, conversion ×1,5 d'après le panel) | 1 574 | 725 510 € | -29 079 € | 2 327 € | 2031-03 | +519 |
| Inscription sans numéro de téléphone (objection n°4 du panel, +15 % de conversion, estimation) | 1 203 | 554 467 € | -55 904 € | -2 731 € | 2031-11 | +148 |

## 3. Le prix, testé avec les réponses du panel

L'élasticité vient des 100 réponses du panel : à chaque prix, la part des commerçants pour qui ce prix est entre leur seuil « trop bon marché » et leur seuil « trop cher ». La conversion de tous les canaux est multipliée par (part au prix testé / part à 29 €) puissance 0,5 : l'exposant atténue l'effet, car des acheteurs simulés ne sont pas des clients.

| Essentiel / Pro | part qui l'accepte | commerçants M60 | ARR M60 | EBITDA 5 ans | point bas de trésorerie |
| --- | ---: | ---: | ---: | ---: | ---: |
| 10 € / 25 € | 99,0 % | 1 421 | 276 721 € | -289 012 € | -245 403 € |
| 15 € / 29 € | 100,0 % | 1 521 | 387 803 € | -155 508 € | -103 235 € |
| 19 € / 39 € | 100,0 % | 1 626 | 541 011 € | -65 517 € | -7 826 € |
| 24 € / 44 € | 98,0 % | 1 811 | 718 148 € | -65 540 € | 1 491 € |
| 29 € / 49 € | 40,0 % | 1 056 | 486 941 € | -52 520 € | -6 360 € |
| 35 € / 55 € | 19,0 % | 656 | 353 941 € | -29 308 € | -28 760 € |
| 39 € / 59 € | 19,0 % | 689 | 406 666 € | -44 106 € | -17 155 € |

## 4. Monte-Carlo : 4000 futurs possibles autour du scénario « C. Objectif 10 000 (levées de fonds, force de vente, partenaires) »

Chaque tirage change en même temps la résiliation, la conversion, la productivité des commerciaux, le coût de la publicité, le parrainage, l'organique et les partenaires, dans les fourchettes du JSON (loi triangulaire).

| indicateur | P10 (mauvais) | P50 (médian) | P90 (bon) |
| --- | ---: | ---: | ---: |
| commerçants au mois 60 | 7 881 | 10 399 | 13 451 |
| ARR au mois 60 | 3,68 M€ | 4,86 M€ | 6,29 M€ |
| point bas de trésorerie | -1,23 M€ | 2 289 € | 2 366 € |

- **Probabilité d'atteindre 10 000 commerçants au mois 60 : 57,5 %.**
- Probabilité de dépasser 5 000 : 100,0 % ; 2 000 : 100,0 % ; 1 000 : 100,0 %.
- Probabilité que la trésorerie passe sous zéro malgré les levées prévues : 42,4 %.

Même exercice autour du scénario « B. Réaliste autofinancé (prêt d'honneur, embauches payées par le chiffre d'affaires) » (sans levée) : P10 723, P50 1 110, P90 1 642 commerçants au mois 60 ; probabilité d'atteindre 10 000 : 0,0 % ; trésorerie sous zéro dans 71,7 % des tirages.

## 5. Ce qui pèse le plus (sensibilités sur « C. Objectif 10 000 (levées de fonds, force de vente, partenaires) », 10 654 commerçants au mois 60)

| hypothèse | valeur basse → haute | commerçants M60 | point bas de trésorerie |
| --- | --- | --- | --- |
| Signature par visite terrain (fondateur et commerciaux) | 0.02 → 0.08 | 8 554 → 14 561 | -831 797 € → 2 389 € |
| Efficacité d'un commercial (× 6,4 signatures par mois) | 0.5 → 1.5 | 8 573 → 12 638 | -802 198 € → 2 294 € |
| Coût d'un essai par la publicité (€) | 30 → 100 | 12 241 → 9 423 | 2 294 € → -351 967 € |
| Conversion des essais publicitaires | 0.08 → 0.25 | 9 506 → 12 241 | -313 681 € → 2 294 € |
| Résiliation mensuelle (après 4 mois) | 0.012 → 0.04 | 11 582 → 8 868 | 2 294 € → -388 349 € |
| Trafic organique (×) | 0.4 → 1.6 | 9 653 → 11 632 | -251 244 € → 2 341 € |
| Essais apportés par le partenaire (×) | 0.0 → 1.5 | 9 334 → 11 299 | -171 155 € → 2 294 € |
| Conversion essai → payant | 0.12 → 0.35 | 9 641 → 11 438 | -233 389 € → 2 326 € |
| Résiliation des 4 premiers mois | 0.03 → 0.08 | 11 154 → 9 552 | 2 294 € → -232 266 € |
| Parrainage (essais par commerçant actif et par mois) | 0.0 → 0.015 | 10 355 → 10 927 | 2 294 € → 2 294 € |
| Part de Pro à la signature | 0.15 → 0.5 | 10 654 → 10 654 | -437 014 € → 2 311 € |

## 6. Ce qu'il faudrait pour 10 000 commerçants

- **A. Solo prudent (fondateur seul, sans levée, sans commercial)** : objectif hors d'atteinte, car il n'y a aucun canal payant à augmenter : le fondateur seul et le bouche-à-oreille ne suffisent pas.
- **B sans les règles d'autofinancement (avec levée)** : il faut multiplier les commerciaux et la publicité par **15,00** → 60 commerciaux au mois 60, 37 498 € de publicité par mois en fin de période ; point bas de trésorerie -7,71 M€ (levées comprises) ; EBITDA cumulé -8,17 M€.
- **C. Objectif 10 000 (levées de fonds, force de vente, partenaires)** : il faut multiplier les commerciaux et la publicité par **1,00** → 34 commerciaux au mois 60, 30 000 € de publicité par mois en fin de période ; point bas de trésorerie 2 294 € (levées comprises) ; EBITDA cumulé -2,57 M€.

Repère sans modèle : au régime de croisière, le nombre de commerçants actifs vaut les nouveaux commerçants par mois divisés par la résiliation mensuelle. Pour 10 000 actifs il faut donc environ **400 nouveaux payants par mois avec 4 % de résiliation, 250 avec 2,5 %, 150 avec 1,5 %**, en continu.

## 7. Le produit à cette échelle (scénario « C. Objectif 10 000 (levées de fonds, force de vente, partenaires) », mois 60)

- 3 729 017 cartes clients, 319 630 tampons par jour, environ 799 075 événements d'outbox par jour (mises à jour Apple, Google, notifications).
- 199 284 280 lignes dans `transactions` cumulées sur 5 ans (journal immuable, jamais purgé) : prévoir le partitionnement mensuel et une taille de calcul Supabase supérieure.

