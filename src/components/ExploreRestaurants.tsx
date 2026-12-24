"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Clock, Flame, Plus, Search } from "lucide-react";
import { getCuisineImage, RatingBadge, VegMark } from "./ui-primitives";

interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: "veg" | "egg" | "nonveg";
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
  eta_minutes: number;
}

interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  rating: number;
  open_hours: string;
  is_open: boolean;
  is_open_now: boolean;
  price_band: number;
  travel_minutes: number;
  min_eta_minutes: number | null;
  matching_dish_count: number;
  sample_dishes: Dish[];
}

const CUISINES = [
  { key: "", label: "All" },
  { key: "North Indian", label: "North Indian" },
  { key: "South Indian", label: "South Indian" },
  { key: "Chinese", label: "Chinese" },
  { key: "Biryani", label: "Biryani" },
  { key: "Street Food", label: "Street Food" },
  { key: "Healthy", label: "Healthy" },
  { key: "Desserts", label: "Desserts" },
  { key: "Seafood", label: "Seafood" },
];

export function ExploreRestaurants({
  city,
  onCartChanged,
  onAskGenie,
}: {
  city: string;
  onCartChanged: () => Promise<void>;
  onAskGenie?: (prompt: string) => void;
}) {
  const [cuisine, setCuisine] = useState("");
  const [query, setQuery] = useState("");
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Restaurant | null>(null);
  const [menuDishes, setMenuDishes] = useState<Dish[]>([]);
  const [hiddenCount, setHiddenCount] = useState(0);
  const [menuLoading, setMenuLoading] = useState(false);
  const [addingId, setAddingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: "ok" | "err"; text: string } | null>(
    null
  );

  const loadRestaurants = useCallback(async () => {
    setLoading(true);
    setFeedback(null);
    const params = new URLSearchParams({ city, limit: "20" });
    if (cuisine) params.set("cuisine", cuisine);
    if (query.trim()) params.set("query", query.trim());
    try {
      const res = await fetch(`/api/restaurants?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setRestaurants(data.restaurants ?? []);
      }
    } finally {
      setLoading(false);
    }
  }, [city, cuisine, query]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadRestaurants();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadRestaurants]);

  const openMenu = async (r: Restaurant) => {
    setSelected(r);
    setMenuLoading(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/restaurants/${r.id}/menu`, { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setMenuDishes(data.dishes ?? []);
        setHiddenCount(Number(data.hidden_count ?? 0));
      }
    } finally {
      setMenuLoading(false);
    }
  };

  const addDish = async (dish: Dish, replaceCart = false) => {
    setAddingId(dish.id);
    setFeedback(null);
    try {
      const res = await fetch("/api/cart", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dish_id: dish.id,
          quantity: 1,
          mode: "add",
          replace_cart: replaceCart,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data?.error?.code === "CART_RESTAURANT_CONFLICT") {
          const ok = window.confirm(
            "Your bag has items from another restaurant. Replace your bag with this restaurant?"
          );
          if (ok) {
            await addDish(dish, true);
          }
          return;
        }
        setFeedback({
          tone: "err",
          text: data?.error?.message ?? "Could not add this item.",
        });
        return;
      }
      setFeedback({ tone: "ok", text: `Added ${dish.name} to your bag` });
      await onCartChanged();
    } finally {
      setAddingId(null);
    }
  };

  if (selected) {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-cream px-3 py-1.5 text-xs font-bold text-ink transition hover:border-ink/20"
          >
            <ArrowLeft className="size-3.5" /> All kitchens
          </button>
          <div className="flex items-center gap-2.5 text-right">
            <div>
              <div className="text-sm font-extrabold text-ink">{selected.name}</div>
              <div className="text-[11px] text-muted">
                {selected.cuisine} · {selected.open_hours}
              </div>
            </div>
            <RatingBadge rating={selected.rating} />
          </div>
        </div>

        {feedback && (
          <div
            className={`mx-4 mt-3 rounded-xl px-3 py-2 text-xs font-semibold ${
              feedback.tone === "ok"
                ? "bg-veg/10 text-veg"
                : "bg-coral/10 text-coral"
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4">
          {hiddenCount > 0 && (
            <p className="mb-3 rounded-xl border border-brand/20 bg-brand/5 px-3 py-2 text-xs font-medium text-ink">
              Showing dishes that fit your profile ({hiddenCount} hidden for diet/allergies).
            </p>
          )}
          {menuLoading ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {[1, 2, 3, 4].map((n) => (
                <div key={n} className="h-28 animate-pulse rounded-2xl bg-cream" />
              ))}
            </div>
          ) : menuDishes.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted">
              No matching dishes fit your preferences here.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {menuDishes.map((dish) => (
                <div
                  key={dish.id}
                  className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 transition hover:border-brand/40 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <VegMark vegType={dish.veg_type} />
                        <h4 className="text-sm font-bold text-ink">{dish.name}</h4>
                      </div>
                      <span className="shrink-0 text-sm font-extrabold tabular-nums text-ink">
                        ₹{dish.price}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-medium text-muted">
                      <RatingBadge rating={dish.rating} />
                      <span className="inline-flex items-center gap-1">
                        <Clock className="size-3" /> {dish.eta_minutes} min
                      </span>
                      {dish.spice_level >= 3 && (
                        <span className="inline-flex items-center gap-0.5 text-coral">
                          <Flame className="size-3" /> Spice {dish.spice_level}/5
                        </span>
                      )}
                      {dish.jain_friendly && (
                        <span className="rounded-full bg-veg/10 px-2 py-0.5 font-bold text-veg">
                          Jain
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={addingId === dish.id}
                    onClick={() => void addDish(dish)}
                    className="mt-3.5 inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-veg/30 bg-veg/5 py-2 text-xs font-extrabold text-veg transition hover:bg-veg hover:text-surface disabled:opacity-50"
                  >
                    <Plus className="size-3.5" />
                    {addingId === dish.id ? "Adding..." : "Add"}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="space-y-3 border-b border-line p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search dishes or kitchens in ${city}...`}
            className="w-full rounded-2xl border border-line bg-cream py-2.5 pr-4 pl-10 text-sm outline-none transition focus:border-brand focus:bg-surface focus:ring-2 focus:ring-brand/15"
          />
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCuisine("South Indian");
            }}
            className="group relative h-20 overflow-hidden rounded-2xl bg-ink text-left"
          >
            <img
              src="/media/dosa.jpg"
              alt="Crispy South Indian dosa breakfast"
              className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-linear-to-r from-ink/75 via-ink/35 to-transparent" />
            <span className="absolute bottom-2.5 left-3.5 text-sm font-extrabold text-cream">
              South Indian breakfast
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setQuery("");
              setCuisine("North Indian");
            }}
            className="group relative h-20 overflow-hidden rounded-2xl bg-ink text-left"
          >
            <img
              src="/media/tandoor.jpg"
              alt="Freshly grilled North Indian tandoor dishes"
              className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-linear-to-r from-ink/75 via-ink/35 to-transparent" />
            <span className="absolute bottom-2.5 left-3.5 text-sm font-extrabold text-cream">
              Fresh off the tandoor
            </span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2 pb-0.5">
          {CUISINES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCuisine(c.key)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                cuisine === c.key
                  ? "bg-ink text-cream shadow-sm"
                  : "border border-line bg-surface text-muted hover:border-brand/40 hover:text-ink"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-48 animate-pulse rounded-3xl bg-cream" />
            ))}
          </div>
        ) : restaurants.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-14 text-center">
            <p className="text-sm font-bold text-ink">
              No exact keyword matches in {city}
            </p>
            <p className="max-w-sm text-xs text-muted">
              Search looks for exact dish or kitchen names. For cravings like{" "}
              <span className="font-semibold text-ink">“{query.trim() || "something sweet"}”</span>,
              ask Genie to understand what you mean!
            </p>
            <div className="mt-1 flex flex-wrap justify-center gap-2">
              {query.trim() && onAskGenie && (
                <button
                  type="button"
                  onClick={() => onAskGenie(query.trim())}
                  className="inline-flex items-center gap-1.5 rounded-full bg-linear-to-r from-brand to-coral px-5 py-2.5 text-xs font-extrabold text-surface shadow-md shadow-coral/20 transition hover:brightness-105"
                >
                  Ask Genie for “{query.trim()}”
                </button>
              )}
              {query.toLowerCase().includes("sweet") && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setCuisine("Desserts");
                  }}
                  className="rounded-full border border-line bg-surface px-4 py-2 text-xs font-bold text-ink transition hover:border-brand/40"
                >
                  Browse Desserts
                </button>
              )}
              {(query.trim() || cuisine) && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setCuisine("");
                  }}
                  className="rounded-full border border-line bg-cream px-4 py-2 text-xs font-bold text-muted transition hover:text-ink"
                >
                  Clear filters
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            {restaurants.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => void openMenu(r)}
                className="group flex flex-col gap-2.5 text-left"
              >
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl bg-line/40">
                  <img
                    src={getCuisineImage(r.cuisine)}
                    alt={`${r.cuisine} food from ${r.name}`}
                    className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  {r.min_eta_minutes !== null && (
                    <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-surface/95 px-2.5 py-1 text-[11px] font-bold text-ink shadow-sm backdrop-blur">
                      <Clock className="size-3 text-brand" /> {r.min_eta_minutes} min
                    </span>
                  )}
                </div>
                <div className="flex items-start justify-between gap-2 px-0.5">
                  <div className="min-w-0">
                    <h3 className="truncate font-extrabold text-ink">{r.name}</h3>
                    <p className="text-xs text-muted">
                      {r.cuisine} · {r.matching_dish_count} dishes for you
                    </p>
                  </div>
                  <RatingBadge rating={r.rating} />
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
