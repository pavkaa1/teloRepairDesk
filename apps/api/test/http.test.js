import test from 'node:test';
import assert from 'node:assert/strict';
import { buildApp } from '../src/app.js';
import { readConfig } from '../src/config.js';
test('no database: health stays up, readiness/auth/data fail closed', async (t) => { const app = await buildApp(readConfig({})); t.after(() => app.close()); assert.equal((await app.inject('/api/health')).statusCode, 200); assert.equal((await app.inject('/api/ready')).statusCode, 503); for (const [method, url, payload] of [['GET', '/api/orders'], ['GET', '/api/settings'], ['POST', '/api/auth/login', { email: 'test@example.com', password: 'example' }], ['POST', '/api/auth/register', { email: 'test@example.com', password: 'example-password', company: 'Test' }]]) {
    const r = await app.inject({ method, url, payload });
    assert.equal(r.statusCode, 503);
    assert.equal(r.json().error, 'DATABASE_UNAVAILABLE');
    assert.equal(r.headers['cache-control'], 'no-store');
} });
test('unapproved browser origins do not get CORS access', async (t) => { const app = await buildApp(readConfig({ CORS_ORIGINS: 'https://localhost' })); t.after(() => app.close()); const ok = await app.inject({ url: '/api/health', headers: { origin: 'https://localhost' } }); assert.equal(ok.headers['access-control-allow-origin'], 'https://localhost'); const bad = await app.inject({ url: '/api/health', headers: { origin: 'https://example.invalid' } }); assert.equal(bad.headers['access-control-allow-origin'], undefined); });
