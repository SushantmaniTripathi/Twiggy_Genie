import { redirect } from 'next/navigation';
import { WorkspaceShell } from '@/components/workspace-shell';
import { OrdersPageClient } from '@/components/orders-page-client';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { getDomainService } from '@/lib/domain';

export const dynamic = 'force-dynamic';

export default async function OrdersPage() {
  const session = await getAuthenticatedSession();
  if (!session) redirect('/login');
  const orders = await getDomainService().listOrders(session.userId, 20);
  return (
    <WorkspaceShell email={session.email} sectionLabel="Orders">
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--color-ink)]">Orders</h1>
          <p className="text-sm text-[var(--color-muted)]">
            Track live order status updates, cancel eligible orders, or reorder safely with live diet and allergen checks.
          </p>
        </div>
        <OrdersPageClient initialOrders={orders} />
      </main>
    </WorkspaceShell>
  );
}