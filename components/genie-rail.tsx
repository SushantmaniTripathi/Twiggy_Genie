'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, useSyncExternalStore } from 'react';
import {
  Camera,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Store,
  Terminal,
  User,
  UserPlus,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { createSupabaseBrowserClient } from '@/lib/db/supabase-browser';
import { BrandMark } from './app-nav';
import { ThemeToggle } from './theme-toggle';

const RAIL_EVENT = 'twg-rail-change';

function subscribeRail(callback: () => void) {
  window.addEventListener(RAIL_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(RAIL_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

function getRailSnapshot(): boolean {
  return document.documentElement.dataset.rail === 'collapsed';
}

function getRailServerSnapshot(): boolean {
  return false;
}

const AUTH_LINKS = [
  { href: '/genie', label: 'Genie', icon: MessageSquare },
  { href: '/restaurants', label: 'Restaurants', icon: Store },
  { href: '/menu', label: 'Menu', icon: UtensilsCrossed },
  { href: '/orders', label: 'Orders', icon: Package },
  { href: '/group', label: 'Group', icon: Users },
  { href: '/connect', label: 'MCP', icon: Terminal },
  { href: '/profile', label: 'Profile', icon: User },
] as const;

const PUBLIC_LINKS = [
  { href: '/restaurants', label: 'Restaurants', icon: Store },
  { href: '/menu', label: 'Menu', icon: UtensilsCrossed },
  { href: '/connect', label: 'MCP', icon: Terminal },
  { href: '/credits', label: 'Credits', icon: Camera },
] as const;

function isRouteActive(pathname: string, href: string): boolean {
  if (href === '/group') return pathname.startsWith('/group');
  return pathname === href;
}

export function GenieRail({ userEmail }: { userEmail?: string | null }) {
  const pathname = usePathname();
  const router = useRouter();
  const collapsed = useSyncExternalStore(subscribeRail, getRailSnapshot, getRailServerSnapshot);
  const [mobileOpen, setMobileOpen] = useState(false);

  const isLoggedIn = Boolean(userEmail);
  const links = isLoggedIn ? AUTH_LINKS : PUBLIC_LINKS;

  function toggleCollapsed() {
    const next = !collapsed;
    document.documentElement.dataset.rail = next ? 'collapsed' : 'expanded';
    try {
      localStorage.setItem('twg_rail_collapsed', next ? '1' : '0');
    } catch {}
    window.dispatchEvent(new Event(RAIL_EVENT));
  }

  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  async function logout() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    setMobileOpen(false);
    router.push('/login');
    router.refresh();
  }

  const renderLinks = (isMobileDrawer: boolean) => (
    <nav className="flex-1 space-y-1 overflow-y-auto" aria-label="Workspace">
      {links.map((item) => {
        const Icon = item.icon;
        const active = isRouteActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            title={!isMobileDrawer && collapsed ? item.label : undefined}
            aria-current={active ? 'page' : undefined}
            onClick={isMobileDrawer ? () => setMobileOpen(false) : undefined}
            className={`${isMobileDrawer ? '' : 'twg-rail-link'} group relative flex min-h-[40px] items-center gap-3 rounded-[10px] px-3 text-sm font-medium transition-colors ${
              active
                ? 'bg-[var(--color-rail-active)] text-[var(--color-ink)] ring-1 ring-[var(--color-rule)]'
                : 'text-[var(--color-muted)] hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)]'
            }`}
          >
            {active ? (
              <span
                aria-hidden="true"
                className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-[var(--color-paid)]"
              />
            ) : null}
            <Icon
              className={`h-4 w-4 shrink-0 ${active ? 'text-[var(--color-paid-ink)]' : 'group-hover:text-[var(--color-ink)]'}`}
              aria-hidden="true"
            />
            <span className={isMobileDrawer ? '' : 'twg-rail-label truncate'}>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );

  const renderFooter = (isMobileDrawer: boolean) => (
    <div className="space-y-2 border-t border-[var(--color-rule)] pt-3">
      <ThemeToggle
        compact={false}
        className={`w-full justify-start ${!isMobileDrawer && collapsed ? 'twg-rail-link px-0 justify-center' : ''}`}
      />
      {isLoggedIn ? (
        <>
          {userEmail ? (
            <p
              className={`${isMobileDrawer ? '' : 'twg-rail-label'} truncate px-3 text-xs text-[var(--color-muted)]`}
              title={userEmail}
            >
              {userEmail}
            </p>
          ) : null}
          <button
            type="button"
            title={!isMobileDrawer && collapsed ? 'Sign out' : undefined}
            onClick={() => void logout()}
            className={`${isMobileDrawer ? '' : 'twg-rail-link'} flex min-h-[38px] w-full items-center gap-3 rounded-[10px] px-3 text-sm font-medium text-[var(--color-muted)] transition-colors hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)]`}
          >
            <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className={isMobileDrawer ? '' : 'twg-rail-label'}>Sign out</span>
          </button>
        </>
      ) : (
        <div className="space-y-1.5">
          <Link
            href="/login"
            title={!isMobileDrawer && collapsed ? 'Log in' : undefined}
            onClick={isMobileDrawer ? () => setMobileOpen(false) : undefined}
            className={`${isMobileDrawer ? '' : 'twg-rail-link'} flex min-h-[38px] w-full items-center gap-3 rounded-[10px] border border-[var(--color-rule-2)] bg-[var(--color-cotton)] px-3 text-sm font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-paper-2)]`}
          >
            <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className={isMobileDrawer ? '' : 'twg-rail-label'}>Log in</span>
          </Link>
          <Link
            href="/signup"
            title={!isMobileDrawer && collapsed ? 'Get started' : undefined}
            onClick={isMobileDrawer ? () => setMobileOpen(false) : undefined}
            className={`${isMobileDrawer ? '' : 'twg-rail-link'} hm-btn hm-btn--coral min-h-[38px] w-full px-3 text-sm font-medium`}
          >
            <UserPlus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className={isMobileDrawer ? '' : 'twg-rail-label'}>Get started</span>
          </Link>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Mobile compact header with drawer trigger + theme toggle */}
      <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--color-rule)] bg-[var(--color-rail)] px-3 lg:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[var(--color-rule)] bg-[var(--color-cotton)] text-[var(--color-ink)] transition-colors hover:bg-[var(--color-paper-2)]"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
          <Link
            href={isLoggedIn ? '/genie' : '/'}
            className="inline-flex min-w-0 items-center gap-2 text-base font-semibold text-[var(--color-ink)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <BrandMark />
            <span className="truncate">Twiggy Genie</span>
          </Link>
        </div>
        <ThemeToggle compact />
      </header>

      {/* Mobile slide-over drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div
            className="fixed inset-0 bg-black/55 backdrop-blur-[2px]"
            onClick={() => setMobileOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-[264px] max-w-[82vw] flex-col border-r border-[var(--color-rule)] bg-[var(--color-rail)] px-3 py-4 shadow-xl">
            <div className="mb-5 flex items-center justify-between gap-2 px-1">
              <Link
                href={isLoggedIn ? '/genie' : '/'}
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 text-lg font-semibold tracking-tight text-[var(--color-ink)]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                <BrandMark />
                <span>Twiggy Genie</span>
              </Link>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="inline-flex h-8 w-8 items-center justify-center rounded-[8px] text-[var(--color-muted)] hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {renderLinks(true)}
            {renderFooter(true)}
          </aside>
        </div>
      ) : null}

      {/* Desktop sticky collapsible left rail */}
      <aside className="twg-rail hidden shrink-0 flex-col border-r border-[var(--color-rule)] bg-[var(--color-rail)] px-3 py-4 lg:sticky lg:top-0 lg:flex lg:h-[100dvh]">
        <div className="twg-rail-head mb-5 flex items-center justify-between gap-2 px-1">
          <Link
            href={isLoggedIn ? '/genie' : '/'}
            title={collapsed ? 'Twiggy Genie' : undefined}
            className="flex min-w-0 items-center gap-2.5 text-lg font-semibold tracking-tight text-[var(--color-ink)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <BrandMark />
            <span className="twg-rail-label truncate">Twiggy Genie</span>
          </Link>
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] text-[var(--color-muted)] transition-colors hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)]"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>

        {renderLinks(false)}
        {renderFooter(false)}
      </aside>
    </>
  );
}