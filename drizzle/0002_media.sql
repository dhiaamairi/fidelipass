CREATE TYPE "public"."media_kind" AS ENUM('logo', 'banner');--> statement-breakpoint
CREATE TABLE "media" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"merchant_id" uuid NOT NULL,
	"kind" "media_kind" NOT NULL,
	"content_type" text NOT NULL,
	"width" integer NOT NULL,
	"height" integer NOT NULL,
	"bytes" "bytea" NOT NULL,
	"sha256" char(64) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "media_content_type_check" CHECK ("media"."content_type" IN ('image/png', 'image/jpeg')),
	CONSTRAINT "media_size_check" CHECK (octet_length("media"."bytes") <= 1048576),
	CONSTRAINT "media_dimensions_check" CHECK ("media"."width" BETWEEN 1 AND 4096 AND "media"."height" BETWEEN 1 AND 4096)
);
--> statement-breakpoint
ALTER TABLE "media" ADD CONSTRAINT "media_merchant_id_merchants_id_fk" FOREIGN KEY ("merchant_id") REFERENCES "public"."merchants"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "media_merchant" ON "media" USING btree ("merchant_id","created_at");