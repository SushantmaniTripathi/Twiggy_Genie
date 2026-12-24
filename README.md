# Twiggy Genie

Natural-language food ordering backend, remote MCP server (`/mcp`), and streaming Genie web agent built with Next.js App Router, TypeScript strict mode, Supabase (Postgres 17 + Auth + RLS), Vercel AI SDK 7, Groq, and `mcp-handler` v2.

- **Repository:** https://github.com/SushantmaniTripathi/Twiggy_Genie
- **Live URL:** https://twiggy-genie-gray-three.vercel.app (Vercel project `twiggy-genie`, team `smkseriescontact-4087s-projects`, region `bom1`; seed + secret env vars pending for live orders/Genie).
- **Supabase Project:** `twiggy-genie` (`ap-south-1`, ref `szxomesaeogyzwktqirb`). Schema migration applied via `supabase/migrations/20261225000001_initial_schema.sql`.

## Setup

1. **Install dependencies** (Node.js 22+ required):
   ```bash
   npm install
   ```

2. **Configure environment:**
   Copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server only — never prefix with `NEXT_PUBLIC_`)
   - `GROQ_API_KEY` and `GROQ_MODEL`
   - `APP_BASE_URL` (`http://localhost:3000` locally, your Vercel URL in prod)

3. **Seed dataset** (120 restaurants, 3,000 dishes from `data/`):
   ```bash
   npm run seed
   ```

4. **Run dev server:**
   ```bash
   npm run dev
   ```

5. **Run verification checks:**
   ```bash
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

## Getting a Test Bearer Token

Automated tests can create a fresh isolated user and get an MCP bearer token via:

```bash
curl -X POST https://twiggy-genie-gray-three.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Response (`201 Created`):

```json
{ "token": "twg_..." }
```

- `diet` (`veg` | `jain` | `eggetarian` | `nonveg`) and `city` (`Bengaluru` | `Mumbai` | `Delhi` | `Hyderabad` | `Pune` | `Chennai`) are required.
- `allergens` defaults to `[]` if omitted.
- `budget` (in INR rupees) is optional/nullable.
- If no `lat`/`lng`/`address_text` is provided, the dataset mean city-centre coordinates are used.
- Rate limited server-side via Postgres RPC `check_rate_limit` (30 requests/min per hashed IP).

Web users can also sign up at `/signup` and create/revoke personal bearer tokens at `/profile`.

## Connecting MCP Clients to `/mcp`

Endpoint: `https://twiggy-genie-gray-three.vercel.app/mcp` (stateless Streamable HTTP, MCP SDK v2 / `mcp-handler` v2, supports both `2026-07-28` and 2025-era Streamable HTTP).

Auth header: `Authorization: Bearer <token>` (missing or invalid returns `401`).

### MCP Inspector
```bash
npx @modelcontextprotocol/inspector
```
Choose **Streamable HTTP**, URL `https://twiggy-genie-gray-three.vercel.app/mcp`, and add header `Authorization: Bearer <token>`.

### Cursor (`~/.cursor/mcp.json` or `.cursor/mcp.json`)
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "https://twiggy-genie-gray-three.vercel.app/mcp",
      "headers": {
        "Authorization": "Bearer <token>"
      }
    }
  }
}
```

### Claude Desktop (`claude_desktop_config.json`)
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "https://twiggy-genie-gray-three.vercel.app/mcp",
        "--header",
        "Authorization:${TWIGGY_AUTH_HEADER}"
      ],
      "env": {
        "TWIGGY_AUTH_HEADER": "Bearer <token>"
      }
    }
  }
}
```

### Exposed Tools (Exact 8)
| Tool | Purpose |
| --- | --- |
| `search_restaurants` | Paginated search with cuisine, veg/jain, price, rating, ETA, spice, open filters (strips untrusted `description`). |
| `get_menu` | Paginated dish list with `safe_for_user` and `blocked_code` tags for the active profile. |
| `add_to_cart` | Set exact dish quantity (`0` removes). Enforces closed-restaurant, single-restaurant (`replace: true`), diet, and allergen rules. |
| `view_cart` | Current cart items, totals, ETA, and live safety re-check issues. |
| `preview_order` | Re-checks guardrails, checks budget (`over_budget`) and ₹2,000 threshold, stores 5-min single-use `confirmation_id`. |
| `place_order` | Atomically consumes `confirmation_id` in Postgres (`FOR UPDATE`), re-checks all guardrails, requires `confirmHighValue: true` above ₹2,000. |
| `track_order` | Returns derived order status (`PLACED` → `ACCEPTED` → `PREPARING` → `OUT_FOR_DELIVERY` → `DELIVERED` or `CANCELLED`) and timeline. |
| `cancel_order` | Atomically cancels only when derived status is `PLACED` or `ACCEPTED`. |

## Evals (M6)

`evals/run.ts` defines **30 end-to-end cases** (23 from `data/intents.json` including all 13 unique templates + 7 custom Hinglish, closed-restaurant, prompt-injection, eggetarian, and >₹2,000 cases). It throttles between cases, handles `429` `Retry-After`, saves each case incrementally to `evals/results/*.jsonl`, supports `--resume <file>`, and grades from database state.

```bash
npx tsx evals/run.ts --dry-run    # Verify case loading (0 LLM calls)
npm run eval                      # Run against APP_BASE_URL with GROQ_API_KEY
```

### Current Eval Results
| Metric | Value |
| --- | --- |
| Status | **Unrun** (awaiting `SUPABASE_SERVICE_ROLE_KEY`, dataset seed, and `GROQ_API_KEY`) |
| Defined cases | 30 (23 dataset intents + 7 custom) |
| Task success | unrun |
| Constraint violations | unrun |
| Avg tool calls | unrun |
| Latency p50 / p95 | unrun |
| Tokens / Cost | unrun |

No numbers are fabricated; run `npm run eval` after setting `.env.local` to populate `evals/results/`.

## Key Rules & Dataset Notes
- `is_open` is the authoritative open/closed flag (`open_hours` exposed as metadata).
- ETA = `prep_minutes + ceil(haversine_km / 25 * 60)` (configurable via `DELIVERY_SPEED_KMH`); delivery fee/tax = `0`.
- Order lifecycle stages advance every `ORDER_STAGE_SECONDS` (default `30`s) from `placed_at`.
- Out of scope per `AGENTS.md`: G2 preference memory, voice, group orders, payments.
- Dataset gaps documented: no `Spice House 7` (`R007` is `Dosa Junction 7`), no `Paneer Biryani` in Pune, no soy-free Chinese dishes, and no `Desserts` restaurants in Mumbai/Hyderabad/Chennai.