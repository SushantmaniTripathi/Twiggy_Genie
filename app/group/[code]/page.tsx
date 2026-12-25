import { AppNav } from '@/components/app-nav';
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
    <div className="min-h-screen">
      <AppNav email={session?.email ?? null} />
      <GroupRoomClient code={code} currentUserId={session?.userId ?? null} />
    </div>
  );
}