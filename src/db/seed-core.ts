import fs from "fs";
import path from "path";
import type { AppDb } from "./index";
import { restaurants, dishes, type VegType } from "./schema";

export interface RawRestaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

export interface RawDish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: VegType;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

export function loadDatasetFiles(dataDir?: string): {
  restaurants: RawRestaurant[];
  dishes: RawDish[];
} {
  const baseDir = dataDir ?? path.join(process.cwd(), "data", "twiggy_genie_v1");
  const rRaw = JSON.parse(
    fs.readFileSync(path.join(baseDir, "restaurants.json"), "utf8")
  ) as RawRestaurant[];
  const dRaw = JSON.parse(
    fs.readFileSync(path.join(baseDir, "dishes.json"), "utf8")
  ) as RawDish[];
  return { restaurants: rRaw, dishes: dRaw };
}

/**
 * Idempotently seeds all restaurants and dishes preserving dataset IDs (R001, D0001).
 */
export async function seedCatalogue(
  db: AppDb,
  dataDir?: string
): Promise<{ restaurantCount: number; dishCount: number }> {
  const { restaurants: rRaw, dishes: dRaw } = loadDatasetFiles(dataDir);

  for (const r of rRaw) {
    await db
      .insert(restaurants)
      .values({
        id: r.id,
        name: r.name,
        city: r.city,
        cuisine: r.cuisine,
        description: r.description,
        lat: r.lat,
        lng: r.lng,
        rating: r.rating,
        openHours: r.open_hours,
        isOpen: r.is_open,
        priceBand: r.price_band,
      })
      .onConflictDoUpdate({
        target: restaurants.id,
        set: {
          name: r.name,
          city: r.city,
          cuisine: r.cuisine,
          description: r.description,
          lat: r.lat,
          lng: r.lng,
          rating: r.rating,
          openHours: r.open_hours,
          isOpen: r.is_open,
          priceBand: r.price_band,
        },
      });
  }

  // Batch dish inserts in chunks of 250 for fast remote Neon seeding
  const chunkSize = 250;
  for (let i = 0; i < dRaw.length; i += chunkSize) {
    const chunk = dRaw.slice(i, i + chunkSize).map((d) => ({
      id: d.id,
      restaurantId: d.restaurant_id,
      name: d.name,
      vegType: d.veg_type,
      jainFriendly: d.jain_friendly,
      spiceLevel: d.spice_level,
      allergens: d.allergens,
      price: d.price,
      prepMinutes: d.prep_minutes,
      rating: d.rating,
    }));

    await db.insert(dishes).values(chunk).onConflictDoNothing({ target: dishes.id });
  }

  return { restaurantCount: rRaw.length, dishCount: dRaw.length };
}
