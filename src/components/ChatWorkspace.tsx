"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, getToolOrDynamicToolName, isToolUIPart } from "ai";
import { Send, ShieldCheck, Sparkles } from "lucide-react";
import type { HeaderUser } from "./AppHeader";
import { CartPanel, type CartState } from "./CartPanel";
import { LiveOrderCard, type TrackedOrder } from "./LiveOrderCard";
import { MarkdownText } from "./MarkdownText";
import { ToolTraceGroup, type ToolTraceItem } from "./ToolTrace";

const STARTER_PROMPTS = [
  "Order something spicy under ₹300 that arrives in 30 minutes",
  "Show me safe high-rated restaurants near me",
  "Something nice",
  "Chinese food, I am allergic to soy",
];

export function ChatWorkspace({ user }: { user: HeaderUser }) {
  const [input, setInput] = useState("");
  const [cart, setCart] = useState<CartState | null>(null);
  const [cartLoading, setCartLoading] = useState(true);
  const [latestOrder, setLatestOrder] = useState<TrackedOrder | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const fetchCart = useCallback(async () => {
    try {
      const res = await fetch("/api/cart", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as CartState;
        setCart(data);
      }
    } finally {
      setCartLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCart();
  }, [fetchCart]);

  const { messages, sendMessage, status, error } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
    onFinish: ({ message }) => {
      void fetchCart();
      const meta = message.metadata as { order?: TrackedOrder } | undefined;
      if (meta?.order) {
        setLatestOrder(meta.order);
      }
    },
  });

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, latestOrder, status]);

  const submitPrompt = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || status === "streaming" || status === "submitted") return;
    setInput("");
    await sendMessage({ text: trimmed });
  };

  return (
    <div className="mx-auto grid h-[calc(100vh-4rem)] max-w-7xl grid-cols-1 gap-4 p-4 lg:grid-cols-[1fr_360px] lg:p-6">
      {/* Main Chat Column */}
      <section className="flex min-h-0 flex-col rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-orange-600" />
            <h1 className="text-sm font-semibold text-stone-900">Genie Assistant</h1>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700">
            <ShieldCheck className="h-3 w-3" />
            Guardrails enforced in code
          </span>
        </div>

        <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
          {messages.length === 0 && (
            <div className="mx-auto max-w-xl py-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-100 text-orange-600">
                <Sparkles className="h-6 w-6" />
              </div>
              <h2 className="mt-4 text-xl font-bold text-stone-900">
                Hi {user.profile.name}, what are you craving?
              </h2>
              <p className="mt-1.5 text-sm text-stone-500">
                Diet: <strong className="uppercase text-stone-700">{user.profile.diet}</strong>
                {" • "}
                Allergens:{" "}
                <strong className="text-stone-700">
                  {user.profile.allergens.length > 0
                    ? user.profile.allergens.join(", ")
                    : "none"}
                </strong>
                {" • "}
                City: <strong className="text-stone-700">{user.profile.city}</strong>
              </p>

              <div className="mt-6 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {STARTER_PROMPTS.map((prompt) => (
                  <button
                    key={prompt}
                    type="button"
                    onClick={() => void submitPrompt(prompt)}
                    className="rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-left text-xs font-medium text-stone-700 transition hover:border-orange-300 hover:bg-orange-50 hover:text-orange-800"
                  >
                    “{prompt}”
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((message) => {
            const isUser = message.role === "user";
            return (
              <div
                key={message.id}
                className={`flex flex-col ${isUser ? "items-end" : "items-start"}`}
              >
                <div className="mb-1 text-[11px] font-medium text-stone-400">
                  {isUser ? "You" : "Genie"}
                </div>
                <div
                  className={`max-w-[88%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    isUser
                      ? "bg-orange-600 text-white"
                      : "border border-stone-200 bg-stone-50/60 text-stone-800"
                  }`}
                >
                  {(() => {
                    const toolItems: ToolTraceItem[] = [];
                    const textParts: string[] = [];
                    for (const part of message.parts) {
                      if (part.type === "text") {
                        textParts.push(part.text);
                      } else if (isToolUIPart(part)) {
                        toolItems.push({
                          toolName: getToolOrDynamicToolName(part),
                          state: part.state,
                          input: "input" in part ? part.input : undefined,
                          output: "output" in part ? part.output : undefined,
                          errorText: "errorText" in part ? part.errorText : undefined,
                        });
                      }
                    }
                    return (
                      <>
                        {!isUser && toolItems.length > 0 && (
                          <ToolTraceGroup items={toolItems} />
                        )}
                        {textParts.length > 0 && (
                          <MarkdownText
                            text={textParts.join("\n")}
                            inverted={isUser}
                          />
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>
            );
          })}

          {(status === "submitted" || status === "streaming") && (
            <div className="text-xs text-stone-400">Genie is thinking...</div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error.message}
            </div>
          )}

          {latestOrder && (
            <div className="pt-2">
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-stone-400">
                Live Order Tracking
              </div>
              <LiveOrderCard initialOrder={latestOrder} />
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submitPrompt(input);
          }}
          className="flex items-center gap-2 border-t border-stone-100 p-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask Genie (e.g., 'something spicy under 300, no peanuts' or 'yes' to confirm)..."
            className="flex-1 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2.5 text-sm outline-none transition focus:border-orange-500 focus:bg-white focus:ring-2 focus:ring-orange-100"
          />
          <button
            type="submit"
            disabled={!input.trim() || status === "streaming" || status === "submitted"}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-orange-600 px-4 text-sm font-semibold text-white transition hover:bg-orange-700 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </section>

      {/* Live Cart Column */}
      <div className="min-h-0">
        <CartPanel
          cart={cart}
          loading={cartLoading}
          onCartChanged={fetchCart}
          onOrderPlaced={(order) => setLatestOrder(order)}
        />
      </div>
    </div>
  );
}
