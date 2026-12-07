import type {Order} from './types';
export function cents(value:string):number|null;
export function statistics(orders:Order[]):{total:number;pending:number;in_progress:number;completed:number;received:number;remaining:number;completedValue:number};
export function paymentStatus(o:Order):'paid'|'unpaid'|'partial';
export function customerGroups(orders:Order[]):{name:string;phone:string;orders:Order[]}[];
