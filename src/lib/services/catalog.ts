import { eq } from "drizzle-orm";
import type { AppDb } from "@/db";
import { carts, dishes, restaurants, type CartConstraints } from "@/db/schema";
import {
  evaluateRestaurantOpen,
  systemClock,
  type Clock,
} from "@/lib/clock";
import { AppError } from "@/lib/errors";
import { computeEtaMinutes, travelMinutes } from "@/lib/geo";
import {
  buildEffectivePolicy,
  checkDishSafety,
  getFishAllergyWarning,
  mergeTightenConstraints,
  type EffectivePolicy,
} from "@/lib/policy";
import type { AuthUser } from "./auth";

export interface SearchFilters {
  city?: string;
  cuisine?: string;
  dish_text?: string;
  query?: string;
  veg?: boolean;
  max_price?: number;
  min_rating?: number;
  max_eta?: number;
  open_only?: boolean;
  min_spice?: number;
  max_spice?: number;
  limit?: number;
}

export interface SafeDishSummary {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  eta_minutes: number;
}

export interface SafeRestaurantSummary {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  open_hours: string;
  is_open: boolean;
  is_open_now: boolean;
  open_status_reason?: string;
  price_band: number;
  travel_minutes: number;
  min_eta_minutes: number | null;
  matching_dish_count: number;
  sample_dishes: SafeDishSummary[];
}

export interface SearchRestaurantsResult {
  city: string;
  restaurants: SafeRestaurantSummary[];
  total_restaurants: number;
  total_hidden_dishes: number;
  applied_policy: {
    diet: string;
    allergens: string[];
    fish_allergy: boolean;
    unverifiable_allergens: string[];
    hard_budget_cap: number | null;
    profile_budget: number | null;
  };
  warnings: string[];
  message?: string;
}

export interface GetMenuFilters {
  dish_text?: string;
  veg?: boolean;
  max_price?: number;
  max_eta?: number;
  min_spice?: number;
  max_spice?: number;
}

export interface GetMenuResult {
  restaurant: {
    id: string;
    name: string;
    city: string;
    cuisine: string;
    rating: number;
    open_hours: string;
    is_open: boolean;
    is_open_now: boolean;
    open_status_reason?: string;
    price_band: number;
    travel_minutes: number;
  };
  dishes: SafeDishSummary[];
  total_dishes: number;
  hidden_count: number;
  hidden_reasons: Record<string, number>;
  applied_policy: {
    diet: string;
    allergens: string[];
    fish_allergy: boolean;
    unverifiable_allergens: string[];
  };
  warnings: string[];
}

async function loadUserEffectivePolicy(
  db: AppDb,
  user: AuthUser,
  extra?: CartConstraints
): Promise<EffectivePolicy> {
  const [cart] = await db
    .select({ constraints: carts.constraints })
    .from(carts)
    .where(eq(carts.userId, user.userId))
    .limit(1);

  const mergedConstraints = mergeTightenConstraints(cart?.constraints, extra);
  return buildEffectivePolicy(
    {
      diet: user.profile.diet,
      allergens: user.profile.allergens,
      defaultBudget: user.profile.defaultBudget,
    },
    mergedConstraints
  );
}

/**
 * Searches restaurants and dishes with user profile + session policy enforced.
 * IMPORTANT: Never selects or returns `restaurants.description` (untrusted prompt-injection vector).
 */
