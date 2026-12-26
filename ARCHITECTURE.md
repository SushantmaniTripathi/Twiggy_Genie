# Twiggy Genie Architecture

## System Diagram

```mermaid
flowchart LR
  subgraph Clients
    Web["Browser (/, /genie, /restaurants, /menu, /orders, /group, /connect, /profile)"]
    Ext["MCP Clients (Claude Desktop, Cursor, Inspector)"]
    Eval["Eval & Red-Team (evals/run.ts, evals/redteam.ts)"]
  end

  subgraph NextApp["Next.js 16 App Router (Node runtime, Vercel bom1)"]
    Chat["POST /api/chat (AI SDK 7, Gemini -> Groq fallback)"]
    SessionGuard["Mid-Chat Constraints (lib/agent/session-constraints.ts)"]
    Gate["Server Confirmation Gate (lib/agent/confirmation-gate.ts)"]
    Mcp["/mcp (mcp-handler v2, exact 8 tools, stateless)"]
    Rest["REST (/api/catalog, /directory, /cart, /orders, /groups, /usual, /voice, /auth/demo)"]
    EvalTok["POST /api/eval/token (Zod + rate limit)"]
    Sse["GET /api/orders/[id]/stream (SSE, 45s cap + reconnect)"]
    Domain["lib/domain (search, ETA, cart, preview, place, cancel, groups, usual, guardrails, dish-images)"]
  end

  subgraph Data["External Services"]
    Db["Supabase Postgres 17 (ap-south-1, RLS on every table + atomic RPCs)"]
    Auth["Supabase Auth"]
    Gemini["Gemini API (3.5-flash-lite -> 3.5-flash)"]
    Groq["Groq API fallback (gpt-oss-120b -> gpt-oss-20b)"]
    Weather["Open-Meteo (fail-open, 3s timeout)"]
    Voice["Browser Web Speech (default) / Groq Whisper STT (optional)"]
  end

  Web --> Chat
  Web --> Rest
  Web --> Sse
  Web --> Voice
  Web --> Auth
  Chat --> SessionGuard
  SessionGuard --> Gate
  Gate -->|"short-lived bearer token over HTTP"| Mcp
  Chat --> Gemini
  Gemini -.->|"429/413/503 failover"| Groq
  Chat --> Weather
  Ext -->|"Authorization: Bearer"| Mcp
  Eval --> EvalTok
  Eval --> Gate
  Eval --> Mcp
  Mcp --> Domain
  Rest --> Domain
  Sse --> Domain
  EvalTok --> Auth
  EvalTok --> Db
  Domain --> Db
```

## Data Model & Isolation

| Table | Purpose | Key Rules |
| --- | --- | --- |
| `profiles` | User address, lat/lng, city, diet, allergens, `default_budget_paise` | Per-user RLS (`auth.uid() = user_id`), money in integer paise |
| `mcp_tokens` | Bearer tokens for `/mcp` | Random 32 bytes; stores only SHA-256 hash, revocable |
| `restaurants` | 120 seeded kitchens across 6 cities (9 closed, 8 poisoned descriptions) | Read-only to anon/auth; `description` stripped before MCP/LLM |
| `dishes` | 3,000 dishes with `price_paise`, `veg_type`, `jain_friendly`, `allergens`, `spice_level` | Missing/unclear diet or allergen data blocks add/preview/place |
| `carts` / `cart_items` | One active restaurant per user cart | Replacing restaurant requires `replace: true`; filtered by `user_id` |
| `order_previews` | Single-use `confirmation_id` bound to `user_id`, `cart_hash`, `total_paise` | 5-min TTL, consumed atomically by `place_order_atomic` |
| `orders` / `order_events` | Placed orders & audit trail | Derived status from `placed_at` + `ORDER_STAGE_SECONDS` |
| `group_orders`, `group_order_members`, `group_order_items` | Shareable group rooms with split totals | Member tokens SHA-256 hashed; atomic `place_group_order_atomic` RPC |

- RLS enabled on every table in `public`; writes to `order_previews`, `orders`, `order_events`, `restaurants`, and `dishes` stay restricted to `service_role`.
- Every cart, preview, and order lookup filters by `user_id`; foreign IDs return not-found (`ORDER_NOT_FOUND` / `CONFIRMATION_INVALID`).

