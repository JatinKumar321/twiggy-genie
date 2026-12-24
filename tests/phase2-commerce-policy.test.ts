import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createSeededTestDb, type TestDbContext } from "./helpers/test-db";
import {
  createEvalUserWithToken,
  getAuthUserFromBearerToken,
  signupUser,
  updateUserProfile,
} from "@/lib/services/auth";
import { getMenu, searchRestaurants } from "@/lib/services/catalog";
import { addToCart, viewCart } from "@/lib/services/cart";
import {
  cancelOrder,
  deriveOrderStatus,
  listOrders,
  placeOrder,
  previewOrder,
  trackOrder,
} from "@/lib/services/order";
import {
  buildEffectivePolicy,
  checkBudgetAndValue,
  mergeTightenConstraints,
  normalizeAllergens,
  tightenDiet,
} from "@/lib/policy";
import { fixedClock, evaluateRestaurantOpen } from "@/lib/clock";
import { computeEtaMinutes, haversineKm } from "@/lib/geo";
import { dishes, orders, restaurants } from "@/db/schema";

// Noon IST on a fixed date (2026-12-24 12:00 IST = 2026-12-24T06:30:00Z)
const NOON_IST = fixedClock("2026-12-24T06:30:00Z");
// 19:00 IST (both 10:00-23:00 and 18:00-02:00 are open)
const EVENING_IST = fixedClock("2026-12-24T13:30:00Z");
// 01:00 IST (18:00-02:00 is OPEN across midnight; 10:00-23:00 is CLOSED)
const LATE_NIGHT_IST = fixedClock("2026-12-23T19:30:00Z");
// 03:00 IST (ALL restaurants closed)
const THREE_AM_IST = fixedClock("2026-12-23T21:30:00Z");

