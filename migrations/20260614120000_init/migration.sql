CREATE TABLE "migrate_probe" (
	"id" integer PRIMARY KEY NOT NULL,
	"label" text
);
--> statement-breakpoint
INSERT INTO "migrate_probe" ("id", "label") VALUES (1, 'migrated');
