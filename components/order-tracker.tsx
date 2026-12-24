'use client';

import { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Clock, XCircle } from 'lucide-react';
import type { OrderSummary } from '@/lib/domain/types';

const STATUS_LABELS: Record<string, string> = {
  PLACED: 'Placed',
  ACCEPTED: 'Accepted',
  PREPARING: 'Preparing',
  OUT_FOR_DELIVERY: 'Out for delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
};

export function OrderTracker({
  initialOrder,
  onOrderUpdated,
}: {
  initialOrder: OrderSummary;
  onOrderUpdated?: (order: OrderSummary) => void;
}) {
  const [order, setOrder] = useState<OrderSummary>(initialOrder);
  const [streamState, setStreamState] = useState<'connecting' | 'live' | 'error'>('connecting');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const isTerminal = order.status === 'DELIVERED' || order.status === 'CANCELLED';

  useEffect(() => {
    if (isTerminal) return;

    let source: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const connect = () => {
      if (disposed) return;
      source = new EventSource(`/api/orders/${encodeURIComponent(order.id)}/stream`);

      source.addEventListener('status', (ev) => {
        try {
          const updated = JSON.parse((ev as MessageEvent).data) as OrderSummary;
          setOrder(updated);
          onOrderUpdated?.(updated);
          setStreamState('live');
        } catch {
          // Ignore malformed frame.
        }
      });

      source.addEventListener('reconnect', () => {
        source?.close();
        if (!disposed) {
          reconnectTimer = setTimeout(connect, 500);
        }
      });

      source.addEventListener('done', () => {
        source?.close();
      });

      source.onerror = () => {
        source?.close();
        if (!disposed) {
          setStreamState('error');
          reconnectTimer = setTimeout(connect, 2500);
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      source?.close();
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, [order.id, isTerminal, onOrderUpdated]);

  async function handleCancel() {
    setCancelBusy(true);
    setCancelError(null);
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(order.id)}/cancel`, {
        method: 'POST',
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setCancelError(json?.error?.message ?? 'Unable to cancel order.');
        return;
      }
      setOrder(json as OrderSummary);
      onOrderUpdated?.(json as OrderSummary);
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'Unable to cancel order.');
    } finally {
      setCancelBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-stone-500">Live order</p>
          <p className="truncate text-sm font-semibold text-stone-900">{order.restaurant_name}</p>
        </div>
        <span
          aria-live="polite"
          className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
            order.status === 'CANCELLED'
              ? 'bg-red-100 text-red-800'
              : order.status === 'DELIVERED'
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-orange-100 text-orange-800'
          }`}
        >
          {order.status === 'CANCELLED' ? (
            <XCircle className="h-3 w-3" aria-hidden="true" />
          ) : (
            <Clock className="h-3 w-3" aria-hidden="true" />
          )}
          {STATUS_LABELS[order.status] ?? order.status}
        </span>
      </div>

      <p className="mt-1 text-xs text-stone-500 tabular-nums">
        ₹{order.total_rupees} · ETA {order.eta_minutes} min ·{' '}
        {isTerminal
          ? 'Complete'
          : streamState === 'live'
            ? 'SSE live'
            : streamState === 'error'
              ? 'Reconnecting…'
              : 'Connecting…'}
      </p>

      <ol className="mt-3 space-y-1.5">
        {order.timeline.map((step) => (
          <li key={step.status} className="flex items-center gap-2 text-xs">
            {step.reached ? (
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            ) : (
              <Circle className="h-3.5 w-3.5 shrink-0 text-stone-300" aria-hidden="true" />
            )}
            <span className={step.reached ? 'font-medium text-stone-900' : 'text-stone-400'}>
              {STATUS_LABELS[step.status] ?? step.status}
            </span>
          </li>
        ))}
      </ol>

      {cancelError ? (
        <p role="alert" className="mt-2 rounded bg-red-50 px-2 py-1 text-xs text-red-700">
          {cancelError}
        </p>
      ) : null}

      {order.can_cancel ? (
        <button
          type="button"
          onClick={handleCancel}
          disabled={cancelBusy}
          className="mt-3 w-full rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
        >
          {cancelBusy ? 'Cancelling…' : 'Cancel order'}
        </button>
      ) : null}
    </div>
  );
}