// Gedeelde sorteerlogica: gebruikt door de server en de telefoon.

export type Route = { id: string; name: string; color: string };
export type Rule = { from: number; to: number; route: string; vak: string };
export type Parcel = { code: string; postcode: string; address: string; city: string; stop: string };
export type Match = { route: string; vak: string; pc: string };

const lk = (n: number, l?: string) =>
  n * 1000 + (l ? (l.charCodeAt(0) - 65) * 26 + (l.charCodeAt(1) - 65) : 0);

export function findRoute(routes: Route[], x?: string): Route | undefined {
  if (!x) return undefined;
  const u = x.toUpperCase();
  return routes.find(r => r.id.toUpperCase() === u || r.name.toUpperCase().replace(/\s/g, '') === u);
}

/** Leest de postcodetabel. Eén regel: "3511-3515 1 A" of "3521AB-3521ZZ 2 C". */
export function compileRules(text: string, routes: Route[]): { rules: Rule[]; errors: number[] } {
  const rules: Rule[] = [];
  const errors: number[] = [];
  text.split('\n').forEach((raw, i) => {
    let line = raw.replace(/#.*/, '').trim().toUpperCase();
    if (!line) return;
    line = line.replace(/\s*-\s*/g, '-').replace(/(\d{4})\s+([A-Z]{2})(?=[\s\-;,\t=]|$)/g, '$1$2');
    const t = line.split(/[\s;,=\t]+/).filter(Boolean);
    const m = t[0].match(/^(\d{4})([A-Z]{2})?(?:-(\d{4})([A-Z]{2})?)?$/);
    const r = findRoute(routes, t[1]);
    if (!m || !r) { errors.push(i + 1); return; }
    const from = lk(+m[1], m[2]);
    const to = m[3] ? (m[4] ? lk(+m[3], m[4]) : lk(+m[3]) + 999) : (m[2] ? from : from + 999);
    rules.push({ from, to, route: r.id, vak: t.slice(2).join(' ') });
  });
  rules.sort((a, b) => (a.to - a.from) - (b.to - b.from)); // preciezer eerst
  return { rules, errors };
}

export function normPostcode(p: string) {
  const m = String(p || '').toUpperCase().replace(/\s/g, '').match(/^(\d{4})([A-Z]{2})?/);
  return m ? { n: +m[1], l: m[2] || '', txt: m[1] + (m[2] ? ' ' + m[2] : '') } : null;
}

export function routeFor(rules: Rule[], pc: string): Match | null {
  const p = normPostcode(pc);
  if (!p) return null;
  const k = lk(p.n, p.l);
  const h = rules.find(r => k >= r.from && k <= r.to);
  return h ? { route: h.route, vak: h.vak, pc: p.txt } : null;
}

export const cleanCode = (raw: string) => raw.trim().toUpperCase().replace(/\s+/g, '');
export const isPostcode = (code: string) => /^\d{4}([A-Z]{2})?$/.test(code);

/** Zoekt een pakket in de lijst. Labels hebben soms extra tekens rond de code. */
export function findParcel(manifest: Map<string, Parcel>, code: string): Parcel | undefined {
  const exact = manifest.get(code);
  if (exact || code.length < 8) return exact;
  for (const [k, v] of manifest) if (k.length >= 8 && (code.includes(k) || k.includes(code))) return v;
  return undefined;
}

export type SortResult = {
  code: string; status: 'ok' | 'unknown' | 'noroute'; manual: boolean;
  route: string | null; vak: string; postcode: string; address: string; stop: string;
};

export function sortParcel(raw: string, manifest: Map<string, Parcel>, rules: Rule[]): SortResult {
  const code = cleanCode(raw);
  const parcel = findParcel(manifest, code);
  const manual = !parcel && isPostcode(code);
  const pc = parcel ? parcel.postcode : manual ? code : '';
  const res: SortResult = {
    code: parcel ? parcel.code : code, status: 'unknown', manual, route: null, vak: '',
    postcode: pc, address: parcel ? [parcel.address, parcel.city].filter(Boolean).join(', ') : '',
    stop: parcel ? parcel.stop : '',
  };
  if (!pc) return res;
  const m = routeFor(rules, pc);
  if (!m) { res.status = 'noroute'; return res; }
  return { ...res, status: 'ok', route: m.route, vak: m.vak, postcode: m.pc };
}
