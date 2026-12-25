import { describe, expect, it } from 'vitest';
import { computeGroupHash } from '@/lib/domain/groups';

describe('computeGroupHash', () => {
  it('produces identical sha256 regardless of entry order', () => {
    const a = computeGroupHash('R001', [
      { memberId: 'm2', dishId: 'D0002', quantity: 1, pricePaise: 20000 },
      { memberId: 'm1', dishId: 'D0001', quantity: 2, pricePaise: 15000 },
    ]);
    const b = computeGroupHash('R001', [
      { memberId: 'm1', dishId: 'D0001', quantity: 2, pricePaise: 15000 },
      { memberId: 'm2', dishId: 'D0002', quantity: 1, pricePaise: 20000 },
    ]);
    expect(a).toMatch(/^[a-f0-9]{64}$/);
    expect(a).toBe(b);
  });

  it('changes when quantity, member, dish, or price changes', () => {
    const base = computeGroupHash('R001', [{ memberId: 'm1', dishId: 'D0001', quantity: 1, pricePaise: 15000 }]);
    const qtyDiff = computeGroupHash('R001', [{ memberId: 'm1', dishId: 'D0001', quantity: 2, pricePaise: 15000 }]);
    const priceDiff = computeGroupHash('R001', [{ memberId: 'm1', dishId: 'D0001', quantity: 1, pricePaise: 16000 }]);
    const restDiff = computeGroupHash('R002', [{ memberId: 'm1', dishId: 'D0001', quantity: 1, pricePaise: 15000 }]);
    expect(base).not.toBe(qtyDiff);
    expect(base).not.toBe(priceDiff);
    expect(base).not.toBe(restDiff);
  });
});
