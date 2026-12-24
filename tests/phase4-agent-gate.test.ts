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
import {
  estimateLlmCostUsd,
  wrapWithPerStepFallback,
} from "@/lib/llm/provider";
import { generateText, stepCountIs, tool } from "ai";
import { z } from "zod";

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
    expect(isStandaloneConfirmation("theek hai order kar do")).toBe(true);
    expect(isStandaloneConfirmation("pakka kar do")).toBe(true);
    expect(isStandaloneConfirmation("Go ahead.")).toBe(true);

    // Must NOT treat edits or questions as confirmations
    expect(isStandaloneConfirmation("yes but make it 3")).toBe(false);
    expect(isStandaloneConfirmation("haan par 3 kar do")).toBe(false);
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

  it("estimates verified Gemini pricing accurately across models and windows", () => {
    expect(
      estimateLlmCostUsd("gemini-3-flash-preview", 1_000_000, 1_000_000)
    ).toBeCloseTo(0.5 + 3.0, 5);
    expect(
      estimateLlmCostUsd("gemini-3.5-flash-lite", 1_000_000, 1_000_000)
    ).toBeCloseTo(0.3 + 2.5, 5);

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

  it("fails over per LLM step on 503 WITHOUT replaying already-executed side-effect tools", async () => {
    let sideEffectCalls = 0;
    let primaryCalls = 0;
    let fallbackCalls = 0;
    const fallbackEvents: string[] = [];

    const mockResult = (content: unknown[], finishReason: string) => ({
      content,
      finishReason: { unified: finishReason, raw: finishReason },
      usage: {
        inputTokens: { total: 10, noCache: 10, cacheRead: 0, cacheWrite: 0 },
        outputTokens: { total: 5, text: 5, reasoning: 0 },
      },
      warnings: [],
    });

    const primary = {
      specificationVersion: "v4",
      provider: "mock",
      modelId: "primary-preview",
      supportedUrls: {},
      doGenerate: async () => {
        primaryCalls += 1;
        if (primaryCalls === 1) {
          // Step 1 succeeds and requests a side-effecting tool call
          return mockResult(
            [
              {
                type: "tool-call",
                toolCallId: "tc_1",
                toolName: "add_item",
                input: JSON.stringify({ dish_id: "D0001" }),
              },
            ],
            "tool-calls"
          );
        }
        // Step 2 fails with transient 503 UNAVAILABLE
        const err = new Error("503 Service Unavailable: high demand") as Error & {
          statusCode: number;
        };
        err.statusCode = 503;
        throw err;
      },
      doStream: async () => {
        throw new Error("not used");
      },
    };

    const fallback = {
      specificationVersion: "v4",
      provider: "mock",
      modelId: "fallback-lite",
      supportedUrls: {},
      doGenerate: async () => {
        fallbackCalls += 1;
        return mockResult([{ type: "text", text: "Added D0001 safely." }], "stop");
      },
      doStream: async () => {
        throw new Error("not used");
      },
    };

    const wrapped = wrapWithPerStepFallback(
      primary as unknown as Parameters<typeof wrapWithPerStepFallback>[0],
      fallback as unknown as Parameters<typeof wrapWithPerStepFallback>[1],
      {
        primaryLabel: "primary-preview",
        fallbackLabel: "fallback-lite",
        onFallback: (ev) => fallbackEvents.push(`${ev.primaryModel}->${ev.fallbackModel}`),
      }
    );

    const res = await generateText({
      model: wrapped,
      prompt: "Add D0001",
      tools: {
        add_item: tool({
          description: "Side-effecting mock add_to_cart",
          inputSchema: z.object({ dish_id: z.string() }),
          execute: async ({ dish_id }) => {
            sideEffectCalls += 1;
            return { added: dish_id };
          },
        }),
      },
      stopWhen: stepCountIs(5),
      maxRetries: 0,
    });

    expect(res.text).toBe("Added D0001 safely.");
    expect(primaryCalls).toBe(2); // step 1 ok, step 2 threw 503
    expect(fallbackCalls).toBe(1); // ONLY step 2 failed over
    expect(sideEffectCalls).toBe(1); // CRITICAL: add_item NEVER replayed!
    expect(fallbackEvents).toEqual(["primary-preview->fallback-lite"]);
  });
});
