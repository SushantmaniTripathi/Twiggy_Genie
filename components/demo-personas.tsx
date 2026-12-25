'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Loader2, UserCheck } from 'lucide-react';
import { DEMO_PERSONAS, type DemoPersona } from '@/lib/auth/demo-personas';

export function DemoPersonas() {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function enterDemo(persona: DemoPersona) {
    setBusyId(persona.id);
    setError(null);
    try {
      const res = await fetch('/api/auth/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ personaId: persona.id }),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok) {
        setError(json?.error?.message ?? 'Could not start demo session.');
        return;
      }
      router.push('/genie');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start demo session.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="space-y-3 nb-card p-5 ">
      <div>
        <h2 className="text-sm font-semibold text-[#111111]">Try instantly — no email required</h2>
        <p className="mt-0.5 text-xs text-[#4b4740]">
          Creates an isolated demo user with preset diet, allergens, and city (0 emails sent).
        </p>
      </div>
      <div className="space-y-2">
        {DEMO_PERSONAS.map((persona) => {
          const isBusy = busyId === persona.id;
          return (
            <button
              key={persona.id}
              type="button"
              disabled={busyId !== null}
              onClick={() => enterDemo(persona)}
              className="flex w-full items-center justify-between nb-btn bg-[#f6f1e7] px-3.5 py-2.5 text-left transition-colors hover:bg-[#ffd60a] disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
            >
              <span className="min-w-0">
                <span className="block text-sm font-medium text-[#111111]">{persona.label}</span>
                <span className="block text-xs text-[#5b564e]">{persona.subtitle}</span>
              </span>
              {isBusy ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#d93600]" aria-hidden="true" />
              ) : (
                <UserCheck className="h-4 w-4 shrink-0 text-[#5b564e]" aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
      {error ? (
        <p role="alert" className="border-2 border-[#111111] bg-[#ff6b6b]/25 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      ) : null}
    </section>
  );
}