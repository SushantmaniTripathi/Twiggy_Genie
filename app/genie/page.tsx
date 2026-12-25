import { redirect } from 'next/navigation';
import { AppNav } from '@/components/app-nav';
import { GenieClient } from '@/components/genie-client';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { getDomainService } from '@/lib/domain';

export const dynamic = 'force-dynamic';

export default async function GeniePage({
  searchParams,
}: {
  searchParams: Promise<{ added?: string }>;
}) {
  const session = await getAuthenticatedSession();
  if (!session) redirect('/login');
  if (!session.profile) redirect('/profile');

  const domain = getDomainService();
  const [initialCart, initialOrders, sp] = await Promise.all([
    domain.viewCart(session.userId),
    domain.listOrders(session.userId, 20),
    searchParams,
  ]);

  return (
    <div className="min-h-screen">
      <AppNav email={session.email} />
      <GenieClient
        profile={session.profile}
        initialCart={initialCart}
        initialOrders={initialOrders}
        addedDishName={typeof sp.added === 'string' && sp.added.trim() ? sp.added.trim().slice(0, 80) : null}
      />
    </div>
  );
}
