import pg from 'pg';
import { fail } from './errors.js';
export function createDatabase(config) {
    // No fallback or implicit persistence; no pool is instantiated without a URL.
    const pool = config.databaseUrl ? new pg.Pool({ connectionString: config.databaseUrl, ssl: config.tls ? { rejectUnauthorized: true, ...(config.ca ? { ca: config.ca } : {}) } : false, max: 10, connectionTimeoutMillis: 4000, idleTimeoutMillis: 30000, statement_timeout: 8000, query_timeout: 10000 }) : null;
    pool?.on('error', () => { });
    function requirePool() { if (!pool)
        fail(503, 'DATABASE_UNAVAILABLE'); return pool; }
    async function transaction(fn) { const c = await requirePool().connect(); let broken = false; try {
        await c.query('BEGIN');
        const value = await fn(c);
        await c.query('COMMIT');
        return value;
    }
    catch (e) {
        try {
            await c.query('ROLLBACK');
        }
        catch {
            broken = true;
        }
        throw e;
    }
    finally {
        c.release(broken);
    } }
    return { configured: !!pool, query: (...args) => requirePool().query(...args), transaction, close: () => pool?.end(), ready: async () => { if (!pool)
            return false; try {
            const r = await pool.query('SELECT 1 FROM schema_migrations WHERE id=1');
            return r.rowCount === 1;
        }
        catch {
            return false;
        } } };
}
