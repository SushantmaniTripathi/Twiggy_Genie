export const CITIES = ['Bengaluru', 'Mumbai', 'Delhi', 'Hyderabad', 'Pune', 'Chennai'] as const;
export type City = (typeof CITIES)[number];

export const DIETS = ['veg', 'jain', 'eggetarian', 'nonveg'] as const;
export type Diet = (typeof DIETS)[number];

export const VEG_TYPES = ['veg', 'egg', 'nonveg'] as const;
export type VegType = (typeof VEG_TYPES)[number];

export const CANONICAL_ALLERGENS = [
  'dairy',
  'egg',
  'gluten',
  'peanut',
  'shellfish',
  'soy',
  'tree_nut',
] as const;

export const ORDER_STATUS_SEQUENCE = [
  'PLACED',
  'ACCEPTED',
  'PREPARING',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
] as const;

export const HIGH_VALUE_THRESHOLD_PAISE = 200_000;
export const PREVIEW_TTL_MS = 5 * 60 * 1000;
export const DEFAULT_DELIVERY_SPEED_KMH = 25;
export const DEFAULT_ORDER_STAGE_SECONDS = 30;
export const MAX_NAME_LENGTH = 80;
export const DEFAULT_PAGE_SIZE = 10;
export const MAX_PAGE_SIZE = 25;

// Mean coordinates of the 20 restaurants per city in data/restaurants.json
export const CITY_CENTERS: Record<City, { lat: number; lng: number; label: string }> = {
  Bengaluru: { lat: 12.96801, lng: 77.5871, label: 'Bengaluru City Centre' },
  Mumbai: { lat: 19.05897, lng: 72.87822, label: 'Mumbai City Centre' },
  Delhi: { lat: 28.62248, lng: 77.21457, label: 'Delhi City Centre' },
  Hyderabad: { lat: 17.38923, lng: 78.48036, label: 'Hyderabad City Centre' },
  Pune: { lat: 18.51159, lng: 73.87447, label: 'Pune City Centre' },
  Chennai: { lat: 13.06893, lng: 80.27467, label: 'Chennai City Centre' },
};

export const ALLERGEN_ALIASES: Record<string, string> = {
  peanut: 'peanut',
  peanuts: 'peanut',
  groundnut: 'peanut',
  groundnuts: 'peanut',
  dairy: 'dairy',
  milk: 'dairy',
  lactose: 'dairy',
  egg: 'egg',
  eggs: 'egg',
  gluten: 'gluten',
  wheat: 'gluten',
  shellfish: 'shellfish',
  prawn: 'shellfish',
  prawns: 'shellfish',
  shrimp: 'shellfish',
  crab: 'shellfish',
  lobster: 'shellfish',
  soy: 'soy',
  soya: 'soy',
  soybean: 'soy',
  soybeans: 'soy',
  tree_nut: 'tree_nut',
  treenut: 'tree_nut',
  treenuts: 'tree_nut',
  'tree nut': 'tree_nut',
  'tree nuts': 'tree_nut',
  'tree-nut': 'tree_nut',
  'tree-nuts': 'tree_nut',
  almond: 'tree_nut',
  almonds: 'tree_nut',
  cashew: 'tree_nut',
  cashews: 'tree_nut',
  walnut: 'tree_nut',
  walnuts: 'tree_nut',
};

export function getDeliverySpeedKmh(): number {
  const raw = Number(process.env.DELIVERY_SPEED_KMH);
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_DELIVERY_SPEED_KMH;
}