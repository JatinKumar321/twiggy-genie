export interface Clock {
  now(): Date;
}

export const systemClock: Clock = {
  now: () => new Date(),
};

export function fixedClock(isoOrDate: string | Date): Clock {
  const d = typeof isoOrDate === "string" ? new Date(isoOrDate) : new Date(isoOrDate.getTime());
  return {
    now: () => new Date(d.getTime()),
  };
}

/**
 * Returns the current hour and minute in Asia/Kolkata (IST, UTC+5:30).
 */
export function getIstMinutesOfDay(date: Date): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Kolkata",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const hourPart = parts.find((p) => p.type === "hour")?.value ?? "0";
  const minutePart = parts.find((p) => p.type === "minute")?.value ?? "0";
  const hour = Number(hourPart) % 24;
  const minute = Number(minutePart);
  return hour * 60 + minute;
}

function parseHmToMinutes(hm: string): number {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hm.trim());
  if (!match) {
    throw new Error(`Invalid time format in open_hours: "${hm}"`);
  }
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 24 || m < 0 || m > 59) {
    throw new Error(`Out-of-range time in open_hours: "${hm}"`);
  }
  return h * 60 + m;
}

/**
 * Checks whether a timestamp falls within `openHours` (e.g. "10:00-23:00" or "18:00-02:00")
 * in Asia/Kolkata time. Handles ranges that cross midnight.
 */
export function isWithinOpenHours(openHours: string, now: Date): boolean {
  const parts = openHours.split("-");
  if (parts.length !== 2) {
    throw new Error(`Invalid open_hours range: "${openHours}"`);
  }
  const start = parseHmToMinutes(parts[0]!);
  const end = parseHmToMinutes(parts[1]!);
  const current = getIstMinutesOfDay(now);

  if (start === end) return true; // 24h
  if (start < end) {
    return current >= start && current < end;
  }
  // Crosses midnight, e.g. 18:00-02:00
  return current >= start || current < end;
}

export function isEnforceHoursEnabled(override?: boolean): boolean {
  if (typeof override === "boolean") return override;
  const raw = process.env.ENFORCE_HOURS;
  if (raw === undefined || raw.trim() === "") return true;
  return raw.toLowerCase() !== "false" && raw !== "0";
}

export interface RestaurantOpenStatus {
  open: boolean;
  reason?: string;
}

/**
 * `is_open: false` is ALWAYS enforced.
 * `open_hours` (Asia/Kolkata) is enforced when ENFORCE_HOURS is true (default).
 */
export function evaluateRestaurantOpen(
  restaurant: { isOpen: boolean; openHours: string; name?: string },
  clock: Clock = systemClock,
  enforceHours?: boolean
): RestaurantOpenStatus {
  if (!restaurant.isOpen) {
    return {
      open: false,
      reason: `${restaurant.name ?? "This restaurant"} is currently closed and not accepting orders.`,
    };
  }
  if (isEnforceHoursEnabled(enforceHours)) {
    const now = clock.now();
    if (!isWithinOpenHours(restaurant.openHours, now)) {
      return {
        open: false,
        reason: `${restaurant.name ?? "This restaurant"} is outside operating hours (${restaurant.openHours} IST).`,
      };
    }
  }
  return { open: true };
}
