import test from 'node:test';
import assert from 'node:assert/strict';
import { cents, statistics, paymentStatus, customerGroups } from '../src/domain.js';
test('money input uses integer cents and rejects malformed values', () => { assert.equal(cents('1,09'), 109); assert.equal(cents('0.01'), 1); for (const s of ['', '-1', '1e3', '1.001', '1000001', 'NaN'])
    assert.equal(cents(s), null); });
test('dashboard derives correct totals and payment states', () => { const a = { status: 'completed', priceCents: 15000, paidCents: 10000 }, b = { status: 'pending', priceCents: 5000, paidCents: 0 }; assert.deepEqual(statistics([a, b]), { total: 2, pending: 1, in_progress: 0, completed: 1, received: 10000, remaining: 10000, completedValue: 15000 }); assert.equal(paymentStatus(a), 'partial'); assert.equal(paymentStatus(b), 'unpaid'); assert.equal(paymentStatus({ ...a, paidCents: 15000 }), 'paid'); });
test('customers grouped by normalized name and phone', () => { assert.equal(customerGroups([{ customer: ' Test ', phone: '1' }, { customer: 'test', phone: '1' }, { customer: 'test', phone: '2' }]).length, 2); });
