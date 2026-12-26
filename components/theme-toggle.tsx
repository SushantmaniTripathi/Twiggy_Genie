'use client';

import { useSyncExternalStore } from 'react';
import { Moon, Sun } from 'lucide-react';

const THEME_EVENT = 'twg-theme-change';

function subscribe(callback: () => void) {
  window.addEventListener(THEME_EVENT, callback);
  window.addEventListener('storage', callback);
  return () => {
    window.removeEventListener(THEME_EVENT, callback);
    window.removeEventListener('storage', callback);
  };
}

function getSnapshot(): 'light' | 'dark' {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

function getServerSnapshot(): 'light' | 'dark' {
  return 'light';
}

export function ThemeToggle({
  compact = true,
  className = '',
}: {
  compact?: boolean;
  className?: string;
}) {
  const theme = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const isDark = theme === 'dark';

  function toggle() {
    const next = isDark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('twg_theme', next);
    } catch {}
    window.dispatchEvent(new Event(THEME_EVENT));
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
      className={`inline-flex shrink-0 items-center justify-center rounded-[10px] border border-[var(--color-rule)] bg-[var(--color-cotton)] text-[var(--color-ink-2)] transition-colors hover:border-[var(--color-rule-2)] hover:bg-[var(--color-paper-2)] hover:text-[var(--color-ink)] ${
        compact ? 'h-9 w-9' : 'min-h-[38px] gap-2.5 px-3 text-sm font-medium'
      } ${className}`}
    >
      {isDark ? (
        <Sun className="h-4 w-4 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 shrink-0" aria-hidden="true" />
      )}
      {!compact ? <span className="twg-rail-label">{isDark ? 'Light mode' : 'Dark mode'}</span> : null}
    </button>
  );
}