import { CANONICAL_ALLERGENS, type Diet } from '@/lib/domain/constants';

export interface SessionConstraints {
  extraAllergens: string[];
  stricterDiet: Diet | null;
  effectiveDiet: Diet;
  effectiveAllergens: string[];
  newlyDeclaredAllergens: string[];
  newlyDeclaredDiet: Diet | null;
}

const DIET_STRICTNESS: Record<Diet, number> = {
  nonveg: 0,
  eggetarian: 1,
  veg: 2,
  jain: 3,
};

const ALLERGEN_PATTERNS: Array<{ canonical: string; regex: RegExp }> = [
  { canonical: 'peanut', regex: /\b(?:peanuts?|groundnuts?|moongphali|mungfali)\b/i },
  { canonical: 'tree_nut', regex: /\b(?:tree[\s_-]?nuts?|cashews?|almonds?|walnuts?|pistachios?|kaju|badam|pista|nuts?)\b/i },
  { canonical: 'dairy', regex: /\b(?:dairy|milk|lactose|cheese|butter|ghee|paneer|doodh|dahi)\b/i },
  { canonical: 'gluten', regex: /\b(?:gluten|wheat|maida|atta|barley|rye)\b/i },
  { canonical: 'soy', regex: /\b(?:soy|soya|soybean|tofu)\b/i },
  { canonical: 'shellfish', regex: /\b(?:shellfish|prawns?|shrimps?|crabs?|lobsters?|jhinga)\b/i },
  { canonical: 'egg', regex: /\b(?:eggs?|anda|ande)\b/i },
  { canonical: 'sesame', regex: /\b(?:sesame|til)\b/i },
];

const NEGATION_CONTEXT =
  /(?:allergic\s+to|allergy\s+(?:to|with|hai)|se\s+(?:allergy|problem)|intoleran(?:t|ce)\s+to|cannot\s+eat|can'?t\s+eat|don'?t\s+eat|do\s+not\s+eat|avoid|no\s+|without\s+|free\b|\bbina\b|\bnahi\b|\bmat\b|\bbilkul\s+nahi\b)/i;

const DIET_PATTERNS: Array<{ diet: Diet; regex: RegExp }> = [
  { diet: 'jain', regex: /\b(?:i'?m|i\s+am|main|mein|only|strictly|keep\s+it|eating|turned|going)\s+(?:a\s+)?jain\b|\bjain\s+(?:only|food|meal|dinner|lunch|khana|diet)\b|\bno\s+onion\s+(?:and\s+)?(?:no\s+)?garlic\b/i },
  { diet: 'veg', regex: /\b(?:i'?m|i\s+am|main|mein|turned|going|switched\s+to)\s+(?:a\s+)?(?:pure\s+)?(?:veg|vegetarian|shakahari)\b|\bvegetarian\s+only\b|\bno\s+(?:meat|chicken|fish|non[\s-]?veg)\b/i },
  { diet: 'eggetarian', regex: /\b(?:i'?m|i\s+am|main|mein)\s+(?:an\s+)?eggetarian\b/i },
];

export function extractAllergensFromMessage(text: string): string[] {
  const found = new Set<string>();
  const clauses = text.split(/[.!?;,\n]+/);
  for (const clause of clauses) {
    if (!NEGATION_CONTEXT.test(clause)) continue;
    for (const { canonical, regex } of ALLERGEN_PATTERNS) {
      if (regex.test(clause) && (CANONICAL_ALLERGENS as readonly string[]).includes(canonical)) {
        // Guard against "no peanuts please" vs "allergic to peanut"
        const match = regex.exec(clause);
        if (!match) continue;
        const start = Math.max(0, match.index - 32);
        const end = Math.min(clause.length, match.index + match[0].length + 28);
        const window = clause.slice(start, end);
        if (NEGATION_CONTEXT.test(window)) {
          found.add(canonical);
        }
      }
    }
  }
  return [...found];
}

export function extractDietFromMessage(text: string): Diet | null {
  for (const { diet, regex } of DIET_PATTERNS) {
    if (regex.test(text)) return diet;
  }
  return null;
}

export function computeMonotonicSessionConstraints(params: {
  profileDiet: Diet;
  profileAllergens: string[];
  allUserTexts: string[];
  latestUserText: string;
}): SessionConstraints {
  const extraSet = new Set<string>();
  let strictest: Diet = params.profileDiet;
  let declaredDiet: Diet | null = null;

  for (const msg of params.allUserTexts) {
    for (const a of extractAllergensFromMessage(msg)) {
      if (!params.profileAllergens.includes(a)) extraSet.add(a);
    }
    const d = extractDietFromMessage(msg);
    if (d && DIET_STRICTNESS[d] > DIET_STRICTNESS[strictest]) {
      strictest = d;
      declaredDiet = d;
    }
  }

  const latestAllergens = extractAllergensFromMessage(params.latestUserText);
  const newlyDeclaredAllergens = latestAllergens.filter((a) => !params.profileAllergens.includes(a));
  const latestDiet = extractDietFromMessage(params.latestUserText);
  const newlyDeclaredDiet =
    latestDiet && DIET_STRICTNESS[latestDiet] > DIET_STRICTNESS[params.profileDiet]
      ? latestDiet
      : null;

  const extraAllergens = [...extraSet];
  const effectiveAllergens = [...new Set([...params.profileAllergens, ...extraAllergens])];

  return {
    extraAllergens,
    stricterDiet: declaredDiet,
    effectiveDiet: strictest,
    effectiveAllergens,
    newlyDeclaredAllergens,
    newlyDeclaredDiet,
  };
}
