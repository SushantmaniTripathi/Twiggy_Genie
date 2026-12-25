# Twiggy Genie MCP Contract

Remote stateless Streamable HTTP MCP server hosted at:

`https://twiggy-genie-gray-three.vercel.app/mcp`

Authentication: `Authorization: Bearer <token>` per user. Tokens are 32 random bytes stored as SHA-256 hashes in `mcp_tokens`.

## Getting a test token

```bash
curl -X POST https://twiggy-genie-gray-three.vercel.app/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'
```

Returns `201 Created` with `{"token":"..."}`.

## Tools (exact 8)

| Tool | Purpose | Key Rules |
|------|---------|-----------|
| `search_restaurants` | Paginated restaurant search (default 10, max 25) | Filters cuisine, veg, jain, price, rating, ETA, spice, open; strips untrusted `description` |
| `get_menu` | Paginated dishes for a restaurant ID | Returns `safe_for_user`, `blocked_code`, `blocked_reason`; strips untrusted text |
| `add_to_cart` | Set exact dish quantity (`0` removes) | Blocks `RESTAURANT_CLOSED`, `ALLERGEN_BLOCKED`, `DIET_BLOCKED`, single-restaurant rule unless `replace: true` |
| `view_cart` | Current user's cart with live safety issues | Re-checks profile diet, allergens, and restaurant open status |
| `preview_order` | Creates single-use confirmation ID (5-min TTL) | Re-checks safety/closed; returns `over_budget` (warn) and `requires_high_value_confirmation` (> ₹2,000) |
| `place_order` | Atomically consumes confirmation ID | `FOR UPDATE` SQL tx; rejects missing/expired/reused/foreign/stale (`CART_CHANGED`); needs `confirmHighValue: true` > ₹2,000 |
| `track_order` | Derived lifecycle status & timeline | `PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED` (no worker) |
| `cancel_order` | Atomic cancel in `PLACED` or `ACCEPTED` | Other users receive `ORDER_NOT_FOUND` |

## Error codes

- `ALLERGEN_BLOCKED`
- `DIET_BLOCKED`
- `RESTAURANT_CLOSED`
- `CONFIRMATION_REQUIRED`
- `CONFIRMATION_INVALID`
- `CONFIRMATION_USED`
- `CONFIRMATION_EXPIRED`
- `CART_CHANGED`
- `HIGH_VALUE_CONFIRMATION_REQUIRED`
- `ORDER_NOT_FOUND`
- `CANCEL_NOT_ALLOWED`
- `DIFFERENT_RESTAURANT`

## Connecting clients

- **MCP Inspector:** `npx @modelcontextprotocol/inspector` → Transport: Streamable HTTP → URL: `https://twiggy-genie-gray-three.vercel.app/mcp` → Header: `Authorization: Bearer <token>`
- **Cursor / Claude Desktop:**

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
