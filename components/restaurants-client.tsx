'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, Clock, Search, Star } from 'lucide-react';
import { CITIES } from '@/lib/domain/constants';

const CUISINES = ['South Indian', 'North Indian', 'Chinese', 'Biryani', 'Street Food', 'Seafood', 'Healthy', 'Desserts'];

interface DirRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export function RestaurantsClient() {
  const [city, setCity] = useState('');
  const [cuisine, setCuisine] = useState('');
  const [query, setQuery] = useState('');
  const [openOnly, setOpenOnly] = useState(false);
  const [restaurants, setRestaurants] = useState<DirRestaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const sp = new URLSearchParams();
    if (city) sp.set('city', city);
    if (cuisine) sp.set('cuisine', cuisine);
    if (query.trim()) sp.set('query', query.trim());
    if (openOnly) sp.set('openOnly', 'true');
    fetch(`/api/directory?${sp.toString()}`, { cache: 'no-store' })
      .then((r) => r.json().then((j) => ({ ok: r.ok, j })))
      .then(({ ok, j }) => {
        if (!active) return;
        if (!ok) { setError(j?.error?.message ?? 'Could not load restaurants.'); return; }
        setRestaurants((j.restaurants ?? []) as DirRestaurant[]);
        setError(null);
      })
      .catch(() => { if (active) setError('Could not reach server.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [city, cuisine, query, openOnly]);

  return (
    <div className="space-y-6">
      <div className="hm-stock grid gap-3 p-4 md:grid-cols-[1.4fr_1fr_1fr_auto] md:items-end">
        <div>
          <label htmlFor="dir-q" className="block text-xs font-medium text-[var(--color-ink)]">Search</label>
          <div className="relative mt-1">
            <Search className="pointer-events-none absolute left-2.5 top-3 h-4 w-4 text-[var(--color-muted)]" aria-hidden="true" />
            <input id="dir-q" type="text" value={query} onChange={(e) => { setLoading(true); setQuery(e.target.value); }} placeholder="Restaurant or cuisine…" className="hm-input min-h-[40px] w-full pl-8 pr-3 text-sm" />
          </div>
        </div>
        <div>
          <label htmlFor="dir-city" className="block text-xs font-medium text-[var(--color-ink)]">City</label>
          <select id="dir-city" value={city} onChange={(e) => { setLoading(true); setCity(e.target.value); }} className="hm-input mt-1 min-h-[40px] w-full px-2.5 text-sm">
            <option value="">All 6 cities</option>
            {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="dir-cuisine" className="block text-xs font-medium text-[var(--color-ink)]">Cuisine</label>
          <select id="dir-cuisine" value={cuisine} onChange={(e) => { setLoading(true); setCuisine(e.target.value); }} className="hm-input mt-1 min-h-[40px] w-full px-2.5 text-sm">
            <option value="">All cuisines</option>
            {CUISINES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 px-1 text-xs font-medium text-[var(--color-ink)]">
          <input type="checkbox" checked={openOnly} onChange={(e) => { setLoading(true); setOpenOnly(e.target.checked); }} className="h-4 w-4 accent-[var(--color-board)]" />
          Open only
        </label>
      </div>

      <p className="fig text-xs text-[var(--color-muted)]">{restaurants.length} restaurant(s)</p>

      {error ? (
        <div role="alert" className="hm-stock p-4 text-sm" style={{ backgroundColor: 'var(--color-danger-bg)', color: 'var(--color-danger-ink)' }}>{error}</div>
      ) : loading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="hm-stock h-36 animate-pulse" />)}
        </div>
      ) : restaurants.length === 0 ? (
        <div className="hm-stock p-10 text-center text-sm text-[var(--color-muted)]">No restaurants match those filters.</div>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {restaurants.map((r) => (
            <article key={r.id} className="hm-stock flex flex-col justify-between gap-3 p-4">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-base font-semibold text-[var(--color-ink)]">{r.name}</h2>
                  <span
                    className="shrink-0 rounded-[5px] px-2 py-0.5 text-[11px] font-medium"
                    style={{
                      backgroundColor: r.is_open ? 'var(--color-safe-bg)' : 'var(--color-danger-bg)',
                      color: r.is_open ? 'var(--color-safe-ink)' : 'var(--color-danger-ink)',
                    }}
                  >
                    {r.is_open ? 'Open' : 'Closed'}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--color-muted)]">{r.cuisine}, {r.city}</p>
                <div className="fig mt-2 flex flex-wrap items-center gap-3 text-xs text-[var(--color-ink-2)]">
                  <span className="inline-flex items-center gap-1"><Star className="h-3.5 w-3.5 text-[var(--color-paid-ink)]" aria-hidden="true" />{r.rating}</span>
                  <span className="inline-flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-[var(--color-muted)]" aria-hidden="true" />{r.open_hours}</span>
                  <span>{'₹'.repeat(Math.max(1, Math.min(4, r.price_band)))}</span>
                </div>
              </div>
              <Link href={`/menu?restaurant=${encodeURIComponent(r.id)}`} className="hm-btn hm-btn--card min-h-[36px] w-full text-xs">
                View menu
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
