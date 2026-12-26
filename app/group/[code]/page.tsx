import { WorkspaceShell } from '@/components/workspace-shell';
import { GroupRoomClient } from '@/components/group-room-client';
import { getAuthenticatedSession } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function GroupCodePage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const [{ code }, session] = await Promise.all([
    params,
    getAuthenticatedSession().catch(() => null),
  ]);

  return (
    <WorkspaceShell email={session?.email ?? null} sectionLabel={`Group · ${code}`}>
      <GroupRoomClient code={code} currentUserId={session?.userId ?? null} />
    </WorkspaceShell>
  );
}