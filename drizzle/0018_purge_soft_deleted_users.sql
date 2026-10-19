-- Accounts deleted before deletion removed everything kept their row (personal fields emptied,
-- deleted_at set). Remove those rows and all they own, as account deletion does now. Only
-- free_credit_claims stays (an email hash), so the same email never earns a second free credit.
DELETE FROM "reminder_deliveries" WHERE "routine_id" IN (SELECT "id" FROM "routines" WHERE "user_id" IN (SELECT "id" FROM "users" WHERE "deleted_at" IS NOT NULL));
--> statement-breakpoint
DELETE FROM "routine_completions" WHERE "user_id" IN (SELECT "id" FROM "users" WHERE "deleted_at" IS NOT NULL);
--> statement-breakpoint
DELETE FROM "routines" WHERE "user_id" IN (SELECT "id" FROM "users" WHERE "deleted_at" IS NOT NULL);
--> statement-breakpoint
DELETE FROM "push_devices" WHERE "user_id" IN (SELECT "id" FROM "users" WHERE "deleted_at" IS NOT NULL);
--> statement-breakpoint
DELETE FROM "simulations" WHERE "user_id" IN (SELECT "id" FROM "users" WHERE "deleted_at" IS NOT NULL);
--> statement-breakpoint
DELETE FROM "personalized_faces" WHERE "user_id" IN (SELECT "id" FROM "users" WHERE "deleted_at" IS NOT NULL);
--> statement-breakpoint
DELETE FROM "product_scans" WHERE "user_id" IN (SELECT "id" FROM "users" WHERE "deleted_at" IS NOT NULL);
--> statement-breakpoint
DELETE FROM "skin_profiles" WHERE "user_id" IN (SELECT "id" FROM "users" WHERE "deleted_at" IS NOT NULL);
--> statement-breakpoint
DELETE FROM "entitlements" WHERE "user_id" IN (SELECT "id" FROM "users" WHERE "deleted_at" IS NOT NULL);
--> statement-breakpoint
DELETE FROM "reference_inventories" WHERE EXISTS (SELECT 1 FROM "users" p WHERE p."deleted_at" IS NOT NULL AND "reference_inventories"."image_path" LIKE 'neem/users/' || p."id" || '/%');
--> statement-breakpoint
DELETE FROM "users" WHERE "deleted_at" IS NOT NULL;
