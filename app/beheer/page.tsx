import { redirect } from 'next/navigation';
import { getSession } from '../../lib/backend';
import Admin from '../../components/Admin';

export const dynamic = 'force-dynamic';

export default async function Beheer() {
  const s = await getSession();
  if (!s) redirect('/login');
  if (s.role !== 'admin') redirect('/');
  return <Admin />;
}
