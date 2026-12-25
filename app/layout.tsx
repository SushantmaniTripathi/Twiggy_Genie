import type { Metadata } from 'next';
import Link from 'next/link';
import { JetBrains_Mono, Space_Grotesk } from 'next/font/google';
import './globals.css';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-space-grotesk',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains-mono',
});

export const metadata: Metadata = {
  title: 'Twiggy Genie — Safe Food Ordering over Genie & MCP',
  description: 'Code-enforced diet, allergen, and confirmation guardrails over a stateless Streamable HTTP MCP server and Genie web agent.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${spaceGrotesk.variable} ${jetbrainsMono.variable}`}>
      <body className="flex min-h-screen flex-col antialiased">
        <div className="flex-1">{children}</div>
        <footer className="border-t-2 border-[#111111] bg-[#f6f1e7]">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 text-xs font-medium text-[#111111] sm:px-6">
            <span>Twiggy Genie · 120 restaurants · 3,000 dishes · 6 Indian cities</span>
            <div className="flex flex-wrap items-center gap-4">
              <Link href="/menu" className="underline underline-offset-2 hover:text-[#d93600]">Menu Gallery</Link>
              <Link href="/evals" className="underline underline-offset-2 hover:text-[#d93600]">Evals (30/30 · 42/42)</Link>
              <Link href="/credits" className="underline underline-offset-2 hover:text-[#d93600]">Image Credits</Link>
            </div>
          </div>
        </footer>
      </body>
    </html>
  );
}
