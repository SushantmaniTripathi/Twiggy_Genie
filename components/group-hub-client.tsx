'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ArrowRight, Users } from 'lucide-react';

interface RestaurantOpt {
  id: string;
  name: string;
  cuisine: string;
  rating: number;
}

interface HostGroupRow {
  id: string;
  code: string;
  title: string;
  restaurant_id: string | null;
  status: string;
  order_id: string | null;
  created_at: string;
}

export function GroupHubClient({
  restaurants,
  initialGroups,
  city,
}: {
  restaurants: RestaurantOpt[];
  initialGroups: HostGroupRow[];
  city: string;
}) {
  const router = useRouter();
  const [title, setTitle] = useState('Team Lunch');
  const [restaurantId, setRestaurantId] = useState(restaurants[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    if (!restaurantId) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim() || 'Group Order', restaurantId }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message ?? 'Could not create group order.');
        return;
      }
      try {
        sessionStorage.setItem(`twg_gmem_${json.code}`, json.memberToken);
        if (json.memberId) sessionStorage.setItem(`twg_gmem_id_${json.code}`, json.memberId);
      } catch {
        // Non-fatal storage issue.
      }
      router.push(`/group/${encodeURIComponent(json.code)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create group order.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-2">
      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Users className="h-5 w-5 text-orange-600" aria-hidden="true" />
          <h1 className="text-xl font-semibold text-stone-900">Start a Group Order</h1>
        </div>
        <p className="mt-1 text-sm text-stone-600">
          Share a link with friends in {city}. Each friend picks their own diet and allergens — enforced in code before host checkout with per-person split totals.
        </p>

        <form onSubmit={onCreate} className="mt-5 space-y-4">
          <div>
            <label htmlFor="grp-title" className="block text-sm font-medium text-stone-800">
              Group Name
            </label>
            <input
              id="grp-title"
              name="title"
              type="text"
              autoComplete="off"
              maxLength={60}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
            />
          </div>
          <div>
            <label htmlFor="grp-rest" className="block text-sm font-medium text-stone-800">
              Open Restaurant ({city})
            </label>
            <select
              id="grp-rest"
              value={restaurantId}
              onChange={(e) => setRestaurantId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
            >
              {restaurants.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} · {r.cuisine} ({r.rating}★)
                </option>
              ))}
            </select>
          </div>
          {error ? (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </p>
          ) : null}
          <button
            type="submit"
            disabled={busy || !restaurantId}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
          >
            {busy ? 'Creating…' : 'Create Shareable Link'}
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </section>

      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-stone-900">Your Group Orders</h2>
        {initialGroups.length === 0 ? (
          <p className="py-8 text-center text-sm text-stone-500">No group orders created yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-stone-200">
            {initialGroups.map((g) => (
              <li key={g.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium text-stone-900">{g.title}</p>
                  <p translate="no" className="font-mono text-xs text-stone-500">
                    /{g.code} · {g.status}
                  </p>
                </div>
                <Link
                  href={`/group/${encodeURIComponent(g.code)}`}
                  className="shrink-0 rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
                >
                  Open
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}