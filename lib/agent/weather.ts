export interface WeatherContext {
  temperatureC: number;
  condition: string;
  isRainy: boolean;
  mealSlot: 'breakfast' | 'lunch' | 'evening snack' | 'dinner' | 'late night';
  istHour: number;
  suggestionHint: string;
}

function getIstMealSlot(now = new Date()): {
  mealSlot: WeatherContext['mealSlot'];
  istHour: number;
} {
  const istMinutes = (now.getUTCHours() * 60 + now.getUTCMinutes() + 330) % 1440;
  const istHour = Math.floor(istMinutes / 60);
  if (istHour >= 6 && istHour < 11) return { mealSlot: 'breakfast', istHour };
  if (istHour >= 11 && istHour < 16) return { mealSlot: 'lunch', istHour };
  if (istHour >= 16 && istHour < 19) return { mealSlot: 'evening snack', istHour };
  if (istHour >= 19 && istHour < 23) return { mealSlot: 'dinner', istHour };
  return { mealSlot: 'late night', istHour };
}

function mapWeatherCode(code: number): { condition: string; isRainy: boolean } {
  if (code === 0) return { condition: 'clear', isRainy: false };
  if (code >= 1 && code <= 3) return { condition: 'partly cloudy', isRainy: false };
  if (code === 45 || code === 48) return { condition: 'foggy', isRainy: false };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) {
    return { condition: 'rainy', isRainy: true };
  }
  return { condition: 'pleasant', isRainy: false };
}

export async function fetchWeatherContext(
  lat: number,
  lng: number,
  now = new Date(),
): Promise<WeatherContext | null> {
  const { mealSlot, istHour } = getIstMealSlot(now);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 3000);

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(String(lat))}` +
      `&longitude=${encodeURIComponent(String(lng))}` +
      `&current=temperature_2m,weather_code,precipitation`;
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number; precipitation?: number };
    };
    const temp = json.current?.temperature_2m;
    const code = json.current?.weather_code;
    const precip = json.current?.precipitation ?? 0;
    if (typeof temp !== 'number' || typeof code !== 'number') return null;

    const mapped = mapWeatherCode(code);
    const isRainy = mapped.isRainy || precip > 0;
    let suggestionHint = `Good time for ${mealSlot}.`;
    if (isRainy) {
      suggestionHint = `It is rainy (${temp}°C) — hot snacks, soups, or warm curries fit ${mealSlot} well.`;
    } else if (temp >= 33) {
      suggestionHint = `It is warm (${temp}°C) — light meals, healthy bowls, or cool desserts fit ${mealSlot} well.`;
    } else if (temp <= 20) {
      suggestionHint = `It is cool (${temp}°C) — warm biryani or spicy comfort food fits ${mealSlot} well.`;
    }

    return {
      temperatureC: Math.round(temp * 10) / 10,
      condition: isRainy ? 'rainy' : mapped.condition,
      isRainy,
      mealSlot,
      istHour,
      suggestionHint,
    };
  } catch {
    // Fail open: weather enrichment must never block ordering.
    return null;
  } finally {
    clearTimeout(timeout);
  }
}