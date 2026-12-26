'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  LogOut,
  MessageSquare,
  Package,
  Store,
  Terminal,
  User,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/db/supabase-browser';
import { BrandMark } from './app-nav';

const RAIL_LINKS = [
  { href: '/genie', label: 'Genie', icon: MessageSquare },
  { href: '/restaurants', label: 'Restaurants', icon: Store },
  { href: '/menu', label: 'Menu', icon: UtensilsCrossed },
  { href: '/orders', label: 'Orders', icon: Package },
  { href: '/group', label: 'Group', icon: Users },
  { href: '/connect', label: 'MCP', icon: Terminal },
  { href: '/profile', label: 'Profile', icon: User },
] as const;

export function GenieRail({ userEmail }: { userEmail?: string | null }) {
  const pathname = usePathname();
  const router = useRouter();

  async function logout() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  return (
    <>
      {/* Mobile compact header */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--color-rule)] bg-[var(--color-rail)] px-3 lg:hidden">
        <Link href="/genie" className="inline-flex shrink-0 items-center gap-2 text-base font-semibold text-[var(--color-ink)]" style={{ fontFamily: 'var(--font-display)' }}>
          <BrandMark />
          <span>Twiggy Genie</span>
        </Link>
        <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Mobile">
          {RAIL_LINKS.map((item) => {
            const Icon = item.icon;
            const active = item.href === '/group' ? pathname.startsWith('/group') : pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-label={item.label}
                className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] ${active ? 'bg-white text-[var(--color-paid)] shadow-xs' : 'text-[var(--color-muted)]'}`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </Link>
            );
          })}
        </nav>
      </header>

      {/* Desktop left linen navigation rail */}
      <aside className="hidden h-full w-[224px] shrink-0 flex-col border-r border-[var(--color-rule)] bg-[var(--color-rail)] px-3 py-4 lg:flex">
        <Link href="/genie" className="mb-6 flex items-center gap-2.5 px-2 text-lg font-semibold tracking-tight text-[var(--color-ink)]" style={{ fontFamily: 'var(--font-display)' }}>
          <BrandMark />
          <span>Twiggy Genie</span>
        </Link>

        <nav className="flex-1 space-y-1" aria-label="Workspace">
          {RAIL_LINKS.map((item) => {
            const Icon = item.icon;
            const active = item.href === '/group' ? pathname.startsWith('/group') : pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex min-h-[40px] items-center gap-3 rounded-[10px] px-3 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-white text-[var(--color-ink)] shadow-xs ring-1 ring-[var(--color-rule)]'
                    : 'text-[var(--color-muted)] hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)]'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[var(--color-paid)]' : ''}`} aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="space-y-2 border-t border-[var(--color-rule)] pt-3">
          {userEmail ? (
            <p className="truncate px-3 text-xs text-[var(--color-muted)]" title={userEmail}>{userEmail}</p>
          ) : null}
          <button
            type="button"
            onClick={() => void logout()}
            className="flex min-h-[38px] w-full items-center gap-3 rounded-[10px] px-3 text-sm font-medium text-[var(--color-muted)] transition-colors hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)]"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </aside>
    </>
  );
}
