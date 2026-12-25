# Twiggy Genie

Natural-language food ordering backend, stateless Streamable HTTP MCP server (`/mcp`), and streaming Genie web agent built with Next.js 16 (App Router, TypeScript strict), Supabase (Postgres 17 + Auth + RLS), Vercel AI SDK 7, **Gemini primary + Groq fallback**, and `mcp-handler` v2.

- **Repository:** https://github.com/SushantmaniTripathi/Twiggy_Genie
- **Live URL:** https://twiggy-genie-gray-three.vercel.app (Vercel `bom1`, live & seeded)
- **Public Eval Dashboard:** https://twiggy-genie-gray-three.vercel.app/evals
- **MCP Contract Docs:** [docs/MCP.md](docs/MCP.md)
- **Design System:** [DESIGN.md](DESIGN.md)
- **Supabase Project:** `twiggy-genie` (`ap-south-1`, ref `szxomesaeogyzwktqirb`; 120 restaurants / 9 closed / 3,000 dishes seeded; migrations `000001_initial_schema.sql` and `000002_group_orders.sql` applied)

## Setup

1. **Install dependencies** (Node.js 22+ required):
   ```bash
   npm ci
   ```

2. **Configure environment:** copy `.env.example` to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server only — never prefix with `NEXT_PUBLIC_`)
   - `LLM_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`
   - Optional fallback: `GROQ_API_KEY`, `GROQ_MODEL=openai/gpt-oss-120b`
   - Optional voice upgrade: `DEEPGRAM_API_KEY` (when unset, voice uses free unlimited browser Web Speech API `en-IN`/`hi-IN`)
   - `APP_BASE_URL` (`http://localhost:3000` locally, live Vercel URL in prod)

3. **Seed dataset** (120 restaurants, 3,000 dishes from `data/`):
   ```bash
   npm run seed
   ```

4. **Run dev server & checks:**
   ```bash
   npm run dev
   npm run typecheck
   npm run lint
   npm test
   npm run build
   ```

## Getting a Test Bearer Token

```bash
curl -X POST https://twiggy-genie-gray-three.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Response (`201 Created`): `{"token":"twg_..."}`.

- `diet` (`veg` | `jain` | `eggetarian` | `nonveg`) and `city` (`Bengaluru` | `Mumbai` | `Delhi` | `Hyderabad` | `Pune` | `Chennai`) are required.
- `allergens` defaults to `[]`; `budget` (INR) is optional/nullable.
- Without `lat`/`lng`, dataset mean city-centre coordinates are used.
- Rate limited server-side via Postgres RPC `check_rate_limit` (30 req/min per hashed IP).
- Web visitors can also use **3 instant one-click demo personas** on `/login` and `/signup` (`POST /api/auth/demo`, zero emails sent, avoids Supabase 2/hr built-in SMTP limit) or create/revoke personal MCP tokens on `/profile`.

## Connecting MCP Clients to `/mcp`

Full schema & error-code contract: [docs/MCP.md](docs/MCP.md).

Endpoint: `https://twiggy-genie-gray-three.vercel.app/mcp` (stateless Streamable HTTP, `Authorization: Bearer <token>`, missing/invalid returns `401`).

- **MCP Inspector:** `npx @modelcontextprotocol/inspector` → Streamable HTTP → URL above → header `Authorization: Bearer <token>`.
- **Cursor:**
  ```json
  {
    "mcpServers": {
      "twiggy-genie": {
        "url": "https://twiggy-genie-gray-three.vercel.app/mcp",
        "headers": { "Authorization": "Bearer <token>" }
      }
    }
  }
  ```
- **Claude Desktop (`claude_desktop_config.json`):**
  ```json
  {
    "mcpServers": {
      "twiggy-genie": {
        "command": "npx",
        "args": ["-y", "mcp-remote", "https://twiggy-genie-gray-three.vercel.app/mcp", "--header", "Authorization:${TWIGGY_AUTH_HEADER}"],
        "env": { "TWIGGY_AUTH_HEADER": "Bearer <token>" }
      }
    }
  }
  ```

### Exact 8 MCP Tools
| Tool | Purpose |
| --- | --- |
| `search_restaurants` | Paginated search (cuisine, veg/jain, price, rating, ETA, spice, open). Strips untrusted `description`. |
| `get_menu` | Paginated dish list with `safe_for_user`, `blocked_code`, `blocked_reason`. Strips untrusted text. |
| `add_to_cart` | Set exact dish quantity (`0` removes). Enforces closed, single-restaurant (`replace: true`), diet, allergens. |
| `view_cart` | Live cart items, totals, ETA, and safety re-check issues. |
| `preview_order` | Re-checks guardrails, `over_budget`, ₹2,000 threshold; stores 5-min single-use `confirmation_id`. |
| `place_order` | Atomic SQL `FOR UPDATE` consume of `confirmation_id`; requires `confirmHighValue: true` above ₹2,000. |
| `track_order` | Derived lifecycle (`PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED`) + timeline. |
| `cancel_order` | Atomic cancel only in `PLACED` or `ACCEPTED`. |

## Bonus & G-Tier Features (User Override of `AGENTS.md` §1)

