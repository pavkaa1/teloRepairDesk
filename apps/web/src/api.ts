import { Capacitor } from '@capacitor/core';
const raw = (import.meta.env.VITE_API_BASE_URL || '').trim();
function baseUrl() { if (!raw) {
    if (Capacitor.isNativePlatform())
        throw new ApiError('API_NOT_CONFIGURED', 0);
    return '/api';
} let u: URL; try {
    u = new URL(raw);
}
catch {
    throw new ApiError('API_NOT_CONFIGURED', 0);
} if (u.username || u.password || u.search || u.hash || u.pathname !== '/' || u.protocol !== 'https:')
    throw new ApiError('API_NOT_CONFIGURED', 0); return u.origin + '/api'; }
export class ApiError extends Error {
    constructor(public code: string, public status: number) { super(code); }
}
export async function api<T>(path: string, token?: string, method = 'GET', body?: unknown): Promise<T> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
        const response = await fetch(baseUrl() + path, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: body === undefined ? undefined : JSON.stringify(body), credentials: 'omit', cache: 'no-store', redirect: 'error', signal: controller.signal });
        if (response.status === 204)
            return undefined as T;
        const data = await response.json().catch(() => null);
        if (!response.ok)
            throw new ApiError(typeof data?.error === 'string' ? data.error : 'SERVICE_UNAVAILABLE', response.status);
        if (!data)
            throw new ApiError('SERVICE_UNAVAILABLE', response.status);
        return data as T;
    }
    catch (e) {
        if (e instanceof ApiError)
            throw e;
        throw new ApiError('NETWORK_ERROR', 0);
    }
    finally {
        clearTimeout(timeout);
    }
}
export async function readiness() { try {
    return await api<{
        status: string;
        registrationEnabled: boolean;
    }>('/ready');
}
catch (e) {
    if (e instanceof ApiError && e.status === 503)
        return { status: 'database_unavailable', registrationEnabled: false };
    throw e;
} }
