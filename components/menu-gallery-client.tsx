'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { CITIES } from '@/lib/domain/constants';
import { getDishImageStyle, getDishVariantLabel } from '@/lib/domain/dish-images';
import type { CartSummary } from '@/lib/domain/types';

interface CatalogDish {
  id: string;
  name: string;
  image_url: string;
  restaurant_id: string;
  restaurant_name: string;
  city: string;
  cuisine: string;
  restaurant_open: boolean;
  veg_type: string | null;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price_rupees: number;
  rating: number;
}

export function MenuGalleryClient({
  initialQuery,
  initialRestaurant,
  isLoggedIn,
}: {
  initialQuery?: string;
  initialRestaurant?: string;
  isLoggedIn: boolean;
}) {
  const router = useRouter();
  const [city, setCity] = useState('');
  const [diet, setDiet] = useState('');
  const [query, setQuery] = useState(initialQuery ?? '');
  const [appliedQuery, setAppliedQuery] = useState(initialQuery ?? '');
  const [restaurantFilter, setRestaurantFilter] = useState(initialRestaurant ?? '');
  const [openOnly, setOpenOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [dishes, setDishes] = useState<CatalogDish[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [cart, setCart] = useState<CartSummary | null>(null);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<{ code: string; message: string; dish?: CatalogDish; qty?: number } | null>(null);

  const load = useCallback(async () => {
    const sp = new URLSearchParams();
    if (city) sp.set('city', city);
    if (diet) sp.set('diet', diet);
    if (restaurantFilter) sp.set('restaurant', restaurantFilter);
    if (appliedQuery.trim()) sp.set('query', appliedQuery.trim());
    if (openOnly) sp.set('openOnly', 'true');
    sp.set('page', String(page));
    sp.set('pageSize', '12');

    const res = await fetch(`/api/catalog?${sp.toString()}`, { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error?.message ?? 'Could not load dishes.');
    return json as { total: number; hasMore: boolean; dishes: CatalogDish[] };
  }, [city, diet, restaurantFilter, appliedQuery, openOnly, page]);

  useEffect(() => {
    let active = true;
    void load()
      .then((json) => {
        if (!active) return;
        setDishes(json.dishes);
        setTotal(json.total);
        setHasMore(json.hasMore);
        setError(null);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load catalog.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [load]);

  // Sync live cart quantities on mount when signed in
  useEffect(() => {
    if (!isLoggedIn) return;
    let active = true;
    fetch('/api/cart', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: CartSummary | null) => {
        if (active && data) setCart(data);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [isLoggedIn]);

  function onSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setPage(1);
    setAppliedQuery(query);
  }

  async function setDishQty(dish: CatalogDish, quantity: number, replace = false) {
    if (!isLoggedIn) {
      router.push('/login');
      return;
    }
    const safeQty = Math.max(0, Math.min(50, quantity));
    setAddingId(dish.id);
    setActionErr(null);
    try {
      const res = await fetch('/api/cart/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dishId: dish.id, quantity: safeQty, ...(replace ? { replace: true } : {}) }),
      });
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        const code = String(json?.error?.code ?? 'BLOCKED');
        const message = String(json?.error?.message ?? 'Could not update cart item.');
        setActionErr({
          code,
          message,
          dish: code === 'DIFFERENT_RESTAURANT' ? dish : undefined,
          qty: safeQty || 1,
        });
        return;
      }
      setCart(json as CartSummary);
    } catch {
      setActionErr({ code: 'NETWORK_ERROR', message: 'Could not reach server. Please retry.' });
    } finally {
      setAddingId(null);
    }
  }

  const qtyByDish = new Map((cart?.items ?? []).map((i) => [i.dish_id, i.quantity]));

  return (
    <div className={`space-y-6 ${cart && cart.item_count > 0 ? 'pb-24' : ''}`}>
      <form onSubmit={onSearchSubmit} className="hm-stock grid gap-3 p-4 md:grid-cols-[1.4fr_1fr_1fr_auto_auto] md:items-end">
        <div>
          <label htmlFor="cat-search" className="block text-xs font-medium text-[var(--color-ink)]">Search dish</label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-2.5 top-3 h-4 w-4 text-[var(--color-muted)]" aria-hidden="true" />
            <input
              id="cat-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Masala Dosa, Biryani, Brownie…"
              className="hm-input min-h-[40px] w-full pl-8 pr-3 text-sm"
            />
          </div>
        </div>
        <div>
          <label htmlFor="cat-city" className="block text-xs font-medium text-[var(--color-ink)]">City</label>
          <select
            id="cat-city"
            value={city}
            onChange={(e) => { setLoading(true); setPage(1); setCity(e.target.value); }}
            className="hm-input mt-1 min-h-[40px] w-full px-2.5 text-sm"
          >
            <option value="">All 6 cities</option>
            {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="cat-diet" className="block text-xs font-medium text-[var(--color-ink)]">Diet filter</label>
          <select
            id="cat-diet"
            value={diet}
            onChange={(e) => { setLoading(true); setPage(1); setDiet(e.target.value); }}
            className="hm-input mt-1 min-h-[40px] w-full px-2.5 text-sm"
          >
            <option value="">All diets</option>
            <option value="veg">Veg</option>
            <option value="jain">Jain-friendly</option>
            <option value="eggetarian">Eggetarian</option>
            <option value="nonveg">Non-veg</option>
          </select>
        </div>
        <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 px-1 text-xs font-medium text-[var(--color-ink)]">
          <input
            type="checkbox"
            checked={openOnly}
            onChange={(e) => { setLoading(true); setPage(1); setOpenOnly(e.target.checked); }}
            className="h-4 w-4 accent-[var(--color-board)]"
          />
          Open only
        </label>
        <button type="submit" className="hm-btn hm-btn--ink min-h-[40px] px-4 text-sm">
          Filter
        </button>
      </form>

      {actionErr ? (
        <div
          role="alert"
          className="hm-stock flex flex-wrap items-center justify-between gap-3 p-4 text-sm"
          style={{
            backgroundColor: actionErr.code === 'DIFFERENT_RESTAURANT' ? 'var(--color-warn-bg)' : 'var(--color-danger-bg)',
            color: actionErr.code === 'DIFFERENT_RESTAURANT' ? 'var(--color-warn-ink)' : 'var(--color-danger-ink)',
          }}
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="fig text-xs font-semibold">{actionErr.code}</p>
              <p className="font-medium">{actionErr.message}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {actionErr.dish ? (
              <button
                type="button"
                disabled={addingId !== null}
                onClick={() => void setDishQty(actionErr.dish!, actionErr.qty ?? 1, true)}
                className="hm-btn hm-btn--ink min-h-[36px] px-3 text-xs"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Replace cart &amp; add
              </button>
            ) : (
              <Link href="/genie" className="hm-btn hm-btn--card min-h-[36px] px-3 text-xs">
                Ask Genie for safe option
              </Link>
            )}
            <button type="button" onClick={() => setActionErr(null)} className="hm-btn hm-btn--card min-h-[36px] px-3 text-xs">
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-muted)]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="fig tabular-nums">{total.toLocaleString('en-IN')} dishes matched, page {page}</span>
          {restaurantFilter ? (
            <button
              type="button"
              onClick={() => { setLoading(true); setPage(1); setRestaurantFilter(''); }}
              className="hm-tag px-2.5 py-0.5 text-xs hover:bg-[var(--color-paper-2)]"
            >
              Restaurant {restaurantFilter} ×
            </button>
          ) : null}
        </div>
        <Link href="/credits" className="underline underline-offset-4 hover:text-[var(--color-paid-ink)]">
          Photo credits
        </Link>
      </div>

      {error ? (
        <div role="alert" className="hm-stock p-4 text-sm font-medium" style={{ backgroundColor: 'var(--color-danger-bg)', color: 'var(--color-danger-ink)' }}>{error}</div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="hm-stock h-72 animate-pulse bg-[var(--color-paper-2)]" />)}
        </div>
      ) : dishes.length === 0 ? (
        <div className="hm-stock p-10 text-center text-sm text-[var(--color-muted)]">
          No dishes match those filters. Try clearing your search or city.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {dishes.map((dish) => {
            const qty = qtyByDish.get(dish.id) ?? 0;
            const isBusy = addingId === dish.id;
            const badgeStyle = dish.jain_friendly || dish.veg_type === 'veg'
              ? { backgroundColor: 'var(--color-safe-bg)', color: 'var(--color-safe-ink)' }
              : dish.veg_type === 'egg'
                ? { backgroundColor: 'var(--color-warn-bg)', color: 'var(--color-warn-ink)' }
                : { backgroundColor: 'var(--color-danger-bg)', color: 'var(--color-danger-ink)' };
            return (
              <article key={dish.id} className="hm-stock flex flex-col overflow-hidden">
                <div className="relative aspect-[4/3] w-full overflow-hidden border-b border-[var(--color-rule)] bg-[var(--color-paper-2)]">
                  <Image src={dish.image_url} alt={dish.name} width={480} height={360} style={getDishImageStyle(dish.id, dish.name)} className="h-full w-full object-cover transition-transform duration-300" />
                  <span className="absolute left-2.5 top-2.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium capitalize" style={badgeStyle}>
                    {dish.jain_friendly ? 'Jain' : dish.veg_type ?? 'unknown'}
                  </span>
                  {!dish.restaurant_open ? (
                    <span className="absolute right-2.5 top-2.5 rounded-full bg-[var(--color-board)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--color-board-type)]">
                      Closed
                    </span>
                  ) : getDishVariantLabel(dish.name) ? (
                    <span className="absolute right-2.5 top-2.5 rounded-full bg-black/65 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur-[2px]">
                      {getDishVariantLabel(dish.name)}
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-1 flex-col gap-2 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="line-clamp-2 text-sm font-semibold leading-snug text-[var(--color-ink)]">{dish.name}</h2>
                    <span className="fig shrink-0 text-sm font-semibold text-[var(--color-ink)]">₹{dish.price_rupees}</span>
                  </div>
                  <p className="truncate text-xs text-[var(--color-muted)]">{dish.restaurant_name}, {dish.city}</p>
                  <div className="fig flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--color-ink-2)]">
                    <span className="rounded-[5px] bg-[var(--color-paper-2)] px-1.5 py-0.5">Spice {dish.spice_level}/5</span>
                    <span className="rounded-[5px] bg-[var(--color-paper-2)] px-1.5 py-0.5">{dish.rating}★</span>
                    {dish.allergens.length > 0 ? (
                      <span className="inline-flex items-center gap-1 rounded-[5px] px-1.5 py-0.5" style={{ backgroundColor: 'var(--color-danger-bg)', color: 'var(--color-danger-ink)' }}>
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        {dish.allergens.join(', ')}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-auto pt-2">
                    {qty > 0 ? (
                      <div className="flex min-h-[38px] items-center justify-between rounded-[10px] border border-[var(--color-board)] bg-[var(--color-paper)] px-1">
                        <button
                          type="button"
                          disabled={addingId !== null}
                          aria-label={`Decrease quantity of ${dish.name}`}
                          onClick={() => void setDishQty(dish, qty - 1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] text-[var(--color-ink)] hover:bg-[var(--color-paper-2)] disabled:opacity-50"
                        >
                          {qty === 1 ? <Trash2 className="h-3.5 w-3.5 text-[var(--color-danger-ink)]" aria-hidden="true" /> : <Minus className="h-3.5 w-3.5" aria-hidden="true" />}
                        </button>
                        <span className="fig inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-ink)]">
                          {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : qty}
                          <span className="text-[11px] font-normal text-[var(--color-muted)]">in cart</span>
                        </span>
                        <button
                          type="button"
                          disabled={addingId !== null}
                          aria-label={`Increase quantity of ${dish.name}`}
                          onClick={() => void setDishQty(dish, qty + 1)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[7px] bg-[var(--color-board)] text-[var(--color-board-type)] hover:bg-[var(--color-board-hover)] disabled:opacity-50"
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={addingId !== null}
                        onClick={() => void setDishQty(dish, 1)}
                        className={`hm-btn min-h-[38px] w-full px-3 text-xs ${dish.restaurant_open ? 'hm-btn--coral' : 'hm-btn--card'}`}
                      >
                        {isBusy ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            Checking…
                          </>
                        ) : dish.restaurant_open ? (
                          <>
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                            Add to cart
                          </>
                        ) : (
                          'Closed'
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between pt-2">
        <button type="button" disabled={page <= 1 || loading} onClick={() => { setLoading(true); setPage((p) => Math.max(1, p - 1)); }} className="hm-btn hm-btn--card min-h-[40px] px-4 text-sm">
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Prev
        </button>
        <span className="fig text-xs text-[var(--color-muted)]">Page {page}</span>
        <button type="button" disabled={!hasMore || loading} onClick={() => { setLoading(true); setPage((p) => p + 1); }} className="hm-btn hm-btn--card min-h-[40px] px-4 text-sm">
          Next
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Sticky floating cart bar so user can add many items manually and continue when ready */}
      {cart && cart.item_count > 0 ? (
        <div className="fixed inset-x-0 bottom-4 z-30 mx-auto max-w-2xl px-4">
          <div className="hm-board flex flex-wrap items-center justify-between gap-3 px-4 py-3 shadow-lg">
            <div className="flex min-w-0 items-center gap-3">
              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 text-[var(--color-board-type)]">
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="fig text-sm font-semibold text-[var(--color-board-type)]">
                  {cart.item_count} item(s) · ₹{cart.total_rupees}
                </p>
                <p className="truncate text-xs text-[var(--color-board-muted)]">
                  {cart.restaurant?.name ?? 'Your cart'}
                </p>
              </div>
            </div>
            <Link href="/genie" className="hm-btn hm-btn--coral min-h-[38px] shrink-0 px-4 text-xs font-semibold">
              Continue to cart
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      ) : null}
    </div>
  );
}
