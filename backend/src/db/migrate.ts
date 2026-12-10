import fs from 'fs';
import path from 'path';
import { pool } from './pool';

/**
 * Applies schema.sql idempotently. All statements use IF NOT EXISTS / CREATE
 * EXTENSION IF NOT EXISTS, so this is safe to run every time the container
 * starts (see docker-compose.yml backend entrypoint).
 */
async function migrate(): Promise<void> {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf-8');
  const client = await pool.connect();
  try {
    await client.query(schema);
    // eslint-disable-next-line no-console
    console.log('[migrate] schema applied successfully');
  } finally {
    client.release();
  }
}

migrate()
  .then(() => process.exit(0))
  .catch((err) => {
    // eslint-disable-next-line no-console
    console.error('[migrate] failed:', err);
    process.exit(1);
  });
