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
          <h1 className="text-2xl font-semibold tracking-tight text-stone-900">Log in to Twiggy Genie</h1>
          <p className="mt-1 text-sm text-stone-600">
            Access your saved diet, allergen guardrails, live cart, and MCP tokens.
          </p>
        </div>

        <form onSubmit={onSubmit} className="space-y-4 rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          <div>
            <label htmlFor="login-email" className="block text-sm font-medium text-stone-800">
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
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-medium text-stone-800">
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
              className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-orange-600"
            />
          </div>

          {error ? (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-orange-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-orange-700 disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
          >
            {loading ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <DemoPersonas />

        <p className="text-center text-sm text-stone-600">
          New here?{' '}
          <Link href="/signup" className="font-medium text-orange-700 underline underline-offset-2">
            Create an account
          </Link>
        </p>
      </main>
    </div>
  );
}