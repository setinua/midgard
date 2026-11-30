import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

// New first epoch «Палеонтологія» (life before humans: dinosaurs, mammoths…), before «Палеоліт» (order 1).
// Added only if the slug is not taken yet; texts can be edited later in Адмінка → Рубрики → Епохи.
export async function up({ db }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
    INSERT INTO "epochs" ("name", "slug", "order", "period", "description", "seo_title", "seo_description")
    SELECT 'Палеонтологія', 'paleontolohiia', 0,
      'до появи людини (понад 3 млн років тому)',
      'Динозаври, мамонти та інші вимерлі тварини й рослини: палеонтологічні знахідки й дослідження життя до появи людей.',
      'Палеонтологія: новини про динозаврів, мамонтів і скам''янілості',
      'Палеонтологія на «Мідгарді»: динозаври, мамонти та інші вимерлі тварини й рослини — нові знахідки скам''янілостей і дослідження життя до людей.'
    WHERE NOT EXISTS (SELECT 1 FROM "epochs" WHERE "slug" = 'paleontolohiia');
  `)
}

// Removes the epoch only if no article (or article version) uses it.
export async function down({ db }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
    DELETE FROM "epochs" e WHERE e."slug" = 'paleontolohiia'
      AND NOT EXISTS (SELECT 1 FROM "articles" a WHERE a."primary_epoch_id" = e."id")
      AND NOT EXISTS (SELECT 1 FROM "articles_rels" r WHERE r."epochs_id" = e."id")
      AND NOT EXISTS (SELECT 1 FROM "_articles_v" v WHERE v."version_primary_epoch_id" = e."id")
      AND NOT EXISTS (SELECT 1 FROM "_articles_v_rels" vr WHERE vr."epochs_id" = e."id");
  `)
}
