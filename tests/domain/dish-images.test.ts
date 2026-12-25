import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_DISH_IMAGE_KEYS, getDishImagePath } from '@/lib/domain/dish-images';

describe('dish images coverage', () => {
  it('maps every single one of the 3,000 dataset dishes to an existing local image file', () => {
    const dishes = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'data/dishes.json'), 'utf8'),
    ) as Array<{ name: string }>;
    expect(dishes.length).toBe(3000);
    const missing = new Set<string>();
    const brokenFiles = new Set<string>();

    for (const d of dishes) {
      const img = getDishImagePath(d.name);
      const base = d.name.replace(/\s*\((?:Regular|Combo|Special|Large|Mini|Family|Half|Full|Jain)\)\s*$/i, '').trim().toLowerCase();
      if (!ALL_DISH_IMAGE_KEYS.includes(base)) missing.add(d.name);
      const full = path.resolve(process.cwd(), 'public', img.slice(1));
      if (!fs.existsSync(full)) brokenFiles.add(img);
    }

    expect([...missing]).toEqual([]);
    expect([...brokenFiles]).toEqual([]);
  });

  it('handles variant suffixes and group order member tags', () => {
    expect(getDishImagePath('Masala Dosa (Special)')).toBe('/dishes/masala-dosa.jpg');
    expect(getDishImagePath('Idli Sambar (Combo) (Asha)')).toBe('/dishes/idli-sambar.jpg');
  });
});
