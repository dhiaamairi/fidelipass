CREATE TYPE "public"."gift_card_op" AS ENUM('sell', 'redeem', 'void');--> statement-breakpoint
CREATE TYPE "public"."gift_card_status" AS ENUM('active', 'canceled');--> statement-breakpoint
CREATE TABLE "gift_card_operations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merchant_id" uuid NOT NULL,
	"gift_card_id" uuid NOT NULL,
	"kind" "gift_card_op" NOT NULL,
	"delta_cents" integer NOT NULL,
	"voids_operation_id" uuid,
	"staff_id" uuid,
	"store_id" uuid,
	"device_id" uuid,
	"idempotency_key" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gift_card_operations_idempotency" UNIQUE("merchant_id","idempotency_key"),
	CONSTRAINT "gift_card_operations_voids" UNIQUE("voids_operation_id"),
	CONSTRAINT "gift_card_operations_kind_check" CHECK (("gift_card_operations"."kind" = 'sell' AND "gift_card_operations"."delta_cents" > 0 AND "gift_card_operations"."voids_operation_id" IS NULL)
        OR ("gift_card_operations"."kind" = 'redeem' AND "gift_card_operations"."delta_cents" < 0 AND "gift_card_operations"."voids_operation_id" IS NULL)
        OR ("gift_card_operations"."kind" = 'void' AND "gift_card_operations"."delta_cents" <> 0 AND "gift_card_operations"."voids_operation_id" IS NOT NULL))
);
--> statement-breakpoint
CREATE TABLE "gift_cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merchant_id" uuid NOT NULL,
	"store_id" uuid,
	"code" text NOT NULL,
	"initial_cents" integer NOT NULL,
	"balance_cents" integer NOT NULL,
	"status" "gift_card_status" DEFAULT 'active' NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"canceled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gift_cards_code" UNIQUE("merchant_id","code"),
	CONSTRAINT "gift_cards_amount_check" CHECK ("gift_cards"."initial_cents" > 0 AND "gift_cards"."balance_cents" BETWEEN 0 AND "gift_cards"."initial_cents")
);
--> statement-breakpoint
ALTER TABLE "merchants" ADD COLUMN "gift_cards_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "merchants" ADD COLUMN "gift_card_validity_months" integer DEFAULT 12 NOT NULL;--> statement-breakpoint
ALTER TABLE "merchants" ADD COLUMN "gift_card_presets" integer[] DEFAULT '{2000,3000,5000}'::integer[] NOT NULL;--> statement-breakpoint
ALTER TABLE "gift_card_operations" ADD CONSTRAINT "gift_card_operations_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_operations" ADD CONSTRAINT "gift_card_operations_gift_card_id_gift_cards_id_fk" FOREIGN KEY ("gift_card_id") REFERENCES "public"."gift_cards"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_operations" ADD CONSTRAINT "gift_card_operations_staff_id_staff_id_fk" FOREIGN KEY ("staff_id") REFERENCES "public"."staff"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_operations" ADD CONSTRAINT "gift_card_operations_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_operations" ADD CONSTRAINT "gift_card_operations_device_id_devices_id_fk" FOREIGN KEY ("device_id") REFERENCES "public"."devices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_card_operations" ADD CONSTRAINT "gift_card_operations_voids_fk" FOREIGN KEY ("voids_operation_id") REFERENCES "public"."gift_card_operations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "gift_cards" ADD CONSTRAINT "gift_cards_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."stores"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gift_card_operations_card" ON "gift_card_operations" USING btree ("gift_card_id","created_at");--> statement-breakpoint
CREATE INDEX "gift_cards_merchant_created" ON "gift_cards" USING btree ("merchant_id","created_at");