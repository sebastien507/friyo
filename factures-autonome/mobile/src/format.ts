// Formats québécois et petites conversions partagées.
const argentFmt = new Intl.NumberFormat('fr-CA', { style: 'currency', currency: 'CAD' });

export function argent(n: number | '' | null | undefined): string {
  return n === '' || n === null || n === undefined || isNaN(Number(n)) ? '—' : argentFmt.format(Number(n));
}

export function nombre(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/\s|\$| /g, '').replace(',', '.');
  if (s === '' || isNaN(Number(s))) return null;
  return Number(s);
}

export const r2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

export function versChamp(n: number | '' | null | undefined): string {
  return n === '' || n === null || n === undefined ? '' : r2(Number(n)).toFixed(2).replace('.', ',');
}

export function km(n: number | '' | null | undefined): string {
  if (n === '' || n === null || n === undefined) return '—';
  return (Math.round(Number(n) * 10) / 10).toLocaleString('fr-CA') + ' km';
}

export function pct(x: number): string {
  return Math.round(x * 100) + ' %';
}

export function aujourdhuiIso(): string {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

export function dateLongue(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return 'sans date';
  return new Date(+m[1], +m[2] - 1, +m[3]).toLocaleDateString('fr-CA', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

export const MOIS_COURTS = ['J', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];