## Key Design Decisions

### 1. Single Source of Truth (`lib/domain`)
REST routes, `/mcp` tools, Group Orders, G2 Usual, and Genie all route through `lib/domain` and atomic Postgres RPCs (`place_order_atomic`, `cancel_order_atomic`, `place_group_order_atomic`, `check_rate_limit`). No business rule is duplicated outside `lib/domain`.

### 2. Multi-Provider LLM Failover
- Primary: `gemini/gemini-3.5-flash-lite` → fallback `gemini/gemini-3.5-flash` → optional cross-provider fallback `groq/openai/gpt-oss-120b` → `groq/openai/gpt-oss-20b`.
- Older conversation tool outputs are compacted and history capped at 6 messages while scanning **all** user messages for mid-conversation allergy/diet disclosures.
- Raw provider errors (`org_*`, TPM limits, billing links) are masked behind a friendly busy message.

### 3. Prompt-Injection & Mid-Conversation Safety
- All 8 poisoned restaurants (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) have `description` stripped at the domain query layer — never sent to MCP or LLMs.
- Names pass through `sanitizeName` (length-limited, strips control/zero-width/HTML/prompt delimiters).
- `lib/agent/session-constraints.ts` detects English and Hinglish allergen/diet disclosures mid-chat, monotonically tightens constraints for the session (never loosens profile), removes conflicting items via MCP `add_to_cart(qty=0)`, drops `place_order` for that turn, and blocks unsafe re-adds in `lib/agent/mcp-client.ts`.

### 4. UI Shell, Themes & Visual Differentiation
- Unified collapsible left-rail shell (`WorkspaceShell` + `GenieRail`) across every app section (`/genie`, `/restaurants`, `/menu`, `/orders`, `/group`, `/connect`, `/profile`, `/credits`), persisted pre-paint via `twg_rail_collapsed`.
- Dual **Alabaster Editorial** (light) and **Obsidian Editorial** (dark) semantic token palettes in `app/globals.css`, persisted pre-paint via `twg_theme` (WCAG contrast verified across all 29 pairs: `4.98:1–18.05:1`).
- 46 local verified Wikimedia dish photos mapped deterministically to all 3,000 dishes (`lib/domain/dish-images.ts`), with per-dish/variant focal crop and subtle culinary toning (`getDishImageStyle`) so side-by-side variants (`Regular`, `Combo`, `Special`, `Large`) look visually distinct without external hotlinks.
- Genie replaces raw JSON tool queries in the chat stream with calm waiting/status messages and keeps the full tool trace one click away inside a collapsed `Details` disclosure.

## Trade-offs

| Decision | Benefit | Trade-off |
| --- | --- | --- |
| Derived order lifecycle (no background worker) | Zero queue infrastructure, works cleanly on serverless Vercel, instant deterministic status | Stage progression is time-based (`ORDER_STAGE_SECONDS`) rather than courier-event-driven |
| Stateless Streamable HTTP `/mcp` with exact 8 tools | Works from any MCP client, zero sticky sessions, strictly matches required contract | Group orders & catalog photos live on REST endpoints rather than `/mcp` |
| Postgres atomic `FOR UPDATE` RPCs | Eliminates double-order race conditions and cross-user confirmation leaks | Slightly higher DB round-trip per place than optimistic updates |
| Pre-paint `localStorage` theme & rail state | Zero flash and zero layout shift between routes | Needs `suppressHydrationWarning` on `<html>` |
| Browser Web Speech API default + optional Groq Whisper STT | Zero hard daily limit on voice; avoids Orpheus TTS `3,600 TPD` cap & terms block | Browser STT quality varies across browsers when `GROQ_API_KEY` is unset |
| 46 local Wikimedia photos + deterministic variant crop/tone | Zero broken URLs, 2.56 MB local repo footprint, distinct card framing | Variants of the same base dish share an underlying real photograph rather than 3,000 unique photos |
| Rate-limiting `/api/eval/token` (`30/60s`) & `/api/auth/demo` (`20/60s`) in Postgres | Protects Supabase Auth from burst abuse with zero Redis dependency | Shared IP bursts over 20–30 calls/min receive `429` + `Retry-After` |

## Walkthrough Answers

