export function cents(value) { const s = String(value).trim(); if (!/^\d{1,7}(?:[.,]\d{1,2})?$/.test(s))
    return null; const [whole, fraction = ''] = s.replace(',', '.').split('.'); const n = Number(whole) * 100 + Number(fraction.padEnd(2, '0')); return n <= 100000000 ? n : null; }
export function statistics(orders) { return orders.reduce((a, o) => { a.total++; a[o.status]++; a.received += o.paidCents; a.remaining += o.priceCents - o.paidCents; if (o.status === 'completed')
    a.completedValue += o.priceCents; return a; }, { total: 0, pending: 0, in_progress: 0, completed: 0, received: 0, remaining: 0, completedValue: 0 }); }
export function paymentStatus(o) { return o.paidCents === o.priceCents ? 'paid' : o.paidCents === 0 ? 'unpaid' : 'partial'; }
export function customerGroups(orders) { const groups = new Map(); for (const o of orders) {
    const key = JSON.stringify([o.customer.trim().toLowerCase(), o.phone.trim()]);
    if (!groups.has(key))
        groups.set(key, { name: o.customer, phone: o.phone, orders: [] });
    groups.get(key).orders.push(o);
} return [...groups.values()]; }
