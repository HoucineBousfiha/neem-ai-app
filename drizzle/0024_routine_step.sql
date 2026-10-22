ALTER TABLE "simulations" ADD COLUMN "routine_step_at" timestamp with time zone;--> statement-breakpoint
-- Simulations a routine was already set up from have their flow finished.
UPDATE "simulations" SET "routine_step_at" = COALESCE("completed_at", "created_at") WHERE "id" IN (SELECT "simulation_id" FROM "routines" WHERE "simulation_id" IS NOT NULL);
