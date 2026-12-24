export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col items-start justify-center gap-4 px-6">
      <h1 className="text-3xl font-semibold tracking-tight">Twiggy Genie</h1>
      <p className="text-neutral-600">
        Order food safely via Genie or connect any MCP client to <code>/mcp</code>.
      </p>
    </main>
  );
}