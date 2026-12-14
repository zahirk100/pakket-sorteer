import { NextResponse } from 'next/server';
import { compileRules, type Route } from '../../../lib/sort';
import { bumpSettings, fail, requireSession } from '../../../lib/backend';

export async function PUT(req: Request) {
  const auth = await requireSession('admin');
  if ('error' in auth) return auth.error;
  const { routes, rules } = await req.json().catch(() => ({}));
  if (!Array.isArray(routes) || typeof rules !== 'string') return fail('Ongeldige instellingen');
  const clean: Route[] = routes.slice(0, 50).map((r: Route) => ({
    id: String(r.id || '').trim().slice(0, 10), name: String(r.name || '').trim().slice(0, 40),
    color: /^#[0-9a-f]{6}$/i.test(r.color) ? r.color : '#444444',
  })).filter(r => r.id && r.name);
  if (new Set(clean.map(r => r.id.toUpperCase())).size !== clean.length) return fail('Elke route heeft een eigen code nodig');
  const { errors } = compileRules(rules, clean);
  await bumpSettings({ routes: clean, rules: rules.slice(0, 50000) });
  return NextResponse.json({ ok: true, errors });
}
