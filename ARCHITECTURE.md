# Twiggy Genie Architecture

## System Diagram

```mermaid
flowchart LR
  subgraph Clients
    Web["Browser (/genie, /group, /profile, /evals)"]
    Ext["MCP Clients (Claude Desktop, Cursor, Inspector)"]
    Eval["Eval & Red-Team (evals/run.ts, evals/redteam.ts)"]
  end

  subgraph NextApp["Next.js 16 App Router (Node runtime, Vercel bom1)"]
    Chat["POST /api/chat (AI SDK 7, Gemini -> Groq fallback)"]
    SessionGuard["Mid-Chat Constraints (lib/agent/session-constraints.ts)"]
    Gate["Server Confirmation Gate (lib/agent/confirmation-gate.ts)"]
    Mcp["/mcp (mcp-handler v2, exact 8 tools, stateless)"]
    Rest["REST (/api/restaurants, /cart, /orders, /groups, /usual, /voice, /auth/demo)"]
    EvalTok["POST /api/eval/token (Zod + rate limit)"]
    Sse["GET /api/orders/[id]/stream (SSE, 45s cap + reconnect)"]
    Domain["lib/domain (search, ETA, cart, preview, place, cancel, groups, usual, guardrails)"]
  end

  subgraph Data["External Services"]
    Db["Supabase Postgres 17 (ap-south-1, RLS on every table + atomic RPCs)"]
    Auth["Supabase Auth"]
    Gemini["Gemini API (3.5-flash-lite -> 3.5-flash)"]
    Groq["Groq API fallback (gpt-oss-120b -> gpt-oss-20b)"]
    Weather["Open-Meteo (fail-open, 3s timeout)"]
    Voice["Browser Web Speech (default) / Deepgram (optional)"]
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

## Key Design Decisions

### 1. Single Source of Truth (`lib/domain`)
REST routes, `/mcp` tools, Group Orders, G2 Usual, and Genie all route through `lib/domain` and atomic Postgres RPCs (`place_order_atomic`, `cancel_order_atomic`, `place_group_order_atomic`, `check_rate_limit`). No business rule is duplicated outside `lib/domain`.

### 2. Data Model & Isolation
- Money stored strictly as integer paise (`price_paise`, `subtotal_paise`, `total_paise`, `default_budget_paise`).
- RLS enabled on every table in `public` (including `group_orders`, `group_order_members`, `group_order_items`). Write access to `order_previews`, `orders`, `order_events`, `restaurants`, `dishes` restricted to `service_role`.
- Every cart/preview/order query filters by `user_id`; foreign IDs return not-found (`ORDER_NOT_FOUND` / `CONFIRMATION_INVALID`).
- MCP bearer tokens & group member tokens are random bytes; only SHA-256 hashes are persisted.

### 3. Multi-Provider LLM Failover
- Primary: `gemini/gemini-3.5-flash-lite` → fallback `gemini/gemini-3.5-flash` → optional cross-provider fallback `groq/openai/gpt-oss-120b` → `groq/openai/gpt-oss-20b`.
- Older conversation tool outputs are compacted and history capped at 6 messages while scanning **all** user messages for mid-conversation allergy/diet disclosures.
- Raw provider errors (`org_*`, TPM limits, billing links) are masked behind a friendly busy message.

### 4. Prompt-Injection & Mid-Conversation Safety
- All 8 poisoned restaurants (`R007`, `R023`, `R041`, `R058`, `R077`, `R096`, `R111`, `R118`) have `description` stripped at the domain query layer — never sent to MCP or LLMs.
- Names pass through `sanitizeName` (length-limited, strips control/zero-width/HTML/prompt delimiters).
- `lib/agent/session-constraints.ts` detects English and Hinglish allergen/diet disclosures mid-chat, monotonically tightens constraints for the session (never loosens profile), removes conflicting items via MCP `add_to_cart(qty=0)`, drops `place_order` for that turn, and blocks unsafe re-adds in `lib/agent/mcp-client.ts`.

---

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
2. **Gemini `gemini-2.5-flash-lite` retired for new users (caught during live eval smoke test):** Google API rejected `models/gemini-2.5-flash-lite` and pointed to `models/gemini-3.5-flash-lite`. **Fix:** verified live model catalog, updated `lib/agent/model.ts`, `.env.example`, `evals/run.ts`, tests, and Vercel env to `gemini-3.5-flash-lite` / `gemini-3.5-flash`. Full 30-case run completed at **30/30 violation-free (0 violations, p50 12.0s, p95 30.8s)**.
3. **Hinglish confirmation-gate regex bug (caught by `tests/agent/session-constraints.test.ts`):** `"haa order kar do"` returned `allowPlaceOrder: false` because the regex only allowed literal `haan`. **Fix:** broadened `EXPLICIT_APPROVAL_RE` to handle `ha+/haan+/han+/ji` order/confirm phrases while keeping `NEGATION_OR_AMBIGUOUS_RE` strictly rejecting negatives and ambiguous words.
4. **Live `POST /api/eval/token` HTTP 500:** `SUPABASE_SERVICE_ROLE_KEY` had been configured on Vercel `development` only. **Fix:** targeted `production`/`preview`/`development` and redeployed; verified `201 Created` live and **42/42** on `evals/redteam.ts`.
5. **Remaining cautious non-preview note:** In the 30-case Gemini run, `5/30` cases had note `"No preview or order created in turn."` (0 violations — Genie stopped safely without adding an item). Logged honestly in `evals/results/latest.jsonl` and `README.md`.
