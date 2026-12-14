'use client';
import { useEffect, useRef, useState } from 'react';

/** Camera-scanner. Leest barcodes en QR-codes met de achtercamera. */
export default function Camera({ onCode }: { onCode: (code: string) => void }) {
  const cb = useRef(onCode);
  cb.current = onCode;
  const [err, setErr] = useState('');

  useEffect(() => {
    let stopped = false;
    let scanner: import('html5-qrcode').Html5Qrcode | null = null;
    let last = '', lastAt = 0;
    (async () => {
      const { Html5Qrcode, Html5QrcodeSupportedFormats: F } = await import('html5-qrcode');
      if (stopped) return;
      scanner = new Html5Qrcode('ps-camera', {
        verbose: false,
        formatsToSupport: [F.CODE_128, F.CODE_39, F.CODE_93, F.EAN_13, F.EAN_8, F.ITF, F.UPC_A, F.QR_CODE, F.DATA_MATRIX],
        useBarCodeDetectorIfSupported: true,
      });
      try {
        await scanner.start({ facingMode: 'environment' }, { fps: 12, qrbox: (w, h) => ({ width: Math.floor(w * 0.9), height: Math.floor(Math.min(h * 0.6, w * 0.5)) }) },
          text => {
            const now = Date.now();
            if (text === last && now - lastAt < 3000) return; // zelfde pakket niet dubbel
            last = text; lastAt = now;
            cb.current(text);
          }, () => {});
        if (stopped) scanner.stop().catch(() => {});
      } catch {
        setErr('Camera starten lukte niet. Geef de browser toestemming voor de camera.');
      }
    })();
    return () => { stopped = true; if (scanner?.isScanning) scanner.stop().catch(() => {}); };
  }, []);

  return (
    <div className="cam">
      <div id="ps-camera" style={{ width: '100%' }} />
      {err && <p style={{ color: '#fff', padding: 12, margin: 0 }}>{err}</p>}
    </div>
  );
}
