import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  type UIMessage,
} from "ai";
import { getDb } from "@/db";
import { isStandaloneConfirmation } from "@/lib/agent/confirmation";
import { buildLlmToolsFromMcp, connectGenieMcp } from "@/lib/agent/mcp-client";
import { buildGenieSystemPrompt } from "@/lib/agent/prompt";
import { getLanguageModel, getLlmConfig } from "@/lib/llm/provider";
import { getUserPreferenceMemory } from "@/lib/services/memory";
import { armHighValueConfirmation, type OrderDTO } from "@/lib/services/order";
import { handleRouteError, requireAuthUser } from "@/lib/services/session-http";

export const maxDuration = 60;

function extractLastUserText(messages: UIMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i];
    if (!msg || msg.role !== "user") continue;
    const text = (msg.parts ?? [])
      .filter((p): p is { type: "text"; text: string } => p.type === "text" && typeof p.text === "string")
      .map((p) => p.text)
      .join(" ")
      .trim();
    if (text) return text;
  }
  return "";
}

function streamStaticAssistantMessage(
  text: string,
  meta?: Record<string, unknown>
): Response {
  const stream = createUIMessageStream({
    execute: ({ writer }) => {
      const id = `msg_${Date.now()}`;
      writer.write({ type: "start", messageMetadata: meta });
      writer.write({ type: "text-start", id });
      writer.write({ type: "text-delta", id, delta: text });
      writer.write({ type: "text-end", id });
      writer.write({ type: "finish" });
    },
  });
  return createUIMessageStreamResponse({ stream });
}

export async function POST(request: Request) {
  let user;
  try {
    user = await requireAuthUser(request);
  } catch (err) {
    return handleRouteError(err);
  }

  let body: { messages?: UIMessage[] };
  try {
    body = (await request.json()) as { messages?: UIMessage[] };
  } catch {
    return Response.json(
      { error: { code: "VALIDATION_ERROR", message: "Invalid JSON body." } },
      { status: 400 }
    );
  }

  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (messages.length === 0) {
    return Response.json(
      { error: { code: "VALIDATION_ERROR", message: "messages array is required." } },
      { status: 400 }
    );
  }

  const db = getDb();
  const mcp = await connectGenieMcp({ db, user });

  try {
    // HARD STRUCTURAL CONFIRMATION GATE (in application code, NOT in the LLM):
    // Only a standalone affirmative message with an active valid confirmation calls MCP place_order.
    const lastUserText = extractLastUserText(messages);
    if (isStandaloneConfirmation(lastUserText)) {
      const cartRes = await mcp.callTool("view_cart", {});
      const cartData = cartRes.data as {
        total?: number;
        restaurant?: { name: string } | null;
        active_confirmation?: {
          confirmation_id: string;
          total: number;
          requires_extra_confirmation: boolean;
          awaiting_high_value_confirm: boolean;
        } | null;
      };

      const conf = cartData?.active_confirmation;
      if (conf) {
        // Two-step confirmation for orders strictly above ₹2,000
        if (conf.requires_extra_confirmation && !conf.awaiting_high_value_confirm) {
          await armHighValueConfirmation(db, user.userId, conf.confirmation_id);
          await mcp.close();
          return streamStaticAssistantMessage(
            `This order from **${cartData.restaurant?.name ?? "the restaurant"}** is **₹${conf.total}**, which is above ₹2,000.\n\nFor your safety, please confirm a **second time** (reply **"yes"** or click **Confirm High-Value Order**) to place it.`,
            { gate: "awaiting_high_value_confirm", confirmation_id: conf.confirmation_id }
          );
        }

        // Application code calls MCP place_order directly!
        const placed = await mcp.callTool("place_order", {
          confirmation_id: conf.confirmation_id,
          ...(conf.requires_extra_confirmation ? { confirm_high_value: true } : {}),
        });
        await mcp.close();

        if (placed.isError) {
          const errObj = placed.data as { code?: string; message?: string };
          return streamStaticAssistantMessage(
            `I could not place the order (${errObj.code ?? "ERROR"}): ${errObj.message ?? "Please review your cart and preview again."}`,
            { gate: "place_order_failed", error: errObj }
          );
        }

        const order = placed.data as OrderDTO;
        const itemLines = order.items
          .map((i) => `- ${i.quantity}x ${i.name} — ₹${i.line_total}`)
          .join("\n");
        const warningText =
          order.warnings.length > 0
            ? `\n\nNotes:\n${order.warnings.map((w) => `- ${w}`).join("\n")}`
            : "";

        return streamStaticAssistantMessage(
          `Order placed!\n\n- **Order ID:** \`${order.id}\`\n- **Status:** ${order.status}\n- **Restaurant:** ${order.restaurant.name}\n- **ETA:** ${order.eta_minutes} min\n- **Total:** ₹${order.total}\n- **Delivering to:** ${order.address}\n\nItems:\n${itemLines}${warningText}\n\nYou can track live updates in the order card or on the Orders page.`,
          { gate: "order_placed", order_id: order.id, order }
        );
      }

      // Friendly response when user says "yes" with NO active confirmation (already placed, expired, or empty bag)
      await mcp.close();
      const itemCount = Number((cartRes.data as { item_count?: number })?.item_count ?? 0);
      if (itemCount === 0) {
        return streamStaticAssistantMessage(
          "There's no pending order to confirm right now — your bag is empty (it may already have been placed!). Check **Orders** for live tracking, or tell me what you'd like to order next.",
          { gate: "no_active_confirmation_empty" }
        );
      }
      return streamStaticAssistantMessage(
        "I don't have an active preview ready to confirm yet (it may have expired or your bag changed). Tap **Review Order** in your bag on the right, then confirm to place it!",
        { gate: "no_active_confirmation_preview_needed" }
      );
    }

    // Normal LLM agent turn — `place_order` is STRUCTURALLY EXCLUDED from `tools`
    const llmConfig = getLlmConfig();
    const model = getLanguageModel(llmConfig);
    const tools = buildLlmToolsFromMcp(mcp);
    const modelMessages = await convertToModelMessages(messages);
    const memory = await getUserPreferenceMemory(db, user.userId).catch(() => null);

    const result = streamText({
      model,
      system: buildGenieSystemPrompt(user.profile, memory),
      messages: modelMessages,
      tools,
      stopWhen: stepCountIs(8),
      abortSignal: request.signal,
      onFinish: async () => {
        await mcp.close();
      },
      onError: async () => {
        await mcp.close();
      },
    });

    return result.toUIMessageStreamResponse({
      messageMetadata: ({ part }) => {
        if (part.type === "finish") {
          return {
            provider: llmConfig.provider,
            model: llmConfig.model,
            usage: part.totalUsage,
          };
        }
        return undefined;
      },
    });
  } catch (err) {
    await mcp.close();
    console.error("Chat route error:", err);
    const message =
      err instanceof Error ? err.message : "Failed to run Twiggy Genie.";
    return Response.json(
      { error: { code: "AGENT_ERROR", message } },
      { status: 500 }
    );
  }
}
