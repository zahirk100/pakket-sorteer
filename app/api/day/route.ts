import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { bumpSettings, requireSession } from '../../../lib/backend';

/** Nieuwe dag: nieuwe lege lijst en scans. Oude dagen blijven bewaard in de database. */
export async function POST() {
  const auth = await requireSession('admin');
  if ('error' in auth) return auth.error;
  await bumpSettings({ current_day: randomUUID() });
  return NextResponse.json({ ok: true });
}
