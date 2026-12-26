import { WorkspaceShell } from '@/components/workspace-shell';
import { RestaurantsClient } from '@/components/restaurants-client';
import { getAuthenticatedSession } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function RestaurantsPage() {
  const session = await getAuthenticatedSession().catch(() => null);
  return (
    <WorkspaceShell email={session?.email ?? null} sectionLabel="Restaurants">
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--color-ink)]">Restaurants</h1>
          <p className="max-w-2xl text-sm text-[var(--color-muted)]">
            Explore all 120 kitchens across 6 Indian cities with live open status, hours, ratings, and direct links to each photo menu.
          </p>
        </div>
        <RestaurantsClient />
      </main>
    </WorkspaceShell>
  );
}