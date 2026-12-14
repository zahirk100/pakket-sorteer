import { NextResponse } from 'next/server';
import { randomUUID } from 'node:crypto';
import { fail, sameCode, sessionCookie } from '../../../lib/backend';

export async function POST(req: Request) {
  const { name, code } = await req.json().catch(() => ({}));
  const n = String(name || '').trim().slice(0, 40);
  if (!n) return fail('Vul je naam in');
  const c = String(code || '').trim();
  const role = sameCode(c, process.env.ADMIN_CODE) ? 'admin' : sameCode(c, process.env.DEPOT_CODE) ? 'helper' : null;
  if (!role) {
    await new Promise(r => setTimeout(r, 800)); // vertraagt raden
    return fail('Code klopt niet', 401);
  }
  const res = NextResponse.json({ ok: true, role });
  res.cookies.set(sessionCookie({ name: n, role, device: randomUUID(), exp: Date.now() + 16 * 3600e3 }));
  return res;
}