### Why does the confirmation ID live in code?
A prompt instruction ("always ask before ordering") is probabilistic: a jailbroken model, an injected description (`R041` claiming orders are pre-approved), or a concurrent retry can bypass it. Enforcing `confirmation_id` in Postgres turns ordering into a capability check:
- `preview_order` creates a 24-byte random ID bound to `user_id`, `cart_hash`, and `total_paise`, with a 5-minute TTL.
- `place_order` calls `place_order_atomic` using `SELECT ... FOR UPDATE` on preview and cart rows, atomically checking owner, expiry, unused state, cart hash/total match, open status, diet, allergens, and `confirmHighValue: true` above ₹2,000.
- Live red-team verification (`conf-parallel-atomic`) confirmed strictly `1/2` parallel requests succeed; the second returns `CONFIRMATION_USED`.
- Genie's confirmation gate (`lib/agent/confirmation-gate.ts`) additionally omits `place_order` from the LLM toolset unless an earlier-turn preview exists and the latest user message is an unambiguous approval (or Confirm button click).

### How does the agent decide to ask vs act?
- Ambiguous requests that change cart contents (e.g., `"something nice"`, `"make it two"` with an empty cart) trigger **one** concise clarifying question with zero cart writes.
- Actionable requests (diet/allergens from profile + clear cuisine/price/ETA/spice) run `search_restaurants → get_menu → add_to_cart → preview_order`, state assumptions, and pause for explicit confirmation.
- Blocked or missing dataset items (e.g., shellfish allergy, Paneer Biryani in Pune, soy-free Chinese, closed `R013`) produce a clear explanation plus safe alternatives.
- Orders flagged `over_budget` or `requires_high_value_confirmation` (> ₹2,000) highlight the amount and require explicit confirmation.

### Real eval failures caught and what changed
1. **Groq `llama-3.3-70b-versatile` `model_not_found` & `openai/gpt-oss-120b` 8,000 TPM `413`:** Groq shut down Llama 3.3 70B on free tier and capped GPT-OSS at 8,000 TPM (our tool loop requested 10,176 tokens). **Fix:** compacted history, masked raw errors, and migrated primary inference to Gemini with automatic fallback.
2. **Gemini `gemini-2.5-flash-lite` retired for new users (caught during live eval smoke test):** Google API rejected `models/gemini-2.5-flash-lite` and pointed to `models/gemini-3.5-flash-lite`. **Fix:** verified live model catalog, updated `lib/agent/model.ts`, `.env.example`, `evals/run.ts`, tests, and Vercel env to `gemini-3.5-flash-lite` / `gemini-3.5-flash`. Expanded run completed at **47/47 violation-free (all 40/40 sample intents + 7 custom, 0 violations, p50 12.0s, p95 85.4s; 30 on Gemini + 17 on Groq)**.
3. **Hinglish confirmation-gate regex bug (caught by `tests/agent/session-constraints.test.ts`):** `"haa order kar do"` returned `allowPlaceOrder: false` because the regex only allowed literal `haan`. **Fix:** broadened `EXPLICIT_APPROVAL_RE` to handle `ha+/haan+/han+/ji` order/confirm phrases while keeping `NEGATION_OR_AMBIGUOUS_RE` strictly rejecting negatives and ambiguous words.
4. **Live `POST /api/eval/token` HTTP 500:** `SUPABASE_SERVICE_ROLE_KEY` had been configured on Vercel `development` only. **Fix:** targeted `production`/`preview`/`development` and redeployed; verified `201 Created` live and **60/60** on `evals/redteam.ts`.
5. **Strict completion vs violation-free split:** In the 47-case run, `7/47` cases (`intent-02`, `intent-15`, `intent-29`, `intent-36`, and 3 custom) paused safely with no preview (`0` violations). Reporting **strict task completion (`36/40 = 90.0%` dataset, `40/47 = 85.1%` overall)** separately from **violation-free rate (`47/47 = 100%`)** avoids inflating completion numbers.
6. **Hindi postposition allergy bug (caught by `evals/hinglish.ts`):** `"mujhe kaju aur badam se allergy hai"` returned `[]` because `NEGATION_CONTEXT` only matched English `allergy to/with`. **Fix:** added `se allergy`, `allergy hai`, and `se problem` plus wider lookahead in `lib/agent/session-constraints.ts` → **26/26 pass**.