CREATE TABLE "interaction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"date" timestamp with time zone NOT NULL,
	"channel" text NOT NULL,
	"direction" text NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"source" text NOT NULL,
	"external_id" text,
	"recipients" integer,
	"counts_as_contact" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "linkedin_snapshot" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"company" text DEFAULT '' NOT NULL,
	"position" text DEFAULT '' NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "person" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"linkedin_url" text,
	"company" text,
	"position" text,
	"city" text,
	"relevance" smallint DEFAULT 2 NOT NULL,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"notes" text DEFAULT '' NOT NULL,
	"birthday_day" smallint,
	"birthday_month" smallint,
	"birthday_year" smallint,
	"cadence_days" integer,
	"approx_last_contact" timestamp with time zone,
	"linkedin_connected_on" timestamp with time zone,
	"snoozed_until" timestamp with time zone,
	"archived" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "person_email" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"email" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"cadences" jsonb,
	"ai_enabled" boolean DEFAULT false NOT NULL,
	"recipient_threshold" integer DEFAULT 5 NOT NULL,
	"gmail_tokens" text,
	"gmail_account" text,
	"gmail_last_synced_at" timestamp with time zone,
	"gmail_cursor" jsonb,
	"gmail_last_error" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "update" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"person_id" uuid NOT NULL,
	"date" timestamp with time zone NOT NULL,
	"type" text NOT NULL,
	"title" text NOT NULL,
	"detail" text DEFAULT '' NOT NULL,
	"importance" smallint DEFAULT 2 NOT NULL,
	"source" text NOT NULL,
	"dedupe_key" text,
	"status" text DEFAULT 'activa' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "interaction" ADD CONSTRAINT "interaction_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "linkedin_snapshot" ADD CONSTRAINT "linkedin_snapshot_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "person_email" ADD CONSTRAINT "person_email_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "update" ADD CONSTRAINT "update_person_id_person_id_fk" FOREIGN KEY ("person_id") REFERENCES "public"."person"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "interaction_person_external_uq" ON "interaction" USING btree ("person_id","external_id");--> statement-breakpoint
CREATE INDEX "interaction_person_date_idx" ON "interaction" USING btree ("person_id","date");--> statement-breakpoint
CREATE INDEX "linkedin_snapshot_person_idx" ON "linkedin_snapshot" USING btree ("person_id","imported_at");--> statement-breakpoint
CREATE UNIQUE INDEX "person_linkedin_url_uq" ON "person" USING btree ("linkedin_url");--> statement-breakpoint
CREATE UNIQUE INDEX "person_email_email_uq" ON "person_email" USING btree ("email");--> statement-breakpoint
CREATE INDEX "person_email_person_idx" ON "person_email" USING btree ("person_id");--> statement-breakpoint
CREATE UNIQUE INDEX "update_dedupe_uq" ON "update" USING btree ("dedupe_key");--> statement-breakpoint
CREATE INDEX "update_person_idx" ON "update" USING btree ("person_id");