# D'où viennent les chiffres

| chiffre | valeur | source ou statut |
| --- | --- | --- |
| Prix Essentiel / Pro | 29 € / 49 € HT par mois, 288 € / 468 € par an | `lib/billing/plans.ts`, décision du 24/10/2026 |
| Essai | 15 jours sans carte | `lib/billing/offer.ts` (`TRIAL_DAYS`) |
| Frais Stripe | carte UE 1,5 % + 0,25 € ; SEPA 0,35 € ; Billing 0,7 % | [Indy](https://www.indy.fr/guide/comptabilite-en-ligne/commerce/stripe-comptabilite/frais-stripe/), [Kolonell](https://kolonell.com/fr/blog/facturation-paiement-recurrent-saas-b2b-stripe-gocardless-2026) — modèle : 1,45 % + 0,30 € par facture (moitié carte, moitié SEPA) |
| Cotisations micro-entreprise | 21,2 % du CA | **estimation** (taux BIC services), à vérifier sur l'Urssaf |
| Plafond micro / franchise TVA | 83 600 € / 37 500 € | [Propulse by CA](https://propulsebyca.fr/actualites/nouveaux-plafonds-chiffre-affaires-2026-micro-entreprise) |
| Impôt sur les sociétés | 15 % jusqu'à 42 500 €, 25 % au-delà | taux français en vigueur, à confirmer avec l'expert-comptable |
| Vercel Pro | 20 $ par membre et par mois + consommation | [MakerKit](https://makerkit.dev/blog/saas/vercel-cost) |
| Supabase Pro | 25 $/mois + calcul 10 à 410 $ | [JetAdmin](https://www.jetadmin.io/blog/supabase-pricing-2026-guide-to-plans-limits-and-real-world-costs/) |
| Inngest | gratuit puis ≈ 50 à 99 $/mois | [automationatlas](https://automationatlas.io/answers/inngest-pricing-explained-2026/), [BudgetForge](https://www.budgetforge.dev/tools/inngest-pricing-2026) |
| Infrastructure par palier | 60 € → 1 600 €/mois de 0 à 8 000 commerçants, + 0,12 €/commerçant | **estimation** à partir des lignes ci-dessus |
| SMS Brevo | ≈ 0,045 € | [Kanal](https://getkanal.com/fr/blog/sms-professionnel-guide-ecommerce.md), non vérifié sur la grille Brevo |
| Apple Developer | 99 €/an | mémoire du projet |
| Résiliation mensuelle | 2,5 % (B), 2 % (C), 1,5 % (D), 3 % (A) ; 5 % les 4 premiers mois | **estimation** dans la fourchette PME 3-5 % ([Indie Hackers](https://www.indiehackers.com/post/i-built-a-free-churn-rate-calculator-for-saas-founders-heres-what-i-learned-about-churn-benchmarks-8143fa4bb3)) ; le coût de changement (cartes dans les Wallets) peut la baisser |
| Conversion essai → payant | 20 % (B), 25 % (C) | repère 25 % sans carte bancaire ([Monetizely](https://www.getmonetizely.com/articles/understanding-trial-to-paid-conversion-rate-a-crucial-metric-for-saas-success)) ; médiane B2B 18,5 % ([Flint](https://www.flint.com/blog/b2b-saas-free-trial-conversion-rate-statistics)) |
| Signature par visite terrain | 4 % (B), 3 % (A) ; ×1,2 après preuve (C) | **calée sur le panel** : 2 % à froid (100 commerçants), 5 % avec l'offre améliorée |
| Visites par commercial | 160 par mois (8 par jour) | **estimation** |
| Salaires chargés | 3 000 € (support) à 7 500 € (responsable technique) | **estimation**, à confirmer avec un simulateur Urssaf |
| Taille du marché | ≈ 191 000 points de vente ciblés en France | `founder/competitors.md` §7 |
| Kit d'installation | 12 € par nouveau commerçant | **estimation**, devis à obtenir (`founder/ops.md`) |
| Cartes et tampons | 350 cartes et 30 tampons par jour par commerce | **estimation** pour dimensionner l'infrastructure |
