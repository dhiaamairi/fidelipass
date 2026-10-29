# Opérations

Comment l'entreprise tourne au jour 1, puis à 400, 2 000 et 10 000 commerçants. Les coûts réels
alimentent `founder/numbers.json` et `founder/simulation.json` ; tout ce qui est marqué « devis »
doit être confirmé par un vrai devis.

## 1. Le cycle de chaque jour (✱ = ce que le commerçant voit)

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

## 2. Fournisseurs et coûts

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

## 3. Les personnes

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

## 4. Procédures (une page chacune)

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

## 5. Les outils

Paiement et factures : Stripe Billing (déjà codé). Support : WhatsApp Business + boîte e-mail
partagée. Suivi des commerçants : un CRM gratuit ou un tableau partagé jusqu'à 200 commerces.
Comptabilité : une banque pro avec rapprochement automatique + un expert-comptable (comparer 2 ou 3
offres en ligne). Surveillance : Sentry (déjà branché), Inngest, alertes Vercel.

## 6. Formalités, licences, assurances (à confirmer auprès des autorités ou d'un professionnel)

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

## 7. Registre des risques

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
