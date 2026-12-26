const BASE_DISH_FILES: Record<string, string> = {
  'aloo paratha': '/dishes/aloo-paratha.jpg',
  'bhel puri': '/dishes/bhel-puri.jpg',
  'butter chicken': '/dishes/butter-chicken.jpg',
  'chettinad chicken': '/dishes/chettinad-chicken.jpg',
  'chicken kathi roll': '/dishes/chicken-kathi-roll.jpg',
  'chilli paneer': '/dishes/chilli-paneer.jpg',
  'chocolate brownie': '/dishes/chocolate-brownie.jpg',
  'chole bhature': '/dishes/chole-bhature.jpg',
  'crab masala': '/dishes/crab-masala.jpg',
  'dabeli': '/dishes/dabeli.jpg',
  'dal makhani': '/dishes/dal-makhani.jpg',
  'egg biryani': '/dishes/egg-biryani.jpg',
  'egg fried rice': '/dishes/egg-fried-rice.jpg',
  'fish fry': '/dishes/fish-fry.jpg',
  'fruit custard': '/dishes/fruit-custard.jpg',
  'grilled chicken bowl': '/dishes/grilled-chicken-bowl.jpg',
  'gulab jamun': '/dishes/gulab-jamun.jpg',
  'hyderabadi chicken biryani': '/dishes/hyderabadi-chicken-biryani.jpg',
  'idli sambar': '/dishes/idli-sambar.jpg',
  'jeera rice': '/dishes/jeera-rice.jpg',
  'kadai paneer': '/dishes/kadai-paneer.jpg',
  'kung pao chicken': '/dishes/kung-pao-chicken.jpg',
  'lemon rice': '/dishes/lemon-rice.jpg',
  'masala dosa': '/dishes/masala-dosa.jpg',
  'medu vada': '/dishes/medu-vada.jpg',
  'millet khichdi': '/dishes/millet-khichdi.jpg',
  'mutton biryani': '/dishes/mutton-biryani.jpg',
  'mysore masala dosa': '/dishes/mysore-masala-dosa.jpg',
  'paneer biryani': '/dishes/paneer-biryani.jpg',
  'paneer butter masala': '/dishes/paneer-butter-masala.jpg',
  'paneer tikka salad': '/dishes/paneer-tikka-salad.jpg',
  'pani puri': '/dishes/pani-puri.jpg',
  'pav bhaji': '/dishes/pav-bhaji.jpg',
  'peanut chikki': '/dishes/peanut-chikki.jpg',
  'prawn curry': '/dishes/prawn-curry.jpg',
  'quinoa salad': '/dishes/quinoa-salad.jpg',
  'rasmalai': '/dishes/rasmalai.jpg',
  'rava upma': '/dishes/rava-upma.jpg',
  'rogan josh': '/dishes/rogan-josh.jpg',
  'schezwan fried rice': '/dishes/schezwan-fried-rice.jpg',
  'sprouts chaat': '/dishes/sprouts-chaat.jpg',
  'vada pav': '/dishes/vada-pav.jpg',
  'veg dum biryani': '/dishes/veg-dum-biryani.jpg',
  'veg hakka noodles': '/dishes/veg-hakka-noodles.jpg',
  'veg manchurian': '/dishes/veg-manchurian.jpg',
  'veg thali (coastal)': '/dishes/veg-thali-coastal.jpg',
};

export function normalizeDishBaseName(name: string): string {
  return name
    .replace(/\s*\((?:Regular|Combo|Special|Large|Mini|Family|Half|Full|Jain)\)\s*$/i, '')
    .trim()
    .toLowerCase();
}

export function getDishImagePath(dishName: string): string {
  const base = normalizeDishBaseName(dishName);
  const direct = BASE_DISH_FILES[base];
  if (direct) return direct;
  // Strip trailing parenthetical member tag if used in group order snapshots: "Idli Sambar (Combo) (Asha)"
  const stripped = base.replace(/\s*\([^)]*\)\s*$/i, '').trim();
  const secondary = BASE_DISH_FILES[normalizeDishBaseName(stripped)];
  if (secondary) return secondary;
  for (const [key, value] of Object.entries(BASE_DISH_FILES)) {
    if (base.includes(key)) return value;
  }
  return '/dishes/veg-thali-coastal.jpg';
}

