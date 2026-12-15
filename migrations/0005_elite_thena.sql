ALTER TABLE "folders" ADD COLUMN "share_token" varchar(64);--> statement-breakpoint
ALTER TABLE "folders" ADD CONSTRAINT "folders_share_token_unique" UNIQUE("share_token");