import { NextResponse } from 'next/server';
import { compileRules, sortParcel, type Parcel } from '../../../lib/sort';
import { db, fail, getSettings, requireSession } from '../../../lib/backend';

const cols = 'id, code, postcode, route, vak, status, manual, scanned_by, device, created_at';

export async function POST(req: Request) {
  const auth = await requireSession();
  if ('error' in auth) return auth.error;
  const { code } = await req.json().catch(() => ({}));
  if (!code || String(code).length > 80) return fail('Ongeldige code');
  const s = await getSettings();
  const clean = String(code).trim().toUpperCase().replace(/\s+/g, '');
  const { data: p } = await db().from('manifest').select('code, postcode, address, city, stop')
    .eq('day_id', s.current_day).eq('code', clean).maybeSingle();
  const manifest = new Map<string, Parcel>(p ? [[p.code, p as Parcel]] : []);
  const { rules } = compileRules(s.rules, s.routes);
  const r = sortParcel(clean, manifest, rules);
  const row = { day_id: s.current_day, code: r.code, postcode: r.postcode, route: r.route, vak: r.vak, status: r.status, manual: r.manual, scanned_by: auth.session.name, device: auth.session.device };
  const { data, error } = await db().from('scans').insert(row).select(cols).single();
  if (error) {
    if ((error as { code?: string }).code === '23505') {
      const { data: prev } = await db().from('scans').select(cols).eq('day_id', s.current_day).eq('code', r.code).eq('manual', false).maybeSingle();
      return NextResponse.json({ result: r, duplicate: prev });
    }
    return fail('Opslaan mislukt', 500);
  }
  return NextResponse.json({ result: r, scan: data });
}

/** Scan ongedaan maken: alleen je eigen scan, of als beheerder. */
export async function DELETE(req: Request) {
  const auth = await requireSession();
  if ('error' in auth) return auth.error;
  const id = Number(new URL(req.url).searchParams.get('id'));
  if (!id) return fail('Geen scan opgegeven');
  let q = db().from('scans').delete().eq('id', id);
  if (auth.session.role !== 'admin') q = q.eq('device', auth.session.device);
  const { error } = await q;
  if (error) return fail('Verwijderen mislukt', 500);
  return NextResponse.json({ ok: true });
}
