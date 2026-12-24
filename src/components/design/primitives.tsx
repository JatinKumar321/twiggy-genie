import { Star } from "lucide-react";

export function VegMark({ veg, className = "" }: { veg: boolean; className?: string }) {
  return (
    <span
      role="img"
      aria-label={veg ? "Vegetarian" : "Non-vegetarian"}
      className={`inline-flex size-4 shrink-0 items-center justify-center rounded-[3px] border-[1.5px] ${
        veg ? "border-veg" : "border-coral"
      } ${className}`}
    >
      <span className={`size-1.5 rounded-full ${veg ? "bg-veg" : "bg-coral"}`} />
    </span>
  );
}

export function RatingBadge({ rating }: { rating: number }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-veg px-1.5 py-0.5 text-xs font-bold text-surface">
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
