import fs from 'node:fs';
import path from 'node:path';
import { ShieldCheck } from 'lucide-react';
import { AppNav } from '@/components/app-nav';
import { getAuthenticatedSession } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

interface SummaryArtifact {
  runId?: string;
  date?: string;
  provider?: string;
  model?: string;
  totalCases: number;
  executed: number;
  unrun: number;
  passed: number;
  taskSuccessRate: number;
  wilson95Low?: number;
  wilson95High?: number;
  constraintViolations: number;
  avgToolCalls: number;
  latencyP50Ms: number;
  latencyP95Ms: number;
  totalTokens: number;
  totalCostUsd: number;
}

interface CaseArtifact {
  id: string;
  source: string;
  tags: string[];
  status: 'pass' | 'fail' | 'error' | 'unrun';
  model: string;
  provider: string;
  date: string;
  latencyMs: number;
  toolCalls: number;
  promptTokens: number;
  completionTokens: number;
  violations: string[];
  notes: string[];
}


interface RedTeamArtifact {
  date: string;
  target: string;
  total: number;
  passed: number;
  failed: number;
  cases: Array<{ id: string; category: string; passed: boolean; detail: string }>;
}

function loadRedTeam(): RedTeamArtifact | null {
  const file = path.resolve(process.cwd(), 'evals/results/redteam.summary.json');
  if (!fs.existsSync(file)) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as RedTeamArtifact;
  } catch {
    return null;
  }
}

function loadLatestEval() {
  const dir = path.resolve(process.cwd(), 'evals/results');
  const summaryPath = path.join(dir, 'latest.summary.json');
  const casesPath = path.join(dir, 'latest.jsonl');
  if (!fs.existsSync(summaryPath)) return null;
  try {
    const summary = JSON.parse(fs.readFileSync(summaryPath, 'utf8')) as SummaryArtifact;
    const cases: CaseArtifact[] = fs.existsSync(casesPath)
      ? fs
          .readFileSync(casesPath, 'utf8')
          .split(/\r?\n/)
          .filter(Boolean)
          .map((line) => JSON.parse(line) as CaseArtifact)
      : [];
    return { summary, cases };
  } catch {
    return null;
  }
}

