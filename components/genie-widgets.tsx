'use client';

import Image from 'next/image';
import { Minus, Plus, RotateCcw, UtensilsCrossed } from 'lucide-react';
import { getDishImagePath, getDishImageStyle, getDishVariantLabel } from '@/lib/domain/dish-images';
import type { CartSummary, OrderSummary } from '@/lib/domain/types';

export interface RestaurantCardItem {
  id: string;
  name: string;
  cuisine: string;
  rating: number;
  eta_minutes: number;
  is_open: boolean;
}

export interface DishCardItem {
  id: string;
  name: string;
  price_rupees: number;
  spice_level: number;
  safe_for_user: boolean;
  blocked_code?: string | null;
}

export function RestaurantChoices({
  restaurants,
  disabled,
  onPick,
}: {
  restaurants: RestaurantCardItem[];
  disabled: boolean;
  onPick: (rest: RestaurantCardItem) => void;
}) {
  if (restaurants.length === 0) return null;
  return (
    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
      {restaurants.slice(0, 6).map((rest) => (
        <button
          key={rest.id}
          type="button"
          disabled={disabled || !rest.is_open}
          onClick={() => onPick(rest)}
          className="hm-btn hm-btn--card min-h-[54px] w-full gap-3 px-3.5 py-2.5 text-left text-xs" style={{ justifyContent: 'space-between' }}
        >
          <span className="min-w-0">
            <span className="block truncate font-semibold text-[var(--color-ink)]">{rest.name}</span>
            <span className="fig block truncate text-[11px] font-normal text-[var(--color-muted)]">
              {rest.cuisine}, {rest.rating}★, {rest.eta_minutes} min{!rest.is_open ? ' (closed)' : ''}
            </span>
          </span>
          <UtensilsCrossed className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted)]" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

export function DishChoices({
  dishes,
  cart,
  busy,
  onSetQty,
}: {
  dishes: DishCardItem[];
  cart: CartSummary;
  busy: boolean;
  onSetQty: (dishId: string, quantity: number, dishName: string) => void;
}) {
  if (dishes.length === 0) return null;
  const qtyByDish = new Map(cart.items.map((i) => [i.dish_id, i.quantity]));

  return (
    <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-3">
      {dishes.slice(0, 6).map((d) => {
        const qty = qtyByDish.get(d.id) ?? 0;
        return (
          <div key={d.id} className="hm-stock-flat flex flex-col overflow-hidden">
            <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-[var(--color-rule)] bg-[var(--color-paper-2)]">
              <Image src={getDishImagePath(d.name)} alt={d.name} width={220} height={165} style={getDishImageStyle(d.id, d.name)} className="h-full w-full object-cover" />
              <span
                title={d.safe_for_user ? 'Fits your diet and allergy settings' : d.blocked_code === 'RESTAURANT_CLOSED' ? 'This kitchen is currently closed' : 'Not available for your diet or allergy settings'}
                className="absolute left-1.5 top-1.5 rounded-[4px] px-1.5 py-0.5 text-[10px] font-medium"
                style={{
                  backgroundColor: d.safe_for_user ? 'var(--color-safe-bg)' : 'var(--color-danger-bg)',
                  color: d.safe_for_user ? 'var(--color-safe-ink)' : 'var(--color-danger-ink)',
                }}
              >
                {d.safe_for_user ? 'Safe' : d.blocked_code === 'RESTAURANT_CLOSED' ? 'Closed' : 'Not available'}
              </span>
              {getDishVariantLabel(d.name) ? (
                <span className="absolute right-1.5 top-1.5 rounded-[4px] bg-black/65 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-[2px]">
                  {getDishVariantLabel(d.name)}
                </span>
              ) : null}
            </div>
            <div className="flex flex-1 flex-col gap-1.5 p-2 text-xs">
              <p className="line-clamp-2 font-medium leading-snug text-[var(--color-ink)]">{d.name}</p>
              <p className="fig text-[11px] text-[var(--color-muted)]">₹{d.price_rupees}, spice {d.spice_level}/5</p>
              <div className="mt-auto pt-1">
                {qty > 0 ? (
                  <div className="flex items-center justify-between gap-1 rounded-[6px] border border-[var(--color-rule-2)] bg-[var(--color-paper)] p-0.5">
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Decrease ${d.name}`}
                      onClick={() => onSetQty(d.id, qty - 1, d.name)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--color-ink)] hover:bg-[var(--color-paper-2)] disabled:opacity-50"
                    >
                      <Minus className="h-3 w-3" aria-hidden="true" />
                    </button>
                    <span className="fig text-xs font-medium text-[var(--color-ink)]">{qty}</span>
                    <button
                      type="button"
                      disabled={busy}
                      aria-label={`Increase ${d.name}`}
                      onClick={() => onSetQty(d.id, qty + 1, d.name)}
                      className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--color-ink)] hover:bg-[var(--color-paper-2)] disabled:opacity-50"
                    >
                      <Plus className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy || !d.safe_for_user}
                    onClick={() => onSetQty(d.id, 1, d.name)}
                    className={`hm-btn min-h-[32px] w-full px-2 text-xs ${d.safe_for_user ? 'hm-btn--ink' : 'hm-btn--card'}`}
                  >
                    {d.safe_for_user ? 'Add' : d.blocked_code === 'RESTAURANT_CLOSED' ? 'Closed' : 'Unavailable'}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function OrderHistoryList({
  orders,
  loading,
  reorderBusyId,
  onTrack,
  onReorder,
}: {
  orders: OrderSummary[];
  loading: boolean;
  reorderBusyId: string | null;
  onTrack: (order: OrderSummary) => void;
  onReorder: (order: OrderSummary) => void;
}) {
  if (loading) {
    return <p className="py-8 text-center text-xs text-[var(--color-muted)]">Loading order history…</p>;
  }
  if (orders.length === 0) {
    return <p className="py-8 text-center text-xs text-[var(--color-muted)]">No orders placed yet. Your past orders will show here.</p>;
  }
  return (
    <ul className="space-y-2.5">
      {orders.map((order) => {
        const firstDish = order.items[0]?.name ?? 'Masala Dosa';
        const placed = new Date(order.placed_at).toLocaleString('en-IN', {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        });
        return (
          <li key={order.id} className="hm-stock-flat space-y-2 p-3 text-xs">
            <div className="flex items-start gap-2.5">
              <Image src={getDishImagePath(firstDish)} alt={firstDish} width={48} height={36} className="h-9 w-12 shrink-0 rounded-[5px] border border-[var(--color-rule)] object-cover" />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                  <p className="truncate font-semibold text-[var(--color-ink)]">{order.restaurant_name}</p>
                  <span className="fig shrink-0 font-medium text-[var(--color-ink)]">₹{order.total_rupees}</span>
                </div>
                <p className="truncate text-[11px] text-[var(--color-muted)]">
                  {order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                </p>
                <p className="fig mt-0.5 text-[11px] text-[var(--color-muted)]">
                  {order.status.replaceAll('_', ' ').toLowerCase()}, {placed}
                </p>
              </div>
            </div>
            <div className="flex gap-1.5">
              <button type="button" onClick={() => onTrack(order)} className="hm-btn hm-btn--card min-h-[32px] flex-1 px-2 text-xs">
                Track
              </button>
              <button
                type="button"
                disabled={reorderBusyId !== null}
                onClick={() => onReorder(order)}
                className="hm-btn hm-btn--ink min-h-[32px] flex-1 px-2 text-xs"
              >
                <RotateCcw className="h-3 w-3" aria-hidden="true" />
                {reorderBusyId === order.id ? 'Checking…' : 'Reorder'}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
