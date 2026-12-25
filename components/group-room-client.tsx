'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, Plus, ShieldAlert, Trash2, Users } from 'lucide-react';
import { CANONICAL_ALLERGENS, DIETS, type Diet } from '@/lib/domain/constants';
import { getDishImagePath } from '@/lib/domain/dish-images';
import type { GroupOrderView } from '@/lib/domain/groups';

interface DishOption {
  id: string;
  name: string;
  veg_type: string | null;
  jain_friendly: boolean | null;
  allergens: string[] | null;
  spice_level: number;
  price_rupees: number;
  image_url?: string;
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

  if (loading) return <p className="py-16 text-center text-sm font-bold text-[#4b4740]">Loading group order…</p>;
  if (error || !group) {
    return (
      <div className="mx-auto max-w-lg px-4 py-16 text-center">
        <p className="nb-card bg-[#ff6b6b] p-4 text-sm font-bold text-[#111111]">{error ?? 'Group order not found.'}</p>
        <Link href="/group" className="nb-btn mt-4 inline-block bg-white px-4 py-2 text-sm font-bold text-[#111111]">
          Back to Group Orders
        </Link>
      </div>
    );
  }

  const isHost = currentUserId !== null && currentUserId === group.host_user_id;

  return (
    <main className="mx-auto grid max-w-7xl gap-6 px-4 py-8 sm:px-6 lg:grid-cols-[1fr_380px]">
      <section className="space-y-5">
        <div className="nb-card flex flex-wrap items-start justify-between gap-3 p-5">
          <div>
            <p className="nb-chip inline-flex items-center gap-1.5 bg-[#ffd60a] px-2 py-0.5 font-mono text-[11px]">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              Group Order · {group.status}
            </p>
            <h1 className="mt-2 text-2xl font-bold text-[#111111]">{group.title}</h1>
            {group.restaurant ? (
              <p className="text-sm font-medium text-[#4b4740]">
                {group.restaurant.name} · {group.restaurant.cuisine} ({group.restaurant.city})
              </p>
            ) : null}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={copyShareLink}
              className="nb-btn inline-flex min-h-[38px] items-center gap-1.5 bg-white px-3 py-1.5 text-xs font-bold text-[#111111]"
            >
              {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              {copied ? 'Link Copied' : 'Copy Share Link'}
            </button>
            <button
              type="button"
              onClick={refresh}
              className="nb-btn min-h-[38px] bg-[#ffd60a] px-3 py-1.5 text-xs font-bold text-[#111111]"
            >
              Refresh
            </button>
          </div>
        </div>

        {group.status === 'ORDERED' ? (
          <div className="nb-card bg-[#6ee7b7] p-4 text-sm text-[#111111]" style={{ backgroundColor: '#6ee7b7' }}>
            <p className="font-bold">Group order placed!</p>
            <p className="mt-1 font-mono text-xs font-semibold tabular-nums">
              Total ₹{group.total_rupees} across {group.members.length} participant(s). Host can track live status on{' '}
              <Link href="/genie" className="underline">Genie</Link>.
            </p>
          </div>
        ) : null}

        {actionErr ? (
          <div role="alert" className="nb-card flex items-start gap-2 bg-[#ff6b6b] px-4 py-3 text-xs font-bold text-[#111111]" style={{ backgroundColor: '#ff6b6b' }}>
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{actionErr}</span>
          </div>
        ) : null}

        {group.status === 'OPEN' && !memberToken ? (
          <form onSubmit={onJoin} className="nb-card space-y-4 p-5">
            <h2 className="text-base font-bold text-[#111111]">Join this group order</h2>
            <p className="text-xs text-[#4b4740]">
              Your diet &amp; allergens are checked in code every time you add a dish.
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="mem-name" className="block text-xs font-bold text-[#111111]">Your Name</label>
                <input
                  id="mem-name"
                  name="displayName"
                  required
                  maxLength={40}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="nb-input mt-1 w-full px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="mem-diet" className="block text-xs font-bold text-[#111111]">Diet</label>
                <select
                  id="mem-diet"
                  value={diet}
                  onChange={(e) => setDiet(e.target.value as Diet)}
                  className="nb-input mt-1 w-full px-3 py-2 text-sm"
                >
                  {DIETS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            </div>
            <fieldset>
              <legend className="text-xs font-bold text-[#111111]">Allergens to block</legend>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CANONICAL_ALLERGENS.map((a) => {
                  const active = allergens.includes(a);
                  return (
                    <button
                      key={a}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleAllergen(a)}
                      className={`nb-chip px-2.5 py-1 text-xs ${
                        active ? 'bg-[#ff6b6b] text-[#111111]' : 'bg-white text-[#111111] hover:bg-[#ffd60a]'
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
              className="nb-btn bg-[#ff5c2b] px-4 py-2 text-sm font-bold text-[#111111]"
            >
              {joining ? 'Joining…' : 'Join & Pick Dishes'}
            </button>
          </form>
        ) : null}

        {group.status === 'OPEN' ? (
          <div className="nb-card p-5">
            <h2 className="text-base font-bold text-[#111111]">Menu</h2>
            <ul className="mt-3 divide-y-2 divide-[#111111]/15">
              {menu.map((dish) => (
                <li key={dish.id} className="flex items-center justify-between gap-3 py-3 text-xs">
                  <div className="flex min-w-0 items-center gap-3">
                    <Image
                      src={dish.image_url ?? getDishImagePath(dish.name)}
                      alt={dish.name}
                      width={64}
                      height={48}
                      className="h-12 w-16 shrink-0 border-2 border-[#111111] object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#111111]">{dish.name}</p>
                      <p className="font-mono text-[11px] font-medium tabular-nums text-[#4b4740]">
                        ₹{dish.price_rupees} · {dish.veg_type}
                        {dish.jain_friendly ? ' · Jain' : ''} · Spice {dish.spice_level}/5
                        {dish.allergens?.length ? ` · ${dish.allergens.join(', ')}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={itemBusy || !memberToken}
                    onClick={() => updateDish(dish.id, 1)}
                    className="nb-btn inline-flex min-h-[36px] shrink-0 items-center gap-1 bg-[#ffd60a] px-3 py-1.5 font-bold text-[#111111]"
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
        <div className="nb-card p-5">
          <h2 className="text-sm font-bold uppercase tracking-wide text-[#111111]">Per-Person Split</h2>
          <div className="mt-3 space-y-3">
            {group.members.map((m) => (
              <div key={m.id} className="border-2 border-[#111111] bg-[#f6f1e7] p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-[#111111]">
                    {m.display_name} {m.is_host ? '(Host)' : ''}
                  </span>
                  <span className="font-mono font-bold tabular-nums text-[#111111]">₹{m.subtotal_rupees}</span>
                </div>
                <p className="font-mono text-[11px] text-[#4b4740]">
                  {m.diet}{m.allergens.length ? ` · no ${m.allergens.join(', ')}` : ''}
                </p>
                {m.items.length > 0 ? (
                  <ul className="mt-2 space-y-1.5">
                    {m.items.map((item) => (
                      <li key={item.dish_id} className="flex items-center justify-between gap-2">
                        <span className="flex min-w-0 items-center gap-2">
                          <Image
                            src={getDishImagePath(item.name)}
                            alt={item.name}
                            width={32}
                            height={24}
                            className="h-6 w-8 shrink-0 border border-[#111111] object-cover"
                          />
                          <span className="truncate font-medium text-[#111111]">
                            {item.quantity}× {item.name}
                          </span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5 font-mono tabular-nums text-[#111111]">
                          ₹{item.line_total_rupees}
                          {group.status === 'OPEN' && memberToken && memberId === m.id ? (
                            <button
                              type="button"
                              aria-label={`Remove ${item.name}`}
                              onClick={() => updateDish(item.dish_id, 0)}
                              className="text-[#111111] hover:text-[#d93600]"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          ) : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-[11px] text-[#5b564e]">No items added yet.</p>
                )}
              </div>
            ))}
          </div>

          <div className="mt-4 space-y-1 border-t-2 border-[#111111] pt-3 font-mono text-xs text-[#4b4740] tabular-nums">
            <div className="flex justify-between"><span>Subtotal</span><span>₹{group.total_rupees}</span></div>
            <div className="flex justify-between"><span>Packaging &amp; Delivery (demo)</span><span>₹0</span></div>
            <div className="flex justify-between"><span>GST (demo)</span><span>₹0</span></div>
            <div className="flex justify-between pt-1 text-sm font-bold text-[#111111]">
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
                  className="nb-btn w-full bg-[#111111] px-3 py-2.5 text-xs font-bold text-[#ffd60a]"
                >
                  {placing ? 'Checking guardrails…' : 'Host: Preview & Check All'}
                </button>
              ) : (
                <div className="space-y-2 border-2 border-[#111111] bg-[#ffd60a] p-3 text-xs">
                  <p className="font-mono font-bold text-[#111111]">Ready · ₹{preview.total_rupees}</p>
                  {preview.requires_high_value_confirmation ? (
                    <label className="flex items-start gap-2 font-bold text-[#111111]">
                      <input
                        type="checkbox"
                        checked={hvChecked}
                        onChange={(e) => setHvChecked(e.target.checked)}
                        className="mt-0.5 accent-[#111111]"
                      />
                      <span>I confirm this high-value group order above ₹2,000.</span>
                    </label>
                  ) : null}
                  <button
                    type="button"
                    disabled={placing || (preview.requires_high_value_confirmation && !hvChecked)}
                    onClick={handlePlace}
                    className="nb-btn w-full bg-[#6ee7b7] px-3 py-2 font-bold text-[#111111]"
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
