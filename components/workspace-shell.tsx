import Link from 'next/link';
import type { ReactNode } from 'react';
import { MessageSquare } from 'lucide-react';
import { GenieRail } from './genie-rail';
import { ThemeToggle } from './theme-toggle';

export function WorkspaceShell({
  email,
  sectionLabel,
  children,
}: {
  email?: string | null;
  sectionLabel: string;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-[100dvh] flex-col bg-[var(--color-paper)] lg:flex-row">
      <GenieRail userEmail={email ?? null} />
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="hidden h-14 shrink-0 items-center justify-between gap-3 border-b border-[var(--color-rule)] bg-[var(--color-paper)]/90 px-6 backdrop-blur-sm lg:sticky lg:top-0 lg:z-20 lg:flex">
          <span className="text-sm font-medium text-[var(--color-muted)]">{sectionLabel}</span>
          <div className="flex items-center gap-2.5">
            {email ? (
              <Link
                href="/genie"
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[9px] border border-[var(--color-rule)] bg-[var(--color-cotton)] px-3 text-xs font-medium text-[var(--color-ink)] transition-colors hover:bg-[var(--color-paper-2)]"
              >
                <MessageSquare className="h-3.5 w-3.5 text-[var(--color-paid-ink)]" aria-hidden="true" />
                Ask Genie
              </Link>
            ) : null}
            <ThemeToggle compact />
          </div>
        </div>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}