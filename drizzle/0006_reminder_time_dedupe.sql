ALTER TABLE "reminder_deliveries" ADD COLUMN "minutes" smallint DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "reminder_deliveries" DROP CONSTRAINT "reminder_deliveries_routine_id_device_id_date_pk";--> statement-breakpoint
ALTER TABLE "reminder_deliveries" ADD CONSTRAINT "reminder_deliveries_routine_id_device_id_date_minutes_pk" PRIMARY KEY("routine_id","device_id","date","minutes");
