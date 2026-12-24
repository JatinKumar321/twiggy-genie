import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createSeededTestDb, type TestDbContext } from "./helpers/test-db";
import {
  createEvalUserWithToken,
  createMcpToken,
  getAuthUserFromBearerToken,
  getAuthUserFromSessionToken,
  getCityCenter,
  loginUser,
  revokeMcpToken,
  revokeSession,
  signupUser,
  updateUserProfile,
} from "@/lib/services/auth";
import { seedCatalogue } from "@/db/seed-core";
import { dishes, restaurants, tokens } from "@/db/schema";
import { sha256Hex } from "@/lib/crypto";
import { checkRateLimit } from "@/lib/rate-limit";

describe("Phase 1: Schema, Seed, Auth, Tokens, Eval Contract", () => {
  let ctx: TestDbContext;

  beforeAll(async () => {
    ctx = await createSeededTestDb();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("seeds exact 120 restaurants and 3,000 dishes preserving IDs (R001, D0001)", async () => {
    const rCount = await ctx.db.select({ n: sql<number>`count(*)::int` }).from(restaurants);
    const dCount = await ctx.db.select({ n: sql<number>`count(*)::int` }).from(dishes);
    expect(rCount[0]?.n).toBe(120);
    expect(dCount[0]?.n).toBe(3000);

    const [r001] = await ctx.db.select().from(restaurants).where(eq(restaurants.id, "R001"));
    expect(r001?.name).toBe("Chaat Hub 1");
    const [d0001] = await ctx.db.select().from(dishes).where(eq(dishes.id, "D0001"));
    expect(d0001?.restaurantId).toBe("R001");
    expect(d0001?.name).toBe("Mysore Masala Dosa");

    // Seed must be idempotent
    await seedCatalogue(ctx.db);
    const dCountAfter = await ctx.db.select({ n: sql<number>`count(*)::int` }).from(dishes);
    expect(dCountAfter[0]?.n).toBe(3000);
  });

  it("supports signup, login, session lookup, profile update, and logout revocation", async () => {
    const { user, sessionToken } = await signupUser(ctx.db, {
      email: "alice@example.com",
      password: "StrongPassword123!",
      name: "Alice",
      city: "Bengaluru",
      diet: "veg",
      allergens: ["peanut"],
      default_budget: 350,
    });

    expect(user.email).toBe("alice@example.com");
    expect(user.profile.diet).toBe("veg");
    expect(user.profile.allergens).toEqual(["peanut"]);
    expect(user.profile.defaultBudget).toBe(350);

    // Duplicate email rejected
    await expect(
      signupUser(ctx.db, {
        email: "ALICE@example.com",
        password: "AnotherPassword123!",
        city: "Mumbai",
        diet: "nonveg",
        allergens: [],
      })
    ).rejects.toMatchObject({ code: "EMAIL_EXISTS" });

    // Wrong password rejected
    await expect(
      loginUser(ctx.db, "alice@example.com", "wrong")
    ).rejects.toMatchObject({ code: "INVALID_CREDENTIALS" });

    // Valid login & session lookup
    const logged = await loginUser(ctx.db, "alice@example.com", "StrongPassword123!");
    const fromSess = await getAuthUserFromSessionToken(ctx.db, logged.sessionToken);
    expect(fromSess?.userId).toBe(user.userId);

    // Logout revokes session
    await revokeSession(ctx.db, logged.sessionToken);
    const afterRevoke = await getAuthUserFromSessionToken(ctx.db, logged.sessionToken);
    expect(afterRevoke).toBeNull();

    // Update profile
    const updated = await updateUserProfile(ctx.db, user.userId, {
      diet: "jain",
      city: "Mumbai",
      default_budget: 500,
    });
    expect(updated.diet).toBe("jain");
    expect(updated.city).toBe("Mumbai");
    expect(updated.defaultBudget).toBe(500);

    // Original session still works
    expect((await getAuthUserFromSessionToken(ctx.db, sessionToken))?.userId).toBe(
      user.userId
    );
  });

  it("hashes MCP bearer tokens in DB and enforces revocation", async () => {
    const { user } = await signupUser(ctx.db, {
      email: "bob@example.com",
      password: "StrongPassword123!",
      city: "Delhi",
      diet: "nonveg",
      allergens: [],
    });

    const created = await createMcpToken(ctx.db, user.userId, "Cursor");
    const [stored] = await ctx.db
      .select()
      .from(tokens)
      .where(eq(tokens.id, created.id));
    expect(stored?.tokenHash).toBe(sha256Hex(created.token));
    expect(stored?.tokenHash).not.toBe(created.token);

    const authed = await getAuthUserFromBearerToken(ctx.db, created.token);
    expect(authed?.userId).toBe(user.userId);

    expect(await getAuthUserFromBearerToken(ctx.db, "twg_invalid")).toBeNull();

    // Revoke token
    expect(await revokeMcpToken(ctx.db, user.userId, created.id)).toBe(true);
    expect(await getAuthUserFromBearerToken(ctx.db, created.token)).toBeNull();
  });

  it("creates fresh eval users with city-center coordinates via eval token contract", async () => {
    const center = await getCityCenter(ctx.db, "Bengaluru");
    const eval1 = await createEvalUserWithToken(ctx.db, {
      diet: "jain",
      allergens: ["gluten"],
      city: "Bengaluru",
      budget: 500,
    });
    const eval2 = await createEvalUserWithToken(ctx.db, {
      diet: "veg",
      allergens: ["peanut"],
      city: "bengaluru",
    });

    expect(eval1.userId).not.toBe(eval2.userId);
    expect(eval1.token).not.toBe(eval2.token);

    const u1 = await getAuthUserFromBearerToken(ctx.db, eval1.token);
    expect(u1?.isEval).toBe(true);
    expect(u1?.profile.diet).toBe("jain");
    expect(u1?.profile.allergens).toEqual(["gluten"]);
    expect(u1?.profile.defaultBudget).toBe(500);
    expect(u1?.profile.lat).toBeCloseTo(center.lat, 5);
    expect(u1?.profile.lng).toBeCloseTo(center.lng, 5);

    await expect(
      createEvalUserWithToken(ctx.db, {
        diet: "veg",
        allergens: [],
        city: "Atlantis",
      })
    ).rejects.toMatchObject({ code: "INVALID_CITY" });
  });

  it("rate limits gently above configured threshold", () => {
    const key = `test-rl-${Date.now()}`;
    expect(checkRateLimit(key, 2, 60_000, 1000).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000, 1001).allowed).toBe(true);
    expect(checkRateLimit(key, 2, 60_000, 1002).allowed).toBe(false);
    // Resets after window
    expect(checkRateLimit(key, 2, 60_000, 61_001).allowed).toBe(true);
  });
});
