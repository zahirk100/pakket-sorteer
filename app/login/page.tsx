'use client';
import { useState } from 'react';

export default function Login() {
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr('');
    const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, code }) });
    if (r.ok) { location.href = '/'; return; }
    setErr((await r.json().catch(() => ({}))).error || 'Inloggen mislukt');
    setBusy(false);
  }
  return (
    <main className="wrap">
      <form className="panel login" onSubmit={submit}>
        <h1 style={{ marginBottom: 16 }}>Pakket Sorteer</h1>
        <label>Jouw naam<input value={name} onChange={e => setName(e.target.value)} autoComplete="name" required /></label>
        <label>Depotcode<input value={code} onChange={e => setCode(e.target.value)} type="password" inputMode="text" required /></label>
        {err && <p style={{ color: 'var(--warn)', fontWeight: 700 }}>{err}</p>}
        <button className="pri" disabled={busy} style={{ width: '100%' }}>{busy ? 'Bezig…' : 'Start met sorteren'}</button>
      </form>
    </main>
  );
}
