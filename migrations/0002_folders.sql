CREATE TABLE "folders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" varchar(255) NOT NULL,
	"parent_id" uuid,
	"name" varchar(100) NOT NULL,
	"name_key" varchar(100) GENERATED ALWAYS AS (lower(btrim("name"))) STORED,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "folders_id_user_unique" UNIQUE("id","user_id"),
	CONSTRAINT "folders_user_parent_name_unique" UNIQUE NULLS NOT DISTINCT("user_id","parent_id","name_key")
);
--> statement-breakpoint
ALTER TABLE "snippets" ADD COLUMN "folder_id" uuid;--> statement-breakpoint
ALTER TABLE "folders" ADD CONSTRAINT "folders_parent_user_fk" FOREIGN KEY ("parent_id","user_id") REFERENCES "public"."folders"("id","user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "folders_user_parent_idx" ON "folders" USING btree ("user_id","parent_id");--> statement-breakpoint
ALTER TABLE "snippets" ADD CONSTRAINT "snippets_folder_user_fk" FOREIGN KEY ("folder_id","user_id") REFERENCES "public"."folders"("id","user_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "snippets_user_folder_idx" ON "snippets" USING btree ("user_id","folder_id");