'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BarChart3, LogOut, Sparkles, User, Users } from 'lucide-react';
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
    `inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600 ${
      active ? 'bg-stone-900 text-white' : 'text-stone-700 hover:bg-stone-100'
    }`;

  return (
    <header className="sticky top-0 z-20 border-b border-stone-200 bg-[#fcfaf7]/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4 sm:px-6">
        <Link
          href={email ? '/genie' : '/'}
          className="flex items-center gap-2 text-base font-semibold tracking-tight text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-orange-600 text-white">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <span>Twiggy Genie</span>
        </Link>

        <nav className="flex items-center gap-1.5 text-sm">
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
                className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-stone-600 transition-colors hover:bg-stone-100 hover:text-stone-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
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
                className="rounded-md bg-orange-600 px-3 py-1.5 font-medium text-white hover:bg-orange-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-orange-600"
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