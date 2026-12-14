import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import type { Route } from './sort';

let client: SupabaseClient | null = null;
export function db(): SupabaseClient {
  if (!client) {
    const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error('SUPABASE_URL en SUPABASE_SERVICE_ROLE_KEY ontbreken');
    client = createClient(url, key, { auth: { persistSession: false } });
  }
  return client;
}

/* ---------- inlog-sessie in een ondertekende cookie ---------- */
export type Session = { name: string; role: 'helper' | 'admin'; device: string; exp: number };
const COOKIE = 'ps_session';

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 16) throw new Error('SESSION_SECRET ontbreekt of is te kort');
  return s;
}
const sign = (data: string) => createHmac('sha256', secret()).update(data).digest('base64url');

export function sessionCookie(s: Session) {
  const data = Buffer.from(JSON.stringify(s)).toString('base64url');
  return { name: COOKIE, value: data + '.' + sign(data), httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/', maxAge: 60 * 60 * 16 };
}
export const clearCookie = { name: COOKIE, value: '', path: '/', maxAge: 0 };

export async function getSession(): Promise<Session | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [data, sig] = raw.split('.');
  if (!data || !sig) return null;
  const good = Buffer.from(sign(data)), got = Buffer.from(sig);
  if (good.length !== got.length || !timingSafeEqual(good, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(data, 'base64url').toString()) as Session;
    return s.exp > Date.now() ? s : null;
  } catch { return null; }
}

export function sameCode(a: string, b: string | undefined) {
  if (!b) return false;
  const x = Buffer.from(String(a)), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export const fail = (msg: string, status = 400) => NextResponse.json({ error: msg }, { status });

/** Voor API-routes: geeft de sessie of een foutantwoord. */
export async function requireSession(role?: 'admin') {
  const s = await getSession();
  if (!s) return { error: fail('Niet ingelogd', 401) } as const;
  if (role === 'admin' && s.role !== 'admin') return { error: fail('Alleen voor beheerders', 403) } as const;
  return { session: s } as const;
}

/* ---------- gegevens ---------- */
export type Settings = { routes: Route[]; rules: string; current_day: string; version: number };

export async function getSettings(): Promise<Settings> {
  const { data, error } = await db().from('settings').select('routes, rules, current_day, version').eq('id', 1).single();
  if (error) throw error;
  return data as Settings;
}

export async function bumpSettings(patch: Partial<Omit<Settings, 'version'>> = {}) {
  const cur = await getSettings();
  const { error } = await db().from('settings')
    .update({ ...patch, version: cur.version + 1, updated_at: new Date().toISOString() }).eq('id', 1);
  if (error) throw error;
}

/** Leest alle rijen van een query in stukken van 1000 (limiet van Supabase). */
export async function fetchAll<T>(build: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>) {
  const out: T[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build(from, from + 999);
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) return out;
  }
}
