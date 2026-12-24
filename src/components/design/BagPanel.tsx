"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  Minus,
  Plus,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
} from "lucide-react";
import {
  HIGH_VALUE_THRESHOLD,
  RESTAURANTS,
  USER,
  bagTotals,
  formatINR,
  type BagLine,
} from "./mock-data";
import { VegMark } from "./primitives";

type Stage = "review" | "confirm" | "placed";

function Stepper({
  qty,
  name,
  onInc,
  onDec,
}: {
  qty: number;
  name: string;
  onInc: () => void;
  onDec: () => void;
}) {
  return (
    <div className="flex items-center rounded-xl border border-veg/30 bg-veg/5 text-veg">
      <button
        type="button"
        onClick={onDec}
        aria-label={`Remove one ${name}`}
        className="flex size-8 items-center justify-center rounded-l-xl hover:bg-veg/10"
      >
        <Minus className="size-3.5" aria-hidden="true" />
      </button>
      <span className="w-6 text-center text-sm font-extrabold tabular-nums" aria-live="polite">
        {qty}
      </span>
      <button
        type="button"
        onClick={onInc}
        aria-label={`Add one ${name}`}
        className="flex size-8 items-center justify-center rounded-r-xl hover:bg-veg/10"
      >
        <Plus className="size-3.5" aria-hidden="true" />
      </button>
    </div>
  );
}

