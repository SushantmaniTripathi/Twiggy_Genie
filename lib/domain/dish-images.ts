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
