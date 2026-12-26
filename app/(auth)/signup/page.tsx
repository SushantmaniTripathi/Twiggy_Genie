'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { BrandMark } from '@/components/app-nav';
import { ThemeToggle } from '@/components/theme-toggle';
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
    setAllergens((prev) => (prev.includes(item) ? prev.filter((a) => a !== item) : [...prev, item]));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error: authErr } = await supabase.auth.signUp({ email, password });
      if (authErr) { setError(authErr.message); return; }
      if (data.session) {
        const res = await fetch('/api/auth/bootstrap-profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            city, diet, allergens,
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
      setMessage('Check your email to confirm your account, then sign in.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign up.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-[100dvh] bg-[var(--color-paper)] lg:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]">
      <div className="relative hidden min-h-[100dvh] overflow-hidden bg-[var(--color-board)] lg:block">
        <Image src="/dishes/masala-dosa.jpg" alt="Masala dosa" fill priority sizes="48vw" className="object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0f2922]/90 via-[#0f2922]/45 to-[#0f2922]/25" />
        <div className="relative flex h-full flex-col justify-between p-12 text-[#f7f4ee]">
          <Link href="/" className="inline-flex w-fit items-center gap-2.5 text-lg font-semibold" style={{ fontFamily: 'var(--font-display)' }}>
            <BrandMark />
            <span>Twiggy Genie</span>
          </Link>
          <div className="max-w-md space-y-4">
            <h1 className="text-5xl font-semibold leading-[1.05] tracking-tight text-white">
              Your diet and allergies stay enforced.
            </h1>
            <p className="text-base leading-relaxed text-[#e5ebe7]">
              Set your preferences once — every cart add, order preview, and group order honors them automatically.
            </p>
          </div>
          <p className="text-xs text-[#c7d2cc]">Simulated delivery · No real payments or charges</p>
        </div>
      </div>

      <main className="relative flex flex-col items-center justify-center px-6 py-10 sm:px-10">
        <div className="absolute right-5 top-5"><ThemeToggle compact /></div>
        <div className="w-full max-w-lg space-y-5">
          <div className="space-y-1">
            <Link href="/" className="inline-flex items-center gap-2.5 text-lg font-semibold text-[var(--color-ink)] lg:hidden" style={{ fontFamily: 'var(--font-display)' }}>
              <BrandMark />
              <span>Twiggy Genie</span>
            </Link>
            <h2 className="text-3xl font-semibold tracking-tight text-[var(--color-ink)]">Create your account</h2>
            <p className="text-sm text-[var(--color-muted)]">Or jump straight in with a pre-configured demo persona below.</p>
          </div>

          <DemoPersonas />

          <form onSubmit={onSubmit} className="hm-stock space-y-4 p-6">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="signup-email" className="block text-xs font-semibold text-[var(--color-ink)]">Email</label>
                <input id="signup-email" name="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="hm-input mt-1 min-h-[40px] w-full px-3 text-sm" />
              </div>
              <div>
                <label htmlFor="signup-password" className="block text-xs font-semibold text-[var(--color-ink)]">Password</label>
                <input id="signup-password" name="password" type="password" autoComplete="new-password" minLength={6} required value={password} onChange={(e) => setPassword(e.target.value)} className="hm-input mt-1 min-h-[40px] w-full px-3 text-sm" />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="signup-city" className="block text-xs font-semibold text-[var(--color-ink)]">City</label>
                <select id="signup-city" value={city} onChange={(e) => setCity(e.target.value as (typeof CITIES)[number])} className="hm-input mt-1 min-h-[40px] w-full px-2.5 text-sm">
                  {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="signup-diet" className="block text-xs font-semibold text-[var(--color-ink)]">Diet</label>
                <select id="signup-diet" value={diet} onChange={(e) => setDiet(e.target.value as (typeof DIETS)[number])} className="hm-input mt-1 min-h-[40px] w-full px-2.5 text-sm">
                  {DIETS.map((d) => <option key={d} value={d}>{d}</option>)}
                </select>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="signup-address" className="block text-xs font-semibold text-[var(--color-ink)]">Address (optional)</label>
                <input id="signup-address" name="address" type="text" placeholder="City centre default" value={address} onChange={(e) => setAddress(e.target.value)} className="hm-input mt-1 min-h-[40px] w-full px-3 text-sm" />
              </div>
              <div>
                <label htmlFor="signup-budget" className="block text-xs font-semibold text-[var(--color-ink)]">Default budget (₹)</label>
                <input id="signup-budget" type="number" min={50} step={10} value={budget} onChange={(e) => setBudget(e.target.value)} className="hm-input fig mt-1 min-h-[40px] w-full px-3 text-sm" />
              </div>
            </div>

            <fieldset>
              <legend className="text-xs font-semibold text-[var(--color-ink)]">Allergens to block</legend>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {CANONICAL_ALLERGENS.map((item) => {
                  const active = allergens.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleAllergen(item)}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${active ? 'border-[var(--color-paid)] bg-[var(--color-paid)] text-white' : 'border-[var(--color-rule-2)] bg-[var(--color-cotton)] text-[var(--color-ink-2)] hover:bg-[var(--color-paper-2)]'}`}
                    >
                      {item.replace('_', ' ')}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {error ? <p role="alert" className="rounded-[10px] px-3 py-2 text-xs font-medium" style={{ backgroundColor: 'var(--color-danger-bg)', color: 'var(--color-danger-ink)' }}>{error}</p> : null}
            {message ? <p role="status" className="rounded-[10px] px-3 py-2 text-xs font-medium" style={{ backgroundColor: 'var(--color-safe-bg)', color: 'var(--color-safe-ink)' }}>{message}</p> : null}

            <button type="submit" disabled={loading} className="hm-btn hm-btn--coral min-h-[44px] w-full text-sm font-semibold">
              {loading ? 'Creating account…' : 'Create account'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <p className="text-center text-sm text-[var(--color-muted)]">
            Already have an account?{' '}
            <Link href="/login" className="font-semibold text-[var(--color-paid-ink)] underline underline-offset-4">Sign in</Link>
          </p>
        </div>
      </main>
    </div>
  );
}
