import type { Metadata } from "next";
import { Bike, Check, ChefHat, ClipboardCheck, House, MapPin, Phone, Receipt, RotateCcw } from "lucide-react";
import { DISHES, RESTAURANTS, USER, formatINR } from "@/components/design/mock-data";
import { VegMark } from "@/components/design/primitives";
import { LoopVideo } from "@/components/design/LoopVideo";

export const metadata: Metadata = {
  title: "Your orders — Twiggy",
};

const STEPS = [
  { label: "Placed", time: "8:02 PM", icon: Receipt },
  { label: "Confirmed", time: "8:03 PM", icon: ClipboardCheck },
  { label: "Preparing", time: "8:05 PM", icon: ChefHat },
  { label: "On the way", time: "8:21 PM", icon: Bike },
  { label: "Delivered", time: "~8:32 PM", icon: House },
];
const CURRENT = 3;

const PAST = [
  { id: "TWG-48211", restaurant: RESTAURANTS[3]!, date: "Dec 21, 1:14 PM", total: 402, items: "Ghee Masala Dosa × 2, Veg Fried Rice" },
  { id: "TWG-47980", restaurant: RESTAURANTS[1]!, date: "Dec 18, 9:40 PM", total: 968, items: "Margherita Napoletana, Spicy Pepperoni" },
  { id: "TWG-47102", restaurant: RESTAURANTS[4]!, date: "Dec 12, 12:55 PM", total: 437, items: "Mediterranean Power Bowl" },
];

