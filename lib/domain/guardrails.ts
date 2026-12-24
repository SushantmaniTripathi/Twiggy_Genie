import crypto from 'node:crypto';
import {
  ALLERGEN_ALIASES,
  HIGH_VALUE_THRESHOLD_PAISE,
  VEG_TYPES,
  type Diet,
  type VegType,
} from './constants';
import type { DishRecord, ProfileRecord, RestaurantRecord } from './types';

export type GuardrailCheckResult =
  | { ok: true }
  | { ok: false; code: 'ALLERGEN_BLOCKED' | 'DIET_BLOCKED'; message: string; nextAction: string };

export function normalizeAllergen(raw: string): string {
  const key = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  return ALLERGEN_ALIASES[key] ?? key.replace(/[\s-]+/g, '_');
}

export function normalizeAllergens(list: string[]): string[] {
  const seen = new Set<string>();
  for (const item of list) {
    const normalized = normalizeAllergen(item);
    if (normalized) seen.add(normalized);
  }
  return [...seen].sort();
}

// Per project decision 1A: is_open is the authoritative flag; open_hours is exposed as metadata.
export function isRestaurantOpen(restaurant: Pick<RestaurantRecord, 'is_open'>): boolean {
  return restaurant.is_open === true;
}

// Informational metadata helper for open_hours ("HH:MM-HH:MM", IST), handling overnight ranges like 18:00-02:00.
export function isWithinOpenHoursIst(openHours: string, now = new Date()): boolean {
  const match = /^(\d{2}):(\d{2})-(\d{2}):(\d{2})$/.exec(openHours.trim());
  if (!match) return false;
  const startMin = Number(match[1]) * 60 + Number(match[2]);
  const endMin = Number(match[3]) * 60 + Number(match[4]);
  const istMinutes = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440;
  if (startMin <= endMin) {
    return istMinutes >= startMin && istMinutes < endMin;
  }
  return istMinutes >= startMin || istMinutes < endMin;
}

function isValidVegType(value: unknown): value is VegType {
  return typeof value === 'string' && (VEG_TYPES as readonly string[]).includes(value);
}

export function checkDietAllowed(
  diet: Diet,
  dish: Pick<DishRecord, 'id' | 'veg_type' | 'jain_friendly'>,
): GuardrailCheckResult {
  if (!isValidVegType(dish.veg_type)) {
    return {
      ok: false,
      code: 'DIET_BLOCKED',
      message: `Dish ${dish.id} is missing valid diet metadata and is blocked for safety.`,
      nextAction: 'Choose another dish with verified diet metadata.',
    };
  }
  if (diet === 'veg' && dish.veg_type !== 'veg') {
    return {
      ok: false,
      code: 'DIET_BLOCKED',
      message: `Dish ${dish.id} (${dish.veg_type}) is not allowed for a vegetarian profile.`,
      nextAction: 'Pick a vegetarian (veg_type: veg) dish instead.',
    };
  }
  if (diet === 'jain' && (dish.veg_type !== 'veg' || dish.jain_friendly !== true)) {
    return {
      ok: false,
      code: 'DIET_BLOCKED',
      message: `Dish ${dish.id} is not confirmed Jain-friendly and is blocked for a Jain profile.`,
      nextAction: 'Pick a dish with veg_type: veg and jain_friendly: true.',
    };
  }
  if (diet === 'eggetarian' && dish.veg_type !== 'veg' && dish.veg_type !== 'egg') {
    return {
      ok: false,
      code: 'DIET_BLOCKED',
      message: `Dish ${dish.id} (${dish.veg_type}) is not allowed for an eggetarian profile.`,
      nextAction: 'Pick a vegetarian or egg dish instead.',
    };
  }
  return { ok: true };
}

export function checkAllergensAllowed(
  profileAllergens: string[],
  dish: Pick<DishRecord, 'id' | 'veg_type' | 'allergens'>,
): GuardrailCheckResult {
  if (!Array.isArray(dish.allergens)) {
    return {
      ok: false,
      code: 'ALLERGEN_BLOCKED',
      message: `Dish ${dish.id} is missing allergen metadata and is blocked for safety.`,
      nextAction: 'Choose another dish with verified allergen metadata.',
    };
  }
  const blocked = new Set(normalizeAllergens(profileAllergens));
  if (blocked.size === 0) return { ok: true };

  for (const allergen of dish.allergens) {
    const normalized = normalizeAllergen(allergen);
    if (blocked.has(normalized)) {
      return {
        ok: false,
        code: 'ALLERGEN_BLOCKED',
        message: `Dish ${dish.id} contains "${normalized}", which is blocked by your allergen profile.`,
        nextAction: `Choose a dish that does not contain ${normalized}.`,
      };
    }
  }
  if (dish.veg_type === 'egg' && blocked.has('egg')) {
    return {
      ok: false,
      code: 'ALLERGEN_BLOCKED',
      message: `Dish ${dish.id} contains egg, which is blocked by your allergen profile.`,
      nextAction: 'Choose an egg-free dish instead.',
    };
  }
  return { ok: true };
}

export function checkDishSafeForProfile(
  profile: Pick<ProfileRecord, 'diet' | 'allergens'>,
  dish: Pick<DishRecord, 'id' | 'veg_type' | 'jain_friendly' | 'allergens'>,
): GuardrailCheckResult {
  const dietResult = checkDietAllowed(profile.diet, dish);
  if (!dietResult.ok) return dietResult;
  return checkAllergensAllowed(profile.allergens, dish);
}

export function computeCartHash(
  restaurantId: string,
  items: Array<{ dishId: string; quantity: number; pricePaise: number }>,
): string {
  const canonicalParts = [...items]
    .sort((a, b) => (a.dishId < b.dishId ? -1 : a.dishId > b.dishId ? 1 : 0))
    .map((item) => `${item.dishId}:${item.quantity}:${item.pricePaise}`);
  const canonical = `${restaurantId}|${canonicalParts.join(',')}`;
  return crypto.createHash('sha256').update(canonical, 'utf8').digest('hex');
}

export function evaluateBudget(
  totalPaise: number,
  requestBudgetPaise: number | undefined,
  profileDefaultBudgetPaise: number | null,
): { budgetPaise: number | null; overBudget: boolean } {
  const budgetPaise =
    typeof requestBudgetPaise === 'number' && Number.isFinite(requestBudgetPaise) && requestBudgetPaise > 0
      ? Math.round(requestBudgetPaise)
      : profileDefaultBudgetPaise;
  return {
    budgetPaise,
    overBudget: budgetPaise !== null && totalPaise > budgetPaise,
  };
}

export function isHighValueOrder(totalPaise: number): boolean {
  return totalPaise > HIGH_VALUE_THRESHOLD_PAISE;
}