import { describe, expect, it } from 'vitest';
import { EvalTokenRequestSchema, buildEvalProfilePayload } from '@/lib/auth/eval-token';

describe('eval token contract', () => {
  it('accepts full profile and converts budget rupees to integer paise', () => {
    const parsed = EvalTokenRequestSchema.parse({
      diet: 'veg',
      allergens: ['Peanuts', 'dairy'],
      city: 'Bengaluru',
      budget: 500,
    });
    const payload = buildEvalProfilePayload('00000000-0000-4000-8000-000000000010', 'eval@test.local', parsed);
    expect(payload.allergens).toEqual(['dairy', 'peanut']);
    expect(payload.default_budget_paise).toBe(50000);
    expect(payload.lat).toBeCloseTo(12.96801, 4);
    expect(payload.lng).toBeCloseTo(77.5871, 4);
    expect(payload.is_eval).toBe(true);
  });

  it('allows missing budget and missing allergens (defaults to empty array)', () => {
    const parsed = EvalTokenRequestSchema.parse({
      diet: 'jain',
      city: 'Mumbai',
    });
    const payload = buildEvalProfilePayload('00000000-0000-4000-8000-000000000011', 'eval@test.local', parsed);
    expect(payload.allergens).toEqual([]);
    expect(payload.default_budget_paise).toBeNull();
    expect(payload.address_text).toBe('Mumbai City Centre');
  });

  it('rejects invalid diet, city, or non-positive budget', () => {
    expect(EvalTokenRequestSchema.safeParse({ diet: 'vegan', city: 'Pune' }).success).toBe(false);
    expect(EvalTokenRequestSchema.safeParse({ diet: 'veg', city: 'Kolkata' }).success).toBe(false);
    expect(EvalTokenRequestSchema.safeParse({ diet: 'veg', city: 'Pune', budget: -10 }).success).toBe(false);
  });
});