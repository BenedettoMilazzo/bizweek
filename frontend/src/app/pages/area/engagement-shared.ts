/** Etichette e utility condivise tra area attivita\\' (user) e area cliente (customer). */
export const ORDER_STATUS: Partial<Record<string, { label: string; tone: string }>> = {
  pending: { label: 'In attesa', tone: 'warning' },
  confirmed: { label: 'Confermato', tone: 'primary' },
  ready: { label: 'Pronto', tone: 'info' },
  completed: { label: 'Completato', tone: 'success' },
  cancelled: { label: 'Annullato', tone: 'secondary' },
  rejected: { label: 'Rifiutato', tone: 'danger' },
};
/** Transizioni consentite all'attivita\\' (allineate a OrderService::TRANSITIONS). */
export const ORDER_NEXT: Partial<Record<string, { status: string; label: string; cls: string }[]>> = {
  pending: [{ status: 'confirmed', label: 'Conferma', cls: 'btn-primary' }, { status: 'rejected', label: 'Rifiuta', cls: 'btn-outline-danger' }],
  confirmed: [{ status: 'ready', label: 'Segna pronto', cls: 'btn-info' }, { status: 'completed', label: 'Completa', cls: 'btn-success' }, { status: 'cancelled', label: 'Annulla', cls: 'btn-outline-danger' }],
  ready: [{ status: 'completed', label: 'Completa', cls: 'btn-success' }, { status: 'cancelled', label: 'Annulla', cls: 'btn-outline-danger' }],
};
export const BOOKING_STATUS: Partial<Record<string, { label: string; tone: string }>> = {
  pending: { label: 'Da confermare', tone: 'warning' },
  confirmed: { label: 'Confermata', tone: 'primary' },
  completed: { label: 'Completata', tone: 'success' },
  cancelled: { label: 'Annullata', tone: 'secondary' },
  no_show: { label: 'Non presentato', tone: 'danger' },
};
export const MESSAGE_STATUS: Partial<Record<string, { label: string; tone: string }>> = {
  new: { label: 'Nuovo', tone: 'primary' },
  read: { label: 'Letto', tone: 'secondary' },
  archived: { label: 'Archiviato', tone: 'light' },
  spam: { label: 'Spam', tone: 'danger' },
};
export const FULFILMENT: Partial<Record<string, string>> = { pickup: 'Ritiro in sede', delivery: 'Consegna' };

export function couponValue(c: any): string {
  if (!c) { return ''; }
  if (c.discount_type === 'percent') { return `-${c.discount_value}%`; }
  if (c.discount_type === 'fixed') { return '-' + new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' }).format((c.discount_value || 0) / 100); }
  return 'Omaggio';
}

/** Giorno ISO (YYYY-MM-DD) in ora locale. */
export function isoDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
/** Valore per <input type="datetime-local"> da una data ISO. */
export function toLocalInput(iso: string | null | undefined): string {
  if (!iso) { return ''; }
  const d = new Date(iso); const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}
/** Converte il valore locale del browser in ISO con offset (il backend lavora in Europe/Rome). */
export function fromLocalInput(v: string | null | undefined): string | null {
  return v ? new Date(v).toISOString() : null;
}
