"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, getToolOrDynamicToolName, isToolUIPart } from "ai";
import { Compass, Send, Sparkles } from "lucide-react";
import type { HeaderUser } from "./AppHeader";
import { CartPanel, type CartState } from "./CartPanel";
import { ExploreRestaurants } from "./ExploreRestaurants";
import { LiveOrderCard, type TrackedOrder } from "./LiveOrderCard";
import { MarkdownText } from "./MarkdownText";
import { ToolTraceGroup, type ToolTraceItem } from "./ToolTrace";

const QUICK_CRAVINGS = [
  { label: "Spicy dinner under ₹300", emoji: "🔥" },
  { label: "Fastest delivery under 30 min", emoji: "⚡" },
  { label: "Top-rated spots near me", emoji: "⭐" },
  { label: "Something sweet under ₹150", emoji: "🍨" },
];

export function ChatWorkspace({ user }: { user: HeaderUser }) {
  const [tab, setTab] = useState<"chat" | "browse">("chat");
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
    setTab("chat");
    setInput("");
    await sendMessage({ text: trimmed });
  };

  return (
    <div className="mx-auto grid h-[calc(100vh-4rem)] max-w-7xl grid-cols-1 gap-4 p-4 lg:grid-cols-[1fr_370px] lg:p-6">
      {/* Main Interactive Column */}
      <section className="flex min-h-0 flex-col overflow-hidden rounded-3xl border border-stone-200/80 bg-white shadow-sm">
        {/* Clean Mode Switcher */}
        <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
          <div className="inline-flex rounded-full bg-stone-100 p-1">
            <button
              type="button"
              onClick={() => setTab("chat")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                tab === "chat"
                  ? "bg-white text-stone-900 shadow-sm"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              <Sparkles className="h-3.5 w-3.5 text-orange-500" />
              Genie Chat
            </button>
            <button
              type="button"
              onClick={() => setTab("browse")}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-all ${
                tab === "browse"
                  ? "bg-white text-stone-900 shadow-sm"
                  : "text-stone-500 hover:text-stone-800"
              }`}
            >
              <Compass className="h-3.5 w-3.5 text-orange-500" />
              Browse Restaurants
            </button>
          </div>

          <span className="hidden text-xs font-medium text-stone-400 sm:inline">
            {user.profile.city} •{" "}
            <span className="capitalize">{user.profile.diet}</span>
            {user.profile.allergens.length > 0
              ? ` • No ${user.profile.allergens.join(", ")}`
              : ""}
          </span>
        </div>

        {tab === "browse" ? (
          <ExploreRestaurants city={user.profile.city} onCartChanged={fetchCart} />
        ) : (
          <>
            <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
              {messages.length === 0 && (
                <div className="mx-auto flex max-w-xl flex-col items-center justify-center py-8 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-rose-500 text-3xl text-white shadow-lg shadow-orange-500/25">
                    🍽️
                  </div>
                  <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-stone-900 sm:text-3xl">
                    Hey {user.profile.name}, hungry?
                  </h1>
                  <p className="mt-2 max-w-md text-sm text-stone-500">
                    Tell Genie what you feel like eating — we&apos;ll match your taste,
                    budget, and food preferences automatically.
                  </p>

                  <div className="mt-7 grid w-full grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {QUICK_CRAVINGS.map((c) => (
                      <button
                        key={c.label}
                        type="button"
                        onClick={() => void submitPrompt(c.label)}
                        className="group flex items-center gap-3 rounded-2xl border border-stone-200/80 bg-stone-50/70 px-4 py-3.5 text-left transition-all hover:-translate-y-0.5 hover:border-orange-300 hover:bg-orange-50/70 hover:shadow-sm"
                      >
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-lg shadow-sm transition group-hover:scale-110">
                          {c.emoji}
                        </span>
                        <span className="text-sm font-semibold text-stone-800 group-hover:text-orange-700">
                          {c.label}
                        </span>
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setTab("browse")}
                    className="mt-6 text-xs font-semibold text-orange-600 transition hover:text-orange-700 hover:underline"
                  >
                    Prefer to browse? Explore all open restaurants in {user.profile.city} →
                  </button>
                </div>
              )}

              {messages.map((message) => {
                const isUser = message.role === "user";
                return (
                  <div
                    key={message.id}
                    className={`animate-message-in flex flex-col ${
                      isUser ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm ${
                        isUser
                          ? "rounded-br-md bg-gradient-to-br from-orange-500 to-rose-500 text-white"
                          : "rounded-bl-md border border-stone-200/80 bg-stone-50/70 text-stone-800"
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
                              errorText:
                                "errorText" in part ? part.errorText : undefined,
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
                <div className="flex items-center gap-2 text-xs font-medium text-stone-400">
                  <span className="inline-flex gap-1">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-orange-400 [animation-delay:-0.2s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-orange-400 [animation-delay:-0.1s]" />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-orange-400" />
                  </span>
                  Finding the best options for you...
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  {error.message}
                </div>
              )}

              {latestOrder && (
                <div className="pt-2">
                  <LiveOrderCard initialOrder={latestOrder} />
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitPrompt(input);
              }}
              className="flex items-center gap-2 border-t border-stone-100 bg-white p-3.5"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Tell Genie what you're craving..."
                className="flex-1 rounded-full border border-stone-200 bg-stone-50 px-5 py-3 text-sm outline-none transition focus:border-orange-400 focus:bg-white focus:ring-4 focus:ring-orange-100"
              />
              <button
                type="submit"
                disabled={
                  !input.trim() || status === "streaming" || status === "submitted"
                }
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-gradient-to-r from-orange-500 to-rose-500 px-5 text-sm font-bold text-white shadow-sm shadow-orange-500/25 transition hover:brightness-105 disabled:opacity-40"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </>
        )}
      </section>

      {/* Bag Column */}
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
