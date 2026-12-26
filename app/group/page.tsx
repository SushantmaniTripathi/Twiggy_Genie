import { redirect } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { GroupHubClient } from '@/components/group-hub-client';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { getSupabaseAdmin } from '@/lib/db/supabase-admin';
import { listHostGroupOrders } from '@/lib/domain/groups';
import { sanitizeName } from '@/lib/domain/sanitize';

export const dynamic = 'force-dynamic';

export default async function GroupPage() {
  const session = await getAuthenticatedSession();
  if (!session) redirect('/login');
  if (!session.profile) redirect('/profile');

  const admin = getSupabaseAdmin();
  const [{ data: rests }, groups] = await Promise.all([
    admin
      .from('restaurants')
      .select('id, name, cuisine, rating')
      .eq('city', session.profile.city)
      .eq('is_open', true)
      .order('rating', { ascending: false })
      .limit(20),
    listHostGroupOrders(session.userId),
  ]);

  const restaurants = (rests ?? []).map((r) => ({
    id: String(r.id),
    name: sanitizeName(String(r.name)),
    cuisine: sanitizeName(String(r.cuisine), 60),
    rating: Number(r.rating),
  }));

  return (
    <WorkspaceShell email={session.email} sectionLabel="Group Orders">
      <GroupHubClient
        restaurants={restaurants}
        initialGroups={groups}
        city={session.profile.city}
      />
    </WorkspaceShell>
  );
}