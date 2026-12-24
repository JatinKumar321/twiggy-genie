"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeft,
  BadgePercent,
  Clock,
  CookingPot,
  Fish,
  IceCreamCone,
  Leaf,
  Pizza,
  Plus,
  Salad,
  Sandwich,
  Search,
  Soup,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import {
  CUISINES,
  DISHES,
  RESTAURANTS,
  formatINR,
  type CuisineId,
  type Dish,
  type Restaurant,
} from "./mock-data";
import { RatingBadge, VegMark } from "./primitives";

const CUISINE_ICONS: Record<CuisineId, LucideIcon> = {
  all: Sparkles,
  biryani: CookingPot,
  pizza: Pizza,
  burgers: Sandwich,
  "south-indian": Soup,
  healthy: Salad,
  sushi: Fish,
  desserts: IceCreamCone,
};

function RestaurantCard({
  r,
  selected,
  onSelect,
}: {
  r: Restaurant;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={`group flex flex-col overflow-hidden rounded-3xl border bg-surface text-left transition-all hover:-translate-y-0.5 hover:shadow-xl hover:shadow-ink/5 ${
        selected ? "border-brand ring-4 ring-brand/15" : "border-line"
      }`}
    >
      <div className="relative aspect-[16/10] overflow-hidden">
        <img
          src={r.image || "/placeholder.svg"}
          alt={`Food from ${r.name}`}
          className="size-full object-cover transition-transform duration-500 group-hover:scale-105"
        />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-ink/70 to-transparent" />
        {r.offer && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 text-sm font-extrabold tracking-tight text-surface">
            <BadgePercent className="size-4" aria-hidden="true" />
            {r.offer}
          </span>
        )}
        <span className="absolute right-3 top-3 inline-flex items-center gap-1 rounded-full bg-surface/90 px-2.5 py-1 text-xs font-bold text-ink backdrop-blur">
          <Clock className="size-3.5 text-brand" aria-hidden="true" />
          {r.etaMins} min
        </span>
        {r.pureVeg && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-veg px-2.5 py-1 text-xs font-bold text-surface">
            <Leaf className="size-3.5" aria-hidden="true" />
            Pure veg
          </span>
        )}
      </div>
      <div className="flex flex-col gap-1.5 p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-extrabold leading-snug text-ink">{r.name}</h3>
          <RatingBadge rating={r.rating} />
        </div>
        <p className="truncate text-sm text-muted">{r.cuisineLabel}</p>
        <p className="text-xs font-medium text-muted">
          {r.area} · {r.distanceKm} km · {formatINR(r.priceForTwo)} for two · {r.ratingCount} ratings
        </p>
      </div>
    </button>
  );
}

function DishCard({ dish, onAdd }: { dish: Dish; onAdd: (d: Dish) => void }) {
  return (
    <div className="flex gap-4 rounded-2xl border border-line bg-surface p-3.5">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-center gap-2">
          <VegMark veg={dish.veg} />
          {dish.bestseller && (
            <span className="rounded-full bg-brand/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide text-brand">
              Bestseller
            </span>
          )}
        </div>
        <h4 className="text-sm font-bold leading-snug text-ink">{dish.name}</h4>
        <p className="text-sm font-semibold text-ink">{formatINR(dish.price)}</p>
        <p className="line-clamp-2 text-xs leading-relaxed text-muted">{dish.description}</p>
        {dish.allergens && (
          <p className="text-[11px] font-medium text-muted">Contains: {dish.allergens.join(", ")}</p>
        )}
      </div>
      <div className="relative flex shrink-0 flex-col items-center">
        <img
          src={dish.image || "/placeholder.svg"}
          alt={dish.name}
          className="size-24 rounded-2xl object-cover"
        />
        <button
          type="button"
          onClick={() => onAdd(dish)}
          aria-label={`Add ${dish.name} to bag`}
          className="-mt-4 inline-flex items-center gap-1 rounded-xl border border-line bg-surface px-4 py-1.5 text-sm font-extrabold text-veg shadow-md shadow-ink/10 transition-colors hover:bg-veg hover:text-surface"
        >
          <Plus className="size-4" aria-hidden="true" />
          Add
        </button>
      </div>
    </div>
  );
}