function LiveTracker() {
  const r = RESTAURANTS[0]!;
  const items = [
    { dish: DISHES[0]!, qty: 2 },
    { dish: DISHES[3]!, qty: 2 },
  ];
  const progress = (CURRENT / (STEPS.length - 1)) * 100;

  return (
    <article
      aria-labelledby="live-heading"
      className="overflow-hidden rounded-3xl border border-line bg-surface shadow-xl shadow-ink/5"
    >
      <div className="relative aspect-[16/7] overflow-hidden">
        <LoopVideo
          src="/design/media/rider-loop.mp4"
          poster="/design/media/rider-poster.jpg"
          label="A delivery partner riding a scooter through a tree-lined Bengaluru street at dusk"
          className="size-full object-cover"
        />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-ink/70 to-transparent" />
        <span className="absolute bottom-3 left-4 inline-flex items-center gap-1.5 rounded-full bg-surface/90 px-3 py-1 text-xs font-bold text-ink backdrop-blur">
          <MapPin className="size-3.5 text-coral" aria-hidden="true" />
          Passing 100 Feet Road · 1.8 km away
        </span>
      </div>
      <div className="flex flex-col gap-6 p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <span className="inline-flex w-fit items-center gap-2 rounded-full bg-brand/10 px-2.5 py-1 text-xs font-bold text-brand">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-brand opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-brand" />
              </span>
              Live · TWG-48390
            </span>
            <h2 id="live-heading" className="text-2xl font-extrabold tracking-tight text-ink">
              Your order is on the way
            </h2>
            <p className="text-sm text-muted">
              From {r.name}, {r.area}
            </p>
          </div>
          <div className="flex flex-col items-end">
            <span className="text-xs font-bold uppercase tracking-widest text-muted">Arriving in</span>
            <span className="bg-linear-to-r from-brand to-coral bg-clip-text text-5xl font-extrabold tabular-nums leading-none text-transparent">
              11<span className="text-2xl">min</span>
            </span>
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div
            className="relative h-2 rounded-full bg-cream"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={STEPS.length}
            aria-valuenow={CURRENT + 1}
            aria-valuetext={`Step ${CURRENT + 1} of ${STEPS.length}: ${STEPS[CURRENT]!.label}`}
          >
            <div
              className="h-full rounded-full bg-linear-to-r from-brand to-coral"
              style={{ width: `${progress}%` }}
            />
          </div>
          <ol className="grid grid-cols-5 gap-1">
            {STEPS.map((s, i) => {
              const done = i < CURRENT;
              const active = i === CURRENT;
              const Icon = done ? Check : s.icon;
              return (
                <li key={s.label} className="flex flex-col items-center gap-1.5 text-center">
                  <span
                    className={`flex size-9 items-center justify-center rounded-full border-2 ${
                      active
                        ? "border-coral bg-coral text-surface shadow-lg shadow-coral/30"
                        : done
                          ? "border-brand bg-brand/10 text-brand"
                          : "border-line bg-surface text-muted"
                    }`}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                  </span>
                  <span className={`text-[11px] font-bold leading-tight sm:text-xs ${active ? "text-ink" : "text-muted"}`}>
                    {s.label}
                  </span>
                  <span className="hidden text-[11px] text-muted sm:block">{s.time}</span>
                </li>
              );
            })}
          </ol>
        </div>

        <div className="flex items-center gap-3 rounded-2xl bg-cream p-3">
          <span className="flex size-11 items-center justify-center rounded-full bg-ink text-sm font-extrabold text-cream">
            RK
          </span>
          <div className="flex flex-1 flex-col">
            <span className="text-sm font-bold text-ink">Ravi Kumar is delivering</span>
            <span className="text-xs text-muted">1.8 km away · Honda Activa · KA 03 HX 2291</span>
          </div>
          <button
            type="button"
            aria-label="Call delivery partner"
            className="flex size-10 items-center justify-center rounded-full border border-line bg-surface text-veg"
          >
            <Phone className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="grid gap-5 border-t border-line bg-cream/40 p-5 sm:grid-cols-2 sm:p-7">
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-bold uppercase tracking-widest text-muted">Items</h3>
          <ul className="flex flex-col gap-1.5">
            {items.map((l) => (
              <li key={l.dish.id} className="flex items-center gap-2 text-sm text-ink">
                <VegMark veg={l.dish.veg} />
                <span className="flex-1">
                  {l.dish.name} × {l.qty}
                </span>
                <span className="tabular-nums text-muted">{formatINR(l.dish.price * l.qty)}</span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between border-t border-dashed border-line pt-2 text-sm font-extrabold text-ink">
            Paid <span className="tabular-nums">{formatINR(944)}</span>
          </p>
        </div>
        <div className="flex flex-col gap-2">
          <h3 className="text-xs font-bold uppercase tracking-widest text-muted">Delivering to</h3>
          <p className="flex items-start gap-2 text-sm leading-relaxed text-ink">
            <MapPin className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden="true" />
            <span>
              <span className="font-bold">{USER.address.label}</span>
              <br />
              {USER.address.line}, {USER.address.city}
            </span>
          </p>
        </div>
      </div>
    </article>
  );
}

export default function DesignOrdersPage() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-10 px-4 py-8 sm:px-6">
      <LiveTracker />

      <section aria-labelledby="past-heading" className="flex flex-col gap-4">
        <h2 id="past-heading" className="text-lg font-extrabold tracking-tight text-ink">
          Past orders
        </h2>
        <ul className="flex flex-col gap-3">
          {PAST.map((o) => (
            <li key={o.id} className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-3">
              <img src={o.restaurant.image} alt="" className="size-16 shrink-0 rounded-xl object-cover" />
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <div className="flex items-center gap-2">
                  <span className="truncate font-bold text-ink">{o.restaurant.name}</span>
                  <span className="inline-flex items-center gap-1 rounded-full bg-veg/10 px-2 py-0.5 text-[11px] font-bold text-veg">
                    <Check className="size-3" aria-hidden="true" />
                    Delivered
                  </span>
                </div>
                <span className="truncate text-sm text-muted">{o.items}</span>
                <span className="text-xs text-muted">
                  {o.date} · {formatINR(o.total)}
                </span>
              </div>
              <button
                type="button"
                className="hidden items-center gap-1.5 rounded-xl border border-brand/30 px-3 py-2 text-sm font-bold text-brand hover:bg-brand/5 sm:inline-flex"
              >
                <RotateCcw className="size-4" aria-hidden="true" />
                Reorder
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
