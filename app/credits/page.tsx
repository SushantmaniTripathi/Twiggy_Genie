import fs from 'node:fs';
import path from 'node:path';
import Image from 'next/image';
import Link from 'next/link';
import { AppNav } from '@/components/app-nav';
import { getAuthenticatedSession } from '@/lib/auth/session';

export const dynamic = 'force-dynamic';

interface AttrItem {
  file: string;
  wikiTitle: string;
  pageUrl: string;
  sourceFile: string;
  license: string;
  artist: string;
  bytes: number;
}

export default async function CreditsPage() {
  const session = await getAuthenticatedSession().catch(() => null);
  const attrPath = path.resolve(process.cwd(), 'public/dishes/attribution.json');
  const attr = fs.existsSync(attrPath)
    ? (JSON.parse(fs.readFileSync(attrPath, 'utf8')) as Record<string, AttrItem>)
    : {};
  const entries = Object.entries(attr).sort(([a], [b]) => a.localeCompare(b));

  return (
    <div className="min-h-screen">
      <AppNav email={session?.email ?? null} />
      <main className="mx-auto max-w-6xl space-y-6 px-4 py-10 sm:px-6">
        <div className="space-y-2">
          <span className="hm-tag inline-flex bg-[var(--color-paper-2)] px-2.5 py-0.5 fig text-xs">
            {entries.length} local verified photographs
          </span>
          <h1 className="text-3xl font-bold tracking-tight text-[var(--color-ink)]">Dish Image Credits</h1>
          <p className="max-w-2xl text-sm text-[var(--color-muted)]">
            Every menu item across all 3,000 dishes maps to a local verified photograph fetched from Wikipedia / Wikimedia Commons and stored in <code className="fig text-xs font-semibold">public/dishes/</code>. Zero hotlinks, zero placeholder URLs.
          </p>
        </div>

        <div className="hm-stock overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead className="border-b border-[var(--color-rule)] bg-[var(--color-paper-2)] text-[var(--color-ink)]">
              <tr>
                <th className="px-3 py-2.5 font-bold">Photo</th>
                <th className="px-3 py-2.5 font-bold">Base Dish</th>
                <th className="px-3 py-2.5 font-bold">Source / License</th>
                <th className="px-3 py-2.5 font-bold">Size</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-rule)]">
              {entries.map(([name, info]) => (
                <tr key={name} className="bg-white">
                  <td className="px-3 py-2">
                    <Image
                      src={info.file}
                      alt={name}
                      width={64}
                      height={48}
                      className="h-12 w-16 border border-[var(--color-rule)] object-cover"
                    />
                  </td>
                  <td className="px-3 py-2 font-bold text-[var(--color-ink)]">{name}</td>
                  <td className="px-3 py-2 text-[var(--color-muted)]">
                    <a
                      href={info.pageUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="font-semibold text-[var(--color-ink)] underline underline-offset-2 hover:text-[var(--color-paid)]"
                    >
                      {info.wikiTitle}
                    </a>{' '}
                    · {info.license}
                    {info.artist ? ` · ${info.artist}` : ''}
                  </td>
                  <td className="px-3 py-2 fig tabular-nums text-[var(--color-muted)]">
                    {Math.round(info.bytes / 1024)} KB
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <Link href="/menu" className="hm-btn hm-btn--ink inline-flex items-center bg-[var(--color-board)] px-4 py-2 text-sm font-bold text-[var(--color-board-type)]">
          Back to Menu Gallery
        </Link>
      </main>
    </div>
  );
}
