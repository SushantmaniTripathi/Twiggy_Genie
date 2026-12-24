import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchWeatherContext } from '@/lib/agent/weather';

describe('Open-Meteo weather enrichment', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns rainy context when precipitation > 0', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({ current: { temperature_2m: 23.4, weather_code: 61, precipitation: 2.1 } }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );
    const ctx = await fetchWeatherContext(12.97, 77.59, new Date('2026-12-25T13:00:00Z'));
    expect(ctx).not.toBeNull();
    expect(ctx?.isRainy).toBe(true);
    expect(ctx?.mealSlot).toBe('evening snack');
  });

  it('fails open and returns null when Open-Meteo is unreachable', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('network down'));
    const ctx = await fetchWeatherContext(12.97, 77.59);
    expect(ctx).toBeNull();
  });
});