import type { Metadata, Viewport } from 'next';
import '@fontsource/overpass/400.css';
import '@fontsource/overpass/700.css';
import '@fontsource/overpass/800.css';
import '@fontsource/overpass/900.css';
import './globals.css';

export const metadata: Metadata = { title: 'Pakket Sorteer', description: 'Pakketten snel sorteren per route' };
export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#bfe3ee' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="nl">
      <body>{children}</body>
    </html>
  );
}
