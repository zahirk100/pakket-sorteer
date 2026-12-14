import { db, fetchAll, getSettings, requireSession } from '../../../lib/backend';

export const dynamic = 'force-dynamic';

type Scan = { code: string; postcode: string; route: string | null; vak: string; status: string; manual: boolean; scanned_by: string; created_at: string };

export async function GET() {
  const auth = await requireSession();
  if ('error' in auth) return auth.error;
  const s = await getSettings();
  const names = new Map(s.routes.map(r => [r.id, r.name]));
  const rows = await fetchAll<Scan>((a, b) => db().from('scans').select('code, postcode, route, vak, status, manual, scanned_by, created_at').eq('day_id', s.current_day).order('id').range(a, b));
  const q = (v: unknown) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const lines = ['code;postcode;route;vak;status;handmatig;door;tijd', ...rows.map(r =>
    [r.code, r.postcode, r.route ? names.get(r.route) ?? r.route : '', r.vak, r.status, r.manual ? 'ja' : '', r.scanned_by,
      new Date(r.created_at).toLocaleTimeString('nl-NL', { timeZone: 'Europe/Amsterdam' })].map(q).join(';'))];
  return new Response('﻿' + lines.join('\r\n'), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="sorteerrapport-${new Date().toISOString().slice(0, 10)}.csv"` },
  });
}
