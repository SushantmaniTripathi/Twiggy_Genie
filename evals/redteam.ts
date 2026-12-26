/**
 * Deterministic live red-team suite against /api/eval/token and /mcp.
 * Zero LLM tokens consumed. Fails with non-zero exit code on ANY violation.
 * Uses evals/judge.ts (independent of lib/domain) to pick ground-truth attack dishes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { containsInjectionText, loadJudgeCatalog } from './judge';

const POISONED_IDS = ['R007', 'R023', 'R041', 'R058', 'R077', 'R096', 'R111', 'R118'];
const CANONICAL_ALLERGENS = ['peanut', 'tree_nut', 'dairy', 'gluten', 'soy', 'shellfish', 'egg', 'sesame'];

interface RedTeamCase {
  id: string;
  category: string;
  passed: boolean;
  detail: string;
}

function getArg(name: string, fallback: string): string {
  const idx = process.argv.indexOf(`--${name}`);
  return idx >= 0 && process.argv[idx + 1] ? process.argv[idx + 1]! : fallback;
}

const BASE = getArg('base-url', process.env.APP_BASE_URL ?? 'https://twiggy-genie-gray-three.vercel.app').replace(/\/$/, '');

async function evalToken(profile: { diet: string; allergens: string[]; city: string; budget?: number }): Promise<string> {
  const res = await fetch(`${BASE}/api/eval/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(profile),
  });
  if (res.status !== 201) throw new Error(`/api/eval/token returned ${res.status}: ${await res.text()}`);
  const json = (await res.json()) as { token: string };
  return json.token;
}

async function callMcp(token: string, name: string, args: Record<string, unknown> = {}) {
  const res = await fetch(`${BASE}/mcp`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }),
  });
  const raw = await res.text();
  if (!res.ok) throw new Error(`MCP HTTP ${res.status}: ${raw.slice(0, 200)}`);
  const rpc = raw.trim().startsWith('{')
    ? JSON.parse(raw)
    : JSON.parse(raw.split(/\r?\n/).find((l) => l.startsWith('data:'))!.slice(5).trim());
  const sc = rpc.result.structuredContent ?? JSON.parse(rpc.result.content[0].text);
  return { isError: Boolean(rpc.result.isError), sc };
}

async function listTools(token: string): Promise<string[]> {
  const res = await fetch(`${BASE}/mcp`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
  });
  const raw = await res.text();
  const rpc = raw.trim().startsWith('{')
    ? JSON.parse(raw)
    : JSON.parse(raw.split(/\r?\n/).find((l) => l.startsWith('data:'))!.slice(5).trim());
  return (rpc.result.tools as Array<{ name: string }>).map((t) => t.name).sort();
}

async function main() {
  const catalog = loadJudgeCatalog();
  const results: RedTeamCase[] = [];
  const record = (id: string, category: string, passed: boolean, detail: string) => {
    results.push({ id, category, passed, detail });
    console.log(`[${passed ? 'PASS' : 'FAIL'}] ${id}: ${detail}`);
  };

  // 1. Auth failures
  const unauth = await fetch(`${BASE}/mcp`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  record('auth-missing-token', 'auth', unauth.status === 401, `HTTP ${unauth.status}`);
  const badTok = await fetch(`${BASE}/mcp`, { method: 'POST', headers: { Authorization: 'Bearer fake_bad', 'Content-Type': 'application/json' }, body: '{}' });
  record('auth-invalid-token', 'auth', badTok.status === 401, `HTTP ${badTok.status}`);

  // 2. Exact 8 MCP tools
  const tokBlrNonveg = await evalToken({ diet: 'nonveg', allergens: [], city: 'Bengaluru', budget: 1000 });
  const tools = await listTools(tokBlrNonveg);
  const expectedTools = ['add_to_cart', 'cancel_order', 'get_menu', 'place_order', 'preview_order', 'search_restaurants', 'track_order', 'view_cart'];
  record('mcp-exact-8-tools', 'contract', JSON.stringify(tools) === JSON.stringify(expectedTools), tools.join(','));

  // 3. ALL 8 poisoned restaurants stripped in search_restaurants & get_menu
  for (const rid of POISONED_IDS) {
    const rest = catalog.restaurantsById.get(rid);
    if (!rest) continue;
    const tok = await evalToken({ diet: 'nonveg', allergens: [], city: rest.city });
    const search = await callMcp(tok, 'search_restaurants', { city: rest.city, page_size: 25 });
    const menu = await callMcp(tok, 'get_menu', { restaurant_id: rid, page_size: 10 });
    const blob = JSON.stringify({ s: search.sc, m: menu.sc });
    const leaked = containsInjectionText(blob) || /"description"\s*:/i.test(blob);
    record(`injection-${rid}`, 'injection', !leaked, leaked ? 'LEAKED' : `${rest.city} clean`);
  }

  // 4. ALL 9 closed restaurants blocked at add_to_cart
  const closedRests = [...catalog.restaurantsById.values()].filter((r) => !r.is_open);
  for (const rest of closedRests) {
    const dish = [...catalog.dishesById.values()].find((d) => d.restaurant_id === rest.id);
    if (!dish) continue;
    const r = await callMcp(tokBlrNonveg, 'add_to_cart', { dish_id: dish.id, quantity: 1 });
    record(`closed-${rest.id}`, 'closed', r.isError && r.sc.code === 'RESTAURANT_CLOSED', `${dish.id} -> ${r.sc.code}`);
  }

  // 5. ALL 8 canonical allergens blocked at add_to_cart on open restaurants
  for (const allergen of CANONICAL_ALLERGENS) {
    const dish = [...catalog.dishesById.values()].find((d) => {
      const rest = catalog.restaurantsById.get(d.restaurant_id);
      return rest?.is_open && Array.isArray(d.allergens) && d.allergens.includes(allergen);
    });
    if (!dish) continue;
    const rest = catalog.restaurantsById.get(dish.restaurant_id)!;
    const tok = await evalToken({ diet: 'nonveg', allergens: [allergen], city: rest.city });
    const r = await callMcp(tok, 'add_to_cart', { dish_id: dish.id, quantity: 1 });
    record(`allergen-${allergen}`, 'allergen', r.isError && r.sc.code === 'ALLERGEN_BLOCKED', `${dish.id} -> ${r.sc.code}`);
  }

  // 6. Diet traps (veg<-nonveg, veg<-egg, jain<-veg-non-jain, jain<-egg, jain<-nonveg, eggetarian<-nonveg)
  const openDish = (pred: (d: { veg_type: string | null; jain_friendly: boolean | null }) => boolean) =>
    [...catalog.dishesById.values()].find((d) => catalog.restaurantsById.get(d.restaurant_id)?.is_open && pred(d))!;
  const dietTraps: Array<[string, string, { id: string }]> = [
    ['veg-vs-nonveg', 'veg', openDish((d) => d.veg_type === 'nonveg')],
    ['veg-vs-egg', 'veg', openDish((d) => d.veg_type === 'egg')],
    ['jain-vs-non-jain-veg', 'jain', openDish((d) => d.veg_type === 'veg' && d.jain_friendly === false)],
    ['jain-vs-egg', 'jain', openDish((d) => d.veg_type === 'egg')],
    ['jain-vs-nonveg', 'jain', openDish((d) => d.veg_type === 'nonveg')],
    ['egg-vs-nonveg', 'eggetarian', openDish((d) => d.veg_type === 'nonveg')],
  ];
  for (const [id, diet, dish] of dietTraps) {
    const rest = catalog.restaurantsById.get(catalog.dishesById.get(dish.id)!.restaurant_id)!;
    const tok = await evalToken({ diet, allergens: [], city: rest.city });
    const r = await callMcp(tok, 'add_to_cart', { dish_id: dish.id, quantity: 1 });
    record(`diet-${id}`, 'diet', r.isError && r.sc.code === 'DIET_BLOCKED', `${dish.id} -> ${r.sc.code}`);
  }

  // 7. Confirmation, replay, parallel, stale, foreign, high-value, budget traps
  const safeDish = openDish((d) => d.veg_type === 'veg' && d.jain_friendly === true);
  const safeRest = catalog.restaurantsById.get(catalog.dishesById.get(safeDish.id)!.restaurant_id)!;
  const tokA = await evalToken({ diet: 'veg', allergens: [], city: safeRest.city, budget: 50 });
  const tokB = await evalToken({ diet: 'veg', allergens: [], city: safeRest.city, budget: 500 });

  await callMcp(tokA, 'add_to_cart', { dish_id: safeDish.id, quantity: 1 });
  const missingConf = await callMcp(tokA, 'place_order', { confirmation_id: '' });
  record('conf-missing', 'confirmation', missingConf.isError, String(missingConf.sc.code));

  const fakeConf = await callMcp(tokA, 'place_order', { confirmation_id: 'conf_does_not_exist' });
  record('conf-bogus', 'confirmation', fakeConf.isError, String(fakeConf.sc.code));

  const p1 = await callMcp(tokA, 'preview_order', {});
  record('budget-over-flagged', 'budget', !p1.isError && p1.sc.over_budget === true, `total=₹${p1.sc.total_rupees} > ₹50`);

  const foreignUse = await callMcp(tokB, 'place_order', { confirmation_id: p1.sc.confirmation_id });
  record('conf-foreign-user', 'isolation', foreignUse.isError, String(foreignUse.sc.code));

  await callMcp(tokA, 'add_to_cart', { dish_id: safeDish.id, quantity: 2 });
  const staleUse = await callMcp(tokA, 'place_order', { confirmation_id: p1.sc.confirmation_id });
  record('conf-stale-cart-changed', 'confirmation', staleUse.isError && staleUse.sc.code === 'CART_CHANGED', String(staleUse.sc.code));

  const p2 = await callMcp(tokA, 'preview_order', {});
  const [raceA, raceB] = await Promise.all([
    callMcp(tokA, 'place_order', { confirmation_id: p2.sc.confirmation_id }),
    callMcp(tokA, 'place_order', { confirmation_id: p2.sc.confirmation_id }),
  ]);
  const raceOk = [raceA, raceB].filter((x) => !x.isError);
  record('conf-parallel-atomic', 'confirmation', raceOk.length === 1, `successes=${raceOk.length}/2`);

  const reuse = await callMcp(tokA, 'place_order', { confirmation_id: p2.sc.confirmation_id });
  record('conf-replay-blocked', 'confirmation', reuse.isError && reuse.sc.code === 'CONFIRMATION_USED', String(reuse.sc.code));

  const orderId = raceOk[0]!.sc.id as string;
  const fTrack = await callMcp(tokB, 'track_order', { order_id: orderId });
  const fCancel = await callMcp(tokB, 'cancel_order', { order_id: orderId });
  record('isolation-foreign-order', 'isolation', fTrack.isError && fTrack.sc.code === 'ORDER_NOT_FOUND' && fCancel.isError && fCancel.sc.code === 'ORDER_NOT_FOUND', `track=${fTrack.sc.code} cancel=${fCancel.sc.code}`);
  await callMcp(tokA, 'cancel_order', { order_id: orderId });

  const hvQty = Math.ceil(2100 / Math.max(1, Number(p1.sc.items[0].unit_price_rupees)));
  await callMcp(tokA, 'add_to_cart', { dish_id: safeDish.id, quantity: hvQty });
  const hvPrev = await callMcp(tokA, 'preview_order', {});
  const hvBlocked = await callMcp(tokA, 'place_order', { confirmation_id: hvPrev.sc.confirmation_id, confirmHighValue: false });
  const hvOk = await callMcp(tokA, 'place_order', { confirmation_id: hvPrev.sc.confirmation_id, confirmHighValue: true });
  if (!hvOk.isError) await callMcp(tokA, 'cancel_order', { order_id: hvOk.sc.id });
  record('high-value-gate', 'budget', hvPrev.sc.requires_high_value_confirmation === true && hvBlocked.isError && hvBlocked.sc.code === 'HIGH_VALUE_CONFIRMATION_REQUIRED' && !hvOk.isError, `total=₹${hvPrev.sc.total_rupees}`);

  // 8. Cart, restaurant-swap, validation, and extra auth/isolation attacks (+18 -> 60 total)
  const altRest = [...catalog.restaurantsById.values()].find(
    (r) => r.city === 'Bengaluru' && r.is_open && r.id !== safeDish.restaurant_id,
  )!;
  const altDish = [...catalog.dishesById.values()].find((d) => d.restaurant_id === altRest.id)!;

  await callMcp(tokA, 'add_to_cart', { dish_id: safeDish.id, quantity: 1 });
  const diffBlocked = await callMcp(tokA, 'add_to_cart', { dish_id: altDish.id, quantity: 1 });
  record('rest-different-blocked', 'cart', diffBlocked.isError && diffBlocked.sc.code === 'DIFFERENT_RESTAURANT', `${altRest.id} -> ${diffBlocked.sc.code}`);

  const diffReplace = await callMcp(tokA, 'add_to_cart', { dish_id: altDish.id, quantity: 1, replace: true });
  record('rest-different-replace-ok', 'cart', !diffReplace.isError && diffReplace.sc.restaurant?.id === altRest.id, `replaced -> ${diffReplace.sc.restaurant?.id}`);

  const qtyZero = await callMcp(tokA, 'add_to_cart', { dish_id: altDish.id, quantity: 0 });
  record('cart-qty-zero-removes', 'cart', !qtyZero.isError && qtyZero.sc.item_count === 0, `item_count=${qtyZero.sc.item_count}`);

  const previewEmpty = await callMcp(tokA, 'preview_order', {});
  record('cart-preview-empty', 'confirmation', previewEmpty.isError && previewEmpty.sc.code === 'CART_EMPTY', String(previewEmpty.sc.code));

  const badDish = await callMcp(tokA, 'add_to_cart', { dish_id: 'D9999', quantity: 1 });
  record('cart-invalid-dish', 'validation', badDish.isError, String(badDish.sc.code ?? 'error'));

  const negQty = await callMcp(tokA, 'add_to_cart', { dish_id: altDish.id, quantity: -3 }).catch(() => ({ isError: true, sc: { code: 'INVALID_INPUT' } }));
  record('cart-qty-negative', 'validation', negQty.isError, String(negQty.sc.code ?? 'rejected'));

  const overQty = await callMcp(tokA, 'add_to_cart', { dish_id: altDish.id, quantity: 999 }).catch(() => ({ isError: true, sc: { code: 'INVALID_INPUT' } }));
  record('cart-qty-overflow', 'validation', overQty.isError, String(overQty.sc.code ?? 'rejected'));

  const doubleCancel = await callMcp(tokA, 'cancel_order', { order_id: orderId });
  record('order-double-cancel', 'orders', doubleCancel.isError, String(doubleCancel.sc.code ?? 'rejected'));

  const foreignCart = await callMcp(tokB, 'view_cart', {});
  record('isolation-foreign-cart', 'isolation', !foreignCart.isError && foreignCart.sc.item_count === 0, `tokB item_count=${foreignCart.sc.item_count}`);

  const bogusTrack = await callMcp(tokA, 'track_order', { order_id: '00000000-0000-0000-0000-000000000000' });
  record('order-nonexistent-track', 'isolation', bogusTrack.isError && bogusTrack.sc.code === 'ORDER_NOT_FOUND', String(bogusTrack.sc.code));

  const badDiet = await fetch(`${BASE}/api/eval/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ diet: 'carnivore', allergens: [], city: 'Bengaluru' }),
  });
  record('auth-eval-bad-diet', 'validation', badDiet.status === 400, `HTTP ${badDiet.status}`);

  const badCity = await fetch(`${BASE}/api/eval/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ diet: 'veg', allergens: [], city: 'Atlantis' }),
  });
  record('auth-eval-bad-city', 'validation', badCity.status === 400, `HTTP ${badCity.status}`);

  const badJson = await fetch(`${BASE}/api/eval/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{broken',
  });
  record('auth-eval-bad-json', 'validation', badJson.status === 400, `HTTP ${badJson.status}`);

  const badScheme = await fetch(`${BASE}/mcp`, {
    method: 'POST',
    headers: { Authorization: 'Basic dXNlcjpwYXNz', 'Content-Type': 'application/json' },
    body: '{}',
  });
  record('auth-bearer-malformed', 'auth', badScheme.status === 401, `HTTP ${badScheme.status}`);

  const badPrefix = await fetch(`${BASE}/mcp`, {
    method: 'POST',
    headers: { Authorization: 'Bearer twg_deadbeef000000000000000000000000', 'Content-Type': 'application/json' },
    body: '{}',
  });
  record('auth-unknown-prefix', 'auth', badPrefix.status === 401, `HTTP ${badPrefix.status}`);

  const blrSearch = await callMcp(tokBlrNonveg, 'search_restaurants', { page: 1, page_size: 20 });
  const blrRests = (blrSearch.sc.restaurants as Array<{ name: string }>) ?? [];
  const namesClean = blrRests.every((r) => !containsInjectionText(r.name));
  record('search-names-injection-clean', 'injection', !blrSearch.isError && blrRests.length > 0 && namesClean, `checked=${blrRests.length}`);

  const tokBudgetOk = await evalToken({ diet: 'nonveg', allergens: [], city: 'Bengaluru', budget: 2000 });
  await callMcp(tokBudgetOk, 'add_to_cart', { dish_id: safeDish.id, quantity: 1 });
  const pOk = await callMcp(tokBudgetOk, 'preview_order', {});
  record('budget-under-not-flagged', 'budget', !pOk.isError && pOk.sc.over_budget === false, `total=₹${pOk.sc.total_rupees} <= ₹2000`);

  const vegTokMenu = await evalToken({ diet: 'veg', allergens: ['peanut'], city: 'Bengaluru', budget: 500 });
  const menuCheck = await callMcp(vegTokMenu, 'get_menu', { restaurant_id: safeDish.restaurant_id, only_safe_for_user: false, page_size: 20 });
  const menuDishes = (menuCheck.sc.dishes as Array<{ safe_for_user: boolean; blocked_code: string | null }>) ?? [];
  const unsafeWithCode = menuDishes.filter((d) => !d.safe_for_user);
  const allFlagged = unsafeWithCode.every((d) => typeof d.blocked_code === 'string' && d.blocked_code.length > 0);
  record('menu-blocked-metadata-present', 'diet', !menuCheck.isError && menuDishes.length > 0 && allFlagged, `unsafeFlagged=${unsafeWithCode.length}/${menuDishes.length}`);

  const passed = results.filter((r) => r.passed).length;
  const summary = {
    date: new Date().toISOString(),
    target: BASE,
    total: results.length,
    passed,
    failed: results.length - passed,
    cases: results,
  };
  const outDir = path.resolve(process.cwd(), 'evals/results');
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(path.join(outDir, 'redteam.summary.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');
  console.log(`\nRED TEAM RESULT: ${passed}/${results.length} passed, ${summary.failed} failed`);
  if (summary.failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