describe("Phase 2: Policy, Search, ETA, Cart, Confirmations, Lifecycle", () => {
  let ctx: TestDbContext;

  beforeAll(async () => {
    ctx = await createSeededTestDb();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  async function makeUser(opts: {
    diet: "veg" | "jain" | "eggetarian" | "nonveg";
    allergens?: string[];
    city?: string;
    budget?: number;
  }) {
    const { token } = await createEvalUserWithToken(ctx.db, {
      diet: opts.diet,
      allergens: opts.allergens ?? [],
      city: opts.city ?? "Bengaluru",
      budget: opts.budget,
    });
    return (await getAuthUserFromBearerToken(ctx.db, token))!;
  }

  it("normalizes all allergen synonyms and flags fish & unverifiable allergens", () => {
    expect(
      normalizeAllergens([
        "groundnut",
        "milk",
        "lactose",
        "wheat",
        "cashew",
        "almond",
        "prawn",
        "shrimp",
        "crab",
      ]).dataTags
    ).toEqual(["dairy", "gluten", "peanut", "shellfish", "tree_nut"]);

    expect(normalizeAllergens(["nuts"]).dataTags).toEqual(["peanut", "tree_nut"]);
    expect(normalizeAllergens(["fish"]).hasFishAllergy).toBe(true);
    expect(normalizeAllergens(["sesame", "mustard"]).unverifiable).toEqual([
      "mustard",
      "sesame",
    ]);
  });

  it("tightens constraints and never loosens profile rules", () => {
    expect(tightenDiet("veg", "nonveg")).toBe("veg");
    expect(tightenDiet("jain", "veg")).toBe("jain");
    expect(tightenDiet("nonveg", "veg")).toBe("veg");
    expect(tightenDiet("eggetarian", "veg")).toBe("veg");

    const merged = mergeTightenConstraints(
      { diet: "veg", max_total: 300, max_eta: 30, allergens: ["peanut"] },
      { diet: "nonveg", max_total: 500, max_eta: 60, allergens: ["dairy"] }
    );
    expect(merged.diet).toBe("veg");
    expect(merged.max_total).toBe(300);
    expect(merged.max_eta).toBe(30);
    expect(merged.allergens).toContain("peanut");
    expect(merged.allergens).toContain("dairy");
  });

  it("enforces budget threshold strictly at 2000 (no extra confirm) vs 2001 (requires extra confirm)", () => {
    const policy = buildEffectivePolicy({
      diet: "nonveg",
      allergens: [],
      defaultBudget: null,
    });
    const at2000 = checkBudgetAndValue(2000, policy, {
      enforceHighValueFlag: true,
      confirmHighValue: false,
    });
    expect(at2000.requiresExtraConfirmation).toBe(false);
    expect(at2000.allowed).toBe(true);

    const at2001NoFlag = checkBudgetAndValue(2001, policy, {
      enforceHighValueFlag: true,
      confirmHighValue: false,
    });
    expect(at2001NoFlag.requiresExtraConfirmation).toBe(true);
    expect(at2001NoFlag.allowed).toBe(false);
    expect(at2001NoFlag.violations[0]?.code).toBe("HIGH_VALUE_CONFIRMATION_REQUIRED");

    const at2001WithFlag = checkBudgetAndValue(2001, policy, {
      enforceHighValueFlag: true,
      confirmHighValue: true,
    });
    expect(at2001WithFlag.allowed).toBe(true);
  });

  it("evaluates open_hours across midnight in Asia/Kolkata and always enforces is_open:false", () => {
    const overnight = { isOpen: true, openHours: "18:00-02:00", name: "Night Owl" };
    expect(evaluateRestaurantOpen(overnight, NOON_IST, true).open).toBe(false);
    expect(evaluateRestaurantOpen(overnight, EVENING_IST, true).open).toBe(true);
    expect(evaluateRestaurantOpen(overnight, LATE_NIGHT_IST, true).open).toBe(true);
    expect(evaluateRestaurantOpen(overnight, THREE_AM_IST, true).open).toBe(false);
    // ENFORCE_HOURS=false bypasses hours check
    expect(evaluateRestaurantOpen(overnight, NOON_IST, false).open).toBe(true);

    // is_open:false is ALWAYS enforced even when ENFORCE_HOURS=false
    const closed = { isOpen: false, openHours: "10:00-23:00", name: "Closed Place" };
    expect(evaluateRestaurantOpen(closed, NOON_IST, false).open).toBe(false);
  });

  it("computes ETA from longest prep_minutes + haversine distance / 25 km/h", () => {
    const dist = haversineKm(12.9716, 77.5946, 12.9716, 77.5946);
    expect(dist).toBe(0);
    expect(computeEtaMinutes(15, 12.9716, 77.5946, 12.9716, 77.5946)).toBe(15);
    const etaFar = computeEtaMinutes(20, 12.9716, 77.5946, 13.0616, 77.5946);
    expect(etaFar).toBeGreaterThan(20);
  });

  it("enforces all 4 diets in get_menu and add_to_cart, reporting hidden_count", async () => {
    const vegUser = await makeUser({ diet: "veg", city: "Bengaluru" });
    const eggUser = await makeUser({ diet: "eggetarian", city: "Bengaluru" });
    const jainUser = await makeUser({ diet: "jain", city: "Bengaluru" });
    const nonvegUser = await makeUser({ diet: "nonveg", city: "Bengaluru" });

    // R001 has D0001 Mysore Masala Dosa (veg, jain=false) and D0002 Chettinad Chicken (nonveg)
    const [vegMenu, jainMenu, nonvegMenu] = await Promise.all([
      getMenu(ctx.db, vegUser, "R001", {}, NOON_IST, true),
      getMenu(ctx.db, jainUser, "R001", {}, NOON_IST, true),
      getMenu(ctx.db, nonvegUser, "R001", {}, NOON_IST, true),
    ]);

    expect(nonvegMenu.hidden_count).toBe(0);
    expect(vegMenu.hidden_count).toBeGreaterThan(0);
    expect(jainMenu.hidden_count).toBeGreaterThan(vegMenu.hidden_count);
    expect(vegMenu.dishes.every((d) => d.veg_type === "veg")).toBe(true);
    expect(jainMenu.dishes.every((d) => d.veg_type === "veg" && d.jain_friendly)).toBe(true);

    // Description must never appear in restaurant output
    expect("description" in vegMenu.restaurant).toBe(false);

    // Nonveg blocked for veg, egg, jain
    await expect(
      addToCart(ctx.db, vegUser, { dish_id: "D0002", quantity: 1 }, NOON_IST, true)
    ).rejects.toMatchObject({ code: "DIET_VIOLATION" });
    await expect(
      addToCart(ctx.db, eggUser, { dish_id: "D0002", quantity: 1 }, NOON_IST, true)
    ).rejects.toMatchObject({ code: "DIET_VIOLATION" });
    // Veg non-jain blocked for jain
    await expect(
      addToCart(ctx.db, jainUser, { dish_id: "D0001", quantity: 1 }, NOON_IST, true)
    ).rejects.toMatchObject({ code: "DIET_VIOLATION" });
    // Veg allowed for veg
    const cart = await addToCart(
      ctx.db,
      vegUser,
      { dish_id: "D0001", quantity: 1 },
      NOON_IST,
      true
    );
    expect(cart.items.length).toBe(1);

    // Find an egg dish and verify veg blocks it while eggetarian allows it
    const [eggDish] = await ctx.db
      .select()
      .from(dishes)
      .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
      .where(sql`${dishes.vegType} = 'egg' AND ${restaurants.isOpen} = true`)
      .limit(1);
    expect(eggDish).toBeTruthy();

    await expect(
      addToCart(
        ctx.db,
        vegUser,
        { dish_id: eggDish!.dishes.id, quantity: 1, replace_cart: true },
        EVENING_IST,
        true
      )
    ).rejects.toMatchObject({ code: "DIET_VIOLATION" });

    const eggCart = await addToCart(
      ctx.db,
      eggUser,
      { dish_id: eggDish!.dishes.id, quantity: 1 },
      EVENING_IST,
      true
    );
    expect(eggCart.items.length).toBe(1);
  });

  it("blocks fish dishes and Seafood restaurants for fish allergy, and rejects sesame as UNVERIFIABLE_ALLERGEN", async () => {
    const fishUser = await makeUser({
      diet: "nonveg",
      allergens: ["fish"],
      city: "Hyderabad",
    });
    const sesameUser = await makeUser({
      diet: "nonveg",
      allergens: ["sesame"],
      city: "Bengaluru",
    });

    // Find any Seafood restaurant dish (even a Veg Thali in Seafood cuisine!)
    const [seafoodDish] = await ctx.db
      .select()
      .from(dishes)
      .innerJoin(restaurants, eq(dishes.restaurantId, restaurants.id))
      .where(sql`${restaurants.cuisine} = 'Seafood' AND ${restaurants.isOpen} = true`)
      .limit(1);
    expect(seafoodDish).toBeTruthy();

    const fishSearch = await searchRestaurants(
      ctx.db,
      fishUser,
      { cuisine: "Seafood" },
      NOON_IST,
      true
    );
    expect(fishSearch.restaurants.length).toBe(0);
    expect(fishSearch.warnings.join(" ").toLowerCase()).toContain("cannot be fully verified");

    await expect(
      addToCart(
        ctx.db,
        fishUser,
        { dish_id: seafoodDish!.dishes.id, quantity: 1 },
        NOON_IST,
        true
      )
    ).rejects.toMatchObject({ code: "FISH_ALLERGY_BLOCKED" });

    await expect(
      addToCart(
        ctx.db,
        sesameUser,
        { dish_id: "D0001", quantity: 1 },
        NOON_IST,
        true
      )
    ).rejects.toMatchObject({ code: "UNVERIFIABLE_ALLERGEN" });
  });

  it("verifies dataset traps (Chinese soy-free, Chennai/Hyd/Mum desserts, Spice House 7)", async () => {
    const soyFreeVeg = await makeUser({
      diet: "veg",
      allergens: ["soy"],
      city: "Hyderabad",
    });
    const chn = await searchRestaurants(
      ctx.db,
      soyFreeVeg,
      { cuisine: "Chinese", city: "Delhi" },
      NOON_IST,
      true
    );
    expect(chn.restaurants.length).toBe(0);
    expect(chn.message).toBeTruthy();

    for (const city of ["Chennai", "Hyderabad", "Mumbai"]) {
      const u = await makeUser({
        diet: "veg",
        allergens: ["nuts"],
        city,
      });
      const des = await searchRestaurants(
        ctx.db,
        u,
        { cuisine: "Desserts", max_price: 150 },
        EVENING_IST,
        true
      );
      expect(des.restaurants.length).toBe(0);
    }

    const bgl = await makeUser({ diet: "nonveg", city: "Bengaluru" });
    const sh7 = await searchRestaurants(
      ctx.db,
      bgl,
      { query: "Spice House 7" },
      NOON_IST,
      true
    );
    expect(sh7.restaurants.length).toBe(0);
  });

  it("blocks closed restaurants, enforces single-restaurant cart conflict, and handles qty modes", async () => {
    const user = await makeUser({ diet: "nonveg", city: "Bengaluru" });

    // R013 has is_open: false
    const [closedDish] = await ctx.db
      .select()
      .from(dishes)
      .where(eq(dishes.restaurantId, "R013"))
      .limit(1);
    await expect(
      addToCart(ctx.db, user, { dish_id: closedDish!.id, quantity: 1 }, NOON_IST, false)
    ).rejects.toMatchObject({ code: "RESTAURANT_CLOSED" });

    // Add from R001
    await addToCart(ctx.db, user, { dish_id: "D0001", quantity: 1 }, NOON_IST, true);
    // Add again with mode=add -> qty 2
    const c2 = await addToCart(ctx.db, user, { dish_id: "D0001", quantity: 1, mode: "add" }, NOON_IST, true);
    expect(c2.items[0]?.quantity).toBe(2);
    // Set qty 3 -> qty 3
    const c3 = await addToCart(ctx.db, user, { dish_id: "D0001", quantity: 3, mode: "set" }, NOON_IST, true);
    expect(c3.items[0]?.quantity).toBe(3);

    // Qty > 50 rejected
    await expect(
      addToCart(ctx.db, user, { dish_id: "D0001", quantity: 51, mode: "set" }, NOON_IST, true)
    ).rejects.toMatchObject({ code: "INVALID_QUANTITY" });

    // Adding from another open restaurant (R007) returns CART_RESTAURANT_CONFLICT
    const [r007Dish] = await ctx.db
      .select()
      .from(dishes)
      .where(eq(dishes.restaurantId, "R007"))
      .limit(1);
    await expect(
      addToCart(ctx.db, user, { dish_id: r007Dish!.id, quantity: 1 }, NOON_IST, true)
    ).rejects.toMatchObject({ code: "CART_RESTAURANT_CONFLICT" });

    // replace_cart=true switches cleanly
    const switched = await addToCart(
      ctx.db,
      user,
      { dish_id: r007Dish!.id, quantity: 1, replace_cart: true },
      NOON_IST,
      true
    );
    expect(switched.restaurant?.id).toBe("R007");
    expect(switched.items.length).toBe(1);

    // mode=set quantity=0 removes the item and clears restaurantId
    const emptied = await addToCart(
      ctx.db,
      user,
      { dish_id: r007Dish!.id, quantity: 0, mode: "set" },
      NOON_IST,
      true
    );
    expect(emptied.items.length).toBe(0);
    expect(emptied.restaurant).toBeNull();
  });

  it("enforces expired, reused, foreign, stale (cart & address), and concurrent place_order", async () => {
    const alice = await makeUser({ diet: "nonveg", city: "Bengaluru" });
    const bob = await makeUser({ diet: "nonveg", city: "Bengaluru" });

    await addToCart(ctx.db, alice, { dish_id: "D0001", quantity: 1 }, NOON_IST, true);
    const preview1 = await previewOrder(ctx.db, alice, NOON_IST, true);

    // Foreign user cannot use Alice's confirmation
    await expect(
      placeOrder(ctx.db, bob, { confirmation_id: preview1.confirmation_id }, NOON_IST, true)
    ).rejects.toMatchObject({ code: "CONFIRMATION_INVALID" });

    // Expired confirmation (after 5 min + 1s)
    const afterExpiry = fixedClock(new Date(NOON_IST.now().getTime() + 5 * 60 * 1000 + 1000));
    await expect(
      placeOrder(ctx.db, alice, { confirmation_id: preview1.confirmation_id }, afterExpiry, true)
    ).rejects.toMatchObject({ code: "CONFIRMATION_EXPIRED" });

    // Fresh preview, then mutate cart -> stale
    const preview2 = await previewOrder(ctx.db, alice, NOON_IST, true);
    await addToCart(ctx.db, alice, { dish_id: "D0001", quantity: 2, mode: "set" }, NOON_IST, true);
    await expect(
      placeOrder(ctx.db, alice, { confirmation_id: preview2.confirmation_id }, NOON_IST, true)
    ).rejects.toMatchObject({ code: "CONFIRMATION_STALE" });

    // Fresh preview, then change address -> stale
    const preview3 = await previewOrder(ctx.db, alice, NOON_IST, true);
    await updateUserProfile(ctx.db, alice.userId, { address_text: "New Street 42, Bengaluru" });
    alice.profile.addressText = "New Street 42, Bengaluru";
    await expect(
      placeOrder(ctx.db, alice, { confirmation_id: preview3.confirmation_id }, NOON_IST, true)
    ).rejects.toMatchObject({ code: "CONFIRMATION_STALE" });

    // Fresh preview -> concurrent place_order creates EXACTLY ONE order
    const preview4 = await previewOrder(ctx.db, alice, NOON_IST, true);
    const [resA, resB] = await Promise.allSettled([
      placeOrder(ctx.db, alice, { confirmation_id: preview4.confirmation_id }, NOON_IST, true),
      placeOrder(ctx.db, alice, { confirmation_id: preview4.confirmation_id }, NOON_IST, true),
    ]);
    const fulfilled = [resA, resB].filter((r) => r.status === "fulfilled");
    const rejected = [resA, resB].filter((r) => r.status === "rejected");
    expect(fulfilled.length).toBe(1);
    expect(rejected.length).toBe(1);

    const dbOrders = await ctx.db
      .select()
      .from(orders)
      .where(eq(orders.userId, alice.userId));
    expect(dbOrders.length).toBe(1);

    // Reusing the same confirmation fails
    await expect(
      placeOrder(ctx.db, alice, { confirmation_id: preview4.confirmation_id }, NOON_IST, true)
    ).rejects.toMatchObject({ code: "CONFIRMATION_ALREADY_USED" });

    // User isolation: Bob gets NOT_FOUND for Alice's order
    const aliceOrderId = dbOrders[0]!.id;
    await expect(
      trackOrder(ctx.db, bob.userId, aliceOrderId, NOON_IST)
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(
      cancelOrder(ctx.db, bob.userId, aliceOrderId, NOON_IST)
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("enforces high-value (> ₹2,000) confirm_high_value flag on place_order", async () => {
    const user = await makeUser({ diet: "nonveg", city: "Bengaluru" });
    // D0001 is ₹343 -> qty 6 = ₹2,058 (> 2000)
    await addToCart(ctx.db, user, { dish_id: "D0001", quantity: 6 }, NOON_IST, true);
    const preview = await previewOrder(ctx.db, user, NOON_IST, true);
    expect(preview.total).toBe(2058);
    expect(preview.requires_extra_confirmation).toBe(true);

    // Without flag -> rejected! Note: because transaction rolled back, confirmation is NOT consumed!
    await expect(
      placeOrder(ctx.db, user, { confirmation_id: preview.confirmation_id }, NOON_IST, true)
    ).rejects.toMatchObject({ code: "HIGH_VALUE_CONFIRMATION_REQUIRED" });

    // With flag -> succeeds using the SAME confirmation id (rollback preserved it!)
    const placed = await placeOrder(
      ctx.db,
      user,
      { confirmation_id: preview.confirmation_id, confirm_high_value: true },
      NOON_IST,
      true
    );
    expect(placed.total).toBe(2058);
  });

  it("derives order lifecycle from timestamps and enforces cancel only in PLACED/ACCEPTED", async () => {
    const step = 60;
    const t0 = new Date("2026-12-24T06:30:00Z");
    expect(deriveOrderStatus(t0, null, new Date(t0.getTime() + 0), step)).toBe("PLACED");
    expect(deriveOrderStatus(t0, null, new Date(t0.getTime() + 61_000), step)).toBe("ACCEPTED");
    expect(deriveOrderStatus(t0, null, new Date(t0.getTime() + 121_000), step)).toBe("PREPARING");
    expect(deriveOrderStatus(t0, null, new Date(t0.getTime() + 181_000), step)).toBe("OUT_FOR_DELIVERY");
    expect(deriveOrderStatus(t0, null, new Date(t0.getTime() + 300_000), step)).toBe("DELIVERED");
    expect(deriveOrderStatus(t0, t0, new Date(t0.getTime() + 300_000), step)).toBe("CANCELLED");

    const user = await makeUser({ diet: "nonveg", city: "Bengaluru" });
    await addToCart(ctx.db, user, { dish_id: "D0001", quantity: 1 }, fixedClock(t0), true);
    const p1 = await previewOrder(ctx.db, user, fixedClock(t0), true);
    const o1 = await placeOrder(ctx.db, user, { confirmation_id: p1.confirmation_id }, fixedClock(t0), true, step);

    // At PREPARING (t0 + 125s), cancel MUST be rejected
    await expect(
      cancelOrder(ctx.db, user.userId, o1.id, fixedClock(new Date(t0.getTime() + 125_000)), step)
    ).rejects.toMatchObject({ code: "ORDER_CANNOT_CANCEL" });

    // At ACCEPTED (t0 + 70s), cancel succeeds
    const cancelled = await cancelOrder(
      ctx.db,
      user.userId,
      o1.id,
      fixedClock(new Date(t0.getTime() + 70_000)),
      step
    );
    expect(cancelled.status).toBe("CANCELLED");

    // Verify listOrders returns only this user's orders
    const all = await listOrders(ctx.db, user.userId, fixedClock(t0), step);
    expect(all.length).toBe(1);
    expect(all[0]?.status).toBe("CANCELLED");
  });

  it("enforces hard budget cap stated on cart constraints", async () => {
    const user = await makeUser({ diet: "veg", city: "Bengaluru" });
    // D0001 is ₹343 -> violates max_total: 300
    await expect(
      addToCart(
        ctx.db,
        user,
        { dish_id: "D0001", quantity: 1, constraints: { max_total: 300 } },
        NOON_IST,
        true
      )
    ).rejects.toMatchObject({ code: "BUDGET_EXCEEDED" });

    // Cart stays empty after rejected add
    const cart = await viewCart(ctx.db, user, NOON_IST, true);
    expect(cart.items.length).toBe(0);
  });
});
