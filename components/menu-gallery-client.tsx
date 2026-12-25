'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Loader2, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { CITIES } from '@/lib/domain/constants';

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
  isLoggedIn,
}: {
  initialQuery?: string;
  isLoggedIn: boolean;
}) {
  const router = useRouter();
  const [city, setCity] = useState('');
  const [diet, setDiet] = useState('');
  const [query, setQuery] = useState(initialQuery ?? '');
  const [appliedQuery, setAppliedQuery] = useState(initialQuery ?? '');
  const [openOnly, setOpenOnly] = useState(false);
  const [page, setPage] = useState(1);

  const [dishes, setDishes] = useState<CatalogDish[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [addingId, setAddingId] = useState<string | null>(null);
  const [actionErr, setActionErr] = useState<{ code: string; message: string; dish?: CatalogDish } | null>(null);

  const load = useCallback(async () => {
    const sp = new URLSearchParams();
    if (city) sp.set('city', city);
    if (diet) sp.set('diet', diet);
    if (appliedQuery.trim()) sp.set('query', appliedQuery.trim());
    if (openOnly) sp.set('openOnly', 'true');
    sp.set('page', String(page));
    sp.set('pageSize', '12');

    const res = await fetch(`/api/catalog?${sp.toString()}`, { cache: 'no-store' });
    const json = await res.json().catch(() => null);
    if (!res.ok) throw new Error(json?.error?.message ?? 'Could not load dishes.');
    return json as { total: number; hasMore: boolean; dishes: CatalogDish[] };
  }, [city, diet, appliedQuery, openOnly, page]);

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

  function onSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setPage(1);
    setAppliedQuery(query);
  }

  async function addDishAndOpenGenie(dish: CatalogDish, replace = false) {
    if (!isLoggedIn) {
      router.push('/login');
      return;
    }
    setAddingId(dish.id);
    setActionErr(null);
    try {
      const res = await fetch('/api/cart/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dishId: dish.id, quantity: 1, ...(replace ? { replace: true } : {}) }),
      });
      if (res.status === 401) {
        router.push('/login');
        return;
      }
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        const code = String(json?.error?.code ?? 'BLOCKED');
        const message = String(json?.error?.message ?? 'Could not add dish to cart.');
        setActionErr({ code, message, dish: code === 'DIFFERENT_RESTAURANT' ? dish : undefined });
        return;
      }
      router.push(`/genie?added=${encodeURIComponent(dish.name)}`);
      router.refresh();
    } catch {
      setActionErr({ code: 'NETWORK_ERROR', message: 'Could not reach server. Please retry.' });
    } finally {
      setAddingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={onSearchSubmit} className="nb-card grid gap-3 p-4 md:grid-cols-[1.4fr_1fr_1fr_auto_auto] md:items-end">
        <div>
          <label htmlFor="cat-search" className="block text-xs font-bold text-[#111111]">Search dish</label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-[#4b4740]" aria-hidden="true" />
            <input
              id="cat-search"
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Masala Dosa, Biryani, Brownie…"
              className="nb-input min-h-[40px] w-full pl-8 pr-3 text-sm"
            />
          </div>
        </div>
        <div>
          <label htmlFor="cat-city" className="block text-xs font-bold text-[#111111]">City</label>
          <select
            id="cat-city"
            value={city}
            onChange={(e) => { setLoading(true); setPage(1); setCity(e.target.value); }}
            className="nb-input mt-1 min-h-[40px] w-full px-2.5 text-sm"
          >
            <option value="">All 6 cities</option>
            {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="cat-diet" className="block text-xs font-bold text-[#111111]">Diet filter</label>
          <select
            id="cat-diet"
            value={diet}
            onChange={(e) => { setLoading(true); setPage(1); setDiet(e.target.value); }}
            className="nb-input mt-1 min-h-[40px] w-full px-2.5 text-sm"
          >
            <option value="">All diets</option>
            <option value="veg">Veg</option>
            <option value="jain">Jain-friendly</option>
            <option value="eggetarian">Eggetarian</option>
            <option value="nonveg">Non-veg</option>
          </select>
        </div>
        <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 px-1 text-xs font-bold text-[#111111]">
          <input
            type="checkbox"
            checked={openOnly}
            onChange={(e) => { setLoading(true); setPage(1); setOpenOnly(e.target.checked); }}
            className="h-4 w-4 accent-[#111111]"
          />
          Open only
        </label>
        <button type="submit" className="nb-btn min-h-[40px] bg-[#ffd60a] px-4 text-sm font-bold text-[#111111]">
          Filter
        </button>
      </form>

      {actionErr ? (
        <div role="alert" className="nb-card flex flex-wrap items-center justify-between gap-3 bg-[#ff6b6b] p-4 text-sm font-bold text-[#111111]" style={{ backgroundColor: actionErr.code === 'DIFFERENT_RESTAURANT' ? '#ffd60a' : '#ff6b6b' }}>
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-mono text-xs uppercase">{actionErr.code}</p>
              <p>{actionErr.message}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {actionErr.dish ? (
              <button
                type="button"
                disabled={addingId !== null}
                onClick={() => addDishAndOpenGenie(actionErr.dish!, true)}
                className="nb-btn inline-flex min-h-[36px] items-center gap-1.5 bg-[#6ee7b7] px-3 py-1.5 text-xs font-bold text-[#111111]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Replace cart &amp; add
              </button>
            ) : (
              <Link href="/genie" className="nb-btn inline-flex min-h-[36px] items-center bg-white px-3 py-1.5 text-xs font-bold text-[#111111]">
                Ask Genie for safe option
              </Link>
            )}
            <button
              type="button"
              onClick={() => setActionErr(null)}
              className="nb-btn min-h-[36px] bg-white px-3 py-1.5 text-xs font-bold text-[#111111]"
            >
              Dismiss
            </button>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#111111]">
        <span className="font-mono tabular-nums">{total.toLocaleString('en-IN')} dishes matched · page {page}</span>
        <Link href="/credits" className="underline underline-offset-2 hover:text-[#d93600]">
          Real photo attribution →
        </Link>
      </div>

      {error ? (
        <div role="alert" className="nb-card bg-[#ff6b6b] p-4 text-sm font-bold text-[#111111]">{error}</div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="nb-card h-72 animate-pulse bg-[#ebe5d8]" />
          ))}
        </div>
      ) : dishes.length === 0 ? (
        <div className="nb-card p-10 text-center text-sm font-semibold text-[#4b4740]">
          No dishes match those filters. Try clearing your search or city.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {dishes.map((dish) => {
            const dietBg = dish.jain_friendly
              ? 'bg-[#6ee7b7]'
              : dish.veg_type === 'veg'
                ? 'bg-[#bbf7d0]'
                : dish.veg_type === 'egg'
                  ? 'bg-[#ffd60a]'
                  : 'bg-[#ff6b6b]';
            const isAdding = addingId === dish.id;
            return (
              <article key={dish.id} className="nb-card flex flex-col overflow-hidden">
                <div className="relative aspect-[4/3] w-full overflow-hidden border-b-2 border-[#111111] bg-[#ebe5d8]">
                  <Image
                    src={dish.image_url}
                    alt={dish.name}
                    width={480}
                    height={360}
                    className="h-full w-full object-cover"
                  />
                  <span className={`absolute left-2 top-2 border-2 border-[#111111] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#111111] ${dietBg}`}>
                    {dish.jain_friendly ? 'Jain' : dish.veg_type ?? 'unknown'}
                  </span>
                  {!dish.restaurant_open ? (
                    <span className="absolute right-2 top-2 border-2 border-[#111111] bg-[#111111] px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#ffd60a]">
                      Closed
                    </span>
                  ) : null}
                </div>
                <div className="flex flex-1 flex-col gap-2 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="line-clamp-2 text-sm font-bold leading-snug text-[#111111]">{dish.name}</h2>
                    <span className="shrink-0 font-mono text-sm font-bold tabular-nums text-[#111111]">
                      ₹{dish.price_rupees}
                    </span>
                  </div>
                  <p className="truncate text-xs font-medium text-[#4b4740]">
                    {dish.restaurant_name} · {dish.city}
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px] font-bold text-[#111111]">
                    <span className="border border-[#111111] bg-[#f6f1e7] px-1.5 py-0.5">
                      Spice {dish.spice_level}/5
                    </span>
                    <span className="border border-[#111111] bg-[#f6f1e7] px-1.5 py-0.5 tabular-nums">
                      {dish.rating}★
                    </span>
                    {dish.allergens.length > 0 ? (
                      <span className="inline-flex items-center gap-1 border border-[#111111] bg-[#ffeded] px-1.5 py-0.5 text-[#7f1d1d]">
                        <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                        {dish.allergens.join(', ')}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-auto pt-2">
                    <button
                      type="button"
                      disabled={addingId !== null}
                      onClick={() => addDishAndOpenGenie(dish)}
                      className={`nb-btn inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 px-3 text-xs font-bold text-[#111111] ${dish.restaurant_open ? 'bg-[#ff5c2b]' : 'bg-[#ebe5d8]'}`}
                    >
                      {isAdding ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                          Checking &amp; adding…
                        </>
                      ) : dish.restaurant_open ? (
                        <>
                          Add &amp; Open Genie
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </>
                      ) : (
                        'Closed (check guardrail)'
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between pt-2">
        <button
          type="button"
          disabled={page <= 1 || loading}
          onClick={() => { setLoading(true); setPage((p) => Math.max(1, p - 1)); }}
          className="nb-btn inline-flex min-h-[40px] items-center gap-1 bg-white px-4 text-sm font-bold text-[#111111]"
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Prev
        </button>
        <span className="font-mono text-xs font-bold tabular-nums text-[#111111]">Page {page}</span>
        <button
          type="button"
          disabled={!hasMore || loading}
          onClick={() => { setLoading(true); setPage((p) => p + 1); }}
          className="nb-btn inline-flex min-h-[40px] items-center gap-1 bg-white px-4 text-sm font-bold text-[#111111]"
        >
          Next
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
