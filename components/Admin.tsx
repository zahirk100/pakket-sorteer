'use client';
import { useEffect, useMemo, useState } from 'react';
import { compileRules, routeFor, type Route } from '../lib/sort';
import type { StateResp } from '../lib/types';

const COLORS = ['#d6127e', '#1f6fd1', '#e07b00', '#7a3fc4', '#0b8a8a', '#c0392b', '#5b6b00', '#444444'];
const FIELDS: [key: string, label: string, re: RegExp][] = [
  ['code', 'Trackingcode', /track|barcode|zending|shipment|parcel|awb|referentie|code/i],
  ['postcode', 'Postcode', /post|zip/i],
  ['address', 'Straat / adres', /adres|address|straat|street/i],
  ['nr', 'Huisnummer', /huis|house|nr|number/i],
  ['city', 'Plaats', /plaats|city|stad|town/i],
  ['stop', 'Stopnummer', /stop|volgorde|seq/i],
];

function parseCSV(txt: string): string[][] {
  const first = txt.split('\n')[0];
  const d = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows: string[][] = []; let row: string[] = [], f = '', q = false;
  for (let i = 0; i < txt.length; i++) {
    const c = txt[i];
    if (q) { if (c === '"') { if (txt[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true; else if (c === d) { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); rows.push(row); row = []; f = ''; } else if (c !== '\r') f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => String(x).trim()));
}

export default function Admin() {
  const [st, setSt] = useState<StateResp | null>(null);
  const [routes, setRoutes] = useState<Route[]>([]);
  const [rules, setRules] = useState('');
  const [test, setTest] = useState('');
  const [rows, setRows] = useState<string[][] | null>(null);
  const [map, setMap] = useState<Record<string, number>>({});
  const [paste, setPaste] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);
  const [dirty, setDirty] = useState(false);

  async function load() {
    const r = await fetch('/api/state', { cache: 'no-store' });
    if (!r.ok) { setMsg('Laden mislukt'); return; }
    const s: StateResp = await r.json();
    setSt(s); setRoutes(s.settings.routes); setRules(s.settings.rules); setDirty(false);
  }
  useEffect(() => { load(); }, []);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 4000); return () => clearTimeout(t); }, [armed]);

  const compiled = useMemo(() => compileRules(rules, routes), [rules, routes]);
  const testHit = test ? routeFor(compiled.rules, test) : null;
  const perRoute = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of st?.manifest || []) { const id = routeFor(compiled.rules, p.postcode)?.route || '?'; c[id] = (c[id] || 0) + 1; }
    return c;
  }, [st, compiled]);

  function takeRows(r: string[][]) {
    if (r.length < 2) { setMsg('Geen rijen gevonden'); return; }
    const head = r[0].map(String); const used = new Set<number>(); const m: Record<string, number> = {};
    for (const [k, , re] of FIELDS) { const g = head.findIndex((h, i) => !used.has(i) && re.test(h)); if (g >= 0) used.add(g); m[k] = g; }
    setRows(r); setMap(m); setMsg(`${r.length - 1} rijen gevonden. Controleer de kolommen.`);
  }
  async function onFile(f: File) {
    if (/\.xlsx?$/i.test(f.name)) {
      const XLSX = await import('xlsx');
      const wb = XLSX.read(await f.arrayBuffer());
      takeRows(XLSX.utils.sheet_to_json<string[]>(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false, defval: '' }));
    } else takeRows(parseCSV(await f.text()));
  }
  function demo() {
    const streets = ['Oudegracht', 'Biltstraat', 'Amsterdamsestraatweg', 'Kanaalweg', 'Vleutenseweg', 'Waterlinieweg'];
    const pcs = [3511, 3512, 3513, 3514, 3515, 3521, 3522, 3523, 3524, 3525, 3531, 3532, 3533, 3534, 3541, 3542, 3543, 3544, 3551, 3552, 3553, 3554, 3584];
    const L = 'ABCDEFGHJKLMNPRSTVWX';
    const r = [['Trackingcode', 'Postcode', 'Straat', 'Huisnummer', 'Plaats']];
    for (let i = 1; i <= 80; i++) r.push(['DEMO' + String(i).padStart(6, '0'), pcs[i * 7 % pcs.length] + L[i % 20] + L[i * 3 % 20], streets[i % streets.length], String(1 + i * 13 % 180), 'Utrecht']);
    takeRows(r);
  }
  async function upload() {
    if (!rows) return;
    if (map.code < 0) { setMsg('Kies eerst de kolom met de trackingcode'); return; }
    const g = (r: string[], k: string) => map[k] >= 0 ? String(r[map[k]] ?? '').trim() : '';
    const out = rows.slice(1).map(r => {
      const address = [g(r, 'address'), g(r, 'nr')].filter(Boolean).join(' ');
      let postcode = g(r, 'postcode');
      if (!postcode) { const m = (address + ' ' + g(r, 'city')).toUpperCase().match(/\b(\d{4})\s?([A-Z]{2})\b/); if (m) postcode = m[1] + m[2]; }
      return { code: g(r, 'code'), postcode, address, city: g(r, 'city'), stop: g(r, 'stop') };
    }).filter(r => r.code);
    setBusy(true);
    const r = await fetch('/api/manifest', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rows: out }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) { setMsg(`Lijst opgeslagen: ${j.count} pakketten. Alle telefoons krijgen hem binnen een paar seconden.`); setRows(null); load(); }
    else setMsg(j.error || 'Opslaan mislukt');
  }
  async function saveSettings() {
    setBusy(true);
    const r = await fetch('/api/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ routes, rules }) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (r.ok) { setMsg('Routes en postcodes opgeslagen'); load(); } else setMsg(j.error || 'Opslaan mislukt');
  }
  async function newDay() {
    if (!armed) { setArmed(true); return; }
    setArmed(false); setBusy(true);
    const r = await fetch('/api/day', { method: 'POST' });
    setBusy(false);
    setMsg(r.ok ? 'Nieuwe dag gestart: lijst en scans zijn leeg. Oude dagen blijven bewaard in de database.' : 'Lukte niet');
    load();
  }
  const setRoute = (i: number, k: keyof Route, v: string) => { setRoutes(rs => rs.map((r, j) => j === i ? { ...r, [k]: v } : r)); setDirty(true); };

  if (!st) return <main className="wrap"><p>Laden…</p></main>;
  return (
    <>
      <header className="top"><div className="wrap">
        <h1>Beheer</h1>
        <div className="row"><a className="btn" href="/">Naar sorteren</a></div>
      </div></header>
      <main className="wrap">
        {msg && <p className="panel" style={{ fontWeight: 700 }} role="status">{msg}</p>}

        <section className="panel" style={{ marginTop: 16 }}>
          <h2>Zendingslijst van vandaag</h2>
          <p className="small">Nu {st.manifest.length} pakketten. {routes.map(r => `${r.name}: ${perRoute[r.id] || 0}`).join(' · ')}{perRoute['?'] ? ` · zonder route: ${perRoute['?']}` : ''}</p>
          <div className="row">
            <input type="file" accept=".csv,.txt,.xlsx,.xls" onChange={e => e.target.files?.[0] && onFile(e.target.files[0])} />
            <button type="button" onClick={demo}>Demo-lijst</button>
          </div>
          <textarea rows={3} style={{ width: '100%', marginTop: 8 }} placeholder="Of plak hier rijen uit Excel, met de kopregel" value={paste} onChange={e => setPaste(e.target.value)} />
          <button type="button" onClick={() => takeRows(parseCSV(paste))}>Geplakte tekst lezen</button>
          {rows && <>
            <div className="grid">
              {FIELDS.map(([k, l]) => (
                <label key={k}>{l}
                  <select value={map[k]} onChange={e => setMap(m => ({ ...m, [k]: +e.target.value }))}>
                    <option value={-1}>niet gebruiken</option>
                    {rows[0].map((h, i) => <option key={i} value={i}>{h || `kolom ${i + 1}`}</option>)}
                  </select>
                </label>))}
            </div>
            <div className="scroll"><table><tbody>{rows.slice(0, 4).map((r, i) => <tr key={i}>{r.map((c, j) => i ? <td key={j}>{c}</td> : <th key={j}>{c}</th>)}</tr>)}</tbody></table></div>
            <div className="row" style={{ marginTop: 10 }}><button className="pri" disabled={busy} onClick={upload}>Lijst opslaan ({rows.length - 1} rijen)</button><span className="small">Vervangt de lijst van vandaag</span></div>
          </>}
        </section>

        <div className="two" style={{ marginTop: 16 }}>
          <section className="panel">
            <h2>Routes</h2>
            <div className="scroll"><table><tbody>
              <tr><th>Code</th><th>Naam</th><th>Kleur</th><th /></tr>
              {routes.map((r, i) => (
                <tr key={i}>
                  <td><input value={r.id} onChange={e => setRoute(i, 'id', e.target.value)} style={{ width: 70 }} /></td>
                  <td><input value={r.name} onChange={e => setRoute(i, 'name', e.target.value)} /></td>
                  <td><input type="color" value={r.color} onChange={e => setRoute(i, 'color', e.target.value)} style={{ width: 56, padding: 2 }} /></td>
                  <td><button aria-label={'Verwijder ' + r.name} onClick={() => { setRoutes(rs => rs.filter((_, j) => j !== i)); setDirty(true); }}>×</button></td>
                </tr>))}
            </tbody></table></div>
            <button style={{ marginTop: 8 }} onClick={() => { const n = routes.length + 1; setRoutes(rs => [...rs, { id: String(n), name: 'Route ' + n, color: COLORS[(n - 1) % COLORS.length] }]); setDirty(true); }}>Route toevoegen</button>
          </section>
          <section className="panel">
            <h2>Postcodes per route</h2>
            <p className="small">Eén regel per gebied: <b>postcode of bereik</b>, <b>routecode</b>, eventueel <b>vak</b>. Bijvoorbeeld <code>3511-3515 1 A</code> of <code>3521AB-3521ZZ 2 C</code>. Een preciezere regel wint. Je kunt kolommen uit Excel plakken.</p>
            <textarea className="mono" rows={12} value={rules} onChange={e => { setRules(e.target.value); setDirty(true); }} />
            <p className="small" style={{ color: compiled.errors.length ? 'var(--warn)' : undefined }}>
              {compiled.errors.length ? `Regel ${compiled.errors.join(', ')} niet begrepen.` : `${compiled.rules.length} regels in gebruik.`}</p>
            <div className="row"><input placeholder="Test postcode, bijv. 3513AB" value={test} onChange={e => setTest(e.target.value)} style={{ flex: 1 }} />
              <b style={{ color: testHit ? routes.find(r => r.id === testHit.route)?.color : 'var(--warn)' }}>
                {test ? (testHit ? `${routes.find(r => r.id === testHit.route)?.name}${testHit.vak ? ' · vak ' + testHit.vak : ''}` : 'geen route') : ''}</b></div>
          </section>
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="pri" disabled={busy || !dirty} onClick={saveSettings}>Routes en postcodes opslaan</button>
          {dirty && <span className="small">Niet opgeslagen wijzigingen</span>}
        </div>

        <section className="panel" style={{ marginTop: 16 }}>
          <h2>Dag afsluiten</h2>
          <p className="small">Start een nieuwe dag met een lege lijst en lege scans voor iedereen. Download eerst het rapport als je dat wilt bewaren.</p>
          <div className="row">
            <a className="btn" href="/api/report">Rapport downloaden</a>
            <button disabled={busy} onClick={newDay}>{armed ? 'Zeker? Klik nog eens' : 'Nieuwe dag starten'}</button>
          </div>
        </section>
      </main>
    </>
  );
}
