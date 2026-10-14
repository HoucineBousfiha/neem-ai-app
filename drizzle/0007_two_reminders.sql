ALTER TABLE "routines" ADD COLUMN "morning_reminder_minutes" smallint;--> statement-breakpoint
ALTER TABLE "routines" ADD COLUMN "evening_reminder_minutes" smallint;--> statement-breakpoint
-- Each routine's one reminder moves to the column of its time of day.
UPDATE "routines" SET "morning_reminder_minutes" = COALESCE("reminder_minutes", 480) WHERE "reminder" = 'morning';--> statement-breakpoint
UPDATE "routines" SET "evening_reminder_minutes" = COALESCE("reminder_minutes", 1200) WHERE "reminder" = 'evening';
