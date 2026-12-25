'use client';

import { useState, type FormEvent } from 'react';
import { Copy, KeyRound, Trash2 } from 'lucide-react';
import { CANONICAL_ALLERGENS, CITIES, DIETS, type City, type Diet } from '@/lib/domain/constants';
import type { ProfileRecord } from '@/lib/domain/types';

interface TokenItem {
  id: string;
  label: string;
  token_prefix: string;
  expires_at: string | null;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
}

export function ProfileClient({
  initialProfile,
  initialTokens,
}: {
  initialProfile: ProfileRecord | null;
  initialTokens: TokenItem[];
}) {
  const [city, setCity] = useState<City>(initialProfile?.city ?? 'Bengaluru');
  const [diet, setDiet] = useState<Diet>(initialProfile?.diet ?? 'veg');
  const [address, setAddress] = useState(initialProfile?.address_text ?? '');
  const [budget, setBudget] = useState(
    initialProfile?.default_budget_paise ? String(Math.round(initialProfile.default_budget_paise / 100)) : '',
  );
  const [allergens, setAllergens] = useState<string[]>(initialProfile?.allergens ?? []);
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);

  const [tokens, setTokens] = useState<TokenItem[]>(initialTokens);
  const [label, setLabel] = useState('cursor');
  const [newToken, setNewToken] = useState<string | null>(null);
  const [tokenBusy, setTokenBusy] = useState(false);
  const [tokenErr, setTokenErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  function toggleAllergen(item: string) {
    setAllergens((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item],
    );
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveMsg(null);
    setSaveErr(null);
    try {
      const endpoint = initialProfile ? '/api/profile' : '/api/auth/bootstrap-profile';
      const method = initialProfile ? 'PATCH' : 'POST';
      const body = initialProfile
        ? {
            city,
            diet,
            address_text: address,
            allergens,
            default_budget_paise: budget ? Math.round(Number(budget) * 100) : null,
          }
        : {
            city,
            diet,
            address_text: address || undefined,
            allergens,
            default_budget_rupees: budget ? Number(budget) : null,
          };

      const res = await fetch(endpoint, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setSaveErr(json?.error?.message ?? 'Failed to save profile.');
        return;
      }
      setSaveMsg('Profile saved. Guardrails apply immediately on your next action.');
    } catch (err) {
      setSaveErr(err instanceof Error ? err.message : 'Failed to save profile.');
    } finally {
      setSaving(false);
    }
  }

  async function createToken(e: FormEvent) {
    e.preventDefault();
    setTokenBusy(true);
    setTokenErr(null);
    setNewToken(null);
    setCopied(false);
    try {
      const res = await fetch('/api/mcp-tokens', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label: label.trim() || 'default' }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setTokenErr(json?.error?.message ?? 'Failed to create token.');
        return;
      }
      setNewToken(json.token);
      setTokens((prev) => [json.record, ...prev]);
    } catch (err) {
      setTokenErr(err instanceof Error ? err.message : 'Failed to create token.');
    } finally {
      setTokenBusy(false);
    }
  }

  async function revokeToken(id: string) {
    setTokenErr(null);
    const res = await fetch(`/api/mcp-tokens/${id}`, { method: 'DELETE' });
    if (!res.ok) {
      const json = await res.json().catch(() => null);
      setTokenErr(json?.error?.message ?? 'Failed to revoke token.');
      return;
    }
    setTokens((prev) =>
      prev.map((t) => (t.id === id ? { ...t, revoked_at: new Date().toISOString() } : t)),
    );
  }

  async function copyToken() {
    if (!newToken) return;
    await navigator.clipboard.writeText(newToken);
    setCopied(true);
  }

  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-2">
      <section className="nb-card p-6 ">
        <h1 className="text-xl font-semibold tracking-tight text-[#111111]">Safety profile</h1>
        <p className="mt-1 text-sm text-[#4b4740]">
          Used by both Genie and any MCP client connected with your token.
        </p>

        <form onSubmit={saveProfile} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-city" className="block text-sm font-medium text-[#111111]">
                City
              </label>
              <select
                id="prof-city"
                value={city}
                onChange={(e) => setCity(e.target.value as City)}
                className="mt-1 w-full nb-input px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prof-diet" className="block text-sm font-medium text-[#111111]">
                Diet
              </label>
              <select
                id="prof-diet"
                value={diet}
                onChange={(e) => setDiet(e.target.value as Diet)}
                className="mt-1 w-full nb-input px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
              >
                {DIETS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="prof-address" className="block text-sm font-medium text-[#111111]">
              Delivery address
            </label>
            <input
              id="prof-address"
              name="address"
              type="text"
              autoComplete="street-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Uses city centre coordinates by default"
              className="mt-1 w-full nb-input px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
            />
          </div>

          <div>
            <label htmlFor="prof-budget" className="block text-sm font-medium text-[#111111]">
              Default budget (₹, optional)
            </label>
            <input
              id="prof-budget"
              type="number"
              min={50}
              step={10}
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              className="mt-1 w-full nb-input px-3 py-2 text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
            />
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-[#111111]">Blocked allergens</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {CANONICAL_ALLERGENS.map((item) => {
                const active = allergens.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleAllergen(item)}
                    className={`nb-chip px-3 py-1 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 ${
                      active
                        ? 'border-[#111111] bg-[#ff6b6b] text-[#111111]'
                        : 'border-[#111111] bg-white text-[#111111] hover:bg-[#ffd60a]'
                    }`}
                  >
                    {item.replace('_', ' ')}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {saveErr ? (
            <p role="alert" className="border-2 border-[#111111] bg-[#ff6b6b]/25 px-3 py-2 text-sm text-red-700">
              {saveErr}
            </p>
          ) : null}
          {saveMsg ? (
            <p role="status" className="border-2 border-[#111111] bg-[#6ee7b7]/35 px-3 py-2 text-sm text-emerald-800">
              {saveMsg}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={saving}
            className=" nb-btn bg-[#ff5c2b] px-4 py-2 text-sm font-bold text-[#111111] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
          >
            {saving ? 'Saving…' : 'Save profile'}
          </button>
        </form>
      </section>

      <section className="nb-card p-6 ">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-[#d93600]" aria-hidden="true" />
          <h2 className="text-xl font-semibold tracking-tight text-[#111111]">MCP bearer tokens</h2>
        </div>
        <p className="mt-1 text-sm text-[#4b4740]">
          Raw tokens are shown once. Only the SHA-256 hash is stored.
        </p>

        <form onSubmit={createToken} className="mt-5 flex gap-2">
          <label htmlFor="tok-label" className="sr-only">Token label</label>
          <input
            id="tok-label"
            name="tokenLabel"
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="cursor / claude-desktop"
            className="min-w-0 flex-1 nb-input px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
          />
          <button
            type="submit"
            disabled={tokenBusy}
            className="shrink-0  nb-btn bg-[#111111] px-4 py-2 text-sm font-bold text-[#ffd60a] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
          >
            {tokenBusy ? 'Creating…' : 'Create token'}
          </button>
        </form>

        {newToken ? (
          <div className="mt-4 border-2 border-[#111111] bg-[#ffd60a]/45 p-3">
            <p className="text-xs font-medium text-amber-900">Copy this token now — you cannot view it again.</p>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded bg-white px-2 py-1 text-xs text-[#111111]">
                {newToken}
              </code>
              <button
                type="button"
                onClick={copyToken}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-400 bg-white px-2.5 py-1 text-xs font-medium text-amber-900 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        ) : null}

        {tokenErr ? (
          <p role="alert" className="mt-3 border-2 border-[#111111] bg-[#ff6b6b]/25 px-3 py-2 text-sm text-red-700">
            {tokenErr}
          </p>
        ) : null}

        <ul className="mt-5 divide-y divide-[#111111]/20">
          {tokens.length === 0 ? (
            <li className="py-4 text-sm text-[#5b564e]">No tokens created yet.</li>
          ) : (
            tokens.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium text-[#111111]">
                    {t.label}{' '}
                    <code className="ml-1 rounded bg-[#ebe5d8] px-1.5 py-0.5 text-xs text-[#4b4740]">
                      {t.token_prefix}…
                    </code>
                  </p>
                  <p className="text-xs text-[#5b564e]">
                    {t.revoked_at ? 'Revoked' : 'Active'}
                  </p>
                </div>
                {!t.revoked_at ? (
                  <button
                    type="button"
                    onClick={() => revokeToken(t.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#111111] px-2.5 py-1 text-xs font-medium text-[#2b2926] hover:border-red-300 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Revoke
                  </button>
                ) : null}
              </li>
            ))
          )}
        </ul>
      </section>
    </div>
  );
}