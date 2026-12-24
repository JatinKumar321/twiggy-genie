import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { tool, type ToolSet } from "ai";
import { z } from "zod";
import type { AppDb } from "@/db";
import type { Clock } from "@/lib/clock";
import { createTwiggyMcpServer } from "@/lib/mcp/server";
import type { AuthUser } from "@/lib/services/auth";
import { DietSchema } from "@/lib/validation";

export interface McpToolCallResult {
  isError: boolean;
  data: unknown;
  rawText: string;
}

export interface ConnectedGenieMcp {
  client: Client;
  callTool: (name: string, args?: Record<string, unknown>) => Promise<McpToolCallResult>;
  close: () => Promise<void>;
}

/**
 * Connects a real MCP Client to Twiggy's exact MCP server over InMemoryTransport.
 * Same server factory, same Zod schemas, same structuredContent, zero self-HTTP deadlock on serverless.
 */
export async function connectGenieMcp(options: {
  db: AppDb;
  user: AuthUser;
  clock?: Clock;
  enforceHours?: boolean;
  stepSeconds?: number;
}): Promise<ConnectedGenieMcp> {
  const server = createTwiggyMcpServer(options);
  const client = new Client({ name: "twiggy-genie-web", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();

  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);

  const callTool = async (
    name: string,
    args: Record<string, unknown> = {}
  ): Promise<McpToolCallResult> => {
    const res = await client.callTool({ name, arguments: args });
    const content = (res.content as Array<{ type: string; text?: string }>) ?? [];
    const rawText = content
      .filter((c) => c.type === "text" && typeof c.text === "string")
      .map((c) => c.text!)
      .join("\n");

    let data: unknown = res.structuredContent;
    if (data === undefined && rawText) {
      try {
        data = JSON.parse(rawText);
      } catch {
        data = { text: rawText };
      }
    }

    return {
      isError: Boolean(res.isError),
      data,
      rawText,
    };
  };

  const close = async () => {
    await client.close().catch(() => {});
    await server.close().catch(() => {});
  };

  return { client, callTool, close };
}

/**
 * Exposes 7 of the 8 MCP tools to the LLM.
 * SECURITY INVARIANT: `place_order` is STRUCTURALLY EXCLUDED from this ToolSet.
 * Only application code (after a UI Confirm click or standalone affirmative) may call `place_order`.
 */
export function buildLlmToolsFromMcp(mcp: ConnectedGenieMcp): ToolSet {
  return {
    search_restaurants: tool({
      description:
        "Search restaurants and matching dishes in the user's city (or a specified city). Enforces user diet, allergens, and active cart constraints automatically.",
      inputSchema: z.object({
        city: z.string().optional(),
        cuisine: z.string().optional(),
        dish_text: z.string().optional(),
        query: z.string().optional(),
        veg: z.boolean().optional(),
        max_price: z.number().int().positive().optional(),
        min_rating: z.number().min(1).max(5).optional(),
        max_eta: z.number().int().positive().optional(),
        open_only: z.boolean().optional(),
        min_spice: z.number().int().min(1).max(5).optional(),
        max_spice: z.number().int().min(1).max(5).optional(),
        limit: z.number().int().min(1).max(30).optional(),
      }),
      execute: async (args) => mcp.callTool("search_restaurants", args),
    }),

    get_menu: tool({
      description:
        "Get a restaurant's safe filtered menu (reports how many dishes were hidden due to diet/allergens).",
      inputSchema: z.object({
        restaurant_id: z.string().min(1),
        dish_text: z.string().optional(),
        veg: z.boolean().optional(),
        max_price: z.number().int().positive().optional(),
        max_eta: z.number().int().positive().optional(),
        min_spice: z.number().int().min(1).max(5).optional(),
        max_spice: z.number().int().min(1).max(5).optional(),
      }),
      execute: async (args) => mcp.callTool("get_menu", args),
    }),

    add_to_cart: tool({
      description:
        "Add, update, or remove a dish in the user's cart. Use mode='set' with quantity=0 to remove, or mode='set' for 'make it two'. Pass constraints mentioned in chat (tighten-only).",
      inputSchema: z.object({
        dish_id: z.string().min(1),
        quantity: z.number().int().min(0).max(50),
        mode: z.enum(["add", "set"]).optional(),
        replace_cart: z.boolean().optional(),
        constraints: z
          .object({
            diet: DietSchema.optional(),
            allergens: z.array(z.string().min(1)).optional(),
            max_total: z.number().int().positive().optional(),
            max_eta: z.number().int().positive().optional(),
            min_spice: z.number().int().min(1).max(5).optional(),
            max_spice: z.number().int().min(1).max(5).optional(),
            budget_warning_accepted: z.boolean().optional(),
          })
          .optional(),
      }),
      execute: async (args) => mcp.callTool("add_to_cart", args),
    }),

    view_cart: tool({
      description: "Inspect the current cart, server total, ETA, constraints, and warnings.",
      inputSchema: z.object({}),
      execute: async () => mcp.callTool("view_cart", {}),
    }),

    preview_order: tool({
      description:
        "Validate the cart and generate a preview with a single-use 5-minute confirmation_id, total, ETA, warnings, and requires_extra_confirmation. Call this whenever ready to ask the user to confirm.",
      inputSchema: z.object({}),
      execute: async () => mcp.callTool("preview_order", {}),
    }),

    track_order: tool({
      description: "Track the lifecycle status of one of the user's orders by order_id.",
      inputSchema: z.object({
        order_id: z.string().min(1),
      }),
      execute: async (args) => mcp.callTool("track_order", args),
    }),

    cancel_order: tool({
      description: "Cancel one of the user's orders (only allowed in PLACED or ACCEPTED).",
      inputSchema: z.object({
        order_id: z.string().min(1),
      }),
      execute: async (args) => mcp.callTool("cancel_order", args),
    }),
  };
}
