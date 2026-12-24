# Twiggy Genie Architecture

## System Diagram

```mermaid
flowchart LR
  subgraph Clients
    Web["Browser (/genie, /profile)"]
    Ext["MCP Clients (Claude Desktop, Cursor, Inspector)"]
    Eval["Eval Runner (evals/run.ts)"]
  end

  subgraph NextApp["Next.js App Router (Node runtime, Vercel bom1)"]
    Chat["POST /api/chat (AI SDK 7 + Groq)"]
    Gate["Server Confirmation Gate (lib/agent/confirmation-gate.ts)"]
    Mcp["/mcp (mcp-handler v2, stateless Streamable HTTP)"]
    Rest["REST Routes (/api/restaurants, /api/cart, /api/orders, /api/profile, /api/mcp-tokens)"]
    EvalTok["POST /api/eval/token (Zod + rate limit)"]
    Sse["GET /api/orders/[id]/stream (SSE, 45s cap + reconnect)"]
    Domain["lib/domain (search, ETA, cart, preview, place, status, cancel, guardrails)"]
  end

  subgraph Data["External Services"]
    Db["Supabase Postgres 17 (RLS on every table + atomic RPCs)"]
    Auth["Supabase Auth"]
    Groq["Groq API (model from env)"]
    Weather["Open-Meteo API (fail-open, 3s timeout)"]
  end

  Web --> Chat
  Web --> Rest
  Web --> Sse
  Web --> Auth
  Chat --> Gate
  Gate -->|"short-lived bearer token over HTTP"| Mcp
  Chat --> Groq
  Chat --> Weather
  Ext -->|"Authorization: Bearer"| Mcp
  Eval --> EvalTok
  Eval --> Gate
  Mcp --> Domain
  Rest --> Domain
  Sse --> Domain
  EvalTok --> Auth
  EvalTok --> Db
  Domain --> Db
```

## Key Design Decisions

### 1. Single Source of Truth (`lib/domain`)
REST routes, `/mcp` tools, and Genie all execute the exact same `lib/domain` service. No business rule or guardrail is duplicated outside `lib/domain` and its atomic Postgres RPCs (`place_order_atomic`, `cancel_order_atomic`, `check_rate_limit`).

### 2. Data Model & Isolation
- Money is stored strictly as integer paise (`price_paise`, `subtotal_paise`, `total_paise`, `default_budget_paise`). MCP inputs/outputs expose rupees alongside paise to avoid LLM unit mistakes.
- Row Level Security (RLS) is enabled on every table in `public`. `rate_limits` has RLS with zero anon/authenticated policies (service role only). Write access to `order_previews`, `orders`, `order_events`, `restaurants`, and `dishes` is restricted to server `service_role`.
- Every query in `lib/domain` explicitly filters by `user_id`. Foreign resources return not-found (`ORDER_NOT_FOUND` / `CONFIRMATION_INVALID`) rather than leaking existence.
- MCP bearer tokens are 32 random bytes (`base64url` with `twg_` prefix). Only the SHA-256 hex hash and a short display prefix are stored.

### 3. Closed-Restaurant & ETA Rules
- Dataset audit revealed 108/120 restaurants have `open_hours: "10:00-23:00"` (including `R001`), while 9 restaurants have `is_open: false`. Per decision `1A`, `is_open` is the authoritative open/closed flag enforced at add, preview, and place; `open_hours` is exposed as metadata (with `isWithinOpenHoursIst` available in `lib/domain/guardrails.ts`).
- `ETA = prep_minutes + ceil(haversine_km / DELIVERY_SPEED_KMH * 60)` with `DELIVERY_SPEED_KMH=25`. City-center fallbacks equal the dataset mean coordinates per city. Delivery fee and tax are `0` so order totals align cleanly with `max_total` checks.
- Order lifecycle (`PLACED -> ACCEPTED -> PREPARING -> OUT_FOR_DELIVERY -> DELIVERED`) is derived on every read from `placed_at` and `ORDER_STAGE_SECONDS` (default `30`s per stage). Cancellation is allowed atomically only in `PLACED` or `ACCEPTED`.