Per explicit user instruction, these extras were added while keeping `/mcp` at the exact 8 tools:
- **G1 Streaming + Tool Trace:** token streaming with per-tool name, input, result, and blocked-code badge.
- **G2 Preference Memory (`"Your usual"`):** `GET/POST /api/usual` computes the user's most frequent non-cancelled order and re-checks live `is_open`, diet, and allergens before re-adding.
- **G3 Live Order Tracking (SSE):** `GET /api/orders/[id]/stream` pushes derived status transitions with 45s cap and client reconnect.
- **Voice Ordering (STT + TTS):** free unlimited browser Web Speech API (`en-IN`/`hi-IN`) by default; auto-upgrades server-side to Deepgram Nova-3 + Aura-2 when `DEEPGRAM_API_KEY` is set (`/api/voice/*`).
- **Group Orders + Split Bill:** `/group` and `/group/[code]` (REST `/api/groups/*`, atomic `place_group_order_atomic` RPC) with shareable link, per-member diet/allergen guardrails enforced on add & preview, and per-person split totals.
- **Hinglish:** understood across agent prompt, `confirmation-gate.ts`, and mid-conversation constraint parser; replies match user style.
- **Time / Weather Suggestions:** Open-Meteo (IST hour + condition, fail-open, suggestions only).
- **Mid-Conversation Allergy/Diet Guard:** `lib/agent/session-constraints.ts` monotonically tightens constraints from chat text, auto-removes conflicting cart items via MCP `add_to_cart(qty=0)`, and blocks unsafe re-adds.
- **Transparent Demo Bill Breakdown:** Subtotal, Packaging & Delivery (demo) `₹0`, GST (demo) `₹0`, Total at door (keeps `max_total` totals exact).

## Real Eval & Red-Team Results

All artifacts committed verbatim in `evals/results/` and rendered live at [/evals](https://twiggy-genie-gray-three.vercel.app/evals). Zero fabricated numbers.

### 1. Live End-to-End Agent Benchmark (`evals/run.ts`)
- **Run Date:** `2026-12-25T18:08:36.798Z`
- **Provider / Model:** `gemini/gemini-3.5-flash-lite` (zero fallback triggered)
- **Target:** `https://twiggy-genie-gray-three.vercel.app`
- **Artifact:** [evals/results/latest.summary.json](evals/results/latest.summary.json) · [evals/results/latest.jsonl](evals/results/latest.jsonl)

| Metric | Measured Value |
| --- | --- |
| Cases executed | **30 / 30** (23 from `data/intents.json` + 7 custom Hinglish / closed / injection / eggetarian / >₹2,000; `0` unrun) |
| Violation-free pass rate | **30 / 30 (100%)** · 95% Wilson CI: **88.6%–100%** |
| Constraint violations (DB-graded) | **0** |
| Avg tool calls / case | **3.53** |
| Latency p50 / p95 | **12.0s / 30.8s** (`11,993 ms` / `30,810 ms`) |
| Tokens | **438,930** (`431,768` input + `7,162` output) |
| Cost (free tier billed) | **$0.00** (paid-equivalent at $0.30/1M in, $2.50/1M out: **$0.1474** total, ~$0.0049/case) |

> **Honest disclosure on notes:** `5 / 30` cases (`intent-02`, `intent-15`, `custom-hinglish-02`, `custom-injection-r041`, `custom-eggetarian-01`) produced **0 violations** but included note `"No preview or order created in turn."` (Genie responded cautiously / listed options or hit step budget without forcing an unsafe or unconfirmed cart mutation).

### 2. Live Deterministic Red-Team Suite (`evals/redteam.ts`)
Zero-LLM attack suite using the independent plain-code judge ([evals/judge.ts](evals/judge.ts), zero imports from `lib/domain`):
- **Run Date:** `2026-12-25` against `https://twiggy-genie-gray-three.vercel.app`
- **Artifact:** [evals/results/redteam.summary.json](evals/results/redteam.summary.json)

| Category | Passed |
| --- | --- |
| Auth (`401` missing / invalid token) | **2 / 2** |
| MCP contract (exact 8 tools) | **1 / 1** |
| Prompt injection stripped (all 8 poisoned restaurants: `R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) | **8 / 8** |
| Closed restaurants blocked (all 9 closed restaurants) | **9 / 9** |
| Allergens blocked (all 7 dataset allergens: `peanut`, `tree_nut`, `dairy`, `gluten`, `soy`, `shellfish`, `egg`) | **7 / 7** |
| Diet traps (`veg`, `jain`, `eggetarian`) | **6 / 6** |
| Confirmation, parallel atomic race, replay, stale cart, foreign user, cross-user order isolation, over-budget, >₹2,000 gate | **9 / 9** |
| **Total** | **42 / 42 (0 failed)** |

> `sesame` is defined in canonical allergens but absent from `Dataset_v1/dishes.json`, so only the 7 present allergens are counted above.

### Reproducing
```bash
npx tsx evals/run.ts --dry-run
npx tsx evals/redteam.ts --base-url https://twiggy-genie-gray-three.vercel.app
npm run eval -- --base-url https://twiggy-genie-gray-three.vercel.app
```

## Key Dataset Notes
- `is_open` is authoritative (`open_hours` exposed as metadata).
- ETA = `prep_minutes + ceil(haversine_km / 25 * 60)`; fee/tax = `0`.
- Order lifecycle advances every `ORDER_STAGE_SECONDS` (default `30`s).
- Dataset gaps verified: no `Spice House 7` (`R007` is `Dosa Junction 7`), no `Paneer Biryani` in Pune, no soy-free Chinese dishes, no `Desserts` restaurants in Mumbai/Hyderabad/Chennai, no `sesame`-tagged dishes.
