'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { OrderHistoryList } from '@/components/genie-widgets';
import { OrderTracker } from '@/components/order-tracker';
import type { OrderSummary } from '@/lib/domain/types';

export function OrdersPageClient({ initialOrders }: { initialOrders: OrderSummary[] }) {
  const router = useRouter();
  const [orders, setOrders] = useState<OrderSummary[]>(initialOrders);
  const [selected, setSelected] = useState<OrderSummary | null>(initialOrders[0] ?? null);
  const [loading, setLoading] = useState(false);
  const [reorderBusyId, setReorderBusyId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function refresh() {
    setLoading(true);
    try {
      const r = await fetch('/api/orders', { cache: 'no-store' });
      if (r.ok) {
        const j = (await r.json()) as { orders?: OrderSummary[] };
        if (Array.isArray(j.orders)) setOrders(j.orders);
      }
    } finally {
      setLoading(false);
    }
  }

  function handleUpdated(updated: OrderSummary) {
    setSelected(updated);
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
  }

  async function reorder(order: OrderSummary) {
    setReorderBusyId(order.id);
    setErr(null);
    try {
      for (let i = 0; i < order.items.length; i += 1) {
        const it = order.items[i]!;
        const res = await fetch('/api/cart/items', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ dishId: it.dish_id, quantity: it.quantity, replace: i === 0 }),
        });
        const json = await res.json().catch(() => null);
        if (!res.ok) {
          setErr(json?.error?.message ?? 'Reorder blocked by safety guardrail.');
          return;
        }
      }
      router.push('/genie');
      router.refresh();
    } finally {
      setReorderBusyId(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
      <section className="hm-stock p-5">
        <div className="mb-4 flex items-center justify-between border-b border-[var(--color-rule)] pb-3">
          <h2 className="text-base font-semibold text-[var(--color-ink)]">Order history</h2>
          <button type="button" onClick={() => void refresh()} className="text-xs font-medium text-[var(--color-paid-ink)] underline underline-offset-2">
            Refresh
          </button>
        </div>
        {err ? (
          <p role="alert" className="mb-3 rounded-[6px] px-3 py-2 text-xs font-medium" style={{ backgroundColor: 'var(--color-danger-bg)', color: 'var(--color-danger-ink)' }}>
            {err}
          </p>
        ) : null}
        <OrderHistoryList
          orders={orders}
          loading={loading}
          reorderBusyId={reorderBusyId}
          onTrack={(o) => setSelected(o)}
          onReorder={(o) => void reorder(o)}
        />
      </section>

      <aside className="space-y-4">
        {selected ? (
          <OrderTracker key={selected.id} initialOrder={selected} onOrderUpdated={handleUpdated} />
        ) : (
          <div className="hm-stock p-6 text-center text-sm text-[var(--color-muted)]">
            No active order selected. Place an order in Genie or the Menu gallery to track it live.
          </div>
        )}
      </aside>
    </div>
  );
}
