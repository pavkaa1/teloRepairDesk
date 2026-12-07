export function readConfig(env = process.env) {
    const production = env.NODE_ENV === 'production';
    const port = Number(env.PORT || 3001);
    if (!Number.isInteger(port) || port < 1 || port > 65535)
        throw new Error('Invalid PORT');
    const origins = (env.CORS_ORIGINS || '').split(',').map(x => x.trim()).filter(Boolean);
    for (const origin of origins) {
        const u = new URL(origin);
        if (u.username || u.password || u.search || u.hash || u.pathname !== '/' && u.pathname !== '' || !['https:', 'http:', 'capacitor:'].includes(u.protocol) || origin !== `${u.protocol}//${u.host}`)
            throw new Error('Invalid CORS_ORIGINS entry');
        if (production && (u.protocol === 'http:' || u.protocol === 'capacitor:' && u.host !== 'localhost'))
            throw new Error('Insecure production origin');
    }
    if (env.DATABASE_URL) {
        const u = new URL(env.DATABASE_URL);
        if (!['postgres:', 'postgresql:'].includes(u.protocol))
            throw new Error('Invalid database URL protocol');
        // pg connection URL SSL options can override explicit TLS configuration.
        for (const k of ['ssl', 'sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'uselibpqcompat'])
            if (u.searchParams.has(k))
                throw new Error('Configure DB TLS via DB_TLS, not URL parameters');
        if (production && env.DB_TLS !== 'require')
            throw new Error('Production requires DB_TLS=require');
    }
    if (env.DB_TLS && !['require', 'disable'].includes(env.DB_TLS))
        throw new Error('Invalid DB_TLS');
    return { production, port, host: env.HOST || '127.0.0.1', origins, databaseUrl: env.DATABASE_URL || '', tls: env.DB_TLS === 'require', ca: env.DB_CA_PEM || undefined, registration: env.ALLOW_REGISTRATION === 'true', trustProxy: env.TRUST_PROXY_CIDRS?.split(',').map(x => x.trim()).filter(Boolean) || false };
}
