CREATE TABLE "reference_inventories" (
	"image_path" text PRIMARY KEY NOT NULL,
	"inventory" jsonb NOT NULL,
	"model" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