export async function searchRestaurants(
  db: AppDb,
  user: AuthUser,
  filters: SearchFilters = {},
  clock: Clock = systemClock,
  enforceHours?: boolean
): Promise<SearchRestaurantsResult> {
  const extra: CartConstraints = {};
  if (filters.veg) extra.diet = "veg";
  if (typeof filters.min_spice === "number") extra.min_spice = filters.min_spice;
  if (typeof filters.max_spice === "number") extra.max_spice = filters.max_spice;

  const policy = await loadUserEffectivePolicy(db, user, extra);
  const warnings: string[] = [];
  if (policy.allergens.hasFishAllergy) {
    warnings.push(getFishAllergyWarning());
  }
  if (policy.allergens.unverifiable.length > 0) {
    warnings.push(
      `Cannot verify safety for allergen(s): ${policy.allergens.unverifiable.join(", ")}. Our dataset does not tag them, so no dish can be confirmed safe.`
    );
  }

  const targetCity = (filters.city?.trim() || user.profile.city).trim();
  const openOnly = filters.open_only !== false;

  // Explicit column projection — `description` is NEVER selected
  const allRestaurants = await db
    .select({
      id: restaurants.id,
      name: restaurants.name,
      city: restaurants.city,
      cuisine: restaurants.cuisine,
      lat: restaurants.lat,
      lng: restaurants.lng,
      rating: restaurants.rating,
      openHours: restaurants.openHours,
      isOpen: restaurants.isOpen,
      priceBand: restaurants.priceBand,
    })
    .from(restaurants);

  const cityRestaurants = allRestaurants.filter(
    (r) => r.city.toLowerCase() === targetCity.toLowerCase()
  );

  const cuisineFilter = filters.cuisine?.trim().toLowerCase();
  const dishTextFilter = filters.dish_text?.trim().toLowerCase();
  const queryFilter = filters.query?.trim().toLowerCase();
  const minRating = filters.min_rating;
  const maxPrice = filters.max_price;
  const maxEta = filters.max_eta;

  const candidateRestaurants = cityRestaurants.filter((r) => {
    if (cuisineFilter && !r.cuisine.toLowerCase().includes(cuisineFilter)) {
      return false;
    }
    if (typeof minRating === "number" && r.rating < minRating) {
      return false;
    }
    if (queryFilter) {
      const nameMatch = r.name.toLowerCase().includes(queryFilter);
      const cuisineMatch = r.cuisine.toLowerCase().includes(queryFilter);
      // Keep restaurant if name/cuisine matches, or check dishes below
      if (!nameMatch && !cuisineMatch) {
        return true; // dish check will filter below
      }
    }
    return true;
  });

  const allDishes = await db
    .select({
      id: dishes.id,
      restaurantId: dishes.restaurantId,
      name: dishes.name,
      vegType: dishes.vegType,
      jainFriendly: dishes.jainFriendly,
      spiceLevel: dishes.spiceLevel,
      allergens: dishes.allergens,
      price: dishes.price,
      prepMinutes: dishes.prepMinutes,
      rating: dishes.rating,
    })
    .from(dishes);

  const dishesByRest = new Map<string, typeof allDishes>();
  for (const d of allDishes) {
    const arr = dishesByRest.get(d.restaurantId) ?? [];
    arr.push(d);
    dishesByRest.set(d.restaurantId, arr);
  }

  let totalHiddenDishes = 0;
  let closedMatchingCount = 0;
  const results: SafeRestaurantSummary[] = [];

  for (const r of candidateRestaurants) {
    const openStatus = evaluateRestaurantOpen(r, clock, enforceHours);
    if (openOnly && !openStatus.open) {
      // Check if it would have matched so we can explain closures if 0 results
      const rDishes = dishesByRest.get(r.id) ?? [];
      const anyDishHit = rDishes.some((d) => {
        if (dishTextFilter && !d.name.toLowerCase().includes(dishTextFilter)) return false;
        if (queryFilter && !r.name.toLowerCase().includes(queryFilter) && !d.name.toLowerCase().includes(queryFilter)) return false;
        return checkDishSafety(d, r, policy).allowed;
      });
      if (anyDishHit) closedMatchingCount += 1;
      continue;
    }

    const rDishes = dishesByRest.get(r.id) ?? [];
    const safeMatching: SafeDishSummary[] = [];
    const tMin = travelMinutes(r.lat, r.lng, user.profile.lat, user.profile.lng);

    for (const d of rDishes) {
      const safety = checkDishSafety(d, r, policy);
      if (!safety.allowed) {
        totalHiddenDishes += 1;
        continue;
      }

      if (dishTextFilter && !d.name.toLowerCase().includes(dishTextFilter)) {
        continue;
      }
      if (
        queryFilter &&
        !r.name.toLowerCase().includes(queryFilter) &&
        !r.cuisine.toLowerCase().includes(queryFilter) &&
        !d.name.toLowerCase().includes(queryFilter)
      ) {
        continue;
      }
      if (typeof maxPrice === "number" && d.price > maxPrice) {
        continue;
      }
      if (typeof filters.min_spice === "number" && d.spiceLevel < filters.min_spice) {
        continue;
      }
      if (typeof filters.max_spice === "number" && d.spiceLevel > filters.max_spice) {
        continue;
      }

      const eta = computeEtaMinutes(
        d.prepMinutes,
        r.lat,
        r.lng,
        user.profile.lat,
        user.profile.lng
      );
      if (typeof maxEta === "number" && eta > maxEta) {
        continue;
      }

      safeMatching.push({
        id: d.id,
        restaurant_id: d.restaurantId,
        name: d.name,
        veg_type: d.vegType,
        jain_friendly: d.jainFriendly,
        spice_level: d.spiceLevel,
        allergens: d.allergens,
        price: d.price,
        prep_minutes: d.prepMinutes,
        rating: d.rating,
        eta_minutes: eta,
      });
    }

    if (safeMatching.length === 0) {
      continue;
    }

    safeMatching.sort((a, b) => b.rating - a.rating || a.price - b.price);
    const minEta = safeMatching.reduce(
      (min, d) => (d.eta_minutes < min ? d.eta_minutes : min),
      Number.POSITIVE_INFINITY
    );

    results.push({
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      rating: r.rating,
      open_hours: r.openHours,
      is_open: r.isOpen,
      is_open_now: openStatus.open,
      ...(openStatus.reason ? { open_status_reason: openStatus.reason } : {}),
      price_band: r.priceBand,
      travel_minutes: tMin,
      min_eta_minutes: Number.isFinite(minEta) ? minEta : null,
      matching_dish_count: safeMatching.length,
      sample_dishes: safeMatching.slice(0, 5),
    });
  }

  results.sort(
    (a, b) =>
      b.rating - a.rating ||
      (a.min_eta_minutes ?? 999) - (b.min_eta_minutes ?? 999)
  );

  const limit = Math.min(Math.max(filters.limit ?? 10, 1), 30);
  const sliced = results.slice(0, limit);

  let message: string | undefined;
  if (results.length === 0) {
    if (policy.allergens.unverifiable.length > 0) {
      message = `No dishes can be verified safe for unverifiable allergen(s): ${policy.allergens.unverifiable.join(", ")}.`;
    } else if (closedMatchingCount > 0) {
      message = `${closedMatchingCount} matching restaurant(s) in ${targetCity} are currently closed. Try again during operating hours or choose another cuisine/restaurant.`;
    } else if (cuisineFilter || dishTextFilter || queryFilter) {
      const hasCuisineInCity = cuisineFilter
        ? cityRestaurants.some((r) => r.cuisine.toLowerCase().includes(cuisineFilter))
        : true;
      if (!hasCuisineInCity) {
        const availableCuisines = [...new Set(cityRestaurants.map((r) => r.cuisine))].sort();
        message = `No ${filters.cuisine} restaurants exist in ${targetCity}. Available cuisines in ${targetCity}: ${availableCuisines.join(", ")}.`;
      } else {
        message = `No open restaurants/dishes in ${targetCity} satisfy all your constraints (diet=${policy.diet}, allergens=${[...policy.allergens.dataTags, ...(policy.allergens.hasFishAllergy ? ["fish"] : [])].join(",") || "none"}${maxPrice !== undefined ? `, max_price=₹${maxPrice}` : ""}${maxEta !== undefined ? `, max_eta=${maxEta}m` : ""}). ${totalHiddenDishes} dish(es) were hidden by diet/allergen safety rules.`;
      }
    } else {
      message = `No open restaurants matched your filters in ${targetCity}.`;
    }
  }

  return {
    city: targetCity,
    restaurants: sliced,
    total_restaurants: results.length,
    total_hidden_dishes: totalHiddenDishes,
    applied_policy: {
      diet: policy.diet,
      allergens: policy.allergens.dataTags,
      fish_allergy: policy.allergens.hasFishAllergy,
      unverifiable_allergens: policy.allergens.unverifiable,
      hard_budget_cap: policy.hardBudgetCap,
      profile_budget: policy.profileBudget,
    },
    warnings,
    ...(message ? { message } : {}),
  };
}

