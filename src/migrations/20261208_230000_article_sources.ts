import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// Traffic sources: views per article per day per source (google, facebook, direct…). Totals only. Adds one table.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TABLE IF NOT EXISTS "article_sources_daily" (
    "article_id" integer NOT NULL REFERENCES "articles"("id") ON DELETE CASCADE,
    "day" date NOT NULL,
    "source" varchar(80) NOT NULL,
    "views" integer NOT NULL DEFAULT 0,
    PRIMARY KEY ("article_id", "day", "source")
  );
  CREATE INDEX IF NOT EXISTS "article_sources_daily_day_idx" ON "article_sources_daily" ("day");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DROP TABLE IF EXISTS "article_sources_daily";`)
}
