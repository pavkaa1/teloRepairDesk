import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
// Run only with an explicitly designated disposable, migrated PostgreSQL test DB.
// This test creates accounts and orders and does not erase the database afterwards.
test('PostgreSQL: tenant isolation, optimistic revisions, paid order protection, session revocation and backup', { skip: !process.env.TEST_DATABASE_URL }, async (t) => {
    const { buildApp } = await import('../src/app.js');
    const { readConfig } = await import('../src/config.js');
    const app = await buildApp(readConfig({ DATABASE_URL: process.env.TEST_DATABASE_URL, DB_TLS: process.env.TEST_DB_TLS || 'disable', DB_CA_PEM: process.env.TEST_DB_CA_PEM, ALLOW_REGISTRATION: 'true' }));
    t.after(() => app.close());
    assert.equal((await app.inject('/api/ready')).statusCode, 200);
    const request = (method, url, token, payload) => app.inject({ method, url, headers: token ? { authorization: `Bearer ${token}` } : {}, payload });
    const pass = 'Integration-test-password-2026';
    async function create() { const email = `${randomUUID()}@example.invalid`; const r = await request('POST', '/api/auth/register', null, { email, password: pass, company: 'Integration test' }); assert.equal(r.statusCode, 201); return { ...r.json(), email }; }
    const a = await create(), b = await create();
    const body = { customer: 'Test', phone: '', device: 'Test device', problem: '', priceCents: 10000 };
    let r = await request('POST', '/api/orders', a.token, body);
    assert.equal(r.statusCode, 201);
    let o = r.json().order;
    r = await request('GET', '/api/orders', b.token);
    assert.deepEqual(r.json().orders, []);
    r = await request('PATCH', `/api/orders/${o.id}/status`, b.token, { status: 'completed', revision: o.revision });
    assert.equal(r.statusCode, 404);
    r = await request('PATCH', `/api/orders/${o.id}/payment`, a.token, { paidCents: 5000, revision: o.revision });
    assert.equal(r.statusCode, 200);
    const paid = r.json().order;
    assert.equal((await request('PATCH', `/api/orders/${o.id}/status`, a.token, { status: 'completed', revision: o.revision })).statusCode, 409);
    assert.equal((await request('PATCH', `/api/orders/${o.id}`, a.token, { ...body, priceCents: 4999, revision: paid.revision })).statusCode, 409);
    assert.equal((await request('DELETE', `/api/orders/${o.id}`, a.token, { revision: paid.revision })).statusCode, 409);
    r = await request('GET', '/api/backup', a.token);
    assert.equal(r.statusCode, 200);
    const backup = r.json();
    assert.equal(backup.orders.length, 1);
    assert.equal((await request('POST', '/api/backup/import', a.token, backup)).statusCode, 409);
    assert.equal((await request('POST', '/api/backup/import', b.token, backup)).statusCode, 200);
    r = await request('GET', '/api/orders', b.token);
    assert.equal(r.json().orders[0].paidCents, 5000);
    assert.notEqual(r.json().orders[0].id, o.id);
    assert.equal((await request('POST', '/api/auth/password', a.token, { current: pass, password: 'Changed-test-password-2026' })).statusCode, 204);
    assert.equal((await request('GET', '/api/orders', a.token)).statusCode, 401);
    assert.equal((await request('POST', '/api/auth/login', null, { email: a.email, password: pass })).statusCode, 401);
    r = await request('POST', '/api/auth/login', null, { email: a.email, password: 'Changed-test-password-2026' });
    assert.equal(r.statusCode, 200);
    const token = r.json().token;
    assert.equal((await request('POST', '/api/auth/logout', token)).statusCode, 204);
    assert.equal((await request('GET', '/api/orders', token)).statusCode, 401);
});
