import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { Pool } from 'pg';

dotenv.config({ path: path.resolve(process.cwd(), '.env.local') });
dotenv.config({ path: path.resolve(process.cwd(), '.env') });

const mode = process.argv[2];

if (mode !== 'migrate' && mode !== 'seed') {
  console.error('Usage: tsx db/run-sql.ts <migrate|seed>');
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('ERROR: DATABASE_URL is not set.');
  process.exit(1);
}

const sqlFile = path.resolve(
  process.cwd(),
  'db',
  mode === 'migrate' ? 'schema.sql' : 'seed.sql'
);

async function run() {
  const sql = fs.readFileSync(sqlFile, 'utf8');
  const pool = new Pool({ connectionString: databaseUrl });

  try {
    console.log(`[db:${mode}] Running ${path.basename(sqlFile)}...`);
    await pool.query(sql);
    console.log(`[db:${mode}] Completed successfully.`);
  } catch (error) {
    console.error(`[db:${mode}] Failed:`, error);
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}

run();
