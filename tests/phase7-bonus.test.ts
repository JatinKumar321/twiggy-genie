import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createSeededTestDb, type TestDbContext } from "./helpers/test-db";
import { createEvalUserWithToken, getAuthUserFromBearerToken } from "@/lib/services/auth";
import { addToCart } from "@/lib/services/cart";
import { placeOrder, previewOrder } from "@/lib/services/order";
import { getUserPreferenceMemory } from "@/lib/services/memory";
import { getMealSlotIst } from "@/lib/services/context-suggestions";
import {
  addGroupOrderItem,
  createGroupOrder,
  getGroupOrderByCode,
  importGroupOrderToHostCart,
} from "@/lib/services/group-order";
import { fixedClock } from "@/lib/clock";

const NOON_IST = fixedClock("2026-12-24T06:30:00Z");

describe("Phase 7: G2 Preference Memory, Context Slots, Group Orders", () => {
  let ctx: TestDbContext;

  beforeAll(async () => {
    ctx = await createSeededTestDb();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("builds G2 preference memory strictly from the user's own non-cancelled orders", async () => {
    const aliceTok = await createEvalUserWithToken(ctx.db, {
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
    });
    const bobTok = await createEvalUserWithToken(ctx.db, {
      diet: "nonveg",
      allergens: [],
      city: "Bengaluru",
    });
    const alice = (await getAuthUserFromBearerToken(ctx.db, aliceTok.token))!;
    const bob = (await getAuthUserFromBearerToken(ctx.db, bobTok.token))!;

    // Place 1 order for Alice (D0001 x2)
    await addToCart(ctx.db, alice, { dish_id: "D0001", quantity: 2 }, NOON_IST, true);
    const p = await previewOrder(ctx.db, alice, NOON_IST, true);
    await placeOrder(ctx.db, alice, { confirmation_id: p.confirmation_id }, NOON_IST, true);

    const aliceMem = await getUserPreferenceMemory(ctx.db, alice.userId);
    expect(aliceMem.total_orders).toBe(1);
    expect(aliceMem.favorite_restaurants[0]?.restaurant_id).toBe("R001");
    expect(aliceMem.favorite_dishes[0]?.dish_id).toBe("D0001");
    expect(aliceMem.favorite_dishes[0]?.times_ordered).toBe(2);

    // Bob must NOT see Alice's preference memory
    const bobMem = await getUserPreferenceMemory(ctx.db, bob.userId);
    expect(bobMem.total_orders).toBe(0);
    expect(bobMem.last_order).toBeNull();
  });

  it("maps Asia/Kolkata hours accurately to meal slots", () => {
    expect(getMealSlotIst(new Date("2026-12-24T03:00:00Z"))).toBe("breakfast"); // 08:30 IST
    expect(getMealSlotIst(new Date("2026-12-24T07:30:00Z"))).toBe("lunch"); // 13:00 IST
    expect(getMealSlotIst(new Date("2026-12-24T12:00:00Z"))).toBe("snacks"); // 17:30 IST
    expect(getMealSlotIst(new Date("2026-12-24T15:00:00Z"))).toBe("dinner"); // 20:30 IST
    expect(getMealSlotIst(new Date("2026-12-24T18:30:00Z"))).toBe("late_night"); // 00:00 IST
  });

  it("creates a shared group order, splits totals per friend, and enforces host guardrails on import", async () => {
    const hostTok = await createEvalUserWithToken(ctx.db, {
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
    });
    const host = (await getAuthUserFromBearerToken(ctx.db, hostTok.token))!;

    const group = await createGroupOrder(
      ctx.db,
      host,
      { restaurant_id: "R001", title: "Team Lunch" },
      NOON_IST,
      true
    );
    expect(group.code).toMatch(/^grp_/);
    expect(group.status).toBe("OPEN");

    // Friend 1 adds veg D0001 (₹343)
    await addGroupOrderItem(
      ctx.db,
      group.code,
      { participant_name: "Priya", dish_id: "D0001", quantity: 1 },
      NOON_IST,
      true
    );
    // Friend 2 adds non-veg D0002 (₹286)
    await addGroupOrderItem(
      ctx.db,
      group.code,
      { participant_name: "Rohan", dish_id: "D0002", quantity: 2 },
      NOON_IST,
      true
    );

    const view = await getGroupOrderByCode(ctx.db, group.code, NOON_IST, true);
    expect(view.per_person_totals.Priya).toBe(343);
    expect(view.per_person_totals.Rohan).toBe(572);
    expect(view.total).toBe(915);

    // Host (veg!) imports -> D0001 imported, D0002 BLOCKED & reported in skipped!
    const imported = await importGroupOrderToHostCart(
      ctx.db,
      host,
      group.code,
      { replace_cart: true },
      NOON_IST,
      true
    );
    expect(imported.cart.items.length).toBe(1);
    expect(imported.cart.items[0]?.dish_id).toBe("D0001");
    expect(imported.skipped.length).toBe(1);
    expect(imported.skipped[0]?.dish_id).toBe("D0002");
    expect(imported.group_order.status).toBe("IMPORTED");

    // Adding after import must fail
    await expect(
      addGroupOrderItem(
        ctx.db,
        group.code,
        { participant_name: "LateFriend", dish_id: "D0001", quantity: 1 },
        NOON_IST,
        true
      )
    ).rejects.toMatchObject({ code: "GROUP_ORDER_CLOSED" });
  });
});
