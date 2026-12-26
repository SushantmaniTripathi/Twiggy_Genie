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
import { ThemeToggle } from './theme-toggle';

export function BrandMark() {
  return (
    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--color-paid)] text-white shadow-sm">
      <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
    </span>
  );
}

export function AppNav({ email }: { email?: string | null }) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleLogout() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  }

  const navClass = (active: boolean) =>
    `inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[10px] px-3 py-1.5 text-sm font-medium transition-colors ${
      active
        ? 'bg-[var(--color-paper-2)] text-[var(--color-ink)]'
        : 'text-[var(--color-muted)] hover:bg-[var(--color-rail)] hover:text-[var(--color-ink)]'
    }`;

  return (
    <header className="sticky top-0 z-20 border-b border-[var(--color-rule)] bg-[var(--color-paper)]/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
        <Link href={email ? '/genie' : '/'} className="inline-flex shrink-0 items-center gap-2.5 text-lg font-semibold tracking-tight text-[var(--color-ink)]" style={{ fontFamily: 'var(--font-display)' }}>
          <BrandMark />
          <span className="whitespace-nowrap">Twiggy Genie</span>
        </Link>

        <nav className="flex items-center gap-1 overflow-x-auto" aria-label="Primary">
          {email ? (
            <Link href="/genie" className={navClass(pathname === '/genie')}>
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Genie</span>
            </Link>
          ) : null}
          <Link href="/restaurants" className={navClass(pathname === '/restaurants')}>
            <Store className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden md:inline">Restaurants</span>
          </Link>
          <Link href="/menu" className={navClass(pathname === '/menu')}>
            <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Menu</span>
          </Link>
          {email ? (
            <>
              <Link href="/orders" className={navClass(pathname === '/orders')}>
                <Package className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Orders</span>
              </Link>
              <Link href="/group" className={navClass(pathname.startsWith('/group'))}>
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Group</span>
              </Link>
            </>
          ) : null}
          <Link href="/connect" className={navClass(pathname === '/connect')}>
            <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">MCP</span>
          </Link>
          {email ? (
            <Link href="/profile" className={navClass(pathname === '/profile')}>
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">Profile</span>
            </Link>
          ) : null}
          <ThemeToggle compact className="ml-1" />
          {email ? (
            <button type="button" onClick={handleLogout} className="hm-btn hm-btn--card ml-1 min-h-[36px] shrink-0 px-2.5 text-sm" aria-label="Log out">
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <>
              <Link href="/login" className={navClass(pathname === '/login')}>Log in</Link>
              <Link href="/signup" className="hm-btn hm-btn--coral ml-1 min-h-[36px] shrink-0 px-4 text-sm">Get started</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}