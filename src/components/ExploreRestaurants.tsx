"use client";

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Clock, Flame, Plus, Search, Star } from "lucide-react";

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
  { key: "", label: "All", emoji: "🍽️" },
  { key: "North Indian", label: "North Indian", emoji: "🍛" },
  { key: "South Indian", label: "South Indian", emoji: "🥞" },
  { key: "Chinese", label: "Chinese", emoji: "🍜" },
  { key: "Biryani", label: "Biryani", emoji: "🍚" },
  { key: "Street Food", label: "Street Food", emoji: "🥟" },
  { key: "Healthy", label: "Healthy", emoji: "🥗" },
  { key: "Desserts", label: "Desserts", emoji: "🍨" },
  { key: "Seafood", label: "Seafood", emoji: "🦐" },
];

const CUISINE_GRADIENTS: Record<string, string> = {
  "North Indian": "from-amber-500/90 to-orange-600/90",
  "South Indian": "from-emerald-500/90 to-teal-600/90",
  Chinese: "from-rose-500/90 to-red-600/90",
  Biryani: "from-orange-500/90 to-amber-600/90",
  "Street Food": "from-pink-500/90 to-rose-600/90",
  Healthy: "from-lime-500/90 to-emerald-600/90",
  Desserts: "from-fuchsia-500/90 to-pink-600/90",
  Seafood: "from-sky-500/90 to-blue-600/90",
};

const CUISINE_EMOJI: Record<string, string> = {
  "North Indian": "🍛",
  "South Indian": "🥞",
  Chinese: "🍜",
  Biryani: "🍚",
  "Street Food": "🥟",
  Healthy: "🥗",
  Desserts: "🍨",
  Seafood: "🦐",
};

export function ExploreRestaurants({
  city,
  onCartChanged,
}: {
  city: string;
  onCartChanged: () => Promise<void>;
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
  const [feedback, setFeedback] = useState<string | null>(null);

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
            "Your bag has items from another restaurant. Start a fresh bag from this restaurant?"
          );
          if (ok) {
            await addDish(dish, true);
          }
          return;
        }
        setFeedback(data?.error?.message ?? "Could not add this item.");
        return;
      }
      setFeedback(`Added ${dish.name} to your bag`);
      await onCartChanged();
    } finally {
      setAddingId(null);
    }
  };

  if (selected) {
    return (
      <div className="flex h-full flex-col overflow-hidden">
        <div className="flex items-center justify-between border-b border-stone-100 px-4 py-3">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-700 transition hover:bg-stone-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </button>
          <div className="text-right">
            <div className="text-sm font-bold text-stone-900">{selected.name}</div>
            <div className="text-[11px] text-stone-500">
              {selected.cuisine} • ★ {selected.rating} • {selected.open_hours}
            </div>
          </div>
        </div>

        {feedback && (
          <div className="mx-4 mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-700">
            {feedback}
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4">
          {hiddenCount > 0 && (
            <p className="mb-3 rounded-xl bg-orange-50/70 px-3 py-2 text-xs text-orange-800">
              Showing dishes tailored to your diet &amp; allergies ({hiddenCount} hidden).
            </p>
          )}
          {menuLoading ? (
            <div className="py-12 text-center text-sm text-stone-400">Loading menu...</div>
          ) : menuDishes.length === 0 ? (
            <div className="py-12 text-center text-sm text-stone-500">
              No matching dishes fit your preferences here.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {menuDishes.map((dish) => (
                <div
                  key={dish.id}
                  className="flex flex-col justify-between rounded-2xl border border-stone-200/80 bg-white p-3.5 shadow-sm transition hover:border-orange-200 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-block h-3 w-3 shrink-0 rounded-sm border ${
                            dish.veg_type === "veg"
                              ? "border-emerald-600 bg-emerald-500"
                              : dish.veg_type === "egg"
                                ? "border-amber-600 bg-amber-400"
                                : "border-red-600 bg-red-500"
                          }`}
                        />
                        <h4 className="text-sm font-bold text-stone-900">{dish.name}</h4>
                      </div>
                      <span className="shrink-0 text-sm font-extrabold text-stone-900">
                        ₹{dish.price}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-stone-500">
                      <span className="inline-flex items-center gap-0.5 font-semibold text-emerald-700">
                        <Star className="h-3 w-3 fill-emerald-600 text-emerald-600" />
                        {dish.rating}
                      </span>
                      <span className="inline-flex items-center gap-0.5">
                        <Clock className="h-3 w-3" /> {dish.eta_minutes}m
                      </span>
                      {dish.spice_level >= 3 && (
                        <span className="inline-flex items-center gap-0.5 text-rose-600">
                          <Flame className="h-3 w-3" /> Spice {dish.spice_level}/5
                        </span>
                      )}
                      {dish.jain_friendly && (
                        <span className="rounded-full bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700">
                          Jain
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={addingId === dish.id}
                    onClick={() => void addDish(dish)}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1 rounded-xl bg-orange-50 py-2 text-xs font-bold text-orange-600 transition hover:bg-orange-500 hover:text-white disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {addingId === dish.id ? "Adding..." : "Add to bag"}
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
      <div className="space-y-3 border-b border-stone-100 p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`Search dishes or restaurants in ${city}...`}
            className="w-full rounded-xl border border-stone-200 bg-stone-50 py-2.5 pr-4 pl-10 text-sm outline-none transition focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-100"
          />
        </div>

        <div className="flex gap-2 overflow-x-auto pb-1">
          {CUISINES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCuisine(c.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                cuisine === c.key
                  ? "bg-stone-900 text-white shadow-sm"
                  : "border border-stone-200 bg-white text-stone-600 hover:border-orange-300 hover:text-orange-600"
              }`}
            >
              <span>{c.emoji}</span>
              <span>{c.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-36 animate-pulse rounded-2xl bg-stone-100"
              />
            ))}
          </div>
        ) : restaurants.length === 0 ? (
          <div className="py-12 text-center">
            <p className="text-sm font-semibold text-stone-600">
              No matching open restaurants in {city}
            </p>
            <p className="mt-1 text-xs text-stone-400">
              Try another cuisine or ask Genie for alternatives tailored to your diet.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            {restaurants.map((r) => {
              const grad =
                CUISINE_GRADIENTS[r.cuisine] ?? "from-orange-500/90 to-rose-500/90";
              const emoji = CUISINE_EMOJI[r.cuisine] ?? "🍽️";
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => void openMenu(r)}
                  className="group overflow-hidden rounded-2xl border border-stone-200/80 bg-white text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-lg"
                >
                  <div
                    className={`relative flex h-20 items-end justify-between bg-gradient-to-br ${grad} p-3 text-white`}
                  >
                    <span className="text-xs font-bold uppercase tracking-wide opacity-90">
                      {r.cuisine}
                    </span>
                    <span className="text-3xl drop-shadow-sm transition-transform group-hover:scale-110">
                      {emoji}
                    </span>
                  </div>
                  <div className="p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="truncate text-sm font-bold text-stone-900">
                        {r.name}
                      </h3>
                      <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[11px] font-bold text-white">
                        {r.rating} ★
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 text-xs text-stone-500">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />{" "}
                        {r.min_eta_minutes ? `${r.min_eta_minutes} min` : r.open_hours}
                      </span>
                      <span>•</span>
                      <span>{r.matching_dish_count} dishes for you</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
