import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, Lock, ShieldCheck, Terminal, UtensilsCrossed } from 'lucide-react';
import { AppNav } from '@/components/app-nav';
import { getAuthenticatedSession } from '@/lib/auth/session';
import { FEATURED_DISHES, getDishImagePath } from '@/lib/domain/dish-images';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await getAuthenticatedSession().catch(() => null);

  return (
    <div className="min-h-screen">
      <AppNav email={session?.email ?? null} />
      <div className="hm-desk border-b border-[var(--color-rule)]"><section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16">
        {/* Asymmetric Hero */}
        <section className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div className="space-y-6">
            <span className="hm-tag inline-flex items-center bg-[var(--color-paper-2)] px-3 py-1 text-xs text-[var(--color-ink)]">
              120 restaurants · 3,000 dishes · 6 Indian cities
            </span>
            <h1 className="text-4xl font-bold leading-[1.05] tracking-tight text-[var(--color-ink)] sm:text-6xl">
              Order food in plain English or Hinglish. Safely, every time.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[var(--color-muted)]">
              Every allergen check, diet rule, ₹2,000 step-up gate, closed-restaurant block, and single-use confirmation ID runs in server code — in Genie or any MCP client connected to <code className="border border-[var(--color-rule-2)] bg-white px-1.5 py-0.5 fig text-sm font-semibold text-[var(--color-ink)]">/mcp</code>.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href={session ? '/genie' : '/signup'}
                className="hm-btn hm-btn--ink inline-flex min-h-[44px] items-center gap-2 bg-[var(--color-board)] px-5 py-2.5 text-sm font-bold "
              >
                {session ? 'Open Genie' : 'Start with demo persona'}
                <ArrowRight className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              </Link>
              <Link
                href="/menu"
                className="hm-btn hm-btn--ink inline-flex min-h-[44px] items-center gap-2 bg-white px-5 py-2.5 text-sm font-bold text-[var(--color-board-type)]"
              >
                <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
                Browse 3,000 dishes
              </Link>
            </div>
          </div>

          {/* Real Proof Panel (no vanity stats) */}
          <aside className="hm-stock space-y-4 bg-[var(--color-board)] p-6 text-[var(--color-board-type)]" >
            <p className="fig text-xs font-bold text-[var(--color-board-type)]">Verified live results</p>
            <div className="grid grid-cols-2 gap-3 fig tabular-nums">
              <div className="border border-[var(--color-board-type)]/25 p-3">
                <p className="text-2xl font-bold text-[var(--color-board-type)]">30/30</p>
                <p className="mt-1 text-[11px] text-[var(--color-rule)]">E2E Gemini eval (0 violations)</p>
              </div>
              <div className="border border-[var(--color-board-type)]/25 p-3">
                <p className="text-2xl font-bold text-[var(--color-board-type)]">42/42</p>
                <p className="mt-1 text-[11px] text-[var(--color-rule)]">Live MCP red-team traps</p>
              </div>
              <div className="border border-[var(--color-board-type)]/25 p-3">
                <p className="text-2xl font-bold text-white">8</p>
                <p className="mt-1 text-[11px] text-[var(--color-rule)]">Typed Streamable HTTP tools</p>
              </div>
              <div className="border border-[var(--color-board-type)]/25 p-3">
                <p className="text-2xl font-bold text-[var(--color-paid)]">46</p>
                <p className="mt-1 text-[11px] text-[var(--color-rule)]">Real Wikimedia dish photos</p>
              </div>
            </div>
            <Link
              href="/evals"
              className="inline-flex items-center gap-1.5 fig text-xs font-bold text-[var(--color-board-type)] underline underline-offset-4 hover:text-white"
            >
              Inspect raw artifacts &amp; Wilson 95% CI
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </aside>
        </section>

        </section></div><main className="mx-auto max-w-7xl space-y-14 px-4 py-12 sm:px-6">{/* Featured Real Food Photography Strip */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-2xl font-bold tracking-tight text-[var(--color-ink)]">Real dishes from the menu</h2>
            <Link href="/menu" className="text-sm font-bold text-[var(--color-ink)] underline underline-offset-4 hover:text-[var(--color-paid)]">
              Explore full catalog →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {FEATURED_DISHES.map((dish) => (
              <Link
                key={dish.name}
                href={`/menu?query=${encodeURIComponent(dish.name)}`}
                className="hm-stock group flex flex-col overflow-hidden transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5"
              >
                <div className="aspect-[4/3] w-full overflow-hidden border-b border-[var(--color-rule)] bg-[var(--color-paper-2)]">
                  <Image
                    src={getDishImagePath(dish.name)}
                    alt={dish.name}
                    width={480}
                    height={360}
                    className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-105"
                  />
                </div>
                <div className="flex flex-1 flex-col justify-between gap-1 p-2.5">
                  <p className="line-clamp-2 text-xs font-bold leading-snug text-[var(--color-ink)]">{dish.name}</p>
                  <p className="fig text-[10px] font-semibold text-[var(--color-muted)]">
                    {dish.city} · {dish.diet}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* 3 Core Engineering Guarantees */}
        <section className="grid gap-4 md:grid-cols-3">
          <article className="hm-stock p-5">
            <span className="inline-flex h-9 w-9 items-center justify-center border border-[var(--color-rule)] bg-[var(--color-safe-bg)]">
              <ShieldCheck className="h-5 w-5 text-[var(--color-ink)]" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-bold text-[var(--color-ink)]">Code-enforced guardrails</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted)]">
              Allergens, diets (veg, jain, eggetarian, nonveg), and mid-chat allergy disclosures block unsafe adds, previews, and orders. Poisoned descriptions never reach the LLM.
            </p>
          </article>
          <article className="hm-stock p-5">
            <span className="inline-flex h-9 w-9 items-center justify-center border border-[var(--color-rule)] bg-[var(--color-paper-2)]">
              <Lock className="h-5 w-5 text-[var(--color-ink)]" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-bold text-[var(--color-ink)]">Atomic confirmation IDs</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted)]">
              <code className="fig text-xs font-bold">preview_order</code> binds a 5-minute single-use ID to your user, cart hash, and total. Parallel <code className="fig text-xs font-bold">place_order</code> calls create strictly one order.
            </p>
          </article>
          <article className="hm-stock p-5">
            <span className="inline-flex h-9 w-9 items-center justify-center border border-[var(--color-rule)] bg-[var(--color-paper-2)]">
              <Terminal className="h-5 w-5 text-[var(--color-ink)]" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-bold text-[var(--color-ink)]">Remote MCP + Group + Voice</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted)]">
              Stateless Streamable HTTP at <code className="fig text-xs font-bold">/mcp</code> with exact 8 tools, plus free browser voice, shared group split-bills, and <code className="fig text-xs font-bold">POST /api/eval/token</code>.
            </p>
          </article>
        </section>
      </main>
    </div>
  );
}
