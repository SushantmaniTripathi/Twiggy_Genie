import { WorkspaceShell } from '@/components/workspace-shell';
import { MenuGalleryClient } from '@/components/menu-gallery-client';
import { getAuthenticatedSession } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function MenuPage({
  searchParams,
}: {
  searchParams: Promise<{ query?: string; restaurant?: string }>;
}) {
  const [session, sp] = await Promise.all([
    getAuthenticatedSession().catch(() => null),
    searchParams,
  ]);

  return (
    <WorkspaceShell email={session?.email ?? null} sectionLabel="Menu">
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="space-y-2">
          <span className="hm-tag inline-flex bg-[var(--color-paper-2)] px-2.5 py-0.5 fig text-xs">
            Real photos on all 3,000 menu items
          </span>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--color-ink)] sm:text-4xl">Menu Gallery</h1>
          <p className="max-w-2xl text-sm text-[var(--color-muted)]">
            Browse every dish across 120 restaurants in 6 cities with live open/closed status, allergens, spice level, and verified local food photography.
          </p>
        </div>
        <MenuGalleryClient initialQuery={sp.query} initialRestaurant={sp.restaurant} isLoggedIn={Boolean(session?.userId)} />
      </main>
    </WorkspaceShell>
  );
}