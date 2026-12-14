import { NextResponse } from 'next/server';
import { bumpSettings, db, fail, getSettings, requireSession } from '../../../lib/backend';

type Row = { code: string; postcode?: string; address?: string; city?: string; stop?: string };

/** Vervangt de zendingslijst van vandaag. */
export async function POST(req: Request) {
  const auth = await requireSession('admin');
  if ('error' in auth) return auth.error;
  const { rows } = await req.json().catch(() => ({}));
  if (!Array.isArray(rows) || !rows.length) return fail('Geen rijen ontvangen');
  if (rows.length > 20000) return fail('Te veel rijen (max 20.000)');
  const s = await getSettings();
  const seen = new Map<string, Record<string, string>>();
  for (const r of rows as Row[]) {
    const code = String(r.code || '').trim().toUpperCase().replace(/\s+/g, '').slice(0, 80);
    if (!code) continue;
    seen.set(code, {
      day_id: s.current_day, code,
      postcode: String(r.postcode || '').toUpperCase().replace(/\s/g, '').slice(0, 10),
      address: String(r.address || '').slice(0, 200), city: String(r.city || '').slice(0, 100), stop: String(r.stop || '').slice(0, 20),
    });
  }
  const list = [...seen.values()];
  const del = await db().from('manifest').delete().eq('day_id', s.current_day);
  if (del.error) return fail('Oude lijst wissen mislukt', 500);
  for (let i = 0; i < list.length; i += 500) {
    const { error } = await db().from('manifest').insert(list.slice(i, i + 500));
    if (error) return fail('Opslaan mislukt bij rij ' + (i + 1), 500);
  }
  await bumpSettings();
  return NextResponse.json({ ok: true, count: list.length });
}
