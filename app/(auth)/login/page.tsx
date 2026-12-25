'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { AppNav } from '@/components/app-nav';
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
    <div className="min-h-screen">
      <AppNav />
      <main className="mx-auto flex max-w-md flex-col gap-6 px-4 py-14">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#111111]">Log in to Twiggy Genie</h1>
          <p className="mt-1 text-sm text-[#4b4740]">
            Access your saved diet, allergen guardrails, live cart, and MCP tokens.
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4 nb-card p-6 ">
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-[#111111]">
              Email
            </label>
            <input
              id="login-email"
              name="email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full nb-input px-3 py-2 text-sm text-[#111111] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-[#111111]">
              Password
            </label>
            <input
              id="login-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full nb-input px-3 py-2 text-sm text-[#111111] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
            />
          </div>

          {error ? (
            <p role="alert" className="border-2 border-[#111111] bg-[#ff6b6b]/25 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="w-full  nb-btn bg-[#ff5c2b] px-4 py-2.5 text-sm font-bold text-[#111111] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
          >
            {loading ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <DemoPersonas />

        <p className="text-center text-sm text-[#4b4740]">
          New here?{' '}
          <Link href="/signup" className="font-medium text-[#d93600] underline underline-offset-2">
            Create an account
          </Link>
        </p>
      </main>
    </div>
  );
}