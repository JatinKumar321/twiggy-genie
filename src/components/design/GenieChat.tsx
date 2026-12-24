"use client";

import { useRef, useState } from "react";
import { ArrowUp, Check, ChevronDown, Plus, Sparkles } from "lucide-react";
import { DISHES, formatINR, type Dish } from "./mock-data";
import { VegMark } from "./primitives";

type Step = { label: string; detail: string };
type Message =
  | { id: string; role: "user"; text: string }
  | { id: string; role: "genie"; text: string; steps?: Step[]; suggestions?: Dish[] };

const QUICK_PILLS = [
  "Spicy biryani under ₹400",
  "Something light & healthy",
  "Veg only, ready in 20 min",
  "Late-night comfort food",
];

const INITIAL_MESSAGES: Message[] = [
  {
    id: "m1",
    role: "genie",
    text: "Hey Aarav! I'm Genie. Tell me what you're craving and I'll find it, check it against your preferences, and fill your bag.",
  },
  { id: "m2", role: "user", text: "I want a spicy biryani for two, nothing with nuts." },
  {
    id: "m3",
    role: "genie",
    text: "Meghana Foods is 28 min away and their Andhra Chicken Biryani is the spiciest nearby. I skipped the Paneer Butter Masala — it contains cashew.",
    steps: [
      { label: "Searched restaurants", detail: "14 biryani spots within 5 km" },
      { label: "Checked allergens", detail: "Excluded dishes with tree nuts" },
      { label: "Verified prices", detail: "Live menu prices from Meghana Foods" },
    ],
    suggestions: [DISHES[0]!, DISHES[2]!],
  },
];

function StepsPill({ steps }: { steps: Step[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="inline-flex w-fit items-center gap-1.5 rounded-full border border-line bg-cream px-2.5 py-1 text-xs font-semibold text-muted transition-colors hover:text-ink"
      >
        <span className="flex size-4 items-center justify-center rounded-full bg-veg/15 text-veg">
          <Check className="size-3" aria-hidden="true" />
        </span>
        {steps.length} steps checked
        <ChevronDown
          className={`size-3.5 transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <ol className="flex flex-col gap-1.5 rounded-xl border border-line bg-cream/60 p-3">
          {steps.map((s) => (
            <li key={s.label} className="flex items-start gap-2 text-xs leading-relaxed">
              <Check className="mt-0.5 size-3.5 shrink-0 text-veg" aria-hidden="true" />
              <span>
                <span className="font-semibold text-ink">{s.label}</span>
                <span className="text-muted">{" — "}{s.detail}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function SuggestionCard({ dish, onAdd }: { dish: Dish; onAdd: (d: Dish) => void }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-2.5">
      <img
        src={dish.image || "/placeholder.svg"}
        alt={dish.name}
        className="size-14 shrink-0 rounded-xl object-cover"
      />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <div className="flex items-center gap-1.5">
          <VegMark veg={dish.veg} />
          <p className="truncate text-sm font-bold text-ink">{dish.name}</p>
        </div>
        <p className="text-sm font-semibold text-muted">{formatINR(dish.price)}</p>
      </div>
      <button
        type="button"
        onClick={() => onAdd(dish)}
        className="inline-flex items-center gap-1 rounded-xl border border-brand/30 bg-brand/10 px-3 py-1.5 text-sm font-bold text-brand transition-colors hover:bg-brand hover:text-surface"
      >
        <Plus className="size-4" aria-hidden="true" />
        Add
      </button>
    </div>
  );
}

export function GenieChat({ onAdd }: { onAdd: (d: Dish) => void }) {
  const [messages, setMessages] = useState<Message[]>(INITIAL_MESSAGES);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || thinking) return;
    setMessages((m) => [...m, { id: crypto.randomUUID(), role: "user", text: trimmed }]);
    setInput("");
    setThinking(true);
    requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth" }));
    window.setTimeout(() => {
      setMessages((m) => [
        ...m,
        {
          id: crypto.randomUUID(),
          role: "genie",
          text: "Here are two picks that match — both fit your preferences and arrive in under 30 minutes.",
          steps: [
            { label: "Understood request", detail: `"${trimmed}"` },
            { label: "Matched your diet", detail: "No nuts, spice level high" },
            { label: "Checked delivery", detail: "Open now, under 30 min" },
          ],
          suggestions: [DISHES[8]!, DISHES[10]!],
        },
      ]);
      setThinking(false);
      requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth" }));
    }, 900);
  }

  return (
    <div className="flex h-full min-h-[560px] flex-col">
      <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-4 sm:p-5" aria-live="polite">
        {messages.map((m) =>
          m.role === "user" ? (
            <div key={m.id} className="animate-message-in flex justify-end">
              <p className="max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-2.5 text-sm leading-relaxed text-cream">
                {m.text}
              </p>
            </div>
          ) : (
            <div key={m.id} className="animate-message-in flex gap-2.5">
              <span
                className="flex size-8 shrink-0 items-center justify-center rounded-full bg-linear-to-br from-brand to-coral text-surface"
                aria-hidden="true"
              >
                <Sparkles className="size-4" />
              </span>
              <div className="flex max-w-[88%] flex-col gap-2.5">
                {m.steps && <StepsPill steps={m.steps} />}
                <p className="rounded-2xl rounded-tl-md border border-line bg-surface px-4 py-2.5 text-sm leading-relaxed text-ink">
                  {m.text}
                </p>
                {m.suggestions && (
                  <div className="flex flex-col gap-2">
                    {m.suggestions.map((d) => (
                      <SuggestionCard key={d.id} dish={d} onAdd={onAdd} />
                    ))}
                  </div>
                )}
              </div>
            </div>
          ),
        )}
        {thinking && (
          <div className="flex items-center gap-2.5 text-sm text-muted">
            <span className="flex size-8 items-center justify-center rounded-full bg-brand/10 text-brand">
              <Sparkles className="size-4 animate-pulse" aria-hidden="true" />
            </span>
            Genie is checking menus…
          </div>
        )}
        <div ref={endRef} />
      </div>

      <div className="flex flex-col gap-3 border-t border-line p-4 sm:p-5">
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {QUICK_PILLS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => send(p)}
              className="shrink-0 rounded-full border border-line bg-surface px-3.5 py-1.5 text-sm font-medium text-ink transition-colors hover:border-brand/40 hover:bg-brand/5 hover:text-brand"
            >
              {p}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex items-center gap-2 rounded-2xl border border-line bg-surface p-1.5 pl-4 shadow-sm focus-within:border-brand/50 focus-within:ring-4 focus-within:ring-brand/10"
        >
          <label htmlFor="genie-input" className="sr-only">
            Message Genie
          </label>
          <input
            id="genie-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.nativeEvent.isComposing || e.keyCode === 229)) {
                e.preventDefault();
              }
            }}
            placeholder="Ask Genie for anything — “paneer, not too oily”"
            className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-muted/70 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!input.trim() || thinking}
            aria-label="Send message"
            className="flex size-10 items-center justify-center rounded-xl bg-linear-to-r from-brand to-coral text-surface transition-opacity disabled:opacity-40"
          >
            <ArrowUp className="size-5" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>
  );
}
