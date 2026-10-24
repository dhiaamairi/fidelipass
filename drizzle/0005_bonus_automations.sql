ALTER TABLE "merchants" ADD COLUMN "automations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "programs" ADD COLUMN "bonus_rules" jsonb DEFAULT '[]'::jsonb NOT NULL;