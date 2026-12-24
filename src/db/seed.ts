import "dotenv/config";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { closeDbPool, getDb } from "./index";
import { seedCatalogue } from "./seed-core";
import { users, profiles, carts, restaurants } from "./schema";

async function main() {
  const db = getDb();
  console.log("Seeding Twiggy Genie catalogue from data/twiggy_genie_v1/...");
  const result = await seedCatalogue(db);
  console.log(
    `Seeded ${result.restaurantCount} restaurants and ${result.dishCount} dishes.`
  );

  // Seed one documented demo user account (idempotent) for reviewers/walkthroughs
  const demoEmail = "demo@twiggy.app";
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, demoEmail))
    .limit(1);

  if (existing.length === 0) {
    const cityRows = await db
      .select({ lat: restaurants.lat, lng: restaurants.lng })
      .from(restaurants)
      .where(eq(restaurants.city, "Bengaluru"));
    const lat =
      cityRows.reduce((acc, r) => acc + r.lat, 0) / Math.max(1, cityRows.length);
    const lng =
      cityRows.reduce((acc, r) => acc + r.lng, 0) / Math.max(1, cityRows.length);

    const passwordHash = await bcrypt.hash("TwiggyDemo123!", 10);
    const [u] = await db
      .insert(users)
      .values({ email: demoEmail, passwordHash, isEval: false })
      .returning({ id: users.id });

    await db.insert(profiles).values({
      userId: u!.id,
      name: "Demo Diner",
      addressText: "100 Feet Road, Indiranagar, Bengaluru",
      city: "Bengaluru",
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      diet: "veg",
      allergens: ["peanut"],
      defaultBudget: 400,
    });

    await db.insert(carts).values({ userId: u!.id, constraints: {} });
    console.log("Seeded demo user: demo@twiggy.app / TwiggyDemo123!");
  } else {
    console.log("Demo user demo@twiggy.app already exists.");
  }

  await closeDbPool();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
