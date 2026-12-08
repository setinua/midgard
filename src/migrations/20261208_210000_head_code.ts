import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// «Налаштування» → «Код у <head> на всіх сторінках». Adds one column, removes nothing.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "settings" ADD COLUMN IF NOT EXISTS "head_code" varchar;`)
}

export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`ALTER TABLE "settings" DROP COLUMN IF EXISTS "head_code";`)
}
