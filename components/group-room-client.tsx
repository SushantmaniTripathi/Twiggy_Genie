'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Plus, ShieldAlert, Trash2, Users } from 'lucide-react';
import { CANONICAL_ALLERGENS, DIETS, type Diet } from '@/lib/domain/constants';
import type { GroupOrderView } from '@/lib/domain/groups';

interface DishOption {
  id: string;
  name: string;
  veg_type: string | null;
  jain_friendly: boolean | null;
  allergens: string[] | null;
  spice_level: number;
  price_rupees: number;
}

interface PreviewInfo {
  confirmation_id: string;
  total_rupees: number;
  requires_high_value_confirmation: boolean;
  expires_at: string;
  split: Array<{ member_id: string; display_name: string; subtotal_rupees: number }>;
}

export function GroupRoomClient({
  code,
  currentUserId,
}: {
  code: string;
  currentUserId: string | null;
}) {
  const [group, setGroup] = useState<GroupOrderView | null>(null);
  const [menu, setMenu] = useState<DishOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [memberToken, setMemberToken] = useState<string | null>(null);
  const [memberId, setMemberId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [diet, setDiet] = useState<Diet>('veg');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [joining, setJoining] = useState(false);
  const [itemBusy, setItemBusy] = useState(false);
  const [actionErr, setActionErr] = useState<string | null>(null);

  const [preview, setPreview] = useState<PreviewInfo | null>(null);
  const [hvChecked, setHvChecked] = useState(false);
  const [placing, setPlacing] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`/api/groups/${encodeURIComponent(code)}`, { cache: 'no-store' });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message ?? 'Group order not found.');
        return;
      }
      setGroup(json.group as GroupOrderView);
      setMenu((json.menu ?? []) as DishOption[]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load group order.');
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    let active = true;
    void fetch(`/api/groups/${encodeURIComponent(code)}`, { cache: 'no-store' })
      .then((res) => res.json().then((json) => ({ ok: res.ok, json })))
      .then(({ ok, json }) => {
        if (!active) return;
        try {
          const saved = sessionStorage.getItem(`twg_gmem_${code}`);
          const savedId = sessionStorage.getItem(`twg_gmem_id_${code}`);
          if (saved) setMemberToken(saved);
          if (savedId) setMemberId(savedId);
        } catch {
          // Ignore storage error.
        }
        if (!ok) {
          setError(json?.error?.message ?? 'Group order not found.');
          return;
        }
        setGroup(json.group as GroupOrderView);
        setMenu((json.menu ?? []) as DishOption[]);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load group order.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [code]);

  async function copyShareLink() {
    await navigator.clipboard.writeText(window.location.href);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function toggleAllergen(item: string) {
    setAllergens((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item],
    );
  }

  async function onJoin(e: FormEvent) {
    e.preventDefault();
    setJoining(true);
    setActionErr(null);
    try {
      const res = await fetch(`/api/groups/${encodeURIComponent(code)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ displayName: displayName.trim(), diet, allergens }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setActionErr(json?.error?.message ?? 'Could not join group order.');
        return;
      }
      setMemberToken(json.memberToken);
      if (json.memberId) setMemberId(json.memberId);
      try {
        sessionStorage.setItem(`twg_gmem_${code}`, json.memberToken);
        if (json.memberId) sessionStorage.setItem(`twg_gmem_id_${code}`, json.memberId);
      } catch {
        // Non-fatal.
      }
      setGroup(json.view as GroupOrderView);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Could not join.');
    } finally {
      setJoining(false);
    }
  }

  async function updateDish(dishId: string, quantity: number) {
    if (!memberToken) {
      setActionErr('Join the group order with your diet & allergens first.');
      return;
    }
    setItemBusy(true);
    setActionErr(null);
    setPreview(null);
    try {
      const res = await fetch(`/api/groups/${encodeURIComponent(code)}/items`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ memberToken, dishId, quantity }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setActionErr(json?.error?.message ?? 'Item blocked by guardrail.');
        return;
      }
      setGroup(json.group as GroupOrderView);
    } catch (err) {
      setActionErr(err instanceof Error ? err.message : 'Could not update item.');
    } finally {
      setItemBusy(false);
    }
  }

  async function handlePreview() {
    setActionErr(null);
    setPlacing(true);
    try {
      const res = await fetch(`/api/groups/${encodeURIComponent(code)}/preview`, { method: 'POST' });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setActionErr(json?.error?.message ?? 'Could not preview group order.');
        return;
      }
      setPreview(json.preview as PreviewInfo);
      setHvChecked(false);
    } finally {
      setPlacing(false);
    }
  }

  async function handlePlace() {
    if (!preview) return;
    setActionErr(null);
    setPlacing(true);
    try {
      const res = await fetch(`/api/groups/${encodeURIComponent(code)}/place`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirmationId: preview.confirmation_id,
          confirmHighValue: preview.requires_high_value_confirmation ? hvChecked : false,
        }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setActionErr(json?.error?.message ?? 'Could not place group order.');
        return;
      }
      setGroup(json.view as GroupOrderView);
      setPreview(null);
    } finally {
      setPlacing(false);
    }
  }

  if (loading) return <p className="py-16 text-center text-sm text-stone-500">Loading group order…</p>;
  if (error || !group) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <p className="text-sm text-red-700">{error ?? 'Group order not found.'}</p>
        <Link href="/group" className="mt-4 inline-block text-sm font-medium text-orange-700 underline">
          Back to Group Orders
        </Link>
      </div>
    );
  }

  const isHost = currentUserId !== null && currentUserId === group.host_user_id;

  return (
    <main className="mx-auto grid max-w-6xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_360px]">
      <section className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-orange-700">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              Group Order · {group.status}
            </p>
            <h1 className="mt-1 text-2xl font-semibold text-stone-900">{group.title}</h1>
            {group.restaurant ? (
              <p className="text-sm text-stone-600">
                {group.restaurant.name} · {group.restaurant.cuisine} ({group.restaurant.city})
              </p>
            ) : null}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={copyShareLink}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              {copied ? 'Link Copied' : 'Copy Share Link'}
            </button>
            <button
              type="button"
              onClick={refresh}
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
            >
              Refresh
            </button>
          </div>
        </div>

        {group.status === 'ORDERED' ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <p className="font-semibold">Group order placed!</p>
            <p className="mt-1 text-xs">
              Total ₹{group.total_rupees} across {group.members.length} participant(s). Host can track live status on{' '}
              <Link href="/genie" className="font-medium underline">Genie</Link>.
            </p>
          </div>
        ) : null}

        {actionErr ? (
          <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{actionErr}</span>
          </div>
        ) : null}

        {group.status === 'OPEN' && !memberToken ? (
          <form onSubmit={onJoin} className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-stone-900">Join this group order</h2>
            <p className="text-xs text-stone-600">
              Your diet &amp; allergens are checked in code every time you add a dish.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="mem-name" className="block text-xs font-medium text-stone-800">Your Name</label>
                <input
                  id="mem-name"
                  name="displayName"
                  required
                  maxLength={40}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
                />
              </div>
              <div>
                <label htmlFor="mem-diet" className="block text-xs font-medium text-stone-800">Diet</label>
                <select
                  id="mem-diet"
                  value={diet}
                  onChange={(e) => setDiet(e.target.value as Diet)}
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
                >
                  {DIETS.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>
            </div>
            <fieldset>
              <legend className="text-xs font-medium text-stone-800">Allergens to block</legend>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CANONICAL_ALLERGENS.map((a) => {
                  const active = allergens.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleAllergen(a)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                        active ? 'border-red-600 bg-red-600 text-white' : 'border-stone-300 bg-stone-50 text-stone-700'
                      }`}
                    >
                      {a.replace('_', ' ')}
                    </button>
                  );
                })}
              </div>
            </fieldset>
            <button
              type="submit"
              disabled={joining || !displayName.trim()}
              className="rounded-lg bg-orange-600 px-4 py-2 text-sm font-medium text-white hover:bg-orange-700 disabled:opacity-60"
            >
              {joining ? 'Joining…' : 'Join & Pick Dishes'}
            </button>
          </form>
        ) : null}

        {group.status === 'OPEN' ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-stone-900">Menu</h2>
            <ul className="mt-3 divide-y divide-stone-100">
              {menu.map((dish) => (
                <li key={dish.id} className="flex items-center justify-between gap-3 py-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-stone-900">{dish.name}</p>
                    <p className="text-stone-500 tabular-nums">
                      ₹{dish.price_rupees} · {dish.veg_type}
                      {dish.jain_friendly ? ' · Jain' : ''} · Spice {dish.spice_level}/5
                      {dish.allergens?.length ? ` · ${dish.allergens.join(', ')}` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={itemBusy || !memberToken}
                    onClick={() => updateDish(dish.id, 1)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-stone-300 px-2.5 py-1.5 font-medium text-stone-800 hover:border-orange-400 hover:bg-orange-50 disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <aside className="space-y-4">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-stone-900">Per-Person Split</h2>
          <div className="mt-3 space-y-3">
            {group.members.map((m) => (
              <div key={m.id} className="rounded-xl border border-stone-100 bg-[#fcfaf7] p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-stone-900">
                    {m.display_name} {m.is_host ? '(Host)' : ''}
                  </span>
                  <span className="font-semibold text-stone-900 tabular-nums">₹{m.subtotal_rupees}</span>
                </div>
                <p className="text-[11px] text-stone-500">
                  {m.diet}{m.allergens.length ? ` · no ${m.allergens.join(', ')}` : ''}
                </p>
                {m.items.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {m.items.map((item) => (
                      <li key={item.dish_id} className="flex items-center justify-between gap-2">
                        <span className="truncate text-stone-700">
                          {item.quantity}× {item.name}
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5 tabular-nums text-stone-600">
                          ₹{item.line_total_rupees}
                          {group.status === 'OPEN' && memberToken && memberId === m.id ? (
                            <button
                              type="button"
                              aria-label={`Remove ${item.name}`}
                              onClick={() => updateDish(item.dish_id, 0)}
                              className="text-stone-400 hover:text-red-600"
                            >
                              <Trash2 className="h-3 w-3" aria-hidden="true" />
                            </button>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-[11px] text-stone-400">No items added yet.</p>
                )}
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-1 border-t border-stone-200 pt-3 text-xs text-stone-600 tabular-nums">
            <div className="flex justify-between"><span>Subtotal</span><span>₹{group.total_rupees}</span></div>
            <div className="flex justify-between"><span>Packaging &amp; Delivery (demo)</span><span>₹0</span></div>
            <div className="flex justify-between"><span>GST (demo)</span><span>₹0</span></div>
            <div className="flex justify-between pt-1 text-sm font-semibold text-stone-900">
              <span>Grand Total</span><span>₹{group.total_rupees}</span>
            </div>
          </div>

          {isHost && group.status === 'OPEN' ? (
            <div className="mt-4 space-y-2">
              {!preview ? (
                <button
                  type="button"
                  disabled={placing || group.total_paise === 0}
                  onClick={handlePreview}
                  className="w-full rounded-xl bg-stone-900 px-3 py-2 text-xs font-medium text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  {placing ? 'Checking guardrails…' : 'Host: Preview & Check All'}
                </button>
              ) : (
                <div className="space-y-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs">
                  <p className="font-semibold text-amber-950">Ready · ₹{preview.total_rupees}</p>
                  {preview.requires_high_value_confirmation ? (
                    <label className="flex items-start gap-2 text-red-900">
                      <input
                        type="checkbox"
                        checked={hvChecked}
                        onChange={(e) => setHvChecked(e.target.checked)}
                        className="mt-0.5"
                      />
                      <span>I confirm this high-value group order above ₹2,000.</span>
                    </label>
                  ) : null}
                  <button
                    type="button"
                    disabled={placing || (preview.requires_high_value_confirmation && !hvChecked)}
                    onClick={handlePlace}
                    className="w-full rounded-lg bg-emerald-700 px-3 py-2 font-medium text-white hover:bg-emerald-800 disabled:opacity-50"
                  >
                    {placing ? 'Placing…' : 'Confirm & Place Group Order'}
                  </button>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </aside>
    </main>
  );
}