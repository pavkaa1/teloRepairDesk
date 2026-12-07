import { z } from 'zod';
import { fail } from './errors.js';
export const parse = (schema, value) => { const r = schema.safeParse(value); if (!r.success)
    fail(400, 'INVALID_INPUT'); return r.data; };
const str = (max) => z.string().trim().max(max).refine(v => !v.includes('\0'));
const required = max => z.string().trim().min(1).max(max).refine(v => !v.includes('\0'));
const email = z.string().trim().max(254).email().transform(v => v.toLowerCase());
const password = z.string().min(12).max(128).refine(v => Buffer.byteLength(v, 'utf8') <= 512);
export const register = z.object({ email, password, company: required(120) }).strict();
export const login = z.object({ email, password: z.string().min(1).max(128) }).strict();
export const changePassword = z.object({ current: z.string().min(1).max(128), password }).strict();
export const idSchema = z.object({ id: z.string().uuid() }).strict();
export const cents = z.number().int().min(0).max(100000000);
export const status = z.enum(['pending', 'in_progress', 'completed']);
const orderFields = { customer: required(120), phone: str(64), device: required(160), problem: str(2000), priceCents: cents };
export const createOrder = z.object(orderFields).strict();
const revision = z.number().int().positive().max(2147483646);
export const editOrder = z.object({ ...orderFields, revision }).strict();
export const changeStatus = z.object({ status, revision }).strict();
export const payment = z.object({ paidCents: cents, revision }).strict();
export const deletion = z.object({ revision }).strict();
const logo = z.string().max(700000).refine(v => {
    if (v === '')
        return true;
    const m = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/.exec(v);
    if (!m)
        return false;
    const b = Buffer.from(m[2], 'base64');
    if (b.length > 500000 || b.toString('base64') !== m[2])
        return false;
    return m[1] === 'png' ? b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')) : b.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'));
});
export const settings = z.object({ company: required(120), registration: str(64), address: str(300), phone: str(64), email: z.union([email, z.literal('')]), logo }).strict();
export const restore = z.object({ version: z.literal(1), settings, orders: z.array(z.object({ ...orderFields, number: z.number().int().min(1).max(2147483645), paidCents: cents, status, createdAt: z.string().datetime({ offset: true }) }).strict().refine(o => o.paidCents <= o.priceCents)).max(500) }).strict().refine(x => new Set(x.orders.map(o => o.number)).size === x.orders.length);
