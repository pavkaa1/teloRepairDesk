import { randomBytes, scrypt as scryptCallback, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
const scrypt = promisify(scryptCallback);
const params = { N: 131072, r: 8, p: 1, maxmem: 192 * 1024 * 1024 };
let active = 0;
export class BusyError extends Error {
}
async function derive(password, salt) {
    if (active >= 2)
        throw new BusyError('Password processing capacity reached');
    active++;
    try {
        return await scrypt(password, salt, 64, params);
    }
    finally {
        active--;
    }
}
export async function hashPassword(password) { const salt = randomBytes(32); const key = await derive(password, salt); return `scrypt-v1:${salt.toString('hex')}:${key.toString('hex')}`; }
export async function verifyPassword(password, encoded) {
    const m = /^scrypt-v1:([a-f0-9]{64}):([a-f0-9]{128})$/.exec(encoded || '');
    // Unknown accounts still incur the same KDF cost.
    const salt = m ? Buffer.from(m[1], 'hex') : Buffer.alloc(32);
    const actual = await derive(password, salt);
    return !!m && timingSafeEqual(actual, Buffer.from(m[2], 'hex'));
}
export const makeToken = () => randomBytes(32).toString('base64url');
export const tokenHash = token => createHash('sha256').update(token).digest('hex');
export function parseBearer(header) { return /^Bearer ([A-Za-z0-9_-]{43})$/.exec(header || '')?.[1] || null; }
