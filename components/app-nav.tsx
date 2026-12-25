'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BarChart3, LogOut, User, Users, UtensilsCrossed } from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/db/supabase-browser';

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
    `inline-flex min-h-[36px] items-center gap-1.5 rounded-[var(--radius-input)] px-2.5 py-1.5 text-sm font-medium transition-colors ${
      active
        ? 'bg-[var(--color-cotton)] text-[var(--color-ink)] shadow-[var(--edge-stock)]'
        : 'text-[var(--color-muted)] hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)]'
    }`;

  return (
    <header className="sticky top-0 z-20 border-b border-[var(--color-rule)] bg-[var(--color-paper)]">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link
          href={email ? '/genie' : '/'}
          className="inline-flex items-center gap-2 text-base font-semibold tracking-tight text-[var(--color-ink)]"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-[var(--color-board)] text-xs font-semibold text-[var(--color-board-type)]">
            T
          </span>
          <span className="whitespace-nowrap">Twiggy Genie</span>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-1.5">
          <Link href="/menu" className={navClass(pathname === '/menu')}>
            <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Menu</span>
          </Link>
          <Link href="/evals" className={navClass(pathname === '/evals')}>
            <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Evals</span>
          </Link>
          {email ? (
            <>
              <Link href="/genie" className={navClass(pathname === '/genie')}>
                Genie
              </Link>
              <Link href="/group" className={navClass(pathname.startsWith('/group'))}>
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Group</span>
              </Link>
              <Link href="/profile" className={navClass(pathname === '/profile')}>
                <User className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Profile</span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="hm-btn hm-btn--card min-h-[36px] px-2.5 text-sm"
                aria-label="Log out"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className={navClass(pathname === '/login')}>
                Log in
              </Link>
              <Link href="/signup" className="hm-btn hm-btn--ink min-h-[36px] px-3.5 text-sm">
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
