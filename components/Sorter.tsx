'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { compileRules, routeFor, sortParcel, type Parcel, type SortResult } from '../lib/sort';
import type { ScanRow, StateResp } from '../lib/types';
import Camera from './Camera';

type Shown = SortResult & { dupBy?: string; pending?: boolean };
const PENDING_KEY = 'ps_pending';

let audio: AudioContext | null = null;
function beep(ok: boolean) {
  try {
    audio = audio || new AudioContext();
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = ok ? 'sine' : 'square'; o.frequency.value = ok ? 880 : 200; g.gain.value = 0.12;
    o.connect(g); g.connect(audio.destination); o.start(); o.stop(audio.currentTime + (ok ? 0.12 : 0.4));
  } catch { /* geen geluid */ }
  try { navigator.vibrate?.(ok ? 40 : [90, 60, 90]); } catch { /* geen trilling */ }
}

export default function Sorter() {
  const [state, setState] = useState<StateResp | null>(null);
  const [scans, setScans] = useState<ScanRow[]>([]);
  const [shown, setShown] = useState<Shown | null>(null);
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState<string[]>([]);
  const [missFor, setMissFor] = useState<string | null>(null);
  const [cam, setCam] = useState(false);
  const [msg, setMsg] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const version = useRef(0);
  const lastId = useRef(0);

  const load = useCallback(async () => {
    const r = await fetch('/api/state', { cache: 'no-store' });
    if (r.status === 401) { location.href = '/login'; return; }
    if (!r.ok) throw new Error('state');
    const s: StateResp = await r.json();
    version.current = s.settings.version;
    lastId.current = s.scans.reduce((m, x) => Math.max(m, x.id), 0);
    setState(s); setScans(s.scans); setOnline(true);
  }, []);

  // Eerste keer laden + elke 2,5 seconde nieuwe scans ophalen
  useEffect(() => {
    try { setPending(JSON.parse(localStorage.getItem(PENDING_KEY) || '[]')); } catch { /* leeg */ }
    load().catch(() => setOnline(false));
    const t = setInterval(async () => {
      try {
        const r = await fetch('/api/poll?after=' + lastId.current, { cache: 'no-store' });
        if (r.status === 401) { location.href = '/login'; return; }
        if (!r.ok) throw new Error('poll');
        const p: { version: number; scans: ScanRow[] } = await r.json();
        setOnline(true);
        if (p.version !== version.current) { await load(); return; }
        if (p.scans.length) {
          lastId.current = Math.max(lastId.current, ...p.scans.map(s => s.id));
          setScans(prev => { const ids = new Set(prev.map(s => s.id)); return [...prev, ...p.scans.filter(s => !ids.has(s.id))]; });
        }
      } catch { setOnline(false); }
    }, 2500);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(''), 4000); return () => clearTimeout(t); }, [msg]);

  const manifest = useMemo(() => new Map<string, Parcel>((state?.manifest || []).map(p => [p.code, p])), [state]);
  const rules = useMemo(() => state ? compileRules(state.settings.rules, state.settings.routes).rules : [], [state]);
  const routes = state?.settings.routes || [];
  const R = (id: string | null) => routes.find(r => r.id === id);

  // Stuurt een scan naar de server; mislukt het, dan komt hij in de wachtrij
  const send = useCallback(async (code: string): Promise<{ scan?: ScanRow; duplicate?: ScanRow } | null> => {
    try {
      const r = await fetch('/api/scan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code }) });
      if (r.status === 401) { location.href = '/login'; return null; }
      if (!r.ok) throw new Error('scan');
      setOnline(true);
      return await r.json();
    } catch {
      setOnline(false);
      setPending(p => { const n = [...p, code]; localStorage.setItem(PENDING_KEY, JSON.stringify(n)); return n; });
      return null;
    }
  }, []);

  // Wachtrij opnieuw proberen zodra er weer verbinding is
  useEffect(() => {
    if (!online || !pending.length) return;
    const [first, ...rest] = pending;
    setPending(rest); localStorage.setItem(PENDING_KEY, JSON.stringify(rest));
    send(first).then(res => { if (res?.scan) setScans(prev => prev.some(s => s.id === res.scan!.id) ? prev : [...prev, res.scan!]); });
  }, [online, pending, send]);

  const scan = useCallback(async (raw: string) => {
    if (!state || !raw.trim()) return;
    const r = sortParcel(raw, manifest, rules);
    const prev = !r.manual && scans.find(s => s.code === r.code);
    setShown({ ...r, dupBy: prev ? prev.scanned_by : undefined, pending: !prev });
    beep(r.status === 'ok' && !prev);
    if (prev) return;
    const res = await send(r.code);
    if (!res) { setShown(s => s && s.code === r.code ? { ...s, pending: false } : s); return; }
    if (res.duplicate) {
      setShown(s => s && s.code === r.code ? { ...s, dupBy: res.duplicate!.scanned_by, pending: false } : s);
      beep(false);
    } else if (res.scan) {
      setShown(s => s && s.code === r.code ? { ...s, pending: false } : s);
      setScans(prev => prev.some(s => s.id === res.scan!.id) ? prev : [...prev, res.scan!]);
    }
  }, [state, manifest, rules, scans, send]);

  async function undo() {
    const mine = [...scans].reverse().find(s => s.device === state?.me.device);
    if (!mine) { setMsg('Je hebt nog niets gescand'); return; }
    const r = await fetch('/api/scan?id=' + mine.id, { method: 'DELETE' });
    if (r.ok) { setScans(p => p.filter(s => s.id !== mine.id)); setShown(null); setMsg('Je laatste scan is verwijderd'); }
    else setMsg('Ongedaan maken lukte niet');
  }

  // Overzicht per route
  const stats = useMemo(() => {
    const exp: Record<string, number> = {}, done: Record<string, number> = {}, per: Record<string, number> = {};
    for (const p of manifest.values()) { const id = routeFor(rules, p.postcode)?.route || '?'; exp[id] = (exp[id] || 0) + 1; }
    let ok = 0, prob = 0;
    for (const s of scans) { if (s.status === 'ok' && s.route) { done[s.route] = (done[s.route] || 0) + 1; ok++; } else prob++; per[s.scanned_by] = (per[s.scanned_by] || 0) + 1; }
    return { exp, done, per, ok, prob };
  }, [manifest, rules, scans]);

  const missing = useMemo(() => {
    if (!missFor) return [];
    const doneCodes = new Set(scans.map(s => s.code));
    return [...manifest.values()].filter(p => !doneCodes.has(p.code) && routeFor(rules, p.postcode)?.route === missFor);
  }, [missFor, manifest, rules, scans]);

  if (!state) return <main className="wrap"><p>{online ? 'Laden…' : 'Geen verbinding met de server. Probeer het opnieuw.'}</p></main>;

  const rt = shown ? R(shown.route) : undefined;
  return (
    <>
      <header className="top"><div className="wrap">
        <h1>Pakket Sorteer</h1>
        <div className="row">
          <span className={'pill ' + (online ? 'ok' : 'warn')}>{online ? 'Live' : 'Offline'}{pending.length ? ` · ${pending.length} wachten` : ''}</span>
          <span className="small">{state.me.name}</span>
          {state.me.role === 'admin' && <a className="btn" href="/beheer">Beheer</a>}
          <button onClick={async () => { await fetch('/api/logout', { method: 'POST' }); location.href = '/login'; }}>Uitloggen</button>
        </div>
      </div></header>

      <main className="wrap sort">
        <div>
          <form className="scanf" autoComplete="off" onSubmit={e => { e.preventDefault(); const v = inputRef.current!.value; inputRef.current!.value = ''; scan(v); if (!cam) inputRef.current!.focus(); }}>
            <input ref={inputRef} placeholder="Scan barcode of typ postcode" aria-label="Scan of postcode" autoFocus enterKeyHint="go" autoCapitalize="characters" spellCheck={false} />
            <button className="pri">OK</button>
          </form>
          <div className="row" style={{ marginBottom: 12 }}>
            <button type="button" onClick={() => setCam(c => !c)}>{cam ? 'Camera uit' : 'Scannen met camera'}</button>
            <button type="button" onClick={undo}>Laatste ongedaan</button>
            <a className="btn" href="/api/report">Rapport (Excel)</a>
          </div>
          {cam && <Camera onCode={scan} />}

          <div className={'res' + (shown ? ' on' : '')} aria-live="assertive"
            style={shown ? { background: shown.status === 'ok' && rt ? rt.color : '#13242e' } : undefined}>
            {!shown && <><div className="mid" style={{ fontSize: 'clamp(26px,5vw,44px)' }}>Klaar om te scannen</div><div className="meta">Scan een pakketje of typ een postcode.</div></>}
            {shown && shown.status === 'ok' && rt && <>
              <div className="big">{rt.name}</div>
              {shown.vak && <div className="vak">VAK {shown.vak}</div>}
              <div className="meta">{shown.stop ? `Stop ${shown.stop} · ` : ''}{shown.postcode}{shown.address ? ' · ' + shown.address : ''}</div>
            </>}
            {shown && shown.status === 'unknown' && <>
              <div className="mid">Onbekend</div>
              <div className="meta">Code {shown.code} staat niet in de lijst.<br />Typ de postcode van het label.</div>
              <div className="flag">Apart leggen</div>
            </>}
            {shown && shown.status === 'noroute' && <>
              <div className="mid">Geen route</div>
              <div className="meta">Postcode {shown.postcode} hoort bij geen enkele route.</div>
              <div className="flag">Apart leggen</div>
            </>}
            {shown?.dupBy && <div className="flag">Al gescand door {shown.dupBy}</div>}
            {shown?.manual && <div className="flag">Postcode handmatig</div>}
          </div>
          {msg && <p className="small">{msg}</p>}
        </div>

        <aside>
          <div className="panel">
            <h2>{manifest.size ? `${stats.ok} van ${manifest.size} gesorteerd` : `${stats.ok} gesorteerd`}</h2>
            {!manifest.size && <p className="small">Er is nog geen zendingslijst geladen. Postcodes typen werkt wel.</p>}
            {routes.map(r => {
              const n = stats.done[r.id] || 0, e = stats.exp[r.id] || 0, pct = e ? Math.min(100, n / e * 100) : n ? 100 : 0;
              return (
                <div className="rt" key={r.id}>
                  <div className="lab"><span><span className="dot" style={{ background: r.color, verticalAlign: -2 }} /> {r.name}</span><span>{n}{e ? ` / ${e}` : ''}</span></div>
                  <div className="bar"><i style={{ width: pct + '%', background: r.color }} /></div>
                  {e > n && <button className="link" onClick={() => setMissFor(missFor === r.id ? null : r.id)}>{missFor === r.id ? 'Verberg' : `Toon ${e - n} nog niet gescand`}</button>}
                </div>
              );
            })}
            {stats.exp['?'] ? <p className="small">{stats.exp['?']} pakketten in de lijst hebben een postcode zonder route.</p> : null}
            {stats.prob ? <p className="small" style={{ color: 'var(--warn)', fontWeight: 700 }}>{stats.prob} scans apart gelegd</p> : null}
            {Object.keys(stats.per).length > 0 && <p className="small">Per persoon: {Object.entries(stats.per).map(([n, c]) => `${n} ${c}`).join(' · ')}</p>}
            {missFor && <pre className="list">{missing.map(p => [p.code, p.postcode, p.address, p.city].filter(Boolean).join('  ')).join('\n') || 'Alles gescand'}</pre>}
          </div>
          <div className="panel" style={{ marginTop: 16 }}>
            <h2>Laatste scans</h2>
            <ul className="recent">
              {scans.slice(-8).reverse().map(s => { const r = R(s.route); return (
                <li key={s.id}><span className="dot" style={{ background: r?.color || '#888' }} />
                  <b>{r ? r.name + (s.vak ? ' · ' + s.vak : '') : s.status === 'unknown' ? 'Onbekend' : 'Geen route'}</b>
                  <span className="small">{s.code} · {s.scanned_by}</span></li>); })}
              {!scans.length && <li className="small">Nog niets gescand</li>}
            </ul>
          </div>
        </aside>
      </main>
    </>
  );
}
