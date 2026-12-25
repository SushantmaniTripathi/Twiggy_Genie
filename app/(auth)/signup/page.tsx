'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AppNav } from '@/components/app-nav';
import { DemoPersonas } from '@/components/demo-personas';
import { createSupabaseBrowserClient } from '@/lib/db/supabase-browser';
import { CANONICAL_ALLERGENS, CITIES, DIETS } from '@/lib/domain/constants';

export default function SignupPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [city, setCity] = useState<(typeof CITIES)[number]>('Bengaluru');
  const [diet, setDiet] = useState<(typeof DIETS)[number]>('veg');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [address, setAddress] = useState('');
  const [budget, setBudget] = useState('500');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function toggleAllergen(item: string) {
    setAllergens((prev) =>
      prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item],
    );
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error: authErr } = await supabase.auth.signUp({ email, password });
      if (authErr) {
        setError(authErr.message);
        return;
      }

      if (data.session) {
        const res = await fetch('/api/auth/bootstrap-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            city,
            diet,
            allergens,
            address_text: address || undefined,
            default_budget_rupees: budget ? Number(budget) : null,
          }),
        });
        if (!res.ok) {
          const payload = await res.json().catch(() => null);
          setError(payload?.error?.message ?? 'Account created, but profile setup failed.');
          return;
        }
        router.push('/genie');
        router.refresh();
        return;
      }

      setMessage('Check your email to confirm your account, then log in and review your profile.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign up.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen">
      <AppNav />
      <main className="mx-auto flex max-w-lg flex-col gap-6 px-4 py-10">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900">Create your Twiggy account</h1>
          <p className="mt-1 text-sm text-stone-600">
            Your diet, allergens, and budget are enforced in server code on every cart and order action.
          </p>
        </div>

        <DemoPersonas />

        <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="signup-email" className="block text-sm font-medium text-stone-800">
                Email
              </label>
              <input
                id="signup-email"
                name="email"
                type="email"
                autoComplete="email"
                spellCheck={false}
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
              />
            </div>
            <div>
              <label htmlFor="signup-password" className="block text-sm font-medium text-stone-800">
                Password
              </label>
              <input
                id="signup-password"
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={6}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="signup-city" className="block text-sm font-medium text-stone-800">
                City
              </label>
              <select
                id="signup-city"
                value={city}
                onChange={(e) => setCity(e.target.value as (typeof CITIES)[number])}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
              >
                {CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="signup-diet" className="block text-sm font-medium text-stone-800">
                Diet
              </label>
              <select
                id="signup-diet"
                value={diet}
                onChange={(e) => setDiet(e.target.value as (typeof DIETS)[number])}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
              >
                {DIETS.map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="signup-address" className="block text-sm font-medium text-stone-800">
                Delivery address (optional)
              </label>
              <input
                id="signup-address"
                name="address"
                type="text"
                autoComplete="street-address"
                placeholder="Uses city centre if blank"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
              />
            </div>
            <div>
              <label htmlFor="signup-budget" className="block text-sm font-medium text-stone-800">
                Default budget (₹)
              </label>
              <input
                id="signup-budget"
                type="number"
                min={50}
                step={10}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
              />
            </div>
          </div>

          <fieldset>
            <legend className="text-sm font-medium text-stone-800">Allergens to block</legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {CANONICAL_ALLERGENS.map((item) => {
                const active = allergens.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleAllergen(item)}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 ${
                      active
                        ? 'border-red-600 bg-red-600 text-white'
                        : 'border-stone-300 bg-stone-50 text-stone-700 hover:bg-stone-100'
                    }`}
                  >
                    {item.replace('_', ' ')}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {error ? (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}
          {message ? (
            <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              {message}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-orange-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
          >
            {loading ? 'Creating account…' : 'Sign up'}
          </button>
        </form>

        <p className="text-center text-sm text-stone-600">
          Already have an account?{' '}
          <Link href="/login" className="font-medium text-orange-700 underline underline-offset-2">
            Log in
          </Link>
        </p>
      </main>
    </div>
  );
}