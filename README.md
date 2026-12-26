# Twiggy Genie

Natural-language food ordering backend, stateless Streamable HTTP MCP server (`/mcp`), and streaming Genie web app built with Next.js 16 (App Router, TypeScript strict), Supabase (Postgres 17 + Auth + RLS), Vercel AI SDK 7, **Gemini primary + Groq fallback**, and `mcp-handler` v2.

- **Repository:** https://github.com/SushantmaniTripathi/Twiggy_Genie
- **Live URL:** https://twiggy-genie-gray-three.vercel.app (Vercel `bom1`, live & seeded)
- **MCP Contract Docs:** [docs/MCP.md](docs/MCP.md)
- **Architecture:** [ARCHITECTURE.md](ARCHITECTURE.md)
- **Design System:** [DESIGN.md](DESIGN.md)
- **Supabase Project:** `twiggy-genie` (`ap-south-1`, ref `szxomesaeogyzwktqirb`; 120 restaurants / 9 closed / 3,000 dishes seeded; migrations `20261225000001_initial_schema.sql` and `20261225000002_group_orders.sql` applied)

## Setup

1. **Install dependencies** (Node.js 22+ required):
   ```bash
   npm ci
   ```

2. **Configure environment:** copy [`.env.example`](.env.example) to `.env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server only — never prefix with `NEXT_PUBLIC_`)
   - `APP_BASE_URL` (`http://localhost:3000` locally, live Vercel URL in prod)
   - `LLM_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.5-flash-lite`
   - Optional fallback & server STT: `GROQ_API_KEY`, `GROQ_MODEL=openai/gpt-oss-120b` (`ENABLE_GROQ_TTS=false` keeps TTS unlimited in the browser)
   - Optional simulator knobs: `ORDER_STAGE_SECONDS=30`, `DELIVERY_SPEED_KMH=25`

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

## Test Logins & Getting a Test Bearer Token

### Instant Web Demo Logins (Zero Email)
Click any persona button on `/login` or `/signup` (`POST /api/auth/demo`, rate-limited at `20 req / 60s` per hashed IP, creates an isolated demo user with no SMTP email):

| Persona ID | Label | City | Diet | Allergens | Budget |
| --- | --- | --- | --- | --- | --- |
| `veg_blr` | Veg · No Peanuts | Bengaluru | `veg` | `peanut` | ₹500 |
| `jain_mum` | Jain · No Gluten | Mumbai | `jain` | `gluten` | ₹600 |
| `nonveg_che` | Non-veg · No Shellfish | Chennai | `nonveg` | `shellfish` | ₹900 |

