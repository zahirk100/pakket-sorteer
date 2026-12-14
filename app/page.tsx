import { redirect } from 'next/navigation';
import { getSession } from '../lib/backend';
import Sorter from '../components/Sorter';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const s = await getSession();
  if (!s) redirect('/login');
  return <Sorter />;
}
