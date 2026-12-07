import Fastify from 'fastify';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { readConfig } from './config.js';
import { createDatabase } from './db.js';
import { registerRoutes } from './routes.js';
import { ApiError } from './errors.js';
import { BusyError } from './crypto.js';
export async function buildApp(config = readConfig(), db = createDatabase(config)) {
    const app = Fastify({ logger: false, bodyLimit: 32768, requestTimeout: 15000, connectionTimeout: 20000, trustProxy: config.trustProxy });
    app.decorateRequest('actor', null);
    app.decorateRequest('sessionHash', null);
    await app.register(helmet, { contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"], baseUri: ["'none'"] } }, strictTransportSecurity: config.production });
    await app.register(cors, { origin: (origin, cb) => cb(null, !!origin && config.origins.includes(origin)), credentials: false, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'], allowedHeaders: ['Content-Type', 'Authorization'], maxAge: 600 });
    await app.register(rateLimit, { global: true, max: 120, timeWindow: '1 minute', skipOnError: false });
    app.addHook('onRequest', async (_, reply) => { reply.header('Cache-Control', 'no-store'); });
    app.setErrorHandler((err, req, reply) => {
        if (err instanceof ApiError)
            return reply.code(err.statusCode).send({ error: err.code });
        if (err instanceof BusyError)
            return reply.code(429).send({ error: 'TRY_AGAIN' });
        if (err.statusCode === 429)
            return reply.code(429).send({ error: 'RATE_LIMITED' });
        if ([400, 413, 415].includes(err.statusCode))
            return reply.code(err.statusCode).send({ error: 'INVALID_INPUT' });
        if (['ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'ENOTFOUND', 'EAI_AGAIN', '57P01', '57P03', '42P01', '3D000', '28P01', '53300', '57014', '08006', '08001'].includes(err.code) || /timeout|connection terminated/i.test(err.message || ''))
            return reply.code(503).send({ error: 'DATABASE_UNAVAILABLE' });
        console.error(JSON.stringify({ event: 'request_failed', requestId: req.id, code: 'INTERNAL_ERROR' }));
        return reply.code(500).send({ error: 'INTERNAL_ERROR' });
    });
    app.setNotFoundHandler((_, reply) => reply.code(404).send({ error: 'NOT_FOUND' }));
    registerRoutes(app, db, config);
    app.addHook('onClose', async () => { await db.close(); });
    return app;
}
