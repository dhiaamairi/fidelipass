-- Fin de l'essai gratuit (TRIAL_DAYS = 15, lib/billing/offer.ts) : posée à l'inscription par la base.
-- Les commerces déjà inscrits reçoivent 15 jours à partir de cette migration.
ALTER TABLE "merchants" ADD COLUMN "trial_ends_at" timestamp with time zone DEFAULT now() + interval '15 days' NOT NULL;
