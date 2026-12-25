'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BarChart3, LogOut, UtensilsCrossed, User, Users, Zap } from 'lucide-react';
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
    `inline-flex min-h-[36px] items-center gap-1.5 border-2 border-[#111111] px-2.5 py-1 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d93600] sm:text-sm ${
      active ? 'bg-[#ffd60a] text-[#111111] shadow-[2px_2px_0_#111111]' : 'border-transparent bg-transparent text-[#111111] hover:border-[#111111] hover:bg-white'
    }`;

  return (
    <header className="sticky top-0 z-20 border-b-2 border-[#111111] bg-[#f6f1e7]">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link
          href={email ? '/genie' : '/'}
          className="inline-flex items-center gap-2 text-base font-bold tracking-tight text-[#111111] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#d93600]"
        >
          <span className="inline-flex h-8 w-8 items-center justify-center border-2 border-[#111111] bg-[#ff5c2b] text-[#111111] shadow-[2px_2px_0_#111111]">
            <Zap className="h-4 w-4 stroke-[2.5]" aria-hidden="true" />
          </span>
          <span className="whitespace-nowrap">TWIGGY GENIE</span>
        </Link>

        <nav className="flex items-center gap-1.5 sm:gap-2">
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
                className="nb-btn inline-flex min-h-[36px] items-center justify-center bg-white px-2.5 text-[#111111]"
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
              <Link
                href="/signup"
                className="nb-btn inline-flex min-h-[36px] items-center bg-[#ff5c2b] px-3 py-1 text-xs font-bold text-[#111111] sm:text-sm"
              >
                Sign up
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
