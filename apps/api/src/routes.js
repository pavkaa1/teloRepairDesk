import { randomUUID } from 'node:crypto';
import { fail } from './errors.js';
import { hashPassword, verifyPassword, makeToken, tokenHash, parseBearer } from './crypto.js';
import * as v from './validation.js';
const SESSION_HOURS = 8;
const MAX_ORDERS = 500;
const orderCols = 'id, number, customer, phone, device, problem, price_cents AS "priceCents", paid_cents AS "paidCents", status, revision, created_at AS "createdAt", updated_at AS "updatedAt"';
const settingCols = 'company_name AS company, registration_code AS registration, address, phone, email, logo';
const profile = u => ({ id: u.id, email: u.email, workspaceId: u.workspace_id, company: u.company_name });
const authLimit = { config: { rateLimit: { max: 8, timeWindow: '1 minute' } } };
async function audit(c, u, action, target = null) { await c.query('INSERT INTO audit_events(workspace_id,actor_id,action,target_id) VALUES($1,$2,$3,$4)', [u.workspace_id, u.id, action, target]); }
async function issue(c, userId) { const token = makeToken(); await c.query("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+($3::int * interval '1 hour'))", [tokenHash(token), userId, SESSION_HOURS]); return token; }
export function registerRoutes(app, db, config) {
    const requireDb = async () => { if (!db.configured)
        fail(503, 'DATABASE_UNAVAILABLE'); };
    async function auth(req) { await requireDb(); const token = parseBearer(req.headers.authorization); if (!token)
        fail(401, 'UNAUTHENTICATED'); const hash = tokenHash(token); const r = await db.query('SELECT u.id,u.email,u.workspace_id,w.company_name FROM sessions s JOIN users u ON u.id=s.user_id JOIN workspaces w ON w.id=u.workspace_id WHERE s.token_hash=$1 AND s.expires_at>now()', [hash]); if (!r.rowCount)
        fail(401, 'UNAUTHENTICATED'); req.actor = r.rows[0]; req.sessionHash = hash; }
    const secured = { preHandler: auth };
    app.get('/api/health', async () => ({ status: 'ok' }));
    app.get('/api/ready', async (_, reply) => { const ready = await db.ready(); return reply.code(ready ? 200 : 503).send({ status: ready ? 'ready' : 'database_unavailable', registrationEnabled: config.registration }); });
    app.post('/api/auth/register', { ...authLimit, preHandler: requireDb }, async (req, reply) => {
        if (!config.registration)
            fail(403, 'REGISTRATION_DISABLED');
        const body = v.parse(v.register, req.body);
        const hashed = await hashPassword(body.password);
        try {
            const result = await db.transaction(async (c) => { const workspaceId = randomUUID(), id = randomUUID(); await c.query('INSERT INTO workspaces(id,company_name) VALUES($1,$2)', [workspaceId, body.company]); await c.query('INSERT INTO users(id,workspace_id,email,password_hash) VALUES($1,$2,$3,$4)', [id, workspaceId, body.email, hashed]); const token = await issue(c, id); await audit(c, { id, workspace_id: workspaceId }, 'account.register'); return { token, user: { id, email: body.email, workspaceId, company: body.company }, expiresIn: SESSION_HOURS * 3600 }; });
            return reply.code(201).send(result);
        }
        catch (e) {
            if (e.code === '23505')
                fail(409, 'REGISTRATION_UNAVAILABLE');
            throw e;
        }
    });
    app.post('/api/auth/login', { ...authLimit, preHandler: requireDb }, async (req) => {
        const body = v.parse(v.login, req.body);
        const r = await db.query('SELECT u.*,w.company_name FROM users u JOIN workspaces w ON w.id=u.workspace_id WHERE u.email=$1', [body.email]);
        const user = r.rows[0];
        if (!await verifyPassword(body.password, user?.password_hash) || !user)
            fail(401, 'INVALID_CREDENTIALS');
        return db.transaction(async (c) => { const fresh = await c.query('SELECT id FROM users WHERE id=$1 AND password_hash=$2 FOR UPDATE', [user.id, user.password_hash]); if (!fresh.rowCount)
            fail(401, 'INVALID_CREDENTIALS'); const token = await issue(c, user.id); await audit(c, user, 'account.login'); return { token, user: profile(user), expiresIn: SESSION_HOURS * 3600 }; });
    });
    app.get('/api/auth/me', secured, async (req) => ({ user: profile(req.actor) }));
    app.post('/api/auth/logout', secured, async (req, reply) => { await db.query('DELETE FROM sessions WHERE token_hash=$1 AND user_id=$2', [req.sessionHash, req.actor.id]); return reply.code(204).send(); });
    app.post('/api/auth/password', { ...authLimit, preHandler: auth }, async (req, reply) => {
        const body = v.parse(v.changePassword, req.body);
        const r = await db.query('SELECT password_hash FROM users WHERE id=$1', [req.actor.id]);
        const old = r.rows[0]?.password_hash;
        if (!await verifyPassword(body.current, old))
            fail(401, 'INVALID_CREDENTIALS');
        const hash = await hashPassword(body.password);
        await db.transaction(async (c) => { const changed = await c.query('UPDATE users SET password_hash=$1 WHERE id=$2 AND password_hash=$3', [hash, req.actor.id, old]); if (!changed.rowCount)
            fail(409, 'CONFLICT'); await c.query('DELETE FROM sessions WHERE user_id=$1', [req.actor.id]); await audit(c, req.actor, 'account.password_changed'); });
        return reply.code(204).send();
    });
    app.get('/api/orders', secured, async (req) => ({ orders: (await db.query(`SELECT ${orderCols} FROM orders WHERE workspace_id=$1 ORDER BY number DESC LIMIT ${MAX_ORDERS}`, [req.actor.workspace_id])).rows }));
    app.post('/api/orders', secured, async (req, reply) => {
        const b = v.parse(v.createOrder, req.body), u = req.actor;
        const order = await db.transaction(async (c) => {
            await c.query('SELECT id FROM workspaces WHERE id=$1 FOR UPDATE', [u.workspace_id]);
            const count = await c.query('SELECT count(*)::int AS n FROM orders WHERE workspace_id=$1', [u.workspace_id]);
            if (count.rows[0].n >= MAX_ORDERS)
                fail(409, 'WORKSPACE_LIMIT');
            const n = await c.query('UPDATE workspaces SET next_order_number=next_order_number+1 WHERE id=$1 AND next_order_number<2147483647 RETURNING next_order_number-1 AS number', [u.workspace_id]);
            if (!n.rowCount)
                fail(409, 'WORKSPACE_LIMIT');
            const r = await c.query(`INSERT INTO orders(id,workspace_id,number,customer,phone,device,problem,price_cents) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${orderCols}`, [randomUUID(), u.workspace_id, n.rows[0].number, b.customer, b.phone, b.device, b.problem, b.priceCents]);
            await audit(c, u, 'order.create', r.rows[0].id);
            return r.rows[0];
        });
        return reply.code(201).send({ order });
    });
    async function mutate(req, kind) {
        const { id } = v.parse(v.idSchema, req.params);
        const b = v.parse({ edit: v.editOrder, status: v.changeStatus, payment: v.payment, delete: v.deletion }[kind], req.body), u = req.actor;
        return db.transaction(async (c) => {
            const r = await c.query('SELECT * FROM orders WHERE id=$1 AND workspace_id=$2 FOR UPDATE', [id, u.workspace_id]);
            const old = r.rows[0];
            if (!old)
                fail(404, 'NOT_FOUND');
            if (old.revision !== b.revision)
                fail(409, 'CONFLICT');
            if (kind === 'delete') {
                if (old.paid_cents > 0)
                    fail(409, 'PAID_ORDER');
                await c.query('DELETE FROM orders WHERE id=$1 AND workspace_id=$2', [id, u.workspace_id]);
                await audit(c, u, 'order.delete', id);
                return null;
            }
            if (kind === 'edit' && b.priceCents < old.paid_cents || kind === 'payment' && b.paidCents > old.price_cents)
                fail(409, 'INVALID_AMOUNT');
            const updates = { edit: ['customer=$3, phone=$4, device=$5, problem=$6, price_cents=$7', [b.customer, b.phone, b.device, b.problem, b.priceCents]], status: ['status=$3', [b.status]], payment: ['paid_cents=$3', [b.paidCents]] };
            const [sql, values] = updates[kind];
            const result = await c.query(`UPDATE orders SET ${sql},revision=revision+1,updated_at=now() WHERE id=$1 AND workspace_id=$2 RETURNING ${orderCols}`, [id, u.workspace_id, ...values]);
            await audit(c, u, `order.${kind}`, id);
            return result.rows[0];
        });
    }
    app.patch('/api/orders/:id', secured, async (req) => ({ order: await mutate(req, 'edit') }));
    app.patch('/api/orders/:id/status', secured, async (req) => ({ order: await mutate(req, 'status') }));
    app.patch('/api/orders/:id/payment', secured, async (req) => ({ order: await mutate(req, 'payment') }));
    app.delete('/api/orders/:id', secured, async (req, reply) => { await mutate(req, 'delete'); return reply.code(204).send(); });
    app.get('/api/settings', secured, async (req) => ({ settings: (await db.query(`SELECT ${settingCols} FROM workspaces WHERE id=$1`, [req.actor.workspace_id])).rows[0] }));
    async function writeSettings(c, id, b) { return (await c.query(`UPDATE workspaces SET company_name=$2,registration_code=$3,address=$4,phone=$5,email=$6,logo=$7 WHERE id=$1 RETURNING ${settingCols}`, [id, b.company, b.registration, b.address, b.phone, b.email, b.logo])).rows[0]; }
    app.put('/api/settings', { ...secured, bodyLimit: 800000 }, async (req) => { const b = v.parse(v.settings, req.body), u = req.actor; return db.transaction(async (c) => { const settings = await writeSettings(c, u.workspace_id, b); await audit(c, u, 'settings.update'); return { settings }; }); });
    app.get('/api/backup', secured, async (req) => db.transaction(async (c) => { await c.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY'); const settings = (await c.query(`SELECT ${settingCols} FROM workspaces WHERE id=$1`, [req.actor.workspace_id])).rows[0]; const orders = (await c.query(`SELECT ${orderCols} FROM orders WHERE workspace_id=$1 ORDER BY number`, [req.actor.workspace_id])).rows.map(({ number, customer, phone, device, problem, priceCents, paidCents, status, createdAt }) => ({ number, customer, phone, device, problem, priceCents, paidCents, status, createdAt })); return { version: 1, settings, orders }; }));
    app.post('/api/backup/import', { ...secured, bodyLimit: 6500000, config: { rateLimit: { max: 3, timeWindow: '1 minute' } } }, async (req) => {
        const b = v.parse(v.restore, req.body), u = req.actor;
        return db.transaction(async (c) => {
            await c.query('SELECT id FROM workspaces WHERE id=$1 FOR UPDATE', [u.workspace_id]);
            const r = await c.query('SELECT 1 FROM orders WHERE workspace_id=$1 LIMIT 1', [u.workspace_id]);
            if (r.rowCount)
                fail(409, 'IMPORT_REQUIRES_EMPTY_WORKSPACE');
            const imported = b.orders.map(o => ({ id: randomUUID(), ...o }));
            await c.query(`INSERT INTO orders(id,workspace_id,number,customer,phone,device,problem,price_cents,paid_cents,status,created_at)
    SELECT x.id,$1,x.number,x.customer,x.phone,x.device,x.problem,x."priceCents",x."paidCents",x.status,x."createdAt" FROM jsonb_to_recordset($2::jsonb) AS x(id uuid,number integer,customer text,phone text,device text,problem text,"priceCents" integer,"paidCents" integer,status text,"createdAt" timestamptz)`, [u.workspace_id, JSON.stringify(imported)]);
            await writeSettings(c, u.workspace_id, b.settings);
            await c.query('UPDATE workspaces SET next_order_number=GREATEST(next_order_number,$2) WHERE id=$1', [u.workspace_id, Math.max(0, ...b.orders.map(o => o.number)) + 1]);
            await audit(c, u, 'backup.import');
            return { imported: b.orders.length };
        });
    });
}
