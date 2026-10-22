ALTER TABLE "personalized_faces" ADD COLUMN "preview_path" text;--> statement-breakpoint
CREATE INDEX "personalized_faces_key_idx" ON "personalized_faces" USING btree ("key");