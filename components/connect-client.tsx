'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Check, Copy, KeyRound } from 'lucide-react';

const ENDPOINT = 'https://twiggy-genie-gray-three.vercel.app/mcp';

const TOOLS = [
  ['search_restaurants', 'Paginated restaurant search with cuisine, diet, price, rating, ETA, spice, and open filters.'],
  ['get_menu', 'Paginated menu dishes tagged with safe_for_user and blocked_code for the current profile.'],
  ['add_to_cart', 'Set exact dish quantity (0 removes). Blocks closed restaurants, allergens, and diet violations.'],
  ['view_cart', 'Returns current cart items, totals, ETA, and live safety re-check issues.'],
  ['preview_order', 'Creates a 5-minute single-use confirmation ID; flags over-budget and orders above ₹2,000.'],
  ['place_order', 'Atomically consumes the confirmation ID and re-checks every guardrail before creating an order.'],
  ['track_order', 'Returns derived order lifecycle status and timeline.'],
  ['cancel_order', 'Atomically cancels an order while it is Placed or Accepted.'],
] as const;

const CURL_SNIPPET = `curl -X POST https://twiggy-genie-gray-three.vercel.app/api/eval/token \\
  -H "Content-Type: application/json" \\
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'`;

const CURSOR_SNIPPET = `{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://twiggy-genie-gray-three.vercel.app/mcp",
      "headers": {
        "Authorization": "Bearer <token>"
      }
    }
  }
}`;

function CopyBlock({ label, code }: { label: string; code: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    await navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }
  return (
    <div className="hm-stock-flat overflow-hidden">
      <div className="flex items-center justify-between border-b border-[var(--color-rule)] bg-[var(--color-paper-2)] px-3 py-2">
        <span className="text-xs font-medium text-[var(--color-ink)]">{label}</span>
        <button type="button" onClick={() => void copy()} className="hm-btn hm-btn--card min-h-[28px] px-2.5 text-xs">
          {copied ? <Check className="h-3 w-3" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="fig overflow-x-auto bg-[var(--color-cotton)] p-3 text-xs leading-relaxed text-[var(--color-ink)]"><code>{code}</code></pre>
    </div>
  );
}

export function ConnectClient({ isLoggedIn }: { isLoggedIn: boolean }) {
  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <CopyBlock label="Remote Streamable HTTP endpoint" code={ENDPOINT} />
          <CopyBlock label="Get a temporary test bearer token" code={CURL_SNIPPET} />
          <CopyBlock label="Cursor / MCP client config" code={CURSOR_SNIPPET} />
        </div>
        <aside className="hm-board space-y-4 p-6">
          <div className="flex items-center gap-2 text-[var(--color-accent)]">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <p className="text-xs font-medium">Per-user authentication</p>
          </div>
          <p className="text-sm leading-relaxed text-[var(--color-board-type)]">
            Every request to <code className="fig">/mcp</code> requires a bearer token scoped to one user. Only SHA-256 hashes are stored; tokens can be revoked anytime.
          </p>
          <p className="text-xs leading-relaxed text-[var(--color-board-muted)]">
            For MCP Inspector, run <code className="fig">npx @modelcontextprotocol/inspector</code>, choose Streamable HTTP, and paste the URL and Authorization header.
          </p>
          <Link href={isLoggedIn ? '/profile' : '/login'} className="hm-btn hm-btn--card w-full text-sm">
            {isLoggedIn ? 'Manage MCP tokens' : 'Sign in for personal tokens'}
          </Link>
        </aside>
      </div>

      <section className="hm-stock overflow-x-auto">
        <div className="border-b border-[var(--color-rule)] px-4 py-3">
          <h2 className="text-base font-semibold text-[var(--color-ink)]">Available tools (8)</h2>
        </div>
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead className="border-b border-[var(--color-rule)] bg-[var(--color-paper-2)] text-xs text-[var(--color-muted)]">
            <tr>
              <th className="px-4 py-2.5 font-medium">Tool</th>
              <th className="px-4 py-2.5 font-medium">Behavior</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--color-rule)]">
            {TOOLS.map(([name, desc]) => (
              <tr key={name}>
                <td translate="no" className="fig whitespace-nowrap px-4 py-3 text-xs font-medium text-[var(--color-ink)]">{name}</td>
                <td className="px-4 py-3 text-xs text-[var(--color-muted)]">{desc}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