export function BrowseRestaurants({ onAdd }: { onAdd: (d: Dish) => void }) {
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState<CuisineId>("all");
  const [selectedId, setSelectedId] = useState<string | null>("R001");

  const restaurants = useMemo(() => {
    const q = query.trim().toLowerCase();
    return RESTAURANTS.filter(
      (r) =>
        (cuisine === "all" || r.tags.includes(cuisine)) &&
        (!q || r.name.toLowerCase().includes(q) || r.cuisineLabel.toLowerCase().includes(q)),
    );
  }, [query, cuisine]);

  const selected = RESTAURANTS.find((r) => r.id === selectedId) ?? null;
  const menu = DISHES.filter((d) => d.restaurantId === selectedId);

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-5">
      <div className="relative">
        <Search
          className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted"
          aria-hidden="true"
        />
        <label htmlFor="browse-search" className="sr-only">
          Search restaurants or cuisines
        </label>
        <input
          id="browse-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search for restaurants or cuisines"
          className="h-12 w-full rounded-2xl border border-line bg-surface pl-12 pr-4 text-sm text-ink placeholder:text-muted/70 focus:border-brand/50 focus:outline-none focus:ring-4 focus:ring-brand/10"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        {[
          { img: "/design/media/dosa.jpg", title: "South Indian breakfast", sub: "Dosas from ₹99", id: "south-indian" as CuisineId, alt: "Crisp ghee masala dosa on a banana leaf with chutney and filter coffee" },
          { img: "/design/media/tandoor.jpg", title: "Fresh off the tandoor", sub: "Tikkas & kebabs", id: "biryani" as CuisineId, alt: "Paneer and chicken tikka skewers over glowing charcoal" },
        ].map((p) => (
          <button
            key={p.title}
            type="button"
            onClick={() => setCuisine(p.id)}
            className="group relative aspect-[16/9] overflow-hidden rounded-2xl text-left"
          >
            <img
              src={p.img}
              alt={p.alt}
              className="size-full object-cover transition-transform duration-700 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-linear-to-t from-ink/80 via-ink/20 to-transparent" />
            <span className="absolute inset-x-3 bottom-2.5 flex flex-col">
              <span className="text-sm font-extrabold leading-tight text-surface text-balance">{p.title}</span>
              <span className="text-xs font-semibold text-cream/85">{p.sub}</span>
            </span>
          </button>
        ))}
      </div>

      <div role="group" aria-label="Filter by cuisine" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {CUISINES.map(({ id, label }) => {
          const Icon = CUISINE_ICONS[id];
          const active = cuisine === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setCuisine(id)}
              aria-pressed={active}
              className={`flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-2 text-sm font-semibold transition-colors ${
                active
                  ? "border-ink bg-ink text-cream"
                  : "border-line bg-surface text-ink hover:border-brand/40 hover:text-brand"
              }`}
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </div>

      {selected ? (
        <section aria-labelledby="menu-heading" className="flex flex-col gap-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-col gap-0.5">
              <button
                type="button"
                onClick={() => setSelectedId(null)}
                className="inline-flex w-fit items-center gap-1 text-xs font-semibold text-muted hover:text-brand"
              >
                <ArrowLeft className="size-3.5" aria-hidden="true" />
                All restaurants
              </button>
              <h2 id="menu-heading" className="text-xl font-extrabold tracking-tight text-ink text-balance">
                {selected.name}
              </h2>
              <p className="text-sm text-muted">
                {selected.cuisineLabel} · {selected.etaMins} min
              </p>
            </div>
            <RatingBadge rating={selected.rating} />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {menu.map((d) => (
              <DishCard key={d.id} dish={d} onAdd={onAdd} />
            ))}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="restaurants-heading" className="flex flex-col gap-4">
        <div className="flex items-baseline justify-between">
          <h2 id="restaurants-heading" className="text-lg font-extrabold tracking-tight text-ink">
            {restaurants.length} restaurants near you
          </h2>
          <span className="text-xs font-medium text-muted">Sorted by relevance</span>
        </div>
        {restaurants.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">
            No restaurants match that search. Try another cuisine.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {restaurants.map((r) => (
              <RestaurantCard
                key={r.id}
                r={r}
                selected={r.id === selectedId}
                onSelect={() => {
                  setSelectedId(r.id);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
