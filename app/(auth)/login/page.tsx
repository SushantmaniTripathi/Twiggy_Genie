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

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const supabase = createSupabaseBrowserClient();
      const { error: authErr } = await supabase.auth.signInWithPassword({ email, password });
      if (authErr) {
        setError(authErr.message);
        return;
      }
      router.push('/genie');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log in.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid min-h-[100dvh] bg-[var(--color-paper)] lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
      {/* Left: Full-bleed real Indian culinary photography panel */}
      <div className="relative hidden min-h-[100dvh] overflow-hidden bg-[var(--color-board)] lg:block">
        <Image
          src="/dishes/hyderabadi-chicken-biryani.jpg"
          alt="Hyderabadi biryani"
          fill
          priority
          sizes="55vw"
          className="object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0f2922]/90 via-[#0f2922]/45 to-[#0f2922]/25" />
        <div className="relative flex h-full flex-col justify-between p-12 text-[#f7f4ee]">
          <Link href="/" className="inline-flex w-fit items-center gap-2.5 text-lg font-semibold" style={{ fontFamily: 'var(--font-display)' }}>
            <BrandMark />
            <span>Twiggy Genie</span>
          </Link>
          <div className="max-w-lg space-y-4">
            <h1 className="text-5xl font-semibold leading-[1.05] tracking-tight text-white">
              Real kitchens, checked before every bite.
            </h1>
            <p className="text-base leading-relaxed text-[#e5ebe7]">
              120 restaurants and 3,000 dishes across 6 Indian cities — diet, allergy, and order confirmation rules enforced in server code.
            </p>
            <div className="flex gap-3 pt-2">
              <Image src="/dishes/masala-dosa.jpg" alt="Masala dosa" width={88} height={66} className="h-14 w-20 rounded-[10px] border border-white/30 object-cover shadow-md" />
              <Image src="/dishes/chilli-paneer.jpg" alt="Chilli paneer" width={88} height={66} className="h-14 w-20 rounded-[10px] border border-white/30 object-cover shadow-md" />
              <Image src="/dishes/gulab-jamun.jpg" alt="Gulab jamun" width={88} height={66} className="h-14 w-20 rounded-[10px] border border-white/30 object-cover shadow-md" />
            </div>
          </div>
          <p className="text-xs text-[#c7d2cc]">Simulated delivery · No real payments or charges</p>
        </div>
      </div>

      {/* Right: Spacious warm alabaster sign-in column */}
      <main className="relative flex flex-col items-center justify-center px-6 py-12 sm:px-10">
        <div className="absolute right-5 top-5"><ThemeToggle compact /></div>
        <div className="w-full max-w-md space-y-6">
          <Link href="/" className="inline-flex items-center gap-2.5 text-lg font-semibold text-[var(--color-ink)]" style={{ fontFamily: 'var(--font-display)' }}>
            <BrandMark />
            <span>Twiggy Genie</span>
          </Link>

          <div className="space-y-1.5">
            <h2 className="text-3xl font-semibold tracking-tight text-[var(--color-ink)]">Welcome back</h2>
            <p className="text-sm text-[var(--color-muted)]">Sign in to order in English or Hinglish with your saved safety rules.</p>
          </div>

          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-xs font-semibold text-[var(--color-ink)]">Email</label>
              <input
                id="login-email"
                name="email"
                type="email"
                autoComplete="email"
                spellCheck={false}
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="hm-input mt-1.5 min-h-[44px] w-full px-3.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="block text-xs font-semibold text-[var(--color-ink)]">Password</label>
              <input
                id="login-password"
                name="password"
                type="password"
                autoComplete="current-password"
                required
                placeholder="At least 6 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="hm-input mt-1.5 min-h-[44px] w-full px-3.5 text-sm"
              />
            </div>

            {error ? (
              <p role="alert" className="rounded-[10px] px-3 py-2 text-xs font-medium" style={{ backgroundColor: 'var(--color-danger-bg)', color: 'var(--color-danger-ink)' }}>
                {error}
              </p>
            ) : null}

            <button type="submit" disabled={loading} className="hm-btn hm-btn--coral min-h-[46px] w-full text-sm font-semibold">
              {loading ? 'Signing in…' : 'Sign in'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>

          <DemoPersonas />

          <p className="text-center text-sm text-[var(--color-muted)]">
            New here?{' '}
            <Link href="/signup" className="font-semibold text-[var(--color-paid-ink)] underline underline-offset-4">
              Create an account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
