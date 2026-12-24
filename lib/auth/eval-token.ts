import crypto from 'node:crypto';
import { z } from 'zod';
import {
  CitySchema,
  DietSchema,
  getCityCenter,
  normalizeAllergens,
  sanitizeName,
} from '@/lib/domain';

export const EvalTokenRequestSchema = z.object({
  diet: DietSchema,
  allergens: z.array(z.string().trim().min(1).max(40)).max(20).optional().default([]),
  city: CitySchema,
  budget: z.number().finite().positive().max(1_000_000).nullable().optional(),
  address_text: z.string().trim().max(240).optional(),
  lat: z.number().finite().min(-90).max(90).optional(),
  lng: z.number().finite().min(-180).max(180).optional(),
});

export type EvalTokenRequest = z.infer<typeof EvalTokenRequestSchema>;

export function buildEvalProfilePayload(userId: string, email: string, input: EvalTokenRequest) {
  const center = getCityCenter(input.city);
  const lat = input.lat ?? center.lat;
  const lng = input.lng ?? center.lng;
  const addressText = input.address_text ? sanitizeName(input.address_text, 240) : center.label;
  const defaultBudgetPaise =
    typeof input.budget === 'number' && Number.isFinite(input.budget) && input.budget > 0
      ? Math.round(input.budget * 100)
      : null;

  return {
    id: userId,
    email,
    address_text: addressText,
    lat,
    lng,
    city: input.city,
    diet: input.diet,
    allergens: normalizeAllergens(input.allergens),
    default_budget_paise: defaultBudgetPaise,
    is_eval: true,
  };
}

export function generateEvalCredentials() {
  const tag = crypto.randomUUID();
  return {
    email: `eval-${tag}@eval.twiggy.local`,
    password: crypto.randomBytes(24).toString('base64url'),
  };
}