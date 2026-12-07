export type Status = 'pending' | 'in_progress' | 'completed';
export type Order = {
    id: string;
    number: number;
    customer: string;
    phone: string;
    device: string;
    problem: string;
    priceCents: number;
    paidCents: number;
    status: Status;
    revision: number;
    createdAt: string;
    updatedAt: string;
};
export type OrderInput = Pick<Order, 'customer' | 'phone' | 'device' | 'problem' | 'priceCents'>;
export type Settings = {
    company: string;
    registration: string;
    address: string;
    phone: string;
    email: string;
    logo: string;
};
export type User = {
    id: string;
    email: string;
    workspaceId: string;
    company: string;
};
export type Session = {
    token: string;
    user: User;
    expiresIn: number;
};
export type Page = 'dashboard' | 'orders' | 'customers' | 'invoices' | 'payments' | 'backup' | 'settings' | 'security';
export const emptySettings: Settings = { company: 'RepairDesk', registration: '', address: '', phone: '', email: '', logo: '' };
