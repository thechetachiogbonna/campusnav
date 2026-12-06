import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { Pool } from "pg";

const migrationDirectory = join(process.cwd(), "src", "database", "migrations");
const pool = new Pool({ connectionString: process.env.DATABASE_URL });

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL is not configured.");
}

const client = await pool.connect();

try {
  await client.query("BEGIN");
  await client.query("SELECT pg_advisory_xact_lock(hashtext('campusnav-migrations'))");
  await client.query(`
    CREATE TABLE IF NOT EXISTS campusnav_schema_migrations (
      name TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  const existingTables = await client.query(`
    SELECT
      to_regclass('public.categories')::text AS categories,
      to_regclass('public.survey_points')::text AS "surveyPoints"
  `);
  const applied = await client.query("SELECT name FROM campusnav_schema_migrations");
  const completed = new Set(applied.rows.map((row) => row.name));
  const migrationNames = (await readdir(migrationDirectory))
    .filter((name) => /^\d+_.+\.sql$/.test(name))
    .sort();

  for (const name of migrationNames) {
    if (completed.has(name)) continue;

    const alreadyInstalled =
      (name.startsWith("001_") && existingTables.rows[0].categories !== null) ||
      (name.startsWith("002_") && existingTables.rows[0].surveyPoints !== null);
    if (alreadyInstalled) {
      await client.query(
        "INSERT INTO campusnav_schema_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING",
        [name],
      );
      console.log(`Recorded existing migration ${name}`);
      continue;
    }

    await client.query(await readFile(join(migrationDirectory, name), "utf8"));
    await client.query(
      "INSERT INTO campusnav_schema_migrations (name) VALUES ($1)",
      [name],
    );
    console.log(`Applied ${name}`);
  }

  await client.query("COMMIT");
} catch (error) {
  await client.query("ROLLBACK");
  throw error;
} finally {
  client.release();
  await pool.end();
}