export function BagPanel({
  lines,
  notice,
  onInc,
  onDec,
}: {
  lines: BagLine[];
  notice: string | null;
  onInc: (id: string) => void;
  onDec: (id: string) => void;
}) {
  const [stage, setStage] = useState<Stage>("review");
  const totals = bagTotals(lines);
  const restaurant = RESTAURANTS.find((r) => r.id === lines[0]?.dish.restaurantId);
  const highValue = totals.grand >= HIGH_VALUE_THRESHOLD;
  const allergenLines = lines.filter((l) => l.dish.allergens?.length);

  const warnings: { tone: "warn" | "info"; text: string }[] = [];
  if (notice) warnings.push({ tone: "info", text: notice });
  for (const l of allergenLines) {
    warnings.push({
      tone: "warn",
      text: `${l.dish.name} contains ${l.dish.allergens!.join(", ").toLowerCase()}.`,
    });
  }
  if (highValue) {
    warnings.push({
      tone: "warn",
      text: `Order is above your ${formatINR(HIGH_VALUE_THRESHOLD)} safeguard — a second confirmation is required.`,
    });
  }

  function handlePlace() {
    if (highValue && stage === "review") setStage("confirm");
    else setStage("placed");
  }

  if (stage === "placed") {
    return (
      <div className="flex flex-col items-center gap-4 rounded-3xl border border-line bg-surface p-8 text-center">
        <span className="flex size-14 items-center justify-center rounded-full bg-veg/10 text-veg">
          <CheckCircle2 className="size-8" aria-hidden="true" />
        </span>
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-extrabold text-ink">Order placed</h2>
          <p className="text-sm leading-relaxed text-muted">
            {restaurant?.name} is preparing your food. Arriving in about {restaurant?.etaMins ?? 30} min.
          </p>
        </div>
        <Link
          href="/design/orders"
          className="inline-flex items-center gap-2 rounded-2xl bg-ink px-5 py-3 text-sm font-bold text-cream"
        >
          Track order
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </div>
    );
  }

  if (lines.length === 0 || !restaurant) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-3xl border border-dashed border-line bg-surface/60 p-10 text-center">
        <div className="relative">
          <img src="/design/media/biryani.jpg" alt="" className="size-24 rounded-full object-cover shadow-lg shadow-ink/10" />
          <span className="absolute -bottom-1 -right-1 flex size-9 items-center justify-center rounded-full border-4 border-cream bg-ink text-cream">
            <ShoppingBag className="size-4" aria-hidden="true" />
          </span>
        </div>
        <h2 className="text-lg font-extrabold text-ink">Your bag is empty</h2>
        <p className="text-sm leading-relaxed text-muted">Ask Genie or browse restaurants to add something tasty.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col overflow-hidden rounded-3xl border border-line bg-surface shadow-xl shadow-ink/5">
      <div className="relative h-28">
        <img src={restaurant.image || "/placeholder.svg"} alt="" className="size-full object-cover" />
        <div className="absolute inset-0 bg-linear-to-t from-ink/85 via-ink/40 to-transparent" />
        <div className="absolute inset-x-4 bottom-3 flex items-end justify-between gap-3">
          <div className="flex flex-col">
            <span className="text-[11px] font-bold uppercase tracking-widest text-cream/80">Your bag</span>
            <h2 className="text-lg font-extrabold leading-tight text-surface">{restaurant.name}</h2>
            <span className="text-xs text-cream/80">{restaurant.area}</span>
          </div>
          <span className="rounded-full bg-surface/90 px-2.5 py-1 text-xs font-bold text-ink">
            {totals.count} items
          </span>
        </div>
      </div>

      <ul className="flex flex-col divide-y divide-line px-4">
        {lines.map((l) => (
          <li key={l.dish.id} className="flex items-center gap-3 py-3">
            <VegMark veg={l.dish.veg} />
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-semibold text-ink">{l.dish.name}</span>
              <span className="text-xs text-muted">{formatINR(l.dish.price)} each</span>
            </div>
            <Stepper
              qty={l.qty}
              name={l.dish.name}
              onInc={() => onInc(l.dish.id)}
              onDec={() => {
                setStage("review");
                onDec(l.dish.id);
              }}
            />
            <span className="w-14 text-right text-sm font-bold tabular-nums text-ink">
              {formatINR(l.dish.price * l.qty)}
            </span>
          </li>
        ))}
      </ul>

      {warnings.length > 0 && (
        <div className="mx-4 flex flex-col gap-2 rounded-2xl bg-cream p-3" role="status">
          {warnings.map((w) => (
            <p key={w.text} className="flex items-start gap-2 text-xs leading-relaxed text-ink">
              <AlertTriangle
                className={`mt-0.5 size-3.5 shrink-0 ${w.tone === "warn" ? "text-brand" : "text-muted"}`}
                aria-hidden="true"
              />
              {w.text}
            </p>
          ))}
        </div>
      )}

      <dl className="flex flex-col gap-1.5 px-4 pt-4 text-sm">
        {[
          ["Item total", totals.itemTotal],
          ["Delivery fee", totals.delivery],
          ["Platform fee", totals.platform],
          ["GST & charges", totals.taxes],
        ].map(([label, value]) => (
          <div key={label} className="flex justify-between text-muted">
            <dt>{label}</dt>
            <dd className="tabular-nums">{formatINR(value as number)}</dd>
          </div>
        ))}
        <div className="mt-2 flex items-center justify-between border-t border-dashed border-line pt-3">
          <dt className="flex items-center gap-1.5 font-bold text-ink">
            To pay
            <span className="inline-flex items-center gap-1 rounded-full bg-veg/10 px-2 py-0.5 text-[11px] font-bold text-veg">
              <ShieldCheck className="size-3" aria-hidden="true" />
              Server verified
            </span>
          </dt>
          <dd className="text-lg font-extrabold tabular-nums text-ink">{formatINR(totals.grand)}</dd>
        </div>
      </dl>

      <div className="mx-4 mt-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-3 rounded-2xl border border-line p-3 text-sm">
        <Clock className="size-4 text-brand" aria-hidden="true" />
        <p className="text-ink">
          <span className="font-bold">{restaurant.etaMins}–{restaurant.etaMins + 6} min</span>
          <span className="text-muted"> · {restaurant.distanceKm} km away</span>
        </p>
        <MapPin className="size-4 text-brand" aria-hidden="true" />
        <div className="flex min-w-0 flex-col">
          <span className="flex items-center justify-between gap-2 font-bold text-ink">
            Deliver to {USER.address.label}
            <button type="button" className="text-xs font-bold text-brand hover:underline">
              Change
            </button>
          </span>
          <span className="truncate text-xs text-muted">{USER.address.line}</span>
        </div>
      </div>

      <div className="flex flex-col gap-3 p-4">
        {stage === "confirm" && (
          <div
            role="alertdialog"
            aria-labelledby="hv-title"
            className="animate-message-in flex flex-col gap-3 rounded-2xl border border-coral/30 bg-coral/5 p-4"
          >
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 size-5 shrink-0 text-coral" aria-hidden="true" />
              <div className="flex flex-col gap-0.5">
                <p id="hv-title" className="text-sm font-extrabold text-ink">
                  Confirm high-value order
                </p>
                <p className="text-xs leading-relaxed text-muted">
                  You&apos;re about to pay {formatINR(totals.grand)} to {restaurant.name}. This is
                  step 2 of 2 — tap confirm to place it.
                </p>
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStage("review")}
                className="flex-1 rounded-xl border border-line bg-surface py-2.5 text-sm font-bold text-ink"
              >
                Edit bag
              </button>
              <button
                type="button"
                onClick={handlePlace}
                className="flex-1 rounded-xl bg-coral py-2.5 text-sm font-bold text-surface"
              >
                Yes, confirm
              </button>
            </div>
          </div>
        )}

        {stage === "review" && (
          <button
            type="button"
            onClick={handlePlace}
            className="group flex items-center justify-between rounded-2xl bg-linear-to-r from-brand to-coral px-5 py-4 text-surface shadow-lg shadow-coral/25 transition-transform active:scale-[0.99]"
          >
            <span className="flex flex-col items-start">
              <span className="text-lg font-extrabold tabular-nums leading-none">{formatINR(totals.grand)}</span>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-surface/80">Total</span>
            </span>
            <span className="flex items-center gap-2 text-base font-extrabold">
              Place Order
              <ArrowRight className="size-5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
