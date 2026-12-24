"use client";

import { useState } from "react";
import { ShoppingBag, Sparkles, Store } from "lucide-react";
import { GenieChat } from "./GenieChat";
import { BrowseRestaurants } from "./BrowseRestaurants";
import { BagPanel } from "./BagPanel";
import { INITIAL_BAG, RESTAURANTS, bagTotals, formatINR, type BagLine, type Dish } from "./mock-data";

type Tab = "chat" | "browse";

const TABS: { id: Tab; label: string; icon: typeof Sparkles }[] = [
  { id: "chat", label: "Genie Chat", icon: Sparkles },
  { id: "browse", label: "Browse Restaurants", icon: Store },
];

export function OrderWorkspace() {
  const [tab, setTab] = useState<Tab>("chat");
  const [lines, setLines] = useState<BagLine[]>(INITIAL_BAG);
  const [notice, setNotice] = useState<string | null>(null);
  const totals = bagTotals(lines);

  function add(dish: Dish) {
    const current = lines[0]?.dish.restaurantId;
    if (current && current !== dish.restaurantId) {
      const name = RESTAURANTS.find((r) => r.id === dish.restaurantId)?.name ?? "a new restaurant";
      setNotice(`Bag switched to ${name} — bags hold one restaurant at a time.`);
      setLines([{ dish, qty: 1 }]);
      return;
    }
    setLines((prev) =>
      prev.some((l) => l.dish.id === dish.id)
        ? prev.map((l) => (l.dish.id === dish.id ? { ...l, qty: l.qty + 1 } : l))
        : [...prev, { dish, qty: 1 }],
    );
  }

  const inc = (id: string) =>
    setLines((prev) => prev.map((l) => (l.dish.id === id ? { ...l, qty: l.qty + 1 } : l)));
  const dec = (id: string) =>
    setLines((prev) =>
      prev.flatMap((l) => (l.dish.id === id ? (l.qty > 1 ? [{ ...l, qty: l.qty - 1 }] : []) : [l])),
    );

  return (
    <main className="mx-auto grid max-w-7xl gap-6 px-4 pb-28 pt-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_400px] lg:pb-10">
      <section className="flex min-w-0 flex-col overflow-hidden rounded-3xl border border-line bg-surface/70">
        <div className="flex items-center justify-between gap-3 border-b border-line p-3">
          <div role="tablist" aria-label="Ordering mode" className="flex w-full gap-1 rounded-2xl bg-cream p-1 sm:w-auto">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  role="tab"
                  type="button"
                  id={`tab-${id}`}
                  aria-selected={active}
                  aria-controls={`panel-${id}`}
                  onClick={() => setTab(id)}
                  className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-all sm:flex-none ${
                    active ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink"
                  }`}
                >
                  <Icon className={`size-4 ${active ? "text-brand" : ""}`} aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </div>
          <span className="hidden items-center gap-1.5 pr-2 text-xs font-semibold text-muted sm:flex">
            <span className="size-2 rounded-full bg-veg" aria-hidden="true" />
            Genie online
          </span>
        </div>

        <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`} className="flex-1">
          {tab === "chat" ? <GenieChat onAdd={add} /> : <BrowseRestaurants onAdd={add} />}
        </div>
      </section>

      <aside id="bag" aria-label="Your bag" className="lg:sticky lg:top-22 lg:self-start">
        <BagPanel lines={lines} notice={notice} onInc={inc} onDec={dec} />
      </aside>

      {totals.count > 0 && (
        <a
          href="#bag"
          className="fixed inset-x-4 bottom-4 z-30 flex items-center justify-between rounded-2xl bg-ink px-5 py-3.5 text-cream shadow-2xl lg:hidden"
        >
          <span className="flex items-center gap-2 text-sm font-bold">
            <ShoppingBag className="size-4 text-brand" aria-hidden="true" />
            {totals.count} items · {formatINR(totals.grand)}
          </span>
          <span className="text-sm font-extrabold">View bag</span>
        </a>
      )}
    </main>
  );
}
