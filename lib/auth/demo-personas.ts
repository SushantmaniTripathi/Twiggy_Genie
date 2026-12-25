import type { City, Diet } from '@/lib/domain/constants';

export interface DemoPersona {
  id: 'veg_blr' | 'jain_mum' | 'nonveg_che';
  label: string;
  subtitle: string;
  city: City;
  diet: Diet;
  allergens: string[];
  budget: number;
}

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    id: 'veg_blr',
    label: 'Veg · No Peanuts',
    subtitle: 'Bengaluru · ₹500 budget',
    city: 'Bengaluru',
    diet: 'veg',
    allergens: ['peanut'],
    budget: 500,
  },
  {
    id: 'jain_mum',
    label: 'Jain · No Gluten',
    subtitle: 'Mumbai · ₹600 budget',
    city: 'Mumbai',
    diet: 'jain',
    allergens: ['gluten'],
    budget: 600,
  },
  {
    id: 'nonveg_che',
    label: 'Non-veg · No Shellfish',
    subtitle: 'Chennai · ₹900 budget',
    city: 'Chennai',
    diet: 'nonveg',
    allergens: ['shellfish'],
    budget: 900,
  },
];

export function getDemoPersona(id: string): DemoPersona | null {
  return DEMO_PERSONAS.find((p) => p.id === id) ?? null;
}