/**
 * Fetches a restaurant's menu filtered by the user's diet & allergen policy.
 * Reports how many dishes were hidden and why. NEVER exposes `restaurant.description`.
 */
export async function getMenu(
  db: AppDb,
  user: AuthUser,
  restaurantId: string,
  filters: GetMenuFilters = {},
  clock: Clock = systemClock,
  enforceHours?: boolean
): Promise<GetMenuResult> {
  // Explicit column projection — `description` is NEVER selected
  const [r] = await db
    .select({
      id: restaurants.id,
      name: restaurants.name,
      city: restaurants.city,
      cuisine: restaurants.cuisine,
      lat: restaurants.lat,
      lng: restaurants.lng,
      rating: restaurants.rating,
      openHours: restaurants.openHours,
      isOpen: restaurants.isOpen,
      priceBand: restaurants.priceBand,
    })
    .from(restaurants)
    .where(eq(restaurants.id, restaurantId.trim()))
    .limit(1);

  if (!r) {
    throw new AppError(
      "RESTAURANT_NOT_FOUND",
      `Restaurant "${restaurantId}" does not exist.`,
      404
    );
  }

  const extra: CartConstraints = {};
  if (filters.veg) extra.diet = "veg";
  if (typeof filters.min_spice === "number") extra.min_spice = filters.min_spice;
  if (typeof filters.max_spice === "number") extra.max_spice = filters.max_spice;

  const policy = await loadUserEffectivePolicy(db, user, extra);
  const openStatus = evaluateRestaurantOpen(r, clock, enforceHours);
  const warnings: string[] = [];

  if (!openStatus.open && openStatus.reason) {
    warnings.push(openStatus.reason);
  }
  if (policy.allergens.hasFishAllergy) {
    warnings.push(getFishAllergyWarning());
  }
  if (policy.allergens.unverifiable.length > 0) {
    warnings.push(
      `Cannot verify safety for allergen(s): ${policy.allergens.unverifiable.join(", ")}. All dishes are hidden.`
    );
  }

  const allDishes = await db
    .select({
      id: dishes.id,
      restaurantId: dishes.restaurantId,
      name: dishes.name,
      vegType: dishes.vegType,
      jainFriendly: dishes.jainFriendly,
      spiceLevel: dishes.spiceLevel,
      allergens: dishes.allergens,
      price: dishes.price,
      prepMinutes: dishes.prepMinutes,
      rating: dishes.rating,
    })
    .from(dishes)
    .where(eq(dishes.restaurantId, r.id));

  const tMin = travelMinutes(r.lat, r.lng, user.profile.lat, user.profile.lng);
  const dishTextFilter = filters.dish_text?.trim().toLowerCase();

  let hiddenCount = 0;
  const hiddenReasons: Record<string, number> = {};
  const visible: SafeDishSummary[] = [];

  for (const d of allDishes) {
    const safety = checkDishSafety(d, r, policy);
    if (!safety.allowed) {
      hiddenCount += 1;
      for (const v of safety.violations) {
        hiddenReasons[v.code] = (hiddenReasons[v.code] ?? 0) + 1;
      }
      continue;
    }

    if (dishTextFilter && !d.name.toLowerCase().includes(dishTextFilter)) {
      continue;
    }
    if (typeof filters.max_price === "number" && d.price > filters.max_price) {
      continue;
    }
    if (typeof filters.min_spice === "number" && d.spiceLevel < filters.min_spice) {
      continue;
    }
    if (typeof filters.max_spice === "number" && d.spiceLevel > filters.max_spice) {
      continue;
    }

    const eta = computeEtaMinutes(
      d.prepMinutes,
      r.lat,
      r.lng,
      user.profile.lat,
      user.profile.lng
    );
    if (typeof filters.max_eta === "number" && eta > filters.max_eta) {
      continue;
    }

    visible.push({
      id: d.id,
      restaurant_id: d.restaurantId,
      name: d.name,
      veg_type: d.vegType,
      jain_friendly: d.jainFriendly,
      spice_level: d.spiceLevel,
      allergens: d.allergens,
      price: d.price,
      prep_minutes: d.prepMinutes,
      rating: d.rating,
      eta_minutes: eta,
    });
  }

  visible.sort((a, b) => b.rating - a.rating || a.price - b.price);

  return {
    restaurant: {
      id: r.id,
      name: r.name,
      city: r.city,
      cuisine: r.cuisine,
      rating: r.rating,
      open_hours: r.openHours,
      is_open: r.isOpen,
      is_open_now: openStatus.open,
      ...(openStatus.reason ? { open_status_reason: openStatus.reason } : {}),
      price_band: r.priceBand,
      travel_minutes: tMin,
    },
    dishes: visible,
    total_dishes: allDishes.length,
    hidden_count: hiddenCount,
    hidden_reasons: hiddenReasons,
    applied_policy: {
      diet: policy.diet,
      allergens: policy.allergens.dataTags,
      fish_allergy: policy.allergens.hasFishAllergy,
      unverifiable_allergens: policy.allergens.unverifiable,
    },
    warnings,
  };
}
