ALTER TYPE "public"."tx_method" ADD VALUE 'referral';--> statement-breakpoint
ALTER TABLE "cards" ADD COLUMN "referral_code" text;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "referred_by_card_id" uuid;--> statement-breakpoint
ALTER TABLE "customers" ADD COLUMN "referral_rewarded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "programs" ADD COLUMN "referral_bonus" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "customers" ADD CONSTRAINT "customers_referred_by_card_id_cards_id_fk" FOREIGN KEY ("referred_by_card_id") REFERENCES "public"."cards"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cards_merchant_referral_code_key" ON "cards" USING btree ("merchant_id","referral_code");--> statement-breakpoint
ALTER TABLE "programs" ADD CONSTRAINT "programs_referral_bonus_check" CHECK ("programs"."referral_bonus" BETWEEN 0 AND 100);--> statement-breakpoint
-- Cartes existantes : un code de parrainage aléatoire (48 bits), unique dans le commerce.
UPDATE "cards" SET "referral_code" = substr(replace(gen_random_uuid()::text, '-', ''), 1, 12) WHERE "referral_code" IS NULL;