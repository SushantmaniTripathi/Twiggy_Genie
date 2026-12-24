import { describe, expect, it } from 'vitest';
import {
  detectHinglishStyle,
  evaluateConfirmationGate,
  isExplicitApproval,
} from '@/lib/agent/confirmation-gate';
import type { OrderPreviewRecord } from '@/lib/domain/types';

function makePreview(overrides: Partial<OrderPreviewRecord> = {}): OrderPreviewRecord {
  return {
    confirmation_id: 'conf_abc123',
    user_id: '00000000-0000-4000-8000-000000000001',
    restaurant_id: 'R001',
    cart_hash: 'a'.repeat(64),
    items_snapshot: [{ dish_id: 'D0001', name: 'Mysore Masala Dosa', quantity: 1, unit_price_paise: 34300, line_total_paise: 34300 }],
    subtotal_paise: 34300,
    total_paise: 34300,
    budget_paise: 50000,
    over_budget: false,
    requires_high_value_confirmation: false,
    expires_at: '2026-12-25T10:10:00.000Z',
    consumed_at: null,
    created_at: '2026-12-25T10:00:00.000Z',
    ...overrides,
  };
}

describe('server-side confirmation gate', () => {
  const turnMs = Date.parse('2026-12-25T10:01:00.000Z');

  it('accepts unambiguous yes/haan/confirm and rejects ambiguous or negated text', () => {
    expect(isExplicitApproval('yes')).toBe(true);
    expect(isExplicitApproval('haan confirm')).toBe(true);
    expect(isExplicitApproval('order kar do')).toBe(true);
    expect(isExplicitApproval('yes?')).toBe(false);
    expect(isExplicitApproval('maybe later')).toBe(false);
    expect(isExplicitApproval('no, wait')).toBe(false);
    expect(isExplicitApproval('yes but change to paneer')).toBe(false);
  });

  it('blocks place_order when preview was created in the current turn or missing', () => {
    const decision = evaluateConfirmationGate({
      activePreviews: [makePreview({ created_at: '2026-12-25T10:01:05.000Z' })],
      latestUserText: 'yes',
      previousAssistantText: 'Total ₹343 (conf_abc123)',
      earlierConversationText: 'Total ₹343 (conf_abc123)',
      turnStartedAtMs: turnMs,
    });
    expect(decision.allowPlaceOrder).toBe(false);
  });

  it('allows normal order when earlier preview was shown and user says haan', () => {
    const decision = evaluateConfirmationGate({
      activePreviews: [makePreview()],
      latestUserText: 'haan',
      previousAssistantText: 'Your cart total is ₹343. Confirm conf_abc123?',
      earlierConversationText: 'conf_abc123',
      turnStartedAtMs: turnMs,
    });
    expect(decision.allowPlaceOrder).toBe(true);
    expect(decision.allowHighValueConfirm).toBe(false);
    expect(decision.targetConfirmationId).toBe('conf_abc123');
  });

  it('requires separate high-value approval above Rs 2,000', () => {
    const hvPreview = makePreview({
      subtotal_paise: 240100,
      total_paise: 240100,
      requires_high_value_confirmation: true,
    });
    const blocked = evaluateConfirmationGate({
      activePreviews: [hvPreview],
      latestUserText: 'yes',
      previousAssistantText: 'Your cart is ready. Proceed?',
      earlierConversationText: 'conf_abc123',
      turnStartedAtMs: turnMs,
    });
    expect(blocked.allowPlaceOrder).toBe(false);

    const allowed = evaluateConfirmationGate({
      activePreviews: [hvPreview],
      latestUserText: 'yes',
      previousAssistantText: 'This order is ₹2401, above ₹2,000. Please confirm high-value order conf_abc123.',
      earlierConversationText: 'conf_abc123',
      turnStartedAtMs: turnMs,
    });
    expect(allowed.allowPlaceOrder).toBe(true);
    expect(allowed.allowHighValueConfirm).toBe(true);
  });

  it('detects Hinglish phrasing', () => {
    expect(detectHinglishStyle('bhai kuch spicy aur veg chahiye under 300')).toBe(true);
    expect(detectHinglishStyle('please order one masala dosa')).toBe(false);
  });
});