import { redirect } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { ProfileClient } from '@/components/profile-client';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { getDomainService } from '@/lib/domain';

export const dynamic = 'force-dynamic';

export default async function ProfilePage() {
  const session = await getAuthenticatedSession();
  if (!session) redirect('/login');

  const tokens = await getDomainService().listMcpTokens(session.userId);

  return (
    <WorkspaceShell email={session.email} sectionLabel="Profile & Tokens">
      <ProfileClient initialProfile={session.profile} initialTokens={tokens} />
    </WorkspaceShell>
  );
}