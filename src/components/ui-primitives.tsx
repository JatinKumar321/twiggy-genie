import { Star } from "lucide-react";

export function VegMark({
  vegType,
  className = "",
}: {
  vegType: "veg" | "egg" | "nonveg";
  className?: string;
}) {
  const borderColor =
    vegType === "veg"
      ? "border-veg"
      : vegType === "egg"
        ? "border-amber-500"
        : "border-coral";
  const dotColor =
    vegType === "veg"
      ? "bg-veg"
      : vegType === "egg"
        ? "bg-amber-500"
        : "bg-coral";
  const label =
    vegType === "veg"
      ? "Vegetarian"
      : vegType === "egg"
        ? "Contains egg"
        : "Non-vegetarian";

  return (
    <span
      role="img"
      aria-label={label}
      className={`inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] ${borderColor} ${className}`}
    >
      <span className={`size-1.5 rounded-full ${dotColor}`} />
    </span>
  );
}

export function RatingBadge({ rating }: { rating: number }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-veg px-1.5 py-0.5 text-xs font-bold text-surface">
      <Star className="size-3 fill-current" aria-hidden="true" />
      {rating.toFixed(1)}
      <span className="sr-only">out of 5</span>
    </span>
  );
}

export function BrandMark({ size = "md" }: { size?: "sm" | "md" }) {
  const box = size === "sm" ? "size-8 rounded-xl text-sm" : "size-9 rounded-xl text-base";
  return (
    <span
      className={`${box} inline-flex items-center justify-center bg-linear-to-br from-brand to-coral font-extrabold text-surface shadow-md shadow-brand/30`}
      aria-hidden="true"
    >
      T
    </span>
  );
}

export const CUISINE_IMAGES: Record<string, string> = {
  "North Indian":
    "https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=900&q=75",
  "South Indian":
    "https://images.unsplash.com/photo-1630383249896-424e482df921?auto=format&fit=crop&w=900&q=75",
  Chinese:
    "https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=900&q=75",
  Biryani:
    "https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=900&q=75",
  "Street Food":
    "https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=900&q=75",
  Healthy:
    "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=75",
  Desserts:
    "https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=900&q=75",
  Seafood:
    "https://images.unsplash.com/photo-1559737558-2f5a35f4523b?auto=format&fit=crop&w=900&q=75",
};

export function getCuisineImage(cuisine: string): string {
  return (
    CUISINE_IMAGES[cuisine] ??
    "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=900&q=75"
  );
}