export const ALL_DISH_IMAGE_KEYS = Object.keys(BASE_DISH_FILES);
export const FEATURED_DISHES = [
  { name: 'Masala Dosa', cuisine: 'South Indian', city: 'Bengaluru', diet: 'veg' },
  { name: 'Hyderabadi Chicken Biryani', cuisine: 'Biryani', city: 'Hyderabad', diet: 'nonveg' },
  { name: 'Chilli Paneer', cuisine: 'Chinese', city: 'Delhi', diet: 'veg' },
  { name: 'Vada Pav', cuisine: 'Street Food', city: 'Mumbai', diet: 'veg' },
  { name: 'Prawn Curry', cuisine: 'Seafood', city: 'Chennai', diet: 'nonveg' },
  { name: 'Gulab Jamun', cuisine: 'Desserts', city: 'Pune', diet: 'veg' },
] as const;

export function getDishVariantLabel(dishName: string): string | null {
  const m = /\((Regular|Combo|Special|Large|Small|Mini|Family|Half|Full|Jain)\)\s*$/i.exec(dishName);
  if (!m?.[1]) return null;
  const raw = m[1].toLowerCase();
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const FOCAL_POINTS = [
  '50% 50%',
  '28% 35%',
  '72% 35%',
  '30% 68%',
  '70% 68%',
  '50% 28%',
  '50% 72%',
  '25% 50%',
  '75% 50%',
] as const;

const VARIANT_PRESETS: Record<string, { scale: number; brightness: number; contrast: number; saturate: number; hue: number; focalIdx: number }> = {
  regular: { scale: 1.0, brightness: 1.0, contrast: 1.0, saturate: 1.0, hue: 0, focalIdx: 0 },
  combo: { scale: 1.18, brightness: 1.03, contrast: 1.05, saturate: 1.08, hue: -4, focalIdx: 2 },
  special: { scale: 1.24, brightness: 1.05, contrast: 1.07, saturate: 1.14, hue: 4, focalIdx: 3 },
  large: { scale: 1.08, brightness: 0.98, contrast: 1.03, saturate: 1.04, hue: -6, focalIdx: 5 },
  small: { scale: 1.3, brightness: 1.02, contrast: 1.02, saturate: 0.96, hue: 5, focalIdx: 6 },
  mini: { scale: 1.3, brightness: 1.02, contrast: 1.02, saturate: 0.96, hue: 5, focalIdx: 6 },
  family: { scale: 1.05, brightness: 1.04, contrast: 1.04, saturate: 1.06, hue: -3, focalIdx: 4 },
  jain: { scale: 1.14, brightness: 1.06, contrast: 1.0, saturate: 1.05, hue: 6, focalIdx: 1 },
};

/**
 * Deterministic visual framing & subtle culinary grade per dish/variant so
 * side-by-side cards sharing a base dish photo (e.g. Regular vs Combo vs Special vs Large)
 * look distinctly cropped and toned without fake assets or broken URLs.
 */
export function getDishImageStyle(
  dishId: string,
  dishName: string,
): { objectPosition: string; transform: string; filter: string } {
  const variant = getDishVariantLabel(dishName)?.toLowerCase() ?? 'base';
  const preset = VARIANT_PRESETS[variant] ?? { scale: 1.1, brightness: 1.0, contrast: 1.02, saturate: 1.02, hue: 0, focalIdx: 0 };
  const h = hashSeed(`${dishId}:${dishName}`);
  const focalIdx = (preset.focalIdx + (h % FOCAL_POINTS.length)) % FOCAL_POINTS.length;
  const scaleJitter = ((h >> 4) % 7) * 0.015;
  const hueJitter = ((h >> 8) % 9) - 4;
  const brightJitter = (((h >> 12) % 7) - 3) * 0.012;
  const satJitter = (((h >> 16) % 7) - 3) * 0.02;

  const scale = +(preset.scale + scaleJitter).toFixed(3);
  const brightness = +(preset.brightness + brightJitter).toFixed(3);
  const contrast = +preset.contrast.toFixed(3);
  const saturate = +(preset.saturate + satJitter).toFixed(3);
  const hue = preset.hue + hueJitter;

  return {
    objectPosition: FOCAL_POINTS[focalIdx] ?? '50% 50%',
    transform: `scale(${scale})`,
    filter: `brightness(${brightness}) contrast(${contrast}) saturate(${saturate}) hue-rotate(${hue}deg)`,
  };
}