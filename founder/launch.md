# Lancement

Date cible du lancement public : **lundi 11 janvier 2027**, après 6 semaines de pilotes. Aujourd'hui :
29 octobre 2026.

## 1. Le test avant de dépenser : 10 pilotes payants dans une ville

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

## 2. Le compte à rebours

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

## 3. Le jour du lancement (lundi 11 janvier 2027)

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

## 4. Les 30 premiers jours

Chiffres suivis chaque semaine : visites, visites → essais, essais → payants, clients inscrits par
commerce au jour 14, part des passages tamponnés, commerçants payants contre le point mort de 43
(`founder/cfo.md`).

- **Jour 7** : quelle rue, quel métier convertit le mieux ? Le discours (accroches 1 et 3) tient-il ?
- **Jour 14** : visites → essais ≥ 15 % ? Sinon changer de rue ou de métier, pas de prix.
- **Jour 30** : essais → payants ≥ 25 % ? Résiliations ? Assez de preuves pour un 1er commercial ou une
  demande de prêt d'honneur plus importante ? Mettre à jour `founder/numbers.json` avec les vrais chiffres
  et relancer `founder/simulation_5ans.py`.
