import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { createSeededTestDb, type TestDbContext } from "./helpers/test-db";
import {
  isExplicitRejection,
  isStandaloneConfirmation,
} from "@/lib/agent/confirmation";
import {
  buildLlmToolsFromMcp,
  connectGenieMcp,
} from "@/lib/agent/mcp-client";
import {
  createEvalUserWithToken,
  getAuthUserFromBearerToken,
} from "@/lib/services/auth";
import { fixedClock } from "@/lib/clock";
import { estimateLlmCostUsd } from "@/lib/llm/provider";

const NOON_IST = fixedClock("2026-12-24T06:30:00Z");

describe("Phase 4: Genie Agent Confirmation Gate & MCP Parity", () => {
  let ctx: TestDbContext;

  beforeAll(async () => {
    ctx = await createSeededTestDb();
  });

  afterAll(async () => {
    await ctx.cleanup();
  });

  it("accepts ONLY standalone affirmative messages and rejects qualified edits", () => {
    expect(isStandaloneConfirmation("yes")).toBe(true);
    expect(isStandaloneConfirmation("Yes!")).toBe(true);
    expect(isStandaloneConfirmation("confirm")).toBe(true);
    expect(isStandaloneConfirmation("haan kar do")).toBe(true);
    expect(isStandaloneConfirmation("Go ahead.")).toBe(true);

    // Must NOT treat edits or questions as confirmations
    expect(isStandaloneConfirmation("yes but make it 3")).toBe(false);
    expect(isStandaloneConfirmation("yes, swap the paneer")).toBe(false);
    expect(isStandaloneConfirmation("yes?")).toBe(false);
    expect(isStandaloneConfirmation("confirm and add gulab jamun")).toBe(false);
    expect(isStandaloneConfirmation("no")).toBe(false);
    expect(isStandaloneConfirmation("")).toBe(false);

    expect(isExplicitRejection("no")).toBe(true);
    expect(isExplicitRejection("nahi")).toBe(true);
    expect(isExplicitRejection("yes")).toBe(false);
  });

  it("structurally excludes place_order from the LLM toolset while using the exact same MCP server", async () => {
    const { token } = await createEvalUserWithToken(ctx.db, {
      diet: "veg",
      allergens: [],
      city: "Bengaluru",
    });
    const user = (await getAuthUserFromBearerToken(ctx.db, token))!;
    const mcp = await connectGenieMcp({
      db: ctx.db,
      user,
      clock: NOON_IST,
      enforceHours: true,
    });

    try {
      const llmTools = buildLlmToolsFromMcp(mcp);
      const names = Object.keys(llmTools).sort();
      expect(names).toEqual([
        "add_to_cart",
        "cancel_order",
        "get_menu",
        "preview_order",
        "search_restaurants",
        "track_order",
        "view_cart",
      ]);
      expect("place_order" in llmTools).toBe(false);

      // Verify MCP client can call add_to_cart + preview_order end-to-end
      const addRes = await mcp.callTool("add_to_cart", {
        dish_id: "D0001",
        quantity: 1,
      });
      expect(addRes.isError).toBe(false);

      const prevRes = await mcp.callTool("preview_order", {});
      expect(prevRes.isError).toBe(false);
      const preview = prevRes.data as { confirmation_id: string };
      expect(preview.confirmation_id).toMatch(/^cnf_/);
    } finally {
      await mcp.close();
    }
  });

  it("estimates Gemini 3.8 Flash cost accurately across intro and standard pricing windows", () => {
    const intro = estimateLlmCostUsd(
      "gemini-3.8-flash",
      1_000_000,
      1_000_000,
      new Date("2026-12-24T00:00:00Z")
    );
    expect(intro).toBeCloseTo(0.75 + 3.75, 5);

    const std = estimateLlmCostUsd(
      "gemini-3.8-flash",
      1_000_000,
      1_000_000,
      new Date("2027-01-02T00:00:00Z")
    );
    expect(std).toBeCloseTo(1.5 + 7.5, 5);

    expect(estimateLlmCostUsd("unknown-model", 1000, 1000)).toBeNull();
  });
});
