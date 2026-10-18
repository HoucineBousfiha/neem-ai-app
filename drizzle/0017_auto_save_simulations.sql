-- Every simulation is kept in History once its result (Day 90) exists: save the ones finished
-- before that, dated when they finished.
UPDATE "simulations" AS s
SET "saved_at" = coalesce(s."completed_at", s."updated_at")
WHERE s."saved_at" IS NULL
  AND EXISTS (
    SELECT 1 FROM "simulation_frames" AS f
    WHERE f."simulation_id" = s."id" AND f."day" = 90 AND f."status" = 'completed'
  );