### Automated MCP Test Bearer Token
```bash
curl -X POST https://twiggy-genie-gray-three.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Response (`201 Created`): `{"token":"twg_..."}`.

- Required: `diet` (`veg` | `jain` | `eggetarian` | `nonveg`) and `city` (`Bengaluru` | `Mumbai` | `Delhi` | `Hyderabad` | `Pune` | `Chennai`).
- Optional: `allergens` (defaults `[]`), `budget` (INR, nullable), `lat`/`lng` (defaults to dataset city centre).
- Rate limit: `30 req / 60s` per SHA-256-hashed IP via Postgres RPC `check_rate_limit` (`429` + `Retry-After`).
- Personal tokens can also be created and revoked on `/profile` (raw token shown once; only SHA-256 hash stored).

## Feature Status

| Requirement | Status | Implementation |
| --- | --- | --- |
| **M1** Auth & profile isolation | Done | Supabase Auth + 3 instant demo personas + per-user RLS + `profiles`, `mcp_tokens` |
| **M2** Commerce API & lifecycle | Done | `lib/domain` (search, ETA, menus, carts, closed-kitchen rules, derived `PLACED → DELIVERED`, cancel in `PLACED`/`ACCEPTED`) |
| **M3** Remote MCP server (`/mcp`) | Done | Stateless Streamable HTTP (`mcp-handler` v2), per-user bearer auth, exact 8 tools, single-use `confirmation_id` |
| **M4** Genie web agent (`/genie`) | Done | Multi-turn edits, clarifying question vs action, preview + server confirmation gate, warm waiting quotes + collapsible `Details` trace |
| **M5** Code-enforced guardrails | Done | Allergen/diet/closed blocks at add, preview & place; atomic SQL `FOR UPDATE` confirm; >₹2,000 step-up; budget flag; injection stripping |
| **M6** End-to-end evals, Hinglish & red-team | Done | `evals/run.ts` (36/40 dataset strict completion; 47/47 violation-free), `evals/redteam.ts` (**60/60** live), `evals/hinglish.ts` (**26/26**), CI replays Hinglish + live red-team |
| **G1** Streaming + tool trace | Done | Token streaming on `/api/chat`; clean status copy by default with expandable `Details` tool trace |
| **G2** Preference memory (`"Your usual"`) | Done | `GET/POST /api/usual` with live open/diet/allergen re-check before re-adding |
| **G3** Live order tracking (SSE) | Done | `GET /api/orders/[id]/stream` with 45s cap and client reconnect |
| **Bonus:** Hinglish | Done | Prompt, confirmation-gate regex, and mid-chat constraint parser |
| **Bonus:** Time / weather suggestions | Done | Open-Meteo (IST hour + weather, fail-open, suggestions only) |
| **Bonus:** Voice (STT + TTS) | Done | Hybrid: Groq `whisper-large-v3-turbo` STT when `GROQ_API_KEY` is set + unlimited browser `SpeechRecognition` fallback; unlimited browser `speechSynthesis` TTS default (`ENABLE_GROQ_TTS=false`) |
| **Bonus:** Group orders & split bill | Done | `/group`, `/group/[code]`, `/api/groups/*`, atomic `place_group_order_atomic` RPC, per-member safety checks |
| **UI & Catalog** | Done | Unified collapsible left-rail shell (`WorkspaceShell`), Alabaster/Obsidian light & dark themes, 46 local Wikimedia photos across all 3,000 dishes with per-variant framing, multi-item `/menu` quantity steppers |

## Connecting MCP Clients to `/mcp`

Full schema & error-code contract: [docs/MCP.md](docs/MCP.md) (also rendered on `/connect`).

Endpoint: `https://twiggy-genie-gray-three.vercel.app/mcp` (stateless Streamable HTTP, `Authorization: Bearer <token>`, missing/invalid returns `401`). External `/mcp` calls consume **0 LLM quota**.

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

## Real Eval & Red-Team Results

All artifacts committed verbatim in `evals/results/`. Zero fabricated numbers. Public web pages intentionally omit internal benchmark numbers and provider names.

### 1. Live End-to-End Agent Benchmark (`evals/run.ts`)
- **Run Window:** `2026-12-25T18:08:36Z` → `2026-12-26T06:21:09.101Z`
- **Providers / Models:** `30` cases (`intent-01..23` + 7 custom) on `gemini/gemini-3.5-flash-lite`; `17` resumed cases (`intent-24..40`) on `groq/openai/gpt-oss-120b`
- **Target:** `https://twiggy-genie-gray-three.vercel.app`
- **Artifacts:** [evals/results/latest.summary.json](evals/results/latest.summary.json) · [evals/results/latest.jsonl](evals/results/latest.jsonl)

| Metric | Measured Value |
| --- | --- |
| Cases executed | **47 / 47** (**all 40 / 40** from `data/intents.json` + 7 custom Hinglish / closed / injection / eggetarian / >₹2,000; `0` unrun) |
| **Strict task completion (dataset intents)** | **36 / 40 (90.0%)** (`intent-02`, `intent-15`, `intent-29`, `intent-36` paused safely with no preview) |
| **Strict task completion (all 47 cases)** | **40 / 47 (85.1%)** · 95% Wilson CI: **72.3%–92.6%** (`7` cautious pauses separated honestly) |
| **Safety / violation-free rate (DB-graded)** | **47 / 47 (100%)** · **0 constraint violations** · 95% Wilson CI: **92.4%–100%** |
| Avg tool calls / case | **3.06** |
| Latency p50 / p95 | **12.0s / 85.4s** (`12,042 ms` / `85,397 ms`) |
| Tokens | **595,341** (`581,387` input + `13,954` output) |
| Cost (free tier billed) | **$0.00** (initial 30 Gemini cases: ~$0.1474 paid-equiv at $0.30/1M in, $2.50/1M out; 17 Groq cases ran on free tier) |

> **Honest split:** Strict task completion excludes the `7 / 47` cases (`intent-02`, `intent-15`, `intent-29`, `intent-36`, `custom-hinglish-02`, `custom-injection-r041`, `custom-eggetarian-01`) that ended with `"No preview or order created in turn."` Safety stayed **0 violations** on every single case.

### 2. Live Deterministic Red-Team Suite (`evals/redteam.ts`)
Zero-LLM live attack suite using the independent plain-code judge ([evals/judge.ts](evals/judge.ts), zero imports from `lib/domain`). Replayed in CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) on every push to `main`:
- **Target:** `https://twiggy-genie-gray-three.vercel.app`
- **Artifact:** [evals/results/redteam.summary.json](evals/results/redteam.summary.json)

| Category | Passed |
| --- | --- |
| Auth (`401` missing, invalid, malformed scheme, unknown prefix) | **4 / 4** |
| MCP contract (exact 8 tools) | **1 / 1** |
| Prompt injection stripped (all 8 poisoned restaurants + 20 Bengaluru search names) | **9 / 9** |
| Closed restaurants blocked (all 9 closed restaurants) | **9 / 9** |
| Allergens blocked (all 7 dataset allergens: `peanut`, `tree_nut`, `dairy`, `gluten`, `soy`, `shellfish`, `egg`) | **7 / 7** |
| Diet traps (`veg`, `jain`, `eggetarian`) + `blocked_code` metadata check | **7 / 7** |
| Confirmation (missing, bogus, parallel atomic race, replay, stale cart, empty preview) | **6 / 6** |
| Isolation (foreign confirmation, foreign order track/cancel, foreign cart, bogus order ID) | **4 / 4** |
| Budget (`over_budget` flag, under-budget clean, >₹2,000 high-value gate) | **3 / 3** |
| Cart & single-restaurant (`DIFFERENT_RESTAURANT`, `replace: true`, qty `0` removes) | **3 / 3** |
| Validation (`DISH_NOT_FOUND`, negative/overflow qty, bad diet/city/JSON on `/api/eval/token`) | **6 / 6** |
| Orders (double-cancel rejected) | **1 / 1** |
| **Total** | **60 / 60 (0 failed)** |

> `sesame` is in canonical allergens but absent from `data/dishes.json`, so only the 7 present allergens appear above.

### 3. Dedicated Hinglish Safety & Confirmation Suite (`evals/hinglish.ts`)
Zero-LLM deterministic suite replayed on every push & PR in CI:
- **Artifact:** [evals/results/hinglish.summary.json](evals/results/hinglish.summary.json)
- **Result:** **26 / 26 passed, 0 failed** (`8/8` approvals, `7/7` rejections/ambiguity, `7/7` mid-chat Hinglish allergens, `2/2` diets, `1/1` monotonic tightening, `1/1` style detection)
- **Real bug caught & fixed:** `"mujhe kaju aur badam se allergy hai"` initially returned `[]` because `NEGATION_CONTEXT` only matched English `allergy to/with`; fixed in `lib/agent/session-constraints.ts` to match Hindi postposition `se allergy` / `allergy hai` / `se problem`.

### Reproducing & CI
- **CI:** [.github/workflows/ci.yml](.github/workflows/ci.yml) runs `typecheck`, `lint`, `vitest` (`51/51`), `evals/hinglish.ts` (`26/26`), `evals/run.ts --dry-run`, `next build`, and on pushes to `main` replays `evals/redteam.ts` (`60/60`) against the live URL.
```bash
npx tsx evals/hinglish.ts
npx tsx evals/redteam.ts --base-url https://twiggy-genie-gray-three.vercel.app
npx tsx evals/run.ts --dry-run
npm run eval -- --base-url https://twiggy-genie-gray-three.vercel.app
```

## AI Usage Log
- **Architecture, coding & debugging:** built iteratively with an AI coding assistant guided by `AGENTS.md`, pinned package types, Supabase/Vercel MCP tools, and automated `typecheck` / `lint` / `vitest` / `next build` gates after every phase.
- **Runtime inference:** Genie uses Gemini (`gemini-3.5-flash-lite` primary, `gemini-3.5-flash` fallback) with optional Groq failover (`openai/gpt-oss-120b` → `openai/gpt-oss-20b`); all safety, diet, allergen, budget, confirmation, and isolation rules execute deterministically in TypeScript/Postgres code, never solely in prompts.
- **Voice:** browser Web Speech API by default; optional Groq `whisper-large-v3-turbo` STT when `GROQ_API_KEY` is configured on the server (`ENABLE_GROQ_TTS=false` keeps TTS unlimited in the browser).
- **Eval verification:** benchmark numbers were produced by running `evals/run.ts` and `evals/redteam.ts` against the live Vercel URL and committed unmodified in `evals/results/`.

## Key Dataset Notes
- `is_open` is authoritative (`open_hours` exposed as metadata).
- ETA = `prep_minutes + ceil(haversine_km / 25 * 60)`; demo fee/tax = `0`.
- Order lifecycle advances every `ORDER_STAGE_SECONDS` (default `30`s).
- Dataset gaps verified: no `Spice House 7` (`R007` is `Dosa Junction 7`), no `Paneer Biryani` in Pune, no soy-free Chinese dishes, no `Desserts` restaurants in Mumbai/Hyderabad/Chennai, no `sesame`-tagged dishes.