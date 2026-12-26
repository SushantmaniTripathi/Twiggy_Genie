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
      <div className="hm-desk border-b border-[var(--color-rule)]">
        <section className="mx-auto grid max-w-7xl gap-8 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] lg:items-center">
          <div className="space-y-6">
            <h1 className="text-4xl font-semibold leading-[1.06] tracking-tight text-[var(--color-ink)] sm:text-6xl">
              Order food in plain English or Hinglish. Safely, every time.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[var(--color-muted)]">
              Every allergen check, diet rule, ₹2,000 confirmation gate, closed-restaurant block, and single-use preview ID runs in server code — in Genie or any MCP client connected to{' '}
              <code className="fig rounded-[4px] border border-[var(--color-rule-2)] bg-[var(--color-cotton)] px-1.5 py-0.5 text-sm font-medium text-[var(--color-ink)]">/mcp</code>.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href={session ? '/genie' : '/signup'}
                className="hm-btn hm-btn--ink min-h-[46px] px-5 text-sm"
              >
                {session ? 'Open Genie' : 'Start with demo persona'}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/menu"
                className="hm-btn hm-btn--card min-h-[46px] px-5 text-sm"
              >
                <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
                Browse 3,000 dishes
              </Link>
            </div>
          </div>

          {/* High-contrast dark espresso board (no evals, no model names) */}
          <aside className="hm-board space-y-5 p-6">
            <p className="text-xs font-medium text-[var(--color-accent)]">At a glance</p>
            <div className="fig grid grid-cols-2 gap-3 tabular-nums">
              <div className="rounded-[6px] border border-[var(--color-board-type)]/25 p-3.5">
                <p className="text-2xl font-semibold text-[var(--color-board-type)]">120</p>
                <p className="mt-1 text-xs text-[var(--color-rule)]">Restaurants in 6 cities</p>
              </div>
              <div className="rounded-[6px] border border-[var(--color-board-type)]/25 p-3.5">
                <p className="text-2xl font-semibold text-[var(--color-board-type)]">3,000</p>
                <p className="mt-1 text-xs text-[var(--color-rule)]">Dishes safety-tagged</p>
              </div>
              <div className="rounded-[6px] border border-[var(--color-board-type)]/25 p-3.5">
                <p className="text-2xl font-semibold text-[var(--color-board-type)]">8</p>
                <p className="mt-1 text-xs text-[var(--color-rule)]">Typed MCP tools</p>
              </div>
              <div className="rounded-[6px] border border-[var(--color-board-type)]/25 p-3.5">
                <p className="text-2xl font-semibold text-[var(--color-accent)]">46</p>
                <p className="mt-1 text-xs text-[var(--color-rule)]">Real dish photo sets</p>
              </div>
            </div>
            <Link
              href="/menu"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-board-type)] underline decoration-[var(--color-accent)] underline-offset-4 hover:text-[var(--color-accent)]"
            >
              Explore the full menu gallery
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </aside>
        </section>
      </div>

      <main className="mx-auto max-w-7xl space-y-14 px-4 py-12 sm:px-6">
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--color-ink)]">Real dishes from the menu</h2>
            <Link href="/menu" className="text-sm font-medium text-[var(--color-ink)] underline decoration-[var(--color-rule-2)] underline-offset-4 hover:decoration-[var(--color-paid)]">
              Explore full catalog
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {FEATURED_DISHES.map((dish) => (
              <Link
                key={dish.name}
                href={`/menu?query=${encodeURIComponent(dish.name)}`}
                className="hm-stock group flex flex-col overflow-hidden transition-transform hover:-translate-y-0.5"
              >
                <div className="aspect-[4/3] w-full overflow-hidden border-b border-[var(--color-rule)] bg-[var(--color-paper-2)]">
                  <Image
                    src={getDishImagePath(dish.name)}
                    alt={dish.name}
                    width={480}
                    height={360}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="flex flex-1 flex-col justify-between gap-1 p-2.5">
                  <p className="line-clamp-2 text-xs font-medium leading-snug text-[var(--color-ink)]">{dish.name}</p>
                  <p className="fig text-[11px] text-[var(--color-muted)]">{dish.city}, {dish.diet}</p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-3">
          <article className="hm-stock p-5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] bg-[var(--color-safe-bg)] text-[var(--color-safe-ink)]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-[var(--color-ink)]">Code-enforced guardrails</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted)]">
              Allergens, diets (veg, jain, eggetarian, nonveg), and mid-chat allergy disclosures block unsafe adds, previews, and orders in server code.
            </p>
          </article>
          <article className="hm-stock p-5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] bg-[var(--color-paper-2)] text-[var(--color-ink)]">
              <Lock className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-[var(--color-ink)]">Atomic confirmation IDs</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted)]">
              <code className="fig text-xs font-medium">preview_order</code> binds a 5-minute single-use ID to your user, cart hash, and total. Duplicate submits create strictly one order.
            </p>
          </article>
          <article className="hm-stock p-5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] bg-[var(--color-paper-2)] text-[var(--color-ink)]">
              <Terminal className="h-5 w-5" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-[var(--color-ink)]">Remote MCP, groups &amp; voice</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[var(--color-muted)]">
              Stateless Streamable HTTP at <code className="fig text-xs font-medium">/mcp</code> with per-user bearer tokens, plus voice ordering and shared group split-bills.
            </p>
          </article>
        </section>
      </main>
      <footer className="border-t border-[var(--color-rule)] bg-[var(--color-paper)]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-5 text-xs text-[var(--color-muted)] sm:px-6">
          <span>Twiggy Genie — simulated delivery across 6 Indian cities</span>
          <div className="flex flex-wrap items-center gap-5">
            <Link href="/restaurants" className="text-[var(--color-ink-2)] hover:text-[var(--color-paid)]">Restaurants</Link>
            <Link href="/menu" className="text-[var(--color-ink-2)] hover:text-[var(--color-paid)]">Menu</Link>
            <Link href="/connect" className="text-[var(--color-ink-2)] hover:text-[var(--color-paid)]">MCP</Link>
            <Link href="/credits" className="text-[var(--color-ink-2)] hover:text-[var(--color-paid)]">Image credits</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
