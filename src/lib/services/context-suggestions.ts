import { getIstMinutesOfDay } from "@/lib/clock";

export type MealSlot =
  | "breakfast"
  | "lunch"
  | "snacks"
  | "dinner"
  | "late_night";

export interface WeatherInfo {
  temperature_c: number;
  is_rainy: boolean;
  label: string;
  source: "open-meteo";
}

export interface ContextSuggestion {
  meal_slot: MealSlot;
  headline: string;
  subtitle: string;
  prompt: string;
  suggested_cuisines: string[];
  weather: WeatherInfo | null;
}

export function getMealSlotIst(date: Date = new Date()): MealSlot {
  const mins = getIstMinutesOfDay(date);
  const hour = Math.floor(mins / 60);
  if (hour >= 6 && hour < 11) return "breakfast";
  if (hour >= 11 && hour < 16) return "lunch";
  if (hour >= 16 && hour < 19) return "snacks";
  if (hour >= 19 && hour < 23) return "dinner";
  return "late_night";
}

function weatherLabelFromWmo(code: number, precip: number): { label: string; isRainy: boolean } {
  if (precip > 0.2 || (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95) {
    return { label: "Rainy", isRainy: true };
  }
  if (code === 0) return { label: "Clear", isRainy: false };
  if (code <= 3) return { label: "Partly cloudy", isRainy: false };
  if (code >= 45 && code <= 48) return { label: "Misty", isRainy: false };
  return { label: "Cloudy", isRainy: false };
}

/**
 * Fetches real live weather from free, keyless Open-Meteo API with a strict 2.5s timeout.
 * Gracefully returns null if offline/blocked so the app never fails.
 */
export async function fetchLiveWeather(
  lat: number,
  lng: number
): Promise<WeatherInfo | null> {
  try {
    const url =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(4)}&longitude=${lng.toFixed(4)}` +
      `&current=temperature_2m,precipitation,weather_code&timezone=Asia%2FKolkata`;
    const res = await fetch(url, {
      signal: AbortSignal.timeout(2500),
      next: { revalidate: 600 },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      current?: { temperature_2m?: number; precipitation?: number; weather_code?: number };
    };
    const temp = data.current?.temperature_2m;
    const precip = data.current?.precipitation ?? 0;
    const code = data.current?.weather_code ?? 0;
    if (typeof temp !== "number") return null;
    const info = weatherLabelFromWmo(code, precip);
    return {
      temperature_c: Math.round(temp),
      is_rainy: info.isRainy,
      label: info.label,
      source: "open-meteo",
    };
  } catch {
    return null;
  }
}

export async function getContextSuggestion(
  city: string,
  lat: number,
  lng: number,
  now: Date = new Date()
): Promise<ContextSuggestion> {
  const slot = getMealSlotIst(now);
  const weather = await fetchLiveWeather(lat, lng);

  if (weather?.is_rainy) {
    return {
      meal_slot: slot,
      headline: `Rainy ${slot.replace("_", " ")} in ${city} (${weather.temperature_c}°C)`,
      subtitle: "Perfect weather for warm, crispy comfort food.",
      prompt: `It's rainy (${weather.temperature_c}°C) — suggest something warm and spicy near me`,
      suggested_cuisines: ["Street Food", "South Indian", "North Indian"],
      weather,
    };
  }

  if (weather && weather.temperature_c >= 31 && (slot === "lunch" || slot === "snacks")) {
    return {
      meal_slot: slot,
      headline: `Warm ${slot} in ${city} (${weather.temperature_c}°C)`,
      subtitle: "Keep it light and refreshing today.",
      prompt: `It's hot (${weather.temperature_c}°C) — suggest a light healthy meal or cool dessert`,
      suggested_cuisines: ["Healthy", "Desserts", "South Indian"],
      weather,
    };
  }

  const slotCopy: Record<
    MealSlot,
    { headline: string; subtitle: string; prompt: string; cuisines: string[] }
  > = {
    breakfast: {
      headline: `Good morning, ${city}`,
      subtitle: "Start fresh with hot dosas, idlis, or something light.",
      prompt: "Suggest a quick breakfast under ₹250",
      cuisines: ["South Indian", "Healthy"],
    },
    lunch: {
      headline: `Lunchtime in ${city}`,
      subtitle: "Quick, filling meals delivered fast.",
      prompt: "Suggest a filling lunch under ₹300 that arrives fast",
      cuisines: ["North Indian", "Biryani", "South Indian", "Healthy"],
    },
    snacks: {
      headline: `Evening cravings in ${city}`,
      subtitle: "Chaat, crispy bites, or a sweet treat.",
      prompt: "Suggest an evening snack or dessert under ₹200",
      cuisines: ["Street Food", "Desserts", "South Indian"],
    },
    dinner: {
      headline: `Dinner in ${city}`,
      subtitle: "Relax tonight with top-rated kitchens open now.",
      prompt: "Suggest a comforting dinner under ₹350",
      cuisines: ["North Indian", "Biryani", "Chinese", "South Indian"],
    },
    late_night: {
      headline: `Late-night hunger in ${city}`,
      subtitle: "Checking overnight kitchens open until 2 AM.",
      prompt: "Show me open late-night food options right now",
      cuisines: ["Biryani", "South Indian", "North Indian", "Chinese"],
    },
  };

  const c = slotCopy[slot];
  return {
    meal_slot: slot,
    headline: weather
      ? `${c.headline} · ${weather.temperature_c}°C ${weather.label}`
      : c.headline,
    subtitle: c.subtitle,
    prompt: c.prompt,
    suggested_cuisines: c.cuisines,
    weather,
  };
}
