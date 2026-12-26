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
      <section className="hm-stock p-6 ">
        <h1 className="text-xl font-semibold tracking-tight text-[var(--color-ink)]">Safety profile</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          Used by both Genie and any MCP client connected with your token.
        </p>

        <form onSubmit={saveProfile} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="prof-city" className="block text-sm font-medium text-[var(--color-ink)]">
                City
              </label>
              <select
                id="prof-city"
                value={city}
                onChange={(e) => setCity(e.target.value as City)}
                className="mt-1 w-full hm-input px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-focus)]"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="prof-diet" className="block text-sm font-medium text-[var(--color-ink)]">
                Diet
              </label>
              <select
                id="prof-diet"
                value={diet}
                onChange={(e) => setDiet(e.target.value as Diet)}
                className="mt-1 w-full hm-input px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-focus)]"
              >
                {DIETS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="prof-address" className="block text-sm font-medium text-[var(--color-ink)]">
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
              className="mt-1 w-full hm-input px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-focus)]"
            />
          </div>

          <div>
            <label htmlFor="prof-budget" className="block text-sm font-medium text-[var(--color-ink)]">
              Default budget (₹, optional)
            </label>
            <input
              id="prof-budget"
              type="number"
              min={50}
              step={10}
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              className="mt-1 w-full hm-input px-3 py-2 text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-focus)]"
            />
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-[var(--color-ink)]">Blocked allergens</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {CANONICAL_ALLERGENS.map((item) => {
                const active = allergens.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleAllergen(item)}
                    className={`hm-tag px-3 py-1 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)] ${
                      active
                        ? 'border-[var(--color-rule-2)] bg-[var(--color-danger-bg)] text-[var(--color-ink)]'
                        : 'border-[var(--color-rule-2)] bg-[var(--color-cotton)] text-[var(--color-ink)] hover:bg-[var(--color-paper-2)]'
                    }`}
                  >
                    {item.replace('_', ' ')}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {saveErr ? (
            <p role="alert" className="border border-[var(--color-rule)] bg-[var(--color-danger-bg)] px-3 py-2 text-sm text-[var(--color-danger-ink)]">
              {saveErr}
            </p>
          ) : null}
          {saveMsg ? (
            <p role="status" className="border border-[var(--color-rule)] bg-[var(--color-safe-bg)] px-3 py-2 text-sm text-[var(--color-safe-ink)]">
              {saveMsg}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={saving}
            className=" hm-btn hm-btn--ink px-4 py-2 text-sm font-bold text-[var(--color-board-type)] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            {saving ? 'Saving…' : 'Save profile'}
          </button>
        </form>
      </section>

      <section className="hm-stock p-6 ">
        <div className="flex items-center gap-2">
          <KeyRound className="h-5 w-5 text-[var(--color-paid-ink)]" aria-hidden="true" />
          <h2 className="text-xl font-semibold tracking-tight text-[var(--color-ink)]">MCP bearer tokens</h2>
        </div>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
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
            className="min-w-0 flex-1 hm-input px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--color-focus)]"
          />
          <button
            type="submit"
            disabled={tokenBusy}
            className="shrink-0  hm-btn hm-btn--ink px-4 py-2 text-sm font-bold text-[var(--color-board-type)] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
          >
            {tokenBusy ? 'Creating…' : 'Create token'}
          </button>
        </form>

        {newToken ? (
          <div className="mt-4 border border-[var(--color-rule)] bg-[var(--color-warn-bg)] p-3">
            <p className="text-xs font-medium text-[var(--color-warn-ink)]">Copy this token now — you cannot view it again.</p>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded bg-[var(--color-paper)] px-2 py-1 text-xs text-[var(--color-ink)]">
                {newToken}
              </code>
              <button
                type="button"
                onClick={copyToken}
                className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--color-rule-2)] bg-[var(--color-cotton)] px-2.5 py-1 text-xs font-medium text-[var(--color-warn-ink)] hover:bg-[var(--color-paper-2)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
              >
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>
          </div>
        ) : null}

        {tokenErr ? (
          <p role="alert" className="mt-3 border border-[var(--color-rule)] bg-[var(--color-danger-bg)] px-3 py-2 text-sm text-[var(--color-danger-ink)]">
            {tokenErr}
          </p>
        ) : null}

        <ul className="mt-5 divide-y divide-[var(--color-rule)]">
          {tokens.length === 0 ? (
            <li className="py-4 text-sm text-[var(--color-muted)]">No tokens created yet.</li>
          ) : (
            tokens.map((t) => (
              <li key={t.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div className="min-w-0">
                  <p className="truncate font-medium text-[var(--color-ink)]">
                    {t.label}{' '}
                    <code className="ml-1 rounded bg-[var(--color-paper-2)] px-1.5 py-0.5 text-xs text-[var(--color-muted)]">
                      {t.token_prefix}…
                    </code>
                  </p>
                  <p className="text-xs text-[var(--color-muted)]">
                    {t.revoked_at ? 'Revoked' : 'Active'}
                  </p>
                </div>
                {!t.revoked_at ? (
                  <button
                    type="button"
                    onClick={() => revokeToken(t.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[var(--color-rule-2)] px-2.5 py-1 text-xs font-medium text-[var(--color-ink-2)] hover:border-[var(--color-danger-ink)] hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger-ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-focus)]"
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