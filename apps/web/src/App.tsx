import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Activity, Archive, ArrowRight, CheckCircle2, ChevronDown, ClipboardList, CloudOff, FileText, LayoutDashboard, LogIn, LogOut, Menu, Plus, RefreshCw, Search, Settings2, ShieldCheck, Users, Wallet, Wrench } from 'lucide-react';
import { Capacitor } from '@capacitor/core';
import { exportFile, receiptPdf } from './export';
import { api, ApiError, readiness } from './api';
import { type Lang, translate, statusLabel, paymentLabel, formatMoney } from './i18n';
import { type Order, type OrderInput, type Settings, type Session, type Page, type Status, emptySettings } from './types';
import { cents, statistics, paymentStatus, customerGroups } from './domain.js';
import { Badge, Button, Card, Empty, Field, Modal } from './ui';
const nav = [{ id: 'dashboard', icon: LayoutDashboard }, { id: 'orders', icon: ClipboardList }, { id: 'customers', icon: Users }, { id: 'invoices', icon: FileText }, { id: 'payments', icon: Wallet }, { id: 'backup', icon: Archive }, { id: 'settings', icon: Settings2 }, { id: 'security', icon: ShieldCheck }] as const;
type Dialog = {
    kind: 'login' | 'register' | 'order' | 'payment' | 'receipt' | 'delete' | 'import';
    order?: Order;
    file?: File;
};
type T = (s: string) => string;
const statuses: Status[] = ['pending', 'in_progress', 'completed'];
const errorKey = (e: unknown) => e instanceof ApiError ? e.code : 'INTERNAL_ERROR';
const numberLabel = (n: number) => `#${String(n).padStart(4, '0')}`;
function OrderBadge({ order, t }: {
    order: Order;
    t: T;
}) { return <Badge tone={order.status === 'completed' ? 'green' : order.status === 'in_progress' ? 'amber' : 'neutral'}>{t(statusLabel[order.status])}</Badge>; }
function PayBadge({ order, t }: {
    order: Order;
    t: T;
}) { const p = paymentStatus(order); return <Badge tone={p === 'paid' ? 'green' : p === 'partial' ? 'amber' : 'neutral'}>{t(paymentLabel[p])}</Badge>; }
function Metric({ label, value, icon, detail }: {
    label: string;
    value: string | number;
    icon: ReactNode;
    detail?: string;
}) { return <Card><div className="flex justify-between gap-2 items-center text-sm text-slate-600"><span>{label}</span><span className="text-brand-600">{icon}</span></div><div className="mt-3 text-2xl sm:text-3xl font-semibold tracking-tight break-words tabular-nums">{value}</div>{detail && <div className="mt-2 text-xs text-slate-500">{detail}</div>}</Card>; }
function OrderList({ orders, t, money, actions, empty }: {
    orders: Order[];
    t: T;
    money: (n: number) => string;
    actions?: (o: Order) => ReactNode;
    empty: ReactNode;
}) { if (!orders.length)
    return <Card>{empty}</Card>; return <div className="rounded-xl border border-slate-200 bg-white overflow-hidden shadow-sm"><div className="hidden lg:block overflow-x-auto"><table className="w-full text-sm"><thead className="bg-slate-50 text-slate-600"><tr>{['Order', 'Device', 'Customer', 'Price', 'Status', ...(actions ? ['Actions'] : [])].map(k => <th key={k} scope="col" className="table-cell font-medium">{t(k)}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{orders.map(o => <tr key={o.id}><td className="table-cell text-slate-500 tabular-nums">{numberLabel(o.number)}</td><td className="table-cell"><div className="font-medium break-words max-w-64">{o.device}</div><div className="text-xs text-slate-500 mt-1 break-words max-w-64 whitespace-pre-wrap">{o.problem}</div></td><td className="table-cell break-words max-w-48">{o.customer}<div className="text-xs text-slate-500 mt-1">{o.phone}</div></td><td className="table-cell whitespace-nowrap font-medium tabular-nums">{money(o.priceCents)}</td><td className="table-cell"><OrderBadge order={o} t={t}/></td>{actions && <td className="table-cell"><div className="flex flex-wrap gap-1">{actions(o)}</div></td>}</tr>)}</tbody></table></div><div className="lg:hidden divide-y divide-slate-100">{orders.map(o => <article key={o.id} className="p-4"><div className="flex justify-between gap-2 items-start"><div className="min-w-0"><div className="text-xs text-slate-500">{numberLabel(o.number)}</div><h3 className="font-semibold mt-1 break-words">{o.device}</h3></div><OrderBadge order={o} t={t}/></div><p className="mt-2 text-sm text-slate-600 break-words">{o.customer} · {o.phone}</p><p className="text-sm mt-1 break-words whitespace-pre-wrap">{o.problem}</p><div className="mt-3 font-semibold tabular-nums">{money(o.priceCents)}</div>{actions && <div className="flex flex-wrap gap-2 mt-3">{actions(o)}</div>}</article>)}</div></div>; }
function OrderForm({ order, t, disabled, busy, submit }: {
    order?: Order;
    t: T;
    disabled: boolean;
    busy: boolean;
    submit: (v: OrderInput) => Promise<void>;
}) { const [amount, setAmount] = useState(order ? (order.priceCents / 100).toFixed(2) : '0'); const [problem, setProblem] = useState(order?.problem || ''); const [error, setError] = useState(''); return <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const priceCents = cents(amount); if (priceCents === null || priceCents < (order?.paidCents || 0)) {
    setError(t('Invalid amount'));
    return;
} setError(''); await submit({ customer: String(f.get('customer')).trim(), phone: String(f.get('phone')).trim(), device: String(f.get('device')).trim(), problem, priceCents }); }}><Field label={t('Customer')}><input name="customer" required maxLength={120} defaultValue={order?.customer}/></Field><Field label={t('Phone')}><input name="phone" type="tel" maxLength={64} defaultValue={order?.phone}/></Field><Field label={t('Device')}><input name="device" required maxLength={160} defaultValue={order?.device}/></Field><Field label={t('Problem')}><textarea maxLength={2000} value={problem} onChange={e => setProblem(e.target.value)}/></Field><Field label={`${t('Price')} (€)`}><input inputMode="decimal" required value={amount} onChange={e => setAmount(e.target.value)}/></Field>{error && <p role="alert" className="text-red-700 text-sm">{error}</p>}{disabled && <p className="text-sm text-slate-600">{t('Sign in to save changes.')}</p>}<Button type="submit" disabled={disabled || busy}>{t(busy ? 'Working…' : 'Save')}</Button></form>; }
function CompanyForm({ settings, t, disabled, busy, save }: {
    settings: Settings;
    t: T;
    disabled: boolean;
    busy: boolean;
    save: (s: Settings) => Promise<void>;
}) { const [form, setForm] = useState(settings); const [error, setError] = useState(''); const [reading, setReading] = useState(false); const fields = [['company', 'Company', 120], ['registration', 'Registration code', 64], ['address', 'Address', 300], ['phone', 'Phone', 64], ['email', 'Email', 254]] as const; return <form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); await save(form); }}>{fields.map(([key, label, max]) => <Field key={key} label={t(label)}><input required={key === 'company'} type={key === 'email' ? 'email' : key === 'phone' ? 'tel' : 'text'} maxLength={max} value={form[key]} onChange={e => setForm(f => ({ ...f, [key]: e.target.value }))}/></Field>)}<Field label={t('Company logo')}><input type="file" accept="image/png,image/jpeg" onChange={async (e) => { const file = e.target.files?.[0]; if (!file)
    return; setError(''); if (file.size > 500000 || !['image/png', 'image/jpeg'].includes(file.type)) {
    setError(t('Invalid file'));
    return;
} setReading(true); try {
    const data = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = reject; reader.readAsDataURL(file); });
    setForm(f => ({ ...f, logo: data }));
}
catch {
    setError(t('Invalid file'));
}
finally {
    setReading(false);
} }}/></Field><p className="text-xs text-slate-500">{t('PNG or JPEG, max 500 KB.')}</p>{form.logo && <div className="flex items-center gap-3"><img src={form.logo} alt={t('Company logo')} className="max-h-20 max-w-40 object-contain"/><Button type="button" variant="secondary" onClick={() => setForm(f => ({ ...f, logo: '' }))}>{t('Remove logo')}</Button></div>}{error && <p role="alert" className="text-red-700">{error}</p>}<Button type="submit" disabled={disabled || busy || reading}>{t(busy ? 'Working…' : 'Save')}</Button></form>; }
export function App() {
    const [theme, setTheme] = useState<'light' | 'dark'>('light');
    useEffect(() => { document.documentElement.dataset.theme = theme; return () => { delete document.documentElement.dataset.theme; }; }, [theme]);
    const [lang, setLang] = useState<Lang>('et'), [page, setPage] = useState<Page>('dashboard'), [session, setSession] = useState<Session | null>(null), [orders, setOrders] = useState<Order[]>([]), [settings, setSettings] = useState<Settings>(emptySettings), [connection, setConnection] = useState<'checking' | 'ready' | 'database' | 'offline'>('checking'), [registration, setRegistration] = useState(false), [dialog, setDialog] = useState<Dialog | null>(null), [busy, setBusy] = useState(false), [notice, setNotice] = useState<{
        key: string;
        error: boolean;
    } | null>(null), [query, setQuery] = useState(''), [filter, setFilter] = useState('all'), [menu, setMenu] = useState(false), [loading, setLoading] = useState(false);
    const tokenRef = useRef<string | null>(null), busyRef = useRef(false), requestVersion = useRef(0);
    const t: T = k => translate(lang, k);
    const money = (n: number) => formatMoney(n, lang);
    const active = !!session;
    const writable = active && connection === 'ready' && !loading;
    useEffect(() => { document.documentElement.lang = lang; }, [lang]);
    const clearSession = useCallback(() => { tokenRef.current = null; requestVersion.current++; setSession(null); setOrders([]); setSettings(emptySettings); setDialog(null); setLoading(false); setPage('dashboard'); setQuery(''); setFilter('all'); }, []);
    const check = useCallback(async () => { setConnection('checking'); try {
        const r = await readiness();
        setConnection(r.status === 'ready' ? 'ready' : 'database');
        setRegistration(r.registrationEnabled);
    }
    catch {
        setConnection('offline');
        setRegistration(false);
    } }, []);
    useEffect(() => { void check(); }, [check]);
    const refresh = useCallback(async (token: string) => { const version = ++requestVersion.current; setLoading(true); try {
        const [a, b] = await Promise.all([api<{
                orders: Order[];
            }>('/orders', token), api<{
                settings: Settings;
            }>('/settings', token)]);
        if (tokenRef.current === token && version === requestVersion.current) {
            setOrders(a.orders);
            setSettings(b.settings);
            setConnection('ready');
        }
    }
    catch (e) {
        if (tokenRef.current === token && version === requestVersion.current) {
            if (e instanceof ApiError && e.status === 401)
                clearSession();
            setNotice({ key: errorKey(e), error: true });
            if (e instanceof ApiError && e.status === 503)
                setConnection('database');
            else if (e instanceof ApiError && e.status === 0)
                setConnection('offline');
        }
    }
    finally {
        if (tokenRef.current === token && version === requestVersion.current)
            setLoading(false);
    } }, [clearSession]);
    useEffect(() => { if (!session)
        return; void refresh(session.token); const timer = setTimeout(() => { if (tokenRef.current === session.token) {
        clearSession();
        setNotice({ key: 'Session expired', error: true });
    } }, session.expiresIn * 1000); return () => clearTimeout(timer); }, [session, refresh, clearSession]);
    function go(p: Page) { setPage(p); setMenu(false); setQuery(''); setFilter('all'); setNotice(null); setDialog(null); }
    async function run(fn: () => Promise<void>) { if (busyRef.current)
        return; busyRef.current = true; setBusy(true); setNotice(null); try {
        await fn();
    }
    catch (e) {
        if (e instanceof ApiError && e.code === 'UNAUTHENTICATED')
            clearSession();
        if (e instanceof ApiError && e.status === 503)
            setConnection('database');
        setNotice({ key: errorKey(e), error: true });
    }
    finally {
        busyRef.current = false;
        setBusy(false);
    } }
    function token() { if (!tokenRef.current)
        throw new ApiError('UNAUTHENTICATED', 401); return tokenRef.current; }
    async function change(path: string, method: string, body?: unknown) { await run(async () => { const current = token(); await api(path, current, method, body); if (tokenRef.current !== current)
        return; setDialog(null); setNotice({ key: 'Saved', error: false }); await refresh(current); }); }
    async function signOut() { await run(async () => { const current = token(); try {
        await api('/auth/logout', current, 'POST');
    }
    finally {
        clearSession();
    } }); }
    async function auth(e: FormEvent<HTMLFormElement>, register: boolean) { e.preventDefault(); const f = new FormData(e.currentTarget); await run(async () => { const s = await api<Session>(register ? '/auth/register' : '/auth/login', undefined, 'POST', { email: String(f.get('email')), password: String(f.get('password')), ...(register ? { company: String(f.get('company')) } : {}) }); tokenRef.current = s.token; setSession(s); setDialog(null); setPage('dashboard'); }); }
    const stats = statistics(orders);
    const filtered = orders.filter(o => (filter === 'all' || o.status === filter) && [o.number, o.customer, o.phone, o.device, o.problem, t(statusLabel[o.status])].join(' ').toLowerCase().includes(query.toLowerCase()));
    const newButton = <Button onClick={() => setDialog({ kind: 'order' })}><Plus size={17}/>{t('New order')}</Button>;
    const empty = <Empty title={t(query ? 'No matches' : 'No orders yet')} description={!active ? t('Add your first order after signing in.') : undefined} action={!query ? newButton : undefined}/>;
    const actionButtons = (o: Order) => <><Button variant="secondary" disabled={busy || !writable} onClick={() => setDialog({ kind: 'order', order: o })}>{t('Edit')}</Button><Button variant="secondary" disabled={busy || !writable} onClick={() => void change(`/orders/${o.id}/status`, 'PATCH', { status: o.status === 'completed' ? 'in_progress' : 'completed', revision: o.revision })}>{t(o.status === 'completed' ? 'Reopen' : 'Complete')}</Button>{o.status === 'pending' && <Button variant="secondary" disabled={busy || !writable} onClick={() => void change(`/orders/${o.id}/status`, 'PATCH', { status: 'in_progress', revision: o.revision })}>{t('Start repair')}</Button>}<Button variant="danger" disabled={busy || !writable || o.paidCents > 0} onClick={() => setDialog({ kind: 'delete', order: o })}>{t('Delete')}</Button></>;
    function exportBackup() { void run(async () => { const current = token(); const data = await api('/backup', current); if (tokenRef.current !== current)
        return; await exportFile(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `RepairDesk-${new Date().toISOString().slice(0, 10)}.json`); }); }
    function downloadReceipt(o: Order) { void run(async () => { const current = token(); const blob = await receiptPdf(o, settings, lang); if (tokenRef.current !== current)
        return; await exportFile(blob, `RepairDesk-${String(o.number).padStart(4, '0')}.pdf`); }); }
    const close = () => { if (!busy)
        setDialog(null); };
    return <><div id="app-shell" className="min-h-dvh"><a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-3">{t('Skip to content')}</a><aside className="hidden md:flex md:fixed md:inset-y-0 md:left-0 md:w-60 app-sidebar flex-col p-5 safe-top safe-bottom"><div className="flex items-center gap-3 py-5"><div className="size-10 rounded-xl bg-brand-600 text-white grid place-items-center"><Wrench size={21}/></div><div><div className="font-semibold tracking-tight text-lg">RepairDesk</div><div className="text-xs text-slate-400">{t('Repair management')}</div></div></div><div className="my-5 rounded-lg border border-white/10 p-3"><div className="text-xs text-slate-400">{t('Workspace')}</div><div className="mt-1 truncate font-medium">{active ? settings.company : t('Preview mode')}</div></div><nav aria-label={t('Workspace')} className="space-y-1">{nav.map(({ id, icon: Icon }, i) => <div key={id}>{(i === 0 || i === 5) && <div className="text-[11px] uppercase tracking-wider text-slate-400 px-3 mb-2 mt-4">{t(i === 0 ? 'Operations' : 'Administration')}</div>}<button aria-current={page === id ? 'page' : undefined} className={`nav-item ${page === id ? 'nav-active' : ''}`} onClick={() => go(id)}><Icon size={18}/>{t(id)}</button></div>)}</nav><div className="mt-auto pt-5 text-xs text-slate-400">RepairDesk · 0.1.0</div></aside>
 <div className="md:ml-60"><header className="safe-top sticky top-0 z-10 bg-white border-b border-slate-200"><div className="flex items-center gap-3 min-h-16 px-4 sm:px-7"><button className="md:hidden btn btn-ghost" aria-label={t('Open menu')} aria-expanded={menu} onClick={() => setMenu(!menu)}><Menu size={23}/></button><div className="md:hidden text-sm font-bold text-ink">RepairDesk</div><div className="hidden md:flex items-center gap-2 text-sm text-slate-500">{t('Workspace')} <ChevronDown size={14}/> <span className="text-slate-900 font-medium">{t(page)}</span></div><div className="ml-auto flex items-center gap-2"><label className="sr-only" htmlFor="language">{t('Language')}</label><select id="language" className="!w-auto !py-2" value={lang} onChange={e => setLang(e.target.value as Lang)}><option value="et">ET</option><option value="en">EN</option><option value="ru">RU</option></select>{active ? <Button variant="ghost" disabled={busy} onClick={() => void signOut()}><LogOut size={17}/><span className="hidden sm:inline">{t('Sign out')}</span><span className="sr-only sm:hidden">{t('Sign out')}</span></Button> : <Button onClick={() => setDialog({ kind: 'login' })}><LogIn size={17}/>{t('Sign in')}</Button>}</div></div>{menu && <nav aria-label={t('Workspace')} className="md:hidden grid grid-cols-2 sm:grid-cols-4 gap-1 p-3 border-t border-slate-200">{nav.map(({ id, icon: Icon }) => <button key={id} aria-current={page === id ? 'page' : undefined} onClick={() => go(id)} className={`btn justify-start ${page === id ? 'bg-brand-50 text-brand-700' : 'text-slate-700'}`}><Icon size={17}/>{t(id)}</button>)}</nav>}</header>
 <main id="main" className="max-w-[1500px] mx-auto px-4 sm:px-7 py-6 sm:py-8 pb-20 safe-bottom"><div className="flex flex-wrap justify-between items-start gap-4 mb-6"><div><div className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-2">{t('Repair management')}</div><h1 className="text-3xl font-semibold tracking-tight text-ink">{t(page === 'dashboard' ? 'Repair overview' : page)}</h1>{page === 'dashboard' && <p className="text-sm text-slate-600 mt-2">{t('Track repairs, customers and payments in one workspace.')}</p>}</div>{(page === 'orders' || page === 'dashboard') && newButton}</div>
 <div className="flex flex-wrap items-center justify-between gap-3 mb-6 rounded-xl border border-slate-200 bg-white px-4 py-3"><div className="flex items-start gap-3"><span className={connection === 'ready' ? 'text-emerald-700' : 'text-slate-500'}>{connection === 'ready' ? <CheckCircle2 size={20}/> : <CloudOff size={20}/>}</span><div><div className="text-sm font-semibold">{t(connection === 'ready' ? 'Database ready' : connection === 'checking' ? 'Checking connection…' : connection === 'database' ? 'Database not connected' : 'API unavailable')}</div>{!active && <p className="text-xs text-slate-600 mt-1 max-w-2xl">{t('No data is read or saved in preview. Connect the API database to enable accounts and writes.')}</p>}</div></div><Button variant="ghost" disabled={busy || loading || connection === 'checking'} onClick={() => { void check(); if (tokenRef.current)
        void refresh(tokenRef.current); }}><RefreshCw size={16}/>{t('Refresh')}</Button></div>
 {notice && <p role={notice.error ? 'alert' : 'status'} className={`mb-4 rounded-lg border px-4 py-3 text-sm ${notice.error ? 'border-red-200 bg-red-50 text-red-800' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>{t(notice.key)}</p>}
 {loading && <p role="status" className="text-sm text-slate-500 mb-3">{t('Working…')}</p>}
 {page === 'dashboard' && <div className="grid gap-5"><div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4"><Metric label={t('Total orders')} value={stats.total} icon={<ClipboardList size={19}/>}/><Metric label={t('In progress')} value={stats.in_progress} icon={<Activity size={19}/>} detail={`${t('Pending')}: ${stats.pending}`}/><Metric label={t('Completed')} value={stats.completed} icon={<CheckCircle2 size={19}/>}/><Metric label={t('Received')} value={money(stats.received)} icon={<Wallet size={19}/>}/></div><div className="grid gap-4 lg:grid-cols-2"><Card><h2 className="font-semibold">{t('Repair progress')}</h2><div className="mt-5 text-3xl font-semibold">{stats.total ? Math.round(stats.completed / stats.total * 100) : 0}%</div><progress className="w-full h-2 accent-brand-600 mt-4" value={stats.completed} max={stats.total || 1} aria-label={t('Repair progress')}/><div className="flex justify-between text-xs text-slate-500 mt-2"><span>{t('Completed')}: {stats.completed}</span><span>{t('Total orders')}: {stats.total}</span></div></Card><Card><h2 className="font-semibold">{t('payments')}</h2><div className="mt-4 flex justify-between gap-3 border-b border-slate-100 pb-4"><span className="text-slate-600 text-sm">{t('Outstanding')}</span><strong className="tabular-nums">{money(stats.remaining)}</strong></div><div className="mt-4 flex justify-between gap-3"><span className="text-slate-600 text-sm">{t('Completed value')}</span><strong className="tabular-nums">{money(stats.completedValue)}</strong></div></Card></div><div className="flex justify-between items-center"><h2 className="text-lg font-semibold">{t('Recent orders')}</h2><Button variant="ghost" onClick={() => go('orders')}>{t('View all')}<ArrowRight size={16}/></Button></div><OrderList orders={orders.slice(0, 5)} t={t} money={money} empty={empty}/></div>}
 {page === 'orders' && <div className="grid gap-4"><div className="flex flex-col sm:flex-row gap-3"><label className="relative flex-1"><Search size={18} className="absolute top-3 left-3 text-slate-400"/><input aria-label={t('Search orders')} placeholder={t('Search orders')} className="!pl-10" value={query} onChange={e => setQuery(e.target.value)}/></label><select className="sm:!w-52" aria-label={t('Status')} value={filter} onChange={e => setFilter(e.target.value)}><option value="all">{t('All statuses')}</option>{statuses.map(s => <option key={s} value={s}>{t(statusLabel[s])}</option>)}</select></div><OrderList orders={filtered} t={t} money={money} actions={actionButtons} empty={empty}/></div>}
 {page === 'customers' && <div className="grid gap-4"><p className="text-sm text-slate-600">{t('Customers are grouped from repair orders.')}</p>{customerGroups(orders).length ? customerGroups(orders).map(g => <Card key={JSON.stringify([g.name, g.phone])}><div className="flex justify-between items-start gap-3"><div><h2 className="font-semibold break-words">{g.name}</h2><p className="text-sm text-slate-500 break-words">{g.phone}</p></div><Badge>{g.orders.length} · {t('orders')}</Badge></div><details className="mt-4"><summary className="cursor-pointer text-sm font-medium text-brand-700">{t('Repair history')}</summary><div className="mt-3 grid gap-2">{g.orders.map(o => <div key={o.id} className="flex justify-between gap-3 text-sm border-t border-slate-100 pt-2"><span className="break-words min-w-0">{numberLabel(o.number)} · {o.device}</span><span>{money(o.priceCents)}</span></div>)}</div></details></Card>) : <Card><Empty title={t('No customers yet')}/></Card>}</div>}
 {(page === 'payments' || page === 'invoices') && <div className="grid gap-4">{page === 'payments' && <div className="grid grid-cols-2 gap-3"><Metric label={t('Received')} value={money(stats.received)} icon={<Wallet size={18}/>}/><Metric label={t('Outstanding')} value={money(stats.remaining)} icon={<Activity size={18}/>}/></div>}{orders.length ? orders.map(o => <Card key={o.id}><div className="flex justify-between gap-3 items-start"><div className="min-w-0"><p className="text-xs text-slate-500">{numberLabel(o.number)}</p><h2 className="font-semibold break-words">{o.device}</h2><p className="text-sm text-slate-600 break-words">{o.customer}</p></div><PayBadge order={o} t={t}/></div><div className="grid grid-cols-3 gap-3 mt-4 text-sm">{[['Price', o.priceCents], ['Paid amount', o.paidCents], ['Remaining', o.priceCents - o.paidCents]].map(([k, v]) => <div key={String(k)} className="min-w-0"><div className="text-xs text-slate-500">{t(String(k))}</div><div className="font-semibold mt-1 break-words tabular-nums">{money(Number(v))}</div></div>)}</div><div className="mt-4 flex flex-wrap gap-2">{page === 'invoices' ? <Button variant="secondary" onClick={() => setDialog({ kind: 'receipt', order: o })}><FileText size={17}/>{t('Preview receipt')}</Button> : <><Button variant="secondary" disabled={!writable || busy} onClick={() => setDialog({ kind: 'payment', order: o })}>{t('Edit payment')}</Button><Button disabled={!writable || busy || o.paidCents === o.priceCents} onClick={() => void change(`/orders/${o.id}/payment`, 'PATCH', { paidCents: o.priceCents, revision: o.revision })}>{t('Mark as paid')}</Button></>}</div></Card>) : <Card>{empty}</Card>}</div>}
 {page === 'settings' && <div className="grid gap-4 max-w-2xl"><Card><h2 className="font-semibold mb-2">{t('Appearance')}</h2><p className="text-sm text-slate-600 mb-4">{t('Choose interface theme')}</p><div role="group" aria-label={t('Appearance')} className="grid grid-cols-2 gap-3">{(['light', 'dark'] as const).map(mode => <button key={mode} type="button" aria-pressed={theme === mode} onClick={() => setTheme(mode)} className={`theme-option ${theme === mode ? 'theme-selected' : ''}`}><span aria-hidden="true" className={`theme-preview theme-preview-${mode}`}><span className="preview-sidebar"/><span className="preview-content"><span/><span/><span/></span></span><span className="flex items-center justify-between gap-2 text-sm font-medium">{t(mode === 'light' ? 'Light theme' : 'Dark theme')}{theme === mode && <CheckCircle2 size={17} className="text-brand-600"/>}</span></button>)}</div><p className="text-xs text-slate-500 mt-3">{t('Theme is kept for this session only.')}</p></Card><Card><h2 className="font-semibold mb-5">{t('Company details')}</h2><CompanyForm key={JSON.stringify(settings)} settings={settings} t={t} disabled={!writable} busy={busy} save={s => change('/settings', 'PUT', s)}/></Card></div>}
 {page === 'backup' && <div className="grid gap-4 lg:grid-cols-2"><Card><h2 className="font-semibold">{t('Export backup')}</h2><p className="text-sm text-slate-600 my-3">{t('Export company settings and orders as JSON.')}</p><Button disabled={!writable || busy} onClick={exportBackup}><Archive size={16}/>{t('Export backup')}</Button></Card><Card><h2 className="font-semibold">{t('Import backup')}</h2><p className="text-sm text-slate-600 my-3">{t('Import is allowed only into an empty order list.')}</p><Field label={t('Choose file')}><input type="file" accept=".json,application/json" disabled={!writable || busy || orders.length > 0} onChange={e => { const file = e.target.files?.[0]; e.target.value = ''; if (file)
        setDialog({ kind: 'import', file }); }}/></Field></Card><p className="lg:col-span-2 text-sm text-slate-600">{t('Backups contain customer data. Store securely.')}</p></div>}
 {page === 'security' && <div className="grid gap-4 max-w-2xl"><Card><h2 className="font-semibold flex gap-2 items-center"><ShieldCheck size={19}/>{t('Account')}</h2><p className="text-sm text-slate-600 mt-3 break-words">{session?.user.email || t('No account data in preview.')}</p><p className="text-sm text-slate-600 mt-2">{t('Session ends when the page is reloaded.')}</p>{!active && <div className="flex gap-2 flex-wrap mt-4"><Button onClick={() => setDialog({ kind: 'login' })}>{t('Sign in')}</Button><Button variant="secondary" onClick={() => setDialog({ kind: 'register' })}>{t('Create account')}</Button></div>}</Card>{active && <Card><h2 className="font-semibold mb-4">{t('Change password')}</h2><form className="grid gap-4" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); await run(async () => { await api('/auth/password', token(), 'POST', { current: String(f.get('current')), password: String(f.get('password')) }); clearSession(); setNotice({ key: 'Saved', error: false }); }); }}><Field label={t('Current password')}><input type="password" name="current" autoComplete="current-password" required maxLength={128}/></Field><Field label={t('New password')}><input type="password" name="password" autoComplete="new-password" required minLength={12} maxLength={128}/></Field><Button disabled={!writable || busy}>{t('Change password')}</Button></form></Card>}</div>}
 </main></div></div>
 {dialog && <Modal title={t(dialog.kind === 'login' ? 'Sign in' : dialog.kind === 'register' ? 'Create account' : dialog.kind === 'order' ? dialog.order ? 'Edit order' : 'New order' : dialog.kind === 'payment' ? 'Edit payment' : dialog.kind === 'receipt' ? 'Receipt' : dialog.kind === 'delete' ? 'Delete' : 'Import backup')} close={close} closeLabel={t('Close')}>
 {notice?.error && <p role="alert" className="mb-4 text-sm text-red-700 no-print">{t(notice.key)}</p>}
 {(dialog.kind === 'login' || dialog.kind === 'register') && <form key={dialog.kind} className="grid gap-4" onSubmit={e => void auth(e, dialog.kind === 'register')}>
 {dialog.kind === 'register' && <Field label={t('Company')}><input name="company" required maxLength={120}/></Field>}<Field label={t('Email')}><input name="email" type="email" autoComplete="email" required maxLength={254}/></Field><Field label={t('Password')}><input name="password" type="password" autoComplete={dialog.kind === 'register' ? 'new-password' : 'current-password'} required minLength={dialog.kind === 'register' ? 12 : 1} maxLength={128}/></Field>{dialog.kind === 'register' && <p className="text-xs text-slate-600">{t('At least 12 characters')}</p>}{connection !== 'ready' && <p className="text-sm text-slate-600">{t('Database not connected')}</p>}{dialog.kind === 'register' && connection === 'ready' && !registration && <p className="text-sm text-slate-600">{t('Registration is disabled on this server.')}</p>}<Button type="submit" disabled={busy || connection !== 'ready' || dialog.kind === 'register' && !registration}>{t(busy ? 'Working…' : dialog.kind === 'register' ? 'Create account' : 'Sign in')}</Button><Button type="button" variant="ghost" disabled={busy} onClick={() => { setNotice(null); setDialog({ kind: dialog.kind === 'login' ? 'register' : 'login' }); }}>{t(dialog.kind === 'login' ? 'Create account' : 'Sign in')}</Button></form>}
 {dialog.kind === 'order' && <OrderForm order={dialog.order} t={t} busy={busy} disabled={!writable} submit={v => dialog.order ? change(`/orders/${dialog.order.id}`, 'PATCH', { ...v, revision: dialog.order.revision }) : change('/orders', 'POST', v)}/>}
 {dialog.kind === 'payment' && dialog.order && <PaymentForm order={dialog.order} t={t} money={money} busy={busy} disabled={!writable} save={paidCents => change(`/orders/${dialog.order!.id}/payment`, 'PATCH', { paidCents, revision: dialog.order!.revision })}/>}
 {dialog.kind === 'receipt' && dialog.order && <Receipt order={dialog.order} settings={settings} t={t} money={money} lang={lang} busy={busy} download={() => downloadReceipt(dialog.order!)}/>}
 {dialog.kind === 'delete' && dialog.order && <div><p>{t('Delete this unpaid order?')} {numberLabel(dialog.order.number)}</p><div className="flex gap-2 mt-5"><Button variant="secondary" onClick={close}>{t('Cancel')}</Button><Button variant="danger" disabled={busy || !writable} onClick={() => void change(`/orders/${dialog.order!.id}`, 'DELETE', { revision: dialog.order!.revision })}>{t('Delete')}</Button></div></div>}
 {dialog.kind === 'import' && dialog.file && <div><p className="text-sm">{t('Confirm import? This also replaces company settings.')}</p><div className="mt-5 flex gap-2"><Button variant="secondary" onClick={close}>{t('Cancel')}</Button><Button disabled={busy || !writable} onClick={() => void run(async () => { const file = dialog.file!; if (file.size > 6500000)
            throw new ApiError('Invalid file', 400); let value: unknown; try {
            value = JSON.parse(await file.text());
        }
        catch {
            throw new ApiError('Invalid file', 400);
        } const current = token(); await api('/backup/import', current, 'POST', value); if (tokenRef.current !== current)
            return; setDialog(null); setNotice({ key: 'Saved', error: false }); await refresh(current); })}>{t('Import backup')}</Button></div></div>}
 </Modal>}</>;
}
function PaymentForm({ order, t, money, busy, disabled, save }: {
    order: Order;
    t: T;
    money: (n: number) => string;
    busy: boolean;
    disabled: boolean;
    save: (n: number) => Promise<void>;
}) { const [amount, setAmount] = useState((order.paidCents / 100).toFixed(2)); const [error, setError] = useState(false); return <form className="grid gap-4" onSubmit={e => { e.preventDefault(); const n = cents(amount); if (n === null || n > order.priceCents) {
    setError(true);
    return;
} setError(false); void save(n); }}><p>{t('Price')}: {money(order.priceCents)}</p><Field label={`${t('Paid amount')} (€)`}><input inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} required/></Field>{error && <p role="alert" className="text-red-700">{t('Invalid amount')}</p>}<Button disabled={busy || disabled}>{t('Save')}</Button></form>; }
function Receipt({ order: o, settings: s, t, money, lang, busy, download }: {
    order: Order;
    settings: Settings;
    t: T;
    money: (n: number) => string;
    lang: Lang;
    busy: boolean;
    download: () => void;
}) { return <><article className="receipt rounded-lg border border-slate-200 p-5 text-sm bg-white text-slate-900 break-words">{s.logo && <img src={s.logo} alt={t('Company logo')} className="max-w-40 max-h-20 object-contain mb-4"/>}<h2 className="text-2xl font-semibold">{s.company}</h2><p className="text-slate-600 whitespace-pre-wrap mt-2">{[s.registration, s.address, s.phone, s.email].filter(Boolean).join('\n')}</p><hr className="border-slate-200 my-5"/><h3 className="text-xl font-semibold">{t('Receipt')} {numberLabel(o.number)}</h3><p className="text-slate-600 my-2">{new Date(o.createdAt).toLocaleString(lang)}</p><div className="grid gap-2 my-4">{[['Customer', o.customer], ['Phone', o.phone], ['Device', o.device], ['Problem', o.problem], ['Status', t(statusLabel[o.status])]].map(([k, v]) => <div key={k}><strong>{t(k)}:</strong> <span className="whitespace-pre-wrap">{v}</span></div>)}</div><hr className="border-slate-200 my-4"/><div className="grid gap-2">{[['Price', o.priceCents], ['Paid amount', o.paidCents], ['Remaining', o.priceCents - o.paidCents]].map(([k, v]) => <div key={String(k)} className="flex justify-between gap-4"><span>{t(String(k))}</span><strong>{money(Number(v))}</strong></div>)}<PayBadge order={o} t={t}/></div><p className="mt-10">{t('Customer signature')}: __________________</p></article><div className="no-print flex gap-2 flex-wrap mt-4"><Button disabled={busy} onClick={download}>{t('Download / share PDF')}</Button>{!Capacitor.isNativePlatform() && <Button variant="secondary" onClick={() => window.print()}>{t('Print')}</Button>}</div></>; }
