import type { Metadata } from 'next';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'Twiggy Genie — Calm, Safe Food Ordering',
  description: 'Code-enforced diet, allergen, and confirmation guardrails over a stateless Streamable HTTP MCP server and Genie web agent.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://api.fontshare.com" crossOrigin="anonymous" />
        <link
          href="https://api.fontshare.com/v2/css?f[]=general-sans@400,500,600&display=swap"
          rel="stylesheet"
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Geist+Mono:wght@400;500&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="flex min-h-screen flex-col antialiased">
        <div className="flex-1">{children}</div>
        <footer className="border-t border-[var(--color-rule)] bg-[var(--color-paper)]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs text-[var(--color-muted)] sm:px-6">
            <span>Twiggy Genie, 120 restaurants and 3,000 dishes across 6 cities</span>
            <div className="flex flex-wrap items-center gap-5">
              <Link href="/restaurants" className="text-[var(--color-ink-2)] underline decoration-[var(--color-rule-2)] underline-offset-4 hover:decoration-[var(--color-accent-2)]">Restaurants</Link>
              <Link href="/menu" className="text-[var(--color-ink-2)] underline decoration-[var(--color-rule-2)] underline-offset-4 hover:decoration-[var(--color-accent-2)]">Menu</Link>
              <Link href="/connect" className="text-[var(--color-ink-2)] underline decoration-[var(--color-rule-2)] underline-offset-4 hover:decoration-[var(--color-accent-2)]">MCP</Link>
              <Link href="/credits" className="text-[var(--color-ink-2)] underline decoration-[var(--color-rule-2)] underline-offset-4 hover:decoration-[var(--color-accent-2)]">Image credits</Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
