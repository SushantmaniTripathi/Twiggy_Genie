import Link from 'next/link';
import { ArrowRight, Lock, ShieldCheck, Terminal } from 'lucide-react';
import { AppNav } from '@/components/app-nav';
import { getAuthenticatedSession } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await getAuthenticatedSession().catch(() => null);

  return (
    <div className="min-h-screen">
      <AppNav email={session?.email ?? null} />
      <main className="mx-auto max-w-5xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl space-y-5">
          <p className="inline-flex items-center rounded-full border border-orange-200 bg-orange-50 px-3 py-1 text-xs font-medium text-orange-800">
            120 restaurants · 3,000 dishes · 6 Indian cities
          </p>
          <h1 className="text-4xl font-semibold tracking-tight text-stone-900 sm:text-5xl">
            Safe natural-language food ordering over Genie &amp; MCP
          </h1>
          <p className="text-base leading-relaxed text-stone-600">
            Every allergen check, diet rule, ₹2,000 confirmation gate, closed-restaurant block, and single-use preview ID is enforced in server code—whether you order in Genie or connect Claude Desktop, Cursor, or MCP Inspector to <code>/mcp</code>.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href={session ? '/genie' : '/signup'}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-orange-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
            >
              {session ? 'Open Genie' : 'Get started'}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href={session ? '/profile' : '/login'}
              className="inline-flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-5 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
            >
              {session ? 'Manage MCP tokens' : 'Log in'}
            </Link>
          </div>
        </div>

        <section className="mt-16 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border border-stone-200 bg-white p-5">
            <ShieldCheck className="h-5 w-5 text-emerald-700" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-semibold text-stone-900">Code-enforced guardrails</h2>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              Allergens and diets (veg, jain, eggetarian, nonveg) are blocked at add, preview, and atomic order placement. Untrusted descriptions never reach the LLM.
            </p>
          </div>
          <div className="rounded-xl border border-stone-200 bg-white p-5">
            <Lock className="h-5 w-5 text-orange-600" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-semibold text-stone-900">Atomic confirmation IDs</h2>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              <code>preview_order</code> binds a 5-minute single-use ID to your user, cart hash, and total. Parallel <code>place_order</code> calls create strictly one order.
            </p>
          </div>
          <div className="rounded-xl border border-stone-200 bg-white p-5">
            <Terminal className="h-5 w-5 text-stone-800" aria-hidden="true" />
            <h2 className="mt-3 text-sm font-semibold text-stone-900">Standard remote MCP</h2>
            <p className="mt-1 text-xs leading-relaxed text-stone-600">
              Stateless Streamable HTTP at <code>/mcp</code> with 8 typed tools, per-user SHA-256 bearer tokens, and <code>POST /api/eval/token</code> for automated tests.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}