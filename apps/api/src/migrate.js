import { readFile } from 'node:fs/promises';
import { readConfig } from './config.js';
import { createDatabase } from './db.js';
const db = createDatabase(readConfig());
try {
    await db.transaction(async (c) => {
        await c.query('SELECT pg_advisory_xact_lock(72841951)');
        await c.query('CREATE TABLE IF NOT EXISTS schema_migrations (id integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
        const r = await c.query('SELECT id FROM schema_migrations WHERE id=1');
        if (!r.rowCount) {
            await c.query(await readFile(new URL('../db/001_initial.sql', import.meta.url), 'utf8'));
            await c.query('INSERT INTO schema_migrations(id) VALUES(1)');
        }
    });
    console.log('Database schema is up to date.');
}
catch {
    console.error('Migration failed. Check database configuration and privileges.');
    process.exitCode = 1;
}
finally {
    await db.close();
}
