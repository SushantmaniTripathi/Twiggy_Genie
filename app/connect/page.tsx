import { WorkspaceShell } from '@/components/workspace-shell';
import { ConnectClient } from '@/components/connect-client';
import { getAuthenticatedSession } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

export default async function ConnectPage() {
  const session = await getAuthenticatedSession().catch(() => null);
  return (
    <WorkspaceShell email={session?.email ?? null} sectionLabel="MCP Server">
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
        <div className="space-y-1.5">
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--color-ink)]">MCP server</h1>
          <p className="max-w-2xl text-sm text-[var(--color-muted)]">
            Connect Claude Desktop, Cursor, or MCP Inspector directly to Twiggy Genie using the same server-enforced guardrails and confirmation flow.
          </p>
        </div>
        <ConnectClient isLoggedIn={Boolean(session?.userId)} />
      </main>
    </WorkspaceShell>
  );
}