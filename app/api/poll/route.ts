import { NextResponse } from 'next/server';
import { db, getSettings, requireSession } from '../../../lib/backend';

export const dynamic = 'force-dynamic';

/** Wordt elke paar seconden aangeroepen: nieuwe scans en of de instellingen veranderd zijn. */
export async function GET(req: Request) {
  const auth = await requireSession();
  if ('error' in auth) return auth.error;
  const after = Number(new URL(req.url).searchParams.get('after') || 0);
  const settings = await getSettings();
  const { data, error } = await db().from('scans')
    .select('id, code, postcode, route, vak, status, manual, scanned_by, device, created_at')
    .eq('day_id', settings.current_day).gt('id', after).order('id').limit(1000);
  if (error) return NextResponse.json({ error: 'Database niet bereikbaar' }, { status: 500 });
  const { count } = await db().from('scans').select('id', { count: 'exact', head: true }).eq('day_id', settings.current_day);
  return NextResponse.json({ version: settings.version, day: settings.current_day, scans: data, total: count ?? 0 });
}
