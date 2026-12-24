import { redirect } from 'next/navigation';
import { AppNav } from '@/components/app-nav';
import { ProfileClient } from '@/components/profile-client';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { getDomainService } from '@/lib/domain';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const session = await getAuthenticatedSession();
  if (!session) redirect('/login');

  const tokens = await getDomainService().listMcpTokens(session.userId);

  return (
    <div className="min-h-screen">
      <AppNav email={session.email} />
      <ProfileClient initialProfile={session.profile} initialTokens={tokens} />
    </div>
  );
}