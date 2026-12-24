"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, getToolOrDynamicToolName, isToolUIPart } from "ai";
import { Mic, MicOff, Send, ShoppingBag, Sparkles, SquarePen, Store, Volume2, VolumeX } from "lucide-react";
import type { HeaderUser } from "./AppHeader";
import { CartPanel, type CartState } from "./CartPanel";
import { ExploreRestaurants } from "./ExploreRestaurants";
import { LiveOrderCard, type TrackedOrder } from "./LiveOrderCard";
import { MarkdownText } from "./MarkdownText";
import { ToolTraceGroup, type ToolTraceItem } from "./ToolTrace";

const QUICK_CRAVINGS = [
  "Spicy dinner under ₹300",
  "Kuch teekha 300 ke andar",
  "Top-rated spots near me",
  "Something sweet under ₹150",
];

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/\*\*/g, "")
    .replace(/\*/g, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/#{1,3}\s+/g, "")
    .replace(/₹/g, "rupees ")
    .replace(/\s+/g, " ")
    .trim();
}

export function ChatWorkspace({ user }: { user: HeaderUser }) {
  const [tab, setTab] = useState<"chat" | "browse">("chat");
  const [input, setInput] = useState("");
  const [cart, setCart] = useState<CartState | null>(null);
  const [cartLoading, setCartLoading] = useState(true);
  const [latestOrder, setLatestOrder] = useState<TrackedOrder | null>(null);
  const [contextTip, setContextTip] = useState<{
    headline: string;
    subtitle: string;
    prompt: string;
  } | null>(null);
  const [usualMemory, setUsualMemory] = useState<{
    total_orders: number;
    last_order: { restaurant_name: string; items: Array<{ name: string; quantity: number }> } | null;
  } | null>(null);

  // Voice ordering (browser Web Speech APIs — zero extra backend keys)
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    if (win.SpeechRecognition || win.webkitSpeechRecognition) {
      setVoiceSupported(true);
    }
    return () => {
      recognitionRef.current?.stop();
      if ("speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakText = useCallback(
    (text: string) => {
      if (!speakReplies || !("speechSynthesis" in window)) return;
      const cleaned = stripMarkdownForSpeech(text);
      if (!cleaned) return;
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.lang = "en-IN";
      utter.rate = 1.02;
      window.speechSynthesis.speak(utter);
    },
    [speakReplies]
  );

  const toggleListening = () => {
    setVoiceError(null);
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = win.SpeechRecognition ?? win.webkitSpeechRecognition;
    if (!Ctor) {
      setVoiceError("Voice input works best in Chrome or Edge.");
      return;
    }

    try {
      const rec = new Ctor();
      rec.lang = "en-IN";
      rec.interimResults = true;
      rec.continuous = false;

      rec.onresult = (ev) => {
        let transcript = "";
        for (let i = 0; i < ev.results.length; i++) {
          const item = ev.results[i];
          if (item?.[0]?.transcript) {
            transcript += item[0].transcript;
          }
        }
        setInput(transcript.trim());
      };

      rec.onerror = (ev) => {
        setListening(false);
        if (ev.error === "not-allowed") {
          setVoiceError("Microphone permission blocked. Allow mic access in your browser.");
        } else if (ev.error !== "no-speech" && ev.error !== "aborted") {
          setVoiceError(`Voice error: ${ev.error}`);
        }
      };

      rec.onend = () => {
        setListening(false);
      };

      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setVoiceError("Could not start microphone.");
    }
  };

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
    void fetch("/api/suggestions/context", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.headline && d?.prompt) setContextTip(d);
      })
      .catch(() => {});
    void fetch("/api/preferences", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && d.total_orders > 0) setUsualMemory(d);
      })
      .catch(() => {});
  }, [fetchCart]);

  const { messages, setMessages, sendMessage, stop, status, error } = useChat({
    transport: new DefaultChatTransport({ api: "/api/chat" }),
    onFinish: ({ message }) => {
      void fetchCart();
      const meta = message.metadata as { order?: TrackedOrder } | undefined;
      if (meta?.order) {
        setLatestOrder(meta.order);
      }
      const fullText = message.parts
        .filter((p): p is { type: "text"; text: string } => p.type === "text")
        .map((p) => p.text)
        .join(" ");
      if (fullText) speakText(fullText);
    },
  });

  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: "smooth",
    });
  }, [messages, latestOrder, status]);

  const startNewChat = async () => {
    stop();
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setMessages([]);
    setLatestOrder(null);
    setInput("");
    setVoiceError(null);
    setTab("chat");
    // Reset any lingering chat-only constraints if bag is empty (never touches user profile!)
    if (!cart || cart.items.length === 0) {
      await fetch("/api/cart", { method: "DELETE" }).catch(() => {});
    }
    await fetchCart();
  };

  const submitPrompt = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || status === "streaming" || status === "submitted") return;
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
    }
    setTab("chat");
    setInput("");
    setVoiceError(null);
    await sendMessage({ text: trimmed });
  };

  return (
    <main className="mx-auto grid max-w-7xl gap-6 px-4 pt-5 pb-28 sm:px-6 lg:h-[calc(100vh-4rem)] lg:grid-cols-[minmax(0,1fr)_390px] lg:pb-6">
      <section className="flex min-h-[65vh] min-w-0 flex-col overflow-hidden rounded-3xl border border-line bg-surface/85 shadow-sm lg:min-h-0">
        {/* Tabs + Voice Reply toggle */}
        <div className="flex items-center justify-between gap-3 border-b border-line p-3">
          <div
            role="tablist"
            aria-label="Ordering mode"
            className="flex w-full gap-1 rounded-2xl bg-cream p-1 sm:w-auto"
          >
            <button
              role="tab"
              type="button"
              aria-selected={tab === "chat"}
              onClick={() => setTab("chat")}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-all sm:flex-none ${
                tab === "chat"
                  ? "bg-surface text-ink shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              <Sparkles
                className={`size-4 ${tab === "chat" ? "text-brand" : ""}`}
                aria-hidden="true"
              />
              Genie Chat
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={tab === "browse"}
              onClick={() => setTab("browse")}
              className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-all sm:flex-none ${
                tab === "browse"
                  ? "bg-surface text-ink shadow-sm"
                  : "text-muted hover:text-ink"
              }`}
            >
              <Store
                className={`size-4 ${tab === "browse" ? "text-brand" : ""}`}
                aria-hidden="true"
              />
              Browse Restaurants
            </button>
          </div>

          <div className="flex items-center gap-2 pr-1">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={() => void startNewChat()}
                title="Start a new chat"
                className="inline-flex items-center gap-1.5 rounded-full border border-line bg-cream px-2.5 py-1 text-[11px] font-bold text-ink transition hover:border-brand/40 hover:text-brand"
              >
                <SquarePen className="size-3.5" />
                <span className="hidden sm:inline">New chat</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSpeakReplies((prev) => {
                  const next = !prev;
                  if (!next && "speechSynthesis" in window) {
                    window.speechSynthesis.cancel();
                  }
                  return next;
                });
              }}
              title={speakReplies ? "Mute voice replies" : "Read replies aloud"}
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold transition sm:inline-flex ${
                speakReplies
                  ? "border-brand/40 bg-brand/10 text-brand"
                  : "border-line bg-cream text-muted hover:text-ink"
              }`}
            >
              {speakReplies ? (
                <Volume2 className="size-3.5" />
              ) : (
                <VolumeX className="size-3.5" />
              )}
              {speakReplies ? "Voice on" : "Voice off"}
            </button>
            <span className="hidden items-center gap-1.5 text-xs font-semibold text-muted md:inline-flex">
              <span className="size-2 rounded-full bg-veg" aria-hidden="true" />
              Genie online
            </span>
          </div>
        </div>

        {tab === "browse" ? (
          <ExploreRestaurants
            city={user.profile.city}
            onCartChanged={fetchCart}
            onAskGenie={(prompt) => void submitPrompt(prompt)}
          />
        ) : (
          <>
            <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
              {messages.length === 0 && (
                <div className="mx-auto flex max-w-lg flex-col items-center py-8 text-center">
                  <span className="flex size-14 items-center justify-center rounded-2xl bg-linear-to-br from-brand to-coral text-surface shadow-lg shadow-coral/20">
                    <Sparkles className="size-7" />
                  </span>
                  <h1 className="mt-5 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                    Hey {user.profile.name}, what&apos;s for dinner?
                  </h1>
                  <p className="mt-2 text-sm text-muted">
                    Type or speak in English or Hinglish. Filtered for{" "}
                    <span className="font-semibold capitalize text-ink">
                      {user.profile.diet}
                    </span>
                    {user.profile.allergens.length > 0
                      ? ` · No ${user.profile.allergens.join(", ")}`
                      : ""}
                    .
                  </p>

                  <div className="mt-6 flex flex-wrap justify-center gap-2">
                    {usualMemory?.last_order && (
                      <button
                        type="button"
                        onClick={() =>
                          void submitPrompt(
                            `Order my usual from ${usualMemory.last_order!.restaurant_name}`
                          )
                        }
                        className="rounded-full border border-brand/40 bg-brand/10 px-4 py-2 text-xs font-bold text-brand transition hover:bg-brand hover:text-surface"
                      >
                        Your usual from {usualMemory.last_order.restaurant_name}?
                      </button>
                    )}
                    {contextTip && (
                      <button
                        type="button"
                        onClick={() => void submitPrompt(contextTip.prompt)}
                        className="rounded-full border border-line bg-surface px-4 py-2 text-xs font-bold text-ink shadow-xs transition hover:border-brand/40 hover:text-brand"
                      >
                        {contextTip.headline}
                      </button>
                    )}
                    {QUICK_CRAVINGS.map((label) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => void submitPrompt(label)}
                        className="rounded-full border border-line bg-cream px-4 py-2 text-xs font-bold text-ink transition hover:border-brand/50 hover:bg-brand/10 hover:text-brand"
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setTab("browse")}
                    className="mt-7 text-xs font-bold text-brand hover:underline"
                  >
                    Or browse all open kitchens in {user.profile.city} →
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
                      className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                        isUser
                          ? "rounded-br-md bg-ink text-cream shadow-md"
                          : "rounded-bl-md border border-line bg-cream/60 text-ink"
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
                <div className="flex items-center gap-2 text-xs font-semibold text-muted">
                  <span className="inline-flex gap-1">
                    <span className="size-1.5 animate-bounce rounded-full bg-brand [animation-delay:-0.2s]" />
                    <span className="size-1.5 animate-bounce rounded-full bg-brand [animation-delay:-0.1s]" />
                    <span className="size-1.5 animate-bounce rounded-full bg-brand" />
                  </span>
                  Checking kitchens for you...
                </div>
              )}

              {error && (
                <div className="rounded-xl border border-coral/30 bg-coral/10 px-3.5 py-2.5 text-xs font-medium text-coral">
                  {error.message}
                </div>
              )}

              {latestOrder && (
                <div className="pt-2">
                  <LiveOrderCard initialOrder={latestOrder} />
                </div>
              )}
            </div>

            {voiceError && (
              <div className="mx-4 mb-1 rounded-xl bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-800">
                {voiceError}
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void submitPrompt(input);
              }}
              className="flex items-center gap-2 border-t border-line bg-surface p-3.5"
            >
              {voiceSupported && (
                <button
                  type="button"
                  onClick={toggleListening}
                  title={listening ? "Stop listening" : "Speak in English or Hinglish"}
                  aria-label={listening ? "Stop voice input" : "Start voice input"}
                  className={`inline-flex size-11 shrink-0 items-center justify-center rounded-2xl border transition ${
                    listening
                      ? "animate-pulse border-coral bg-coral text-surface shadow-md shadow-coral/30"
                      : "border-line bg-cream text-ink hover:border-brand/50 hover:text-brand"
                  }`}
                >
                  {listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
                </button>
              )}
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  listening
                    ? "Listening... speak your craving"
                    : "Tell Genie what you're craving (English or Hinglish)..."
                }
                className="flex-1 rounded-2xl border border-line bg-cream px-4 py-3 text-sm outline-none transition focus:border-brand focus:bg-surface focus:ring-2 focus:ring-brand/15"
              />
              <button
                type="submit"
                disabled={
                  !input.trim() || status === "streaming" || status === "submitted"
                }
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl bg-linear-to-r from-brand to-coral px-5 text-sm font-extrabold text-surface shadow-md shadow-coral/20 transition hover:brightness-105 disabled:opacity-40"
              >
                <Send className="size-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </>
        )}
      </section>

      {/* Bag column */}
      <div className="min-h-0">
        <CartPanel
          cart={cart}
          loading={cartLoading}
          onCartChanged={fetchCart}
          onOrderPlaced={(order) => setLatestOrder(order)}
        />
      </div>

      {/* Mobile floating bag bar */}
      {cart && cart.item_count > 0 && (
        <a
          href="#bag"
          className="fixed inset-x-4 bottom-4 z-30 flex items-center justify-between rounded-2xl bg-ink px-5 py-3.5 text-cream shadow-2xl lg:hidden"
        >
          <span className="flex items-center gap-2 text-sm font-bold">
            <ShoppingBag className="size-4 text-brand" aria-hidden="true" />
            {cart.item_count} item{cart.item_count === 1 ? "" : "s"} · ₹{cart.total}
          </span>
          <span className="text-sm font-extrabold">View bag</span>
        </a>
      )}
    </main>
  );
}
