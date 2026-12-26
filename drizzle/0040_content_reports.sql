CREATE TABLE "content_reports" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" text,
	"guest_id" text,
	"kind" text NOT NULL,
	"subject_id" uuid,
	"issue" text NOT NULL,
	"note" text,
	"seen" jsonb NOT NULL,
	"scan_report_id" uuid,
	"locale" text NOT NULL,
	"platform" text NOT NULL,
	"app_version" text,
	"sentry_ref" uuid,
	"status" text DEFAULT 'open' NOT NULL,
	"decision" text,
	"decision_note" text,
	"decided_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "content_reports" ADD CONSTRAINT "content_reports_scan_report_id_product_scan_reports_id_fk" FOREIGN KEY ("scan_report_id") REFERENCES "public"."product_scan_reports"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "content_reports_user_open_unique" ON "content_reports" USING btree ("kind","subject_id","user_id") WHERE "content_reports"."status" = 'open';--> statement-breakpoint
CREATE UNIQUE INDEX "content_reports_guest_open_unique" ON "content_reports" USING btree ("kind","subject_id","guest_id") WHERE "content_reports"."status" = 'open';--> statement-breakpoint
CREATE INDEX "content_reports_status_idx" ON "content_reports" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "content_reports_subject_idx" ON "content_reports" USING btree ("kind","subject_id");--> statement-breakpoint
-- The dashboard follows them (PLAN.md 7.10).
CREATE TRIGGER live_content_reports_insert AFTER INSERT ON content_reports REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('reports');--> statement-breakpoint
CREATE TRIGGER live_content_reports_update AFTER UPDATE ON content_reports REFERENCING NEW TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('reports');--> statement-breakpoint
CREATE TRIGGER live_content_reports_delete AFTER DELETE ON content_reports REFERENCING OLD TABLE AS changed FOR EACH STATEMENT EXECUTE FUNCTION live_admin('reports');--> statement-breakpoint
-- The product analyses reported so far, waiting or decided, join the same list.
INSERT INTO content_reports (id, user_id, kind, subject_id, issue, note, seen, scan_report_id, locale, platform, status, decision, created_at, decided_at)
SELECT r.id, r.user_id, 'analysis', r.scan_id, r.issue, r.note,
  jsonb_build_object('title', r.reading->>'name', 'by', r.reading->>'brand', 'reading', jsonb_build_object(
    'brand', r.reading->'brand', 'name', r.reading->'name', 'category', r.reading->'category', 'ingredients', coalesce(r.reading->'ingredients', '[]'), 'claims', coalesce(r.reading->'claims', '[]'),
    'actives', (SELECT coalesce(jsonb_agg(concat_ws(' ', a->>'name', a->>'strength')), '[]') FROM jsonb_array_elements(coalesce(r.reading->'actives', '[]')) a))),
  r.id, 'en', 'ios',
  CASE r.status WHEN 'open' THEN 'open' WHEN 'kept' THEN 'dismissed' ELSE 'upheld' END,
  CASE r.status WHEN 'kept' THEN 'keep' WHEN 'stopped' THEN 'stop' WHEN 'fixed' THEN 'fixed' END, r.created_at, r.resolved_at
FROM product_scan_reports r;
