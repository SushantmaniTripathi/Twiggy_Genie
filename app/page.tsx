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
      <main className="mx-auto max-w-7xl space-y-14 px-4 py-10 sm:px-6 sm:py-14">
        {/* Asymmetric Hero */}
        <section className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div className="space-y-6">
            <span className="nb-chip inline-flex items-center bg-[#ffd60a] px-3 py-1 text-xs text-[#111111]">
              120 restaurants · 3,000 dishes · 6 Indian cities
            </span>
            <h1 className="text-4xl font-bold leading-[1.05] tracking-tight text-[#111111] sm:text-6xl">
              Order food in plain English or Hinglish. Safely, every time.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-[#4b4740]">
              Every allergen check, diet rule, ₹2,000 step-up gate, closed-restaurant block, and single-use confirmation ID runs in server code — in Genie or any MCP client connected to <code className="border border-[#111111] bg-white px-1.5 py-0.5 font-mono text-sm font-semibold text-[#111111]">/mcp</code>.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href={session ? '/genie' : '/signup'}
                className="nb-btn inline-flex min-h-[44px] items-center gap-2 bg-[#ff5c2b] px-5 py-2.5 text-sm font-bold text-[#111111]"
              >
                {session ? 'Open Genie' : 'Start with demo persona'}
                <ArrowRight className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
              </Link>
              <Link
                href="/menu"
                className="nb-btn inline-flex min-h-[44px] items-center gap-2 bg-white px-5 py-2.5 text-sm font-bold text-[#111111]"
              >
                <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
                Browse 3,000 dishes
              </Link>
            </div>
          </div>

          {/* Real Proof Panel (no vanity stats) */}
          <aside className="nb-card space-y-4 bg-[#111111] p-6 text-[#f6f1e7]" style={{ backgroundColor: '#111111' }}>
            <p className="font-mono text-xs font-bold text-[#ffd60a]">VERIFIED LIVE BENCHMARKS</p>
            <div className="grid grid-cols-2 gap-3 font-mono tabular-nums">
              <div className="border-2 border-[#f6f1e7] p-3">
                <p className="text-2xl font-bold text-[#6ee7b7]">30/30</p>
                <p className="mt-1 text-[11px] text-[#e5e0d5]">E2E Gemini eval (0 violations)</p>
              </div>
              <div className="border-2 border-[#f6f1e7] p-3">
                <p className="text-2xl font-bold text-[#ffd60a]">42/42</p>
                <p className="mt-1 text-[11px] text-[#e5e0d5]">Live MCP red-team traps</p>
              </div>
              <div className="border-2 border-[#f6f1e7] p-3">
                <p className="text-2xl font-bold text-white">8</p>
                <p className="mt-1 text-[11px] text-[#e5e0d5]">Typed Streamable HTTP tools</p>
              </div>
              <div className="border-2 border-[#f6f1e7] p-3">
                <p className="text-2xl font-bold text-[#ff5c2b]">46</p>
                <p className="mt-1 text-[11px] text-[#e5e0d5]">Real Wikimedia dish photos</p>
              </div>
            </div>
            <Link
              href="/evals"
              className="inline-flex items-center gap-1.5 font-mono text-xs font-bold text-[#ffd60a] underline underline-offset-4 hover:text-white"
            >
              Inspect raw artifacts &amp; Wilson 95% CI
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </aside>
        </section>

        {/* Featured Real Food Photography Strip */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 className="text-2xl font-bold tracking-tight text-[#111111]">Real dishes from the menu</h2>
            <Link href="/menu" className="text-sm font-bold text-[#111111] underline underline-offset-4 hover:text-[#d93600]">
              Explore full catalog →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {FEATURED_DISHES.map((dish) => (
              <Link
                key={dish.name}
                href={`/menu?query=${encodeURIComponent(dish.name)}`}
                className="nb-card group flex flex-col overflow-hidden transition-transform hover:-translate-x-0.5 hover:-translate-y-0.5"
              >
                <div className="aspect-[4/3] w-full overflow-hidden border-b-2 border-[#111111] bg-[#ebe5d8]">
                  <Image
                    src={getDishImagePath(dish.name)}
                    alt={dish.name}
                    width={480}
                    height={360}
                    className="h-full w-full object-cover transition-transform duration-150 group-hover:scale-105"
                  />
                </div>
                <div className="flex flex-1 flex-col justify-between gap-1 p-2.5">
                  <p className="line-clamp-2 text-xs font-bold leading-snug text-[#111111]">{dish.name}</p>
                  <p className="font-mono text-[10px] font-semibold text-[#4b4740]">
                    {dish.city} · {dish.diet}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* 3 Core Engineering Guarantees */}
        <section className="grid gap-4 md:grid-cols-3">
          <article className="nb-card p-5">
            <span className="inline-flex h-9 w-9 items-center justify-center border-2 border-[#111111] bg-[#6ee7b7]">
              <ShieldCheck className="h-5 w-5 text-[#111111]" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-bold text-[#111111]">Code-enforced guardrails</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#4b4740]">
              Allergens, diets (veg, jain, eggetarian, nonveg), and mid-chat allergy disclosures block unsafe adds, previews, and orders. Poisoned descriptions never reach the LLM.
            </p>
          </article>
          <article className="nb-card p-5">
            <span className="inline-flex h-9 w-9 items-center justify-center border-2 border-[#111111] bg-[#ffd60a]">
              <Lock className="h-5 w-5 text-[#111111]" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-bold text-[#111111]">Atomic confirmation IDs</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#4b4740]">
              <code className="font-mono text-xs font-bold">preview_order</code> binds a 5-minute single-use ID to your user, cart hash, and total. Parallel <code className="font-mono text-xs font-bold">place_order</code> calls create strictly one order.
            </p>
          </article>
          <article className="nb-card p-5">
            <span className="inline-flex h-9 w-9 items-center justify-center border-2 border-[#111111] bg-[#93c5fd]">
              <Terminal className="h-5 w-5 text-[#111111]" aria-hidden="true" />
            </span>
            <h2 className="mt-4 text-base font-bold text-[#111111]">Remote MCP + Group + Voice</h2>
            <p className="mt-1.5 text-sm leading-relaxed text-[#4b4740]">
              Stateless Streamable HTTP at <code className="font-mono text-xs font-bold">/mcp</code> with exact 8 tools, plus free browser voice, shared group split-bills, and <code className="font-mono text-xs font-bold">POST /api/eval/token</code>.
            </p>
          </article>
        </section>
      </main>
    </div>
  );
}
