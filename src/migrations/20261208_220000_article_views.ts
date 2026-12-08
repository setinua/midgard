import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// View statistics: one row per article per day (Kyiv time), no personal data. Adds one table, changes nothing else.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
  CREATE TABLE IF NOT EXISTS "article_views_daily" (
    "article_id" integer NOT NULL REFERENCES "articles"("id") ON DELETE CASCADE,
    "day" date NOT NULL,
    "views" integer NOT NULL DEFAULT 0,
    PRIMARY KEY ("article_id", "day")
  );
  CREATE INDEX IF NOT EXISTS "article_views_daily_day_idx" ON "article_views_daily" ("day");`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`DROP TABLE IF EXISTS "article_views_daily";`)
}