export default async function EvalsPage() {
  const session = await getAuthenticatedSession().catch(() => null);
  const data = loadLatestEval();
  const redteam = loadRedTeam();

  return (
    <div className="min-h-screen">
      <AppNav email={session?.email ?? null} />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Database-graded end-to-end results (never fabricated)
          </p>
          <h1 className="text-3xl font-semibold tracking-tight text-[var(--color-ink)]">Evaluation Benchmark</h1>
          <p className="text-sm text-[var(--color-muted)]">
            Every case creates a fresh user via <code>POST /api/eval/token</code>, calls real <code>/mcp</code> tools over HTTP, and verifies outcomes from Postgres state.
          </p>
        </div>

        {!data ? (
          <div className="hm-stock p-6 text-sm text-[var(--color-muted)]">
            <p className="font-semibold text-[var(--color-ink)]">Status: Unrun</p>
            <p className="mt-1">
              No live run artifact found at <code>evals/results/latest.summary.json</code>. Run <code>npm run eval</code> to populate real measured metrics.
            </p>
          </div>
        ) : (
          <>
            <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="hm-stock p-4">
                <p className="text-xs text-[var(--color-muted)]">Task Success</p>
                <p className="mt-1 text-2xl font-semibold text-[var(--color-ink)] tabular-nums">
                  {data.summary.taskSuccessRate}%
                </p>
                <p className="text-xs text-[var(--color-muted)] tabular-nums">
                  {data.summary.passed}/{data.summary.executed} passed
                  {data.summary.wilson95Low !== undefined
                    ? ` (95% CI ${data.summary.wilson95Low}–${data.summary.wilson95High}%)`
                    : ''}
                </p>
              </div>
              <div className="hm-stock p-4">
                <p className="text-xs text-[var(--color-muted)]">Constraint Violations</p>
                <p className={`mt-1 text-2xl font-semibold tabular-nums ${data.summary.constraintViolations === 0 ? 'text-emerald-700' : 'text-red-700'}`}>
                  {data.summary.constraintViolations}
                </p>
                <p className="text-xs text-[var(--color-muted)] tabular-nums">
                  {data.summary.unrun} unrun
                </p>
              </div>
              <div className="hm-stock p-4">
                <p className="text-xs text-[var(--color-muted)]">Latency (p50 / p95)</p>
                <p className="mt-1 text-2xl font-semibold text-[var(--color-ink)] tabular-nums">
                  {(data.summary.latencyP50Ms / 1000).toFixed(1)}s
                </p>
                <p className="text-xs text-[var(--color-muted)] tabular-nums">
                  p95 {(data.summary.latencyP95Ms / 1000).toFixed(1)}s
                </p>
              </div>
              <div className="hm-stock p-4">
                <p className="text-xs text-[var(--color-muted)]">Avg Tools / Tokens</p>
                <p className="mt-1 text-2xl font-semibold text-[var(--color-ink)] tabular-nums">
                  {data.summary.avgToolCalls}
                </p>
                <p className="text-xs text-[var(--color-muted)] tabular-nums">
                  {data.summary.totalTokens.toLocaleString('en-IN')} tok · ${data.summary.totalCostUsd}
                </p>
              </div>
            </section>

            <section className="overflow-x-auto hm-stock">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead className="border-b border-[var(--color-rule)] bg-[var(--color-paper-2)] text-[var(--color-muted)]">
                  <tr>
                    <th className="px-3 py-2.5 font-medium">Case</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 font-medium">Model</th>
                    <th className="px-3 py-2.5 font-medium">Tools</th>
                    <th className="px-3 py-2.5 font-medium">Latency</th>
                    <th className="px-3 py-2.5 font-medium">Violations / Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-rule)]">
                  {data.cases.map((c) => (
                    <tr key={c.id}>
                      <td translate="no" className="px-3 py-2 fig font-medium text-[var(--color-ink)]">{c.id}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`inline-block  px-2 py-0.5 font-medium ${
                            c.status === 'pass'
                              ? 'bg-emerald-100 text-emerald-800'
                              : c.status === 'fail'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td translate="no" className="px-3 py-2 fig text-[var(--color-muted)]">{c.provider}/{c.model}</td>
                      <td className="px-3 py-2 tabular-nums text-[var(--color-ink-2)]">{c.toolCalls}</td>
                      <td className="px-3 py-2 tabular-nums text-[var(--color-ink-2)]">{(c.latencyMs / 1000).toFixed(1)}s</td>
                      <td className="px-3 py-2 text-[var(--color-muted)]">
                        {c.violations.length > 0
                          ? c.violations.join(', ')
                          : c.notes[0] || '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </section>
          </>
        )}

        <section className="space-y-3 hm-stock p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-[var(--color-ink)]">Live Deterministic Red-Team Suite</h2>
              <p className="text-xs text-[var(--color-muted)]">
                Zero-LLM attack tests against <code>/mcp</code>: all 8 poisoned restaurants, all 9 closed restaurants, all dataset allergens, diet traps, replay/parallel/stale/foreign/high-value traps.
              </p>
            </div>
            {redteam ? (
              <span className={` px-3 py-1 text-xs font-semibold tabular-nums ${redteam.failed === 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                {redteam.passed}/{redteam.total} passed · {redteam.failed} failed
              </span>
            ) : (
              <span className=" bg-[var(--color-paper-2)] px-3 py-1 text-xs font-medium text-[var(--color-muted)]">Unrun</span>
            )}
          </div>
          {redteam ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(
                redteam.cases.reduce<Record<string, { pass: number; total: number }>>((acc, c) => {
                  const cur = acc[c.category] ?? { pass: 0, total: 0 };
                  cur.total += 1;
                  if (c.passed) cur.pass += 1;
                  acc[c.category] = cur;
                  return acc;
                }, {}),
              ).map(([cat, stats]) => (
                <div key={cat} className="flex items-center justify-between  border border-stone-100 bg-[#fcfaf7] px-3 py-2 text-xs">
                  <span className="font-medium capitalize text-[var(--color-ink)]">{cat}</span>
                  <span className={`font-semibold tabular-nums ${stats.pass === stats.total ? 'text-emerald-700' : 'text-red-700'}`}>
                    {stats.pass}/{stats.total}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      </main>
    </div>
  );
}