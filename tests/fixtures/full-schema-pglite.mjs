// The whole local schema on an isolated PostgreSQL (WASM), synthetic data only. From 202612090002 on, migrations
// need the four real charger pieces: synthetic ones are seeded right before it, as the store has them.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { isHistoricalDataOnly } from './historical-data-migrations.mjs';

const root = resolve(import.meta.dirname, '..', '..');
export const readRepo = file => readFileSync(join(root, file), 'utf8');
export const SYNTHETIC_CATEGORY = '11111111-1111-4111-8111-111111111111';

/** A database with every staged migration applied up to, not including, the first whose file name starts with `stopAt`. */
export async function fullSchemaDatabase(runtimePath, stopAt) {
  const runtime = createRequire(join(runtimePath, 'package.json'));
  const { PGlite } = runtime('@electric-sql/pglite');
  const { pgcrypto } = runtime('@electric-sql/pglite/contrib/pgcrypto');
  const db = new PGlite({ extensions: { pgcrypto } });
  await db.exec('create role anon; create role authenticated; create role service_role bypassrls;');
  await db.exec(readRepo('tests/fixtures/storage-permissions.sql'));
  let seeded = false;
  const seed = async () => {
    await db.exec(readRepo('staging/supabase/seed.sql'));
    for (const [slug, price] of [['sfstore-cable-usbc-usbc-cargador', 17000], ['sfstore-cable-usbc-lightning-cargador', 17000],
      ['cabezal-iphone', 18800], ['cabezal-iphone-pata-comun', 18800]]) {
      await db.query(`insert into products(category_id,name,slug,short_description,price,stock,status)
        values($1,$2,$2,'Synthetic only',$3,5,'active')`, [SYNTHETIC_CATEGORY, slug, price]);
    }
    seeded = true;
  };
  for (const entry of JSON.parse(readRepo('staging/migration-manifest.json')).applicationOrder) {
    const name = entry.source.split('/').at(-1);
    if (stopAt && name.startsWith(stopAt)) break;
    if (isHistoricalDataOnly(entry)) continue;
    if (name.startsWith('202612090002') && !seeded) await seed();
    try { await db.exec(readRepo(entry.stagingFile)); } catch (error) { throw new Error(entry.source + ': ' + error.message); }
  }
  if (!seeded) await seed();
  return db;
}
