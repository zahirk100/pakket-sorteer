import { NextResponse } from 'next/server';
import { db, fetchAll, getSettings, requireSession } from '../../../lib/backend';

export const dynamic = 'force-dynamic';

export async function GET() {
  const auth = await requireSession();
  if ('error' in auth) return auth.error;
  const settings = await getSettings();
  const day = settings.current_day;
  const [manifest, scans] = await Promise.all([
    fetchAll((a, b) => db().from('manifest').select('code, postcode, address, city, stop').eq('day_id', day).order('code').range(a, b)),
    fetchAll((a, b) => db().from('scans').select('id, code, postcode, route, vak, status, manual, scanned_by, device, created_at').eq('day_id', day).order('id').range(a, b)),
  ]);
  return NextResponse.json({ settings, manifest, scans, me: auth.session });
}
