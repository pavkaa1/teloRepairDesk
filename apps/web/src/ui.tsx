import { useEffect, useRef, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { X, Inbox } from 'lucide-react';
export function Button({ children, variant = 'primary', className = '', ...props }: ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
}) { return <button {...props} className={`btn btn-${variant} ${className}`}>{children}</button>; }
export function Card({ children, className = '' }: {
    children: ReactNode;
    className?: string;
}) { return <section className={`card ${className}`}>{children}</section>; }
export function Field({ label, children }: {
    label: string;
    children: ReactNode;
}) { return <label className="field"><span>{label}</span>{children}</label>; }
export function Badge({ children, tone = 'neutral' }: {
    children: ReactNode;
    tone?: 'neutral' | 'green' | 'amber';
}) { return <span className={`badge badge-${tone}`}><span className="size-1.5 rounded-full bg-current"/>{children}</span>; }
export function Empty({ title, description, action }: {
    title: string;
    description?: string;
    action?: ReactNode;
}) { return <div className="flex flex-col items-center text-center py-14 px-5"><div className="size-12 rounded-xl bg-slate-100 text-slate-500 grid place-items-center mb-4"><Inbox size={23}/></div><h3 className="font-semibold text-slate-800">{title}</h3>{description && <p className="text-sm text-slate-500 mt-2 max-w-sm">{description}</p>}{action && <div className="mt-5">{action}</div>}</div>; }
export function Modal({ title, close, closeLabel, children }: {
    title: string;
    close: () => void;
    closeLabel: string;
    children: ReactNode;
}) { const ref = useRef<HTMLDialogElement>(null); useEffect(() => { const el = ref.current; if (el && !el.open)
    el.showModal(); return () => { if (el?.open)
    el.close(); }; }, []); return <dialog ref={ref} aria-labelledby="modal-title" className="modal" onCancel={e => { e.preventDefault(); close(); }}><div className="modal-inner"><div className="flex justify-between items-center gap-4 mb-5"><h2 id="modal-title" className="text-lg font-semibold">{title}</h2><Button variant="ghost" onClick={close} aria-label={closeLabel}><X size={20}/></Button></div>{children}</div></dialog>; }
