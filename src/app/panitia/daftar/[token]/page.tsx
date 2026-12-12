import type { Metadata } from 'next';
import { CommitteeSelfRegisterClient } from '@/components/committee/CommitteeSelfRegisterClient';

export const metadata: Metadata = {
  title: 'Daftar Sebagai Panitia Acara — MEPlan',
  description:
    'Formulir pendaftaran panitia acara resmi MEPlan. Ajukan akun tim Anda dan tunggu persetujuan pemilik acara.',
  robots: {
    index: false,
    follow: false,
  },
};

export default async function CommitteeSelfRegisterPage({
  params,
}: {
  params: Promise<{ token: string }> | { token: string };
}) {
  const resolved = await Promise.resolve(params);
  const token = decodeURIComponent(resolved?.token || '');
  return <CommitteeSelfRegisterClient inviteToken={token} />;
}
