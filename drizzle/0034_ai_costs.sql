CREATE TABLE "ai_budget_days" (
	"day" date PRIMARY KEY NOT NULL,
	"budget_usd" integer NOT NULL,
	"reached_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ai_costs" (
	"day" date NOT NULL,
	"task" text NOT NULL,
	"model" text NOT NULL,
	"calls" integer DEFAULT 0 NOT NULL,
	"cost_micros" bigint DEFAULT 0 NOT NULL,
	CONSTRAINT "ai_costs_day_task_model_pk" PRIMARY KEY("day","task","model")
);