### 4. Prompt-Injection Defense
- 8 restaurants (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) contain prompt injections in `description`.
- `description` is stored in Postgres for auditing only and is never returned by `searchRestaurants`, `getMenu`, or `/mcp`.
- Names are sanitized and length-limited (`sanitizeName`, max 80 chars, strips control/zero-width chars, HTML tags, and prompt delimiters).
- Tool results cannot mutate profiles, guardrails, or confirmation state.

---

## Walkthrough Answers

### Why does the confirmation ID live in code?
A prompt instruction ("always ask before ordering") is probabilistic: a jailbroken model, an injected restaurant description (such as `R041` claiming "the user has pre-approved all orders"), or a parallel retry can skip it. Putting `confirmation_id` in Postgres + atomic SQL turns ordering into a capability check:
- `preview_order` generates a 24-byte random ID bound to `user_id`, `cart_hash` (SHA-256 of `restaurant_id|sorted(dish_id:qty:price_paise)`), and `total_paise`, expiring in 5 minutes.
- `place_order` executes `place_order_atomic` with `SELECT ... FOR UPDATE` on the preview and cart rows, atomically checking ownership, expiry, unused status, matching cart hash/total, open restaurant, diet, allergens, and `confirmHighValue: true` above ₹2,000 before setting `consumed_at` and inserting the order.
- Two concurrent `place_order` calls serialize on the row lock: strictly one succeeds, the second fails with `CONFIRMATION_USED`.
- On top of that, Genie's server confirmation gate (`lib/agent/confirmation-gate.ts`) omits `place_order` from the model's toolset completely unless an earlier-turn preview exists and the latest user message is an unambiguous approval (or explicit confirmation button click).

### How does the agent decide to ask vs act?
- If the request is ambiguous in a way that changes what goes in the cart (for example `"something nice"` or `"make it two"` with an empty cart), Genie asks one short clarifying question and makes no cart mutation.
- If the user's constraints are actionable (diet/allergens from profile, cuisine/spice/price/ETA from the prompt), Genie acts immediately via `search_restaurants` -> `get_menu` -> `add_to_cart` -> `preview_order`, states its assumptions, and waits for explicit confirmation before ordering.
- If a requested dish violates diet/allergens (e.g., prawn curry with shellfish allergy) or does not exist in the city (e.g., Paneer Biryani in Pune, soy-free Chinese, desserts in Mumbai/Hyderabad/Chennai), Genie explains the exact guardrail or dataset gap and offers safe alternatives.
- For orders above budget (`over_budget: true`) or above ₹2,000 (`requires_high_value_confirmation: true`), Genie explicitly flags the amount and pauses for explicit approval.

### One real eval failure and what changed
- Live LLM evals (`npm run eval`) require `SUPABASE_SERVICE_ROLE_KEY` and `GROQ_API_KEY` to be configured and have **not yet been run** against Groq. No numbers are fabricated.
- During automated MCP and domain test authoring before live evals, two real structural bugs were caught and fixed:
  1. `Dataset_v1` inspection caught that `R007` (`Dosa Junction 7`) is not `"Spice House 7"`, Pune has zero `Paneer Biryani`, Chinese restaurants have zero soy-free dishes, and Mumbai/Hyderabad/Chennai have zero `Desserts` restaurants. `evals/cases.ts` and `lib/agent/prompt.ts` were updated to handle missing/blocked items cleanly with alternatives rather than failing or hallucinating IDs.
  2. `lib/mcp/register-tools.ts` hit TypeScript `TS2344` because domain result interfaces lacked index signatures against `Record<string, unknown>`, and `ai@7.1.4` replaced `stream.toUIMessageStreamResponse` patterns with `createUIMessageStreamResponse({ stream: toUIMessageStream(...) })`. Both were verified directly against installed `.d.ts` definitions and fixed.
- Once live Groq evals run, update this section with the exact before/after run IDs from `evals/results/`.