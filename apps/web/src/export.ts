import { Capacitor } from '@capacitor/core';
import type { Order, Settings } from './types';
import { type Lang, translate, formatMoney, statusLabel, paymentLabel } from './i18n';
import { paymentStatus } from './domain.js';
/** Only invoked after an explicit export action. No application persistence. */
export async function exportFile(blob: Blob, name: string) {
    if (!Capacitor.isNativePlatform()) {
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = name;
        document.body.append(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(url), 30000);
        return;
    }
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const data = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result).split(',')[1]); reader.onerror = reject; reader.readAsDataURL(blob); });
    // Use only app-controlled file names and an ephemeral cache file, not Documents or shared storage.
    const path = `repairdesk-${crypto.randomUUID()}-${name}`;
    try {
        const written = await Filesystem.writeFile({ path, data, directory: Directory.Cache });
        await Share.share({ title: name, files: [written.uri] });
    }
    finally {
        await Filesystem.deleteFile({ path, directory: Directory.Cache }).catch(() => undefined);
    }
}
export async function receiptPdf(o: Order, s: Settings, lang: Lang) {
    const [{ default: pdf }, { default: fonts }] = await Promise.all([import('pdfmake/build/pdfmake'), import('pdfmake/build/vfs_fonts')]);
    pdf.addVirtualFileSystem(fonts);
    const t = (key: string) => translate(lang, key), money = (n: number) => formatMoney(n, lang);
    const title = `${t('Receipt')} #${String(o.number).padStart(4, '0')}`;
    const fields = [[t('Customer'), o.customer], [t('Phone'), o.phone], [t('Device'), o.device], [t('Problem'), o.problem], [t('Status'), t(statusLabel[o.status])]];
    const payment = [[t('Price'), money(o.priceCents)], [t('Paid amount'), money(o.paidCents)], [t('Remaining'), money(o.priceCents - o.paidCents)], [t('Payment status'), t(paymentLabel[paymentStatus(o)])]];
    const table = (rows: string[][]) => ({ table: { widths: [135, '*'], body: rows.map(([key, value]) => [{ text: key, bold: true, color: '#475569' }, { text: value }]) }, layout: 'lightHorizontalLines', margin: [0, 10, 0, 10] });
    const content = [...(s.logo ? [{ image: s.logo, fit: [130, 75], margin: [0, 0, 0, 12] }] : []), { text: s.company, fontSize: 23, bold: true, color: '#214e91' }, { text: [s.registration, s.address, s.phone, s.email].filter(Boolean).join('\n'), color: '#475569', margin: [0, 4, 0, 16] }, { text: title, fontSize: 18, bold: true }, { text: new Date(o.createdAt).toLocaleString(lang), color: '#475569' }, table(fields), table(payment), { text: `${t('Customer signature')}: __________________`, margin: [0, 24, 0, 0] }];
    return pdf.createPdf({ pageSize: 'A4', pageMargins: [42, 42, 42, 42], defaultStyle: { font: 'Roboto', fontSize: 11 }, content, info: { title } }).getBlob();
}
