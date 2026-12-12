import type { Metadata } from 'next';
import { CommitteePortalClient } from '@/components/committee/CommitteePortalClient';

export const metadata: Metadata = {
  title: 'Ruang Panitia — MEPlan',
  description:
    'Portal kolaborasi panitia acara di MEPlan: rundown, susunan panitia, denah venue, dan draft bacaan MC.',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function CommitteePortalTokenPage({
  params,
}: {
  params: Promise<{ token: string }> | { token: string };
}) {
  const resolved = await Promise.resolve(params);
  const token = decodeURIComponent(resolved?.token || '');
  return <CommitteePortalClient initialToken={token} />;
}
